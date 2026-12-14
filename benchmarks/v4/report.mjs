import path from "node:path";
import { read, write, digest, hash, limits } from "../../engine/core.mjs";
const dir = path.resolve(process.argv[2]),
  base = path.resolve(process.argv[3] || dir);
const rows = read(dir + "/records.json");
const { tasks, orders } = read("benchmarks/v4/register.json");
const reviews = [1, 2, 3].flatMap((i) =>
  read(dir + "/blind/critic" + i + ".json").map((r) => ({ ...r, critic: i })),
);
if (
  !tasks.length ||
  rows.length !== tasks.length * Object.keys(orders).length ||
  reviews.length !== 2 * tasks.length ||
  new Set(reviews.map((r) => r.pair)).size !== reviews.length
)
  throw Error("Incomplete set");
const expected = new Set(
  Object.keys(orders).flatMap((key) => tasks.map(([id]) => key + "/" + id)),
);
for (const r of rows) {
  if (!expected.delete(r.key + "/" + r.id))
    throw Error("Invalid or repeated benchmark task");
  if (
    !r.failure &&
    (r.observations.length !== limits.viewport_widths_css_px.length ||
      !limits.viewport_widths_css_px.every((width) =>
        r.observations.some((o) => o.width === width),
      ))
  )
    throw Error("Incomplete observations");
  if (
    !r.failure &&
    digest(".formforge/builds/" + r.key + "/" + r.id) !== r.hash
  )
    throw Error("Build changed " + r.blind);
  const review = reviews.find((v) => r.blind.startsWith(v.pair + "-"));
  if (review.ranking.flat().sort().join() !== "1,2,3")
    throw Error("Invalid ranking");
  r.rank = review.ranking.findIndex((a) => a.includes(Number(r.blind.at(-1))));
  if (r.rank < 0) throw Error("Unranked");
}
const results = {};
for (const config of "abc") {
  const group = rows.filter((r) => r.key.startsWith(config));
  const all = group.flatMap((r) => r.observations);
  const bytes = all
    .map((x) => x.bytes)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const middle = Math.floor(bytes.length / 2);
  results[config] = {
    builds: group.length,
    failed: group.filter((r) => r.failure).length,
    viewports: all.length,
    overflow: all.filter((o) => o.overflow > 0).length,
    errors: all.flatMap((o) => o.errors).length,
    actions: all.filter((o) => o.action).length,
    axeRuns: all.filter((o) => o.axe).length,
    serious: all
      .flatMap((o) => o.axe || [])
      .filter((x) => ["critical", "serious"].includes(x.impact)).length,
    medianBytes: bytes.length
      ? (bytes[middle] + bytes[Math.floor((bytes.length - 1) / 2)]) / 2
      : null,
    structures: new Set(all.map((o) => o.structure)).size,
  };
}
for (const opponent of "ab") {
  const outcomes = rows
    .filter((x) => x.key.startsWith("c"))
    .map((x) => ({
      id: x.id,
      win: Math.sign(
        rows.find((y) => y.key === opponent + x.key[1] && y.id === x.id).rank -
          x.rank,
      ),
    }));
  const n = outcomes.length,
    wins = outcomes.filter((x) => x.win > 0).length,
    ties = outcomes.filter((x) => !x.win).length,
    p = wins / n,
    z = 1.96;
  const wilson = [-1, 1].map(
    (sign) =>
      (p +
        (z * z) / (2 * n) +
        sign * z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) /
      (1 + (z * z) / n),
  );
  const sensitivity = tasks.map(
    ([id]) => outcomes.filter((x) => x.id !== id && x.win > 0).length / (n - 2),
  );
  results["c_vs_" + opponent] = {
    n,
    wins,
    ties,
    losses: n - wins - ties,
    rate: p,
    wilson,
    leaveOneBriefOut: [Math.min(...sensitivity), Math.max(...sensitivity)],
    target: limits.preference,
    met: p >= limits.preference,
  };
}
console.log(results);
write(base + "/review.json", reviews);
write(base + "/summary.json", {
  environment: read(dir + "/environment.json"),
  protocolHash: hash(read("benchmarks/v4/register.json")),
  results,
  builds: rows.map(({ key, id, blind, rank, hash }) => ({
    key,
    id,
    blind,
    rank,
    hash,
  })),
});
