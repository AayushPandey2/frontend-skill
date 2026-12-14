document.querySelectorAll('.ff-toa-success .ff-toa-success__act').forEach(b => b.addEventListener('click', () => {
  const w = b.closest('.ff-toa-success'); if (w) w.dataset.dismissed = 'true';
  b.textContent = 'Dismissed'; const l = document.getElementById('ff-log'); if (l) l.textContent = 'Success toast dismissed';
}));
