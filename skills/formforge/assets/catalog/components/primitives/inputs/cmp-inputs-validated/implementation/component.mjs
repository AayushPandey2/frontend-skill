document.querySelectorAll('.ff-inp-val').forEach(w => {
  const inp = w.querySelector('.ff-inp-val__ctrl'), msg = w.querySelector('.ff-inp-val__msg');
  const check = () => {
    const v = inp.value.trim();
    const ok = !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    inp.setAttribute('aria-invalid', String(!ok));
    if (msg) msg.textContent = ok ? '' : 'Enter a valid email address.';
    w.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { value: v, valid: ok } }));
  };
  inp?.addEventListener('blur', check);
  inp?.addEventListener('input', () => { if (inp.getAttribute('aria-invalid') === 'true') check(); });
});
