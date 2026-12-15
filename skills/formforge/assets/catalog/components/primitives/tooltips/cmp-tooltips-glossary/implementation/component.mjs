document.querySelectorAll('.ff-tip-gls').forEach(w => {
  const b = w.querySelector('.ff-tip-gls__btn'), d = w.querySelector('.ff-tip-gls__def');
  b?.addEventListener('click', () => {
    const open = d.hidden;
    d.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
  });
});
