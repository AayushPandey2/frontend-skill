document.querySelectorAll('.ff-crd-int').forEach(c => {
  const fav = c.querySelector('.ff-crd-int__fav'), exp = c.querySelector('.ff-crd-int__exp'), det = c.querySelector('.ff-crd-int__det');
  fav?.addEventListener('click', () => {
    const next = fav.getAttribute('aria-pressed') !== 'true';
    fav.setAttribute('aria-pressed', String(next));
    fav.textContent = next ? 'Saved' : 'Save';
  });
  exp?.addEventListener('click', () => {
    const open = det.hidden;
    det.hidden = !open;
    exp.setAttribute('aria-expanded', String(open));
  });
});
