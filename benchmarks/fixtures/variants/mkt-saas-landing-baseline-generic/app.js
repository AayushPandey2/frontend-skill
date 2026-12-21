document.getElementById("billing-toggle")?.addEventListener("click", function () {
  const pressed = this.getAttribute("aria-pressed") === "true";
  this.setAttribute("aria-pressed", String(!pressed));
  document.getElementById("price-team").textContent = !pressed ? "$39" : "$49";
  document.getElementById("price-scale").textContent = !pressed ? "$119" : "$149";
});
document.getElementById("faq-btn-1")?.addEventListener("click", function () {
  const exp = this.getAttribute("aria-expanded") === "true";
  this.setAttribute("aria-expanded", String(!exp));
  document.getElementById("faq-panel-1").hidden = exp;
});
document.getElementById("waitlist-form")?.addEventListener("submit", function (e) {
  e.preventDefault();
  const v = document.getElementById("waitlist-email").value.trim();
  document.getElementById("waitlist-status").textContent = v.includes("@") ? "Joined" : "Enter a valid email";
});
