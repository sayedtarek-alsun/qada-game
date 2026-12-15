/* قعدة — النواة: الاتصال، الحالة، الغرف، اللوبي */
(function () {
  'use strict';
  var Q = window.Q = {};
  var CFG = window.QADA_CONFIG || {};
  var sb = null;
  try { sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: false } }); }
  catch (e) { console.error('supabase init', e); }

  Q.sb = sb;
  Q.DEF_INDEX = 99;
  Q.TRAVEL_INDEX = 98;
  Q.REVEAL_MS = 8000;
  Q.DEFENSE_MS = 75000;
  Q.DEF_TURN_MS = 30000;   // كل لاعب عنده ٣٠ ثانية صوت حي في جولة الدفاع
  Q.VOTE_MS = 35000;
  Q.DEFRESULT_MS = 9000;
  Q.TRAVEL_MS = 60000;
  Q.CARD_TEXT = {
    double: 'كارت مفاجأة: الجولة دي النقط مضاعفة',
    half: 'كارت مفاجأة: الجولة دي النقط نص',
    brave: 'كارت مفاجأة: اللي يختار أقل إجابة شعبية ياخد +٥٠',
    crowd: 'كارت مفاجأة: اللي يوافق الأغلبية ياخد +٤٠'
  };

  /* ---------- أدوات ---------- */
  var AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  Q.ar = function (n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); };
  Q.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  Q.uid = function () { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); };
  Q.rndCode = function () {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    for (var i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  };
  // تنضيف الكود: حروف كبيرة، من غير مسافات ولا سطور، والأرقام العربية بتتحول لاتيني
  Q.beep = function (hi) {
    try {
      var ac = Q._ac || (Q._ac = new (window.AudioContext || window.webkitAudioContext)());
      if (ac.state === 'suspended') ac.resume();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = hi ? 880 : 560;
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.28);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.3);
    } catch (e) {}
  };

  // صوت خفيف للقطعة اللي بتنزل على الترابيزة
  Q.clack = function () {
    try {
      var ac = Q._ac || (Q._ac = new (window.AudioContext || window.webkitAudioContext)());
      if (ac.state === 'suspended') ac.resume();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = 190;
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.10, ac.currentTime + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.11);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.12);
    } catch (e) {}
  };

  Q.normCode = function (v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .replace(/O/g, '0').replace(/I/g, '1');
  };
  Q.MAX_PLAYERS = 8;
  Q.now = function () { return Date.now() + (S.offset || 0); };
  Q.toast = function (msg, ms) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(Q._tt); Q._tt = setTimeout(function () { t.hidden = true; }, ms || 2600);
  };
  Q.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; };

  /* ---------- الحالة ---------- */
  var S = Q.S = {
    view: 'boot',
    room: null,
    players: [],
    answers: [],
    me: { id: null, name: '', isHost: false, hostSecret: null },
    resume: null,   // قعدة محفوظة بتتعرض في البيت، مش بتسحب اللاعب لوحده
    offset: 0,
    online: false,
    err: '',
    pending: false
  };

  var KEY = 'qada.v1';
  function stripHash() { try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
  function saveSession() {
    stripHash();
    try {
      localStorage.setItem(KEY, JSON.stringify({
        code: S.room ? S.room.code : null,
        id: S.me.id, name: S.me.name, isHost: S.me.isHost, hostSecret: S.me.hostSecret
      }));
    } catch (e) {}
  }
  function readSession() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function saveName(n) { try { if (n) localStorage.setItem('qada.name', n); } catch (e) {} }
  function lastName() { try { return localStorage.getItem('qada.name') || ''; } catch (e) { return ''; } }
  Q.lastName = lastName;
  Q.clearSession = function () { try { localStorage.removeItem(KEY); } catch (e) {} };

  /* ---------- الشبكة ---------- */
  function fail(e) {
    console.error(e);
    S.err = 'مش عارفين نوصل. بص على النت وحاول تاني.';
    render();
  }
  Q.fetchRoom = function (code) {
    return sb.from('qd_rooms').select('*').eq('code', code).maybeSingle().then(function (r) {
      if (r.error) throw r.error;
      S.room = r.data || null;
      return S.room;
    });
  };
  Q.fetchPlayers = function () {
    if (!S.room) return Promise.resolve([]);
    return sb.from('qd_players').select('*').eq('room_code', S.room.code).order('joined_at', { ascending: true })
      .then(function (r) {
        if (r.error) throw r.error;
        S.players = r.data || [];
        return S.players;
      });
  };
  Q.fetchAnswers = function () {
    if (!S.room) return Promise.resolve([]);
    return sb.from('qd_answers').select('*').eq('room_code', S.room.code)
      .then(function (r) {
        if (r.error) throw r.error;
        S.answers = r.data || [];
        return S.answers;
      });
  };
  Q.syncAll = function () {
    if (!S.room) return Promise.resolve();
    var code0 = S.room.code;
    return Q.fetchRoom(code0).then(function (room) {
      if (!room) { Q.handleKicked(code0, 'closed'); return Promise.resolve(); }
      return Q.fetchPlayers().then(function (list) {
        var still = (list || []).some(function (p) { return p.player_id === S.me.id; });
        if (!still && S.me.id) { Q.handleKicked(code0, 'kicked'); return Promise.resolve(); }
        return Q.fetchAnswers().then(function () { S.err = ''; render(); });
      });
    }).catch(fail);
  };

  Q.handleKicked = function (code, why) {
    Q.markKicked(code);
    if (window.QVoice) window.QVoice.leave();
    if (window.QChat) window.QChat.clear();
    Q.stopPolling();
    Q.clearSession();
    S.room = null; S.players = []; S.answers = []; S.resume = null;
    S.me = { id: null, name: lastName(), isHost: false, hostSecret: null };
    S.view = 'home'; S.online = false;
    S.err = why === 'closed' ? 'القعدة دي اتقفلت.' : 'المشرف طردك من القعدة. مش هتقدر ترجع فيها من الجهاز ده.';
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    render();
  };

  Q.updateRoom = function (patch) {
    if (!S.room) return Promise.resolve();
    return sb.from('qd_rooms').update(patch).eq('code', S.room.code).then(function (r) {
      if (r.error) throw r.error;
      Object.keys(patch).forEach(function (k) { S.room[k] = patch[k]; });
      render();
    }).catch(fail);
  };

  // تحديث مشروط: بيتنفذ مرة واحدة بس لو الحالة لسه زي ما هي (منع تكرار التقدم بين الأجهزة)
  Q.updateRoomIf = function (patch, cond) {
    if (!S.room) return Promise.resolve(false);
    var q = sb.from('qd_rooms').update(patch).eq('code', S.room.code);
    Object.keys(cond || {}).forEach(function (k) { q = q.eq(k, cond[k]); });
    return q.select('code').then(function (r) {
      if (r.error) throw r.error;
      var ok = !!(r.data && r.data.length);
      if (ok) { Object.keys(patch).forEach(function (k) { S.room[k] = patch[k]; }); render(); }
      return ok;
    }).catch(function () { return false; });
  };

  // الاسم المحفوظ في الحساب بيكسب على اللي مكتوب في اللوبي
  function savedNm(typed) {
    var n = (window.QACC && QACC.name) ? String(QACC.name() || '').trim() : '';
    return n || typed;
  }

  Q.createRoom = function (name, opts) {
    var code = Q.rndCode();
    var pid = Q.uid();
    var secret = Q.uid();
    S.me.id = pid; S.me.name = name; S.me.isHost = true; S.me.hostSecret = secret;
    S.pending = true; render();
    return sb.from('qd_rooms').insert({
      code: code, host_secret: secret, status: 'lobby', round_index: 0,
      rounds: opts.rounds, timer_seconds: opts.timer, questions: [], defense: opts.defense, focus: 'all'
    }).then(function (r) {
      if (r.error) throw r.error;
      return sb.from('qd_players').insert({ room_code: code, player_id: pid, name: name, is_host: true, color: opts.color || 0 });
    }).then(function (r) {
      if (r.error) throw r.error;
      return Q.fetchRoom(code);
    }).then(function () {
      S.pending = false; saveSession(); saveName(name); Q.subscribe(); Q.startPolling();
      S.view = 'lobby'; render(); history.replaceState(null, '', '#' + code);
      Q.syncAll();
    }).catch(function (e) { S.pending = false; fail(e); });
  };

  Q.joinRoom = function (code, name) {
    code = String(code || '').trim().toUpperCase();
    S.pending = true; S.err = ''; render();
    if (Q.isKicked(code)) { S.pending = false; S.err = 'انت اتطردت من القعدة دي. مش هتقدر ترجع فيها.'; render(); return Promise.resolve(); }
    return Q.fetchRoom(code).then(function (room) {
      if (!room) throw new Error('no-room');
      if (room.status === 'end') throw new Error('ended');
      return Q.fetchPlayers().then(function (list) {
        var real = (list || []).filter(function (p) { return p.player_id !== S.me.id; });
        if (real.length >= Q.MAX_PLAYERS) throw new Error('full');
      }).then(function () {
      var pid = Q.uid();
      S.me.id = pid; S.me.name = name; S.me.isHost = false; S.me.hostSecret = null;
      return sb.from('qd_players').insert({ room_code: code, player_id: pid, name: name, is_host: false, color: Math.floor(Math.random() * 6) })
        .then(function (r) { if (r.error) throw r.error; });
      });
    }).then(function () {
      S.pending = false; saveSession(); saveName(name); Q.subscribe(); Q.startPolling();
      S.view = 'lobby'; render(); history.replaceState(null, '', '#' + code);
      Q.syncAll();
    }).catch(function (e) {
      S.pending = false;
      var m = e && e.message;
      S.err = m === 'no-room' ? 'مفيش قعدة بالكود ده. راجع الكود مع صاحبك، أو جرّب تاني.'
        : m === 'ended' ? 'القعدة دي خلصت خلاص. اطلب من صاحبك يفتح قعدة جديدة.'
        : m === 'full' ? 'القعدة دي كاملة (' + Q.ar(Q.MAX_PLAYERS) + ' لاعبين). استنى حد يخرج أو افتح قعدة جديدة.'
        : 'مش قادرين ندخل القعدة دلوقتي. جرّب تاني.';
      render();
    });
  };

  Q.answer = function (choice, confident, roundIdx) {
    if (!S.room) return;
    var r0 = S.room;
    var idx = (roundIdx == null ? r0.round_index : roundIdx);
    // لازم الإجابة تتحسب على نفس الجولة اللي السؤال اتعرض فيها. لو الشاشة قديمة، بنرفض
    // عشان ما نكتبش اختيار سؤال على جولة تانية (ده كان بيخلي إجابة صح تتحسب غلط).
    if (r0.status !== 'q' || idx !== r0.round_index) { Q.toast('الجولة دي اتقفلت'); return; }
    if (Q.now() > (r0.timer_ends_at || 0) + 800) { Q.toast('الوقت خلص'); return; }
    var row = {
      room_code: r0.code, round_index: idx, player_id: S.me.id,
      choice: choice, confident: !!confident
    };
    sb.from('qd_answers').upsert(row, { onConflict: 'room_code,round_index,player_id' }).then(function (r) {
      if (r.error) { fail(r.error); return; }
      var found = false;
      S.answers.forEach(function (a) {
        if (a.player_id === S.me.id && a.round_index === row.round_index) { a.choice = choice; a.confident = !!confident; found = true; }
      });
      if (!found) S.answers.push(row);
      render();
    });
  };

  Q.setConfident = function (v) {
    var a = myAnswer();
    if (!a || a.choice == null) { Q.toast('اختار إجابة الأول'); return; }
    Q.answer(a.choice, v, a.round_index);
  };

  /* ---------- الاشتراك اللحظي ---------- */
  var chan = null;
  var sigQ = [];
  // توقيع الصوت (WebRTC signalling) ماشي على نفس قناة الغرفة
  Q.sig = function (payload) {
    if (!payload) return;
    if (!chan || !S.online) { if (sigQ.length < 60) sigQ.push(payload); return; }
    try { chan.send({ type: 'broadcast', event: 'vsig', payload: payload }); } catch (e) {}
  };
  Q.sendChat = function (m) {
    if (!m) return;
    if (!chan || !S.online) { if (sigQ.length < 60) sigQ.push(null); return; }
    try { chan.send({ type: 'broadcast', event: 'chat', payload: m }); } catch (e) {}
  };
  Q.sendChatEdit = function (p) {
    if (!p || !chan || !S.online) return;
    try { chan.send({ type: 'broadcast', event: 'chat_edit', payload: p }); } catch (e) {}
  };
  Q.sendChatDelete = function (p) {
    if (!p || !chan || !S.online) return;
    try { chan.send({ type: 'broadcast', event: 'chat_del', payload: p }); } catch (e) {}
  };
  Q.subscribe = function () {
    if (!S.room || chan) return;
    var code = S.room.code;
    try {
      chan = sb.channel('qada:' + code)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'qd_rooms', filter: 'code=eq.' + code }, debounce)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'qd_players', filter: 'room_code=eq.' + code }, debounce)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'qd_answers', filter: 'room_code=eq.' + code }, debounce)
        .on('broadcast', { event: 'vsig' }, function (msg) {
          if (window.QVoice && msg && msg.payload) window.QVoice.onSignal(msg.payload);
        })
        .on('broadcast', { event: 'chat' }, function (msg) {
          if (window.QChat && msg && msg.payload) window.QChat.incoming(msg.payload);
        })
        .on('broadcast', { event: 'chat_edit' }, function (msg) {
          if (window.QChat && msg && msg.payload) window.QChat.incomingEdit(msg.payload);
        })
        .on('broadcast', { event: 'chat_del' }, function (msg) {
          if (window.QChat && msg && msg.payload) window.QChat.incomingDelete(msg.payload);
        })
        .subscribe(function (st) {
          S.online = (st === 'SUBSCRIBED');
          if (S.online && sigQ.length) { var q = sigQ; sigQ = []; q.forEach(function (p) { Q.sig(p); }); }
          render();
        });
    } catch (e) { console.warn('realtime', e); }
  };
  var dTimer = null;
  function debounce() { clearTimeout(dTimer); dTimer = setTimeout(function () { Q.syncAll(); }, 140); }

  var poll = null;
  Q.startPolling = function () {
    if (poll) return;
    poll = setInterval(function () {
      if (document.hidden || !S.room) return;
      Q.fetchRoom(S.room.code).then(function () { return Q.fetchPlayers(); }).then(function () { return Q.fetchAnswers(); })
        .then(function () { render(); }).catch(function () {});
    }, 2500);
  };
  Q.stopPolling = function () { if (poll) { clearInterval(poll); poll = null; } if (chan) { try { sb.removeChannel(chan); } catch (e) {} chan = null; } };

  /* ---------- الساعة المشتركة ---------- */
  function syncClock() {
    var url = CFG.supabaseUrl + '/rest/v1/qd_rooms?select=code&limit=1';
    return fetch(url, { headers: { apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + CFG.supabaseAnonKey } })
      .then(function (res) {
        var d = res.headers.get('date');
        if (d) S.offset = Date.parse(d) - Date.now();
      }).catch(function () {});
  }

  /* ---------- دور المشرف في تقدّم المراحل ---------- */
  var busy = false;
  var busyAt = 0;
  // أي جهاز بيقدر يقدّم المرحلة لو الوقت خلص (مش المشرف بس)، عشان اللعبة ما تقفش
  // لو المشرف قفل الشاشة أو الموبايل دخل في الخلفية. التحديث مشروط فبيحصل مرة واحدة.
  Q.phaseTick = function () {
    var r = S.room;
    if (!r) return;
    if (busy && Date.now() - busyAt > 20000) { busy = false; }  // أمان: مفيش مرحلة تعلّق اللعبة
    if (busy) return;
    var t = Q.now();
    var grace = S.me.isHost ? 300 : 2000;
    var round = r.round_index;
    // أي خطوة بتفكّ القفل سواء نجحت أو فشلت، عشان اللعبة ما تقفش أبدًا
    var run = function (p) {
      busy = true; busyAt = Date.now();
      return Promise.resolve(p).then(function (v) { busy = false; return v; },
        function (e) { busy = false; console.error(e); });
    };
    if (String(r.status).indexOf('tod_') === 0 && Q.TOD) { run(Q.TOD.tick(r, t, grace)); return; }
    if (r.status === 'q' && t >= (r.timer_ends_at || 0) + grace) {
      run(Q.scoreRound(round));
    } else if (r.status === 'reveal' && t >= (r.phase_started_at || 0) + Q.REVEAL_MS + grace) {
      run(Q.nextPhase(round));
    } else if (r.status === 'travel' && t >= (r.phase_started_at || 0) + Q.TRAVEL_MS + grace) {
      run(Q.scoreTravel().then(function () {
        if (r.defense && S.players.length >= 2) {
          return Q.updateRoomIf({ status: 'defense', phase_started_at: Q.now(), timer_ends_at: null }, { status: 'travel' });
        }
        return Q.updateRoomIf({ status: 'end', phase_started_at: Q.now(), timer_ends_at: null }, { status: 'travel' });
      }));
    } else if (r.status === 'defense' && t >= (r.phase_started_at || 0) + Math.max(1, Q.defenseOrder().length) * Q.DEF_TURN_MS + grace) {
      run(Q.updateRoomIf({ status: 'defense_vote', phase_started_at: t, timer_ends_at: t + Q.VOTE_MS }, { status: 'defense', round_index: round }));
    } else if (r.status === 'defense_vote' && t >= (r.timer_ends_at || 0) + grace) {
      run(Q.scoreDefense());
    } else if (r.status === 'defense_result' && t >= (r.phase_started_at || 0) + Q.DEFRESULT_MS + grace) {
      run(Q.updateRoomIf({ status: 'end', phase_started_at: t, timer_ends_at: null }, { status: 'defense_result' }));
    }
  };
  setInterval(function () { Q.phaseTick(); }, 600);
  Q.hostTick = Q.phaseTick;

  /* ---------- ترتيب الأدوار في الدفاع (صوت حي) ---------- */
  Q.defenseOrder = function () {
    return (S.players || []).slice().sort(function (a, b) {
      var x = Date.parse(a.joined_at || 0) || 0, y = Date.parse(b.joined_at || 0) || 0;
      if (x !== y) return x - y;
      return String(a.player_id) < String(b.player_id) ? -1 : 1;
    });
  };
  Q.defenseTurn = function () {
    var r = S.room;
    if (!r || r.status !== 'defense') return null;
    var order = Q.defenseOrder();
    if (!order.length) return null;
    var el = Math.max(0, Q.now() - (r.phase_started_at || 0));
    var i = Math.floor(el / Q.DEF_TURN_MS);
    if (i >= order.length) return { i: order.length, total: order.length, player: null, left: 0, order: order };
    return { i: i, total: order.length, player: order[i], left: Math.max(0, Q.DEF_TURN_MS - (el % Q.DEF_TURN_MS)), order: order };
  };

  Q.scoreRound = function (roundIdx) {
    var r = S.room, qi = (roundIdx == null ? r.round_index : roundIdx);
    var writeAll = null;   // لازم تفضل في نطاق الدالة، مش جوه then
    return sb.from('qd_answers').select('*').eq('room_code', r.code).eq('round_index', qi).then(function (res) {
      if (res.error) throw res.error;
      var rows = res.data || [];
      var q = (r.questions || [])[qi];
      var correct = q ? q.best : -1;
      var card = q && q.card && q.card.kind !== 'contra' ? q.card.kind : null;
      var counts = [0, 0, 0, 0];
      rows.forEach(function (a) { if (a.choice != null && counts[a.choice] != null) counts[a.choice]++; });
      var least = 0, most = 0;
      for (var ci = 1; ci < 4; ci++) { if (counts[ci] < counts[least]) least = ci; if (counts[ci] > counts[most]) most = ci; }
      var ptsOf = function (a) {
        var pts = 0;
        if (a.choice != null && a.choice === correct) pts = a.confident ? 150 : 100;
        else if (a.confident) pts = -25;
        if (a.choice != null && card === 'double') pts = pts * 2;
        else if (a.choice != null && card === 'half') pts = Math.round(pts / 2);
        if (a.choice != null && card === 'brave' && a.choice === least && counts[least] < Math.max(counts[most], 1)) pts += 50;
        if (a.choice != null && card === 'crowd' && a.choice === most && counts[most] > 0) pts += 40;
        return pts;
      };
      writeAll = function (list) {
        return Promise.all(list.map(function (a) {
          var pts = ptsOf(a);
          a.points = pts;
          return sb.from('qd_answers').update({ points: pts }).eq('room_code', r.code).eq('round_index', qi).eq('player_id', a.player_id);
        }));
      };
      return writeAll(rows);
    }).then(function () {
      // لفة تانية: أي إجابة وصلت في نفس اللحظة اللي الحساب كان شغال فيها بتتحسب كمان
      return sb.from('qd_answers').select('*').eq('room_code', r.code).eq('round_index', qi);
    }).then(function (res2) {
      if (res2.error) throw res2.error;
      return writeAll(res2.data || []);
    }).then(function () {
      return sb.from('qd_answers').select('*').eq('room_code', r.code);
    }).then(function (res) {
      if (res.error) throw res.error;
      var all = res.data || [];
      return Promise.all(S.players.map(function (p) {
        var mine = all.filter(function (a) { return a.player_id === p.player_id; });
        var score = mine.reduce(function (s, a) { return s + (a.points || 0); }, 0);
        var right = 0, conf = 0;
        mine.forEach(function (a) {
          var q = (r.questions || [])[a.round_index];
          if (q && a.choice === q.best && a.round_index !== Q.DEF_INDEX) right++;
          if (a.confident && a.round_index !== Q.DEF_INDEX) conf++;
        });
        return sb.from('qd_players').update({ score: score, correct_count: right, confident_count: conf }).eq('room_code', r.code).eq('player_id', p.player_id);
      }));
    }).then(function () {
      return Q.updateRoomIf({ status: 'reveal', phase_started_at: Q.now(), timer_ends_at: null }, { status: 'q', round_index: qi });
    }).then(function () { return Q.syncAll(); }).catch(fail);
  };

  Q.nextPhase = function (roundIdx) {
    var r = S.room, t = Q.now();
    var cur = (roundIdx == null ? r.round_index : roundIdx);
    var next = cur + 1;
    if (next < r.rounds) {
      return Q.updateRoomIf({ status: 'q', round_index: next, phase_started_at: t, timer_ends_at: t + r.timer_seconds * 1000 }, { status: 'reveal', round_index: cur })
        .then(function () { return Q.syncAll(); });
    }
    return Q.updateRoomIf({ status: 'travel', round_index: next, phase_started_at: t, timer_ends_at: null }, { status: 'reveal', round_index: cur })
      .then(function () { return Q.syncAll(); });
    return Q.updateRoomIf({ status: 'end', round_index: next, phase_started_at: t, timer_ends_at: null }, { status: 'reveal', round_index: cur })
      .then(function () { return Q.syncAll(); });
  };

  // جولة «لو رجع بيك الزمن»: المشاركة لوحدها بتدي نقط، وتغيير القرار مش بيتعاقب عليه
  Q.scoreTravel = function () {
    var r = S.room;
    return sb.from('qd_answers').select('*').eq('room_code', r.code).eq('round_index', Q.TRAVEL_INDEX).then(function (res) {
      if (res.error) throw res.error;
      var rows = res.data || [];
      return Promise.all(rows.map(function (a) {
        var pts = a.choice != null ? 40 : 0;
        return sb.from('qd_answers').update({ points: pts }).eq('room_code', r.code).eq('round_index', Q.TRAVEL_INDEX).eq('player_id', a.player_id);
      }));
    }).then(function () { return Q.recomputeTotals(); });
  };

  // مجموع كل النقط من صفوف الإجابات نفسها
  Q.recomputeTotals = function () {
    var r = S.room;
    return sb.from('qd_answers').select('*').eq('room_code', r.code).then(function (res) {
      if (res.error) throw res.error;
      var all = res.data || [];
      return Promise.all(S.players.map(function (p) {
        var score = all.filter(function (a) { return a.player_id === p.player_id; }).reduce(function (x, a) { return x + (a.points || 0); }, 0);
        return sb.from('qd_players').update({ score: score }).eq('room_code', r.code).eq('player_id', p.player_id);
      }));
    });
  };

  Q.scoreDefense = function () {
    var r = S.room, t = Q.now();
    return sb.from('qd_answers').select('*').eq('room_code', r.code).eq('round_index', Q.DEF_INDEX).then(function (res) {
      if (res.error) throw res.error;
      var rows = res.data || [];
      var counts = {};
      rows.forEach(function (a) { if (a.defense_vote_for) counts[a.defense_vote_for] = (counts[a.defense_vote_for] || 0) + 1; });
      // نقط الدفاع بتتكتب على صف اللاعب نفسه، والمجموع بيتحسب من الصفوف — عشان شاشة النتيجة ما تتناقضش
      return Promise.all(S.players.map(function (p) {
        var bonus = (counts[p.player_id] || 0) * 50;
        return sb.from('qd_answers').update({ points: bonus }).eq('room_code', r.code).eq('round_index', Q.DEF_INDEX).eq('player_id', p.player_id);
      }));
    }).then(function () {
      return Q.recomputeTotals();
    }).then(function () {
      return Q.updateRoomIf({ status: 'defense_result', phase_started_at: t, timer_ends_at: null }, { status: 'defense_vote' });
    }).then(function () { return Q.syncAll(); }).catch(fail);
  };

  /* ---------- مساعدات عرض ---------- */
  Q.myAnswer = function () {
    if (!S.room) return null;
    var idx = S.room.round_index;
    var out = null;
    S.answers.forEach(function (a) { if (a.player_id === S.me.id && a.round_index === idx) out = a; });
    return out;
  };
  Q.answersFor = function (idx) { return S.answers.filter(function (a) { return a.round_index === idx; }); };
  Q.playerById = function (id) { var p = null; S.players.forEach(function (x) { if (x.player_id === id) p = x; }); return p; };
  Q.sorted = function () { return S.players.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); }); };
  var COLORS = ['#B23A2E', '#0F5E5A', '#E3A008', '#6B4A2F', '#7A2E52', '#2F4858'];
  Q.color = function (i) { return COLORS[(i || 0) % COLORS.length]; };

  Q.stampSVG = function (size) {
    var s = size || 34;
    return '<svg viewBox="0 0 100 100" width="' + s + '" height="' + s + '" aria-hidden="true">' +
      '<defs><filter id="rgh"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter></defs>' +
      '<g filter="url(#rgh)"><circle cx="50" cy="50" r="45" fill="none" stroke="#F5C24B" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="37" fill="none" stroke="#F5C24B" stroke-width="1.6"/>' +
      '<path id="tp" d="M50,50 m-30,0 a30,30 0 1,1 60,0" fill="none"/>' +
      '<text font-family="Plex Arabic,sans-serif" font-size="10" font-weight="600" fill="#F5C24B" letter-spacing="1.2">' +
      '<textPath href="#tp" startOffset="6%">لعبة القعدة المصرية</textPath></text>' +
      '<text x="50" y="57" text-anchor="middle" font-family="Baloo Bhaijaan 2,sans-serif" font-size="30" font-weight="800" fill="#F4F1FF">قعدة</text>' +
      '</g></svg>';
  };

  /* ---------- الخروج من القعدة ---------- */
  Q.leaveInfo = function () {
    var r = S.room;
    if (!r) return null;
    var others = S.players.filter(function (p) { return p.player_id !== S.me.id; });
    return { isHost: !!S.me.isHost, others: others, alone: others.length === 0, next: others[0] || null };
  };

  Q.askLeave = function () {
    var info = Q.leaveInfo();
    if (!info) return;
    var body;
    if (info.isHost && info.alone) {
      body = 'انت آخر واحد في القعدة. لو خرجت، القعدة هتقفل خلاص والكود يبقى مش شغال.';
    } else if (info.isHost) {
      body = 'انت المشرف. لو خرجت، الإشراف بيروح لـ' + Q.esc(info.next.name) + ' والقعدة تكمل عادي من غيرك.';
    } else {
      body = 'هتخرج من القعدة. لو حبيت ترجع تاني هتحتاج الكود من صاحبك.';
    }
    var ov = document.createElement('div');
    ov.className = 'sheet-wrap';
    ov.innerHTML = '<div class="sheet">' +
      '<h3>خروج من القعدة</h3>' +
      '<p class="small muted">' + body + '</p>' +
      '<div class="btn-row">' +
        '<button class="btn danger" data-lv="yes">أيوه، اخرج</button>' +
        '<button class="btn ghost" data-lv="no">لا، أكمل</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-lv]');
      if (!b) { if (ev.target === ov) ov.remove(); return; }
      ov.remove();
      if (b.getAttribute('data-lv') === 'yes') Q.doLeave();
    });
  };

  Q.doLeave = function () {
    var r = S.room;
    if (!r) return Q.leaveLocal();
    var info = Q.leaveInfo();
    var mine = S.me.id;
    var chain = Promise.resolve();
    if (info && info.isHost) {
      if (info.alone) {
        chain = chain.then(function () {
          return sb.from('qd_rooms').update({ status: 'end', phase_started_at: Q.now(), timer_ends_at: null }).eq('code', r.code);
        });
      } else {
        chain = chain.then(function () {
          return sb.from('qd_players').update({ is_host: true }).eq('room_code', r.code).eq('player_id', info.next.player_id);
        }).then(function () {
          return sb.from('qd_rooms').update({ host_secret: null }).eq('code', r.code);
        });
      }
    }
    chain = chain.then(function () {
      return sb.from('qd_players').delete().eq('room_code', r.code).eq('player_id', mine);
    }).catch(function (e) { console.error(e); });
    return chain.then(function () { Q.leaveLocal(); });
  };

  Q.askNewRoom = function () {
    var inRoomNow = !!S.room;
    var ov = document.createElement('div');
    ov.className = 'sheet-wrap';
    ov.innerHTML = '<div class="sheet">' +
      '<h3>كود جديد</h3>' +
      '<p class="small muted">' + (inRoomNow
        ? 'هنفتح قعدة جديدة بكود جديد بنفس اسمك، والقعدة اللي انت فيها هتتساب. تحب؟'
        : 'هنفتح قعدة جديدة بكود جديد بنفس اسمك.') + '</p>' +
      '<div class="btn-row">' +
        '<button class="btn" data-nr="yes">أيوه، كود جديد</button>' +
        '<button class="btn ghost" data-nr="no">لا، خليني</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-nr]');
      if (!b) { if (ev.target === ov) ov.remove(); return; }
      ov.remove();
      if (b.getAttribute('data-nr') === 'yes') Q.newRoom();
    });
  };

  Q.newRoom = function () {
    var name = (S.me.name || lastName() || '').trim();
    if (!name) { S.err = 'اكتب اسمك الأول عشان نفتح كود جديد.'; S.view = 'home'; render(); return; }
    var opts = { rounds: 10, timer: 20, defense: true };
    if (!S.room) { Q.createRoom(name, opts); return; }
    Q.doLeave().then(function () { Q.createRoom(name, opts); });
  };

  /* ---------- طرد لاعب (المشرف بس) ---------- */
  Q.askKick = function (pid, name) {
    var ov = document.createElement('div');
    ov.className = 'sheet-wrap';
    ov.innerHTML = '<div class="sheet">' +
      '<h3>طرد من القعدة</h3>' +
      '<p class="small muted">هتشيل ' + Q.esc(name) + ' من القعدة دلوقتي، ومش هيرجع بنفس الجهاز. تحب؟</p>' +
      '<div class="btn-row"><button class="btn danger" data-kk="yes">أيوه، اطرده</button>' +
      '<button class="btn ghost" data-kk="no">لا، سيبه</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-kk]');
      if (!b) { if (ev.target === ov) ov.remove(); return; }
      ov.remove();
      if (b.getAttribute('data-kk') === 'yes') Q.kickPlayer(pid, name);
    });
  };

  Q.kickPlayer = function (pid, name) {
    if (!S.me.isHost || !S.room || !pid) return;
    var code = S.room.code;
    var wasTurn = false;
    try {
      var cur = Q.TOD && Q.TOD.isMode() ? Q.defenseOrder()[ (S.room.round_index || 0) % Math.max(1, Q.defenseOrder().length) ] : null;
      wasTurn = !!(cur && cur.player_id === pid);
    } catch (e) {}
    sb.from('qd_players').delete().eq('room_code', code).eq('player_id', pid).then(function (r) {
      if (r.error) { fail(r.error); return; }
      Q.toast('اتشال ' + (name || 'اللاعب') + ' من القعدة');
      // لو كان عليه الدور في صراحة وجرأة، الدور يعدي للي بعده
      if (wasTurn && Q.TOD && Q.TOD.isMode()) { Q.TOD.next(); return; }
      Q.syncAll();
    });
  };

  Q.kickedKey = function (code) { return 'qada.kicked.' + String(code || '').toUpperCase(); };
  Q.isKicked = function (code) { try { return localStorage.getItem(Q.kickedKey(code)) === '1'; } catch (e) { return false; } };
  Q.markKicked = function (code) { try { localStorage.setItem(Q.kickedKey(code), '1'); } catch (e) {} };

  Q.leaveLocal = function () {
    if (window.QVoice) window.QVoice.leave();
    if (window.QChat) window.QChat.clear();
    Q.stopPolling();
    Q.clearSession();
    S.room = null; S.players = []; S.answers = []; S.resume = null;
    S.me = { id: null, name: lastName(), isHost: false, hostSecret: null };
    S.view = 'home'; S.err = ''; S.online = false;
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    render();
  };

  /* ---------- الراوتر ---------- */
  function render() {
    var app = document.getElementById('app');
    var side = document.getElementById('barSide');
    var mark = document.getElementById('brandMark');
    if (mark && !mark.innerHTML) mark.innerHTML = Q.stampSVG(34);

    side.innerHTML = (S.room
      ? '<button class="leavebtn" data-act="account" title="حسابي">حسابي<i class="accdot" hidden></i></button>' +
        '<button class="leavebtn newcode" data-act="new-room" title="كود جديد">كود جديد</button>' +
        '<button class="leavebtn" data-act="leave-room" title="خروج">خروج</button>'
      : '<button class="leavebtn" data-act="account" title="حسابي">حسابي<i class="accdot" hidden></i></button>');
    if (S.room && S.me.id && !S.me.isHost) {
      var myRow = null;
      S.players.forEach(function (p) { if (p.player_id === S.me.id) myRow = p; });
      if (myRow && myRow.is_host) { S.me.isHost = true; saveSession(); }
    }

    var html = '';
    if (S.view === 'joinlink') html = Q.viewJoinLink();
    else if (S.view === 'join') html = Q.viewJoin();
    else if (!S.room || S.view === 'home') html = Q.viewHome();
    else if (S.room.status === 'lobby' && S.view === 'cats') html = Q.viewCats();
    else if (S.room.status === 'lobby' && S.view === 'settings') html = Q.viewSettings();
    else if (S.room.status === 'lobby') html = Q.viewLobby();
    else if (S.room.status === 'q') html = Q.viewQuestion();
    else if (S.room.status === 'reveal') html = Q.viewReveal();
    else if (S.room.status === 'travel') html = Q.viewTravel();
    else if (S.room.status === 'defense') html = Q.viewDefense();
    else if (S.room.status === 'defense_vote') html = Q.viewDefenseVote();
    else if (S.room.status === 'defense_result') html = Q.viewDefenseResult();
    else if (String(S.room.status).indexOf('tod_') === 0 && Q.TOD) html = Q.TOD.view();
    else if (S.room.status === 'domino' && Q.DM) html = Q.DM.view();
    else html = Q.viewEnd();

    if (app.innerHTML !== html) app.innerHTML = html;
    if (Q.afterRender) Q.afterRender();
    if (window.QChat) window.QChat.refresh();
    if (window.QACC) window.QACC.heartbeat();
    if (window.QVoice) {
      var turn = Q.defenseTurn();
      window.QVoice.duck(!!turn && !!turn.player && turn.player.player_id === S.me.id);
      window.QVoice.refresh();
    }
  }
  Q.render = render;

  /* ---------- شاشة البيت ---------- */
  Q.viewHome = function () {
    return '' +
      '<section class="center" style="padding:6px 0 4px">' +
        '<div style="display:inline-block;transform:rotate(-4deg);margin-bottom:6px">' + Q.stampSVG(96) + '</div>' +
        '<h1 style="font-size:46px;letter-spacing:-1.5px;margin-top:2px">قعدة</h1>' +
        '<p class="small muted" style="margin-top:6px;max-width:300px;margin-inline:auto">أسئلة سهلة من حياتنا، والقعدة تحلو. ' +
        'اللي بيحسم صح بياخد النقط، والسرعة مش مهمة.</p>' +
      '</section>' +
      '<div class="squiggle"></div>' +
      (S.err ? '<div class="err">' + Q.esc(S.err) + '</div>' : '') +
      '<label class="field"><span class="lbl">اسمك في القعدة</span>' +
        '<input type="text" id="nameInput" maxlength="14" placeholder="اكتب اسمك" autocomplete="nickname" value="' + Q.esc(S.me.name || '') + '"></label>' +
      '<div class="btn-row" style="margin-top:14px">' +
        '<button class="btn" data-act="host-open">اعمل كود جديد</button>' +
        '<button class="btn ghost" data-act="join-open">ادخل بكود</button>' +
      '</div>' +
      (S.resume ? '<div class="board resume"><h3>فيه قعدة محفوظة</h3>' +
        '<p class="small muted" style="margin:2px 0 10px">آخر قعدة كنت فيها: <b style="color:var(--gold2)">' + Q.esc(S.resume.code) + '</b>. ' +
        'مش هدخلك فيها لوحدي، اختار.</p>' +
        '<div class="btn-row"><button class="btn" data-act="resume-room">ارجع للقعدة دي</button>' +
        '<button class="btn ghost sm" data-act="drop-session">اطلع منها</button></div></div>' : '') +

      '<div class="board"><h3>اللي جاي في القعدة</h3>' +
        '<p class="small muted">جولات على الماشي، كل جولة سؤال واحد بأربع إجابات، وبعد كل سؤال تشوف الناس جاوبت إيه. ' +
        'في الآخر جولة دفاع: تدافع عن إجابتك في سطر، واللي معاه أقوى دفاع ياخد نقط زيادة.</p></div>';
  };

  Q.viewJoin = function () {
    return '' +
      '<h2 style="font-size:28px">ادخل بكود</h2>' +
      '<p class="small muted" style="margin-top:6px">الكود ٦ حروف، صاحبك اللي فاتح القعدة هيبعتهولك.</p>' +
      (S.err ? '<div class="err">' + Q.esc(S.err) + '</div>' : '') +
      '<div class="field" style="margin-top:16px"><span class="lbl">كود القعدة</span>' +
        '<input type="text" id="codeInput" class="code-input" maxlength="6" inputmode="latin" placeholder="ABC123" autocomplete="off" spellcheck="false"></div>' +
      '<label class="field"><span class="lbl">اسمك</span>' +
        '<input type="text" id="nameInput" maxlength="14" placeholder="اكتب اسمك" value="' + Q.esc(S.me.name || '') + '"></label>' +
      '<div class="btn-row"><button class="btn" data-act="join-go"' + (S.pending ? ' disabled' : '') + '>يلا ندخل</button>' +
      '<button class="btn ghost sm" data-act="home">رجوع</button></div>';
  };

  /* ---------- لينك الدعوة: يدخل على طول بالكود ---------- */
  Q.viewJoinLink = function () {
    var code = S.linkCode || '';
    var nm = S.me.name || lastName() || '';
    return '' +
      '<h2 style="font-size:28px">ادخل القعدة</h2>' +
      '<p class="small muted" style="margin-top:6px">انت متعزم على قعدة ' + Q.esc(code) + '. اكتب اسمك وبس، مفيش كود تكتبه.</p>' +
      '<div class="ticket"><div class="ticket-inner">' +
        '<div class="ticket-label center">كود القعدة</div>' +
        '<div class="code sm">' + Q.esc(code) + '</div>' +
      '</div></div>' +
      (S.err ? '<div class="err">' + Q.esc(S.err) + '</div>' : '') +
      '<label class="field"><span class="lbl">اسمك في القعدة</span>' +
        '<input type="text" id="nameInput" maxlength="14" placeholder="اكتب اسمك" value="' + Q.esc(nm) + '"></label>' +
      '<div class="btn-row">' +
        '<button class="btn" data-act="joinlink-go"' + (S.pending ? ' disabled' : '') + '>يلا ندخل</button>' +
        '<button class="btn ghost sm" data-act="join-open">عندي كود تاني</button>' +
      '</div>';
  };

  /* ---------- اللوبي ---------- */
  Q.viewLobby = function () {
    var r = S.room, isHost = S.me.isHost;
    var chips = S.players.map(function (p) {
      var canKick = isHost && p.player_id !== S.me.id;
      return '<span class="pchip' + (p.player_id === S.me.id ? ' me' : '') + '">' +
        '<i class="dot" style="background:' + Q.color(p.color) + '"></i>' + Q.esc(p.name) +
        (p.is_host ? '<b class="crown">المشرف</b>' : '') +
        (canKick ? '<button class="kickbtn" data-act="kick" data-v="' + Q.esc(p.player_id) + '" data-n="' + Q.esc(p.name) + '">اطرد</button>' : '') +
        '</span>';
    }).join('');
    var f = String(r.focus || '');
    var todOnL = f.indexOf('tod:') === 0;
    var domOnL = f === 'domino';
    return '' +
      '<div class="spread"><h2 style="font-size:24px">القعدة جاهزة</h2><span class="sticker">' + Q.ar(S.players.length) + ' لاعب</span></div>' +
      '<div class="ticket"><div class="ticket-inner">' +
        '<div class="ticket-label center">كود القعدة — ابعته لصحابك</div>' +
        '<div class="code">' + Q.esc(r.code) + '</div>' +
        '<div class="center"><button class="btn ghost sm" data-act="copy-link" style="max-width:190px;margin-inline:auto">انسخ اللينك</button></div>' +
      '</div></div>' +
      '<h3 style="font-size:15px;margin-bottom:2px">اللاعبين</h3>' +
      '<div class="pchips">' + (chips || '<span class="small muted">لسه محدش دخل</span>') + '</div>' +
      '<h3 style="font-size:15px;margin:16px 0 8px">نلعب إيه؟</h3>' +
      '<div class="gamelist">' +
        [['quiz', 'أسئلة', !todOnL && !domOnL], ['tod:خفيف', 'صراحة وجرأة', todOnL], ['domino', 'دومينو', domOnL]].map(function (g) {
          return isHost
            ? '<button class="gamerow" data-act="pick-mode" data-v="' + g[0] + '" aria-pressed="' + g[2] + '">' + g[1] + '</button>'
            : '<div class="gamerow static">' + g[1] + '</div>';
        }).join('') +
      '</div>' +
      (isHost ? '' : '<div class="lobbyfoot"><div class="wait"><span class="dots"><i></i><i></i><i></i></span> مستنيين المشرف يختار اللعبة</div></div>');
  };

  Q.viewSettings = function () {
    var r = S.room, isHost = S.me.isHost;
    if (!isHost) return Q.viewLobby();
    var todOn = String(r.focus || '').indexOf('tod:') === 0;
    var domOn = String(r.focus || '') === 'domino';
    var lvl = todOn ? String(r.focus).slice(4) : 'خفيف';
    var focusName = (!r.focus || r.focus === 'all' || domOn || todOn) ? 'كل حاجة' : r.focus;
    var title = domOn ? 'دومينو' : (todOn ? 'صراحة وجرأة' : 'أسئلة');
    var body = '';
    if (domOn) {
      body += '<p class="acchint">اللي عنده أعلى دبل يبدأ، واللي يخلص قطعه الأول يكسب.</p>' +
        '<div class="setting"><span class="lbl">الخصم</span><div class="seg">' +
          '<button data-act="dm-bot" data-v="0" aria-pressed="' + (!r.dm_bot) + '">مع أصحابي</button>' +
          '<button data-act="dm-bot" data-v="1" aria-pressed="' + (!!r.dm_bot) + '">الكمبيوتر</button>' +
        '</div></div>' +
        '<div class="setting"><span class="lbl">عدد القطع لكل واحد</span><div class="seg" data-seg="pieces">' +
          [5, 7, 9].map(function (n) {
            return '<button data-act="dm-pieces" data-v="' + n + '" aria-pressed="' + ((r.dm_pieces || 7) === n) + '">' + Q.ar(n) + '</button>';
          }).join('') +
        '</div></div>';
    } else if (todOn) {
      body += '<div class="setting"><span class="lbl">نوع الكروت</span><div class="seg">' +
          ['خفيف', 'متوسط', 'جريء'].map(function (x) {
            return '<button data-act="mode" data-v="tod:' + x + '" aria-pressed="' + (lvl === x) + '">' + Q.esc(x) + '</button>';
          }).join('') +
        '</div></div>';
    } else {
      body += '<button class="btn ghost" data-act="open-cats" style="margin-bottom:4px">الأصناف — ' + Q.esc(focusName) + '</button>' +
        '<div class="setting"><span class="lbl">عدد الجولات</span><div class="seg" data-seg="rounds">' +
          [5, 10, 15].map(function (n) { return '<button data-act="rounds" data-v="' + n + '" aria-pressed="' + (r.rounds === n) + '">' + Q.ar(n) + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="setting"><span class="lbl">وقت السؤال (ثانية)</span><div class="seg" data-seg="timer">' +
          [15, 20, 25, 30].map(function (n) { return '<button data-act="timer" data-v="' + n + '" aria-pressed="' + (r.timer_seconds === n) + '">' + Q.ar(n) + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="setting"><span class="lbl">جولة الدفاع</span><div class="seg">' +
          '<button data-act="defense" data-v="1" aria-pressed="' + (r.defense === true) + '">شغالة</button>' +
          '<button data-act="defense" data-v="0" aria-pressed="' + (r.defense === false) + '">مقفولة</button>' +
        '</div></div>';
    }
    body += '<div class="setting"><span class="lbl">الأصوات</span><div class="seg">' +
        '<button data-act="sound" data-v="1" aria-pressed="' + (Q.soundOn ? Q.soundOn() : true) + '">شغالة</button>' +
        '<button data-act="sound" data-v="0" aria-pressed="' + (Q.soundOn ? !Q.soundOn() : false) + '">مقفولة</button>' +
      '</div></div>';
    return '' +
      '<div class="spread"><h2 style="font-size:22px">إعدادات ' + title + '</h2>' +
        '<button class="btn ghost sm" data-act="back-lobby" style="width:auto">رجوع</button></div>' +
      body +
      '<div class="lobbyfoot"><button class="btn" data-act="start"' + (S.players.length < 1 ? ' disabled' : '') + '>يلا نبدأ</button></div>';
  };

  Q.viewCats = function () {
    var r = S.room;
    if (!S.me.isHost) return Q.viewLobby();
    var cats = window.QADA_CATS || [];
    var rows = '<button class="catbtn" data-act="focus" data-v="all" aria-pressed="' + (!r.focus || r.focus === 'all') + '">كل حاجة</button>' +
      cats.map(function (c) {
        return '<button class="catbtn" data-act="focus" data-v="' + Q.esc(c) + '" aria-pressed="' + (r.focus === c) + '">' + Q.esc(c) + '</button>';
      }).join('');
    return '<div class="spread"><h2 style="font-size:22px">القعدة في إيه؟</h2>' +
        '<button class="btn ghost sm" data-act="back-settings" style="width:auto">رجوع</button></div>' +
      '<div class="catlist">' + rows + '</div>';
  };
  Q.copyLink = function () {
    var link = location.origin + location.pathname + '#' + S.room.code;
    var done = function () { Q.toast('اتنسخ اللينك'); };
    if (navigator.share) { navigator.share({ title: 'قعدة', text: 'تعالى نلعب قعدة', url: link }).then(done).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(done).catch(function () { Q.toast(link, 5000); return; });
    else Q.toast(link, 5000);
  };

  /* ---------- التشغيل ---------- */
  Q.boot = function () {
    syncClock().then(function () {
      var s = readSession();
      var h = (location.hash || '').replace('#', '').toUpperCase();
      var hashOk = /^[A-Z0-9]{6}$/.test(h);
      /* لينك دعوة لقعدة تانية غير اللي في الجلسة: اللينك هو اللي يكسب */
      var sameAsHash = !!(s && s.code && hashOk && String(s.code).toUpperCase() === h);
      if (s && s.code && hashOk && !sameAsHash) s = null;
      if (s && s.code && sameAsHash) {
        S.me.id = s.id; S.me.name = s.name || ''; S.me.isHost = !!s.isHost; S.me.hostSecret = s.hostSecret || null;
        Q.fetchRoom(s.code).then(function (room) {
          if (!room) { Q.clearSession(); S.room = null; S.view = 'home'; render(); return; }
          Q.subscribe(); Q.startPolling();
          S.view = 'lobby'; render();
          return Q.syncAll();
        }).catch(function () { S.view = 'home'; render(); });
        return;
      }
      if (hashOk) {
        S.linkCode = h; S.pending = true; S.view = 'joinlink'; render();
        Q.fetchRoom(h).then(function (room) {
          S.pending = false;
          if (!room) { S.err = 'مفيش قعدة بالكود ده. راجع الكود مع صاحبك، أو ادخل بكود تاني.'; S.view = 'home'; render(); return; }
          if (room.status === 'end') { S.err = 'القعدة دي خلصت. اطلب من صاحبك يفتح قعدة جديدة.'; S.view = 'home'; render(); return; }
          if (Q.isKicked(h)) { S.err = 'انت اتطردت من القعدة دي. مش هتقدر ترجع فيها.'; S.view = 'home'; render(); return; }
          S.view = 'joinlink'; render();
          var n = document.getElementById('nameInput'); if (n) n.focus();
        }).catch(function () { S.pending = false; S.err = 'مش عارفين نوصل. بص على النت وحاول تاني.'; S.view = 'home'; render(); });
        return;
      }
      if (s && s.code) { S.resume = { code: s.code, name: s.name || '' }; S.me.name = s.name || lastName(); }
      S.view = 'home'; render();
    });
  };

  // استرجاع القعدة المحفوظة بالزرار، مش لوحده
  Q.resumeSaved = function () {
    var s = readSession();
    if (!s || !s.code) { S.resume = null; render(); return; }
    S.me.id = s.id; S.me.name = s.name || ''; S.me.isHost = !!s.isHost; S.me.hostSecret = s.hostSecret || null;
    S.pending = true; render();
    Q.fetchRoom(s.code).then(function (room) {
      S.pending = false;
      if (!room) { Q.clearSession(); S.resume = null; S.err = 'القعدة المحفوظة مش موجودة خلاص.'; S.view = 'home'; render(); return; }
      if (room.status === 'end') { Q.clearSession(); S.resume = null; S.err = 'القعدة اللي كانت محفوظة خلصت. افتح قعدة جديدة.'; S.view = 'home'; render(); return; }
      S.resume = null; S.err = '';
      Q.subscribe(); Q.startPolling();
      S.view = 'lobby';
      try { history.replaceState(null, '', '#' + room.code); } catch (e) {}
      render();
      Q.syncAll();
    }).catch(function () { S.pending = false; S.err = 'مش قادرين نوصل. جرّب تاني.'; render(); });
  };

  Q.dropSaved = function () { Q.clearSession(); S.resume = null; S.me = { id: null, name: lastName(), isHost: false, hostSecret: null }; render(); };

  /* ---------- الأحداث ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    var v = t.getAttribute('data-v');
    if (act === 'host-open') {
      var nm = (document.getElementById('nameInput') || {}).value || '';
      nm = nm.trim();
      if (!nm) { Q.toast('اكتب اسمك الأول'); return; }
      S.me.name = nm;
      Q.createRoom(savedNm(nm), { rounds: 10, timer: 20, defense: true });
    } else if (act === 'join-open') {
      S.err = ''; S.view = 'join'; render();
      setTimeout(function () { var c = document.getElementById('codeInput'); if (c) c.focus(); }, 40);
    } else if (act === 'home') {
      S.err = ''; S.view = 'home'; render();
    } else if (act === 'join-go') {
      var codeRaw = (document.getElementById('codeInput') || {}).value || '';
      var name = ((document.getElementById('nameInput') || {}).value || '').trim();
      var code = Q.normCode(codeRaw);
      S.err = '';
      if (!code.length) { S.err = 'اكتب كود القعدة الأول. الكود ٦ حروف زي A7K2Q9.'; render(); return; }
      if (code.length !== 6) { S.err = 'الكود ٦ حروف بالظبط، وانت كتبت ' + Q.ar(code.length) + '. راجع الكود مع صاحبك.'; render(); return; }
      if (!name) { S.err = 'اكتب اسمك عشان الناس تعرفك في القعدة.'; render(); return; }
      Q.joinRoom(code, savedNm(name));
    } else if (act === 'joinlink-go') {
      var nm2 = ((document.getElementById('nameInput') || {}).value || '').trim();
      if (!nm2) { Q.toast('اكتب اسمك'); return; }
      Q.joinRoom(S.linkCode, savedNm(nm2));
    } else if (act === 'copy-link') { Q.copyLink(); }
    else if (act === 'open-settings') { S.view = 'settings'; render(); }
    else if (act === 'pick-mode') { S.view = 'settings'; Q.updateRoom({ focus: v === 'quiz' ? 'all' : v }); }
    else if (act === 'dm-pieces') { Q.updateRoom({ dm_pieces: +v }); }
    else if (act === 'dm-bot') {
      var botOnV = v === '1';
      Q.updateRoom({ dm_bot: botOnV }).then(function () {
        if (botOnV) { if (Q.DM && Q.DM.ensureBot) Q.DM.ensureBot(); }
        else if (Q.DM && Q.DM.removeBot) Q.DM.removeBot();
      });
    }
    else if (act === 'open-cats') { S.view = 'cats'; render(); }
    else if (act === 'back-lobby') { S.view = 'lobby'; render(); }
    else if (act === 'back-settings') { S.view = 'settings'; render(); }
    else if (act === 'leave-room') { Q.askLeave(); }
    else if (act === 'kick') { Q.askKick(t.getAttribute('data-v'), t.getAttribute('data-n')); }
    else if (act === 'account') { if (window.QACC) window.QACC.open(); }
    else if (act === 'new-room') { Q.askNewRoom(); }
    else if (act === 'resume-room') { Q.resumeSaved(); }
    else if (act === 'drop-session') { Q.dropSaved(); }
    else if (act === 'rounds') { Q.updateRoom({ rounds: +v }); }
    else if (act === 'timer') { Q.updateRoom({ timer_seconds: +v }); }
    else if (act === 'defense') { Q.updateRoom({ defense: v === '1' }); }
    else if (act === 'sound') { if (Q.soundSet) { Q.soundSet(!Q.soundOn()); render(); } }
    else if (act === 'react') { if (Q.sendReact) Q.sendReact(v); }
    else if (act === 'focus') { Q.updateRoom({ focus: v }); }
    else if (act === 'mode') { Q.updateRoom({ focus: v === 'quiz' ? 'all' : (v === 'tod' ? 'tod:خفيف' : v) }); }
    else if (act === 'start') {
      S.view = 'lobby';
      if (String(S.room.focus || '') === 'domino' && Q.DM) Q.DM.start();
      else if (String(S.room.focus || '').indexOf('tod:') === 0 && Q.TOD) Q.TOD.start();
      else Q.startMatch();
    }
    else if (Q.DM && Q.DM.handle(act, t)) { return; }
    else if (Q.TOD && Q.TOD.handle(act, t)) { return; }
    else if (Q.handleAction) { Q.handleAction(act, t); }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      var id = ev.target && ev.target.id;
      if (id === 'codeInput' || id === 'nameInput') {
        var go = document.querySelector('[data-act="join-go"],[data-act="host-open"]');
        if (go) { ev.preventDefault(); go.click(); }
      }
    }
  });

  Q.startMatch = function () {
    var r = S.room;
    if (S.pending) return;
    S.pending = true; render();
    sb.rpc('qd_pick', { p_rounds: r.rounds, p_focus: r.focus || 'all' }).then(function (res) {
      if (res.error) throw res.error;
      var qs = res.data || [];
      if (!qs.length) throw new Error('no-questions');
      var t = Q.now();
      // كارت مفاجأة في جولة في النص، وجولة تناقض بترجّع نفس المبدأ اللي بدأت بيه
      if (qs.length >= 3) {
        var kinds = ['double', 'half', 'brave', 'crowd'];
        var cardRound = 1 + Math.floor(Math.random() * (qs.length - 2));
        qs[cardRound].card = { kind: kinds[Math.floor(Math.random() * kinds.length)] };
        // جولة التناقض بتربط سؤالين من نفس التصنيف بس. لو مفيش، مفيش جولة تناقض خالص.
        var contra = -1;
        for (var j = qs.length - 1; j >= 2; j--) {
          if (j !== cardRound && qs[j].cat && qs[j].cat === qs[0].cat) { contra = j; break; }
        }
        if (contra > 0) qs[contra].card = { kind: 'contra', back: 0 };
      }
      return Q.updateRoom({
        status: 'q', round_index: 0, questions: qs, rounds: Math.min(r.rounds, qs.length),
        phase_started_at: t, timer_ends_at: t + r.timer_seconds * 1000
      });
    }).then(function () { S.pending = false; return Q.syncAll(); })
      .catch(function (e) {
        S.pending = false; console.error(e);
        Q.toast(e && e.message === 'no-questions' ? 'بنك الأسئلة فاضي دلوقتي' : 'مش قادرين نبدأ دلوقتي، حاول تاني');
        render();
      });
  };

  document.getElementById('brandHome').addEventListener('click', function (e) {
    e.preventDefault();
    if (S.room) { if (!confirm('تخرج من القعدة؟')) return; }
    Q.stopPolling(); Q.clearSession();
    S.room = null; S.players = []; S.answers = []; S.me.isHost = false; S.me.id = null;
    S.view = 'home'; S.err = ''; history.replaceState(null, '', location.pathname);
    render();
  });

  window.addEventListener('beforeunload', function () { /* الحالة محفوظة في السيرفر */ });
})();
