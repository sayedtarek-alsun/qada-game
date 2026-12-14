/* ===== مقاس الشاشة الحقيقي: شريط الميك يظهر وقت اللعب بس، والمحتوى مش بيتقطع ===== */
(function () {
  var Q = window.Q;
  var PLAY = { q: 1, reveal: 1, defense: 1, defense_vote: 1, defense_result: 1, travel: 1 };
  function measure() {
    var vb = document.querySelector('.voicebar');
    var h = (vb && getComputedStyle(vb).display !== 'none') ? vb.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty('--vbar', Math.round(h) + 'px');
  }
  function tick() {
    var st = (Q && Q.S && Q.S.room && Q.S.room.status) || '';
    var playing = !!(PLAY[st] || st.indexOf('tod_') === 0 || st.indexOf('dm') === 0);
    document.body.classList.toggle('playing', playing);
    measure();
  }
  setInterval(tick, 500);
  window.addEventListener('resize', measure);
  window.addEventListener('orientationchange', function () { setTimeout(measure, 250); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();
