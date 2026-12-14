document.querySelectorAll('.ff-but-loading__b').forEach(btn => btn.addEventListener('click', () => {
  if (btn.getAttribute('aria-busy') === 'true') return;
  const txt = btn.querySelector('.ff-but-loading__t'), l = document.getElementById('ff-log');
  btn.setAttribute('aria-busy', 'true'); btn.disabled = true; txt.textContent = 'Provisioning…';
  if (l) l.textContent = 'Async busy=true (locked)';
  setTimeout(() => {
    btn.setAttribute('aria-busy', 'false'); btn.disabled = false; txt.textContent = 'Workspace Ready';
    if (l) l.textContent = 'Async settled';
  }, 160);
}));
