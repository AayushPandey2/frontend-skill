document.querySelectorAll('.ff-tst-pop').forEach(w => {
  const open = w.querySelector('.ff-tst-pop__open'), msg = w.querySelector('.ff-tst-pop__msg'), cls = w.querySelector('.ff-tst-pop__cls');
  open?.addEventListener('click', () => { msg.hidden = false; });
  cls?.addEventListener('click', () => { msg.hidden = true; open.focus(); });
});
