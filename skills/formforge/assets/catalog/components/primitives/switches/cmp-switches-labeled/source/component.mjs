document.querySelectorAll('.ff-sw-lbl').forEach(w => {
  const btn = w.querySelector('[role="switch"]'), val = w.querySelector('.ff-sw-lbl__val');
  btn?.addEventListener('click', () => {
    const next = btn.getAttribute('aria-checked') !== 'true';
    btn.setAttribute('aria-checked', String(next));
    if (val) val.textContent = next ? 'On' : 'Off';
    w.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { checked: next } }));
  });
});
