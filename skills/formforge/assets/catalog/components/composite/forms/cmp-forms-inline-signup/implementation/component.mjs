document.querySelectorAll('.ff-frm-inl').forEach(f => {
  const inp = f.querySelector('.ff-frm-inl__in'), out = f.querySelector('.ff-frm-inl__out');
  f.addEventListener('submit', e => {
    e.preventDefault();
    const val = inp.value.trim();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
    inp.setAttribute('aria-invalid', String(!ok));
    if (out) out.textContent = ok ? 'Packet queued for ' + val : 'Please enter a valid email.';
  });
});
