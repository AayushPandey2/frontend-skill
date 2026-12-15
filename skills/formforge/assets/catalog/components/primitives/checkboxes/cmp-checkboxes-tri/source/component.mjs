document.querySelectorAll('.ff-chk-tri').forEach(w => {
  const all = w.querySelector('.ff-chk-tri__all'), items = [...w.querySelectorAll('.ff-chk-tri__item')];
  const syncAll = () => {
    const checked = items.filter(i => i.checked).length;
    all.checked = checked === items.length;
    all.indeterminate = checked > 0 && checked < items.length;
  };
  all?.addEventListener('change', () => { items.forEach(i => { i.checked = all.checked; }); all.indeterminate = false; });
  items.forEach(i => i.addEventListener('change', syncAll));
  syncAll();
});
