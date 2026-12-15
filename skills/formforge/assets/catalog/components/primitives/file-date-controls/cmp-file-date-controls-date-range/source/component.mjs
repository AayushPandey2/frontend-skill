document.querySelectorAll('.ff-fdt-rng').forEach(w => {
  const s = w.querySelector('.ff-fdt-rng__s'), e = w.querySelector('.ff-fdt-rng__e'), msg = w.querySelector('.ff-fdt-rng__msg');
  const validate = () => {
    const bad = Boolean(s.value && e.value && e.value < s.value);
    e.setAttribute('aria-invalid', String(bad));
    if (msg) msg.textContent = bad ? 'End date must be on or after start date.' : '';
  };
  s?.addEventListener('change', validate);
  e?.addEventListener('change', validate);
});
