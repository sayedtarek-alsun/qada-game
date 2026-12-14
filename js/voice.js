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
  var localStream = null;
  var ac = null;
  var localAna = null;
  var localLevel = 0;
  var on = false;     // الميك بتاعي فاتح
  var muted = true;
  var ducked = false; // مقفول مؤقتًا وقت دفاع حد تاني
  var blocked = false;
  var starting = false;
  var bar = null, sinks = null, raf = null, loopT = null;
  var retried = {};
  var born = {};      // وقت إنشاء الاتصال بكل قرين
  var stuck = {};     // القرين مش واصل بعد ١٢ ثانية
  var LOG = [];
  function log(x) { LOG.push((Date.now() % 100000) + ' ' + x); if (LOG.length > 60) LOG.shift(); }
  var PREF = 'qada.mic';

  function pref() { try { return localStorage.getItem(PREF) === '1'; } catch (e) { return false; } }
  function setPref(v) { try { localStorage.setItem(PREF, v ? '1' : '0'); } catch (e) {} }
  function me() { return Q.S.me.id; }
  function inRoom() { return !!(Q.S.room && Q.S.me.id); }
  function players() { return (Q.S.players || []); }
  function others() { return players().filter(function (p) { return p.player_id !== me(); }); }

  /* ---------- الستريم المحلي ---------- */
  var toneGain = null;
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
    Object.keys(pc).forEach(function (id) { attachLocal(pc[id]); });
  }

  function attachLocal(p) {
    if (!localStream) return;
    var cur = p.getSenders().map(function (s) { return s.track; });
    localStream.getAudioTracks().forEach(function (t) {
      if (cur.indexOf(t) < 0) { try { p.addTrack(t, localStream); } catch (e) {} }
    });
    applyEnabled();
  }

  function applyEnabled() {
    if (!localStream) return;
    var live = !muted && !ducked;
    localStream.getAudioTracks().forEach(function (t) { t.enabled = live; });
  }

  /* ---------- الأقران ---------- */
  var RTC_CFG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ],
    iceCandidatePoolSize: 2,
    bundlePolicy: 'max-bundle'
  };
  var candCount = {};

  function ensurePeer(id) {
    if (pc[id]) return pc[id];
    var p;
    try { p = new RTCPeerConnection(RTC_CFG); } catch (e) { return null; }
    pc[id] = p; born[id] = Date.now();
    if (localStream) attachLocal(p);
    p.onicecandidate = function (ev) {
      if (!ev.candidate) { log('gather-end ' + id + ' cands=' + (candCount[id] || 0)); return; }
      candCount[id] = (candCount[id] || 0) + 1;
      var c = ev.candidate;
      log('ice-out ' + id + ' #' + candCount[id] + ' ' + (c.type || '?') + '/' + (c.protocol || '?') + ' ' + (c.address || ''));
      sig('ice', id, c.toJSON ? c.toJSON() : c);
    };
    p.onicegatheringstatechange = function () { log('gather ' + p.iceGatheringState + ' ' + id); };
    p.oniceconnectionstatechange = function () { log('iceState ' + p.iceConnectionState + ' ' + id); };
    p.ontrack = function (ev) {
      var st = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
      hookRemote(id, st);
    };
    p.onconnectionstatechange = function () {
      var s = p.connectionState;
      if (s === 'connected') { stuck[id] = false; draw(); }
      if (s === 'failed' || s === 'closed') {
        if (!retried[id]) { retried[id] = true; teardown(id); setTimeout(function () { if (voices[id] && on) ensurePeer(id); }, 1500); }
      }
    };
    return p;
  }

  function hookRemote(id, stream) {
    if (!audioEl[id]) {
      var a = document.createElement('audio');
      a.autoplay = true; a.playsInline = true; a.setAttribute('playsinline', '');
      a.style.display = 'none';
      sinks.appendChild(a);
      audioEl[id] = a;
    }
    audioEl[id].srcObject = stream;
    var pr = audioEl[id].play(); if (pr && pr.catch) pr.catch(function () {});
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      var src = ac.createMediaStreamSource(stream);
      var an = ac.createAnalyser(); an.fftSize = 512; src.connect(an);
      remoteAna[id] = an;
      if (ac.state === 'suspended') ac.resume().catch(function () {});
    } catch (e) {}
  }

  function teardown(id) {
    delete born[id]; delete stuck[id];
    if (pc[id]) { try { pc[id].close(); } catch (e) {} delete pc[id]; }
    if (audioEl[id]) { try { audioEl[id].srcObject = null; audioEl[id].remove(); } catch (e) {} delete audioEl[id]; }
    delete remoteAna[id]; delete levels[id]; delete retried[id];
  }

  function sig(kind, to, data) {
    if (!Q.sig) return;
    Q.sig({ from: me(), to: to, kind: kind, data: data || null, t: Date.now() });
  }

  function offerTo(id) {
    var p = ensurePeer(id);
    if (!p || p.signalingState !== 'stable') return;
    p.createOffer().then(function (o) { return p.setLocalDescription(o); })
      .then(function () { log('offer-made ' + id); sig('offer', id, { sdp: p.localDescription }); })
      .catch(function (e) { log('offer-fail ' + e); });
  }

  /* ---------- استقبال التوقيع ---------- */
  V.onSignal = function (m) {
    if (!m || !inRoom()) return;
    if (m.to && m.to !== me()) return;          // مش ليّا
    var from = m.from;
    if (!from || from === me()) return;
    if (m.kind === 'hello') {
      voices[from] = true; muteMap[from] = !!(m.data && m.data.muted);
      if (!on) { draw(); return; }
      ensurePeer(from);
      sig('hello-ack', from, { muted: muted });
      if (me() < from) offerTo(from);
      draw();
    } else if (m.kind === 'hello-ack') {
      voices[from] = true; muteMap[from] = !!(m.data && m.data.muted);
      if (!on) return;
      ensurePeer(from);
      if (me() < from) offerTo(from);
      draw();
    } else if (m.kind === 'offer') {
      voices[from] = true;
      var p = ensurePeer(from);
      if (!p) return;
      var sd = (m.data && m.data.sdp) || null;
      log('offer-in ' + from + ' ' + (sd && sd.type) + ' state=' + p.signalingState);
      p.setRemoteDescription(sd).then(function () { log('srd-ok'); return p.createAnswer(); })
        .then(function (a) { return p.setLocalDescription(a); })
        .then(function () { log('answer-sent'); sig('answer', from, { sdp: p.localDescription }); })
        .catch(function (e) { log('offer-handle-fail ' + e); });
      draw();
    } else if (m.kind === 'answer') {
      var p2 = pc[from];
      if (p2 && p2.signalingState === 'have-local-offer') {
        p2.setRemoteDescription((m.data && m.data.sdp) || null).then(function () { log('answer-ok'); }).catch(function (e) { log('answer-fail ' + e); });
      } else { log('answer-no-pc state=' + (p2 && p2.signalingState)); }
    } else if (m.kind === 'ice') {
      var p3 = pc[from];
      if (p3 && m.data) {
        log('ice-in ' + String((m.data && m.data.candidate) || '').slice(0, 40));
        try { p3.addIceCandidate(m.data).catch(function (e) { log('ice-fail ' + e); }); } catch (e) { log('ice-throw ' + e); }
      } else { log('ice-no-pc'); }
    } else if (m.kind === 'state') {
      voices[from] = true; muteMap[from] = !!(m.data && m.data.muted);
      draw();
    } else if (m.kind === 'bye') {
      delete voices[from]; delete muteMap[from];
      teardown(from); draw();
    }
  };

  /* ---------- تشغيل/إيقاف الميك ---------- */
  V.start = function () {
    if (on || starting || !inRoom()) return Promise.resolve(on);
    starting = true; draw();
    var ask;
    if (window.QADA_TEST_MIC) { ask = Promise.resolve(toneStream()); }
    else if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      ask = navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } else { ask = Promise.reject(new Error('unsupported')); }
    return ask.then(function (st) {
      starting = false; blocked = false; on = true; muted = false;
      gotMic(st); applyEnabled(); setPref(true);
      sig('hello', null, { muted: muted });
      others().forEach(function (p) { if (voices[p.player_id]) ensurePeer(p.player_id); });
      draw();
      return true;
    }).catch(function (e) {
      starting = false; on = false; muted = true; blocked = true;
      setPref(false); draw();
      var msg = 'المتصفح رفض الميك. افتحه من إعدادات الموقع، أو اكتب دفاعك بالكلام.';
      if (e && (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError')) msg = 'مفيش مايك متاح على الجهاز ده. تقدر تكتب دفاعك بالكلام.';
      if (Q.toast) Q.toast(msg, 6000);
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
    if (!on) { return V.start(); }
    muted = false; blocked = false; applyEnabled(); setPref(true);
    sig('state', null, { muted: muted });
    draw();
  };

  V.toggle = function () { return muted ? V.unmute() : (V.mute(), Promise.resolve(false)); };

  V.leave = function () {
    sig('bye', null, null);
    Object.keys(pc).forEach(teardown);
    if (localStream) { localStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); }
    localStream = null; localAna = null; localLevel = 0;
    on = false; muted = true; ducked = false; blocked = false;
    voices = {}; muteMap = {}; levels = {};
    setPref(false); draw();
  };

  // الدفاع: اللي مش دوره بيتقفل ميكه مؤقتًا، واللي دوره بيتفتح (لو هو فاتح الميك أصلًا)
  V.duck = function (isMyTurn) {
    var d = !isMyTurn;
    if (d === ducked) return;
    ducked = d; applyEnabled();
  };

  V.state = function () {
    return { on: on, muted: muted, blocked: blocked, starting: starting, ducked: ducked, voices: voices, muteMap: muteMap, levels: levels };
  };

  V.debug = function () {
    var out = {};
    Object.keys(pc).forEach(function (id) {
      out[id] = { state: pc[id].connectionState, ice: pc[id].iceConnectionState, lvl: levels[id] || 0, audio: !!audioEl[id] };
    });
    return { on: on, muted: muted, blocked: blocked, local: localLevel, peers: out, voices: Object.keys(voices), log: LOG.slice(-25) };
  };

  V.isOn = function () { return on; };

  /* ---------- الشريط ---------- */
  function build() {
    if (bar) return;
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
      else if (a === 'leave') V.leave();
      else if (a === 'retry') V.start();
    });
  }

  function micLabel() {
    if (starting) return 'بنجهّز الميك…';
    if (blocked) return 'الميك مقفول من المتصفح';
    if (!on) return 'افتح الميك';
    return muted ? 'الميك مقفول' : 'الميك مفتوح';
  }

  function draw() {
    build();
    var show = inRoom() && Q.S.view !== 'home' && Q.S.view !== 'join' && Q.S.view !== 'joinlink';
    bar.style.display = show ? 'flex' : 'none';
    document.body.classList.toggle('hasvoice', show);
    if (!show) return;
    var chips = players().map(function (p) {
      var id = p.player_id, mine = id === me();
      var talking = (mine ? on && !muted && !ducked : voices[id] && !muteMap[id]) && (levels[id] || 0) > 0.05;
      var has = mine ? on : !!voices[id];
      var bad = !mine && stuck[id];
      return '<span class="vchip' + (talking ? ' talk' : '') + (has ? '' : ' off') + (bad ? ' bad' : '') + '">' +
        '<i class="vdot" style="background:' + Q.color(p.color) + '"></i>' + Q.esc(p.name) +
        (bad ? '<b class="vmute">مش واصل</b>' : (has && !(mine ? muted : muteMap[id]) ? '' : '<b class="vmute">صامت</b>')) +
        '</span>';
    }).join('');
    bar.innerHTML =
      '<button class="vbtn' + (on && !muted ? ' live' : '') + '" data-vact="mic">' +
        '<span class="vico' + (on && !muted ? ' on' : '') + '"></span>' + micLabel() + '</button>' +
      '<div class="vwho">' + chips + '</div>' +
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
    Object.keys(pc).forEach(function (id) {
      if (!stuck[id] && born[id] && Date.now() - born[id] > 12000 && pc[id].connectionState !== 'connected') {
        stuck[id] = true;
        if (Q.toast) Q.toast('الصوت مش واصل مع ' + ((Q.playerById(id) || {}).name || 'لاعب') + '. جرّبوا نفس الواي فاي.', 5000);
      }
    });
    var changed = false;
    var lv = rms(localAna);
    if (Math.abs(lv - localLevel) > 0.02) { localLevel = lv; changed = true; }
    levels[me()] = localLevel;
    Object.keys(remoteAna).forEach(function (id) {
      var v = rms(remoteAna[id]);
      if (Math.abs((levels[id] || 0) - v) > 0.02) changed = true;
      levels[id] = v;
    });
    if (changed) draw();
  }

  function startLoop() {
    if (raf) return;
    raf = setInterval(tick, 220);
  }

  V.refresh = function () { build(); draw(); startLoop(); };

  /* أول لمسة في الصفحة: لو كان فاتح الميك قبل كده، نفتحه تاني */
  var armed = false;
  function arm() {
    if (armed) return; armed = true;
    document.addEventListener('pointerdown', function once() {
      document.removeEventListener('pointerdown', once);
      if (pref() && inRoom() && !on && !blocked) V.start();
    }, { once: true });
  }
  arm();

  V.pref = pref;
})();
