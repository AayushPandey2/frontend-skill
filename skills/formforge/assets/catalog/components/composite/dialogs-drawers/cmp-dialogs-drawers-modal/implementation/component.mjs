document.querySelectorAll('.ff-dlg-mod').forEach(w => {
  const open = w.querySelector('.ff-dlg-mod__open'), dlg = w.querySelector('dialog'), cls = w.querySelector('.ff-dlg-mod__cls');
  open?.addEventListener('click', () => { dlg?.showModal?.(); });
  cls?.addEventListener('click', () => { dlg?.close?.(); open?.focus(); });
});
