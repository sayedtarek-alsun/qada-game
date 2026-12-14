/* قعدة — الدردشة الكتابية جوه القعدة
   الرسايل بتمشي على نفس قناة الغرفة (broadcast event: chat)، وبتتحفظ في الذاكرة
   للجلسة الحالية بس. الزرار عايم فوق شريط الصوت، واللوحة بتفتح فوق المحتوى
   من غير ما تاخد مساحة من لوحة السؤال. */
(function () {
  var Q = window.Q;
  var C = window.QChat = {};

  var msgs = [];
  var unread = 0;
  var open = false;
  var btn = null, panel = null, listEl = null, inputEl = null, toSel = null;
  var target = '';   // '' = الكل، أو player_id

  function inRoom() { return !!(Q.S.room && Q.S.me.id); }
  function visible() { return inRoom() && Q.S.view !== 'home' && Q.S.view !== 'join' && Q.S.view !== 'joinlink'; }

  function build() {
    if (btn) return;
    btn = document.createElement('button');
    btn.id = 'chatbtn';
    btn.className = 'chatbtn';
    btn.type = 'button';
    btn.innerHTML = '<span class="chatico"></span><span class="chatlbl">دردشة</span><span class="chatbadge" hidden></span>';
    document.body.appendChild(btn);
    btn.addEventListener('click', function () { open ? close() : openPanel(); });
    // الزرار بيتحرك فوق شريط الصوت بالظبط عشان ميتعارضش معاه، والصفحة بتاخد مساحة الشريط
    function place() {
      var vb = document.querySelector('.voicebar');
      var h = vb ? Math.round(vb.getBoundingClientRect().height) : 0;
      btn.style.bottom = (h + 12) + 'px';
      var po = document.querySelector('.poster');
      if (po) po.style.paddingBottom = h + 'px';
    }
    place();
    setInterval(place, 900);
    window.addEventListener('resize', place);

    panel = document.createElement('div');
    panel.id = 'chatpanel';
    panel.className = 'chatpanel';
    panel.innerHTML =
      '<div class="chathead"><b>دردشة القعدة</b>' +
        '<select class="chatto" id="chatto" aria-label="تبعت لمين"></select>' +
        '<button class="chatx" type="button" aria-label="اقفل">×</button></div>' +
      '<div class="chatlist" id="chatlist"></div>' +
      '<form class="chatform">' +
        '<input type="text" id="chatinput" maxlength="200" placeholder="اكتب رسالة…" autocomplete="off">' +
        '<button class="chatsend" type="submit">ابعت</button>' +
      '</form>';
    document.body.appendChild(panel);
    listEl = panel.querySelector('#chatlist');
    inputEl = panel.querySelector('#chatinput');
    toSel = panel.querySelector('#chatto');
    toSel.addEventListener('change', function () {
      target = toSel.value || '';
      inputEl.placeholder = target ? ('رسالة خاصة لـ' + toSel.options[toSel.selectedIndex].text + '…') : 'اكتب رسالة…';
    });
    panel.querySelector('.chatx').addEventListener('click', close);
    panel.querySelector('.chatform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var t = (inputEl.value || '').trim();
      if (!t) return;
      inputEl.value = '';
      send(t);
    });
  }

  function timeLabel(t) {
    try {
      var d = new Date(t);
      var h = d.getHours(), m = d.getMinutes();
      var hh = h % 12 === 0 ? 12 : h % 12;
      var suffix = h < 12 ? 'ص' : 'م';
      return Q.ar(hh) + ':' + (m < 10 ? '٠' : '') + Q.ar(m) + ' ' + suffix;
    } catch (e) { return ''; }
  }

  function fillTargets() {
    if (!toSel) return;
    var opts = '<option value="">الكل</option>';
    (Q.S.players || []).forEach(function (p) {
      if (p.player_id === Q.S.me.id) return;
      opts += '<option value="' + Q.esc(p.player_id) + '">' + Q.esc(p.name) + '</option>';
    });
    if (toSel.innerHTML !== opts) {
      toSel.innerHTML = opts;
      toSel.value = target;
      if (!toSel.value) target = '';
    }
  }

  function renderList() {
    if (!listEl) return;
    if (!msgs.length) {
      listEl.innerHTML = '<p class="chatempty">لسه مفيش كلام. اكتب أول رسالة.</p>';
      return;
    }
    listEl.innerHTML = msgs.map(function (m) {
      var mine = m.from === Q.S.me.id;
      var dm = m.to ? ('خاص · ' + (mine ? ('لـ ' + (m.toName || 'لاعب')) : 'من ' + m.name)) : '';
      return '<div class="chatmsg' + (mine ? ' mine' : '') + (m.to ? ' dm' : '') + '">' +
        '<div class="chatmeta"><span class="chatname">' + Q.esc(mine ? 'انت' : m.name) + '</span>' +
        (dm ? '<span class="chatdm">' + Q.esc(dm) + '</span>' : '') +
        '<span class="chattime">' + timeLabel(m.t) + '</span></div>' +
        '<div class="chatbody">' + Q.esc(m.text) + '</div></div>';
    }).join('');
    listEl.scrollTop = listEl.scrollHeight;
  }

  function badge() {
    if (!btn) return;
    var b = btn.querySelector('.chatbadge');
    if (unread > 0) { b.hidden = false; b.textContent = Q.ar(unread > 9 ? 9 : unread) + (unread > 9 ? '+' : ''); }
    else b.hidden = true;
  }

  function openPanel() {
    build();
    open = true; unread = 0; badge();
    panel.classList.add('on');
    renderList();
    setTimeout(function () { try { inputEl.focus(); } catch (e) {} }, 60);
  }

  function close() {
    open = false;
    if (panel) panel.classList.remove('on');
  }
  // فتح الدردشة على رسالة خاصة لصاحب موجود في القعدة
  C.dm = function (key, name) {
    build(); fillTargets();
    var has = false, opts = toSel.options;
    for (var i = 0; i < opts.length; i++) { if (opts[i].value === key) has = true; }
    if (!has) { if (Q.toast) Q.toast('صاحبك مش في القعدة دي. ابعته «دعوة» الأول'); return false; }
    target = key || '';
    toSel.value = target;
    inputEl.placeholder = 'رسالة خاصة لـ' + (name || toSel.options[toSel.selectedIndex].text) + '…';
    if (!open) openPanel(); else { open = true; badge(); }
    try { inputEl.focus(); } catch (e) {}
    return true;
  };

  C.close = close;

  function send(text) {
    var m = { from: Q.S.me.id, name: Q.S.me.name || 'لاعب', text: text, t: Q.now() };
    if (target) {
      var p = null;
      (Q.S.players || []).forEach(function (x) { if (x.player_id === target) p = x; });
      m.to = target;
      m.toName = p ? p.name : 'لاعب';
    }
    msgs.push(m);
    if (msgs.length > 120) msgs.shift();
    renderList();
    if (Q.sendChat) Q.sendChat(m);
  }

  C.incoming = function (m) {
    if (!m || !m.text) return;
    if (m.from === Q.S.me.id) return;         // رسايلنا بتتضاف وقت الإرسال
    if (m.to && m.to !== Q.S.me.id) return;   // رسالة خاصة لحد تاني
    msgs.push(m);
    if (msgs.length > 120) msgs.shift();
    if (open) renderList();
    else { unread++; badge(); }
    // نبضة صغيرة على الزرار لما تيجي رسالة
    if (btn) { btn.classList.add('ping'); setTimeout(function () { btn.classList.remove('ping'); }, 900); }
  };

  C.refresh = function () {
    build();
    fillTargets();
    var show = visible();
    btn.style.display = show ? 'flex' : 'none';
    if (!show) { close(); return; }
    badge();
  };

  C.clear = function () { msgs = []; unread = 0; close(); if (listEl) renderElEmpty(); };
  function renderElEmpty() { if (listEl) listEl.innerHTML = ''; }
})();
