document.querySelectorAll('.ff-toa-undo').forEach(w => {
  const b = w.querySelector('.ff-toa-undo__act'), txt = w.querySelector('.ff-toa-undo__txt'), l = document.getElementById('ff-log');
  b.addEventListener('click', () => {
    txt.textContent = 'Webhook endpoint restored cleanly.'; b.hidden = true;
    if (l) l.textContent = 'Undo executed — state restored';
  });
});
