import fs from "node:fs";
import path from "node:path";
import { hash, write } from "./core.mjs";
export function media(assets, request) {
  const fields = [
    "subject",
    "context",
    "composition",
    "tone",
    "lighting",
    "palette",
    "orientation",
    "crop",
  ];
  const rows = assets
    .map((x) => {
      const failures = [];
      if (
        !x.source ||
        !x.license ||
        !x.rightsEvidence ||
        !fs.existsSync(x.rightsEvidence) ||
        !x.redistributionApproved
      )
        failures.push("rights");
      if (!x.alt?.trim() || !x.width || !x.height) failures.push("metadata");
      if (!fs.existsSync(x.file) || hash(fs.readFileSync(x.file)) !== x.hash)
        failures.push("file");
      if (x.width < request.width || x.height < request.height)
        failures.push("resolution");
      if (request.actual && !x.client) failures.push("stand-in");
      if (request.subject && x.subject !== request.subject)
        failures.push("subject");
      if (x.attributionRequired && !x.credit) failures.push("attribution");
      const bytes = fs.existsSync(x.file) ? fs.statSync(x.file).size : 0;
      if (bytes > request.maxBytes) failures.push("transfer");
      const score =
        fields.filter((f) => request[f] && x[f] === request[f]).length +
        Number(!!x.client) * (fields.length + 1);
      return { ...x, bytes, score, failures, draft: !x.client };
    })
    .sort(
      (a, b) =>
        b.score - a.score || a.bytes - b.bytes || a.file.localeCompare(b.file),
    );
  return { rows, winner: rows.find((x) => !x.failures.length) };
}
export async function variants(page, asset, dir, widths) {
  if (!asset || asset.failures.length || !widths.length)
    throw Error("Approved image and widths required");
  const raw = fs.readFileSync(asset.file);
  if (hash(raw) !== asset.hash) throw Error("Stale image");
  const outputs = [];
  for (const width of new Set(widths.map((w) => Math.min(w, asset.width)))) {
    const base64 = await page.evaluate(
      async ({ source, width, height, natural }) => {
        const img = new Image();
        img.src = "data:image/" + natural.ext + ";base64," + source;
        await img.decode();
        if (
          img.naturalWidth !== natural.width ||
          img.naturalHeight !== natural.height
        )
          throw Error("Resolution mismatch");
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        return canvas.toDataURL("image/webp", 0.86).split(",")[1];
      },
      {
        source: raw.toString("base64"),
        width,
        height: Math.round((width * asset.height) / asset.width),
        natural: {
          width: asset.width,
          height: asset.height,
          ext: path.extname(asset.file).slice(1),
        },
      },
    );
    const name = asset.hash + "-" + width + ".webp";
    write(path.join(dir, name), Buffer.from(base64, "base64"));
    outputs.push({ name, width });
  }
  write(path.join(dir, asset.hash + "-credits.json"), {
    source: asset.source,
    license: asset.license,
    credit: asset.credit,
    draft: asset.draft,
    outputs,
  });
  return outputs;
}
