/* قعدة — الشاشات: السؤال، الكشف، الدفاع، النتيجة */
(function () {
  'use strict';
  var Q = window.Q, S = Q.S;
  var LETTERS = ['أ', 'ب', 'ج', 'د'];
  var tick = null;

  function clearTick() { if (tick) { clearInterval(tick); tick = null; } }

  function board(limit) {
    var list = Q.sorted();
    if (list.length < 2) return '';
    var html = list.slice(0, limit || 20).map(function (p, i) {
      return '<div class="rrow' + (i === 0 ? ' first' : '') + (p.player_id === S.me.id ? ' me' : '') + '">' +
        '<span class="n">' + Q.ar(i + 1) + '</span>' +
        '<span class="nm"><i class="dot" style="background:' + Q.color(p.color) + '"></i>' + Q.esc(p.name) + '</span>' +
        '<span class="sc">' + Q.ar(p.score || 0) + '</span></div>';
    }).join('');
    return '<div class="board"><h3>الترتيب <span>على الهوا</span></h3>' + html + '</div>';
  }

  function qNow() {
    var r = S.room;
    if (!r) return null;
    return (r.questions || [])[r.round_index] || null;
  }

  function topicChip(q) { return q && q.cat ? '<span class="sticker plain">' + Q.esc(q.cat) + '</span>' : ''; }

  /* ================= السؤال ================= */
  Q.viewQuestion = function () {
    var r = S.room, q = qNow(), mine = Q.myAnswer();
    if (!q) return '<div class="wait">لحظة…</div>';
    var answered = Q.answersFor(r.round_index).filter(function (a) { return a.choice != null; }).length;
    var total = S.players.length;
    var opts = q.choices.map(function (txt, i) {
      var picked = mine && mine.choice === i;
      return '<button class="opt' + (picked ? ' picked' : '') + '" data-act="pick" data-v="' + i + '">' +
        '<span class="letter">' + LETTERS[i] + '</span><span>' + Q.esc(txt) + '</span></button>';
    }).join('');
    return '' +
      '<div class="qhead"><span class="sticker brick">الجولة ' + Q.ar(r.round_index + 1) + ' من ' + Q.ar(r.rounds) + '</span>' +
        topicChip(q) + '<span class="tiny muted" id="clock">' + Q.ar(r.timer_seconds) + '</span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext">' + Q.esc(q.prompt) + '</p>' +
      '<div class="opts">' + opts + '</div>' +
      '<div class="confident"><span>متأكد من إجابتك؟ الواثق بياخد زيادة… أو بيخصم.</span>' +
        '<button data-act="conf" aria-pressed="' + !!(mine && mine.confident) + '">' + (mine && mine.confident ? 'واثق' : 'أنا واثق') + '</button></div>' +
      (S.me.isHost
        ? '<div class="spread" style="margin-top:14px"><span class="tiny muted">جاوب ' + Q.ar(answered) + ' من ' + Q.ar(total) + '</span>' +
          '<button class="btn ghost sm" style="width:auto;min-width:120px" data-act="skip">اقفل السؤال</button></div>'
        : '<p class="tiny muted center" style="margin-top:14px">جاوب قبل ما الوقت يخلص. لو غيّرت رأيك، اختار تاني.</p>') +
      board(5);
  };

  /* ================= الكشف ================= */
  Q.viewReveal = function () {
    var r = S.room, q = qNow(), mine = Q.myAnswer();
    if (!q) return '<div class="wait">لحظة…</div>';
    var rows = Q.answersFor(r.round_index);
    var counts = [0, 0, 0, 0];
    rows.forEach(function (a) { if (a.choice != null && counts[a.choice] != null) counts[a.choice]++; });
    var total = counts.reduce(function (s, n) { return s + n; }, 0) || 1;
    var opts = q.choices.map(function (txt, i) {
      var pct = Math.round(counts[i] / total * 100);
      var isCorrect = i === q.best;
      var picked = mine && mine.choice === i;
      return '<div class="opt' + (isCorrect ? ' correct' : (picked ? ' dim' : '')) + '" style="cursor:default">' +
        (isCorrect ? '<span class="stamp">الصح</span>' : '') +
        '<span class="letter">' + LETTERS[i] + '</span>' +
        '<span>' + Q.esc(txt) + '</span>' +
        '<span class="pct">' + Q.ar(pct) + '٪</span>' +
        '<span class="pbar"><i style="width:' + pct + '%"></i></span></div>';
    }).join('');
    var myPts = mine ? (mine.points || 0) : 0;
    var line = !mine || mine.choice == null
      ? '<span class="sticker plain">مجاوبتش</span>'
      : (myPts > 0
        ? '<span class="sticker teal">جالك +' + Q.ar(myPts) + ' نقطة</span>'
        : (myPts < 0 ? '<span class="sticker brick">' + Q.ar(myPts) + ' نقطة… الواثق الغلط بيتخصم</span>' : '<span class="sticker plain">إجابة غلط، ولا حاجة اتخصمت</span>'));
    return '' +
      '<div class="qhead"><span class="sticker brick">النتيجة</span>' + topicChip(q) + '<span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext">' + Q.esc(q.prompt) + '</p>' +
      '<div class="opts">' + opts + '</div>' +
      '<div class="center" style="margin-top:16px">' + line + '</div>' +
      (q.insight ? '<p class="small muted center" style="margin-top:10px;padding:0 6px">' + Q.esc(q.insight) + '</p>' : '') +
      (S.me.isHost
        ? '<div style="margin-top:16px"><button class="btn" data-act="next">الجولة اللي بعدها</button></div>'
        : '<p class="tiny muted center" style="margin-top:16px">الجولة الجاية بتبدأ لوحدها…</p>') +
      board(6);
  };

  /* ================= الدفاع ================= */
  Q.viewDefense = function () {
    var r = S.room;
    var defs = S.answers.filter(function (a) { return a.round_index === Q.DEF_INDEX && a.defense; });
    var mine = null;
    S.answers.forEach(function (a) { if (a.round_index === Q.DEF_INDEX && a.player_id === S.me.id) mine = a; });
    return '' +
      '<div class="qhead"><span class="sticker brick">جولة الدفاع</span><span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext" style="font-size:23px">دافع عن إجابتك في سطر</p>' +
      '<p class="small muted" style="margin:-8px 0 14px">اكتب حاجة قصيرة ومقنعة. بعد شوية كل واحد يصوّت لأقوى دفاع، وكل صوت = +٥٠ نقطة.</p>' +
      (mine && mine.defense
        ? '<div class="def-card"><div class="who">دفاعك</div><div class="txt">' + Q.esc(mine.defense) + '</div></div>' +
          '<p class="tiny muted center">تقدر تعدله لحد ما الوقت يخلص.</p>'
        : '') +
      '<label class="field"><span class="lbl">دفاعك (١٤٠ حرف)</span>' +
        '<textarea id="defInput" maxlength="140" rows="3" placeholder="مثال: عشان محدش يزعل، وأنا اللي هتحمل النتيجة">' + Q.esc(mine && mine.defense ? mine.defense : '') + '</textarea></label>' +
      '<div class="btn-row"><button class="btn" data-act="def-send">ابعت الدفاع</button>' +
      (S.me.isHost ? '<button class="btn ghost sm" data-act="def-skip">اقفل الدفاع وابدأ التصويت</button>' : '') + '</div>' +
      '<p class="tiny muted center" style="margin-top:12px">' + Q.ar(defs.length) + ' من ' + Q.ar(S.players.length) + ' بعتوا دفاع</p>' +
      board(5);
  };

  /* ================= تصويت الدفاع ================= */
  Q.viewDefenseVote = function () {
    var r = S.room;
    var defs = S.answers.filter(function (a) { return a.round_index === Q.DEF_INDEX && a.defense && a.player_id !== S.me.id; });
    var mineVote = null;
    S.answers.forEach(function (a) { if (a.round_index === Q.DEF_INDEX && a.player_id === S.me.id) mineVote = a.defense_vote_for; });
    if (!defs.length) return '<div class="wait">محدش كتب دفاع. مستنيين النتيجة…</div>';
    var cards = defs.map(function (a) {
      var p = Q.playerById(a.player_id) || { name: 'لاعب', color: 0 };
      var voted = mineVote === a.player_id;
      return '<div class="def-card' + (voted ? ' voted' : '') + '">' +
        '<div class="who"><i class="dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;border:1.5px solid #1B1714;background:' + Q.color(p.color) + ';margin-inline-end:5px"></i>' + Q.esc(p.name) + '</div>' +
        '<div class="txt">' + Q.esc(a.defense) + '</div>' +
        '<button class="btn sm ' + (voted ? 'ink' : 'ghost') + '" data-act="vote" data-v="' + a.player_id + '">' + (voted ? 'صوتك هنا' : 'ده أقوى دفاع') + '</button></div>';
    }).join('');
    return '' +
      '<div class="qhead"><span class="sticker brick">تصويت الدفاع</span><span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext" style="font-size:23px">مين أقوى دفاع؟</p>' +
      '<p class="small muted" style="margin:-8px 0 14px">صوّت لواحد بس، ومش لنفسك. كل صوت = +٥٠ لصاحبه.</p>' +
      cards + board(5);
  };

  /* ================= نتيجة الدفاع ================= */
  Q.viewDefenseResult = function () {
    var rows = S.answers.filter(function (a) { return a.round_index === Q.DEF_INDEX; });
    var counts = {};
    rows.forEach(function (a) { if (a.defense_vote_for) counts[a.defense_vote_for] = (counts[a.defense_vote_for] || 0) + 1; });
    var list = rows.filter(function (a) { return a.defense; }).sort(function (a, b) { return (counts[b.player_id] || 0) - (counts[a.player_id] || 0); });
    var cards = list.map(function (a) {
      var p = Q.playerById(a.player_id) || { name: 'لاعب', color: 0 };
      var n = counts[a.player_id] || 0;
      return '<div class="def-card"><div class="who">' + Q.esc(p.name) + ' · ' + Q.ar(n) + ' صوت' + (n ? ' · +' + Q.ar(n * 50) : '') + '</div>' +
        '<div class="txt">' + Q.esc(a.defense) + '</div></div>';
    }).join('');
    return '<div class="qhead"><span class="sticker brick">نتيجة الدفاع</span><span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' + (cards || '<p class="muted small">محدش كتب دفاع.</p>') + board(6);
  };

  /* ================= النهاية ================= */
  Q.viewEnd = function () {
    var list = Q.sorted();
    var win = list[0];
    var tie = list.length > 1 && (list[0].score || 0) === (list[1].score || 0);
    var rows = list.map(function (p, i) {
      return '<div class="rrow' + (i === 0 ? ' first' : '') + (p.player_id === S.me.id ? ' me' : '') + '">' +
        '<span class="n">' + Q.ar(i + 1) + '</span>' +
        '<span class="nm"><i class="dot" style="background:' + Q.color(p.color) + '"></i>' + Q.esc(p.name) +
        '<span class="tiny muted" style="font-weight:400"> · صح ' + Q.ar(p.correct_count || 0) + ' من ' + Q.ar(S.room.rounds) + '</span></span>' +
        '<span class="sc">' + Q.ar(p.score || 0) + '</span></div>';
    }).join('');
    return '' +
      '<div class="winner-card"><span class="big-stamp">' + (tie ? 'تعادل' : 'الفايز') + '</span>' +
        '<h2>' + Q.esc(win ? win.name : '—') + '</h2>' +
        '<p class="pts">' + Q.ar(win ? win.score || 0 : 0) + ' نقطة</p>' +
        '<p class="tiny muted">' + (tie ? 'الاتنين حسمّوا زي بعض' : 'حسم القعدة كلها') + '</p></div>' +
      '<h3 style="font-size:15px;margin-bottom:2px">الترتيب النهائي</h3>' +
      '<div class="board" style="margin-top:6px;border-top:0;padding-top:0">' + rows + '</div>' +
      '<div class="btn-row" style="margin-top:20px">' +
        '<button class="btn ghost" data-act="share">شارك النتيجة</button>' +
        (S.me.isHost ? '<button class="btn" data-act="again">قعدة تانية</button>' : '<p class="tiny muted center">المشرف يقدر يفتح قعدة تانية</p>') +
      '</div>';
  };

  /* ================= الأحداث ================= */
  Q.handleAction = function (act, el) {
    var v = el.getAttribute('data-v');
    if (act === 'pick') {
      var mine = Q.myAnswer();
      if (S.room.status !== 'q') return;
      Q.answer(+v, mine ? mine.confident : false);
    } else if (act === 'conf') {
      var a = Q.myAnswer();
      if (!a || a.choice == null) { Q.toast('اختار إجابة الأول'); return; }
      Q.setConfident(!a.confident);
    } else if (act === 'skip') {
      Q.updateRoom({ timer_ends_at: Q.now() - 1 });
    } else if (act === 'next') {
      Q.nextPhase();
    } else if (act === 'def-send') {
      var txt = (document.getElementById('defInput') || {}).value || '';
      txt = txt.trim();
      if (!txt) { Q.toast('اكتب سطر الأول'); return; }
      Q.sb.from('qd_answers').upsert({
        room_code: S.room.code, round_index: Q.DEF_INDEX, player_id: S.me.id, defense: txt
      }, { onConflict: 'room_code,round_index,player_id' }).then(function (r) {
        if (r.error) { Q.toast('مش عارفين نبعت دلوقتي'); return; }
        Q.toast('وصل الدفاع'); Q.syncAll();
      });
    } else if (act === 'def-skip') {
      Q.updateRoom({ status: 'defense_vote', phase_started_at: Q.now(), timer_ends_at: Q.now() + Q.VOTE_MS });
    } else if (act === 'vote') {
      Q.sb.from('qd_answers').upsert({
        room_code: S.room.code, round_index: Q.DEF_INDEX, player_id: S.me.id, defense_vote_for: v
      }, { onConflict: 'room_code,round_index,player_id' }).then(function (r) {
        if (r.error) { Q.toast('مش عارفين نسجل الصوت'); return; }
        Q.toast('صوتك اتحسب'); Q.syncAll();
      });
    } else if (act === 'share') {
      var list = Q.sorted();
      var txt = 'قعدة — الترتيب: ' + list.map(function (p, i) { return (i + 1) + ') ' + p.name + ' ' + (p.score || 0); }).join(' · ');
      if (navigator.share) navigator.share({ title: 'قعدة', text: txt, url: location.href }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt + ' ' + location.href).then(function () { Q.toast('اتنسخ'); });
      else Q.toast(txt, 5000);
    } else if (act === 'again') {
      Q.updateRoom({ status: 'lobby', round_index: 0, questions: [], phase_started_at: null, timer_ends_at: null })
        .then(function () {
          return Q.sb.from('qd_players').update({ score: 0, correct_count: 0, confident_count: 0 }).eq('room_code', S.room.code);
        }).then(function () { return Q.sb.from('qd_answers').delete().eq('room_code', S.room.code); })
        .then(function () { Q.syncAll(); });
    }
  };

  /* ================= مؤقت الشاشة ================= */
  Q.afterRender = function () {
    clearTick();
    var bar = document.getElementById('tbar');
    var clock = document.getElementById('clock');
    var r = S.room;
    if (!bar || !r) return;
    function frame() {
      var now = Q.now(), left = 0, span = 1;
      if (r.status === 'q') { span = r.timer_seconds * 1000; left = Math.max(0, (r.timer_ends_at || 0) - now); }
      else if (r.status === 'reveal') { span = Q.REVEAL_MS; left = Math.max(0, (r.phase_started_at || 0) + Q.REVEAL_MS - now); }
      else if (r.status === 'defense') { span = Q.DEFENSE_MS; left = Math.max(0, (r.phase_started_at || 0) + Q.DEFENSE_MS - now); }
      else if (r.status === 'defense_vote') { span = Q.VOTE_MS; left = Math.max(0, (r.timer_ends_at || 0) - now); }
      else if (r.status === 'defense_result') { span = Q.DEFRESULT_MS; left = Math.max(0, (r.phase_started_at || 0) + Q.DEFRESULT_MS - now); }
      var frac = span ? Math.max(0, Math.min(1, left / span)) : 0;
      bar.style.transform = 'scaleX(' + frac + ')';
      bar.classList.toggle('low', frac < 0.28);
      if (clock) {
        var secs = Math.ceil(left / 1000);
        clock.textContent = (r.status === 'q' || r.status === 'defense_vote') ? Q.ar(secs) : '';
      }
    }
    frame();
    tick = setInterval(frame, 200);
  };

  /* التشغيل */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { Q.boot(); });
  else Q.boot();
})();
