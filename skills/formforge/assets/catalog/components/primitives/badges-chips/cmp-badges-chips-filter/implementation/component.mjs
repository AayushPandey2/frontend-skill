document.querySelectorAll('.ff-chp-filter').forEach(w => {
  const chips = [...w.querySelectorAll('.ff-chp-filter__c')], out = w.querySelector('.ff-chp-filter__n');
  const sync = () => {
    const n = chips.filter(c => c.getAttribute('aria-pressed') === 'true').length;
    if (out) out.textContent = n + ' active';
  };
  chips.forEach(c => c.addEventListener('click', () => {
    c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
    sync();
  }));
});
