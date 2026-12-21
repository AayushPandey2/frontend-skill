(function () {
  const ranges = {
    "24h": { uptime: "99.98%", latency: "142 ms", errors: "0.08%", incidents: "2" },
    "7d": { uptime: "99.95%", latency: "156 ms", errors: "0.11%", incidents: "5" },
    "30d": { uptime: "99.91%", latency: "168 ms", errors: "0.14%", incidents: "11" },
  };
  let rows = [
    { service: "auth-gateway", status: "Healthy", latency: 68, region: "us-east-1" },
    { service: "billing-worker", status: "Degraded", latency: 312, region: "eu-west-1" },
    { service: "ingest-edge", status: "Healthy", latency: 44, region: "us-west-2" },
    { service: "search-indexer", status: "Healthy", latency: 189, region: "ap-south-1" },
  ];
  let query = "";
  let sortDesc = false;

  const tbody = document.getElementById("service-tbody");
  const countEl = document.getElementById("visible-row-count");

  function render() {
    const filtered = rows
      .filter((r) => r.service.toLowerCase().includes(query))
      .sort((a, b) => (sortDesc ? b.latency - a.latency : a.latency - b.latency));
    if (countEl) countEl.textContent = String(filtered.length);
    if (!tbody) return;
    tbody.innerHTML = filtered
      .map(
        (r) =>
          `<tr><td><strong>${r.service}</strong></td><td><span class="badge ${r.status === "Healthy" ? "badge-ok" : "badge-warn"}">${r.status}</span></td><td class="num">${r.latency}</td><td>${r.region}</td></tr>`,
      )
      .join("");
  }

  document.querySelectorAll("[data-range]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.getAttribute("data-range");
      const m = ranges[key];
      document.querySelectorAll("[data-range]").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      if (!m) return;
      document.getElementById("kpi-uptime").textContent = m.uptime;
      document.getElementById("kpi-latency").textContent = m.latency;
      document.getElementById("kpi-errors").textContent = m.errors;
      document.getElementById("kpi-incidents").textContent = m.incidents;
    });
  });

  document.getElementById("service-search")?.addEventListener("input", (e) => {
    query = String(e.target.value || "").trim().toLowerCase();
    render();
  });

  document.getElementById("sort-latency")?.addEventListener("click", () => {
    sortDesc = !sortDesc;
    render();
  });

  render();
})();
