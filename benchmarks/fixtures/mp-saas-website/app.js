(function () {
  const slider = document.getElementById("seat-slider");
  const seatCount = document.getElementById("seat-count");
  const monthlyTotal = document.getElementById("monthly-total");
  if (slider && seatCount && monthlyTotal) {
    slider.addEventListener("input", () => {
      const seats = Number(slider.value);
      seatCount.textContent = String(seats);
      monthlyTotal.textContent = `$${seats * 29}`;
    });
  }

  const filterInput = document.getElementById("docs-filter-input");
  const matchCount = document.getElementById("docs-match-count");
  const items = Array.from(document.querySelectorAll("#docs-list li"));
  if (filterInput && items.length > 0) {
    filterInput.addEventListener("input", () => {
      const q = String(filterInput.value || "").trim().toLowerCase();
      let visible = 0;
      items.forEach((li) => {
        const title = li.getAttribute("data-title") || "";
        const match = !q || title.includes(q);
        li.hidden = !match;
        if (match) visible += 1;
      });
      if (matchCount) matchCount.textContent = String(visible);
    });
  }
})();
