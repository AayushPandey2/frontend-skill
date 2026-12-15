document.querySelectorAll('.ff-sel-nat__ctrl').forEach(s => {
  s.addEventListener('change', () => {
    s.closest('.ff-sel-nat')?.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { value: s.value } }));
  });
});
