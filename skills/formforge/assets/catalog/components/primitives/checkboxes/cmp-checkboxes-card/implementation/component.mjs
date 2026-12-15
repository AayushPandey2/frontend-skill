document.querySelectorAll('.ff-chk-tile__in').forEach(inEl => {
  inEl.addEventListener('change', () => {
    inEl.closest('.ff-chk-tile')?.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { checked: inEl.checked } }));
  });
});
