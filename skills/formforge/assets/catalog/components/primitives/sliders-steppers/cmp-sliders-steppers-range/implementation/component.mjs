document.querySelectorAll('.ff-sld-rng').forEach(w => {
  const inp = w.querySelector('.ff-sld-rng__in'), out = w.querySelector('.ff-sld-rng__out');
  inp?.addEventListener('input', () => { if (out) out.textContent = inp.value + 'px'; });
});
