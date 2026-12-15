document.querySelectorAll('.ff-nav-drw').forEach(n => {
  const b = n.querySelector('.ff-nav-drw__tog'), list = n.querySelector('.ff-nav-drw__list');
  b?.addEventListener('click', () => {
    const open = list.hidden;
    list.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
  });
});
