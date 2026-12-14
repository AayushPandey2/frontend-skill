document.querySelectorAll('.ff-but-destructive').forEach(w => {
  const b = w.querySelector('.ff-but-destructive__b'), r = w.querySelector('.ff-but-destructive__rst'), l = document.getElementById('ff-log');
  const disarm = () => { b.dataset.armed = 'false'; b.textContent = 'Revoke Cluster Key'; r.hidden = true; };
  b.addEventListener('click', () => {
    if (b.dataset.armed !== 'true') { b.dataset.armed = 'true'; b.textContent = 'Confirm Revoke'; r.hidden = false; if (l) l.textContent = 'Armed destructive confirm'; }
    else { disarm(); if (l) l.textContent = 'Key revoked'; }
  });
  r.addEventListener('click', () => { disarm(); b.focus(); if (l) l.textContent = 'Revoke canceled'; });
  w.addEventListener('keydown', e => { if (e.key === 'Escape' && b.dataset.armed === 'true') { disarm(); b.focus(); } });
});
