document.querySelectorAll('.ff-dlg-dest').forEach(w => {
  const open = w.querySelector('.ff-dlg-dest__open'), box = w.querySelector('dialog'), cancel = w.querySelector('.ff-dlg-dest__cancel'), confirm = w.querySelector('.ff-dlg-dest__confirm');
  open?.addEventListener('click', () => box?.showModal?.());
  cancel?.addEventListener('click', () => { box?.close?.(); open?.focus(); });
  confirm?.addEventListener('click', () => { open.textContent = 'Cache Purged'; box?.close?.(); open?.focus(); });
});
