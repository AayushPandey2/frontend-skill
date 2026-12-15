document.querySelectorAll('.ff-inp-search').forEach(w => {
  const inp = w.querySelector('.ff-inp-search__field'), clr = w.querySelector('.ff-inp-search__clr'), out = w.querySelector('.ff-inp-search__out');
  const sync = () => {
    const val = inp.value.trim();
    if (clr) clr.hidden = val.length === 0;
    if (out) out.textContent = val ? 'Query: ' + val : '';
    w.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { query: val } }));
  };
  inp?.addEventListener('input', sync);
  inp?.addEventListener('keydown', e => { if (e.key === 'Escape' && inp.value) { inp.value = ''; sync(); } });
  clr?.addEventListener('click', () => { inp.value = ''; sync(); inp.focus(); });
});
