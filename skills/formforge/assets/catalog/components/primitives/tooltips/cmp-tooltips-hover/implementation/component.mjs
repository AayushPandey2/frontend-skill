document.querySelectorAll('.ff-tip-hov').forEach(w => {
  const t = w.querySelector('.ff-tip-hov__t'), p = w.querySelector('[role="tooltip"]');
  const show = () => { p.hidden = false; };
  const hide = () => { p.hidden = true; };
  t?.addEventListener('mouseenter', show);
  t?.addEventListener('mouseleave', hide);
  t?.addEventListener('focus', show);
  t?.addEventListener('blur', hide);
  t?.addEventListener('click', () => { p.hidden = !p.hidden; });
  t?.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
});
