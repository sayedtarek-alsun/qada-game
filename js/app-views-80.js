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

  function cardBanner(q) {
    if (!q || !q.card) return '';
    if (q.card.kind === 'contra') {
      var back = (S.room.questions || [])[q.card.back || 0];
      var mine = null;
      S.answers.forEach(function (a) { if (a.round_index === (q.card.back || 0) && a.player_id === S.me.id) mine = a; });
      if (!back) return '';
      if (!mine || mine.choice == null || !back.choices[mine.choice]) return '';
      var pick = back.choices[mine.choice];
      return '<div class="def-card" style="transform:rotate(-.6deg)"><div class="who">قرارك في الجولة ' + Q.ar((q.card.back || 0) + 1) + '</div>' +
        '<div class="txt">' + Q.esc(back.prompt) + '</div>' +
        '<div class="txt" style="margin-top:4px"><b>اخترت: ' + Q.esc(pick) + '</b></div>' +
        '<div class="tiny muted" style="margin-top:4px">السؤال ده نفس المبدأ. قرارك هيفضل زي ما هو؟</div></div>';
    }
    return '<div class="sticker brick" style="display:block;transform:rotate(-.8deg);margin-bottom:14px;font-size:14px;line-height:1.35;box-shadow:3px 3px 0 var(--ink)">' +
      Q.esc(Q.CARD_TEXT[q.card.kind] || 'كارت مفاجأة') + '</div>';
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
      cardBanner(q) +
      '<p class="qtext">' + Q.esc(q.prompt) + '</p>' +
      '<div class="opts" data-round="' + r.round_index + '">' + opts + '</div>' +
      (S.me.isHost
        ? '<div class="hostrow"><span class="tiny muted">جاوب ' + Q.ar(answered) + ' من ' + Q.ar(total) + '</span>' +
          '<button class="btn ghost sm closeq" data-act="skip">اقفل السؤال</button></div>'
        : '') +
      '<div class="rwrap">' + (Q.reactBar ? Q.reactBar() : '') + '</div>' +
      '<div class="confident"><span>متأكد من إجابتك؟ الواثق بياخد زيادة… أو بيخصم.</span>' +
        '<button data-act="conf" aria-pressed="' + !!(mine && mine.confident) + '">' + (mine && mine.confident ? 'واثق' : 'أنا واثق') + '</button></div>' +
      (S.me.isHost ? '' : '<p class="tiny muted center" style="margin-top:12px">جاوب قبل ما الوقت يخلص. لو غيّرت رأيك، اختار تاني.</p>') +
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
        (total > 1 ? '<span class="pct">' + Q.ar(pct) + '٪</span>' : '') +
        '<span class="pbar"><i style="width:' + pct + '%"></i></span></div>';
    }).join('');
    var myPts = mine ? (mine.points || 0) : 0;
    var line = !mine || mine.choice == null
      ? '<span class="sticker plain">مجاوبتش</span>'
      : (myPts > 0
        ? '<span class="sticker teal">جالك +' + Q.ar(myPts) + ' نقطة</span>'
        : (myPts < 0 ? '<span class="sticker brick">' + Q.ar(myPts) + ' نقطة… الواثق الغلط بيتخصم</span>' : '<span class="sticker plain">إجابة غلط، ولا حاجة اتخصمت</span>'));
    return '' +
      '<div class="qhead"><span class="sticker brick">النتيجة</span>' + topicChip(q) + '<span class="tiny muted" id="clock">' + Q.ar(Math.ceil(Q.REVEAL_MS / 1000)) + '</span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext">' + Q.esc(q.prompt) + '</p>' +
      (total > 1 ? '<p class="tiny muted center" style="margin:2px 0 0">توزيع إجابات اللاعبين</p>' : '') +
      '<div class="opts">' + opts + '</div>' +
      '<div class="center" style="margin-top:16px">' + line + '</div>' +
      (q.insight ? '<p class="small muted center" style="margin-top:10px;padding:0 6px">' + Q.esc(q.insight) + '</p>' : '') +
      (q.card && q.card.kind === 'contra' ? (function () {
        var b = q.card.back || 0, prev = null;
        S.answers.forEach(function (a) { if (a.round_index === b && a.player_id === S.me.id) prev = a; });
        var nw = mine && mine.choice != null ? mine.choice : null;
        var held = prev && prev.choice != null && nw != null && prev.choice === nw;
        return '<div class="def-card" style="margin-top:14px"><div class="who">قرارك اتغير ولا فضل زي ما هو؟</div>' +
          '<div class="txt">' + (held ? 'قرارك فضل زي ما هو — انت ثابت على مبدأك.' : 'غيّرت رأيك — وده مش غلط ومفيش خصم عليه.') + '</div></div>';
      })() : '') +
      (S.me.isHost
        ? '<div style="margin-top:16px"><button class="btn" data-act="next">الجولة اللي بعدها</button>' +
          '<p class="tiny muted center" id="autonext" style="margin-top:8px"></p></div>'
        : '<p class="tiny muted center" style="margin-top:16px">الجولة الجاية بتبدأ لوحدها…</p>') +
      '<div class="rwrap">' + (Q.reactBar ? Q.reactBar() : '') + '</div>' +
      board(6);
  };

  /* ================= الدفاع ================= */
  Q.viewDefense = function () {
    var r = S.room;
    var turn = Q.defenseTurn() || { i: 0, total: 0, player: null, left: 0, order: [] };
    var v = window.QVoice ? window.QVoice.state() : null;
    var mine = null;
    S.answers.forEach(function (a) { if (a.round_index === Q.DEF_INDEX && a.player_id === S.me.id) mine = a; });
    var isMine = !!(turn.player && turn.player.player_id === S.me.id);
    var order = turn.order || [];
    var strip = order.map(function (p, i) {
      var cls = i < turn.i ? 'done' : (i === turn.i ? 'now' : '');
      return '<span class="dturn ' + cls + '">' + Q.ar(i + 1) + ' · ' + Q.esc(p.name) + '</span>';
    }).join('');
    var line;
    if (isMine) {
      if (v && v.on && !v.muted) line = '<div class="def-live"><span class="livedot"></span>دورك انت — الميك مفتوح، اتكلم ٣٠ ثانية</div>';
      else if (v && v.blocked) line = '<div class="def-hint">المتصفح رفض الميك، فاكتب دفاعك تحت. نفس النقط بالظبط.</div>';
      else line = '<div class="def-hint">افتح الميك من الشريط اللي تحت واتكلم بصوتك، أو اكتب دفاعك هنا.</div>';
    } else if (turn.player) {
      line = '<div class="def-hint">دور ' + Q.esc(turn.player.name) + ' دلوقتي. اسمعه، وبعدين يجي دورك.</div>';
    } else {
      line = '<div class="def-hint">كل الأدوار خلصت. مستنيين التصويت…</div>';
    }
    return '' +
      '<div class="qhead"><span class="sticker brick">جولة الدفاع</span><span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext" style="font-size:23px">' + (isMine ? 'دافع عن إجابتك بصوتك' : 'اسمع الدفاعات') + '</p>' +
      line +
      (strip ? '<div class="dturns">' + strip + '</div>' : '') +
      '<p class="small muted" style="margin:4px 0 12px">كل واحد بياخد ٣٠ ثانية يتكلم فيها والقعدة كلها سامعة. بعد كده كل واحد يصوّت لأقوى دفاع، وكل صوت = +٥٠ نقطة.</p>' +
      (mine && mine.defense
        ? '<div class="def-card"><div class="who">دفاعك المكتوب</div><div class="txt">' + Q.esc(mine.defense) + '</div></div>'
        : '') +
      '<label class="field"><span class="lbl">أو اكتب دفاعك (١٤٠ حرف)</span>' +
        '<textarea id="defInput" maxlength="140" rows="3" placeholder="مثال: عشان محدش يزعل، وأنا اللي هتحمل النتيجة">' + Q.esc(mine && mine.defense ? mine.defense : '') + '</textarea></label>' +
      '<div class="btn-row"><button class="btn" data-act="def-send">ابعت الدفاع المكتوب</button>' +
      (S.me.isHost ? '<button class="btn ghost sm" data-act="def-skip">اقفل الدفاع وابدأ التصويت</button>' : '') + '</div>' +
      board(5);
  };

  /* ================= تصويت الدفاع ================= */
  Q.viewDefenseVote = function () {
    var r = S.room;
    var mineVote = null;
    S.answers.forEach(function (a) { if (a.round_index === Q.DEF_INDEX && a.player_id === S.me.id) mineVote = a.defense_vote_for; });
    var textOf = {};
    S.answers.forEach(function (a) { if (a.round_index === Q.DEF_INDEX) textOf[a.player_id] = a.defense || ''; });
    var defs = S.players.filter(function (p) { return p.player_id !== S.me.id; });
    if (!defs.length) return '<div class="wait">محدش في القعدة. مستنيين النتيجة…</div>';
    var cards = defs.map(function (p) {
      var voted = mineVote === p.player_id;
      var txt = textOf[p.player_id];
      return '<div class="def-card' + (voted ? ' voted' : '') + '">' +
        '<div class="who"><i class="dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;border:1.5px solid #1B1714;background:' + Q.color(p.color) + ';margin-inline-end:5px"></i>' + Q.esc(p.name) + '</div>' +
        '<div class="txt">' + (txt ? Q.esc(txt) : '<span class="muted">اتكلم بصوته في الجولة</span>') + '</div>' +
        '<button class="btn sm ' + (voted ? 'ink' : 'ghost') + '" data-act="vote" data-v="' + p.player_id + '">' + (voted ? 'صوتك هنا' : 'ده أقوى دفاع') + '</button></div>';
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
    var textOf = {};
    rows.forEach(function (a) { textOf[a.player_id] = a.defense || ''; });
    var list = S.players.slice().sort(function (a, b) { return (counts[b.player_id] || 0) - (counts[a.player_id] || 0); });
    var cards = list.map(function (p) {
      var n = counts[p.player_id] || 0;
      var txt = textOf[p.player_id];
      return '<div class="def-card"><div class="who">' + Q.esc(p.name) + ' · ' + Q.ar(n) + ' صوت' + (n ? ' · +' + Q.ar(n * 50) : '') + '</div>' +
        (txt ? '<div class="txt">' + Q.esc(txt) + '</div>' : '<div class="txt muted">دفاع صوتي</div>') + '</div>';
    }).join('');
    return '<div class="qhead"><span class="sticker brick">نتيجة الدفاع</span><span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' + (cards || '<p class="muted small">محدش كتب دفاع.</p>') + board(6);  };

  /* ================= لو رجع بيك الزمن ================= */
  Q.viewTravel = function () {
    var first = (S.room.questions || [])[0];
    var mine = null, tmine = null;
    S.answers.forEach(function (a) {
      if (a.round_index === 0 && a.player_id === S.me.id) mine = a;
      if (a.round_index === Q.TRAVEL_INDEX && a.player_id === S.me.id) tmine = a;
    });
    if (!first) return '<div class="wait">لحظة…</div>';
    var pick = mine && mine.choice != null ? first.choices[mine.choice] : 'لسه ما جاوبتش';
    var done = tmine && tmine.choice != null;
    return '' +
      '<div class="qhead"><span class="sticker brick">لو رجع بيك الزمن</span><span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext" style="font-size:23px">ترجع تقرر نفس القرار؟</p>' +
      '<div class="def-card" style="transform:rotate(-.6deg)"><div class="who">أول قرار في القعدة</div>' +
        '<div class="txt">' + Q.esc(first.prompt) + '</div>' +
        '<div class="txt" style="margin-top:4px"><b>اخترت: ' + Q.esc(pick) + '</b></div></div>' +
      (done
        ? '<div class="center" style="margin-top:12px"><span class="sticker teal">قرارك اتحفظ · +٤٠</span></div>' +
          (tmine.defense ? '<p class="small muted center" style="margin-top:8px">سببك: ' + Q.esc(tmine.defense) + '</p>' : '')
        : '<div class="btn-row" style="margin-top:6px">' +
            '<button class="btn" data-act="travel-same">نفس القرار</button>' +
            '<button class="btn ghost" data-act="travel-change">أغيّره</button></div>' +
          '<label class="field" style="margin-top:14px"><span class="lbl">ليه؟ (اختياري، ١٠٠ حرف)</span>' +
            '<textarea id="travelWhy" maxlength="100" rows="2" placeholder="سطر واحد يقنع القعدة"></textarea></label>' +
          '<p class="tiny muted center">تغيير القرار مش بيتعاقب عليه. المشاركة لوحدها +٤٠.</p>') +
      board(5);
  };

  /* ================= النهاية ================= */
  // تفصيل النقط: إجابات / دفاع / زمن — عشان يبان إن الدفاع والتفكير أهم من السرعة
  function breakdown(p) {
    var rows = S.answers.filter(function (a) { return a.player_id === p.player_id; });
    var votes = 0, travel = 0, roundPts = 0, right = 0, confidentRight = 0, changed = 0, minority = 0;
    var defRows = rows.filter(function (a) { return a.round_index === Q.DEF_INDEX; });
    rows.forEach(function (a) {
      if (a.round_index === Q.TRAVEL_INDEX) { travel += (a.points || 0); return; }
      if (a.round_index === Q.DEF_INDEX) return;
      roundPts += (a.points || 0);
      var q = (S.room.questions || [])[a.round_index];
      if (!q) return;
      if (a.choice != null && a.choice === q.best) { right++; if (a.confident) confidentRight++; }
      if (q.card && q.card.kind === 'contra') {
        var prev = null;
        S.answers.forEach(function (b) { if (b.player_id === p.player_id && b.round_index === (q.card.back || 0)) prev = b; });
        if (prev && prev.choice != null && a.choice != null && prev.choice !== a.choice) changed++;
      }
    });
    S.answers.forEach(function (a) { if (a.round_index === Q.DEF_INDEX && a.defense_vote_for === p.player_id) votes++; });
    var defensePts = defRows.reduce(function (x, a) { return x + (a.points || 0); }, 0);
    return { roundPts: roundPts, defensePts: defensePts, travel: travel, votes: votes, right: right, confidentRight: confidentRight, changed: changed, total: roundPts + defensePts + travel };
  }

  function styleOf(p, b) {
    var n = S.room.rounds || 1;
    if (b.votes >= 2) return 'صاحب أقوى دفاع — القعدة سمعت كلامك واقتنعت.';
    if (b.changed > 0) return 'بيغيّر رأيه لما يقتنع، ومش متمسك بكلامه لمجرد العناد.';
    if (b.confidentRight >= Math.max(2, Math.round(n * 0.4))) return 'واثق في قراره وبكسب — بتحسم بسرعة وبصح.';
    if (b.right >= Math.round(n * 0.7)) return 'بيراجع كويس قبل ما يختار، وإجاباته غالبًا بتطلع صح.';
    if (b.right <= Math.round(n * 0.3)) return 'بيختار بالقلب أكتر من العقل — وده بيخلي القعدة معاه مليانة حكايات.';
    return 'متوازن: بيسمع، بيفكر، وبيختار من غير ما يستعجل.';
  }

  Q.viewEnd = function () {
    var list = Q.sorted();
    var win = list[0];
    var tie = list.length > 1 && (list[0].score || 0) === (list[1].score || 0);
    var rows = list.map(function (p, i) {
      var b = breakdown(p);
      return '<div class="rrow' + (i === 0 ? ' first' : '') + (p.player_id === S.me.id ? ' me' : '') + '">' +
        '<span class="n">' + Q.ar(i + 1) + '</span>' +
        '<span class="nm"><i class="dot" style="background:' + Q.color(p.color) + '"></i>' + Q.esc(p.name) + '</span>' +
        '<span class="sc">' + Q.ar(b.total) + '</span></div>';
    }).join('');
    var analysis = list.map(function (p) {
      var b = breakdown(p);
      return '<div class="def-card"><div class="who">' + Q.esc(p.name) + ' · ' + Q.ar(b.total) + ' نقطة</div>' +
        '<div class="txt">' + Q.esc(styleOf(p, b)) + '</div>' +
        '<div class="tiny muted" style="margin-top:6px;line-height:1.9">' +
          'إجابات: ' + Q.ar(b.roundPts) + ' · دفاع: ' + Q.ar(b.defensePts) + ' (' + Q.ar(b.votes) + ' صوت)' +
          (b.travel ? ' · زمن: +' + Q.ar(b.travel) : '') +
          '<br>صح ' + Q.ar(b.right) + ' من ' + Q.ar(S.room.rounds) + ' · واثق وصح ' + Q.ar(b.confidentRight) +
          (b.changed ? ' · غيّر رأيه ' + Q.ar(b.changed) + ' مرة' : '') +
        '</div></div>';
    }).join('');
    return '' +
      '<div class="winner-card"><span class="big-stamp">' + (tie ? 'تعادل' : 'الفايز') + '</span>' +
        '<h2>' + Q.esc(win ? win.name : '—') + '</h2>' +
        '<p class="pts">' + Q.ar(win ? win.score || 0 : 0) + ' نقطة</p>' +
        '<p class="tiny muted">' + (tie ? 'الاتنين حسمّوا زي بعض' : 'حسم القعدة كلها') + '</p></div>' +
      '<h3 style="font-size:15px;margin-bottom:2px">الترتيب النهائي</h3>' +
      '<div class="board" style="margin-top:6px;border-top:0;padding-top:0">' + rows + '</div>' +
      '<h3 style="font-size:15px;margin:18px 0 8px">طريقة لعب كل واحد</h3>' + analysis +
      '<p class="tiny muted center" style="margin:6px 0 16px">الوصف ده للتسلية والتأمل في القعدة بس — مش تشخيص نفسي ولا بديل عن متخصص.</p>' +
      '<div class="btn-row endfoot">' +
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
      var box = el.closest ? el.closest('.opts') : null;
      var rendered = box ? +box.getAttribute('data-round') : S.room.round_index;
      Q.answer(+v, mine ? mine.confident : false, rendered);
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
    } else if (act === 'travel-same' || act === 'travel-change') {
      var why = ((document.getElementById('travelWhy') || {}).value || '').trim();
      Q.sb.from('qd_answers').upsert({
        room_code: S.room.code, round_index: Q.TRAVEL_INDEX, player_id: S.me.id,
        choice: act === 'travel-same' ? 1 : 2, defense: why || null
      }, { onConflict: 'room_code,round_index,player_id' }).then(function (r) {
        if (r.error) { Q.toast('مش عارفين نسجل دلوقتي'); return; }
        Q.toast('اتحفظ قرارك'); Q.syncAll();
      });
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
      else if (r.status === 'travel') { span = Q.TRAVEL_MS; left = Math.max(0, (r.phase_started_at || 0) + Q.TRAVEL_MS - now); }
      else if (r.status === 'defense') {
        var tn = Q.defenseTurn();
        span = Q.DEF_TURN_MS;
        left = tn && tn.player ? tn.left : Math.max(0, (r.phase_started_at || 0) + Math.max(1, Q.defenseOrder().length) * Q.DEF_TURN_MS - now);
      }
      else if (r.status === 'defense_vote') { span = Q.VOTE_MS; left = Math.max(0, (r.timer_ends_at || 0) - now); }
      else if (r.status === 'defense_result') { span = Q.DEFRESULT_MS; left = Math.max(0, (r.phase_started_at || 0) + Q.DEFRESULT_MS - now); }
      var frac = span ? Math.max(0, Math.min(1, left / span)) : 0;
      bar.style.transform = 'scaleX(' + frac + ')';
      bar.classList.toggle('low', frac < 0.28);
      if (clock) {
        var secs = Math.ceil(left / 1000);
        var withClock = (r.status === 'q' || r.status === 'defense_vote' || r.status === 'defense' ||
          r.status === 'reveal' || r.status === 'travel' || r.status === 'defense_result');
        clock.textContent = withClock && secs > 0 ? Q.ar(secs) : '';
      }
    }
    frame();
    tick = setInterval(frame, 200);
  };

  /* التشغيل */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { Q.boot(); });
  else Q.boot();
  Q.board = board;
})();


/* ---------- الانتقال التلقائي للجولة بعد الكشف ---------- */
(function () {
  var AUTO = 8;            // ثواني
  var t = null;
  function clearT() { if (t) { clearInterval(t); t = null; } }
  setInterval(function () {
    var el = document.getElementById('autonext');
    if (!el) { clearT(); return; }
    if (t) return;
    var left = AUTO;
    el.textContent = 'الجولة الجاية بتبدأ لوحدها بعد ' + Q.ar(left) + ' ثانية';
    t = setInterval(function () {
      var e2 = document.getElementById('autonext');
      if (!e2) { clearT(); return; }
      left--;
      if (left <= 0) {
        clearT();
        var b = document.querySelector('[data-act="next"]');
        if (b) b.click();
        return;
      }
      e2.textContent = 'الجولة الجاية بتبدأ لوحدها بعد ' + Q.ar(left) + ' ثانية';
    }, 1000);
  }, 700);
})();
