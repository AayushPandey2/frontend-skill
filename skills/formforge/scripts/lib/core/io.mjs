import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { badArgs } from "./errors.mjs";

export function readText(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (err) {
    throw badArgs(`Unable to read file ${filePath}: ${err.message}`);
  }
}

export function readJson(filePath) {
  const raw = readText(filePath);
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw badArgs(`Invalid JSON in ${filePath}: ${err.message}`);
  }
}

export function writeAtomic(filePath, content) {
  const abs = path.resolve(filePath);
  const dir = path.dirname(abs);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(abs)}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`);
  const payload = typeof content === "string" || Buffer.isBuffer(content)
    ? content
    : JSON.stringify(content, null, 2) + "\n";
  fs.writeFileSync(tmp, payload);
  fs.renameSync(tmp, abs);
}

export function writeJsonAtomic(filePath, data) {
  writeAtomic(filePath, JSON.stringify(data, null, 2) + "\n");
}

export function appendJsonl(filePath, record) {
  const abs = path.resolve(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.appendFileSync(abs, JSON.stringify(record) + "\n", "utf8");
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}
