document.querySelectorAll('.ff-ldr-prog').forEach(w => {
  const bar = w.querySelector('[role="progressbar"]'), fill = w.querySelector('.ff-ldr-prog__fill'), pct = w.querySelector('.ff-ldr-prog__pct'), btn = w.querySelector('.ff-ldr-prog__btn');
  btn?.addEventListener('click', () => {
    const cur = Number(bar.getAttribute('aria-valuenow')) || 0;
    const next = cur >= 100 ? 20 : cur + 20;
    bar.setAttribute('aria-valuenow', String(next));
    if (fill) fill.style.width = next + '%';
    if (pct) pct.textContent = next + '%';
  });
});
