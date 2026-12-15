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
  var editingMid = null;   // لو بنعدّل رسالة
  var armed = null;        // رسالة مفتوحة عليها خيارات
  var armed2 = null;       // مستنية تأكيد الحذف

  function myKey() { return (window.QACC && QACC.key) ? QACC.key() : ''; }
  // نفس الرسالة من نفس الشخص خلال ١٥ ثانية = مكررة (للرسايل القديمة اللي ملهاش mid)
  function isDup(from, text, t) {
    return msgs.some(function (m) {
      return m.from === from && m.text === text && Math.abs((m.t || 0) - t) < 15000;
    });
  }
  function hasMid(mid) { return !!mid && msgs.some(function (m) { return m.mid === mid; }); }
  function isMine(m) { return m.from === Q.S.me.id || (myKey() && m.from === myKey()); }

  /* ---------- الحفظ في سوبابيز (جدول qd_messages) ---------- */
  var histTimer = null;

  function save(m) {
    if (!Q.sb || !Q.S.room || !Q.S.room.code) return;
    var row = {
      room_code: Q.S.room.code,
      from_key: myKey() || String(m.from),
      from_name: m.name || 'لاعب',
      to_key: m.toKey || null,
      body: m.text,
      mid: m.mid || null
    };
    Q.sb.from('qd_messages').insert(row).then(function () {}).catch(function () {});
  }

  function loadHistory() {
    if (!Q.sb || !Q.S.room || !Q.S.room.code) return Promise.resolve();
    var rc = Q.S.room.code;
    return Q.sb.from('qd_messages').select('*').eq('room_code', rc)
      .order('created_at', { ascending: false }).limit(60).then(function (r) {
        var rows = (r.data || []).slice().reverse();
        var added = 0;
        rows.forEach(function (x) {
          var t = new Date(x.created_at).getTime();
          if (x.mid && msgs.some(function (m) { return m.mid === x.mid; })) return;
          if (!x.mid && isDup(x.from_key, x.body, t)) return;
          msgs.push({ from: x.from_key, name: x.from_name || 'لاعب', text: x.body, t: t, to: x.to_key || '', mid: x.mid || null });
          added++;
        });
        if (added) {
          msgs.sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
          if (open) renderList();
        }
      }).catch(function () {});
  }
  C.history = loadHistory;

  function inRoom() { return !!(Q.S.room && Q.S.me.id); }
  function visible() { return inRoom() && ['home','join','joinlink','settings','cats'].indexOf(Q.S.view) < 0; }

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
      if (Q.spotChat) { Q.spotChat(); return; }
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
    listEl.addEventListener('click', function (ev) {
      var t = ev.target;
      var more = t.closest ? t.closest('.chatmore') : null;
      if (more) { armed = more.getAttribute('data-mid'); armed2 = null; renderList(); return; }
      var ed = t.getAttribute && t.getAttribute('data-edit');
      if (ed) { C.startEdit(ed); return; }
      var arm = t.getAttribute && t.getAttribute('data-arm');
      if (arm) { armed2 = arm; renderList(); return; }
      if (t.getAttribute && t.getAttribute('data-del')) { C.removeMsg(t.getAttribute('data-del')); return; }
      if (t.getAttribute && t.getAttribute('data-cancel')) { armed = null; armed2 = null; renderList(); return; }
    });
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
      var mine = isMine(m);
      var dm = m.to ? ('خاص · ' + (mine ? ('لـ ' + (m.toName || 'لاعب')) : 'من ' + m.name)) : '';
      if (m.deleted) {
        return '<div class="chatmsg deleted"><div class="chatbody">اتشالت</div></div>';
      }
      var tools = mine
        ? '<button class="chatmore" data-mid="' + Q.esc(m.mid || '') + '" aria-label="خيارات">⋯</button>'
        : '';
      var act = '';
      if (mine && armed === m.mid) {
        act = '<div class="chatact">' +
          '<button data-edit="' + Q.esc(m.mid || '') + '">عدّل</button>' +
          (armed2 === m.mid
            ? '<button data-del="' + Q.esc(m.mid || '') + '" class="danger">متأكد؟ شيلها</button>'
            : '<button data-arm="' + Q.esc(m.mid || '') + '">شيلها</button>') +
          '<button data-cancel="1">إلغاء</button></div>';
      }
      return '<div class="chatmsg' + (mine ? ' mine' : '') + (m.to ? ' dm' : '') + (editingMid === m.mid ? ' editing' : '') + '">' +
        '<div class="chatmeta"><span class="chatname">' + Q.esc(mine ? 'انت' : m.name) + '</span>' +
        (dm ? '<span class="chatdm">' + Q.esc(dm) + '</span>' : '') +
        (m.edited ? '<span class="chatedited">معدّلة</span>' : '') +
        '<span class="chattime">' + timeLabel(m.t) + '</span>' + tools + '</div>' +
        '<div class="chatbody">' + Q.esc(m.text) + '</div>' + act + '</div>';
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
    loadHistory();
    if (histTimer) clearInterval(histTimer);
    histTimer = setInterval(loadHistory, 6000);
    setTimeout(function () { try { inputEl.focus(); } catch (e) {} }, 60);
  }

  function close() {
    open = false;
    if (panel) panel.classList.remove('on');
    if (histTimer) { clearInterval(histTimer); histTimer = null; }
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

  C.incomingEdit = function (p) {
    if (!p || !p.mid) return;
    var hit = false;
    msgs.forEach(function (m) { if (m.mid === p.mid) { m.text = p.text; m.edited = true; hit = true; } });
    if (hit && open) renderList();
  };
  C.incomingDelete = function (p) {
    if (!p || !p.mid) return;
    var hit = false;
    msgs.forEach(function (m) { if (m.mid === p.mid) { m.deleted = true; hit = true; } });
    if (hit && open) renderList();
  };
  C.startEdit = function (mid) {
    var m = null;
    msgs.forEach(function (x) { if (x.mid === mid) m = x; });
    if (!m) return;
    editingMid = mid; armed = null; armed2 = null;
    renderList();
    if (inputEl) { inputEl.value = m.text; inputEl.placeholder = 'عدّل رسالتك…'; inputEl.focus(); }
  };
  C.removeMsg = function (mid) {
    var m = null;
    msgs.forEach(function (x) { if (x.mid === mid) m = x; });
    if (!m) return;
    m.deleted = true; armed = null; armed2 = null;
    renderList();
    Q.sb.from('qd_messages').update({ deleted: true }).eq('mid', mid).then(function () {}).catch(function () {});
    if (Q.sendChatDelete) Q.sendChatDelete({ mid: mid });
  };

  function send(text) {
    if (editingMid) {
      var em = null;
      msgs.forEach(function (x) { if (x.mid === editingMid) em = x; });
      if (em) {
        em.text = text; em.edited = true;
        renderList();
        Q.sb.from('qd_messages').update({ body: text, edited_at: new Date().toISOString() }).eq('mid', editingMid).then(function () {}).catch(function () {});
        if (Q.sendChatEdit) Q.sendChatEdit({ mid: editingMid, text: text });
      }
      editingMid = null;
      if (inputEl) { inputEl.value = ''; inputEl.placeholder = 'اكتب رسالة…'; }
      return;
    }
    var m = { from: Q.S.me.id, name: Q.S.me.name || 'لاعب', text: text, t: Q.now(), mid: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) };
    if (target) {
      var p = null;
      (Q.S.players || []).forEach(function (x) { if (x.player_id === target) p = x; });
      m.to = target;
      m.toName = p ? p.name : 'لاعب';
    }
    if (target) m.toKey = null;
    msgs.push(m);
    if (msgs.length > 120) msgs.shift();
    renderList();
    save(m);
    if (Q.sendChat) Q.sendChat(m);
  }

  C.incoming = function (m) {
    if (!m || !m.text) return;
    if (isMine(m)) return;         // رسايلنا بتتضاف وقت الإرسال
    if (m.to && m.to !== Q.S.me.id) return;   // رسالة خاصة لحد تاني
    if (hasMid(m.mid)) return;                 // وصلت قبل كده
    if (!m.mid && isDup(m.from, m.text, m.t || Q.now())) return;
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
  C.reload = function () { loadHistory(); };
  function renderElEmpty() { if (listEl) listEl.innerHTML = ''; }
})();
