document.querySelectorAll('.ff-inp-floating-label input').forEach(inp => {
  const msg = inp.closest('.ff-inp-floating-label').querySelector('.ff-inp-floating-label__msg');
  inp.addEventListener('input', () => {
    const ok = inp.value.trim().length > 0 && inp.checkValidity();
    if (!ok) { inp.setAttribute('aria-invalid', 'true'); msg.dataset.err = 'true'; msg.textContent = 'Enter a valid email address.'; }
    else { inp.removeAttribute('aria-invalid'); msg.dataset.err = 'false'; msg.textContent = 'Valid work email ready.'; }
    const l = document.getElementById('ff-log'); if (l) l.textContent = 'Floating validation valid=' + ok;
  });
});
