/**
 * Local BM25 retrieval engine, existing-project-first discovery, purpose-aware
 * hybrid filtering, and candidate deduplication for Formforge v6.0.0-alpha.3.
 *
 * - Node.js >=18.18.0 ESM only, zero third-party runtime dependencies.
 * - Deterministic tie-breaking by stable `id`.
 * - Explainable lexical scoring (explicitly NOT an aesthetic quality score).
 */
import fs from "node:fs";
import path from "node:path";
import { CATALOG_ROOT } from "../core/paths.mjs";
import { readJson } from "../core/io.mjs";
import { badArgs } from "../core/errors.mjs";
import { inspectProject } from "../route/project-inspector.mjs";

export const DEFAULT_BM25_PARAMS = Object.freeze({
  k1: 1.2,
  b: 0.75,
});

const LEXICAL_SCORE_NOTE = "Lexical relevance only; not an aesthetic quality score";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from",
  "has", "have", "in", "into", "is", "it", "its", "of", "on", "or", "that",
  "the", "their", "this", "to", "was", "were", "will", "with", "without",
  "use", "using", "used", "need", "want", "make", "build", "create",
]);

const PERMISSIVE_LICENSES = new Set([
  "MIT",
  "ISC",
  "APACHE-2.0",
  "BSD-2-CLAUSE",
  "BSD-3-CLAUSE",
  "CC0-1.0",
  "OFL-1.1",
  "UNLICENSE",
  "MIXED-OPEN-SOURCE",
]);

const REGISTER_SYNONYMS = Object.freeze({
  "editorial": ["editorial", "editorial-read", "publication", "magazine", "article", "prose"],
  "editorial-read": ["editorial", "editorial-read", "publication", "reading", "prose"],
  "operational": ["operational", "operational-dense", "dashboard", "console", "triage", "workspace", "dense"],
  "operational-dense": ["operational", "operational-dense", "dashboard", "console", "triage", "workspace", "dense"],
  "immersive": ["immersive", "expressive-showcase", "cinematic", "atmospheric", "showcase", "storytelling"],
  "expressive-showcase": ["immersive", "expressive-showcase", "cinematic", "expressive", "showcase"],
  "product-led": ["product-led", "persuasive-marketing", "transactional-commerce", "saas", "product", "commerce"],
  "persuasive-marketing": ["product-led", "persuasive-marketing", "marketing", "landing", "hero"],
  "transactional-commerce": ["product-led", "transactional-commerce", "commerce", "catalog", "pricing"],
  "documentation": ["documentation", "docs", "reference", "guide", "handbook", "api"],
});

/**
 * Lightweight deterministic suffix stemmer for English UI/design vocabulary.
 * @param {string} word
 * @returns {string}
 */
function lightStem(word) {
  if (word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ied") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ed") && word.length > 4 && !word.endsWith("eed")) return word.slice(0, -2);
  if (word.endsWith("es") && word.length > 4 && /(shes|ches|xes|zes|sses)$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.endsWith("s") && word.length > 3 && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) {
    return word.slice(0, -1);
  }
  return word;
}

/**
 * Tokenize arbitrary text into normalized lexical terms.
 * Splits camelCase, kebab-case, snake_case, and punctuation; strips wildcards and stopwords.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  if (typeof text !== "string" || text.trim().length === 0) {
    return [];
  }
  // Insert space on camelCase boundaries before lowercasing
  const expanded = text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase();

  const rawTokens = expanded.match(/[a-z0-9]+/g) || [];
  const tokens = [];
  for (const raw of rawTokens) {
    if (raw.length < 2) continue;
    if (STOP_WORDS.has(raw)) continue;
    const stemmed = lightStem(raw);
    if (stemmed.length >= 2 && !STOP_WORDS.has(stemmed)) {
      tokens.push(stemmed);
    }
  }
  return tokens;
}

function normalizeTag(tag) {
  if (typeof tag !== "string") return "";
  const trimmed = tag.trim().toLowerCase();
  if (!trimmed || trimmed === "*") return "";
  return trimmed;
}

function collectDocTags(doc) {
  const tags = new Set();
  for (const field of [doc.tags, doc.intentTags, doc.domainTags, doc.surfaceRegisters]) {
    if (!Array.isArray(field)) continue;
    for (const raw of field) {
      const cleaned = normalizeTag(raw);
      if (cleaned) tags.add(cleaned);
    }
  }
  return [...tags].sort();
}

function buildFieldText(doc) {
  const titleParts = [doc.id, doc.title, doc.name, doc.semanticRole, doc.family].filter(
    (v) => typeof v === "string" && v.trim().length > 0,
  );
  const tagParts = collectDocTags(doc);
  const bodyParts = [
    doc.summary,
    doc.problemSolved,
    doc.category,
    doc.density,
    doc.geometry,
    doc.motionClass,
    ...(Array.isArray(doc.whenAppropriate) ? doc.whenAppropriate : []),
    ...(Array.isArray(doc.adaptationGuidance) ? doc.adaptationGuidance : []),
    ...(Array.isArray(doc.frameworkSupport) ? doc.frameworkSupport : []),
    ...(doc.supportedDimensions && typeof doc.supportedDimensions === "object"
      ? Object.entries(doc.supportedDimensions).map(([k, v]) => `${k} ${v}`)
      : []),
  ].filter((v) => typeof v === "string" && v.trim().length > 0);

  return {
    titleText: titleParts.join(" "),
    tagText: tagParts.join(" "),
    bodyText: bodyParts.join(" "),
    tags: tagParts,
  };
}

/**
 * Create an in-memory multi-field BM25 index over an array of document objects.
 *
 * @param {Array<Record<string, any>>} documents
 * @param {{ k1?: number, b?: number, fieldWeights?: { title?: number, tags?: number, body?: number } }} [params]
 */
export function createBm25Index(documents = [], params = DEFAULT_BM25_PARAMS) {
  const k1 = typeof params?.k1 === "number" && Number.isFinite(params.k1) && params.k1 >= 0
    ? params.k1
    : DEFAULT_BM25_PARAMS.k1;
  const b = typeof params?.b === "number" && Number.isFinite(params.b) && params.b >= 0 && params.b <= 1
    ? params.b
    : DEFAULT_BM25_PARAMS.b;
  const weights = {
    title: params?.fieldWeights?.title ?? 2.4,
    tags: params?.fieldWeights?.tags ?? 2.0,
    body: params?.fieldWeights?.body ?? 1.0,
  };

  const indexedDocs = [];
  const docFreq = new Map();
  let totalWeightedLen = 0;

  for (const doc of documents) {
    if (!doc || typeof doc !== "object") continue;
    const { titleText, tagText, bodyText, tags } = buildFieldText(doc);
    const titleTokens = tokenize(titleText);
    const tagTokens = tokenize(tagText);
    const bodyTokens = tokenize(bodyText);

    const tf = new Map();
    const addTokens = (arr, weight) => {
      for (const tok of arr) {
        tf.set(tok, (tf.get(tok) || 0) + weight);
      }
    };
    addTokens(titleTokens, weights.title);
    addTokens(tagTokens, weights.tags);
    addTokens(bodyTokens, weights.body);

    const weightedLen =
      titleTokens.length * weights.title +
      tagTokens.length * weights.tags +
      bodyTokens.length * weights.body;
    totalWeightedLen += weightedLen;

    for (const term of tf.keys()) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }

    const tagTokenMap = new Map();
    for (const tag of tags) {
      for (const tok of tokenize(tag)) {
        if (!tagTokenMap.has(tok)) tagTokenMap.set(tok, new Set());
        tagTokenMap.get(tok).add(tag);
      }
    }

    indexedDocs.push({
      id: String(doc.id || ""),
      doc,
      tf,
      weightedLen,
      tags,
      tagTokenMap,
    });
  }

  const N = indexedDocs.length;
  const avgDocLen = N > 0 ? totalWeightedLen / N : 1;

  /**
   * Compute non-negative Lucene-style BM25 IDF.
   * @param {string} term
   * @returns {number}
   */
  function idf(term) {
    const df = docFreq.get(term) || 0;
    if (df === 0 || N === 0) return 0;
    return Math.log(1 + (N - df + 0.5) / (df + 0.5));
  }

  /**
   * Score all indexed documents against a query string.
   * @param {string} query
   * @param {{ limit?: number }} [opts]
   */
  function search(query, opts = {}) {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0 || N === 0) {
      return [];
    }

    const uniqueQueryTerms = [...new Set(queryTokens)];
    const scored = [];

    for (const entry of indexedDocs) {
      let score = 0;
      const matchedTerms = [];
      const matchedTagSet = new Set();

      for (const term of uniqueQueryTerms) {
        const freq = entry.tf.get(term) || 0;
        if (freq <= 0) continue;
        const termIdf = idf(term);
        const denom = freq + k1 * (1 - b + b * (entry.weightedLen / avgDocLen));
        score += termIdf * ((freq * (k1 + 1)) / denom);
        matchedTerms.push(term);

        const tagsForTerm = entry.tagTokenMap.get(term);
        if (tagsForTerm) {
          for (const t of tagsForTerm) matchedTagSet.add(t);
        }
      }

      if (score > 0) {
        scored.push({
          id: entry.id,
          doc: entry.doc,
          score: Math.round(score * 10000) / 10000,
          matchedTerms: matchedTerms.sort(),
          matchedTags: [...matchedTagSet].sort(),
        });
      }
    }

    scored.sort((a, bItem) => {
      if (bItem.score !== a.score) return bItem.score - a.score;
      return a.id.localeCompare(bItem.id);
    });

    const limit = typeof opts.limit === "number" && opts.limit > 0 ? Math.floor(opts.limit) : scored.length;
    return scored.slice(0, limit);
  }

  return {
    params: { k1, b },
    documentCount: N,
    avgDocLen,
    idf,
    search,
  };
}

let cachedCatalogItems = null;
let cachedCatalogIndex = null;

/**
 * Load all accepted local catalog items (legacy v5 index + v6 compositional patterns).
 * Cached in-memory for deterministic repeated queries.
 * @returns {Array<Record<string, any>>}
 */
function loadLocalCatalogDocuments() {
  if (cachedCatalogItems) {
    return cachedCatalogItems;
  }

  const docs = [];
  const seenIds = new Set();

  // 1. Load v6 compositional patterns from assets/catalog/patterns/**/pattern.json
  const patternsRoot = path.join(CATALOG_ROOT, "patterns");
  if (fs.existsSync(patternsRoot)) {
    const entries = fs.readdirSync(patternsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const patPath = path.join(patternsRoot, entry.name, "pattern.json");
      if (!fs.existsSync(patPath)) continue;
      const pat = readJson(patPath);
      if (pat && pat.id && !seenIds.has(pat.id)) {
        seenIds.add(pat.id);
        docs.push({
          ...pat,
          sourceTier: "local-catalog",
          sourceId: "formforge-local-catalog",
          canonicalUrl: pat.provenance?.sourceUrl
            ? `${pat.provenance.sourceUrl}#${pat.id}`
            : `formforge://catalog/patterns/${pat.id}`,
          license: pat.provenance?.license || "MIT",
          redistributable: true,
          _catalogPath: `patterns/${entry.name}/pattern.json`,
        });
      }
    }
  }

  // 2. Load legacy v5 catalog items from assets/catalog/index.json
  const indexPath = path.join(CATALOG_ROOT, "index.json");
  if (fs.existsSync(indexPath)) {
    const idx = readJson(indexPath);
    const rows = Array.isArray(idx?.items) ? idx.items : [];
    for (const row of rows) {
      if (!row || !row.id || seenIds.has(row.id)) continue;
      if (row.validationStatus && row.validationStatus !== "accepted") continue;
      seenIds.add(row.id);

      const cleanIntentTags = (row.intentTags || []).map(normalizeTag).filter(Boolean);
      const cleanDomainTags = (row.domainTags || []).map(normalizeTag).filter(Boolean);
      const mergedTags = [...new Set([...cleanIntentTags, ...cleanDomainTags])].sort();

      docs.push({
        id: row.id,
        title: row.id.replace(/^[a-z]+-/, "").replace(/-/g, " "),
        category: row.category,
        family: row.family,
        semanticRole: row.semanticRole,
        summary: row.summary || "",
        tags: mergedTags,
        intentTags: cleanIntentTags,
        domainTags: cleanDomainTags,
        density: row.density || null,
        geometry: row.geometry || null,
        paletteSupport: Array.isArray(row.paletteSupport) ? row.paletteSupport : [],
        motionClass: row.motionClass || null,
        frameworkSupport: Array.isArray(row.frameworkSupport) ? row.frameworkSupport : ["vanilla"],
        dependencies: Array.isArray(row.dependencies) ? row.dependencies : [],
        resourceCost: row.resourceCost || null,
        validationStatus: row.validationStatus || "accepted",
        sourceTier: "local-catalog",
        sourceId: "formforge-local-catalog",
        canonicalUrl: `formforge://catalog/${row.dir || row.id}`,
        license: "MIT",
        redistributable: true,
        _catalogPath: row.dir ? `${row.dir}/metadata.json` : null,
      });
    }
  }

  docs.sort((a, b) => a.id.localeCompare(b.id));
  cachedCatalogItems = docs;
  cachedCatalogIndex = createBm25Index(docs, DEFAULT_BM25_PARAMS);
  return cachedCatalogItems;
}

/**
 * Canonicalize a URL for deduplication (strip tracking params, trailing slashes, normalize host).
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
function canonicalizeUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) return null;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("formforge://")) {
    return trimmed.replace(/\/+$/, "").toLowerCase();
  }
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const pathname = u.pathname.replace(/\/+$/, "") || "/";
    const keptParams = [];
    for (const [k, v] of u.searchParams.entries()) {
      const lk = k.toLowerCase();
      if (lk.startsWith("utm_") || lk === "ref" || lk === "fbclid" || lk === "gclid") {
        continue;
      }
      keptParams.push([k, v]);
    }
    keptParams.sort(([a], [b]) => a.localeCompare(b));
    const search = keptParams.length > 0
      ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&")}`
      : "";
    return `https://${host}${pathname}${search}${u.hash || ""}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * Deduplicate equivalent discovery candidates by canonical URL or stable ID,
 * preserving distinct component variants and merging provenance from all equivalent sources.
 *
 * @param {Array<Record<string, any>>} candidates
 * @returns {Array<Record<string, any>>}
 */
export function deduplicateCandidates(candidates = []) {
  if (!Array.isArray(candidates)) return [];

  const mergedMap = new Map();
  const order = [];

  for (const item of candidates) {
    if (!item || typeof item !== "object") continue;

    const canonUrl = canonicalizeUrl(item.canonicalUrl || item.url);
    const variantKey =
      typeof item.variant === "string" && item.variant.trim()
        ? item.variant.trim().toLowerCase()
        : typeof item.variantId === "string" && item.variantId.trim()
          ? item.variantId.trim().toLowerCase()
          : "";
    const baseKey = canonUrl ? `url:${canonUrl}` : `id:${String(item.id || "").toLowerCase()}`;
    const dedupKey = variantKey ? `${baseKey}::variant:${variantKey}` : baseKey;

    const provenanceEntry = {
      sourceId: item.sourceId || item.source?.sourceId || "unknown",
      id: item.id || null,
      url: item.canonicalUrl || item.url || null,
      license: item.license || item.source?.license || null,
    };

    if (!mergedMap.has(dedupKey)) {
      const cloned = {
        ...item,
        canonicalUrl: canonUrl || item.canonicalUrl || item.url || null,
        provenanceSources: Array.isArray(item.provenanceSources)
          ? [...item.provenanceSources]
          : [provenanceEntry],
      };
      mergedMap.set(dedupKey, cloned);
      order.push(dedupKey);
    } else {
      const existing = mergedMap.get(dedupKey);
      const existingKeys = new Set(
        existing.provenanceSources.map((p) => `${p.sourceId}|${p.id}|${p.url}`),
      );
      const incomingList = Array.isArray(item.provenanceSources)
        ? item.provenanceSources
        : [provenanceEntry];
      for (const p of incomingList) {
        const pk = `${p.sourceId}|${p.id}|${p.url}`;
        if (!existingKeys.has(pk)) {
          existing.provenanceSources.push(p);
          existingKeys.add(pk);
        }
      }
      // Keep higher lexical score if merging scored records
      const curScore = existing.ranking?.lexicalScore ?? 0;
      const newScore = item.ranking?.lexicalScore ?? 0;
      if (newScore > curScore && item.ranking) {
        existing.ranking = { ...item.ranking };
      }
    }
  }

  return order.map((key) => mergedMap.get(key));
}

function isFrameworkCompatible(itemFrameworks, requestedFramework) {
  if (!requestedFramework) return true;
  const req = String(requestedFramework).trim().toLowerCase();
  if (!req) return true;
  const supported = (Array.isArray(itemFrameworks) ? itemFrameworks : []).map((f) =>
    String(f).trim().toLowerCase(),
  );
  if (supported.includes(req)) return true;
  if (req === "nextjs" && supported.includes("react")) return true;
  if (req === "nuxt" && supported.includes("vue")) return true;
  if (req === "sveltekit" && supported.includes("svelte")) return true;
  if (req === "plain-html" && supported.includes("vanilla")) return true;
  return false;
}

function isLicenseEligibleForReuse(item) {
  if (item.redistributable === false) return false;
  const raw = String(item.license || item.provenance?.license || "").trim().toUpperCase();
  if (!raw) return false;
  return PERMISSIVE_LICENSES.has(raw);
}

function matchesSurfaceRegister(item, mode) {
  if (!mode) return false;
  const normMode = String(mode).trim().toLowerCase();
  const synonyms = REGISTER_SYNONYMS[normMode] || [normMode];
  const itemText = [
    ...(Array.isArray(item.surfaceRegisters) ? item.surfaceRegisters : []),
    ...(Array.isArray(item.tags) ? item.tags : []),
    ...(Array.isArray(item.intentTags) ? item.intentTags : []),
    item.summary || "",
    item.family || "",
  ]
    .join(" ")
    .toLowerCase();
  return synonyms.some((syn) => itemText.includes(syn));
}

/**
 * Inspect existing project components and score matches against query tokens.
 * @param {string} projectDir
 * @param {string} query
 */
function findMatchingProjectComponents(projectDir, query) {
  const inspection = inspectProject(projectDir);
  if (!inspection.exists) {
    return { inspection, projectMatches: [] };
  }

  const queryTokens = [...new Set(tokenize(query))];
  if (queryTokens.length === 0 || !Array.isArray(inspection.components) || inspection.components.length === 0) {
    return { inspection, projectMatches: [] };
  }

  const componentDocs = inspection.components.map((comp) => ({
    id: `project:${comp.relativePath}`,
    title: comp.name,
    category: comp.category || "component",
    summary: `Existing project component ${comp.name} at ${comp.relativePath} (${comp.framework})`,
    tags: [comp.category, comp.framework, ...(comp.exports || []), ...(comp.primitiveDeps || [])].filter(Boolean),
    _component: comp,
  }));

  const projIndex = createBm25Index(componentDocs, DEFAULT_BM25_PARAMS);
  const hits = projIndex.search(query, { limit: 10 });

  const projectMatches = hits.map((hit) => {
    const comp = hit.doc._component;
    const primitives = Array.isArray(comp.primitiveDeps) && comp.primitiveDeps.length > 0
      ? ` built on ${comp.primitiveDeps.join(", ")}`
      : "";
    return {
      id: hit.id,
      title: comp.name,
      category: comp.category || "component",
      sourceTier: "project",
      sourceId: "project-local",
      isProjectComponent: true,
      location: comp.relativePath,
      frameworkSupport: comp.framework && comp.framework !== "unknown" ? [comp.framework] : [],
      capabilities: {
        exports: comp.exports || [],
        category: comp.category || "component",
        framework: comp.framework || "unknown",
        primitiveDeps: comp.primitiveDeps || [],
      },
      adaptationAdvice: `Extend or compose existing project component "${comp.name}" at ${comp.relativePath}${primitives} before introducing a new external library.`,
      ranking: {
        lexicalScore: hit.score,
        matchedTerms: hit.matchedTerms,
        matchedTags: hit.matchedTags,
        compatibilitySignals: [
          "existing-project-component",
          ...(comp.framework && comp.framework !== "unknown" ? [`framework:${comp.framework}`] : []),
        ],
        warnings: [],
        note: LEXICAL_SCORE_NOTE,
      },
    };
  });

  return { inspection, projectMatches };
}

/**
 * Search the local Formforge catalog with existing-project-first retrieval,
 * purpose-aware hybrid filtering, and explainable BM25 ranking.
 *
 * @param {{
 *   query: string,
 *   projectDir?: string | null,
 *   mode?: string | null,
 *   purpose?: string | null,
 *   framework?: string | null,
 *   category?: string | null,
 *   limit?: number,
 *   excludeDependencies?: string[],
 * }} params
 */
export function searchLocalCatalog({
  query,
  projectDir = null,
  mode = null,
  purpose = "DESIGN_PRINCIPLE",
  framework = null,
  category = null,
  limit = 10,
  excludeDependencies = [],
} = {}) {
  if (typeof query !== "string" || query.trim().length === 0) {
    throw badArgs("Search query must be a non-empty string", { field: "query" });
  }

  const normalizedPurpose = String(purpose || "DESIGN_PRINCIPLE").trim().toUpperCase();
  const normalizedLimit = Number.isInteger(limit) && limit > 0 ? limit : 10;
  const excludedSet = new Set(
    (Array.isArray(excludeDependencies) ? excludeDependencies : [])
      .map((d) => String(d).trim().toLowerCase())
      .filter(Boolean),
  );

  // 1. Existing-project-first retrieval
  let projectMatches = [];
  let projectContext = null;
  if (projectDir) {
    const proj = findMatchingProjectComponents(projectDir, query);
    projectMatches = proj.projectMatches;
    projectContext = {
      exists: proj.inspection.exists,
      projectRoot: proj.inspection.projectRoot,
      frameworks: (proj.inspection.frameworks || []).map((f) => f.id),
      componentLibraries: (proj.inspection.componentLibraries || []).map((l) => l.id),
      totalComponentsInspected: (proj.inspection.components || []).length,
      matchedProjectComponents: projectMatches.length,
    };
  }

  // 2. Local catalog BM25 retrieval
  loadLocalCatalogDocuments();
  const rawHits = cachedCatalogIndex.search(query, { limit: 250 });

  const catalogResults = [];
  let filteredByFramework = 0;
  let filteredByLicense = 0;
  let filteredByDependency = 0;
  let filteredByCategory = 0;

  for (const hit of rawHits) {
    const item = hit.doc;

    // Hard constraint: category
    if (category && item.category !== category) {
      filteredByCategory += 1;
      continue;
    }

    // Hard constraint: excluded dependencies
    if (excludedSet.size > 0 && Array.isArray(item.dependencies)) {
      const hasExcluded = item.dependencies.some((d) => excludedSet.has(String(d).toLowerCase()));
      if (hasExcluded) {
        filteredByDependency += 1;
        continue;
      }
    }

    // Hard constraint: license eligibility for CODE_REUSE / ASSET_REUSE
    if (
      (normalizedPurpose === "CODE_REUSE" || normalizedPurpose === "ASSET_REUSE") &&
      !isLicenseEligibleForReuse(item)
    ) {
      filteredByLicense += 1;
      continue;
    }

    // Hard constraint: framework compatibility ONLY for CODE_REUSE
    const frameworkMatches = isFrameworkCompatible(item.frameworkSupport, framework);
    if (normalizedPurpose === "CODE_REUSE" && framework && !frameworkMatches) {
      filteredByFramework += 1;
      continue;
    }

    const compatibilitySignals = [];
    const warnings = [];

    if (framework) {
      if (frameworkMatches) {
        compatibilitySignals.push(`framework-compatible:${framework}`);
      } else {
        warnings.push(
          `Cross-framework reference (${(item.frameworkSupport || []).join(", ") || "unspecified"} vs requested ${framework}); retained because purpose is ${normalizedPurpose}.`,
        );
      }
    }

    // Advisory signal: surface register alignment
    let advisoryBoost = 0;
    if (mode) {
      if (matchesSurfaceRegister(item, mode)) {
        compatibilitySignals.push(`register-match:${mode}`);
        advisoryBoost += 0.25;
      } else {
        warnings.push(`Surface register "${mode}" is not explicitly listed on this item.`);
      }
    }

    if (item.category === "patterns") {
      compatibilitySignals.push("compositional-pattern");
    }

    catalogResults.push({
      id: item.id,
      title: item.title || item.id,
      category: item.category,
      family: item.family,
      summary: item.summary,
      sourceTier: "local-catalog",
      sourceId: item.sourceId || "formforge-local-catalog",
      canonicalUrl: item.canonicalUrl || null,
      license: item.license || "MIT",
      frameworkSupport: item.frameworkSupport || [],
      surfaceRegisters: item.surfaceRegisters || [],
      tags: item.tags || [],
      ...(item.problemSolved ? { problemSolved: item.problemSolved } : {}),
      ...(item.whenAppropriate ? { whenAppropriate: item.whenAppropriate } : {}),
      ...(item.whenInappropriate ? { whenInappropriate: item.whenInappropriate } : {}),
      ...(item.adaptationGuidance ? { adaptationGuidance: item.adaptationGuidance } : {}),
      ...(item.supportedDimensions ? { supportedDimensions: item.supportedDimensions } : {}),
      ranking: {
        lexicalScore: hit.score,
        matchedTerms: hit.matchedTerms,
        matchedTags: hit.matchedTags,
        compatibilitySignals,
        warnings,
        note: LEXICAL_SCORE_NOTE,
      },
      _sortScore: Math.round((hit.score + advisoryBoost) * 10000) / 10000,
    });
  }

  catalogResults.sort((a, b) => {
    if (b._sortScore !== a._sortScore) return b._sortScore - a._sortScore;
    return a.id.localeCompare(b.id);
  });

  const cleanCatalogResults = catalogResults.map(({ _sortScore, ...rest }) => rest);
  const combined = deduplicateCandidates([...projectMatches, ...cleanCatalogResults]).slice(
    0,
    normalizedLimit,
  );

  return {
    query,
    purpose: normalizedPurpose,
    mode: mode || null,
    framework: framework || null,
    category: category || null,
    projectContext,
    projectMatches,
    totalCatalogMatches: cleanCatalogResults.length,
    filteredCounts: {
      framework: filteredByFramework,
      license: filteredByLicense,
      dependency: filteredByDependency,
      category: filteredByCategory,
    },
    results: combined,
  };
}

/**
 * List local catalog items with optional category, register mode, purpose, and limit filters.
 *
 * @param {{ category?: string | null, mode?: string | null, purpose?: string | null, limit?: number }} [opts]
 */
export function listLocalCatalog({
  category = null,
  mode = null,
  purpose = null,
  limit = 50,
} = {}) {
  const all = loadLocalCatalogDocuments();
  let filtered = all;

  if (category) {
    filtered = filtered.filter((item) => item.category === category);
  }
  if (mode) {
    filtered = filtered.filter((item) => matchesSurfaceRegister(item, mode));
  }
  if (purpose) {
    const normPurpose = String(purpose).trim().toUpperCase();
    if (normPurpose === "CODE_REUSE" || normPurpose === "ASSET_REUSE") {
      filtered = filtered.filter((item) => isLicenseEligibleForReuse(item));
    }
  }

  const maxItems = Number.isInteger(limit) && limit > 0 ? limit : 50;
  const items = filtered.slice(0, maxItems).map((item) => ({
    id: item.id,
    title: item.title || item.id,
    category: item.category,
    family: item.family,
    summary: item.summary,
    tags: item.tags || [],
    surfaceRegisters: item.surfaceRegisters || [],
    frameworkSupport: item.frameworkSupport || [],
    license: item.license || "MIT",
  }));

  return {
    totalAvailable: all.length,
    totalMatched: filtered.length,
    returned: items.length,
    items,
  };
}

/**
 * Retrieve a single local catalog item or compositional pattern by exact ID.
 *
 * @param {string} id
 */
export function getLocalCatalogItem(id) {
  if (typeof id !== "string" || id.trim().length === 0) {
    throw badArgs("Catalog item ID must be a non-empty string", { flag: "--id" });
  }
  const all = loadLocalCatalogDocuments();
  const found = all.find((item) => item.id === id.trim());
  if (!found) {
    return null;
  }
  // Enrich with full metadata.json if it is a legacy catalog item
  if (found._catalogPath && found._catalogPath.endsWith("metadata.json")) {
    const absPath = path.join(CATALOG_ROOT, found._catalogPath);
    if (fs.existsSync(absPath)) {
      const fullMeta = readJson(absPath);
      return {
        ...found,
        metadata: fullMeta,
      };
    }
  }
  return { ...found };
}
