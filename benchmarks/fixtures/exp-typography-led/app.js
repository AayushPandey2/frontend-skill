(function () {
  const polarityBtn = document.getElementById("polarity-toggle");
  polarityBtn?.addEventListener("click", () => {
    const on = document.body.classList.toggle("is-ink");
    polarityBtn.setAttribute("aria-pressed", String(on));
    polarityBtn.textContent = on ? "Invert to paper mode" : "Invert to ink mode";
  });

  const display = document.getElementById("specimen-display");
  const sub = document.getElementById("specimen-sub");
  const trackingSlider = document.getElementById("tracking-slider");
  const trackingReadout = document.getElementById("tracking-readout");
  const weightSlider = document.getElementById("weight-slider");
  const weightReadout = document.getElementById("weight-readout");

  trackingSlider?.addEventListener("input", () => {
    const val = Number(trackingSlider.value).toFixed(2);
    if (display) display.style.letterSpacing = `${val}em`;
    if (trackingReadout) trackingReadout.textContent = val;
  });

  weightSlider?.addEventListener("input", () => {
    const val = String(weightSlider.value);
    if (display) display.style.fontWeight = val;
    if (weightReadout) weightReadout.textContent = val;
  });

  document.querySelectorAll("[data-chapter]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const ch = tab.getAttribute("data-chapter");
      document.querySelectorAll("[data-chapter]").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      if (ch === "numerals") {
        if (display) display.textContent = "0123456789";
        if (sub) sub.textContent = "Tabular figures: 1,248.50 · 99.98% · 2026-12-20 · €4,800";
      } else {
        if (display) display.textContent = "Precision in Form & Rhythm";
        if (sub) sub.textContent = "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz";
      }
    });
  });
})();
