document.querySelectorAll('.ff-id-mtr').forEach(w => {
  const m = w.querySelector('meter'), b = w.querySelector('.ff-id-mtr__b');
  b?.addEventListener('click', () => { m.value = m.value >= 95 ? 72 : 96; });
});
