document.querySelectorAll('.ff-ldr-skel').forEach(w => {
  const btn = w.querySelector('.ff-ldr-skel__btn'), body = w.querySelector('.ff-ldr-skel__body');
  let count = 0;
  btn?.addEventListener('click', () => {
    count += 1;
    if (body) body.textContent = 'Snapshot verified (pass #' + count + ').';
  });
});
