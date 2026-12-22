/**
 * Adds a small readout for testing on real devices: open a version with ?fps, scroll to the end,
 * and take a screenshot. It counts only frames drawn while the page is moving.
 */
export function showSpeed(canvas: HTMLCanvasElement) {
  const box = document.createElement('output');
  Object.assign(box.style, {
    position: 'fixed',
    zIndex: '99',
    left: '0',
    bottom: '0',
    maxWidth: '100vw',
    padding: '0.6rem 0.8rem',
    background: '#000',
    color: '#fff',
    font: '500 14px/1.4 system-ui, sans-serif',
    whiteSpace: 'pre-line',
    pointerEvents: 'none',
  });
  box.setAttribute('aria-live', 'off');
  document.body.append(box);

  const gl = canvas.getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const card = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  let frames = 0;
  let total = 0;
  let slow = 0;
  let worst = 0;
  let last = 0;
  let lastY = scrollY;
  let moved = -Infinity;
  let shown = 0;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (scrollY !== lastY) moved = now;
    lastY = scrollY;
    const dt = now - last;
    last = now;
    if (now - moved < 250 && dt < 1000 && !document.hidden) {
      frames++;
      total += dt;
      worst = Math.max(worst, dt);
      if (dt > 34) slow++;
    }
    if (now - shown < 400) return;
    shown = now;
    box.textContent = frames
      ? `${Math.round((frames * 1000) / total)} frames a second while scrolling
         ${Math.round((slow / frames) * 100)}% slow frames, longest ${Math.round(worst)} ms
         Screen ${innerWidth} × ${innerHeight}, drawn at ${canvas.width} × ${canvas.height}
         Graphics: ${card}`.replace(/\n\s+/g, '\n')
      : 'Scroll slowly to the end, then take a screenshot.';
  };
  requestAnimationFrame(tick);
}
