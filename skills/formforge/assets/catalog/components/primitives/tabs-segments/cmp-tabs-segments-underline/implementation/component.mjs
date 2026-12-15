document.querySelectorAll('.ff-tab-line').forEach(w => {
  const tabs = [...w.querySelectorAll('[role="tab"]')];
  const panels = [...w.querySelectorAll('[role="tabpanel"]')];
  const activate = (idx) => {
    tabs.forEach((t, i) => { t.setAttribute('aria-selected', String(i === idx)); t.tabIndex = i === idx ? 0 : -1; });
    panels.forEach((p, i) => { p.hidden = i !== idx; });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => activate(i));
    t.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const n = (i + dir + tabs.length) % tabs.length;
        activate(n); tabs[n].focus();
      }
    });
  });
});
