import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
export const root = path.resolve(import.meta.dirname, "..");
export const read = (p) =>
  JSON.parse(fs.readFileSync(path.resolve(root, p), "utf8"));
export const hash = (x) =>
  createHash("sha256")
    .update(typeof x === "string" || Buffer.isBuffer(x) ? x : JSON.stringify(x))
    .digest("hex");
export function write(p, x, flag = "w") {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(
    p,
    typeof x === "string" || Buffer.isBuffer(x)
      ? x
      : JSON.stringify(x, null, 2) + "\n",
    { flag },
  );
}
export function digest(dir) {
  return hash(
    fs
      .readdirSync(dir, { recursive: true })
      .sort()
      .flatMap((p) => {
        const file = path.join(dir, p);
        if (fs.lstatSync(file).isSymbolicLink())
          throw Error("Use regular files for evidence");
        return fs.statSync(file).isFile()
          ? [[p, hash(fs.readFileSync(file))]]
          : [];
      }),
  );
}
export const policy = read(
    "skills/formforge/runtime/strict-design-deny-rules.json",
  ),
  limits = policy.thresholds;
