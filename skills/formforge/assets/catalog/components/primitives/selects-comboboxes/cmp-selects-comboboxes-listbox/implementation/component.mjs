document.querySelectorAll('.ff-sel-box').forEach(w => {
  const btn = w.querySelector('.ff-sel-box__btn'), list = w.querySelector('[role="listbox"]'), opts = [...w.querySelectorAll('[role="option"]')];
  const close = () => { if (list) list.hidden = true; btn?.setAttribute('aria-expanded', 'false'); };
  btn?.addEventListener('click', () => {
    const open = list.hidden;
    list.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) opts.find(o => o.getAttribute('aria-selected') === 'true')?.focus();
  });
  opts.forEach((o, i) => {
    const choose = () => {
      opts.forEach(x => { x.setAttribute('aria-selected', 'false'); x.tabIndex = -1; });
      o.setAttribute('aria-selected', 'true'); o.tabIndex = 0;
      btn.textContent = 'Target: ' + o.textContent.trim();
      close(); btn.focus();
    };
    o.addEventListener('click', choose);
    o.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); }
      else if (e.key === 'Escape') { close(); btn.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); opts[(i + 1) % opts.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); opts[(i - 1 + opts.length) % opts.length].focus(); }
    });
  });
});
