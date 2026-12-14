/* ================= الأصوات + الرياكشنز الحية ================= */
(function () {
  var Q = window.Q; if (!Q) return;
  var KEY = 'qada.sound';

  function on() { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } }
  Q.soundOn = on;
  Q.soundSet = function (v) {
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {}
    if (v) Q.sfx.pop();
  };

  function ac() {
    try {
      if (!Q._ac2) Q._ac2 = new (window.AudioContext || window.webkitAudioContext)();
      if (Q._ac2.state === 'suspended') Q._ac2.resume();
      return Q._ac2;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, vol, delay) {
    if (!on()) return;
    var c = ac(); if (!c) return;
    try {
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.09, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }

  Q.sfx = {
    tick: function () { tone(1250, 0.05, 'square', 0.045); },
    pop: function () { tone(660, 0.08, 'sine', 0.08); tone(990, 0.07, 'sine', 0.045, 0.05); },
    correct: function () { tone(660, 0.12, 'sine', 0.09); tone(880, 0.14, 'sine', 0.09, 0.1); tone(1180, 0.2, 'sine', 0.08, 0.2); },
    wrong: function () { tone(300, 0.16, 'triangle', 0.09); tone(205, 0.26, 'triangle', 0.08, 0.13); },
    join: function () { tone(520, 0.09, 'sine', 0.07); tone(780, 0.1, 'sine', 0.06, 0.08); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.24, 'sine', 0.09, i * 0.13); }); },
    reveal: function () { tone(440, 0.1, 'sine', 0.07); tone(620, 0.12, 'sine', 0.06, 0.08); }
  };

  /* ---------- شريط الإيموجي ---------- */
  var EMO = ['😂', '❤️', '🔥', '😮', '👏'];
  Q.reactBar = function () {
    return '<div class="rbar">' + EMO.map(function (e) {
      return '<button class="rbtn" data-act="react" data-v="' + e + '" aria-label="رياكشن">' + e + '</button>';
    }).join('') + '</div>';
  };

  function layer() {
    var l = document.getElementById('reactlayer');
    if (!l) { l = document.createElement('div'); l.id = 'reactlayer'; l.className = 'reactlayer'; document.body.appendChild(l); }
    return l;
  }
  function floatEmoji(emoji, name) {
    var l = layer();
    var s = document.createElement('div');
    s.className = 'rfx';
    s.style.setProperty('--dx', (Math.random() * 130 - 65).toFixed(0) + 'px');
    var e = document.createElement('span'); e.className = 'e'; e.textContent = emoji;
    s.appendChild(e);
    if (name) { var n = document.createElement('span'); n.className = 'n'; n.textContent = name; s.appendChild(n); }
    l.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 2600);
  }
  Q.floatEmoji = floatEmoji;

  Q.sendReact = function (emoji) {
    var S = Q.S;
    if (!S || !S.room || !S.me || !S.me.id) return;
    Q.sfx.pop();
    floatEmoji(emoji, 'أنا');
    try {
      Q.sb.from('qd_reactions').insert({
        room_code: S.room.code, from_key: S.me.id, from_name: S.me.name || '', emoji: emoji
      }).then(function () {}).catch(function () {});
    } catch (e) {}
  };

  /* ---------- استقبال رياكشنز الآخرين ---------- */
  var seen = {}, roomNow = null, primed = false;
  function poll() {
    var S = Q.S;
    if (!S || !S.room || !S.me || !S.me.id) { roomNow = null; return; }
    var code = S.room.code;
    if (code !== roomNow) { roomNow = code; seen = {}; primed = false; }
    try {
      Q.sb.from('qd_reactions').select('id,from_key,from_name,emoji')
        .eq('room_code', code).order('id', { ascending: false }).limit(12)
        .then(function (r) {
          if (!r || !r.data) return;
          var rows = r.data.slice().reverse();
          rows.forEach(function (row) {
            if (seen[row.id]) return;
            seen[row.id] = 1;
            if (!primed) return;                       // أول قراءة بعد الدخول: من غير طيران
            if (row.from_key === S.me.id) return;
            floatEmoji(row.emoji, row.from_name || '');
          });
          primed = true;
        }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- أصوات التغييرات ---------- */
  var pStat = null, pRound = -1, pCount = -1, lastSec = -1;
  function myAns(S, ri) {
    var out = null;
    (S.answers || []).forEach(function (a) { if (a.round_index === ri && a.player_id === S.me.id) out = a; });
    return out;
  }
  function watch() {
    var S = Q.S;
    if (!S || !S.room || !S.me) { pStat = null; return; }
    var r = S.room, st = r.status, ri = r.round_index;

    if (pStat && st !== pStat) {
      if (st === 'reveal') {
        setTimeout(function () {
          var S2 = Q.S, a = myAns(S2, S2.room.round_index);
          if (a && a.points > 0) Q.sfx.correct();
          else if (a && a.choice != null) Q.sfx.wrong();
          else Q.sfx.reveal();
        }, 700);
      } else if (st === 'q') {
        if (pRound !== ri) Q.sfx.pop();
      } else if (st === 'end') { Q.sfx.win(); }
      else if (st === 'defense' || st === 'defense_vote') { Q.sfx.pop(); }
    }
    pStat = st; pRound = ri;

    var n = (S.players || []).length;
    if (pCount >= 0 && n > pCount) Q.sfx.join();
    pCount = n;

    if (st === 'q' && r.timer_ends_at) {
      var left = Math.max(0, r.timer_ends_at - Q.now());
      var secs = Math.ceil(left / 1000);
      if (secs <= 5 && secs > 0 && secs !== lastSec) Q.sfx.tick();
      if (secs <= 0) lastSec = -1; else lastSec = secs;
    } else { lastSec = -1; }
  }

  function boot() {
    setInterval(watch, 400);
    setInterval(poll, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
