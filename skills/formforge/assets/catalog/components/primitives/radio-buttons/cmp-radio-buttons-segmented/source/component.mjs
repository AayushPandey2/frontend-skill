document.querySelectorAll('.ff-rad-seg').forEach(g => {
  const opts = [...g.querySelectorAll('[role="radio"]')];
  const pick = (idx) => {
    opts.forEach((o, i) => { o.setAttribute('aria-checked', String(i === idx)); o.tabIndex = i === idx ? 0 : -1; });
  };
  opts.forEach((o, i) => {
    o.addEventListener('click', () => pick(i));
    o.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); const n = (i + 1) % opts.length; pick(n); opts[n].focus(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); const n = (i - 1 + opts.length) % opts.length; pick(n); opts[n].focus(); }
    });
  });
});
