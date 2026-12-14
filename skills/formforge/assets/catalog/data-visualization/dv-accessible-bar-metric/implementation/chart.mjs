export function renderAccessibleBarChart(container, rows = [], title = "Metric breakdown") {
  const max = Math.max(1, ...rows.map((r) => Number(r.value) || 0));
  const bars = rows.map((r, i) => {
    const w = Math.round(((Number(r.value) || 0) / max) * 240);
    const y = 16 + i * 32;
    return `<g><text x="4" y="${y + 14}" font-size="12" fill="currentColor">${r.label}</text><rect x="110" y="${y}" width="${w}" height="20" rx="4" fill="var(--ff-accent,#1747d6)"/><text x="${116 + w}" y="${y + 14}" font-size="12" fill="currentColor">${r.value}</text></g>`;
  }).join("");
  const tableRows = rows.map((r) => `<tr><td>${r.label}</td><td>${r.value}</td></tr>`).join("");
  container.innerHTML = `<figure data-diagram="true" aria-label="${title}"><svg role="img" aria-label="${title}" viewBox="0 0 400 ${Math.max(60, 24 + rows.length * 32)}">${bars}</svg><details><summary>Data table</summary><table><thead><tr><th>Item</th><th>Value</th></tr></thead><tbody>${tableRows}</tbody></table></details></figure>`;
}