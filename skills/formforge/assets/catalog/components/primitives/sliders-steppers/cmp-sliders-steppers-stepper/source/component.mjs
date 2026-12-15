document.querySelectorAll('.ff-stp-qty').forEach(w => {
  const out = w.querySelector('.ff-stp-qty__v');
  w.querySelectorAll('.ff-stp-qty__b').forEach(b => b.addEventListener('click', () => {
    const cur = Number(out.textContent) || 1;
    const next = Math.max(1, Math.min(12, cur + Number(b.dataset.step)));
    out.textContent = String(next);
  }));
});
