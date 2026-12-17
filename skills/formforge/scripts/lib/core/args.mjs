/**
 * Strict, zero-dependency CLI argument parser for Formforge v6.0.0-alpha.1.
 *
 * Supports:
 * - --flag value
 * - --flag=value
 * - --boolean, --boolean=true, --boolean=false (no arbitrary string coercion)
 * - repeated flags (multiple: true)
 * - -- end-of-options delimiter
 * - positional argument bounds (min, max, names)
 * - types: string, number (finite, optional integer, minimum, maximum), boolean, enum (values)
 */

const VALID_OPTION_TYPES = new Set(["string", "number", "boolean", "enum"]);

export class ArgParseError extends Error {
  /**
   * @param {string} message
   * @param {{ flag?: string | null, expected?: unknown, received?: unknown }} [details]
   */
  constructor(message, details = {}) {
    super(message);
    this.name = "ArgParseError";
    this.code = "BAD_ARGS";
    this.exitCode = 2;
    this.details = {
      flag: details.flag ?? null,
      expected: details.expected ?? null,
      received: details.received ?? null,
    };
  }
}

/**
 * Validate and normalize an option definition map.
 * @param {Record<string, any>} rawOptions
 */
function normalizeOptionDefs(rawOptions) {
  if (rawOptions === undefined || rawOptions === null) {
    return {};
  }
  if (typeof rawOptions !== "object" || Array.isArray(rawOptions)) {
    throw new ArgParseError("Option spec must be a plain object", {
      flag: null,
      expected: "object",
      received: typeof rawOptions,
    });
  }

  const defs = {};
  for (const [name, def] of Object.entries(rawOptions)) {
    if (!def || typeof def !== "object" || Array.isArray(def)) {
      throw new ArgParseError(`Invalid option definition for --${name}`, {
        flag: `--${name}`,
        expected: "object",
        received: typeof def,
      });
    }
    const type = def.type ?? "string";
    if (!VALID_OPTION_TYPES.has(type)) {
      throw new ArgParseError(`Unsupported option type "${type}" for --${name}`, {
        flag: `--${name}`,
        expected: [...VALID_OPTION_TYPES].join(" | "),
        received: type,
      });
    }
    if (type === "enum" && (!Array.isArray(def.values) || def.values.length === 0)) {
      throw new ArgParseError(`Enum option --${name} must declare a non-empty values array`, {
        flag: `--${name}`,
        expected: "non-empty array",
        received: def.values,
      });
    }
    defs[name] = { ...def, type };
  }
  return defs;
}

/**
 * Coerce and validate a single option value.
 * @param {string} flagName
 * @param {any} def
 * @param {string} rawValue
 */
function parseOptionValue(flagName, def, rawValue) {
  const flag = `--${flagName}`;

  switch (def.type) {
    case "string": {
      if (typeof rawValue !== "string") {
        throw new ArgParseError(`Invalid string value for ${flag}`, {
          flag,
          expected: "string",
          received: rawValue,
        });
      }
      return rawValue;
    }

    case "boolean": {
      if (rawValue === "true") return true;
      if (rawValue === "false") return false;
      throw new ArgParseError(
        `Invalid boolean value for ${flag}: expected "true" or "false", received "${rawValue}"`,
        {
          flag,
          expected: "true | false",
          received: rawValue,
        },
      );
    }

    case "number": {
      if (typeof rawValue !== "string" || rawValue.trim() === "") {
        throw new ArgParseError(`Invalid number for ${flag}: received empty value`, {
          flag,
          expected: def.integer ? "finite integer" : "finite number",
          received: rawValue,
        });
      }
      const num = Number(rawValue);
      if (!Number.isFinite(num)) {
        throw new ArgParseError(`Invalid number for ${flag}: "${rawValue}" is not a finite number`, {
          flag,
          expected: def.integer ? "finite integer" : "finite number",
          received: rawValue,
        });
      }
      if (def.integer && !Number.isInteger(num)) {
        throw new ArgParseError(`Invalid integer for ${flag}: "${rawValue}" is not an integer`, {
          flag,
          expected: "integer",
          received: rawValue,
        });
      }
      if (typeof def.minimum === "number" && num < def.minimum) {
        throw new ArgParseError(`Value for ${flag} (${num}) is below minimum ${def.minimum}`, {
          flag,
          expected: `>= ${def.minimum}`,
          received: num,
        });
      }
      if (typeof def.maximum === "number" && num > def.maximum) {
        throw new ArgParseError(`Value for ${flag} (${num}) exceeds maximum ${def.maximum}`, {
          flag,
          expected: `<= ${def.maximum}`,
          received: num,
        });
      }
      return num;
    }

    case "enum": {
      if (!def.values.includes(rawValue)) {
        throw new ArgParseError(
          `Invalid value for ${flag}: "${rawValue}" (expected one of: ${def.values.join(", ")})`,
          {
            flag,
            expected: def.values,
            received: rawValue,
          },
        );
      }
      return rawValue;
    }

    default:
      throw new ArgParseError(`Unsupported option type "${def.type}" for ${flag}`, {
        flag,
        expected: [...VALID_OPTION_TYPES].join(" | "),
        received: def.type,
      });
  }
}

/**
 * Parse CLI arguments strictly against a specification.
 *
 * @param {string[]} argv
 * @param {{
 *   options?: Record<string, {
 *     type?: 'string' | 'number' | 'boolean' | 'enum',
 *     required?: boolean,
 *     default?: unknown,
 *     multiple?: boolean,
 *     integer?: boolean,
 *     minimum?: number,
 *     maximum?: number,
 *     values?: string[],
 *   }>,
 *   positionals?: {
 *     min?: number,
 *     max?: number,
 *     names?: string[],
 *   }
 * }} [spec]
 * @returns {{ options: Record<string, unknown>, positionals: string[], provided: Set<string> }}
 */
export function parseArgs(argv, spec = {}) {
  if (!Array.isArray(argv) || !argv.every((item) => typeof item === "string")) {
    throw new ArgParseError("argv must be an array of strings", {
      flag: null,
      expected: "string[]",
      received: typeof argv,
    });
  }

  const optionDefs = normalizeOptionDefs(spec?.options);
  const posSpec = spec?.positionals;
  const minPos = posSpec?.min ?? 0;
  const maxPos = posSpec !== undefined ? (posSpec.max ?? Infinity) : 0;

  /** @type {Record<string, unknown>} */
  const options = {};
  /** @type {string[]} */
  const positionals = [];
  /** @type {Set<string>} */
  const provided = new Set();

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === "--") {
      for (let j = i + 1; j < argv.length; j += 1) {
        positionals.push(argv[j]);
      }
      break;
    }

    if (token.startsWith("--")) {
      const eqIndex = token.indexOf("=");
      const hasInlineValue = eqIndex !== -1;
      const flagName = hasInlineValue ? token.slice(2, eqIndex) : token.slice(2);
      const inlineValue = hasInlineValue ? token.slice(eqIndex + 1) : undefined;

      if (!flagName || !Object.prototype.hasOwnProperty.call(optionDefs, flagName)) {
        throw new ArgParseError(`Unknown flag: --${flagName}`, {
          flag: `--${flagName}`,
          expected: Object.keys(optionDefs).map((k) => `--${k}`),
          received: token,
        });
      }

      const def = optionDefs[flagName];

      if (provided.has(flagName) && !def.multiple) {
        throw new ArgParseError(`Flag --${flagName} cannot be specified more than once`, {
          flag: `--${flagName}`,
          expected: "single occurrence",
          received: token,
        });
      }

      let parsedValue;

      if (def.type === "boolean") {
        if (hasInlineValue) {
          parsedValue = parseOptionValue(flagName, def, inlineValue);
        } else {
          parsedValue = true;
        }
      } else {
        let rawValue;
        if (hasInlineValue) {
          rawValue = inlineValue;
        } else {
          if (i + 1 >= argv.length) {
            throw new ArgParseError(`Missing value for flag --${flagName}`, {
              flag: `--${flagName}`,
              expected: def.type,
              received: null,
            });
          }
          const nextToken = argv[i + 1];
          if (nextToken === "--" || nextToken.startsWith("--")) {
            throw new ArgParseError(`Missing value for flag --${flagName} (got flag "${nextToken}")`, {
              flag: `--${flagName}`,
              expected: def.type,
              received: nextToken,
            });
          }
          rawValue = nextToken;
          i += 1;
        }
        parsedValue = parseOptionValue(flagName, def, rawValue);
      }

      if (def.multiple) {
        if (!provided.has(flagName)) {
          options[flagName] = [parsedValue];
        } else {
          /** @type {unknown[]} */ (options[flagName]).push(parsedValue);
        }
      } else {
        options[flagName] = parsedValue;
      }
      provided.add(flagName);
      continue;
    }

    if (token.startsWith("-") && token.length > 1) {
      throw new ArgParseError(`Unknown flag: ${token}`, {
        flag: token,
        expected: Object.keys(optionDefs).map((k) => `--${k}`),
        received: token,
      });
    }

    positionals.push(token);
  }

  // Apply defaults and enforce required options
  for (const [name, def] of Object.entries(optionDefs)) {
    if (!provided.has(name)) {
      if (def.required) {
        throw new ArgParseError(`Missing required flag: --${name}`, {
          flag: `--${name}`,
          expected: def.type,
          received: null,
        });
      }
      if (def.default !== undefined) {
        options[name] = Array.isArray(def.default) ? [...def.default] : def.default;
      } else if (def.multiple) {
        options[name] = [];
      } else if (def.type === "boolean") {
        options[name] = false;
      }
    }
  }

  // Enforce positional bounds
  if (positionals.length < minPos) {
    const missingName = posSpec?.names?.[positionals.length];
    const hint = missingName ? ` (${missingName})` : "";
    throw new ArgParseError(
      `Expected at least ${minPos} positional argument(s)${hint}, received ${positionals.length}`,
      {
        flag: null,
        expected: `>= ${minPos} positional(s)`,
        received: positionals.length,
      },
    );
  }

  if (positionals.length > maxPos) {
    throw new ArgParseError(
      `Unexpected positional argument "${positionals[maxPos]}" (maximum allowed: ${maxPos})`,
      {
        flag: null,
        expected: `<= ${maxPos} positional(s)`,
        received: positionals[maxPos],
      },
    );
  }

  return { options, positionals, provided };
}
