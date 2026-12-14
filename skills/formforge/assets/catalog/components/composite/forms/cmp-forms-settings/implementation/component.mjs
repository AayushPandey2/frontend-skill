document.querySelectorAll('.ff-for-settings').forEach(f => {
  const d = f.querySelector('.ff-for-settings__d'), l = document.getElementById('ff-log');
  f.querySelectorAll('input').forEach(i => i.addEventListener('input', () => { d.textContent = 'Unsaved edits'; if (l) l.textContent = 'Settings dirty=true'; }));
  f.addEventListener('submit', e => { e.preventDefault(); d.textContent = 'Saved cleanly'; if (l) l.textContent = 'Settings saved'; });
});
