document.querySelectorAll('.ff-tab-pill').forEach(w => {
  const tabs = [...w.querySelectorAll('[role="tab"]')];
  const panels = [...w.querySelectorAll('[role="tabpanel"]')];
  const select = (idx) => {
    tabs.forEach((t, i) => { t.setAttribute('aria-selected', String(i === idx)); t.tabIndex = i === idx ? 0 : -1; });
    panels.forEach((p, i) => { p.hidden = i !== idx; });
    w.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { index: idx } }));
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(i));
    t.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); const n = (i + 1) % tabs.length; select(n); tabs[n].focus(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); const n = (i - 1 + tabs.length) % tabs.length; select(n); tabs[n].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); select(0); tabs[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); select(tabs.length - 1); tabs[tabs.length - 1].focus(); }
    });
  });
});
