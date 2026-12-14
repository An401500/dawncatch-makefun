// Procedural fish: one painter, eight species. A fish faces +x when dir=1
// and is drawn around its centre; `wag` is a phase in radians.
export function drawFish(ctx, species, x, y, scale, dir, wag, alpha = 1) {
  const L = 54 * species.size * scale; // body length
  const H = L * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;

  if (species.glow) {
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, L * 0.95);
    glow.addColorStop(0, 'rgba(255, 205, 80, 0.35)');
    glow.addColorStop(1, 'rgba(255, 205, 80, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  const tailSwing = Math.sin(wag) * H * 0.34;
  // Tail fin
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.38, 0);
  ctx.quadraticCurveTo(-L * 0.62, -H * 0.55 + tailSwing, -L * 0.68, -H * 0.62 + tailSwing);
  ctx.quadraticCurveTo(-L * 0.55, tailSwing * 0.6, -L * 0.68, H * 0.62 + tailSwing);
  ctx.quadraticCurveTo(-L * 0.62, H * 0.55 + tailSwing, -L * 0.38, 0);
  ctx.fill();
  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.22, -H * 0.38);
  ctx.quadraticCurveTo(-L * 0.02, -H * 0.78, L * 0.2, -H * 0.4);
  ctx.quadraticCurveTo(0, -H * 0.3, -L * 0.22, -H * 0.38);
  ctx.fill();

  // Body
  const bodyGrad = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
  bodyGrad.addColorStop(0, species.body);
  bodyGrad.addColorStop(0.62, species.body);
  bodyGrad.addColorStop(1, species.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.quadraticCurveTo(L * 0.34, -H * 0.52, -L * 0.05, -H * 0.5);
  ctx.quadraticCurveTo(-L * 0.42, -H * 0.42, -L * 0.46, 0);
  ctx.quadraticCurveTo(-L * 0.42, H * 0.42, -L * 0.05, H * 0.5);
  ctx.quadraticCurveTo(L * 0.34, H * 0.52, L * 0.5, 0);
  ctx.fill();

  // Markings, clipped to the body
  ctx.save();
  ctx.clip();
  ctx.fillStyle = species.mark;
  if (species.pattern === 'bars') {
    ctx.globalAlpha = alpha * 0.55;
    for (let i = 0; i < 4; i++) {
      const bx = L * (0.24 - i * 0.17);
      ctx.beginPath();
      ctx.ellipse(bx, 0, L * 0.045, H * 0.55, 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species.pattern === 'stripe') {
    ctx.globalAlpha = alpha * 0.7;
    ctx.fillRect(-L * 0.46, -H * 0.07, L * 0.96, H * 0.14);
  } else if (species.pattern === 'spots') {
    ctx.globalAlpha = alpha * 0.75;
    const spots = [[0.3, -0.18], [0.12, 0.08], [-0.04, -0.22], [-0.18, 0.1], [-0.3, -0.12], [0.2, 0.24], [-0.1, 0.28]];
    for (const [sx, sy] of spots) {
      ctx.beginPath();
      ctx.arc(L * sx, H * sy, L * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species.pattern === 'patch') {
    ctx.globalAlpha = alpha * 0.85;
    ctx.beginPath();
    ctx.ellipse(L * 0.16, -H * 0.16, L * 0.17, H * 0.3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-L * 0.24, H * 0.12, L * 0.12, H * 0.24, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (species.pattern === 'scales') {
    ctx.globalAlpha = alpha * 0.28;
    ctx.strokeStyle = species.mark;
    ctx.lineWidth = Math.max(1, L * 0.018);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        ctx.beginPath();
        ctx.arc(L * (0.34 - col * 0.14) + (row % 2) * L * 0.06, H * (-0.24 + row * 0.24), L * 0.085, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  ctx.globalAlpha = alpha;

  // Pectoral fin, gill, eye, mouth
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.ellipse(L * 0.14, H * 0.22, L * 0.13, H * 0.16, 0.7 + Math.sin(wag * 1.3) * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 30, 40, 0.35)';
  ctx.lineWidth = Math.max(1, L * 0.02);
  ctx.beginPath();
  ctx.arc(L * 0.3, 0, H * 0.34, -1.1, 1.1);
  ctx.stroke();
  ctx.fillStyle = '#10202c';
  ctx.beginPath();
  ctx.arc(L * 0.37, -H * 0.14, Math.max(1.6, L * 0.045), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(L * 0.385, -H * 0.17, Math.max(0.7, L * 0.016), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 30, 40, 0.5)';
  ctx.beginPath();
  ctx.arc(L * 0.47, H * 0.05, L * 0.05, 0.4, 2.2);
  ctx.stroke();
  if (species.whiskers) {
    ctx.strokeStyle = species.belly;
    ctx.lineWidth = Math.max(1, L * 0.022);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.46, H * 0.08);
      ctx.quadraticCurveTo(L * 0.62, H * (0.08 + 0.22 * s), L * 0.7, H * (0.02 + 0.4 * s));
      ctx.stroke();
    }
  }
  ctx.restore();
}
