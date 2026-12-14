document.querySelectorAll('.ff-inp-otp input').forEach(inp => {
  const cnt = inp.closest('.ff-inp-otp').querySelector('.ff-inp-otp__cnt');
  inp.addEventListener('input', () => {
    const d = inp.value.replace(/\D/g, '').slice(0, 6);
    inp.value = d.length > 3 ? d.slice(0, 3) + '-' + d.slice(3) : d;
    if (cnt) cnt.textContent = String(d.length);
    const l = document.getElementById('ff-log'); if (l) l.textContent = 'OTP formatted=' + inp.value;
  });
});
