/* قعدة — وضع الدومينو
   الحالة كلها متخزنة في qd_rooms.questions كأوبجيكت واحد، عشان مفيش جداول جديدة:
   {hands, boneyard, board, left, right, turn, passes, round, over, winner, log} */
(function () {
  var Q = window.Q;
  var D = Q.DM = {};
  var lastBoardLen = 0;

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

  /* ============ الكمبيوتر ============ */
  function botOn() { return !!(r() && r().dm_bot); }
  function botId() { return 'BOT-' + ((r() && r().code) || ''); }
  function isBot(p) { return !!(p && p.player_id === botId()); }
  D.ensureBot = function () {
    if (!botOn()) return Promise.resolve();
    var id = botId();
    var has = (Q.S.players || []).some(function (p) { return p.player_id === id; });
    if (has) return Promise.resolve();
    return Q.sb.from('qd_players').insert({
      room_code: r().code, player_id: id, name: 'الكمبيوتر', color: 3, is_host: false, score: 0
    }).then(function () { return Q.syncAll(); });
  };
  D.removeBot = function () {
    if (!r()) return Promise.resolve();
    return Q.sb.from('qd_players').delete().eq('room_code', r().code).eq('player_id', botId())
      .then(function () { return Q.syncAll(); });
  };

  /* حركة الكمبيوتر: نفس قواعد اللعب بالظبط */
  function botAct(state) {
    var o = order();
    var cur = o[state.turn % o.length];
    if (!cur || !isBot(cur)) return;
    var hand = state.hands[cur.player_id] || [];
    // اختيار أذكى: ينزّل أتقل قطعة (مجموع النقط) مع تفضيل الدبل،
    // ويحاول يفتح الطرف اللي عنده قطع كتير تطابقه
    var best = null;
    for (var i = 0; i < hand.length; i++) {
      var sd = playableSides(hand[i], state.left, state.right);
      if (!sd.length) continue;
      var t2 = hand[i];
      var score = (t2[0] + t2[1]) * 10 + (t2[0] === t2[1] ? 6 : 0);
      // لو القطعة تطابق الطرفين، يفضّل الطرف اللي عنده قطع أكتر تطابقه
      for (var k = 0; k < hand.length; k++) {
        if (k === i) continue;
        var o2 = hand[k];
        if (t2[0] === o2[0] || t2[0] === o2[1]) score += 1;
        if (t2[1] === o2[0] || t2[1] === o2[1]) score += 1;
      }
      if (!best || score > best.score) best = { idx: i, side: sd[0], score: score };
    }
    var idx = best ? best.idx : -1, side = best ? best.side : null;
    if (idx < 0) {
      // مفيش حركة: يسحب من المخزن، ولو مفيش يعدّي
      if (state.boneyard.length) {
        var got = 0;
        while (state.boneyard.length) {
          var t = state.boneyard.pop();
          state.hands[cur.player_id].push(t); got++;
          if (playableSides(t, state.left, state.right).length) break;
        }
        state.log.push('الكمبيوتر سحب ' + got + ' قطعة');
        if (state.log.length > 12) state.log.shift();
        return save(state);
      }
      state.passes++;
      state.log.push('الكمبيوتر عدّى');
      if (state.log.length > 12) state.log.shift();
      if (state.passes >= o.length) return D.blocked(state);
      nextTurn(state, false);
      return save(state);
    }
    var tile = hand[idx], a = tile[0], b = tile[1];
    if (side === 'left') {
      if (b === state.left) { state.board.unshift({ a: a, b: b }); state.left = a; }
      else { state.board.unshift({ a: b, b: a }); state.left = b; }
    } else {
      if (a === state.right) { state.board.push({ a: a, b: b }); state.right = b; }
      else { state.board.push({ a: b, b: a }); state.right = a; }
    }
    state.hands[cur.player_id] = hand.filter(function (_, i) { return i !== idx; });
    state.passes = 0;
    state.log.push('الكمبيوتر نزّل ' + a + '·' + b);
    if (state.log.length > 12) state.log.shift();
    if (!state.hands[cur.player_id].length) { state.over = true; state.winner = cur.player_id; return D.finish(state); }
    nextTurn(state, false);
    return save(state);
  }

  var botBusy = false;
  D.botMaybe = function () {
    if (!botOn() || !Q.S.room || !Q.S.me) return;
    if (!Q.S.me.isHost) return;                 // المضيف بس هو اللي بيحرّك الكمبيوتر
    var state = st(); if (!state || state.over) return;
    var o = order();
    var cur = o[state.turn % o.length];
    if (!cur || !isBot(cur)) return;
    if (botBusy) return;
    botBusy = true;
    setTimeout(function () {
      botBusy = false;
      var s2 = st(); if (!s2 || s2.over) return;
      var o2 = order(); var c2 = o2[s2.turn % o2.length];
      if (!c2 || !isBot(c2)) return;
      try { botAct(s2); } catch (e) {}
    }, 1000);
  };
  setInterval(function () { try { D.botMaybe(); } catch (e) {} }, 1600);

  /* ============ البدء ============ */
  D.start = function () {
    if (botOn()) {
      return D.ensureBot().then(function () { return D.startReal(); });
    }
    return D.startReal();
  };

  D.startReal = function () {
    var o = order();
    if (o.length < 2) { Q.toast('الدومينو محتاج لاعبين على الأقل'); return Promise.resolve(); }
    var deck = shuffle(tiles());
    var hands = {};
    o.forEach(function (p) { hands[p.player_id] = deck.splice(0, (r().dm_pieces || 7)); });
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
    o.forEach(function (p) { hands[p.player_id] = deck.splice(0, (r().dm_pieces || 7)); });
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
    if (act === 'dm-zoom') {
      var z = +v;
      zoom = (z === 0) ? 1 : Math.min(2.2, Math.max(0.7, zoom + z * 0.2));
      Q.render();
      return true;
    }
    return false;
  };

  /* ============ العرض ============ */
  var TW = 66, TH = 34, GAPX = 2, GAPY = 22, PER_ROW = 5, THICK = 6;
  function jitter(i) { return Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1); }   // عشوائي ثابت لكل قطعة

  function pipSVG(cx, cy, halfW, halfH, n, idp) {
    var pos = {
      0: [],
      1: [[0.5, 0.5]],
      2: [[0.26, 0.24], [0.74, 0.76]],
      3: [[0.24, 0.22], [0.5, 0.5], [0.76, 0.78]],
      4: [[0.26, 0.24], [0.74, 0.24], [0.26, 0.76], [0.74, 0.76]],
      5: [[0.24, 0.22], [0.76, 0.22], [0.5, 0.5], [0.24, 0.78], [0.76, 0.78]],
      6: [[0.26, 0.18], [0.74, 0.18], [0.26, 0.5], [0.74, 0.5], [0.26, 0.82], [0.74, 0.82]]
    }[n] || [];
    var r = Math.min(halfW, halfH) * 0.225;
    return pos.map(function (q) {
      var x = (cx - halfW + 2 * halfW * q[0]).toFixed(1);
      var y = (cy - halfH + 2 * halfH * q[1]).toFixed(1);
      return '<circle cx="' + x + '" cy="' + y + '" r="' + r.toFixed(1) + '" fill="url(#pipG)"/>' +
             '<circle cx="' + x + '" cy="' + (y + r * 0.34) + '" r="' + (r * 0.62).toFixed(1) + '" fill="rgba(255,255,255,.13)"/>' +
             '<circle cx="' + x + '" cy="' + (y - r * 0.12) + '" r="' + (r * 0.9).toFixed(1) + '" fill="none" stroke="rgba(0,0,0,.35)" stroke-width=".7"/>';
    }).join('');
  }

  // قطعة واحدة بعمق: وش + حرف جانبي + ظل + لمعة
  function tile3D(cx, cy, a, b, rot, opts) {
    opts = opts || {};
    var w = opts.vertical ? TH : TW, h = opts.vertical ? TW : TH;
    if (opts.hOverride) h = opts.hOverride;
    var x = -w / 2, y = -h / 2;
    var g = '<g transform="translate(' + cx.toFixed(1) + ',' + cy.toFixed(1) + ') rotate(' + rot.toFixed(1) + ')">';
    // ظل
    g += '<rect x="' + (x + 2) + '" y="' + (y + THICK + 3) + '" width="' + w + '" height="' + h + '" rx="6" fill="rgba(0,0,0,.42)" filter="url(#soft)"/>';
    // حرف جانبي
    g += '<rect x="' + x + '" y="' + (y + THICK) + '" width="' + w + '" height="' + h + '" rx="6" fill="url(#sideG)"/>';
    // الوش
    g += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="url(#ivoryG)" stroke="rgba(255,255,255,.65)" stroke-width=".8"/>';
    // لمعة خفيفة أعلى الوش
    g += '<rect x="' + (x + 2) + '" y="' + (y + 1.5) + '" width="' + (w - 4) + '" height="' + (h * 0.32) + '" rx="5" fill="url(#sheenG)"/>';
    // الخط الفاصل + النقط
    if (opts.vertical) {
      g += '<line x1="' + (-w / 2 + 4) + '" y1="0" x2="' + (w / 2 - 4) + '" y2="0" stroke="#3A3346" stroke-width=".9"/>';
      g += pipSVG(0, -h * 0.25, w * 0.3, h * 0.16, a) + pipSVG(0, h * 0.25, w * 0.3, h * 0.16, b);
    } else {
      g += '<line x1="0" y1="' + (-h / 2 + 4) + '" x2="0" y2="' + (h / 2 - 4) + '" stroke="#3A3346" stroke-width=".9"/>';
      g += pipSVG(-w * 0.25, 0, w * 0.16, h * 0.3, a) + pipSVG(w * 0.25, 0, w * 0.16, h * 0.3, b);
    }
    if (opts.hot) g += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="none" stroke="#F5C24B" stroke-width="2"/>';
    g += '</g>';
    return g;
  }

  function boardLayout(board) {
    // مسار بيلف زي الثعبان: صف أفقي، وبعده قطعة رأسية بتربط لتحت، وبعدها صف راجع بالعكس
    var per = PER_ROW, cells = [], n = board.length;
    var rowH = TH + TW + GAPY * 2;
    var i = 0, row = 0;
    while (i < n) {
      var rev = row % 2 === 1;
      var rowY = row * rowH;
      var count = Math.min(per, n - i);
      for (var k = 0; k < count && i < n; k++, i++) {
        var col = rev ? (per - 1 - k) : k;
        cells.push({ x: col * (TW + GAPX) + TW / 2, y: rowY + TH / 2, vertical: false, rev: rev, idx: i });
      }
      if (i < n) {
        var lastX = cells[cells.length - 1].x;
        cells.push({ x: lastX + (rev ? -1 : 1) * ((TW - TH) / 2), y: rowY + TH + GAPY + TW / 2, vertical: true, rev: false, idx: i });
        i++;
      }
      row++;
    }
    // الدبل بيتحط بالعرض على الخط، والباقي في اتجاه الخط
    cells.forEach(function (c) {
      var t = board[c.idx] || { a: 0, b: 0 };
      c.dbl = (t.a === t.b);
      c.drawVertical = c.dbl ? !c.vertical : c.vertical;
    });
    var minX = 0, maxX = 0, minY = 0, maxY = 0;
    cells.forEach(function (c) {
      var w2 = c.drawVertical ? TH : TW, h2 = c.drawVertical ? (c.dbl ? TW * 0.9 : TW) : TH;
      minX = Math.min(minX, c.x - w2 / 2); maxX = Math.max(maxX, c.x + w2 / 2);
      minY = Math.min(minY, c.y - h2 / 2);
      maxY = Math.max(maxY, c.y + h2 / 2 + THICK + 6);
    });
    return { cells: cells, minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function boardSVG(state) {
    var L = boardLayout(state.board);
    var pad = 12;
    var W = (L.maxX - L.minX) + pad * 2, H = (L.maxY - L.minY) + pad * 2;
    var out = '';
    state.board.forEach(function (t, i) {
      var c = L.cells[i];
      var r = (jitter(i) * 2 - 1) * 2.5;                  // ميل عشوائي ±2.5 درجة
      var dx = (jitter(i + 7) * 2 - 1) * 0.8;
      var dy = (jitter(i + 13) * 2 - 1) * 0.8;
      // في الصف الراجع القطعة بتتقلب أفقياً عشان طرفها اللي في اتجاه المسار يبقى صح
      var a = t.a, b = t.b;
      if (c.rev && !c.vertical) { a = t.b; b = t.a; }
      out += tile3D(c.x - L.minX + pad + dx, c.y - L.minY + pad + dy, a, b, r, {
        vertical: c.drawVertical, hOverride: c.dbl ? TW * 0.9 : 0, hot: i === state.board.length - 1
      });
    });
    return '<svg class="dsvg" viewBox="0 0 ' + W.toFixed(0) + ' ' + H.toFixed(0) + '" width="' + W.toFixed(0) + '" height="' + H.toFixed(0) + '" preserveAspectRatio="xMidYMin meet">' +
      '<defs>' +
      '<linearGradient id="ivoryG" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="#FFFEF9"/><stop offset="0.55" stop-color="#F8F2E4"/><stop offset="1" stop-color="#E8DFCB"/></linearGradient>' +
      '<linearGradient id="sideG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4D9C1"/><stop offset="1" stop-color="#B8AA8E"/></linearGradient>' +
      '<linearGradient id="sheenG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.55)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></linearGradient>' +
      '<radialGradient id="pipG" cx="0.42" cy="0.34" r="0.8"><stop offset="0" stop-color="#0A0A0C"/><stop offset="0.75" stop-color="#141317"/><stop offset="1" stop-color="#2A2730"/></radialGradient>' +
      '<filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>' +
      '</defs>' + out + '</svg>';
  }

  function handTile(a, b, cls) {
    var rot = (jitter(a * 7 + b) * 2 - 1) * 3;
    return '<svg class="dtileSvg' + (cls ? ' ' + cls : '') + '" viewBox="0 0 ' + (TW + 12) + ' ' + (TH + 14) + '" width="' + (TW + 12) + '" height="' + (TH + 14) + '">' +
      '<defs>' +
      '<linearGradient id="hv' + a + b + '" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#FFFEF9"/><stop offset="1" stop-color="#EDE3CF"/></linearGradient>' +
      '<radialGradient id="hp' + a + b + '" cx="0.42" cy="0.34" r="0.8"><stop offset="0" stop-color="#0A0A0C"/><stop offset="1" stop-color="#2A2730"/></radialGradient>' +
      '</defs>' +
      '<g transform="translate(' + (TW / 2 + 6) + ',' + (TH / 2 + 6) + ') rotate(' + rot.toFixed(1) + ')">' +
      '<rect x="' + (-TW / 2 + 1) + '" y="' + (-TH / 2 + THICK) + '" width="' + TW + '" height="' + TH + '" rx="6" fill="url(#sideG)"/>' +
      '<rect x="' + (-TW / 2) + '" y="' + (-TH / 2) + '" width="' + TW + '" height="' + TH + '" rx="6" fill="url(#hv' + a + b + ')" stroke="rgba(255,255,255,.6)" stroke-width=".8"/>' +
      '<line x1="0" y1="' + (-TH / 2 + 4) + '" x2="0" y2="' + (TH / 2 - 4) + '" stroke="#3A3346" stroke-width=".9"/>' +
      pipSVG(-TW * 0.25, 0, TW * 0.16, TH * 0.3, a).replace(/url\(#pipG\)/g, 'url(#hp' + a + b + ')') +
      pipSVG(TW * 0.25, 0, TW * 0.16, TH * 0.3, b).replace(/url\(#pipG\)/g, 'url(#hp' + a + b + ')') +
      '</g></svg>';
  }

  var lastTurnKey = '';
  var zoom = 1;   // تكبير الطاولة (زي أزرار + / - / رجّع)

  D.view = function () {
    var state = st();
    if (!state) return '<div class="wait">بنوزّع القطع…</div>';
    var o = order();
    var cur = o[state.turn % o.length] || {};
    var myHand = state.hands[me()] || [];
    var myTurn = cur.player_id === me() && !state.over;
    var others = o.filter(function (p) { return p.player_id !== me(); });

    if (lastBoardLen !== state.board.length) {
      lastBoardLen = state.board.length;
      if (Q.clack) Q.clack();
    }
    var key = (state.round || 1) + ':' + state.turn + ':' + (state.over ? 'x' : '');
    if (key !== lastTurnKey) {
      lastTurnKey = key;
      if (myTurn && Q.beep) Q.beep(true);
      else if (!state.over && Q.beep) Q.beep(false);
    }

    var opp = others.map(function (p) {
      var n2 = (state.hands[p.player_id] || []).length;
      var backs = '';
      for (var b = 0; b < Math.min(n2, 7); b++) backs += '<i class="dback"></i>';
      return '<div class="dop' + (p.player_id === cur.player_id ? ' talk' : '') + '">' +
        '<span class="dopname">' + Q.esc(p.name) + '</span>' +
        '<span class="dopn tiny">' + Q.ar(n2) + ' قطعة</span>' +
        '<span class="dopbacks">' + (backs || '<i class="dback off"></i>') + '</span></div>';
    }).join('');

    var handHTML = myHand.map(function (t, i) {
      var sides = playableSides(t, state.left, state.right);
      var can = myTurn && sides.length;
      var cls = can ? 'can' : (myTurn ? 'no' : '');
      var inner = handTile(t[0], t[1], cls);
      if (can && sides.length > 1) {
        return '<span class="dwrap">' + inner + '<span class="dsides">' +
          '<button class="btn sm dside" data-act="dm-play" data-v="' + i + '" data-s="left">شمال</button>' +
          '<button class="btn sm dside" data-act="dm-play" data-v="' + i + '" data-s="right">يمين</button>' +
          '</span></span>';
      }
      if (can) return '<button class="dbtn" data-act="dm-play" data-v="' + i + '">' + inner + '</button>';
      return '<span class="dwrap">' + inner + '</span>';
    }).join('');

    var controls = '';
    if (!state.over) {
      if (myTurn) {
        var has = canPlay(myHand, state.left, state.right);
        controls = '<div class="btn-row">' +
          (has ? '<span class="tiny muted">دوس على قطعة تنزّلها على الطرف المطابق</span>'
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
      '<div class="dtable">' +
        '<div class="dendbig l">' + Q.ar(state.left) + '</div>' +
        '<div class="dendbig r">' + Q.ar(state.right) + '</div>' +
        '<div class="dboardwrap" style="--dz:' + zoom.toFixed(2) + '">' + boardSVG(state) + '</div>' +
        '<div class="dzoom">' +
          '<button class="dzbtn" data-act="dm-zoom" data-v="1" aria-label="كبّر">+</button>' +
          '<button class="dzbtn" data-act="dm-zoom" data-v="0" aria-label="رجّع">⟲</button>' +
          '<button class="dzbtn" data-act="dm-zoom" data-v="-1" aria-label="صغّر">−</button>' +
        '</div>' +
        '<p class="dtips tiny center">' + (state.blocked ? 'الطاولة اتقفلت' : (state.over ? 'خلصت' : 'الدور: ' + Q.esc(cur.name || ''))) + '</p>' +
      '</div>' +
      '<div class="dwho">' + opp + '</div>' +
      '<h3 style="font-size:15px;margin:6px 0 4px">قطعك (' + Q.ar(myHand.length) + ')</h3>' +
      '<div class="dhand">' + (handHTML || '<span class="small muted">مفيش قطع</span>') + '</div>' +
      controls +
      '<p class="tiny muted center" style="margin-top:10px">' + Q.esc((state.log || []).slice(-1)[0] || '') + '</p>';
  };
})();
