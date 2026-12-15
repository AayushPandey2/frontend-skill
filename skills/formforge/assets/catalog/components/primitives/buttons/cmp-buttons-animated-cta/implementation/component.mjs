document.querySelectorAll('.ff-but-animated').forEach(root => {
  const btn = root.querySelector('.ff-but-animated__btn');
  const status = root.querySelector('.ff-but-animated__status');
  let active = false;
  btn?.addEventListener('click', () => {
    active = !active;
    btn.setAttribute('aria-pressed', String(active));
    if (status) status.textContent = active ? 'Inspection armed' : '';
    root.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { active } }));
  });
});
