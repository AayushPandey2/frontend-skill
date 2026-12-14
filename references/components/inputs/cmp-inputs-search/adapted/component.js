document.querySelectorAll('.ff-inp-search').forEach(w => {
  const inp = w.querySelector('input'), clr = w.querySelector('.ff-inp-search__clr'), meta = w.querySelector('.ff-inp-search__meta');
  const sync = () => {
    const q = inp.value.trim();
    clr.hidden = !q;
    if (meta) meta.textContent = q ? 'Filtering: ' + q : 'Showing all items';
    const l = document.getElementById('ff-log'); if (l) l.textContent = 'Search query len=' + q.length;
  };
  inp.addEventListener('input', sync);
  inp.addEventListener('keydown', e => { if (e.key === 'Escape' && inp.value) { inp.value = ''; sync(); } });
  clr.addEventListener('click', () => { inp.value = ''; sync(); inp.focus(); });
});
