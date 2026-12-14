import { read } from "./core.mjs";
const profiles = read("policy/domains.json");
export function understand(input) {
  if (typeof input === "string") input = { brief: input };
  const { brief } = input;
  if (!brief?.trim()) throw Error("Missing brief");
  const domains = Object.keys(profiles).filter((k) =>
    new RegExp(profiles[k][0], "i").test(brief),
  );
  if (!domains.length) domains.push("service");
  const [, direction, ...sections] = profiles[domains[0]];
  const sensitive = domains.some((x) =>
    ["healthcare", "finance", "dashboard", "documentation"].includes(x),
  );
  const action =
    brief.match(
      /\b(?:run|choose|find|show|filter|book|buy|select|explore|reveal|view|try|browse)\b[^.!?]*/i,
    )?.[0] || sections.at(-1);
  return {
    purpose: brief.split(".")[0],
    business: domains[0],
    audience: brief.match(/\bfor ([^.,;]+)/i)?.[1] || null,
    action,
    product: null,
    content: brief.split(/[.!?]/).filter(Boolean),
    sections,
    brand: null,
    requirements: [input.action || action],
    emotion: null,
    interactions: [input.action || action],
    motion: sensitive
      ? "quiet"
      : ["expressive", "immersive", "editorial"].includes(direction)
        ? "expressive"
        : "product",
    exemption: sensitive
      ? "Preserve concentration and stable reading order"
      : null,
    framework: "html",
    constraints: [],
    designSystem: null,
    accessibility: ["keyboard", "reduced-motion"],
    assets: [],
    designRequirements: [],
    domains,
    direction,
    density: direction === "dashboard" ? "compact" : "balanced",
    families: ["buttons"],
    ...input,
  };
}
export function concepts(b, directions) {
  const seen = new Set();
  const list = [
    b.direction,
    ...b.domains.map((d) => profiles[d]?.[1]),
    "editorial",
    "technical",
    "expressive",
    "minimal",
    "dashboard",
  ];
  return list
    .flatMap((key) => {
      const d = directions.find((x) => x.slug === key);
      if (!d || seen.has(d.recommended_layout)) return [];
      seen.add(d.recommended_layout);
      const interactive = ["technical", "product-led", "dashboard"].includes(
        key,
      );
      const narrative = interactive
        ? [b.action, ...b.sections.slice(0, 2)]
        : key === "editorial"
          ? [...b.sections].reverse()
          : b.sections;
      const score =
        Number(key === b.direction) * 5 +
        Number(b.domains.some((k) => profiles[k]?.[1] === key)) * 2 +
        Number(d.density === b.density) +
        Number(!interactive || b.motion !== "quiet");
      return [
        {
          direction: key,
          thesis: d.title + " for " + b.purpose,
          impression: b.emotion || d.title,
          type: d.recommended_typography,
          palette: d.recommended_palette,
          geometry: "rounded",
          layout: d.recommended_layout,
          narrative: narrative.map((intent, i) => ({
            intent,
            position: i + 1,
          })),
          image: interactive
            ? "Annotated product state"
            : "Subject detail in context",
          surface: d.recommended_background,
          motion: b.motion,
          hero: d.recommended_layout,
          signature: interactive
            ? "Interactive sample: " + b.action
            : "Progressive disclosure: " + b.action,
          risks: d.anti_patterns,
          performance: interactive
            ? "Limit script work"
            : "Reserve media dimensions",
          accessibility: interactive
            ? "Announce updates"
            : "Keep reading order",
          score,
        },
      ];
    })
    .sort((a, b) => b.score - a.score)
    .map((x, i) => ({
      ...x,
      rejected: i
        ? "Lower profile or density fit for " + b.business + "; " + x.layout
        : null,
    }));
}
