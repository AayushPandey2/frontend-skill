import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ANNOTATION_KEYWORDS,
  SUPPORTED_KEYWORDS,
  SchemaDefinitionError,
  assertSchema,
  listSchemaFiles,
  loadSchema,
  validateEnvelope,
  validateSchema,
  validateWithSchema,
} from "../../skills/formforge/scripts/lib/core/schema.mjs";

describe("core/schema constrained JSON Schema validator", () => {
  it("exports exact SUPPORTED_KEYWORDS and ANNOTATION_KEYWORDS", () => {
    assert.deepEqual(SUPPORTED_KEYWORDS, [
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
    assert.deepEqual(ANNOTATION_KEYWORDS, [
      "$schema",
      "$id",
      "title",
      "description",
      "default",
      "examples",
      "$comment",
    ]);
    assert.equal(Object.isFrozen(SUPPORTED_KEYWORDS), true);
    assert.equal(Object.isFrozen(ANNOTATION_KEYWORDS), true);
  });

  it("validates all supported keywords and recognizes annotations", () => {
    const schema = {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: "https://example.test/sample.schema.json",
      title: "Sample",
      description: "Covers all supported keywords",
      default: {},
      examples: [],
      $comment: "annotation check",
      type: "object",
      additionalProperties: false,
      required: ["version", "mode", "score", "nullable", "tags"],
      properties: {
        version: { type: "string", const: "1.0.0" },
        mode: { type: "string", enum: ["fast", "strict"] },
        score: { type: "integer", minimum: 0, maximum: 100 },
        nullable: { type: ["string", "null"] },
        code: { type: "string", pattern: "^[A-Z]{2}-[0-9]{3}$" },
        tags: { type: "array", minItems: 1, items: { type: "string" } },
      },
    };

    const validData = Object.freeze({
      version: "1.0.0",
      mode: "strict",
      score: 95,
      nullable: null,
      code: "FF-001",
      tags: Object.freeze(["alpha"]),
    });

    const ok = validateWithSchema(schema, validData);
    assert.equal(ok.valid, true);
    assert.deepEqual(ok.errors, []);

    const bad = validateWithSchema(schema, {
      version: "2.0.0",
      mode: "invalid",
      score: 105,
      nullable: 123,
      code: "bad",
      tags: [],
      extra: true,
    });
    assert.equal(bad.valid, false);
    const keywords = new Set(bad.errors.map((e) => e.keyword));
    assert.equal(keywords.has("const"), true);
    assert.equal(keywords.has("enum"), true);
    assert.equal(keywords.has("maximum"), true);
    assert.equal(keywords.has("type"), true);
    assert.equal(keywords.has("pattern"), true);
    assert.equal(keywords.has("minItems"), true);
    assert.equal(keywords.has("additionalProperties"), true);
  });

  it("explicitly rejects unsupported validation keywords with UNSUPPORTED_SCHEMA_KEYWORD", () => {
    for (const unsupported of [
      { oneOf: [{ type: "string" }] },
      { anyOf: [{ type: "string" }] },
      { allOf: [{ type: "object" }] },
      { $ref: "#/$defs/foo" },
      { type: "string", format: "email" },
      { type: "string", minLength: 1 },
      { type: "object", properties: { a: { maxLength: 5 } } },
    ]) {
      assert.throws(
        () => validateWithSchema(unsupported, {}),
        (err) => err instanceof SchemaDefinitionError && err.code === "UNSUPPORTED_SCHEMA_KEYWORD",
      );
    }
  });

  it("explicitly rejects invalid schema definitions with INVALID_SCHEMA_DEFINITION", () => {
    for (const malformed of [
      null,
      [],
      { type: "bogus" },
      { type: [] },
      { type: ["string", "string"] },
      { enum: [] },
      { required: [123] },
      { minItems: -1 },
      { minimum: Number.NaN },
      { pattern: "[unclosed" },
    ]) {
      assert.throws(
        () => validateWithSchema(malformed, {}),
        (err) => err instanceof SchemaDefinitionError && err.code === "INVALID_SCHEMA_DEFINITION",
      );
    }
  });

  it("distinguishes object vs array and enforces finite numbers and integers", () => {
    assert.equal(validateWithSchema({ type: "object" }, []).valid, false);
    assert.equal(validateWithSchema({ type: "array" }, {}).valid, false);
    assert.equal(validateWithSchema({ type: "number" }, Number.NaN).valid, false);
    assert.equal(validateWithSchema({ type: "number" }, Number.POSITIVE_INFINITY).valid, false);
    assert.equal(validateWithSchema({ type: "integer" }, 1.5).valid, false);
    assert.equal(validateWithSchema({ type: "number" }, 1.5).valid, true);
    assert.equal(validateWithSchema({ type: "integer" }, 2).valid, true);
  });

  it("bounds collected errors to maxErrors and supports crossFieldValidators", () => {
    const schema = { type: "array", items: { type: "integer" } };
    const manyInvalid = Array.from({ length: 100 }, (_, i) => `bad-${i}`);
    const bounded = validateWithSchema(schema, manyInvalid, { maxErrors: 5 });
    assert.equal(bounded.valid, false);
    assert.equal(bounded.errors.length, 5);

    const withHook = validateWithSchema(
      {
        type: "object",
        properties: { start: { type: "integer" }, end: { type: "integer" } },
      },
      { start: 10, end: 5 },
      {
        crossFieldValidators: [
          (d) =>
            d.start > d.end
              ? [{ instancePath: "/end", keyword: "crossField", message: "end must be >= start" }]
              : [],
        ],
      },
    );
    assert.equal(withHook.valid, false);
    assert.equal(withHook.errors[0].keyword, "crossField");
    assert.equal(withHook.errors[0].instancePath, "/end");
  });

  it("validates Envelope v1.1.0 schema and cross-field invariants", () => {
    const validInline = {
      schemaVersion: "1.1.0",
      command: "help",
      ok: true,
      exitCode: 0,
      durationMs: 1.25,
      offloaded: false,
      artifactPath: null,
      warnings: [],
      data: { version: "6.0.0-alpha.1" },
    };
    assert.equal(validateEnvelope(validInline).valid, true);

    const validOffloaded = {
      schemaVersion: "1.1.0",
      command: "verify",
      ok: true,
      exitCode: 0,
      durationMs: 12.5,
      offloaded: true,
      artifactPath: "/tmp/project/.formforge/artifacts/verify-123.json",
      warnings: ["large payload offloaded"],
      data: { summary: true, keyCount: 4 },
    };
    assert.equal(validateEnvelope(validOffloaded).valid, true);

    // Cross-field invariant violations
    assert.equal(validateEnvelope({ ...validInline, ok: true, exitCode: 1 }).valid, false);
    assert.equal(validateEnvelope({ ...validInline, ok: false, exitCode: 0 }).valid, false);
    assert.equal(validateEnvelope({ ...validInline, offloaded: false, artifactPath: "/tmp/x.json" }).valid, false);
    assert.equal(validateEnvelope({ ...validOffloaded, artifactPath: null }).valid, false);
    assert.equal(validateEnvelope({ ...validOffloaded, artifactPath: "   " }).valid, false);
    assert.equal(validateEnvelope({ ...validOffloaded, data: {} }).valid, false);

    // Schema violations
    assert.equal(validateEnvelope({ ...validInline, schemaVersion: "1.0.0" }).valid, false);
    assert.equal(validateEnvelope({ ...validInline, exitCode: 5, ok: false }).valid, false);
    assert.equal(validateEnvelope({ ...validInline, durationMs: -1 }).valid, false);
    assert.equal(validateEnvelope({ ...validInline, unexpected: true }).valid, false);
  });

  it("preserves legacy helper exports (listSchemaFiles, loadSchema, validateSchema, assertSchema)", () => {
    const files = listSchemaFiles();
    assert.equal(files.includes("tool-envelope.schema.json"), true);

    const envSchema = loadSchema("tool-envelope");
    assert.equal(envSchema.title, "FormforgeToolEnvelope");

    const sample = {
      schemaVersion: "1.1.0",
      command: "version",
      ok: true,
      exitCode: 0,
      durationMs: 0,
      offloaded: false,
      artifactPath: null,
      warnings: [],
      data: {},
    };
    assert.equal(validateSchema("tool-envelope", sample).valid, true);
    assert.deepEqual(assertSchema("tool-envelope", sample, "envelope"), sample);
    assert.throws(() => assertSchema("tool-envelope", { bad: true }, "envelope"), /Schema validation failed/);
  });
});
