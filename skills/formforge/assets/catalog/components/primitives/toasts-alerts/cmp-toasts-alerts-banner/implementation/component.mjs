document.querySelectorAll('.ff-alt-ban').forEach(w => {
  const box = w.querySelector('.ff-alt-ban__box'), x = w.querySelector('.ff-alt-ban__x'), rst = w.querySelector('.ff-alt-ban__rst');
  x?.addEventListener('click', () => { box.hidden = true; rst.hidden = false; rst.focus(); });
  rst?.addEventListener('click', () => { box.hidden = false; rst.hidden = true; x.focus(); });
});
