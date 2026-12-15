document.querySelectorAll('.ff-fdt-file').forEach(w => {
  const inp = w.querySelector('.ff-fdt-file__in'), out = w.querySelector('.ff-fdt-file__out');
  inp?.addEventListener('change', () => {
    const f = inp.files?.[0];
    if (out) out.textContent = f ? f.name + ' (' + f.size + ' B)' : 'No file selected';
  });
});
