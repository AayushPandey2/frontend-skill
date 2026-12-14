document.querySelectorAll('.ff-but-split').forEach(w => {
  const m = w.querySelector('.ff-but-split__m'), c = w.querySelector('.ff-but-split__c'), menu = w.querySelector('.ff-but-split__menu'), opts = [...w.querySelectorAll('.ff-but-split__opt')], l = document.getElementById('ff-log');
  const setOpen = (o) => { menu.hidden = !o; c.setAttribute('aria-expanded', String(o)); if (o && opts[0]) opts[0].focus(); };
  m.addEventListener('click', () => { if (l) l.textContent = 'Executed: ' + m.textContent.trim(); });
  c.addEventListener('click', () => setOpen(menu.hidden));
  w.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) { setOpen(false); c.focus(); }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !menu.hidden) {
      e.preventDefault(); const idx = opts.indexOf(document.activeElement);
      opts[(idx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus();
    }
  });
  opts.forEach(o => o.addEventListener('click', () => { m.textContent = o.textContent.trim(); setOpen(false); c.focus(); if (l) l.textContent = 'Switched mode: ' + m.textContent; }));
});
