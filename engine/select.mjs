import { catalog, invalid } from "./catalog.mjs";
import { limits } from "./core.mjs";
import { understand, concepts } from "./brief.mjs";
const map = {
  palettes: "palette",
  typography: "type",
  backgrounds: "surface",
  layouts: "layout",
};
const intents = {
  contact: /contact|inquir|enquir/,
  checkout: /checkout|purchase/,
  metric: /dashboard|finance/,
  article: /editorial|journal/,
  product: /shop|commerce/,
  loading: /loading/,
  destructive: /delete|remove/,
  primary: /primary/,
  "sign-in": /login|sign.in/,
  "animated-cta": /explore|action|try|show|reveal|run|view|select/,
};
function evaluate(x, b, concept) {
  const fail = invalid(x);
  if (!["MIT", "ISC", "CC0-1.0"].includes(x.license)) fail.push("license");
  if (!x.frameworks.includes(b.framework)) fail.push("framework");
  if (b.theme && !x.theme.includes(b.theme)) fail.push("theme");
  if (x.dependencies.some((d) => !b.dependencies?.includes(d)))
    fail.push("dependencies");
  if ((b.states?.[x.family] || []).some((s) => !x.states.includes(s)))
    fail.push("states");
  if (b.exclude?.includes(x.id)) fail.push("excluded");
  if (
    x.category === "components" &&
    x.motion_class === "static" &&
    ["expressive", "immersive"].includes(b.motion) &&
    !b.exemption &&
    b.motionClass !== "static"
  )
    fail.push("motion-first");
  if (
    x.category === "components" &&
    b.motionClass &&
    b.motionClass !== x.motion_class
  )
    fail.push("motion class");
  if (
    x.category === "components" &&
    x.motion_class !== "static" &&
    !x.reduced_motion_path
  )
    fail.push("motion fallback");
  if (b.maxBytes && x.cost > b.maxBytes) fail.push("budget");
  const preferred = concept[map[x.family]];
  const match = preferred === x.id;
  const relevant = intents[x.role]?.test(
    (b.brief + " " + b.action).toLowerCase(),
  );
  const ui = x.category === "components";
  const dims = {
    domain:
      x.domains.some((d) => b.domains.includes(d)) || match
        ? 1
        : x.domains.includes("*")
          ? 0.8
          : 0,
    purpose:
      relevant ||
      match ||
      (x.slug === "button-press" && b.families.includes("buttons"))
        ? 1
        : relevant === false
          ? 0.5
          : 0.8,
    visual: match || !preferred ? 1 : 0.4,
    geometry: x.geometry === concept.geometry ? 1 : 0.5,
    density: x.density === b.density ? 1 : 0.7,
    motion:
      !ui || (x.motion_class === "static") === (b.motion === "quiet")
        ? 1
        : 0.65,
    interaction: !ui || x.states.includes("active") ? 1 : 0.6,
    responsive: x.responsive ? 1 : 0,
    accessibility: !ui || x.accessibility.includes("keyboard") ? 1 : 0.4,
    performance: 1 / (1 + x.cost / (b.maxBytes || 100000)),
    originality: b.previous?.includes(x.id) ? 0.1 : 0.9,
    implementation: x.frameworks.includes(b.framework) ? 1 : 0,
  };
  const weights = {
    purpose: 5,
    domain: 2,
    visual: 3,
    motion: b.motion === "quiet" ? 3 : 2,
    accessibility: b.exemption ? 4 : 2,
    originality: b.motion === "expressive" ? 3 : 1,
  };
  let total = 0,
    sum = 0;
  for (const [k, v] of Object.entries(dims)) {
    const w = weights[k] || 1;
    sum += w * v;
    total += w;
  }
  const fit_score = (100 * sum) / total;
  if (fit_score < 100 * limits.min_fit) fail.push("fit");
  return { id: x.id, hash: x.hash, fit_score, dims, weights, fail };
}
export function plan(input, items = catalog()) {
  const b = understand(input),
    ideas = concepts(
      b,
      items.filter((x) => x.family === "design-directions"),
    ),
    best = ideas[0];
  if (ideas.length < limits.concept_count)
    throw Error("Insufficient structural concepts");
  const byId = new Map(items.map((x) => [x.id, x]));
  const evaluations = {},
    escalation = [];
  let beam = [{ ids: [], value: 0 }];
  for (const fam of new Set([
    ...Object.keys(map),
    "motion",
    ...b.families,
    ...(b.categories || []),
  ])) {
    const rows = items
      .filter((x) => x.family === fam)
      .map((x) => evaluate(x, b, best))
      .sort((a, b) => b.fit_score - a.fit_score || a.id.localeCompare(b.id));
    evaluations[fam] = rows;
    const eligible = rows.filter((x) => !x.fail.length);
    if (!eligible.length) {
      escalation.push(fam);
      continue;
    }
    const next = beam.flatMap((s) =>
      eligible.flatMap((row) => {
        const x = byId.get(row.id),
          prev = s.ids.map((id) => byId.get(id));
        if (prev.some((y) => !y.theme.some((t) => x.theme.includes(t))))
          return [];
        const coherence = prev.filter(
          (y) => y.geometry === x.geometry && y.density === x.density,
        ).length;
        return [
          {
            ids: [...s.ids, row.id],
            value: s.value + row.fit_score + coherence,
          },
        ];
      }),
    );
    if (!next.length) {
      escalation.push(fam);
      continue;
    }
    beam = next
      .sort(
        (a, b) => b.value - a.value || a.ids.join().localeCompare(b.ids.join()),
      )
      .slice(0, limits.beam);
  }
  const selected = beam[0].ids.map((id) => byId.get(id));
  return { brief: b, ideas, evaluations, selected, escalation };
}
