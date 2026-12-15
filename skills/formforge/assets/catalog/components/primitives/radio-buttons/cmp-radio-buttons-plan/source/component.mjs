document.querySelectorAll('.ff-rad-plan input[type="radio"]').forEach(r => {
  r.addEventListener('change', () => {
    r.closest('.ff-rad-plan')?.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { value: r.value } }));
  });
});
