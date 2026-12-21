(function () {
  const menuToggle = document.getElementById("menu-toggle");
  const nav = document.getElementById("primary-nav");
  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const open = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("is-open", !open);
    });
  }

  const billingToggle = document.getElementById("billing-toggle");
  const teamPrice = document.getElementById("price-team");
  const scalePrice = document.getElementById("price-scale");
  const billingNote = document.getElementById("billing-note");
  if (billingToggle && teamPrice && scalePrice) {
    billingToggle.addEventListener("click", () => {
      const annual = billingToggle.getAttribute("aria-pressed") === "true";
      const next = !annual;
      billingToggle.setAttribute("aria-pressed", String(next));
      teamPrice.textContent = next ? "$39" : "$49";
      scalePrice.textContent = next ? "$119" : "$149";
      billingToggle.textContent = next ? "Switch to monthly billing" : "Switch to annual billing (save 20%)";
      if (billingNote) {
        billingNote.textContent = next ? "Billed annually per engineer" : "Billed monthly per engineer";
      }
    });
  }

  document.querySelectorAll(".faq-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      const expanded = btn.getAttribute("aria-expanded") === "true";
      const panelId = btn.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      btn.setAttribute("aria-expanded", String(!expanded));
      if (panel) panel.hidden = expanded;
    });
  });

  const form = document.getElementById("waitlist-form");
  const emailInput = document.getElementById("waitlist-email");
  const statusEl = document.getElementById("waitlist-status");
  if (form && emailInput && statusEl) {
    const validate = () => {
      const val = emailInput.value.trim();
      if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        statusEl.textContent = "Please enter a valid email address.";
        statusEl.classList.add("is-error");
        return false;
      }
      statusEl.textContent = `Thanks — ${val} is on the waitlist.`;
      statusEl.classList.remove("is-error");
      return true;
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      validate();
    });
    emailInput.addEventListener("input", () => {
      if (emailInput.value.trim().length > 0) {
        validate();
      }
    });
  }
})();
