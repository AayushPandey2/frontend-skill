document.querySelectorAll('.ff-for-sign-up').forEach(f => {
  const pw = f.querySelector('input[type="password"]'), str = f.querySelector('.ff-for-sign-up__str'), m = f.querySelector('.ff-for-sign-up__m'), l = document.getElementById('ff-log');
  pw.addEventListener('input', () => { const n = pw.value.length; str.textContent = n >= 10 ? 'Strength: Strong (' + n + ' chars)' : 'Strength: Too short (' + n + '/8 min)'; if (l) l.textContent = str.textContent; });
  f.addEventListener('submit', e => { e.preventDefault(); m.hidden = false; m.textContent = f.checkValidity() ? 'Account created.' : 'Check email and 8-char password.'; if (l) l.textContent = m.textContent; });
});
