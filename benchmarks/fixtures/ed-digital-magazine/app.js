(function () {
  const tabs = document.querySelectorAll("[role='tab']");
  const cards = document.querySelectorAll(".story-card");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const topic = tab.getAttribute("data-topic");
      tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      cards.forEach((card) => {
        card.hidden = topic !== "all" && card.getAttribute("data-topic") !== topic;
      });
    });
  });

  const dialog = document.getElementById("reader-dialog");
  const openBtn = document.getElementById("open-article-1");
  const closeBtn = document.getElementById("close-reader");
  if (dialog && openBtn && closeBtn) {
    openBtn.addEventListener("click", () => {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      closeBtn.focus();
    });
    closeBtn.addEventListener("click", () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      openBtn.focus();
    });
    dialog.addEventListener("close", () => {
      openBtn.focus();
    });
  }
})();
