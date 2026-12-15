document.querySelectorAll('.ff-mnu-act').forEach(w => {
  const t = w.querySelector('.ff-mnu-act__t'), m = w.querySelector('[role="menu"]'), items = [...w.querySelectorAll('[role="menuitem"]')], out = w.querySelector('.ff-mnu-act__out');
  const close = () => { m.hidden = true; t.setAttribute('aria-expanded', 'false'); };
  t?.addEventListener('click', () => {
    const open = m.hidden; m.hidden = !open; t.setAttribute('aria-expanded', String(open));
    if (open) items[0]?.focus();
  });
  items.forEach((it, i) => {
    it.addEventListener('click', () => { if (out) out.textContent = it.textContent.trim(); close(); t.focus(); });
    it.addEventListener('keydown', e => {
      if (e.key === 'Escape') { close(); t.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
  });
});
