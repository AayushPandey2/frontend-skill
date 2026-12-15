document.querySelectorAll('.ff-pop-info').forEach(w => {
  const b = w.querySelector('.ff-pop-info__btn'), c = w.querySelector('.ff-pop-info__card'), cls = w.querySelector('.ff-pop-info__cls');
  b?.addEventListener('click', () => { const open = c.hidden; c.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
  cls?.addEventListener('click', () => { c.hidden = true; b.setAttribute('aria-expanded', 'false'); b.focus(); });
});
