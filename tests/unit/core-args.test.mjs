import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ArgParseError, parseArgs } from "../../skills/formforge/scripts/lib/core/args.mjs";

describe("core/args parseArgs", () => {
  it("parses --flag value and --flag=value including embedded equals", () => {
    const res = parseArgs(
      ["--name", "formforge", "--query=a=b=c", "--count", "42", "--ratio=0.75"],
      {
        options: {
          name: { type: "string", required: true },
          query: { type: "string" },
          count: { type: "number", integer: true, minimum: 1, maximum: 100 },
          ratio: { type: "number", minimum: 0, maximum: 1 },
        },
      },
    );

    assert.equal(res.options.name, "formforge");
    assert.equal(res.options.query, "a=b=c");
    assert.equal(res.options.count, 42);
    assert.equal(res.options.ratio, 0.75);
    assert.deepEqual(res.positionals, []);
    assert.deepEqual([...res.provided].sort(), ["count", "name", "query", "ratio"]);
  });

  it("handles boolean flags (--flag, --flag=true, --flag=false) without consuming next token", () => {
    const res = parseArgs(["--verbose", "--json=false", "doctor"], {
      options: {
        verbose: { type: "boolean", default: false },
        json: { type: "boolean", default: true },
        quiet: { type: "boolean", default: false },
      },
      positionals: { min: 1, max: 1, names: ["command"] },
    });

    assert.equal(res.options.verbose, true);
    assert.equal(res.options.json, false);
    assert.equal(res.options.quiet, false);
    assert.deepEqual(res.positionals, ["doctor"]);
    assert.equal(res.provided.has("verbose"), true);
    assert.equal(res.provided.has("json"), true);
    assert.equal(res.provided.has("quiet"), false);
  });

  it("rejects arbitrary string coercion for boolean flags", () => {
    for (const bad of ["1", "0", "yes", "no", "", "TRUE"]) {
      assert.throws(
        () => parseArgs([`--json=${bad}`], { options: { json: { type: "boolean" } } }),
        (err) => err instanceof ArgParseError && err.code === "BAD_ARGS" && err.exitCode === 2 && err.details.flag === "--json",
      );
    }
  });

  it("supports repeated flags (multiple: true) and defaults without mutating spec", () => {
    const defaultTags = ["base"];
    const res1 = parseArgs(["--tag", "alpha", "--tag=beta"], {
      options: {
        tag: { type: "string", multiple: true, default: defaultTags },
        extra: { type: "string", multiple: true },
      },
    });
    assert.deepEqual(res1.options.tag, ["alpha", "beta"]);
    assert.deepEqual(res1.options.extra, []);
    assert.deepEqual(defaultTags, ["base"]);

    const res2 = parseArgs([], {
      options: {
        tag: { type: "string", multiple: true, default: defaultTags },
      },
    });
    assert.deepEqual(res2.options.tag, ["base"]);
    assert.equal(res2.provided.has("tag"), false);
  });

  it("supports -- end-of-options delimiter", () => {
    const res = parseArgs(["--mode", "fast", "--", "--not-a-flag", "-x"], {
      options: {
        mode: { type: "enum", values: ["fast", "thorough"] },
      },
      positionals: { min: 0, max: 3 },
    });
    assert.equal(res.options.mode, "fast");
    assert.deepEqual(res.positionals, ["--not-a-flag", "-x"]);
  });

  it("supports negative numbers for number flags", () => {
    const res = parseArgs(["--offset", "-12", "--temp=-3.5"], {
      options: {
        offset: { type: "number", integer: true, minimum: -20, maximum: 20 },
        temp: { type: "number" },
      },
    });
    assert.equal(res.options.offset, -12);
    assert.equal(res.options.temp, -3.5);
  });

  it("rejects unknown long and short flags", () => {
    assert.throws(
      () => parseArgs(["--unknown"], { options: { known: { type: "boolean" } } }),
      (err) => err instanceof ArgParseError && err.code === "BAD_ARGS" && err.exitCode === 2,
    );
    assert.throws(
      () => parseArgs(["-x"], { options: { known: { type: "boolean" } } }),
      (err) => err instanceof ArgParseError && err.code === "BAD_ARGS" && err.exitCode === 2,
    );
  });

  it("rejects missing values for value-taking flags", () => {
    assert.throws(
      () => parseArgs(["--name"], { options: { name: { type: "string" } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--name",
    );
    assert.throws(
      () => parseArgs(["--name", "--other"], {
        options: { name: { type: "string" }, other: { type: "boolean" } },
      }),
      (err) => err instanceof ArgParseError && err.details.flag === "--name",
    );
  });

  it("rejects invalid, nonfinite, non-integer, and out-of-range numbers", () => {
    for (const raw of ["abc", "", "   ", "NaN", "Infinity", "-Infinity"]) {
      assert.throws(
        () => parseArgs([`--n=${raw}`], { options: { n: { type: "number" } } }),
        (err) => err instanceof ArgParseError && err.code === "BAD_ARGS" && err.exitCode === 2,
      );
    }
    assert.throws(
      () => parseArgs(["--n", "1.5"], { options: { n: { type: "number", integer: true } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--n",
    );
    assert.throws(
      () => parseArgs(["--n", "0"], { options: { n: { type: "number", minimum: 1 } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--n",
    );
    assert.throws(
      () => parseArgs(["--n", "11"], { options: { n: { type: "number", maximum: 10 } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--n",
    );
  });

  it("rejects invalid enum values", () => {
    assert.throws(
      () => parseArgs(["--format", "xml"], { options: { format: { type: "enum", values: ["json", "text"] } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--format",
    );
  });

  it("rejects undeclared duplicate flags", () => {
    assert.throws(
      () => parseArgs(["--name", "a", "--name", "b"], { options: { name: { type: "string" } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--name",
    );
  });

  it("rejects unexpected or insufficient positionals and missing required options", () => {
    assert.throws(
      () => parseArgs(["unexpected"], { options: {} }),
      (err) => err instanceof ArgParseError && err.code === "BAD_ARGS",
    );
    assert.throws(
      () => parseArgs([], { positionals: { min: 1, max: 2, names: ["target"] } }),
      (err) => err instanceof ArgParseError && err.message.includes("target"),
    );
    assert.throws(
      () => parseArgs(["a", "b", "c"], { positionals: { min: 1, max: 2 } }),
      (err) => err instanceof ArgParseError && err.code === "BAD_ARGS",
    );
    assert.throws(
      () => parseArgs([], { options: { project: { type: "string", required: true } } }),
      (err) => err instanceof ArgParseError && err.details.flag === "--project",
    );
  });
});
