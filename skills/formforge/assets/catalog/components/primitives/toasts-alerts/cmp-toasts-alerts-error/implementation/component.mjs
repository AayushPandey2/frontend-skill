document.querySelectorAll('.ff-toa-error .ff-toa-error__act').forEach(b => b.addEventListener('click', () => {
  b.textContent = 'Retried OK'; const l = document.getElementById('ff-log'); if (l) l.textContent = 'Recovery retry invoked';
}));
