/**
 * OPENBENCH — Living Drafted Tension Grid
 * 60 FPS vellum blueprint grid with subtle magnetic tension,
 * capped DPR (<= 2), visibilitychange pause, and reduced-motion support.
 */

export function initTensionGrid() {
  const canvas = document.getElementById('tension-grid');
  if (!canvas) {
    return { triggerPulse: () => {} };
  }

  const ctx = canvas.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;
  let isHidden = document.hidden;
  let time = 0;

  // Gentle smoothed focal coordinates (never draws a cursor dot/ring)
  const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false };

  // Mechanical pulse triggered by clasp unlocks or tool completion
  const pulse = { x: 0, y: 0, radius: 0, strength: 0 };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (reducedMotionQuery.matches) {
      drawFrame(true);
    }
  }

  function displacePoint(gx, gy, isStatic) {
    if (isStatic) return { x: gx, y: gy, heat: 0 };

    // Calm ambient breathing wave across the vellum grid
    const waveX = Math.sin(gy * 0.008 + time * 0.8) * 1.4;
    const waveY = Math.cos(gx * 0.008 + time * 0.7) * 1.4;

    let dx = waveX;
    let dy = waveY;
    let heat = 0;

    // Subtle localized tension around active workspace interaction
    if (pointer.active) {
      const rx = gx - pointer.x;
      const ry = gy - pointer.y;
      const distSq = rx * rx + ry * ry;
      const maxDist = 210;
      if (distSq < maxDist * maxDist && distSq > 1) {
        const dist = Math.sqrt(distSq);
        const factor = (1 - dist / maxDist);
        const pull = factor * factor * 7.5;
        dx += (rx / dist) * pull;
        dy += (ry / dist) * pull;
      }
    }

    // Traveling mechanical pulse wave on unlock / completion
    if (pulse.strength > 0.01) {
      const px = gx - pulse.x;
      const py = gy - pulse.y;
      const pDist = Math.sqrt(px * px + py * py);
      const band = Math.abs(pDist - pulse.radius);
      if (band < 70 && pDist > 1) {
        const wave = (1 - band / 70) * pulse.strength;
        dx += (px / pDist) * wave * 12;
        dy += (py / pDist) * wave * 12;
        heat = wave;
      }
    }

    return { x: gx + dx, y: gy + dy, heat };
  }

  function drawFrame(isStatic = false) {
    ctx.clearRect(0, 0, width, height);

    const spacing = 48;
    const cols = Math.ceil(width / spacing) + 2;
    const rows = Math.ceil(height / spacing) + 2;

    // Precompute displaced grid vertices
    const points = new Array(rows);
    for (let r = 0; r < rows; r++) {
      points[r] = new Array(cols);
      const gy = (r - 0.5) * spacing;
      for (let c = 0; c < cols; c++) {
        const gx = (c - 0.5) * spacing;
        points[r][c] = displacePoint(gx, gy, isStatic);
      }
    }

    // Hairline architectural drafting lines
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(27, 27, 25, 0.052)';

    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const pt = points[r][c];
        if (c === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
    }
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const pt = points[r][c];
        if (r === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
    }
    ctx.stroke();

    // Precision crosshair registration marks every 3rd cell
    for (let r = 1; r < rows; r += 3) {
      for (let c = 1; c < cols; c += 3) {
        const pt = points[r][c];
        ctx.strokeStyle =
          pt.heat > 0.08
            ? `rgba(232, 74, 39, ${Math.min(0.65, 0.16 + pt.heat * 0.5)})`
            : 'rgba(27, 27, 25, 0.14)';
        ctx.beginPath();
        ctx.moveTo(pt.x - 3.5, pt.y);
        ctx.lineTo(pt.x + 3.5, pt.y);
        ctx.moveTo(pt.x, pt.y - 3.5);
        ctx.lineTo(pt.x, pt.y + 3.5);
        ctx.stroke();
      }
    }
  }

  function tick() {
    if (isHidden || reducedMotionQuery.matches) {
      rafId = null;
      return;
    }

    time += 0.018;

    // Smooth focal easing
    if (pointer.active) {
      pointer.x += (pointer.tx - pointer.x) * 0.12;
      pointer.y += (pointer.ty - pointer.y) * 0.12;
    }

    // Expand and decay pulse ring
    if (pulse.strength > 0.01) {
      pulse.radius += 16;
      pulse.strength *= 0.93;
    } else {
      pulse.strength = 0;
    }

    drawFrame(false);
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId && !isHidden && !reducedMotionQuery.matches) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  window.addEventListener('resize', resize, { passive: true });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!pointer.active) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      }
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
    },
    { passive: true }
  );

  window.addEventListener('pointerleave', () => {
    pointer.active = false;
  });

  document.addEventListener('visibilitychange', () => {
    isHidden = document.hidden;
    if (isHidden) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  reducedMotionQuery.addEventListener('change', () => {
    if (reducedMotionQuery.matches) {
      stopLoop();
      drawFrame(true);
    } else {
      startLoop();
    }
  });

  resize();
  startLoop();

  return {
    triggerPulse(x = width * 0.5, y = height * 0.4) {
      if (reducedMotionQuery.matches) return;
      pulse.x = x;
      pulse.y = y;
      pulse.radius = 20;
      pulse.strength = 1;
    }
  };
}
