/* قعدة — وضع «صراحة وجرأة»
   نفس الغرفة ونفس اللاعبين، بس الدور بيلف: اللي عليه الدور يختار صراحة ولا جرأة
   (أو اللعبة تختار له)، وبعدين يختار مين يوجّه له السؤال أو التحدي. */
(function () {
  var Q = window.Q;

  /* ================= البنك ================= */
  var BANK = {
    'خفيف': {
      'صراحة': [
        'إيه أكتر حاجة بتخليك تضحك ومحدش فاهمها غيرك؟',
        'آخر مرة قلت لحد إنك آسف وكانت بجد من قلبك، كانت لمين؟',
        'إيه الحاجة اللي بتعملها وبتستخبى عليها من أهلك؟',
        'لو هتبدّل حاجة واحدة في شكل أو طبع فيك، هتبدّل إيه؟',
        'إيه أكتر كلمة بتتقال لك وبتزعلك وانت مش بتبين؟',
        'مين الشخص اللي بتكلمه أول ما يحصلك حاجة حلوة؟',
        'إيه أحسن حاجة عملتها لحد من غير ما تقول له؟',
        'فيه حاجة كنت عايز تتعلمها وسبتها ليه؟',
        'إيه أكتر وقت في يومك بتحبه ومحدش بيشاركك فيه؟',
        'آخر مرة عيّطت، كان السبب إيه؟',
        'إيه الحاجة اللي بتخاف تجربها ومش عارف ليه؟',
        'لو صاحبك قال لك كلمة وحشة قدام ناس، بتسامح بسرعة ولا بتحتفظ؟',
        'إيه أكتر حاجة بتتمنى الناس تفهمها عنك؟',
        'مين أكتر حد بتغار منه شوية وتتمنى تكون زيه؟',
        'إيه اللي كنت خايف منه وطلع سهل لما عملته؟'
      ],
      'جرأة': [
        'قلد حد في القعدة لمدة عشر ثواني وخليهم يعرفوا مين.',
        'كلم اللي على يمينك لمدة دقيقة كأنه طفل صغير.',
        'اغني أول أغنية تيجي في دماغك بصوت عالي.',
        'ابعت لأول شخص في قايمة رسائلك رسالة «وحشتني» وقول لنا رد فعله.',
        'اتكلم بلهجة تانية غير لهجتك لحد ما يجي دورك الجاي.',
        'قف واعمل تمرين خمس مرات قبل ما تقعد.',
        'قول جملة واحدة بتحبها في كل واحد في القعدة.',
        'خلي اللي على شمالك يكتب رسالة من موبايلك ويبعتها لأي حد.',
        'اعمل وشوش متتالية لمدة عشر ثواني والقعدة تحكم.',
        'قول اسم أول شخص جات في بالك دلوقتي وليه.',
        'اتكلم لمدة دقيقة من غير ما تقول حرف الألف.',
        'خلي القعدة تختار لك صورة من معرض موبايلك وتورينا آخر صورة.',
        'اعمل صوت حيوان والقعدة تخمن.',
        'اشرح آخر فيلم شوفته في عشر ثواني.',
        'خلي اللي على يمينك يختار لك أغنية تغنيها كوبليه.'
      ]
    },
    'متوسط': {
      'صراحة': [
        'إيه أكبر غلطة عملتها واتعلمت منها حاجة غيّرتك؟',
        'مين في القعدة دي هتقوله سرك قبل أي حد تاني؟',
        'فيه حد في القعدة زعلك قبل كده وانت ما قلتلوش؟',
        'إيه أكتر حاجة بتخاف تخسرها في حياتك؟',
        'آخر مرة حسدت حد، كان على إيه؟',
        'إيه الحاجة اللي بتدافع عنها وانت عارف إنها غلط؟',
        'لو تعرف تعرف رأي القعدة فيك بصراحة، هتسمعه ولا تخاف؟',
        'إيه أكتر حاجة ندمان عليها في آخر سنة؟',
        'مين أكتر حد أثر فيك ومقالوش إنه أثر فيك؟',
        'فيه وعد وعدت بيه نفسك ومسكتش فيه، إيه هو؟',
        'إيه أسوأ حاجة قلتها لحد وانت مش قاصد تأذيه؟',
        'لو لازم تسامح حد في القعدة على حاجة قديمة، هتسامح مين؟',
        'إيه أكتر حاجة بتخليك تحس إنك لوحدك وسط الناس؟',
        'مرة كدبت كدبة كبيرة وعدت، إيه هي؟',
        'إيه الحاجة اللي بتتمنى تقولها لوالدتك ومسألتهاش؟'
      ],
      'جرأة': [
        'قول للي على يمينك تلات حاجات بتحبها فيه بجدية.',
        'اتصل بصاحب قديم وسأله عن حاله في مكالمة عشرين ثانية.',
        'قول للقعدة حاجة كنت بتخاف تقولها وانت صغير.',
        'خلي القعدة تسألك أي سؤال وتجاوب بصراحة.',
        'اعترف بحاجة عملتها وانت عارف إنها كانت غلط.',
        'قول اسم الشخص اللي في القعدة واللي شبهك أكتر وليه.',
        'ابعت لصاحبك رسالة صوتية بتقول له حاجة حلوة وانت مش شايفه.',
        'خلي اللي على شمالك يسألك سؤال صعب وتجاوب.',
        'قول أكبر خوف عندك بصوت عالي من غير ما تضحك.',
        'اعمل تعليق صوتي على آخر حاجة عملتها وانت لوحدك.',
        'قول للقعدة حاجة بتحبها في نفسك وانت مش متعود تقولها.',
        'خلي القعدة تختار حد تتكلم عنه دقيقة بحب.',
        'قول للي على يمينك «انا زعلان منك» لو فيه حاجة صغيرة بجد.',
        'اشرح موقف محرج حصلك وانت وسط ناس.',
        'خلي حد في القعدة يقرأ آخر رسالة بعتتها لحد تاني من موبايلك.'
      ]
    },
    'جريء': {
      'صراحة': [
        'إيه أكتر حاجة في شغلك أو دراستك بتكرهها ومش بتقولها لحد؟',
        'لو تقدر تعيد سنة من حياتك، هتختار أنهي سنة وليه؟',
        'إيه أكبر قرار خدته وانت خايف ومحدش عرف إنك خايف؟',
        'مين في القعدة دي لو قال لك «محتاجك» هتسيب كل حاجة وتروح؟',
        'إيه الحاجة اللي فيك وبتخبيها عن الناس اللي بتحبهم؟',
        'فيه حد جرحك ومحدش عرف إنه جرحك، مين هو؟',
        'إيه الحاجة اللي بتتمنى تكون قادر تقولها لأبوك؟',
        'إيه أكتر مرة حسيت فيها إنك ظلمت حد؟',
        'لو هتقول حقيقة واحدة عن نفسك ومش هتتخفى ورا حاجة، هتكون إيه؟',
        'إيه الحاجة اللي بتعملها عشان ترضي الناس وانت بتحسها غلط؟',
        'مين الشخص اللي بتتمنى يرجع في حياتك ومش قادر تكلمه؟',
        'إيه أكبر حاجة خسرتها بسبب عنادك؟'
      ],
      'جرأة': [
        'قول للقعدة حاجة فيك محدش يعرفها.',
        'كلم حد كنت زعلان منه وقول له إنك عايز تصفي الموضوع.',
        'خلي القعدة تسألك تلات أسئلة صعبة وتجاوب على الكل.',
        'قول للي على يمينك حقيقة في شخصيته وانت مش متعود تقولها.',
        'اعتذر لحد في القعدة لو عملت معاه حاجة وحشة قبل كده.',
        'قول أكبر حاجة بتخاف الناس تعرفها عنك.',
        'اتصل بأقرب حد ليك وقول له «بحبك» وانت مش بتقولها عادة.',
        'خلي القعدة تقرأ آخر تعليق كتبته على حاجة على السوشيال.',
        'قول موقف كنت فيه جبان وانت عارف إنك كنت جبان.',
        'خلي حد في القعدة يقول رأيه فيك بصراحة وانت تسمع من غير تعليق.',
        'قول للقعدة حاجة عملتها وانت مش فخور بيها.',
        'خلي القعدة تختار شخص تتكلم معاه دقيقة عن حاجة بينكم قديمة.'
      ]
    }
  };
  Q.TOD_BANK = BANK;
  var LEVELS = ['خفيف', 'متوسط', 'جريء'];

  /* ================= مساعدات ================= */
  function boardOrEmpty(n) { return Q.board ? Q.board(n) : ''; }
  function r() { return Q.S.room; }
  function order() { return Q.defenseOrder(); }
  function turns() { return (r() && r().questions) || []; }
  function turnNo() { return (r() && r().round_index) || 0; }
  function current() {
    var o = order();
    if (!o.length) return null;
    return o[turnNo() % o.length];
  }
  function level() {
    var f = String((r() && r().focus) || '');
    var m = f.match(/^tod:(.+)$/);
    return (m && BANK[m[1]]) ? m[1] : 'خفيف';
  }
  function playerById(id) { return Q.playerById(id); }

  /* جدول اللعبة: كل واحد يسأل كل واحد مرة واحدة، ومحدش يسأل نفسه.
     turn = رقم الدور، n = عدد اللاعبين، asker = turn % n، target = (asker + 1 + floor(turn/n)) % n */
  function scheduleFor(turn, o) {
    var n = o.length;
    if (n < 2) return { asker: o[0] || null, target: null };
    var b = Math.floor(turn / n), a = turn % n;
    return { asker: o[a % n], target: o[(a + 1 + b) % n] };
  }
  /* (بيتسجّل بعد تعريف Q.TOD تحت) */
  function usedTexts() {
    var s = {};
    turns().forEach(function (t) { if (t && t.text) s[t.text] = 1; });
    return s;
  }
  function pickItem(kind, lvl) {
    var pool = (BANK[lvl] && BANK[lvl][kind]) || [];
    var used = usedTexts();
    var free = pool.filter(function (x) { return !used[x]; });
    if (!free.length) free = pool;
    return free[Math.floor(Math.random() * free.length)] || '';
  }

  /* ================= بدء الوضع ================= */
  Q.TOD = {};
  Q.TOD.scheduleFor = scheduleFor;
  Q.TOD.level = level;
  Q.TOD.isMode = function () { return String((r() && r().focus) || '').indexOf('tod:') === 0; };

  Q.TOD.start = function () {
    var n = Math.max(1, order().length);
    return Q.updateRoom({
      status: 'tod_pick',
      round_index: 0,
      rounds: Math.max(1, n * (n - 1)),
      questions: [],
      phase_started_at: Q.now(),
      timer_ends_at: null
    }).then(function () { return Q.syncAll(); });
  };

  /* ================= الحركات ================= */
  Q.TOD.handle = function (act, el) {
    var v = el && el.getAttribute('data-v');
    var room = r();
    if (!room) return false;
    var cur = current();
    var mine = Q.S.me.id;
    var isCur = cur && cur.player_id === mine;

    if (act === 'tod-kind') {
      if (!isCur || room.status !== 'tod_pick') return true;
      var kind = v;
      if (kind === 'auto') kind = Math.random() < 0.5 ? 'صراحة' : 'جرأة';
      var sch = scheduleFor(turnNo(), order());
      if (!sch.target) { Q.toast('محتاجين لاعب تاني على الأقل'); return true; }
      var list = turns().slice();
      list.push({ pid: mine, kind: kind, target: sch.target.player_id, text: pickItem(kind, level()), done: null, at: Q.now() });
      var t0 = Q.now();
      var ms = kind === 'جرأة' ? 45000 : null;
      Q.updateRoom({
        questions: list, status: 'tod_play',
        phase_started_at: t0, timer_ends_at: ms ? t0 + ms : null
      }).then(function () { return Q.syncAll(); });
      return true;
    }

    if (act === 'tod-target') {
      if (!isCur || room.status !== 'tod_target') return true;
      var list2 = turns().slice();
      var rec = list2[list2.length - 1];
      if (!rec) return true;
      rec.target = v;
      rec.text = pickItem(rec.kind, level());
      var t = Q.now();
      var ms = rec.kind === 'جرأة' ? 45000 : null;
      Q.updateRoom({
        questions: list2, status: 'tod_play',
        phase_started_at: t, timer_ends_at: ms ? t + ms : null
      }).then(function () { return Q.syncAll(); });
      return true;
    }

    if (act === 'tod-done' || act === 'tod-dodge') {
      if (room.status !== 'tod_play') return true;
      var list3 = turns().slice();
      var rec2 = list3[list3.length - 1];
      if (!rec2 || rec2.done !== null) return true;
      var canMark = (rec2.pid === mine || rec2.target === mine);
      if (!canMark) return true;
      rec2.done = act === 'tod-done';
      rec2.markedBy = mine;
      Q.updateRoom({ questions: list3, status: 'tod_result', phase_started_at: Q.now(), timer_ends_at: null })
        .then(function () { return Q.TOD.score(rec2, list3.length - 1); })
        .then(function () { return Q.syncAll(); });
      return true;
    }

    if (act === 'tod-next') {
      if (!Q.S.me.isHost) return true;
      return Q.TOD.next(), true;
    }
    return false;
  };

  Q.TOD.score = function (rec, idx) {
    var pts = 0;
    if (rec.done) pts = rec.kind === 'جرأة' ? 30 : 20;
    else pts = -20;
    var roundIdx = 200 + idx;
    return Q.sb.from('qd_answers').upsert({
      room_code: r().code, round_index: roundIdx, player_id: rec.target,
      choice: null, confident: false, points: pts
    }, { onConflict: 'room_code,round_index,player_id' })
      .then(function () { return Q.recomputeTotals(); });
  };

  Q.TOD.next = function () {
    var room = r();
    var nextTurn = turnNo() + 1;
    if (nextTurn >= (room.rounds || 1)) {
      return Q.updateRoom({ status: 'tod_end', phase_started_at: Q.now(), timer_ends_at: null })
        .then(function () { return Q.syncAll(); });
    }
    return Q.updateRoom({ status: 'tod_pick', round_index: nextTurn, phase_started_at: Q.now(), timer_ends_at: null })
      .then(function () { return Q.syncAll(); });
  };

  /* المراحل اللي بتمشي لوحدها */
  Q.TOD.tick = function (room, t, grace) {
    // لو اللي عليه الدور اتطرد أو خرج، الدور يعدي
    if (room.status === 'tod_pick') {
      var curT = current();
      if (!curT || !playerById(curT.player_id)) return Q.TOD.next();
    }
    if (room.status === 'tod_play') {
      var lastRec = turns()[turns().length - 1];
      if (lastRec && lastRec.target && !playerById(lastRec.target)) {
        var l2 = turns().slice();
        l2[l2.length - 1].done = false;
        return Q.updateRoom({ questions: l2, status: 'tod_result', phase_started_at: Q.now(), timer_ends_at: null })
          .then(function () { return Q.syncAll(); });
      }
    }
    if (room.status === 'tod_play' && room.timer_ends_at && t >= room.timer_ends_at + grace) {
      var list = turns().slice();
      var rec = list[list.length - 1];
      if (rec && rec.done === null) {
        rec.done = false; rec.auto = true;
        return Q.updateRoom({ questions: list, status: 'tod_result', phase_started_at: Q.now(), timer_ends_at: null })
          .then(function () { return Q.TOD.score(rec, list.length - 1); })
          .then(function () { return Q.syncAll(); });
      }
    }
    if (room.status === 'tod_result' && t >= (room.phase_started_at || 0) + 9000 + grace) {
      return Q.TOD.next();
    }
    return null;
  };

  /* ================= الشاشات ================= */
  function turnStrip() {
    var o = order(), n = turnNo();
    return '<div class="dturns">' + o.map(function (p, i) {
      var cls = i < (n % o.length) ? 'done' : (i === (n % o.length) ? 'now' : '');
      return '<span class="dturn ' + cls + '">' + Q.ar(i + 1) + ' · ' + Q.esc(p.name) + '</span>';
    }).join('') + '</div>';
  }

  function head(title, sub) {
    return '<div class="qhead"><span class="sticker brick">صراحة وجرأة · ' + Q.esc(level()) + '</span>' +
      '<span class="tiny muted" id="clock"></span></div>' +
      '<div class="timer-wrap"><div class="timer-bar" id="tbar"></div></div>' +
      '<p class="qtext" style="font-size:23px">' + Q.esc(title) + '</p>' +
      (sub ? '<p class="small muted" style="margin:-8px 0 12px">' + sub + '</p>' : '');
  }

  Q.TOD.view = function () {
    var room = r();
    if (!room) return '<div class="wait">لحظة…</div>';
    var cur = current();
    var mine = Q.S.me.id;
    var isCur = cur && cur.player_id === mine;
    var st = room.status;

    if (st === 'tod_pick') {
      var who = isCur ? 'دورك انت' : ('دور ' + Q.esc(cur ? cur.name : ''));
      var sch0 = scheduleFor(turnNo(), order());
      return head(who + ' — صراحة ولا جرأة؟',
        isCur
          ? ('اللعبة هتختار مين هتسأله' + (sch0.target ? ' — جايه على ' + Q.esc(sch0.target.name) : '') + '. اختار النوع، أو سيبها للعبة.')
          : 'مستنيينه يختار…') +
        turnStrip() +
        (isCur ? '<div class="todkinds">' +
          '<button class="btn todk" data-act="tod-kind" data-v="صراحة">صراحة<span>سؤال تجاوب عليه بصراحة</span></button>' +
          '<button class="btn todk dare" data-act="tod-kind" data-v="جرأة">جرأة<span>تحدي عليك تايمر، واللي يعمله بياخد نقط</span></button>' +
          '<button class="btn ghost sm" data-act="tod-kind" data-v="auto">اللعبة تختار لي</button>' +
        '</div>' : '') +
        boardOrEmpty(6);
    }

    if (st === 'tod_target') {
      var rec = turns()[turns().length - 1] || {};
      var others = order().filter(function (p) { return p.player_id !== mine; });
      return head('توجّه لمين؟', (isCur ? 'اختار مين يستلم ال' + Q.esc(rec.kind || '') : 'مستنيين ' + Q.esc(cur ? cur.name : '') + ' يختار.')) +
        turnStrip() +
        (isCur ? '<div class="todwho">' + others.map(function (p) {
          return '<button class="btn ghost" data-act="tod-target" data-v="' + Q.esc(p.player_id) + '">' + Q.esc(p.name) + '</button>';
        }).join('') + '</div>' : '') +
        boardOrEmpty(6);
    }

    if (st === 'tod_play') {
      var rec2 = turns()[turns().length - 1] || {};
      var asker = playerById(rec2.pid) || { name: 'لاعب' };
      var target = playerById(rec2.target) || { name: 'لاعب' };
      var mineTarget = rec2.target === mine;
      var mineAsker = rec2.pid === mine;
      var isDare = rec2.kind === 'جرأة';
      return head(rec2.kind + ' على ' + target.name, Q.esc(asker.name) + ' بيوجّه لـ' + Q.esc(target.name) + ' · المستوى ' + Q.esc(level())) +
        '<div class="todcard' + (isDare ? ' dare' : '') + '">' + Q.esc(rec2.text || '') + '</div>' +
        (isDare ? '<p class="tiny muted center">التايمر شغال — اللي يعملها +٣٠، واللي يهرب −٢٠.</p>'
                : '<p class="tiny muted center">صراحة: الإجابة +٢٠.</p>') +
        ((mineTarget || mineAsker)
          ? '<div class="btn-row"><button class="btn" data-act="tod-done">عملها</button>' +
            '<button class="btn ghost" data-act="tod-dodge">هرب</button></div>'
          : '<p class="small muted center">مستنيين ' + Q.esc(target.name) + '…</p>') +
        turnStrip() + boardOrEmpty(6);
    }

    if (st === 'tod_result') {
      var rec3 = turns()[turns().length - 1] || {};
      var tg = playerById(rec3.target) || { name: 'لاعب' };
      var pts = rec3.done ? (rec3.kind === 'جرأة' ? 30 : 20) : -20;
      return head(rec3.done ? 'تمام!' : 'هرب!', Q.esc(tg.name) + ' · ' + (rec3.done ? '+' : '') + Q.ar(pts) + ' نقطة') +
        '<div class="todcard' + (rec3.kind === 'جرأة' ? ' dare' : '') + '">' + Q.esc(rec3.text || '') + '</div>' +
        (rec3.auto ? '<p class="tiny muted center">الوقت خلص من غير ما حد يأكد، فاتحسبت هروب.</p>' : '') +
        (Q.S.me.isHost ? '<div class="btn-row"><button class="btn ghost sm" data-act="tod-next">الدور اللي بعده</button></div>' : '') +
        boardOrEmpty(6);
    }

    if (st === 'tod_end') {
      var list = turns();
      var stats = {};
      order().forEach(function (p) { stats[p.player_id] = { name: p.name, t: 0, d: 0, pts: 0 }; });
      list.forEach(function (x) {
        var s = stats[x.target];
        if (!s) return;
        if (x.kind === 'صراحة') s.t++; else s.d++;
        if (x.done) s.pts += (x.kind === 'جرأة' ? 30 : 20); else s.pts -= 20;
      });
      var rows = Object.keys(stats).map(function (k) { return stats[k]; }).sort(function (a, b) { return b.pts - a.pts; });
      var top = rows[0];
      return '<div class="qhead"><span class="sticker">خلصت القعدة</span></div>' +
        '<p class="qtext" style="font-size:24px">تحليل صراحة وجرأة</p>' +
        '<div class="board"><h3>مين عمل إيه</h3>' + rows.map(function (s) {
          return '<div class="row"><span>' + Q.esc(s.name) + '</span><span class="tiny muted">' +
            Q.ar(s.t) + ' صراحة · ' + Q.ar(s.d) + ' جرأة</span><b>' + (s.pts > 0 ? '+' : '') + Q.ar(s.pts) + '</b></div>';
        }).join('') + '</div>' +
        '<p class="small muted center">' + (top ? Q.esc(top.name) + ' كان أشجع واحد في القعدة.' : '') + '</p>' +
        (Q.S.me.isHost
          ? '<div class="btn-row"><button class="btn" data-act="again">قعدة تانية</button></div>'
          : '<p class="tiny muted center">استنى المشرف يفتح قعدة تانية.</p>') +
        boardOrEmpty(6);
    }
    return '<div class="wait">لحظة…</div>';
  };
})();
