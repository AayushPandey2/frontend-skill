document.querySelectorAll('.ff-acc-multi').forEach(w => {
  const allBtn = w.querySelector('.ff-acc-multi__all');
  const details = [...w.querySelectorAll('details')];
  allBtn?.addEventListener('click', () => {
    const expand = allBtn.getAttribute('aria-pressed') !== 'true';
    details.forEach(d => { d.open = expand; });
    allBtn.setAttribute('aria-pressed', String(expand));
    allBtn.textContent = expand ? 'Collapse All' : 'Expand All';
  });
});
