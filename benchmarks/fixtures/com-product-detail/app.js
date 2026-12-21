(function () {
  let finish = "Brushed Steel";
  let unitPrice = 1290;
  let qty = 1;
  let cartQty = 0;

  const finishLabel = document.getElementById("finish-label");
  const unitPriceEl = document.getElementById("unit-price");
  const qtyEl = document.getElementById("qty-value");
  const cartCount = document.getElementById("cart-count");
  const cartSummary = document.getElementById("cart-summary");
  const cartSubtotal = document.getElementById("cart-subtotal");
  const drawer = document.getElementById("cart-drawer");

  const fmt = (n) => `$${n.toLocaleString("en-US")}`;

  document.querySelectorAll("[data-finish]").forEach((btn) => {
    btn.addEventListener("click", () => {
      finish = btn.getAttribute("data-finish");
      unitPrice = Number(btn.getAttribute("data-price"));
      document.querySelectorAll("[data-finish]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (finishLabel) finishLabel.textContent = finish;
      if (unitPriceEl) unitPriceEl.textContent = fmt(unitPrice);
    });
  });

  document.getElementById("qty-minus")?.addEventListener("click", () => {
    qty = Math.max(1, qty - 1);
    if (qtyEl) qtyEl.textContent = String(qty);
  });
  document.getElementById("qty-plus")?.addEventListener("click", () => {
    qty += 1;
    if (qtyEl) qtyEl.textContent = String(qty);
  });

  const openDrawer = () => {
    if (!drawer) return;
    if (typeof drawer.showModal === "function") drawer.showModal();
    else drawer.setAttribute("open", "");
  };

  document.getElementById("add-to-cart-btn")?.addEventListener("click", () => {
    cartQty = qty;
    if (cartCount) cartCount.textContent = String(cartQty);
    if (cartSummary) cartSummary.textContent = `${cartQty} × Kestrel M1 (${finish})`;
    if (cartSubtotal) cartSubtotal.textContent = fmt(cartQty * unitPrice);
    openDrawer();
  });

  document.getElementById("cart-open-btn")?.addEventListener("click", openDrawer);
  document.getElementById("cart-close-btn")?.addEventListener("click", () => {
    if (drawer && typeof drawer.close === "function") drawer.close();
  });
})();
