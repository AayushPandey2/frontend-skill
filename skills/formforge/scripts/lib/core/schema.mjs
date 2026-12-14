import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { SCHEMAS_ROOT } from "./paths.mjs";
import { readJson } from "./io.mjs";
import { validationFailure } from "./errors.mjs";

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

const validators = new Map();

export function getValidator(schemaName) {
  const key = schemaName.endsWith(".schema.json") ? schemaName : `${schemaName}.schema.json`;
  if (!validators.has(key)) {
    const schema = readJson(path.join(SCHEMAS_ROOT, key));
    validators.set(key, ajv.compile(schema));
  }
  return validators.get(key);
}

export function validateSchema(schemaName, data) {
  const validate = getValidator(schemaName);
  const ok = validate(data);
  return {
    valid: Boolean(ok),
    errors: (validate.errors || []).map((e) => `${e.instancePath || "/"} ${e.message}`),
  };
}

export function assertSchema(schemaName, data, label = schemaName) {
  const res = validateSchema(schemaName, data);
  if (!res.valid) {
    throw validationFailure(`Schema validation failed for ${label}: ${res.errors.join("; ")}`, {
      schemaName,
      errors: res.errors,
    });
  }
  return data;
}

export function listSchemaFiles() {
  return fs.readdirSync(SCHEMAS_ROOT).filter((f) => f.endsWith(".schema.json")).sort();
}
