document.querySelectorAll('.ff-frm-stp').forEach(w => {
  const p1 = w.querySelector('.ff-frm-stp__p1'), p2 = w.querySelector('.ff-frm-stp__p2'), nm = w.querySelector('.ff-frm-stp__nm'), sum = w.querySelector('.ff-frm-stp__sum');
  w.querySelector('.ff-frm-stp__nxt')?.addEventListener('click', () => {
    p1.hidden = true; p2.hidden = false;
    if (sum) sum.textContent = 'Configured: ' + (nm?.value || 'project');
  });
  w.querySelector('.ff-frm-stp__bk')?.addEventListener('click', () => { p2.hidden = true; p1.hidden = false; });
});
