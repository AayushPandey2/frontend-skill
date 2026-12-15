document.querySelectorAll('.ff-nav-bc a[aria-current="page"]').forEach(a => {
  a.addEventListener('click', e => { e.preventDefault(); });
});
