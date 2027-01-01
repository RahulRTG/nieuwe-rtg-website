/* Lokale confetti voor Speelhal en Speeltuin. Geen score, opslag of netwerk. */
(function () {
  'use strict';
  window.RTGSpeelfeest = function (ctx, KLEUREN) {
    const FEEST = [];
    function feest(x, y, n) {
      for (let i = 0; i < n; i++) FEEST.push({ x, y, vx: (Math.random() - 0.5) * 5,
        vy: -2 - Math.random() * 3.5, k: KLEUREN[i % KLEUREN.length], r: 3 + Math.random() * 4, t: 1 });
    }
    function tekenFeest() {
      for (let i = FEEST.length - 1; i >= 0; i--) {
        const f = FEEST[i];
        f.x += f.vx; f.y += f.vy; f.vy += 0.12; f.t -= 0.013;
        if (f.t <= 0) { FEEST.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, f.t); ctx.fillStyle = f.k;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    return { feest, tekenFeest };
  };
})();
