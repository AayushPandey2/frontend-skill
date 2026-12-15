document.querySelectorAll('.ff-crd-kpi').forEach(k => {
  const b = k.querySelector('.ff-crd-kpi__rng'), v = k.querySelector('.ff-crd-kpi__val');
  b?.addEventListener('click', () => {
    const is7d = b.textContent.trim() === '7d';
    b.textContent = is7d ? '30d' : '7d';
    if (v) v.textContent = is7d ? '99.4%' : '100.0%';
  });
});
