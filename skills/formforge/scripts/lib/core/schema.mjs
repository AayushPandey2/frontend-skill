/**
 * Deliberately constrained, zero-dependency JSON Schema validator for Formforge v6.0.0-alpha.1.
 *
 * - Node.js >=18.18.0 compatible (uses fileURLToPath, never import.meta.dirname).
 * - Rejects any unsupported validation keyword explicitly with SchemaDefinitionError.
 * - Distinct object vs array handling, finite number/integer checks, non-mutating,
 *   bounded error collection (maxErrors = 50), and crossFieldValidators hooks.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validationFailure } from "./errors.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SCHEMAS_ROOT = path.resolve(MODULE_DIR, "../../../assets/schemas");

export const SUPPORTED_KEYWORDS = Object.freeze([
  "type",
  "const",
  "enum",
  "required",
  "properties",
  "additionalProperties",
  "items",
  "minItems",
  "minimum",
  "maximum",
  "pattern",
]);

export const ANNOTATION_KEYWORDS = Object.freeze([
  "$schema",
  "$id",
  "title",
  "description",
  "default",
  "examples",
  "$comment",
]);

const SUPPORTED_KEYWORD_SET = new Set(SUPPORTED_KEYWORDS);
const ANNOTATION_KEYWORD_SET = new Set(ANNOTATION_KEYWORDS);
const VALID_PRIMITIVE_TYPES = new Set([
  "string",
  "number",
  "integer",
  "boolean",
  "object",
  "array",
  "null",
]);

export class SchemaDefinitionError extends Error {
  /**
   * @param {string} message
   * @param {'UNSUPPORTED_SCHEMA_KEYWORD' | 'INVALID_SCHEMA_DEFINITION'} [code]
   * @param {Record<string, unknown>} [details]
   */
  constructor(message, code = "INVALID_SCHEMA_DEFINITION", details = {}) {
    super(message);
    this.name = "SchemaDefinitionError";
    this.code = code;
    this.exitCode = 4;
    this.details = details;
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function escapePointerSegment(segment) {
  return String(segment).replace(/~/g, "~0").replace(/\//g, "~1");
}

function appendPointer(basePath, segment) {
  return `${basePath}/${escapePointerSegment(segment)}`;
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === "object") {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!deepEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return false;
}

function matchesSingleType(value, typeName) {
  switch (typeName) {
    case "null":
      return value === null;
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value);
    case "array":
      return Array.isArray(value);
    case "object":
      return isPlainObject(value);
    default:
      return false;
  }
}

function describeRuntimeType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return String(value);
    return Number.isInteger(value) ? "integer" : "number";
  }
  return typeof value;
}

/**
 * Recursively validates that a schema object uses only supported keywords and valid definitions.
 * @param {unknown} schema
 * @param {string} schemaPath
 */
function assertValidSchemaDefinition(schema, schemaPath = "#") {
  if (!isPlainObject(schema)) {
    throw new SchemaDefinitionError(
      `Schema at ${schemaPath} must be a plain object`,
      "INVALID_SCHEMA_DEFINITION",
      { schemaPath, received: describeRuntimeType(schema) },
    );
  }

  for (const key of Object.keys(schema)) {
    if (ANNOTATION_KEYWORD_SET.has(key)) {
      continue;
    }
    if (!SUPPORTED_KEYWORD_SET.has(key)) {
      throw new SchemaDefinitionError(
        `Unsupported JSON Schema keyword "${key}" at ${schemaPath}`,
        "UNSUPPORTED_SCHEMA_KEYWORD",
        { keyword: key, schemaPath },
      );
    }

    const val = schema[key];
    switch (key) {
      case "type": {
        if (typeof val === "string") {
          if (!VALID_PRIMITIVE_TYPES.has(val)) {
            throw new SchemaDefinitionError(
              `Invalid type "${val}" at ${schemaPath}/type`,
              "INVALID_SCHEMA_DEFINITION",
              { schemaPath: `${schemaPath}/type`, received: val },
            );
          }
        } else if (Array.isArray(val)) {
          if (val.length === 0) {
            throw new SchemaDefinitionError(
              `Union type array at ${schemaPath}/type must not be empty`,
              "INVALID_SCHEMA_DEFINITION",
              { schemaPath: `${schemaPath}/type` },
            );
          }
          const seen = new Set();
          for (const entry of val) {
            if (typeof entry !== "string" || !VALID_PRIMITIVE_TYPES.has(entry) || seen.has(entry)) {
              throw new SchemaDefinitionError(
                `Invalid union type entry "${String(entry)}" at ${schemaPath}/type`,
                "INVALID_SCHEMA_DEFINITION",
                { schemaPath: `${schemaPath}/type`, received: entry },
              );
            }
            seen.add(entry);
          }
        } else {
          throw new SchemaDefinitionError(
            `Keyword "type" at ${schemaPath}/type must be a string or array of strings`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/type`, received: describeRuntimeType(val) },
          );
        }
        break;
      }

      case "const":
        // Any JSON value is valid for const
        break;

      case "enum": {
        if (!Array.isArray(val) || val.length === 0) {
          throw new SchemaDefinitionError(
            `Keyword "enum" at ${schemaPath}/enum must be a non-empty array`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/enum` },
          );
        }
        break;
      }

      case "required": {
        if (!Array.isArray(val) || !val.every((item) => typeof item === "string")) {
          throw new SchemaDefinitionError(
            `Keyword "required" at ${schemaPath}/required must be an array of strings`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/required` },
          );
        }
        break;
      }

      case "properties": {
        if (!isPlainObject(val)) {
          throw new SchemaDefinitionError(
            `Keyword "properties" at ${schemaPath}/properties must be an object`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/properties` },
          );
        }
        for (const [propName, propSchema] of Object.entries(val)) {
          assertValidSchemaDefinition(propSchema, `${schemaPath}/properties/${escapePointerSegment(propName)}`);
        }
        break;
      }

      case "additionalProperties": {
        if (typeof val !== "boolean") {
          assertValidSchemaDefinition(val, `${schemaPath}/additionalProperties`);
        }
        break;
      }

      case "items": {
        assertValidSchemaDefinition(val, `${schemaPath}/items`);
        break;
      }

      case "minItems": {
        if (typeof val !== "number" || !Number.isInteger(val) || val < 0) {
          throw new SchemaDefinitionError(
            `Keyword "minItems" at ${schemaPath}/minItems must be a non-negative integer`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/minItems`, received: val },
          );
        }
        break;
      }

      case "minimum":
      case "maximum": {
        if (typeof val !== "number" || !Number.isFinite(val)) {
          throw new SchemaDefinitionError(
            `Keyword "${key}" at ${schemaPath}/${key} must be a finite number`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/${key}`, received: val },
          );
        }
        break;
      }

      case "pattern": {
        if (typeof val !== "string") {
          throw new SchemaDefinitionError(
            `Keyword "pattern" at ${schemaPath}/pattern must be a string`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/pattern`, received: describeRuntimeType(val) },
          );
        }
        try {
          // Validate regular expression syntax up front
          // eslint-disable-next-line no-new
          new RegExp(val);
        } catch (err) {
          throw new SchemaDefinitionError(
            `Invalid RegExp in "pattern" at ${schemaPath}/pattern: ${err.message}`,
            "INVALID_SCHEMA_DEFINITION",
            { schemaPath: `${schemaPath}/pattern`, pattern: val },
          );
        }
        break;
      }

      default:
        break;
    }
  }
}

/**
 * Internal recursive value validator.
 * @param {Record<string, any>} schema
 * @param {unknown} data
 * @param {string} instancePath
 * @param {Array<{ instancePath: string, keyword: string, message: string }>} errors
 * @param {number} maxErrors
 */
function validateNode(schema, data, instancePath, errors, maxErrors) {
  const pushError = (pathStr, keyword, message) => {
    if (errors.length < maxErrors) {
      errors.push({ instancePath: pathStr, keyword, message });
    }
  };

  if (errors.length >= maxErrors) return;

  // type
  if (Object.prototype.hasOwnProperty.call(schema, "type")) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    const ok = allowed.some((t) => matchesSingleType(data, t));
    if (!ok) {
      pushError(
        instancePath,
        "type",
        `Expected type ${allowed.join(" | ")}, received ${describeRuntimeType(data)}`,
      );
      // Do not cascade type-specific keyword checks when base type already failed
      return;
    }
  }

  if (errors.length >= maxErrors) return;

  // const
  if (Object.prototype.hasOwnProperty.call(schema, "const")) {
    if (!deepEqual(data, schema.const)) {
      pushError(
        instancePath,
        "const",
        `Value must equal ${JSON.stringify(schema.const)}`,
      );
    }
  }

  if (errors.length >= maxErrors) return;

  // enum
  if (Object.prototype.hasOwnProperty.call(schema, "enum")) {
    const matched = schema.enum.some((candidate) => deepEqual(data, candidate));
    if (!matched) {
      pushError(
        instancePath,
        "enum",
        `Value must be one of ${JSON.stringify(schema.enum)}`,
      );
    }
  }

  if (errors.length >= maxErrors) return;

  // Numeric keywords
  if (typeof data === "number" && Number.isFinite(data)) {
    if (Object.prototype.hasOwnProperty.call(schema, "minimum") && data < schema.minimum) {
      pushError(instancePath, "minimum", `Value ${data} must be >= ${schema.minimum}`);
    }
    if (Object.prototype.hasOwnProperty.call(schema, "maximum") && data > schema.maximum) {
      pushError(instancePath, "maximum", `Value ${data} must be <= ${schema.maximum}`);
    }
  }

  if (errors.length >= maxErrors) return;

  // String keywords
  if (typeof data === "string") {
    if (Object.prototype.hasOwnProperty.call(schema, "pattern")) {
      const re = new RegExp(schema.pattern);
      if (!re.test(data)) {
        pushError(instancePath, "pattern", `String does not match pattern /${schema.pattern}/`);
      }
    }
  }

  if (errors.length >= maxErrors) return;

  // Array keywords
  if (Array.isArray(data)) {
    if (Object.prototype.hasOwnProperty.call(schema, "minItems") && data.length < schema.minItems) {
      pushError(
        instancePath,
        "minItems",
        `Array length ${data.length} must be >= ${schema.minItems}`,
      );
    }
    if (Object.prototype.hasOwnProperty.call(schema, "items")) {
      for (let idx = 0; idx < data.length; idx += 1) {
        if (errors.length >= maxErrors) break;
        validateNode(schema.items, data[idx], appendPointer(instancePath, idx), errors, maxErrors);
      }
    }
  }

  if (errors.length >= maxErrors) return;

  // Object keywords
  if (isPlainObject(data)) {
    if (Object.prototype.hasOwnProperty.call(schema, "required")) {
      for (const reqKey of schema.required) {
        if (errors.length >= maxErrors) break;
        if (!Object.prototype.hasOwnProperty.call(data, reqKey)) {
          pushError(
            instancePath,
            "required",
            `Missing required property "${reqKey}"`,
          );
        }
      }
    }

    const declaredProps = isPlainObject(schema.properties) ? schema.properties : null;
    if (declaredProps) {
      for (const [propKey, propSchema] of Object.entries(declaredProps)) {
        if (errors.length >= maxErrors) break;
        if (Object.prototype.hasOwnProperty.call(data, propKey)) {
          validateNode(propSchema, data[propKey], appendPointer(instancePath, propKey), errors, maxErrors);
        }
      }
    }

    if (Object.prototype.hasOwnProperty.call(schema, "additionalProperties")) {
      const addProps = schema.additionalProperties;
      for (const key of Object.keys(data)) {
        if (errors.length >= maxErrors) break;
        if (declaredProps && Object.prototype.hasOwnProperty.call(declaredProps, key)) {
          continue;
        }
        if (addProps === false) {
          pushError(
            appendPointer(instancePath, key),
            "additionalProperties",
            `Additional property "${key}" is not allowed`,
          );
        } else if (isPlainObject(addProps)) {
          validateNode(addProps, data[key], appendPointer(instancePath, key), errors, maxErrors);
        }
      }
    }
  }
}

/**
 * Validate `data` against an inline JSON Schema object.
 *
 * @param {Record<string, unknown>} schema
 * @param {unknown} data
 * @param {{
 *   maxErrors?: number,
 *   crossFieldValidators?: Array<(data: unknown) => Array<{ instancePath: string, keyword: string, message: string }>>
 * }} [options]
 * @returns {{ valid: boolean, errors: Array<{ instancePath: string, keyword: string, message: string }> }}
 */
export function validateWithSchema(schema, data, { maxErrors = 50, crossFieldValidators = [] } = {}) {
  assertValidSchemaDefinition(schema, "#");

  const limit = Number.isInteger(maxErrors) && maxErrors > 0 ? maxErrors : 50;
  /** @type {Array<{ instancePath: string, keyword: string, message: string }>} */
  const errors = [];

  validateNode(schema, data, "", errors, limit);

  if (Array.isArray(crossFieldValidators) && errors.length < limit) {
    for (const validator of crossFieldValidators) {
      if (typeof validator !== "function") continue;
      if (errors.length >= limit) break;
      const extra = validator(data);
      if (Array.isArray(extra)) {
        for (const item of extra) {
          if (errors.length >= limit) break;
          if (item && typeof item === "object") {
            errors.push({
              instancePath: typeof item.instancePath === "string" ? item.instancePath : "",
              keyword: typeof item.keyword === "string" ? item.keyword : "crossField",
              message: typeof item.message === "string" ? item.message : "Cross-field validation failed",
            });
          }
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Cross-field invariants for Formforge Envelope v1.1.0.
 * @param {unknown} env
 */
function validateEnvelopeCrossFields(env) {
  if (!isPlainObject(env)) return [];
  const errors = [];

  if (typeof env.ok === "boolean" && typeof env.exitCode === "number" && Number.isInteger(env.exitCode)) {
    if (env.ok === true && env.exitCode !== 0) {
      errors.push({
        instancePath: "/exitCode",
        keyword: "crossField",
        message: "exitCode must be 0 when ok is true",
      });
    }
    if (env.ok === false && env.exitCode === 0) {
      errors.push({
        instancePath: "/exitCode",
        keyword: "crossField",
        message: "exitCode must be non-zero when ok is false",
      });
    }
  }

  if (env.offloaded === true) {
    if (typeof env.artifactPath !== "string" || env.artifactPath.trim().length === 0) {
      errors.push({
        instancePath: "/artifactPath",
        keyword: "crossField",
        message: "artifactPath must be a non-empty string when offloaded is true",
      });
    }
    if (!isPlainObject(env.data) || Object.keys(env.data).length === 0) {
      errors.push({
        instancePath: "/data",
        keyword: "crossField",
        message: "data must be a non-empty summary object when offloaded is true",
      });
    }
  } else if (env.offloaded === false) {
    if (env.artifactPath !== null) {
      errors.push({
        instancePath: "/artifactPath",
        keyword: "crossField",
        message: "artifactPath must be null when offloaded is false",
      });
    }
  }

  return errors;
}

const schemaCache = new Map();

/**
 * List all *.schema.json files in the skill schemas directory.
 * @returns {string[]}
 */
export function listSchemaFiles() {
  return fs
    .readdirSync(SCHEMAS_ROOT)
    .filter((f) => f.endsWith(".schema.json"))
    .sort();
}

/**
 * Load and cache a JSON schema by name from skills/formforge/assets/schemas/.
 * @param {string} schemaName
 * @returns {Record<string, unknown>}
 */
export function loadSchema(schemaName) {
  if (typeof schemaName !== "string" || schemaName.trim().length === 0) {
    throw new SchemaDefinitionError("schemaName must be a non-empty string", "INVALID_SCHEMA_DEFINITION", {
      schemaName,
    });
  }
  const key = schemaName.endsWith(".schema.json") ? schemaName : `${schemaName}.schema.json`;
  if (!schemaCache.has(key)) {
    const filePath = path.join(SCHEMAS_ROOT, key);
    let raw;
    try {
      raw = fs.readFileSync(filePath, "utf8");
    } catch (err) {
      throw new SchemaDefinitionError(
        `Unable to read schema "${key}": ${err.message}`,
        "INVALID_SCHEMA_DEFINITION",
        { schemaName: key, filePath },
      );
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new SchemaDefinitionError(
        `Invalid JSON in schema "${key}": ${err.message}`,
        "INVALID_SCHEMA_DEFINITION",
        { schemaName: key, filePath },
      );
    }
    schemaCache.set(key, parsed);
  }
  return schemaCache.get(key);
}

/**
 * Validate a Formforge Envelope v1.1.0 object against tool-envelope.schema.json + cross-field invariants.
 * @param {unknown} envelope
 * @returns {{ valid: boolean, errors: Array<{ instancePath: string, keyword: string, message: string }> }}
 */
export function validateEnvelope(envelope) {
  const schema = loadSchema("tool-envelope");
  return validateWithSchema(schema, envelope, {
    crossFieldValidators: [validateEnvelopeCrossFields],
  });
}

/**
 * Validate data against a named schema from assets/schemas/.
 * @param {string} schemaName
 * @param {unknown} data
 * @returns {{ valid: boolean, errors: Array<{ instancePath: string, keyword: string, message: string }> }}
 */
export function validateSchema(schemaName, data) {
  const schema = loadSchema(schemaName);
  return validateWithSchema(schema, data);
}

/**
 * Assert that data conforms to a named schema, throwing validationFailure on error.
 * @param {string} schemaName
 * @param {unknown} data
 * @param {string} [label]
 */
export function assertSchema(schemaName, data, label = schemaName) {
  const res = validateSchema(schemaName, data);
  if (!res.valid) {
    const formatted = res.errors.map((e) => `${e.instancePath || "/"} ${e.message}`);
    throw validationFailure(`Schema validation failed for ${label}: ${formatted.join("; ")}`, {
      schemaName,
      errors: res.errors,
    });
  }
  return data;
}
