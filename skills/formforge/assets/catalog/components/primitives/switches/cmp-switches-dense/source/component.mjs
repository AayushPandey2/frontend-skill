document.querySelectorAll('.ff-sw-dense__b').forEach(btn => {
  btn.addEventListener('click', () => {
    const next = btn.getAttribute('aria-checked') !== 'true';
    btn.setAttribute('aria-checked', String(next));
    btn.textContent = next ? 'Enabled' : 'Disabled';
  });
});
