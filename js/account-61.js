/* قعدة — حساب اللاعب والأصدقاء والحالة
   الكود (QD-XXXX) بيتولد أول مرة على الجهاز ويفضل معاه. الحالة والأصدقاء في سوبابيز
   (جداول qd_profiles و qd_friends — ملف schema-players.sql). لو الجداول لسه مش متشغّلة،
   الشاشة بتقول كده بوضوح ومبتكسرش أي حاجة في اللعب. */
(function () {
  var Q = window.Q;
  var A = window.QACC = {};

  var KEY = 'qada.key';
  var STATUS_KEY = 'qada.status';
  var ready = null;      // null = لسه، true/false بعد أول محاولة
  var panel = null;
  var friends = [];      // [{key,name,state,status,last_seen,dir}]
  var searchResults = null;  // نتايج البحث بالاسم [{player_key,name,status,last_seen}]
  var savedName = null;      // الاسم المحفوظ في الحساب (هو اللي بيفضل ثابت)
  var timer = null;
  var tab = 'me';            // me | friends | req
  var pending = 0;           // عدد طلبات الصداقة الجاية اللي مستنية
  var netErr = false;
  var invites = [];          // دعوات قعدة جاية ليّا
  var hiddenNow = false;     // اللاعب سايب الشاشة؟        // مشكلة نت/سيرفر مؤقتة (مش معناها إن الجداول ناقصة)

  // الرسالة بتاعة «شغّل schema-players.sql» تظهر بس لو الجدول نفسه مش موجود فعلًا
  function isSchemaErr(e) {
    if (!e) return false;
    var c = String(e.code || ''), m = String(e.message || '');
    return c === '42P01' || c === 'PGRST205' || /does not exist|schema cache|relation .* not found/i.test(m);
  }

  function sb() { return Q.sb; }
  function myKey() {
    var k = null;
    try { k = localStorage.getItem(KEY); } catch (e) {}
    if (!k) {
      var A2 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
      for (var i = 0; i < 4; i++) s += A2[Math.floor(Math.random() * A2.length)];
      k = 'QD-' + s;
      try { localStorage.setItem(KEY, k); } catch (e) {}
    }
    return k;
  }
  A.key = myKey;

  /* ---------- النقطة الحمرا على زرار «حسابي» ---------- */
  A.pending = function () { return pending; };
  A.paintBadge = function () {
    var n = pending;
    var nodes = document.querySelectorAll('[data-act="account"] .accdot');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (n > 0) { el.hidden = false; el.textContent = Q.ar(n > 9 ? 9 : n) + (n > 9 ? '+' : ''); }
      else { el.hidden = true; el.textContent = ''; }
    }
    var tabdot = document.querySelector('.acctabs .accdot');
    if (tabdot) { if (n > 0) { tabdot.hidden = false; tabdot.textContent = Q.ar(n); } else tabdot.hidden = true; }
  };

  function myStatus() {
    try { return localStorage.getItem(STATUS_KEY) || 'auto'; } catch (e) { return 'auto'; }
  }
  A.setStatus = function (v) {
    try { localStorage.setItem(STATUS_KEY, v); } catch (e) {}
    A.push();
    render();
  };

  function effectiveStatus() {
    if (hiddenNow) return 'away';                  // سايب الشاشة
    var s = myStatus();
    if (s !== 'auto') return s;                    // busy / away
    return (Q.S.room && Q.S.room.code) ? 'in_room' : 'online';
  }

  // نقطة الحالة: أخضر متصل · رمادي سايب الشاشة · أحمر مش واصل
  function dotOf(f) {
    var age = f.last_seen ? (Date.now() - new Date(f.last_seen).getTime()) / 1000 : 99999;
    if (age > 180) return 'red';
    if (f.status === 'away') return 'gray';
    if (f.status === 'busy') return 'busy';
    return 'green';
  }
  function dotLabel(f) {
    var d = dotOf(f);
    if (d === 'red') return 'مش واصل';
    if (d === 'gray') return 'سايب الشاشة';
    if (d === 'busy') return 'مشغول';
    return f.status === 'in_room' ? 'في قعدة' : 'متصل';
  }
  function statusLabel(s) {
    return { online: 'متصل', in_room: 'في قعدة', busy: 'مشغول', away: 'مش موجود' }[s] || 'متصل';
  }
  A.statusLabel = statusLabel;

  /* ---------- تحديث حالتي على السيرفر ---------- */
  // الاسم المحفوظ في الحساب هو المرجع، ومش بيتغير مع كل قعدة
  A.name = function () {
    return savedName || (Q.S.me && Q.S.me.name) || Q.lastName() || '';
  };
  A.loadName = function () {
    return sb().from('qd_profiles').select('name').eq('player_key', myKey()).maybeSingle().then(function (r) {
      if (r && r.data && r.data.name) {
        savedName = r.data.name;
        try { localStorage.setItem('qada.name', savedName); } catch (e) {}
        if (Q.S && Q.S.me) Q.S.me.name = savedName;
      }
      return savedName;
    }).catch(function () { return savedName; });
  };
  A.saveName = function (raw) {
    var n = String(raw || '').trim().replace(/\s+/g, ' ');
    if (n.length < 2) { toast('الاسم لازم يكون حرفين على الأقل'); return Promise.resolve(false); }
    if (n.length > 14) { toast('الاسم أطول من ١٤ حرف'); return Promise.resolve(false); }
    savedName = n;
    try { localStorage.setItem('qada.name', n); } catch (e) {}
    if (Q.S && Q.S.me) Q.S.me.name = n;
    return sb().from('qd_profiles').upsert({
      player_key: myKey(), name: n, status: effectiveStatus(),
      room_code: (Q.S.room && Q.S.room.code) || null, last_seen: new Date().toISOString()
    }, { onConflict: 'player_key' }).then(function (r) {
      if (r.error) { toast('مش عارف أحفظ الاسم دلوقتي، جرّب تاني'); return false; }
      toast('اسمك بقى ' + n);
      render();
      return true;
    }).catch(function () { toast('مش عارف أحفظ الاسم دلوقتي، جرّب تاني'); return false; });
  };

  A.push = function () {
    var name = String(A.name() || '').trim();
    if (!name) return Promise.resolve();
    var row = {
      player_key: myKey(), name: name, status: effectiveStatus(),
      room_code: (Q.S.room && Q.S.room.code) || null, last_seen: new Date().toISOString()
    };
    return sb().from('qd_profiles').upsert(row, { onConflict: 'player_key' }).then(function (r) {
      if (r.error) { ready = isSchemaErr(r.error) ? false : ready; netErr = !isSchemaErr(r.error); return false; }
      ready = true; netErr = false;
      if (!savedName) { savedName = name; try { localStorage.setItem('qada.name', name); } catch (e) {} }
      return true;
    }).catch(function () { netErr = true; return false; });
  };

  /* ---------- الأصدقاء ---------- */
  function loadFriends() {
    var me = myKey();
    return sb().from('qd_friends').select('*').or('from_key.eq.' + me + ',to_key.eq.' + me).then(function (r) {
      if (r.error) { ready = isSchemaErr(r.error) ? false : ready; netErr = !isSchemaErr(r.error); return []; }
      var rows = r.data || [];
      var others = rows.map(function (x) {
        return {
          key: x.from_key === me ? x.to_key : x.from_key,
          state: x.state,
          dir: x.from_key === me ? 'out' : 'in'
        };
      });
      var keys = others.map(function (o) { return o.key; });
      if (!keys.length) { friends = []; ready = true; pending = 0; A.paintBadge(); return []; }
      return sb().from('qd_profiles').select('*').in('player_key', keys).then(function (r2) {
        var prof = {};
        (r2.data || []).forEach(function (p) { prof[p.player_key] = p; });
        friends = others.map(function (o) {
          var p = prof[o.key] || {};
          return {
            key: o.key, state: o.state, dir: o.dir,
            name: p.name || 'لاعب', status: p.status || 'online',
            room_code: p.room_code || null,
            last_seen: p.last_seen || null
          };
        });
        ready = true;
        var was = pending;
        pending = friends.filter(function (f) { return f.state === 'pending' && f.dir === 'in'; }).length + invites.length;
        A.paintBadge();
        if (pending > was && was !== 0 && (!panel || panel.style.display === 'none')) toast('عندك طلب صداقة جديد');
        return friends;
      });
    }).catch(function () { netErr = true; return []; });
  }

  function normDigits(str) {
    return String(str || '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d)); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String('\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9'.indexOf(d)); });
  }

  // يبعت طلب صداقة بكود معروف
  function sendByKey(rawKey, shownName) {
    var k = normDigits(rawKey).replace(/\s+/g, '').toUpperCase().replace(/^QD-?/, 'QD-');
    if (!/^QD-[A-Z0-9]{4}$/.test(k)) { toast('الكود شكله QD-XXXX'); return Promise.resolve(false); }
    if (k === myKey()) { toast('ده كودك انت'); return Promise.resolve(false); }
    var known = friends.filter(function (f) { return f.key === k; })[0];
    if (known) {
      toast(known.state === 'accepted' ? 'انتوا أصحاب خلاص' : 'الطلب مبعوت قبل كده');
      return Promise.resolve(false);
    }
    return sb().from('qd_profiles').select('*').eq('player_key', k).maybeSingle().then(function (r) {
      if (r.error) { toast('الحسابات مش مفعّلة على السيرفر لسه'); return false; }
      if (!r.data) { toast('مفيش لاعب بالكود ده'); return false; }
      return sb().from('qd_friends').insert({ from_key: myKey(), to_key: k, state: 'pending' }).then(function (r2) {
        if (r2.error) { toast('الطلب مبعوت قبل كده'); return false; }
        searchResults = null;
        toast('بعتناه طلب صداقة لـ' + (shownName || r.data.name));
        return loadFriends().then(render);
      });
    });
  }

  // خانة واحدة: تقبل الاسم أو كود QD-XXXX
  A.addFriend = function (raw) {
    var q = String(raw || '').trim();
    if (!q) { toast('اكتب اسم اللاعب أو كوده'); return Promise.resolve(false); }
    var compact = normDigits(q).replace(/\s+/g, '').toUpperCase();
    if (/^QD-?[A-Z0-9]{4}$/.test(compact)) return sendByKey(compact);
    if (q.length < 2) { toast('اكتب حرفين على الأقل من الاسم'); return Promise.resolve(false); }
    return sb().from('qd_profiles').select('*').ilike('name', '%' + q + '%').limit(8).then(function (r) {
      if (r.error) { toast('الحسابات مش مفعّلة على السيرفر لسه'); return false; }
      var rows = (r.data || []).filter(function (p) { return p.player_key !== myKey(); });
      if (!rows.length) { searchResults = []; render(); toast('مفيش لاعب بالاسم ده. جرّب تكتب كوده QD-XXXX'); return false; }
      if (rows.length === 1) return sendByKey(rows[0].player_key, rows[0].name);
      searchResults = rows;
      render();
      return true;
    }).catch(function () { toast('حصلت مشكلة في البحث، جرّب تاني'); return false; });
  };

  A.accept = function (key) {
    return sb().from('qd_friends').update({ state: 'accepted' })
      .eq('from_key', key).eq('to_key', myKey()).then(function () { return loadFriends(); })
      .then(render);
  };
  A.decline = function (key) {
    return sb().from('qd_friends').update({ state: 'declined' })
      .eq('from_key', key).eq('to_key', myKey()).then(function () { return loadFriends(); })
      .then(render);
  };

  A.invite = function (key, name) { return sendInvite(key, name); };

  A.shareInvite = function () {
    if (!Q.S.room || !Q.S.room.code) { toast('انت مش في قعدة دلوقتي. اعمل «كود جديد» الأول'); return; }
    var link = location.origin + location.pathname + '#' + Q.S.room.code;
    if (navigator.share) {
      navigator.share({ title: 'قعدة', text: 'تعالى القعدة على قعدة', url: link }).catch(function () {});
      return;
    }
    if (navigator.clipboard) navigator.clipboard.writeText('تعالى القعدة: ' + link).then(function () { toast('اتنسخ لينك الدعوة، ابعته لصاحبك'); });
    else toast(link, 5000);
  };

  /* ---------- دعوات القعدة ---------- */
  function loadInvites() {
    var me = myKey();
    if (!me) return Promise.resolve([]);
    return sb().from('qd_invites').select('*').eq('to_key', me).eq('state', 'pending')
      .order('created_at', { ascending: false }).limit(20).then(function (r) {
        invites = r.error ? [] : (r.data || []);
        return invites;
      }).catch(function () { invites = []; return []; });
  }

  A.joinInvite = function (id, code) {
    if (!code) return;
    sb().from('qd_invites').update({ state: 'accepted' }).eq('id', id).then(function () {}).catch(function () {});
    try { localStorage.removeItem('qada.session'); } catch (e) {}
    location.hash = String(code).toUpperCase();
    location.reload();
  };

  A.dropInvite = function (id) {
    sb().from('qd_invites').update({ state: 'dismissed' }).eq('id', id).then(function () {
      return loadInvites();
    }).then(render);
  };

  function sendInvite(key, name) {
    if (!Q.S.room || !Q.S.room.code) { toast('انت مش في قعدة. اعمل كود جديد الأول وبعدين اعزمه'); return Promise.resolve(false); }
    return sb().from('qd_invites').upsert({
      from_key: myKey(), from_name: A.name() || 'لاعب',
      to_key: key, room_code: Q.S.room.code, state: 'pending'
    }, { onConflict: 'to_key,room_code' }).then(function (r) {
      if (r.error) { toast('مش عارف أبعت الدعوة دلوقتي'); return false; }
      toast('بعتنا دعوة لـ' + (name || 'صاحبك') + ' للقعدة');
      return true;
    }).catch(function () { toast('مش عارف أبعت الدعوة دلوقتي'); return false; });
  }

  /* ---------- رسايل خاصة بين الأصحاب (qd_messages بـroom_code فاضي) ---------- */
  var dm = { key: '', name: '', timer: null, el: null };

  A.openDm = function (key, name) {
    A.close();
    dm.key = key; dm.name = name || 'صاحبك';
    if (!dm.el) {
      dm.el = document.createElement('div');
      dm.el.className = 'chatpanel';
      dm.el.id = 'dmpanel';
      dm.el.innerHTML = '<div class="chathead"><b id="dmWho">رسايل</b>' +
          '<button class="chatx" type="button" data-dmx="close" aria-label="اقفل">×</button></div>' +
        '<div class="chatlist" id="dmlist"></div>' +
        '<form class="chatform" id="dmform">' +
          '<input type="text" id="dminput" maxlength="300" placeholder="اكتب رسالة…" autocomplete="off">' +
          '<button class="chatsend" type="submit">ابعت</button></form>';
      document.body.appendChild(dm.el);
      dm.el.querySelector('[data-dmx="close"]').addEventListener('click', function () { A.closeDm(); });
      dm.el.querySelector('#dmform').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var i = document.getElementById('dminput');
        var t = (i.value || '').trim();
        if (!t) return;
        i.value = '';
        A.dmSend(t);
      });
    }
    dm.el.classList.add('on');
    var who = document.getElementById('dmWho');
    if (who) who.textContent = dm.name;
    A.dmLoad();
    if (dm.timer) clearInterval(dm.timer);
    dm.timer = setInterval(function () { A.dmLoad(); }, 4000);
    setTimeout(function () { var i = document.getElementById('dminput'); if (i) i.focus(); }, 120);
  };

  A.closeDm = function () {
    if (dm.el) dm.el.classList.remove('on');
    if (dm.timer) { clearInterval(dm.timer); dm.timer = null; }
  };

  function dmTime(iso) {
    var d = new Date(iso), h = d.getHours(), m = d.getMinutes();
    var hh = h % 12 === 0 ? 12 : h % 12;
    return Q.ar(hh) + ':' + (m < 10 ? '٠' : '') + Q.ar(m) + ' ' + (h < 12 ? 'ص' : 'م');
  }

  A.dmLoad = function () {
    var me = myKey(), other = dm.key;
    if (!me || !other) return Promise.resolve();
    var pair = 'and(from_key.eq.' + me + ',to_key.eq.' + other + '),and(from_key.eq.' + other + ',to_key.eq.' + me + ')';
    return sb().from('qd_messages').select('*').is('room_code', null).or(pair)
      .order('created_at', { ascending: true }).limit(80).then(function (r) {
        var list = document.getElementById('dmlist');
        if (!list) return;
        if (r.error) { list.innerHTML = '<p class="chatempty">مش عارف أجيب الرسايل دلوقتي.</p>'; return; }
        var rows = r.data || [];
        if (!rows.length) { list.innerHTML = '<p class="chatempty">لسه مفيش رسايل. اكتب أول رسالة.</p>'; return; }
        list.innerHTML = rows.map(function (x) {
          var mine = x.from_key === me;
          return '<div class="chatmsg' + (mine ? ' mine' : '') + '">' +
            '<div class="chatmeta"><span class="chatname">' + Q.esc(mine ? 'انت' : (x.from_name || dm.name)) + '</span>' +
            '<span class="chattime">' + dmTime(x.created_at) + '</span></div>' +
            '<div class="chatbody">' + Q.esc(x.body) + '</div></div>';
        }).join('');
        list.scrollTop = list.scrollHeight;
      }).catch(function () {});
  };

  A.dmSend = function (text) {
    var me = myKey();
    if (!me || !dm.key) return Promise.resolve();
    return sb().from('qd_messages').insert({
      room_code: null, from_key: me, from_name: A.name() || 'لاعب', to_key: dm.key, body: text
    }).then(function (r) {
      if (r.error) { toast('مش عارف أبعت دلوقتي، جرّب تاني'); return; }
      A.dmLoad();
    }).catch(function () { toast('مش عارف أبعت دلوقتي، جرّب تاني'); });
  };

  function toast(m, ms) { if (Q.toast) Q.toast(m, ms); }

  /* ---------- الشاشة ---------- */
  function build() {
    if (panel) return;
    panel = document.createElement('div');
    panel.className = 'sheet-wrap accwrap';
    panel.style.display = 'none';
    document.body.appendChild(panel);
    panel.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-acc]');
      if (!t) { if (ev.target === panel) A.close(); return; }
      var act = t.getAttribute('data-acc'), v = t.getAttribute('data-v');
      if (act === 'close') A.close();
      else if (act === 'copy') { if (navigator.clipboard) navigator.clipboard.writeText(myKey()).then(function () { toast('اتنسخ كودك'); }); }
      else if (act === 'status') A.setStatus(v);
      else if (act === 'add') {
        var inp = document.getElementById('accAdd');
        A.addFriend(inp ? inp.value : '').then(function () { if (inp) inp.value = ''; });
      }
      else if (act === 'ask') sendByKey(v);
      else if (act === 'savename') { var ni = document.getElementById('accName'); A.saveName(ni ? ni.value : ''); }
      else if (act === 'accept') A.accept(v);
      else if (act === 'decline') A.decline(v);
      else if (act === 'invite') A.invite(v, t.getAttribute('data-n') || '');
      else if (act === 'share') A.shareInvite();
      else if (act === 'join') A.joinInvite(v, t.getAttribute('data-c') || '');
      else if (act === 'dropinv') A.dropInvite(v);
      else if (act === 'msg') { A.openDm(v, t.getAttribute('data-n') || ''); }
      else if (act === 'tab') { tab = v || 'me'; render(); }
    });
  }

  function ago(ts) {
    if (!ts) return '';
    var d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (d < 60) return 'دلوقتي';
    if (d < 3600) return Q.ar(Math.floor(d / 60)) + ' دقيقة';
    if (d < 86400) return Q.ar(Math.floor(d / 3600)) + ' ساعة';
    return Q.ar(Math.floor(d / 86400)) + ' يوم';
  }

  function rowBtns(f) {
    var inRoom = !!(Q.S.room && Q.S.room.code);
    return '<span class="accbtns">' +
      '<button class="btn ghost sm" data-acc="msg" data-v="' + Q.esc(f.key) + '" data-n="' + Q.esc(f.name) + '">رسالة</button>' +
      '<button class="btn sm" data-acc="invite" data-v="' + Q.esc(f.key) + '" data-n="' + Q.esc(f.name) + '">دعوة</button>' +
      '</span>';
  }

  function render() {
    build();
    if (panel.style.display === 'none') { A.paintBadge(); return; }
    var me = myKey();
    var accepted = friends.filter(function (f) { return f.state === 'accepted'; });
    var incoming = friends.filter(function (f) { return f.state === 'pending' && f.dir === 'in'; });
    var outgoing = friends.filter(function (f) { return f.state === 'pending' && f.dir === 'out'; });
    pending = incoming.length;

    var body = '';
    var note = netErr ? '<p class="acchint">مش عارف أوصل للسيرفر دلوقتي. بحاول تاني لوحدي، ولو فضلت كده اضغط تحديث.</p>' : '';
    if (ready === false) {
      body = '<div class="err">الحسابات والأصدقاء محتاجين تشغيل ملف <b>schema-players.sql</b> في سوبابيز مرة واحدة. اللعب نفسه شغال عادي.</div>';
    } else if (tab === 'me') {
      body =
        '<div class="accid"><span class="acckey" id="accKey">' + Q.esc(me) + '</span>' +
          '<button class="btn ghost sm" data-acc="copy">انسخ كودك</button></div>' +
        '<label class="field"><span class="lbl">اسمك في اللعبة</span>' +
          '<input id="accName" type="text" maxlength="14" value="' + Q.esc(A.name()) + '" autocomplete="off"></label>' +
        '<div class="btn-row"><button class="btn" data-acc="savename">احفظ الاسم</button></div>' +
        '<p class="acchint">الاسم ده بيتحفظ في حسابك، وهو اللي بيدور عليه أصحابك. مش بيتغير مع كل قعدة.</p>' +
        '<div class="setting"><span class="lbl">حالتك</span><div class="seg">' +
          [['auto', 'تلقائي'], ['busy', 'مشغول'], ['away', 'مش موجود']].map(function (x) {
            return '<button data-acc="status" data-v="' + x[0] + '" aria-pressed="' + (myStatus() === x[0]) + '">' + x[1] + '</button>';
          }).join('') +
        '</div><p class="acchint">حالتك دلوقتي: ' + statusLabel(effectiveStatus()) + '</p></div>';
    } else if (tab === 'friends') {
      body =
        '<label class="field"><span class="lbl">ضيف صاحب بالاسم أو بالكود</span>' +
          '<input id="accAdd" type="text" placeholder="اسم اللاعب أو QD-7X4K" autocomplete="off" spellcheck="false"></label>' +
        '<div class="btn-row"><button class="btn" data-acc="add">دوّر وابعت طلب</button></div>' +
        (searchResults ? '<h3 class="accH">نتايج البحث</h3>' +
          (searchResults.length ? searchResults.map(function (p) {
            return '<div class="accrow"><span><b>' + Q.esc(p.name) + '</b>' +
              '<span class="tiny muted" style="display:block">' + Q.esc(p.player_key) + ' · آخر ظهور ' + Q.esc(ago(p.last_seen)) + '</span></span>' +
              '<button class="btn sm" data-acc="ask" data-v="' + Q.esc(p.player_key) + '">ابعت طلب</button></div>';
          }).join('') : '<p class="small muted">مفيش لاعب بالاسم ده. اتأكد من الاسم أو جرّب كوده QD-XXXX.</p>') : '') +
        (accepted.length ? '<h3 class="accH">أصحابك (' + Q.ar(accepted.length) + ')</h3>' +
          accepted.map(function (f) {
            return '<div class="accrow"><span><b>' + Q.esc(f.name) + '</b><i class="accst ' + dotOf(f) + '"></i>' + Q.esc(dotLabel(f)) +
              '<span class="tiny muted"> · ' + Q.esc(ago(f.last_seen)) + '</span></span>' + rowBtns(f) + '</div>';
          }).join('') : '<p class="small muted">لسه مفيش أصحاب. ابعت طلب بالاسم أو بالكود من فوق.</p>') +
        (outgoing.length ? '<h3 class="accH">طلبات بعتها</h3>' + outgoing.map(function (f) {
          return '<div class="accrow"><span><b>' + Q.esc(f.name) + '</b><span class="tiny muted"> مستني قبول</span></span></div>';
        }).join('') : '');
    } else {
      var invRows = invites.map(function (x) {
        return '<div class="accrow"><span><b>' + Q.esc(x.from_name || 'لاعب') + '</b>' +
          '<span class="tiny muted" style="display:block">عازمك على قعدة · كود ' + Q.esc(x.room_code) + ' · ' + Q.esc(ago(x.created_at)) + '</span></span>' +
          '<span class="accbtns"><button class="btn sm" data-acc="join" data-v="' + Q.esc(String(x.id)) + '" data-c="' + Q.esc(x.room_code) + '">انضم</button>' +
          '<button class="btn ghost sm" data-acc="dropinv" data-v="' + Q.esc(String(x.id)) + '">شيل</button></span></div>';
      }).join('');
      var friendReq = incoming.length ? incoming.map(function (f) {
          return '<div class="accrow"><span><b>' + Q.esc(f.name) + '</b><span class="tiny muted" style="display:block">عايز يبقى صاحبك · ' + Q.esc(ago(f.last_seen)) + '</span></span>' +
            '<span class="accbtns"><button class="btn sm" data-acc="accept" data-v="' + Q.esc(f.key) + '">اقبل</button>' +
            '<button class="btn ghost sm" data-acc="decline" data-v="' + Q.esc(f.key) + '">لا</button></span></div>';
        }).join('') : '';
      body = (invRows ? '<h3 class="accH">دعوات القعدة</h3>' + invRows : '') +
        (friendReq ? '<h3 class="accH">طلبات صداقة</h3>' + friendReq : '') +
        (!invRows && !friendReq ? '<p class="small muted">مفيش طلبات جديدة.</p>' : '');
    }

    panel.innerHTML = '<div class="sheet accsheet">' +
      '<div class="acctop"><h3>حسابي</h3><button class="chatx" data-acc="close" aria-label="اقفل">×</button></div>' +
      '<div class="acctabs">' +
        '<button data-acc="tab" data-v="me" aria-pressed="' + (tab === 'me') + '">حسابي</button>' +
        '<button data-acc="tab" data-v="friends" aria-pressed="' + (tab === 'friends') + '">أصحابي</button>' +
        '<button data-acc="tab" data-v="req" aria-pressed="' + (tab === 'req') + '">الطلبات<i class="accdot" hidden></i></button>' +
      '</div>' +
      '<div class="accbody">' + note + body + '</div></div>';
    A.paintBadge();
  }

  A.open = function () {
    build();
    netErr = false;
    panel.style.display = 'flex';
    render();
    A.loadName().then(function () { return A.push(); })
      .then(function () { return Promise.all([loadFriends(), loadInvites()]); }).then(render);
    if (timer) clearInterval(timer);
    timer = setInterval(function () { Promise.all([loadFriends(), loadInvites()]).then(render); }, 8000);
  };
  A.close = function () {
    if (panel) panel.style.display = 'none';
    if (timer) { clearInterval(timer); timer = null; }
  };

  /* ---------- نبضة الحالة ---------- */
  A.heartbeat = function () { A.push(); };
  // النقطة بتترسم تاني بعد أي إعادة رسم للهيدر
  setInterval(function () { A.paintBadge(); }, 1500);
  // فحص الطلبات من برة «حسابي» كل ١٢ ثانية عشان النقطة تبان في أي وقت
  setInterval(function () {
    if (!Q.S.me || !Q.S.me.name) return;
    Promise.all([loadFriends(), loadInvites()]).then(function () {
      A.paintBadge();
      if (panel && panel.style.display !== 'none') render();   // لو اللوحة مفتوحة بتتحدث لوحدها
    });
  }, 12000);
  setInterval(function () { if (Q.S.me.name) A.push(); }, 20000);

  // لما يسيب الشاشة نعلّمه «سايب الشاشة»، ولما يرجع نرجّعه متصل
  document.addEventListener('visibilitychange', function () {
    hiddenNow = !!document.hidden;
    A.push();
  });
  window.addEventListener('blur', function () { hiddenNow = true; A.push(); });
  window.addEventListener('focus', function () { hiddenNow = false; A.push(); });
})();
