document.querySelectorAll('.ff-for-multi-step').forEach(f => {
  let st = 1; const steps = [...f.querySelectorAll('[data-step]')], num = f.querySelector('.ff-for-multi-step__num'), bk = f.querySelector('.ff-for-multi-step__bk'), nx = f.querySelector('.ff-for-multi-step__nx'), sub = f.querySelector('.ff-for-multi-step__s'), err = f.querySelector('.ff-for-multi-step__err'), ok = f.querySelector('.ff-for-multi-step__ok'), l = document.getElementById('ff-log');
  const render = () => { steps.forEach(s => s.hidden = Number(s.dataset.step) !== st); num.textContent = st; bk.hidden = st === 1; nx.hidden = st === 3; sub.hidden = st !== 3; };
  nx.addEventListener('click', () => {
    const inputs = [...steps[st - 1].querySelectorAll('input')];
    if (inputs.some(i => !i.checkValidity())) { err.hidden = false; err.textContent = 'Complete valid field before continuing.'; if (l) l.textContent = 'Wizard step ' + st + ' blocked'; return; }
    err.hidden = true; st = Math.min(3, st + 1); render(); if (l) l.textContent = 'Wizard step=' + st;
  });
  bk.addEventListener('click', () => { err.hidden = true; st = Math.max(1, st - 1); render(); if (l) l.textContent = 'Wizard back step=' + st; });
  f.addEventListener('submit', e => { e.preventDefault(); ok.hidden = false; ok.textContent = 'Wizard provisioned cleanly.'; if (l) l.textContent = ok.textContent; });
});
