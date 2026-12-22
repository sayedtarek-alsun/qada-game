/* قعدة — الصوت الحي
   شبكة WebRTC كاملة بين اللاعبين، والتوقيع (signalling) ماشي على نفس قناة السوبابيز
   بتاعة الغرفة (broadcast event: vsig). مفيش سيرفر صوت ومفيش مفاتيح زيادة. */
(function () {
  var Q = window.Q;
  var V = window.QVoice = {};

  var pc = {};        // peerId -> RTCPeerConnection
  var audioEl = {};   // peerId -> <audio>
  var remoteAna = {}; // peerId -> analyser
  var levels = {};    // peerId -> 0..1
  var voices = {};    // peerId -> true لما يكون فاتح الميك
  var muteMap = {};   // peerId -> true لو مقفول
  var peerState = {}; // peerId -> 'new' | 'connecting' | 'connected' | 'failed'
  var localStream = null;
  var ac = null;
  var localAna = null;
  var localLevel = 0;
  var on = false;
  var muted = true;
  var ducked = false;
  var blocked = false;
  var starting = false;
  var bar = null, sinks = null, raf = null;
  var PREF = 'qada.mic';
  var gestured = false;
  var LOG = [];
  var toneGain = null;

  var candStats = { host: 0, srflx: 0, relay: 0, other: 0 };
  var remotePlay = {};   // peerId -> playing | blocked
  var lastFail = '';     // آخر سبب فشل للميك
  var diagEl = null;
  var helpEl = null;      // لوحة المساعدة اللي بتفضل لحد ما المشكلة تتحل
  var permCache = 'unknown'; // granted | denied | prompt | unknown

  function ua() { return navigator.userAgent || ''; }
  function inAppName() {
    var u = ua();
    if (/FBAN|FBAV|FB_IAB/i.test(u)) return 'فيسبوك';
    if (/Instagram/i.test(u)) return 'انستجرام';
    if (/WhatsApp/i.test(u)) return 'واتساب';
    if (/Line\//i.test(u)) return 'لاين';
    if (/Twitter/i.test(u)) return 'تويتر';
    if (/Snapchat/i.test(u)) return 'سناب';
    if (/TikTok|BytedanceWebview/i.test(u)) return 'تيك توك';
    if (/; wv\)/i.test(u) && /Android/i.test(u)) return 'متصفح جوه تطبيق';
    return '';
  }

  function withTimeout(pr, ms) {
    return Promise.race([pr, new Promise(function (_, rej) {
      setTimeout(function () { var e = new Error('mic-timeout'); e.name = 'TimeoutError'; rej(e); }, ms);
    })]);
  }

  function micFailMsg(e) {
    var n = (e && e.name) || '';
    var app = inAppName();
    if (!window.isSecureContext) return 'اللينك مش مؤمّن (https) فالمتصفح مش هيسمح بالمايك. افتح اللينك من كروم أو سفاري.';
    if (app) return 'انت فاتح اللينك من جوه تطبيق ' + app + '. المتصفحات اللي جوه التطبيقات بتمنع المايك. افتح اللينك من كروم أو سفاري.';
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
      return 'المتصفح مش سامح بالمايك. اضغط على علامة القفل جنب اللينك ← المايك ← اسمح، وبعدين اضغط «افتح الميك» تاني.';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError')
      return 'مفيش مايك متاح على الجهاز ده. اتأكد إن فيه مايك متوصل أو إن المايك مش مقفول من إعدادات الجهاز.';
    if (n === 'NotReadableError' || n === 'TrackStartError')
      return 'المايك مشغول بتطبيق تاني (مكالمة أو تسجيل صوت). اقفل التطبيق التاني وجرّب تاني.';
    if (n === 'OverconstrainedError') return 'إعدادات المايك مش مدعومة على الجهاز ده. جرّب متصفح تاني.';
    if (n === 'TimeoutError') return 'المتصفح فتح طلب المايك ومردش (غالبًا نافذة الإذن مستنية منك أو اتقفلت). اضغط «افتح الميك» تاني، ولو مفيش نافذة بتظهر اضغط على القفل جنب اللينك ← المايك ← اسمح.';
    if (n === 'unsupported') return 'المتصفح ده مش بيدعم المايك. افتح من كروم أو سفاري.';
    if (n === 'AbortError') return 'المتصفح قطع طلب المايك. اضغط «افتح الميك» تاني.';
    return 'مش عارف أفتح الميك (' + (n || 'خطأ مش معروف') + '). جرّب كروم أو سفاري.';
  }

  // نفس رسائل micFailMsg بس مقسومة: عنوان قصير + خطوات عملية
  function micFailHelp(e) {
    var n = (e && e.name) || '';
    var app = inAppName();
    if (!window.isSecureContext)
      return { title: 'اللينك مش مؤمّن', body: 'المتصفح مش هيسمح بالمايك على لينك مش https.', steps: ['افتح اللينك من كروم أو سفاري'], chrome: true };
    if (app)
      return { title: (app === 'متصفح جوه تطبيق' ? 'انت جوه متصفح تطبيق' : 'انت جوه متصفح ' + app),
        body: 'المتصفحات اللي جوه التطبيقات بتمنع المايك.', steps: ['دوس «افتح في كروم» تحت', 'أو انسخ اللينك وافتحه من كروم نفسه'], chrome: true };
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
      return { title: 'المتصفح رافض المايك', body: 'الإذن مقفول للينك ده. سماحه بيتم من إعدادات المتصفح نفسه.', steps: ['دوس على علامة القفل (أو ⓘ) جنب اللينك فوق', 'اختار «الميكروفون»', 'اختار «سماح»', 'ارجع هنا ودوس «جرّب تاني»'], chrome: true };
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError')
      return { title: 'مفيش مايك في الجهاز', body: 'المتصفح مش لاقي مايك.', steps: ['لو المايك سلك أو بلوتوث، وصّله وجرّب تاني', 'اتأكد إن المايك مش مقفول من إعدادات الجهاز'], chrome: false };
    if (n === 'NotReadableError' || n === 'TrackStartError')
      return { title: 'المايك مشغول', body: 'فيه تطبيق تاني فاتح المايك (مكالمة أو تسجيل).', steps: ['اقفل المكالمة أو تطبيق التسجيل', 'دوس «جرّب تاني»'], chrome: false };
    if (n === 'TimeoutError')
      return { title: 'المتصفح مستني إذنك', body: 'نافذة السماح ظهرت ومحدش رد عليها.', steps: ['لو النافذة لسه فوق، دوس «سماح»', 'لو مفيش نافذة: دوس القفل جنب اللينك ← الميكروفون ← سماح', 'دوس «جرّب تاني»'], chrome: true };
    if (n === 'unsupported')
      return { title: 'المتصفح ده مش بيدعم المايك', body: 'المتصفح القديم أو الجوه تطبيق مش بيدعم الصوت.', steps: ['افتح اللينك من كروم أو سفاري'], chrome: true };
    if (n === 'AbortError')
      return { title: 'المتصفح قطع طلب المايك', body: 'حصل قطع في الطلب قبل ما يخلص.', steps: ['دوس «جرّب تاني»'], chrome: false };
    return { title: 'الميك مش شغال', body: 'المتصفح رفض أو مش قادر يفتح المايك (' + (n || 'خطأ مش معروف') + ').', steps: ['دوس «جرّب تاني»', 'لو فضل كده، افتح اللينك من كروم'], chrome: true };
  }

  function log(x) { LOG.push((Date.now() % 100000) + ' ' + x); if (LOG.length > 80) LOG.shift(); }
  function pref() { try { return localStorage.getItem(PREF) === '1'; } catch (e) { return false; } }
  function setPref(v) { try { localStorage.setItem(PREF, v ? '1' : '0'); } catch (e) {} }
  function me() { return Q.S.me.id; }
  function inRoom() { return !!(Q.S.room && Q.S.me.id); }
  function players() { return (Q.S.players || []); }
  function others() { return players().filter(function (p) { return p.player_id !== me(); }); }

  /* ---------- الستريم المحلي ---------- */
  function toneStream() {
    // للمعاينة الآلية بس: نغمة بدل الميك لما مفيش مايك في المتصفح
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    var o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination();
    o.frequency.value = 440; g.gain.value = 0.08; o.connect(g); g.connect(d); o.start();
    toneGain = g;
    return d.stream;
  }

  function gotMic(stream) {
    localStream = stream;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (ac) {
      try {
        localAna = ac.createAnalyser(); localAna.fftSize = 512;
        if (window.QADA_TEST_MIC && toneGain) toneGain.connect(localAna);
        else ac.createMediaStreamSource(stream).connect(localAna);
      } catch (e) { log('ana ' + e); }
      if (ac.state === 'suspended') ac.resume().catch(function () {});
      log('ac ' + ac.state);
    }
    // أي قرين موجود من غير صوت: نضيف له التراك، وonnegotiationneeded هيعمل عرض جديد
    Object.keys(pc).forEach(function (id) { attachLocal(pc[id]); });
    applyEnabled();
  }

  function attachLocal(p) {
    if (!localStream || !p) return;
    var cur = p.getSenders().map(function (s) { return s.track; });
    var added = false;
    localStream.getAudioTracks().forEach(function (t) {
      if (cur.indexOf(t) < 0) { try { p.addTrack(t, localStream); added = true; } catch (e) {} }
    });
    if (added) log('track-added ' + (p._peerId || '?'));
    applyEnabled();
  }

  function applyEnabled() {
    if (!localStream) return;
    var live = !muted && !ducked;
    localStream.getAudioTracks().forEach(function (t) { t.enabled = live; });
  }

  /* ---------- الأقران (perfect negotiation) ---------- */
  var TURN_DEFAULT = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
  ];
  function iceConfig() {
    var t = window.QADA_TURN;
    var servers = (t && t.enabled !== false && t.iceServers && t.iceServers.length) ? t.iceServers : TURN_DEFAULT;
    return { iceServers: servers, iceCandidatePoolSize: 2, bundlePolicy: 'max-bundle' };
  }
  function hasTurn() {
    return RTC_CFG.iceServers.some(function (x) {
      var u = Array.isArray(x.urls) ? x.urls.join(' ') : String(x.urls);
      return u.indexOf('turn:') === 0 || u.indexOf('turns:') >= 0 || u.indexOf(' turn:') >= 0;
    });
  }
  function turnUsed() { return candStats.relay > 0; }
  var RTC_CFG = iceConfig();
  log('ice-servers ' + RTC_CFG.iceServers.length + ' turn=' + (RTC_CFG.iceServers.some(function (x) { return String(x.urls).indexOf('turn') === 0 || String(x.urls).indexOf('turns:') === 0 || (Array.isArray(x.urls) && x.urls.join(' ').indexOf('turn') >= 0); }) ? 'yes' : 'no'));

  function ensurePeer(id) {
    if (pc[id]) return pc[id];
    var p;
    try { p = new RTCPeerConnection(RTC_CFG); } catch (e) { log('pc-fail ' + e); return null; }
    pc[id] = p; p._peerId = id;
    peerState[id] = 'new';
    var polite = me() > id;   // الأكبر سنا بيستسلم في التعارض
    var candCount = 0;

    if (localStream) attachLocal(p);

    p.onicecandidate = function (ev) {
      if (!ev.candidate) { log('gather-end ' + id + ' cands=' + candCount); return; }
      candCount++;
      var ct = ev.candidate.type || 'other';
      if (candStats[ct] === undefined) candStats.other++; else candStats[ct]++;
      log('ice-out ' + id + ' #' + candCount + ' ' + (ev.candidate.type || '?') + '/' + (ev.candidate.protocol || '?'));
      sig('ice', id, ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate);
    };
    p.onicegatheringstatechange = function () { log('gather ' + p.iceGatheringState + ' ' + id); };
    p.oniceconnectionstatechange = function () { log('iceState ' + p.iceConnectionState + ' ' + id); };

    // ده اللي كان ناقص: أي تراك بيتضاف بعد أول تفاوض لازم يتعمل له عرض جديد
    p.onnegotiationneeded = function () {
      p.setLocalDescription().then(function () {
        log('offer-sent ' + id + ' ' + sdpInfo(p.localDescription));
        sig('offer', id, { sdp: p.localDescription });
      }).catch(function (e) { log('neg-fail ' + id + ' ' + e); });
    };

    p.ontrack = function (ev) {
      var st = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
      log('track-in ' + id);
      hookRemote(id, st);
    };

    p.onconnectionstatechange = function () {
      peerState[id] = p.connectionState;
      log('conn ' + p.connectionState + ' ' + id);
      if (p.connectionState === 'failed') {
        try { p.restartIce(); } catch (e) {}
      }
      draw();
    };
    return p;
  }

  function sdpInfo(d) {
    if (!d || !d.sdp) return 'no-sdp';
    var audio = /m=audio/.test(d.sdp) ? 'audio' : 'NO-AUDIO';
    var dir = /a=sendrecv/.test(d.sdp) ? 'sendrecv' : (/a=recvonly/.test(d.sdp) ? 'recvonly' : (/a=sendonly/.test(d.sdp) ? 'sendonly' : '?'));
    return d.type + '/' + audio + '/' + dir;
  }

  // المتصفح بيمنع تشغيل الصوت قبل أي لمسة من المستخدم
  function playAll() {
    Object.keys(audioEl).forEach(function (id) {
      var a = audioEl[id];
      if (!a) return;
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function (e) { log('play-retry-fail ' + id + ' ' + (e && e.name)); });
    });
  }
  V.playAll = playAll;

  function hookRemote(id, stream) {
    if (!audioEl[id]) {
      var a = document.createElement('audio');
      a.autoplay = true; a.playsInline = true; a.setAttribute('playsinline', '');
      a.style.display = 'none';
      sinks.appendChild(a);
      audioEl[id] = a;
    }
    audioEl[id].srcObject = stream;
    var pr = audioEl[id].play();
    if (pr && pr.then) pr.then(function () { remotePlay[id] = 'playing'; drawDiag(); })
      .catch(function (e) { remotePlay[id] = 'blocked'; log('play-blocked ' + id + ' ' + (e && e.name)); drawDiag(); });
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      var src = ac.createMediaStreamSource(stream);
      var an = ac.createAnalyser(); an.fftSize = 512; src.connect(an);
      remoteAna[id] = an;
      if (ac.state === 'suspended') ac.resume().catch(function () {});
    } catch (e) { log('remote-ana ' + e); }
  }

  function teardown(id) {
    if (pc[id]) { try { pc[id].close(); } catch (e) {} delete pc[id]; }
    if (audioEl[id]) { try { audioEl[id].srcObject = null; audioEl[id].remove(); } catch (e) {} delete audioEl[id]; }
    delete remoteAna[id]; delete levels[id]; delete voices[id]; delete muteMap[id]; delete peerState[id];
  }

  function sig(kind, to, data) {
    if (!Q.sig) return;
    Q.sig({ from: me(), to: to, kind: kind, data: data || null, t: Date.now() });
  }

  /* ---------- استقبال التوقيع ---------- */
  V.onSignal = function (m) {
    if (!m || !inRoom()) return;
    if (m.to && m.to !== me()) return;
    var from = m.from;
    if (!from || from === me()) return;

    if (m.kind === 'hello' || m.kind === 'hello-ack') {
      voices[from] = true;
      muteMap[from] = !!(m.data && m.data.muted);
      if (m.kind === 'hello') sig('hello-ack', from, { muted: muted });
      if (!on) { draw(); return; }
      ensurePeer(from);   // التراك بيتضاف وonnegotiationneeded بيبعت العرض
      draw();
      return;
    }
    if (m.kind === 'offer') {
      voices[from] = true;
      var p = ensurePeer(from);
      if (!p) return;
      var sd = (m.data && m.data.sdp) || null;
      var collision = p.signalingState !== 'stable';
      var polite = me() > from;
      log('offer-in ' + from + ' ' + sdpInfo(sd) + ' state=' + p.signalingState + (collision ? ' COLLISION' : ''));
      if (collision && !polite) { log('glare-ignore ' + from); return; }
      var chain = Promise.resolve();
      if (collision && polite) chain = chain.then(function () { return p.setLocalDescription({ type: 'rollback' }); });
      chain.then(function () { return p.setRemoteDescription(sd); })
        .then(function () { return p.setLocalDescription(); })
        .then(function () {
          log('answer-sent ' + from + ' ' + sdpInfo(p.localDescription));
          sig('answer', from, { sdp: p.localDescription });
        })
        .catch(function (e) { log('offer-handle-fail ' + e); });
      draw();
      return;
    }
    if (m.kind === 'answer') {
      var p2 = pc[from];
      if (p2 && (p2.signalingState === 'have-local-offer' || p2.signalingState === 'stable')) {
        var sd2 = (m.data && m.data.sdp) || null;
        p2.setRemoteDescription(sd2).then(function () { log('answer-ok ' + from); })
          .catch(function (e) { log('answer-fail ' + e); });
      } else { log('answer-no-pc state=' + (p2 && p2.signalingState)); }
      return;
    }
    if (m.kind === 'ice') {
      var p3 = pc[from];
      if (p3 && m.data) {
        try { p3.addIceCandidate(m.data).catch(function (e) { log('ice-fail ' + e); }); } catch (e) { log('ice-throw ' + e); }
      }
      return;
    }
    if (m.kind === 'state') {
      voices[from] = true; muteMap[from] = !!(m.data && m.data.muted);
      draw(); return;
    }
    if (m.kind === 'bye') { teardown(from); draw(); return; }
  };

  /* ---------- تشغيل/إيقاف الميك ---------- */
  V.start = function () {
    if (on || starting || !inRoom()) return Promise.resolve(on);
    starting = true; draw();
    var ask;
    if (window.QADA_TEST_MIC) { ask = Promise.resolve(toneStream()); }
    else if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      var raw;
      try {
        raw = navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
      } catch (e) { raw = Promise.reject(e); }
      // لو الإذن وصل متأخر بعد ما وقفنا الانتظار، بنستخدمه بدل ما نضيّع الميك
      raw.then(function (st) {
        if (!on && !localStream) {
          starting = false; blocked = false; on = true; muted = false; lastFail = '';
          hideHelp();
          gotMic(st); applyEnabled(); setPref(true);
          playAll();
          sig('hello', null, { muted: muted }); draw();
        }
      }).catch(function () {});
      // المتصفح ممكن يفضل مستني إذن للأبد — بنقطع الانتظار ونقول للمستخدم السبب
      ask = withTimeout(raw, 25000);
    } else { ask = Promise.reject(new Error('unsupported')); }
    return ask.then(function (st) {
      starting = false; blocked = false; on = true; muted = false;
      hideHelp();
      gotMic(st); applyEnabled(); setPref(true);
      log('mic-on');
      playAll();
      sig('hello', null, { muted: muted });
      draw();
      return true;
    }).catch(function (e) {
      starting = false; on = false; muted = true; blocked = true;
      setPref(false); draw();
      log('mic-fail ' + (e && e.name));
      lastFail = micFailMsg(e);
      showHelp(micFailHelp(e));   // اللوحة بتفضل لحد ما يحل المشكلة
      return false;
    });
  };

  V.mute = function () {
    if (!on) return;
    muted = true; applyEnabled(); setPref(false);
    sig('state', null, { muted: muted });
    draw();
  };

  V.unmute = function () {
    if (!on) return V.start();
    muted = false; blocked = false; applyEnabled(); setPref(true);
    sig('state', null, { muted: muted });
    draw();
  };

  V.toggle = function () { return muted ? V.unmute() : (V.mute(), Promise.resolve(false)); };

  V.leave = function () {
    sig('bye', null, null);
    Object.keys(pc).forEach(teardown);
    if (localStream) localStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
    localStream = null; localAna = null; localLevel = 0;
    on = false; muted = true; ducked = false; blocked = false;
    voices = {}; muteMap = {}; levels = {}; peerState = {};
    setPref(false); draw();
  };

  // الدفاع: اللي مش دوره بيتقفل ميكه مؤقتًا
  V.duck = function (isMyTurn) {
    var d = !isMyTurn;
    if (d === ducked) return;
    ducked = d; applyEnabled();
  };

  V.state = function () {
    return { on: on, muted: muted, blocked: blocked, starting: starting, ducked: ducked, voices: voices, muteMap: muteMap, levels: levels, peers: peerState };
  };
  V.isOn = function () { return on; };
  V.debug = function () {
    var out = {};
    Object.keys(pc).forEach(function (id) {
      out[id] = {
        state: pc[id].connectionState, ice: pc[id].iceConnectionState, signaling: pc[id].signalingState,
        lvl: levels[id] || 0, audio: !!audioEl[id],
        localTracks: pc[id].getSenders().filter(function (s) { return !!s.track; }).length,
        remoteTracks: pc[id].getReceivers().length
      };
    });
    return { on: on, muted: muted, blocked: blocked, local: localLevel, peers: out, voices: Object.keys(voices), log: LOG.slice(-30) };
  };

  /* ---------- لوحة المساعدة: بتفضل على الشاشة لحد ما المشكلة تتحل ---------- */
  function openInChromeUrl() {
    var code = (Q.S.room && Q.S.room.code) ? ('#' + Q.S.room.code) : '';
    var web = 'https://qa3dah-game.onrender.com/' + code;
    return 'intent://qa3dah-game.onrender.com/' + code +
      '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(web) + ';end';
  }
  function ensureHelp() {
    if (helpEl && helpEl.parentNode) return helpEl;
    helpEl = document.createElement('div');
    helpEl.id = 'michelp';
    helpEl.className = 'michelp';
    helpEl.hidden = true;
    document.body.appendChild(helpEl);
    helpEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-hact]');
      if (!b) return;
      ev.preventDefault();
      var a = b.getAttribute('data-hact');
      if (a === 'retry') { hideHelp(); V.start(); }
      else if (a === 'close') hideHelp();
    });
    return helpEl;
  }
  function hideHelp() { if (helpEl) helpEl.hidden = true; }
  function positionHelp() {
    if (!helpEl || helpEl.hidden) return;
    var bh = bar ? Math.round(bar.getBoundingClientRect().height) : 44;
    helpEl.style.bottom = (bh + 10) + 'px';
  }
  function needChrome() { return !!inAppName() || !/Chrome\//.test(ua()); }
  function showHelp(h) {
    var el = ensureHelp();
    var acts = '<button class="mh-btn" data-hact="retry">جرّب تاني</button>';
    if (h.chrome && /Android/i.test(ua()) && needChrome()) acts += '<a class="mh-btn ghost" href="' + openInChromeUrl() + '">افتح في كروم</a>';
    acts += '<button class="mh-btn ghost" data-hact="close">تمام</button>';
    el.innerHTML = '<div class="mh-t">' + Q.esc(h.title) + '</div>' +
      '<div class="mh-b">' + Q.esc(h.body) + '</div>' +
      (h.steps && h.steps.length ? '<ol class="mh-steps">' + h.steps.map(function (x) { return '<li>' + Q.esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      '<div class="mh-act">' + acts + '</div>';
    el.hidden = false;
    positionHelp();
  }
  V.help = function () { return helpEl ? { hidden: helpEl.hidden, text: helpEl.textContent } : null; };

  /* ---------- سطر التشخيص ---------- */
  function permState() {
    return new Promise(function (res) {
      try {
        if (!navigator.permissions || !navigator.permissions.query) return res('مش معروف');
        navigator.permissions.query({ name: 'microphone' }).then(function (p) {
          res({ granted: 'مسموح', denied: 'مرفوض', prompt: 'لسه بيسأل' }[p.state] || p.state);
        }).catch(function () { res('مش معروف'); });
      } catch (e) { res('مش معروف'); }
    });
  }

  function diagLines() {
    var pcs = Object.keys(pc);
    var ice = pcs.length ? pcs.map(function (id) { return (peerState[id] || 'new'); }).join(' / ') : 'مفيش قرين';
    var iceRaw = pcs.length ? pcs.map(function (id) { return pc[id].iceConnectionState; }).join(' / ') : '-';
    var remote = pcs.length ? pcs.map(function (id) {
      var n = pc[id].getReceivers().filter(function (r) { return !!r.track; }).length;
      return n + ' تراك·' + (remotePlay[id] || '-');
    }).join(' / ') : '-';
    var perm = window.__qPerm || '…';
    var others = (Q.S.players || []).length - 1;
    var sending = (localStream && !muted && localStream.getAudioTracks().length) ? 'بيتبعت' : (muted ? 'مكتوم' : 'مش بيتبعت');
    var conn, warn = '';
    if (!pcs.length) {
      conn = others > 0 ? ('فيه ' + Q.ar(others) + ' لاعب بس الاتصال لسه مبدأش') : 'مفيش حد تاني في القعدة';
      if (others > 0) warn = 'لو فضل كده: الاتصال مابينكم فشل.';
    } else {
      var sts = pcs.map(function (id) { return peerState[id] || 'new'; });
      var failed = sts.some(function (x) { return x === 'failed' || x === 'disconnected'; });
      var ok = sts.some(function (x) { return x === 'connected'; });
      conn = failed ? 'فيه حد بس الاتصال فشل' : (ok ? 'متصل' : 'بيحاول يتصل');
      if (failed) warn = 'المشكلة هنا: الاتصال بينك وبين اللاعب التاني فشل.';
    }
    var sum = 'الإذن: ' + perm + ' · الخادم: ' + conn + ' · الصوت: ' + sending;
    return [
      sum,
      'الميك: ' + (on ? (muted ? 'شغال ومكتوم' : 'شغال') : (starting ? 'بيجهّز' : (blocked ? 'مرفوض' : 'مقفول'))) +
        (localStream ? ' · ' + localStream.getAudioTracks().length + ' تراك' : ' · مفيش تراك'),
      'الإذن: ' + (window.__qPerm || '…') + ' · secure: ' + (window.isSecureContext ? 'أيوه' : 'لأ') +
        ' · getUserMedia: ' + (navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? 'موجود' : 'مش موجود'),
      'المتصفح: ' + (inAppName() || 'متصفح عادي'),
      'الاتصال: ' + ice + ' · ICE: ' + iceRaw,
      'المرشحين: host ' + candStats.host + ' · srflx ' + candStats.srflx + ' · relay ' + candStats.relay,
      'التحويل: ' + (!hasTurn() ? 'مفيش سيرفر وسيط — الاتصال لازم يكون مباشر (نفس الواي فاي أضمن)' : (turnUsed() ? 'سيرفر وسيط شغال ✓' : 'سيرفر وسيط متظبط بس لسه مش مستخدم')),
      (warn || ''),
      'الصوت الجاي: ' + remote,
      lastFail ? 'آخر مشكلة: ' + lastFail : ''
    ].filter(Boolean).join('\n');
  }

  var diagOpen = false;
  V.toggleDiag = function () { diagOpen = !diagOpen; drawDiag(true); draw(); };
  function drawDiag(forceShow) {
    if (forceShow) diagOpen = true;
    if (bar && inRoom() && diagOpen) {
      if (!diagEl) {
        diagEl = document.createElement('div');
        diagEl.className = 'vdiag inst';
      }
      var host = document.querySelector('.app') || document.body;
      if (diagEl.parentNode !== host) host.appendChild(diagEl);
      diagEl.style.display = 'block';
      document.body.classList.add('diagopen');
      var bh = bar ? Math.round(bar.getBoundingClientRect().height) : 44;
      diagEl.style.bottom = (bh + 6) + 'px';
      document.documentElement.style.setProperty('--diag', '0px');
      permState().then(function (p) { window.__qPerm = p; if (diagEl) diagEl.textContent = diagLines(); });
      diagEl.textContent = diagLines();
    } else if (diagEl) {
      diagEl.style.display = 'none';
      document.body.classList.remove('diagopen');
      document.documentElement.style.setProperty('--diag', '0px');
    }
  }
  V.diag = function () { drawDiag(true); return diagLines(); };

  /* ---------- متابعة إذن الميك: لو المستخدم سمح من إعدادات المتصفح، بنفتح لوحدنا ---------- */
  function permWatch() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return;
      navigator.permissions.query({ name: 'microphone' }).then(function (p) {
        permCache = p.state;
        window.__qPerm = { granted: 'مسموح', denied: 'مرفوض', prompt: 'لسه بيسأل' }[p.state] || p.state;
        p.onchange = function () {
          permCache = p.state;
          window.__qPerm = { granted: 'مسموح', denied: 'مرفوض', prompt: 'لسه بيسأل' }[p.state] || p.state;
          if (p.state === 'granted' && !on && !starting && inRoom()) { hideHelp(); V.start(); }
          else draw();
        };
      }).catch(function () {});
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (on || starting || !inRoom()) return;
    permWatch();
    if (blocked && permCache === 'granted') { hideHelp(); V.start(); }
  });

  /* ---------- الشريط ---------- */
  var cssDone = false;
  function injectCss() {
    if (cssDone) return;
    cssDone = true;
    var st = document.createElement('style');
    st.id = 'miccss';
    st.textContent = [
      '.michelp{position:fixed;inset-inline:10px;z-index:70;background:#1A1838;border:1px solid rgba(245,194,75,.5);',
      'border-radius:16px;padding:12px 14px;box-shadow:0 14px 34px rgba(0,0,0,.55);font-family:inherit;color:#F4F1FF}',
      '.michelp[hidden]{display:none !important}',
      '.michelp .mh-t{font-weight:800;font-size:16px;margin-bottom:4px;color:#F5C24B}',
      '.michelp .mh-b{font-size:13.5px;line-height:1.7;opacity:.92}',
      '.michelp .mh-steps{margin:8px 0 0;padding-inline-start:20px;font-size:13px;line-height:1.9;list-style-type:arabic-indic}',
      '.michelp .mh-act{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}',
      '.michelp .mh-btn{flex:1 1 auto;min-height:40px;display:flex;align-items:center;justify-content:center;',
      'border-radius:12px;border:1px solid rgba(255,255,255,.22);background:linear-gradient(180deg,rgba(124,92,252,.95),rgba(108,75,244,.85));',
      'color:#fff;font-family:inherit;font-weight:800;font-size:14px;padding:0 12px;text-decoration:none}',
      '.michelp .mh-btn.ghost{background:rgba(255,255,255,.06)}'
    ].join('');
    document.head.appendChild(st);
  }

  function build() {
    if (bar) return;
    injectCss();
    permWatch();
    sinks = document.createElement('div');
    sinks.id = 'vsinks'; sinks.style.display = 'none';
    document.body.appendChild(sinks);
    bar = document.createElement('div');
    bar.id = 'voicebar';
    bar.className = 'voicebar';
    document.body.appendChild(bar);
    bar.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-vact]');
      if (!b) return;
      var a = b.getAttribute('data-vact');
      if (a === 'mic') V.toggle();
      else if (a === 'diag') { diagOpen = !diagOpen; drawDiag(true); draw(); }
      else if (a === 'leave') V.leave();
      else if (a === 'retry') V.start();
    });
  }

  function micLabel() {
    if (starting) return 'مستنيين إذنك…';
    if (blocked) return permCache === 'denied' ? 'الميك مرفوض' : 'الميك مش شغال';
    if (!on) return 'افتح الميك';
    return muted ? 'الميك مقفول' : 'الميك مفتوح';
  }

  function draw() {
    build();
    drawDiag();
    var show = inRoom() && Q.S.view !== 'home' && Q.S.view !== 'join' && Q.S.view !== 'joinlink';
    bar.style.display = show ? 'flex' : 'none';
    document.body.classList.toggle('hasvoice', show);
    positionHelp();
    if (!show) return;
    var connWarn = '';
    if (on && others().length) {
      var anyFail = Object.keys(peerState).some(function (id) { return peerState[id] === 'failed' || peerState[id] === 'disconnected'; });
      var anyOk = Object.keys(peerState).some(function (id) { return peerState[id] === 'connected'; });
      if (anyFail && !anyOk) connWarn = '<span class="vchip bad">الصوت مش واصل — جرّبوا نفس الواي فاي</span>';
    }
    var chips = players().map(function (p) {
      var id = p.player_id, mine = id === me();
      var talking = (mine ? on && !muted && !ducked : voices[id] && !muteMap[id]) && (levels[id] || 0) > 0.05;
      var has = mine ? on : !!voices[id];
      var st = peerState[id];
      var bad = !mine && has && (st === 'failed' || st === 'disconnected');
      var wait = !mine && has && (st === 'new' || st === 'connecting');
      var tag = bad ? '<b class="vmute">مش واصل</b>' : (wait ? '<b class="vmute">بيوصل…</b>' : (has && !(mine ? muted : muteMap[id]) ? '' : '<b class="vmute">صامت</b>'));
      return '<span class="vchip' + (talking ? ' talk' : '') + (has ? '' : ' off') + (bad ? ' bad' : '') + '">' +
        '<i class="vdot" style="background:' + Q.color(p.color) + '"></i>' + Q.esc(p.name) + tag + '</span>';
    }).join('');
    bar.innerHTML =
      '<button class="vbtn' + (on && !muted ? ' live' : '') + '" data-vact="mic">' +
        '<span class="vico' + (on && !muted ? ' on' : '') + '"></span>' + micLabel() + '</button>' +
      '<div class="vwho">' + (connWarn + chips || (on ? '<span class="vchip alone">لوحدك — ابعت لينك القعدة لصاحبك عشان يسمعك</span>' : '')) + '</div>' +
      '<button class="vbtn ghost diagbtn" data-vact="diag" aria-label="تشخيص الميك">تشخيص</button>' +
      (on ? '<button class="vbtn ghost" data-vact="leave">اطلع من الصوت</button>' : '');
  }
  V.draw = draw;

  /* ---------- مستويات الصوت ---------- */
  function rms(an) {
    if (!an) return 0;
    var buf = new Uint8Array(an.fftSize);
    an.getByteTimeDomainData(buf);
    var s = 0;
    for (var i = 0; i < buf.length; i++) { var d = (buf[i] - 128) / 128; s += d * d; }
    return Math.sqrt(s / buf.length);
  }

  function tick() {
    if (!inRoom()) return;
    var changed = false;
    var lv = rms(localAna);
    if (Math.abs(lv - localLevel) > 0.02) { localLevel = lv; changed = true; }
    levels[me()] = localLevel;
    Object.keys(remoteAna).forEach(function (id) {
      var v = rms(remoteAna[id]);
      if (Math.abs((levels[id] || 0) - v) > 0.02) changed = true;
      levels[id] = v;
    });
    // لو المتصفح كان مانع التشغيل وبقى فيه لمسة، نعيد المحاولة
    if (gestured) {
      Object.keys(audioEl).forEach(function (id) {
        if (audioEl[id] && audioEl[id].paused && audioEl[id].srcObject) audioEl[id].play().catch(function () {});
      });
    }
    if (changed) draw();
  }

  V.refresh = function () { build(); draw(); if (!raf) raf = setInterval(tick, 220); };
  permState().then(function (p) { window.__qPerm = p; });

  /* أول لمسة في الصفحة: لو كان فاتح الميك قبل كده، نفتحه تاني */
  var armed = false;
  if (!armed) {
    armed = true;
    document.addEventListener('pointerdown', function once() {
      document.removeEventListener('pointerdown', once);
      gestured = true;
      playAll();
      if (pref() && inRoom() && !on && !blocked) V.start();
    }, { once: true });
    document.addEventListener('pointerdown', function () { gestured = true; playAll(); });
  }

  V.pref = pref;
})();
