document.querySelectorAll('.ff-acc-single').forEach(w => {
  const btns = [...w.querySelectorAll('.ff-acc-single__btn')];
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btns.forEach(b => { b.setAttribute('aria-expanded', 'false'); if (b.nextElementSibling) b.nextElementSibling.hidden = true; });
      if (!open) { btn.setAttribute('aria-expanded', 'true'); if (btn.nextElementSibling) btn.nextElementSibling.hidden = false; }
    });
  });
});
