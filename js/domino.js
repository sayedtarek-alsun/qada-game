/* قعدة — وضع الدومينو
   الحالة كلها متخزنة في qd_rooms.questions كأوبجيكت واحد، عشان مفيش جداول جديدة:
   {hands, boneyard, board, left, right, turn, passes, round, over, winner, log} */
(function () {
  var Q = window.Q;
  var D = Q.DM = {};

  function r() { return Q.S.room; }
  function st() { return (r() && r().questions && !Array.isArray(r().questions)) ? r().questions : null; }
  function order() { return Q.defenseOrder(); }
  function me() { return Q.S.me.id; }
  function tiles() {
    var out = [];
    for (var a = 0; a <= 6; a++) for (var b = a; b <= 6; b++) out.push([a, b]);
    return out;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pips(h) { return h.reduce(function (s, t) { return s + t[0] + t[1]; }, 0); }
  function canPlay(hand, l, rr) {
    return hand.some(function (t) { return t[0] === l || t[1] === l || t[0] === rr || t[1] === rr; });
  }
  function playableSides(tile, l, rr) {
    var sides = [];
    if (tile[0] === l || tile[1] === l) sides.push('left');
    if (tile[0] === rr || tile[1] === rr) sides.push('right');
    return sides;
  }

  D.isMode = function () { return String((r() && r().focus) || '') === 'domino'; };

  /* ============ البدء ============ */
  D.start = function () {
    var o = order();
    if (o.length < 2) { Q.toast('الدومينو محتاج لاعبين على الأقل'); return Promise.resolve(); }
    var deck = shuffle(tiles());
    var hands = {};
    o.forEach(function (p) { hands[p.player_id] = deck.splice(0, 7); });
    var boneyard = deck;
    // مين يبدأ: أعلى دبل، وإلا أعلى مجموع
    var best = null, bestVal = -1;
    o.forEach(function (p) {
      hands[p.player_id].forEach(function (t) {
        var val = (t[0] === t[1]) ? 100 + t[0] : (t[0] + t[1]);
        if (val > bestVal) { bestVal = val; best = p.player_id; }
      });
    });
    var firstTile = null;
    // أول قطعة في الطاولة: أعلى دبل عند البادئ، وإلا أعلى قطعة عنده
    var starterHand = hands[best];
    var dbl = starterHand.filter(function (t) { return t[0] === t[1]; }).sort(function (x, y) { return y[0] - x[0]; })[0];
    var pick = dbl || starterHand.slice().sort(function (x, y) { return (y[0] + y[1]) - (x[0] + x[1]); })[0];
    hands[best] = starterHand.filter(function (t) { return t !== pick; });
    firstTile = pick;
    var state = {
      hands: hands,
      boneyard: boneyard,
      board: [{ a: firstTile[0], b: firstTile[1] }],
      left: firstTile[0],
      right: firstTile[1],
      turn: o.findIndex(function (p) { return p.player_id === best; }),
      passes: 0,
      round: 1,
      over: false,
      winner: null,
      log: ['بدأ ' + (Q.playerById(best) || {}).name + ' بـ ' + firstTile[0] + '·' + firstTile[1]]
    };
    return Q.updateRoom({ status: 'domino', questions: state, phase_started_at: Q.now(), timer_ends_at: null, rounds: 3 })
      .then(function () { return Q.syncAll(); });
  };

  /* ============ الحركات ============ */
  function save(state, extra) {
    var patch = { questions: state };
    if (extra) Object.keys(extra).forEach(function (k) { patch[k] = extra[k]; });
    return Q.updateRoom(patch).then(function () { return Q.syncAll(); });
  }

  function nextTurn(state, skip) {
    var o = order();
    state.turn = (state.turn + (skip ? 2 : 1)) % o.length;
    if (state.turn >= o.length) state.turn = 0;
  }

  D.play = function (tileIdx, side) {
    var state = st(); if (!state || state.over) return;
    var o = order();
    var cur = o[state.turn % o.length];
    if (!cur || cur.player_id !== me()) return;
    var hand = state.hands[me()] || [];
    var tile = hand[tileIdx];
    if (!tile) return;
    var sides = playableSides(tile, state.left, state.right);
    if (!sides.length) { Q.toast('القطعة دي مش على الطرفين'); return; }
    if (sides.length === 1) side = sides[0];
    if (!side || sides.indexOf(side) < 0) side = sides[0];
    var a = tile[0], b = tile[1];
    if (side === 'left') {
      if (b === state.left) { state.board.unshift({ a: a, b: b }); state.left = a; }
      else { state.board.unshift({ a: b, b: a }); state.left = b; }
    } else {
      if (a === state.right) { state.board.push({ a: a, b: b }); state.right = b; }
      else { state.board.push({ a: b, b: a }); state.right = a; }
    }
    state.hands[me()] = hand.filter(function (_, i) { return i !== tileIdx; });
    state.passes = 0;
    state.log.push((Q.S.me.name || 'لاعب') + ' نزّل ' + a + '·' + b);
    if (state.log.length > 12) state.log.shift();
    if (!state.hands[me()].length) {
      state.over = true; state.winner = me();
      return D.finish(state);
    }
    nextTurn(state, false);
    return save(state);
  };

  D.draw = function () {
    var state = st(); if (!state || state.over) return;
    var o = order();
    var cur = o[state.turn % o.length];
    if (!cur || cur.player_id !== me()) return;
    var got = [];
    while (state.boneyard.length) {
      var t = state.boneyard.pop();
      state.hands[me()].push(t);
      got.push(t);
      if (playableSides(t, state.left, state.right).length) break;
    }
    if (!got.length) {
      // المخزن فاضي: نعدّي
      state.passes++;
      state.log.push((Q.S.me.name || 'لاعب') + ' عدّى');
      if (state.passes >= o.length) return D.blocked(state);
      nextTurn(state, false);
      return save(state);
    }
    state.log.push((Q.S.me.name || 'لاعب') + ' سحب ' + got.length + ' قطعة');
    if (state.log.length > 12) state.log.shift();
    return save(state);
  };

  D.pass = function () {
    var state = st(); if (!state || state.over) return;
    var o = order();
    var cur = o[state.turn % o.length];
    if (!cur || cur.player_id !== me()) return;
    state.passes++;
    state.log.push((Q.S.me.name || 'لاعب') + ' عدّى');
    if (state.passes >= o.length) return D.blocked(state);
    nextTurn(state, false);
    return save(state);
  };

  D.blocked = function (state) {
    var o = order();
    var best = null, bestPips = Infinity;
    o.forEach(function (p) {
      var pv = pips(state.hands[p.player_id] || []);
      if (pv < bestPips) { bestPips = pv; best = p.player_id; }
    });
    state.over = true; state.winner = best; state.blocked = true;
    return D.finish(state);
  };

  D.finish = function (state) {
    var o = order();
    var winner = state.winner;
    var gain = 0;
    o.forEach(function (p) {
      if (p.player_id !== winner) gain += pips(state.hands[p.player_id] || []);
    });
    if (!gain) gain = 10;
    state.gain = gain;
    var idx = 300 + (state.round || 1);
    var p = Q.sb.from('qd_answers').upsert({
      room_code: r().code, round_index: idx, player_id: winner,
      choice: null, confident: false, points: gain
    }, { onConflict: 'room_code,round_index,player_id' }).then(function () { return Q.recomputeTotals(); });
    return p.then(function () { return save(state, { phase_started_at: Q.now() }); });
  };

  D.nextRound = function () {
    var state = st(); if (!state) return;
    var round = (state.round || 1) + 1;
    var o = order();
    var deck = shuffle(tiles());
    var hands = {};
    o.forEach(function (p) { hands[p.player_id] = deck.splice(0, 7); });
    var best = null, bestVal = -1;
    o.forEach(function (p) {
      hands[p.player_id].forEach(function (t) {
        var val = (t[0] === t[1]) ? 100 + t[0] : (t[0] + t[1]);
        if (val > bestVal) { bestVal = val; best = p.player_id; }
      });
    });
    var sh = hands[best];
    var dbl = sh.filter(function (t) { return t[0] === t[1]; }).sort(function (x, y) { return y[0] - x[0]; })[0];
    var pick = dbl || sh.slice().sort(function (x, y) { return (y[0] + y[1]) - (x[0] + x[1]); })[0];
    hands[best] = sh.filter(function (t) { return t !== pick; });
    var s2 = {
      hands: hands, boneyard: deck, board: [{ a: pick[0], b: pick[1] }],
      left: pick[0], right: pick[1],
      turn: o.findIndex(function (p) { return p.player_id === best; }),
      passes: 0, round: round, over: false, winner: null,
      log: ['جولة ' + round + ' — بدأ ' + (Q.playerById(best) || {}).name]
    };
    return save(s2, { phase_started_at: Q.now() });
  };

  D.handle = function (act, el) {
    if (!D.isMode()) return false;
    var v = el && el.getAttribute('data-v');
    if (act === 'dm-play') { D.play(+v, el.getAttribute('data-s')); return true; }
    if (act === 'dm-draw') { D.draw(); return true; }
    if (act === 'dm-pass') { D.pass(); return true; }
    if (act === 'dm-next-round') { D.nextRound(); return true; }
    if (act === 'dm-restart') { D.start(); return true; }
    return false;
  };

  /* ============ العرض ============ */
  function tileHTML(a, b, cls) {
    return '<span class="dtile' + (cls ? ' ' + cls : '') + '">' +
      '<i class="dp">' + pipDots(a) + '</i><i class="dp">' + pipDots(b) + '</i></span>';
  }
  function pipDots(n) {
    var layout = ['', 'c', 'tl br', 'tl c br', 'tl tr bl br', 'tl tr c bl br', 'tl tr ml mb bl br'];
    var cells = (layout[n] || '').split(' ').filter(Boolean);
    var out = '';
    for (var i = 0; i < 9; i++) out += '<b class="pc' + (cells.indexOf(['tl', 'tc', 'tr', 'ml', 'c', 'mr', 'bl', 'bc', 'br'][i]) >= 0 ? ' on' : '') + '"></b>';
    return out;
  }

  var lastTurnKey = '';
  D.view = function () {
    var state = st();
    if (!state) return '<div class="wait">بنوزّع القطع…</div>';
    var o = order();
    var cur = o[state.turn % o.length] || {};
    var myHand = state.hands[me()] || [];
    var myTurn = cur.player_id === me() && !state.over;
    var key = (state.round || 1) + ':' + state.turn + ':' + (state.over ? 'x' : '');
    if (key !== lastTurnKey) {
      lastTurnKey = key;
      if (myTurn && Q.beep) Q.beep(true);
      else if (!state.over && Q.beep) Q.beep(false);
    }
    var others = o.filter(function (p) { return p.player_id !== me(); });

    var boardHTML = state.board.map(function (t) { return tileHTML(t.a, t.b, 'board'); }).join('');
    var ends = '<div class="dends"><span class="dend">' + Q.ar(state.left) + '</span>' +
      '<span class="dtips tiny muted">' + (state.blocked ? 'الطاولة اتقفلت' : (state.over ? 'خلصت' : 'الدور: ' + Q.esc(cur.name || ''))) + '</span>' +
      '<span class="dend">' + Q.ar(state.right) + '</span></div>';

    var opp = others.map(function (p) {
      var n = (state.hands[p.player_id] || []).length;
      return '<span class="vchip' + (p.player_id === cur.player_id ? ' talk' : '') + '">' + Q.esc(p.name) + ' · ' + Q.ar(n) + ' قطعة</span>';
    }).join('');

    var handHTML = myHand.map(function (t, i) {
      var sides = playableSides(t, state.left, state.right);
      var can = myTurn && sides.length;
      var cls = can ? 'can' : (myTurn ? 'no' : '');
      var inner = tileHTML(t[0], t[1], cls);
      if (can && sides.length > 1) {
        return '<span class="dwrap">' + inner +
          '<button class="btn sm dside" data-act="dm-play" data-v="' + i + '" data-s="left">شمال</button>' +
          '<button class="btn sm dside" data-act="dm-play" data-v="' + i + '" data-s="right">يمين</button></span>';
      }
      if (can) return '<button class="dbtn" data-act="dm-play" data-v="' + i + '">' + inner + '</button>';
      return inner;
    }).join('');

    var controls = '';
    if (!state.over) {
      if (myTurn) {
        var has = canPlay(myHand, state.left, state.right);
        controls = '<div class="btn-row">' +
          (has ? '<span class="tiny muted">دوس على قطعة تنزّلها</span>'
               : (state.boneyard.length ? '<button class="btn" data-act="dm-draw">اسحب من المخزن</button>'
                                        : '<button class="btn" data-act="dm-pass">عدّي</button>')) +
          '</div>';
      } else {
        controls = '<p class="small muted center">دور ' + Q.esc(cur.name || '') + '…</p>';
      }
    } else {
      var w = Q.playerById(state.winner) || { name: 'لاعب' };
      controls = '<div class="board"><h3>خلصت الجولة</h3>' +
        '<p class="small">' + Q.esc(w.name) + ' كسب' + (state.gain ? ' و+ ' + Q.ar(state.gain) + ' نقطة' : '') + '</p></div>' +
        '<div class="btn-row">' +
        (state.round < (r().rounds || 3) ? '<button class="btn" data-act="dm-next-round">جولة جديدة</button>' : '') +
        '<button class="btn ghost" data-act="dm-restart">نلعب تاني من الأول</button></div>';
    }

    return '<div class="qhead"><span class="sticker brick">دومينو · جولة ' + Q.ar(state.round || 1) + '</span>' +
      '<span class="tiny muted">' + Q.ar(state.boneyard.length) + ' في المخزن</span></div>' +
      '<div class="dboard">' + boardHTML + '</div>' + ends +
      '<div class="dwho">' + opp + '</div>' +
      '<h3 style="font-size:15px;margin:6px 0 4px">قطعك (' + Q.ar(myHand.length) + ')</h3>' +
      '<div class="dhand">' + (handHTML || '<span class="small muted">مفيش قطع</span>') + '</div>' +
      controls +
      '<p class="tiny muted center" style="margin-top:10px">' + Q.esc((state.log || []).slice(-1)[0] || '') + '</p>';
  };
})();
