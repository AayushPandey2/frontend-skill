export function mount(el, opts = {}) {
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  el.appendChild(canvas);
  const ctx = canvas.getContext ? canvas.getContext("2d") : null;
  if (!ctx) return { update() {}, pause() {}, resume() {}, destroy() { canvas.remove(); } };
  let raf = 0, paused = false, t = Number(opts.seed || 0);
  const draw = () => {
    const w = canvas.width = Math.max(1, el.clientWidth || 320);
    const h = canvas.height = Math.max(1, el.clientHeight || 220);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = opts.stroke || "#1747d6";
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.5, i * 38, i * 22, t * 0.01 * i, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
  const step = () => { if (paused || reduced) return; t += 1; draw(); raf = requestAnimationFrame(step); };
  draw();
  if (!reduced) raf = requestAnimationFrame(step);
  return {
    update(next = {}) { Object.assign(opts, next); draw(); },
    pause() { paused = true; cancelAnimationFrame(raf); },
    resume() { if (!paused) return; paused = false; if (!reduced) raf = requestAnimationFrame(step); },
    destroy() { paused = true; cancelAnimationFrame(raf); canvas.remove(); },
  };
}