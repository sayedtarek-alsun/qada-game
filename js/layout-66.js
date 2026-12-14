/* ===== مقاس الشاشة الحقيقي: شريط الميك يظهر وقت اللعب بس، والمحتوى مش بيتقطع ===== */
(function () {
  var Q = window.Q;
  var PLAY = { q: 1, reveal: 1, defense: 1, defense_vote: 1, defense_result: 1, travel: 1 };
  function measure() {
    var vb = document.querySelector('.voicebar');
    var h = (vb && getComputedStyle(vb).display !== 'none') ? vb.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty('--vbar', Math.round(h) + 'px');
  }
  var lastKey = '';
  function tick() {
    var S = Q && Q.S;
    var st = (S && S.room && S.room.status) || '';
    var playing = !!(PLAY[st] || st.indexOf('tod_') === 0 || st.indexOf('dm') === 0);
    document.body.classList.toggle('playing', playing);
    measure();
    var key = st + '|' + ((S && S.view) || '');
    if (key !== lastKey) {
      lastKey = key;
      var app = document.querySelector('.app');
      if (app) app.scrollTop = 0;
    }
  }
  setInterval(tick, 500);
  window.addEventListener('resize', measure);
  window.addEventListener('orientationchange', function () { setTimeout(measure, 250); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();
