import { system } from "../kit/system.mjs";
export function artifacts(p) {
  const refs = p.selected.map(({ id, path, hash, family }) => ({
    id,
    path,
    hash,
    family,
  }));
  const subset = (...keys) => refs.filter((x) => keys.includes(x.family));
  const files = {
    brief: p.brief,
    "design-concepts": p.ideas,
    "candidate-evaluations": p.evaluations,
    "reference-plan": refs,
    "wallpaper-plan": subset("backgrounds"),
    "visual-system-plan": subset("palettes", "typography"),
    "motion-plan": subset("motion"),
    "composition-plan": p.ideas[0],
  };
  const result = Object.fromEntries(
    Object.entries(files).map(([k, v]) => [k + ".json", v]),
  );
  if (!p.escalation.length) result["design-tokens.css"] = system(p.selected);
  return result;
}
