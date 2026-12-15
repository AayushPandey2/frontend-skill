document.querySelectorAll('.ff-but-destructive').forEach(w => {
  const b = w.querySelector('.ff-but-destructive__b'), r = w.querySelector('.ff-but-destructive__rst');
  const disarm = (label = 'Revoke Cluster Key') => { b.dataset.armed = 'false'; b.setAttribute('aria-expanded', 'false'); b.textContent = label; r.hidden = true; };
  b?.addEventListener('click', () => {
    if (b.dataset.armed !== 'true') {
      b.dataset.armed = 'true'; b.setAttribute('aria-expanded', 'true'); b.textContent = 'Confirm Revoke'; r.hidden = false;
    } else {
      disarm('Revoked');
      w.dispatchEvent(new CustomEvent('formforge:change', { bubbles: true, detail: { revoked: true } }));
    }
  });
  r?.addEventListener('click', () => { disarm(); b.focus(); });
  w.addEventListener('keydown', e => { if (e.key === 'Escape' && b?.dataset.armed === 'true') { disarm(); b.focus(); } });
});
