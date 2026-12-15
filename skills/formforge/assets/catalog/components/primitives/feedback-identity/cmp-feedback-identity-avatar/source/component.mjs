document.querySelectorAll('.ff-id-av').forEach(w => {
  const b = w.querySelector('.ff-id-av__tog'), st = w.querySelector('.ff-id-av__st');
  b?.addEventListener('click', () => {
    const active = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(active));
    if (st) st.textContent = active ? 'Active' : 'Paused';
  });
});
