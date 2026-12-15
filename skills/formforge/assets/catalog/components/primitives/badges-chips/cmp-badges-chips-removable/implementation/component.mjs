document.querySelectorAll('.ff-chp-rem').forEach(w => {
  const tags = [...w.querySelectorAll('.ff-chp-rem__tag')], undo = w.querySelector('.ff-chp-rem__undo');
  tags.forEach(t => t.querySelector('.ff-chp-rem__x')?.addEventListener('click', () => {
    t.hidden = true;
    if (undo) undo.hidden = false;
  }));
  undo?.addEventListener('click', () => {
    tags.forEach(t => { t.hidden = false; });
    undo.hidden = true;
  });
});
