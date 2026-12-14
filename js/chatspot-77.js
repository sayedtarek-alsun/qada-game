/* ===== مكان زرار الدردشة: بالقياس، في فراغ حقيقي مش فوق أي عنصر ===== */
(function () {
  var Q = window.Q; if (!Q) return;

  function rects(el) { return el.getBoundingClientRect(); }
  function overlap(a, b) {
    return !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
  }

  /* العناصر اللي مينفعش الزرار يغطيها */
  function blockers(self) {
    var out = [];
    var sel = '.voicebar,.pchips,.gamelist,.opts,.confident,.board,.btn,.rbtn,.chatlist,.catbtn,.gamerow,.qtext,.ticket,.setting,.seg,.lobbyfoot,.winner-card,.def-card,.sticker,.pbar,.accrow,.tabs,.tab,.endfoot,p,h1,h2,h3,.hostrow';
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el === self || el.contains(self)) continue;
      var st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) continue;
      if (r.bottom < 0 || r.top > innerHeight) continue;
      out.push(r);
    }
    return out;
  }

  Q.spotChat = function () {
    var btn = document.getElementById('chatbtn');
    if (!btn || btn.style.display === 'none') return;
    var vb = document.querySelector('.voicebar');
    var vbTop = (vb && getComputedStyle(vb).display !== 'none') ? vb.getBoundingClientRect().top : innerHeight;

    var w = 44, h = 44;
    btn.style.width = w + 'px'; btn.style.height = h + 'px';
    btn.style.borderRadius = '999px'; btn.style.padding = '0';
    btn.style.bottom = 'auto'; btn.style.top = '0px'; btn.style.left = '0px';

    var blocks = blockers(btn);
    var gap = 10;
    var right = innerWidth - w - 10, left = 10;

    /* نجرب من تحت لفوق على اليمين والشمال */
    var cands = [];
    for (var y = vbTop - h - gap; y > 60; y -= 12) { cands.push([right, y]); cands.push([left, y]); }
    for (var y2 = vbTop - h - gap; y2 > 60; y2 -= 12) { cands.push([innerWidth / 2 - w / 2, y2]); }

    var best = null;
    for (var i = 0; i < cands.length; i++) {
      var r = { left: cands[i][0], top: cands[i][1], right: cands[i][0] + w, bottom: cands[i][1] + h };
      if (r.top < 56 || r.bottom > vbTop - 2) continue;
      var hit = false;
      for (var j = 0; j < blocks.length; j++) { if (overlap(r, blocks[j])) { hit = true; break; } }
      if (!hit) { best = r; break; }
    }
    if (!best) {
      /* مفيش فراغ: نحطه فوق الشريط على اليمين ونبعد المحتوى */
      best = { left: right, top: Math.max(60, vbTop - h - gap), right: right + w, bottom: Math.max(60, vbTop - h - gap) + h };
      var app = document.querySelector('.app');
      if (app) app.style.paddingBottom = '96px';
    }
    btn.style.left = Math.round(best.left) + 'px';
    btn.style.top = Math.round(best.top) + 'px';
    btn.dataset.spot = 'top:' + Math.round(best.top);
    return best;
  };

  setInterval(function () { try { Q.spotChat(); } catch (e) {} }, 700);
  window.addEventListener('resize', function () { setTimeout(function () { Q.spotChat(); }, 200); });
})();
