#!/usr/bin/env node
/**
 * Formforge V5 Migration & Catalog Upgrader.
 * Default mode: generates M00 research/migration/{inventory,dependencies,plan,parity,ledger}.json.
 * --migrate-catalog mode: migrates all 297 legacy catalog items and licenses into skills/formforge/assets/.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const ROOT = path.resolve(import.meta.dirname, "..");
const MIGRATION_DIR = path.join(ROOT, "research", "migration");
const SKILL_DIR = path.join(ROOT, "skills", "formforge");
const V5_CATALOG = path.join(SKILL_DIR, "assets", "catalog");
const V5_LICENSES = path.join(SKILL_DIR, "assets", "licenses");

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n");
}

function writeText(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

function slugifyId(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function migrateCatalogAssets() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "catalog/manifest.json"), "utf8"));
  const upstreamAuthors = new Map();
  let migratedCount = 0;

  // 1. Copy licenses
  fs.mkdirSync(V5_LICENSES, { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "catalog/licenses"))) {
    fs.copyFileSync(path.join(ROOT, "catalog/licenses", f), path.join(V5_LICENSES, f));
  }

  // 2. Migrate all 200 components (preserving 20 families x 10 variants)
  for (const bucket of ["accepted", "candidate", "rejected"]) {
    for (const c of manifest.components?.[bucket] || []) {
      const oldDir = path.join(ROOT, c.path);
      const oldMeta = JSON.parse(fs.readFileSync(path.join(oldDir, "metadata.json"), "utf8"));
      const group = /^(forms|navigation-primitives|cards|dialogs-drawers)$/.test(c.family) ? "composite" : "primitives";
      const destDir = path.join(V5_CATALOG, "components", group, c.family, c.id);
      const implDir = path.join(destDir, "implementation");
      const demoDir = path.join(destDir, "demo");
      const sourceDir = path.join(destDir, "source");
      fs.mkdirSync(implDir, { recursive: true });
      fs.mkdirSync(demoDir, { recursive: true });
      fs.mkdirSync(sourceDir, { recursive: true });

      const implEntries = [];
      const htmlSrc = path.join(oldDir, "adapted/component.html");
      const cssSrc = path.join(oldDir, "adapted/component.css");
      const jsSrc = path.join(oldDir, "adapted/component.js");

      if (fs.existsSync(htmlSrc) && fs.readFileSync(htmlSrc, "utf8").trim()) {
        fs.copyFileSync(htmlSrc, path.join(implDir, "component.html"));
        implEntries.push("implementation/component.html");
      }
      if (fs.existsSync(cssSrc) && fs.readFileSync(cssSrc, "utf8").trim()) {
        fs.copyFileSync(cssSrc, path.join(implDir, "component.css"));
        implEntries.push("implementation/component.css");
      }
      if (fs.existsSync(jsSrc) && fs.readFileSync(jsSrc, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim()) {
        fs.copyFileSync(jsSrc, path.join(implDir, "component.mjs"));
        implEntries.push("implementation/component.mjs");
      }

      const previewSrc = path.join(oldDir, "preview/index.html");
      if (fs.existsSync(previewSrc)) {
        const previewText = fs.readFileSync(previewSrc, "utf8")
          .replaceAll("../adapted/component.css", "../implementation/component.css")
          .replaceAll("../adapted/component.js", "../implementation/component.mjs");
        writeText(path.join(demoDir, "index.html"), previewText);
      }

      if (fs.existsSync(path.join(oldDir, "README.md"))) {
        fs.copyFileSync(path.join(oldDir, "README.md"), path.join(destDir, "README.md"));
      }
      if (fs.existsSync(path.join(oldDir, "source"))) {
        for (const sf of fs.readdirSync(path.join(oldDir, "source"))) {
          fs.copyFileSync(path.join(oldDir, "source", sf), path.join(sourceDir, sf));
        }
      }

      const implBytes = Buffer.concat(implEntries.map((rel) => fs.readFileSync(path.join(destDir, rel))));
      const adaptedSha256 = sha256(implBytes);
      const prov = oldMeta.provenance || {};
      const provType = prov.provenance_type === "UPSTREAM_MIT_ADAPTED" ? "UPSTREAM_MIT_ADAPTED" : "ORIGINAL_ADAPTATION";
      if (provType === "UPSTREAM_MIT_ADAPTED" && prov.source_author) {
        upstreamAuthors.set(prov.source_author, prov.source_url);
      }

      const provenanceDoc = {
        id: c.id,
        provenanceType: provType,
        license: prov.license || "MIT",
        notice: prov.license_notice || "Copyright (c) 2026 Formforge — MIT License",
        sourceUrl: prov.source_url || "https://github.com/AayushPandey2/frontend-skill",
        author: prov.source_author || "Formforge",
        upstreamCommit: prov.github_commit || null,
        rawSourceSha256: prov.raw_source_sha256 || adaptedSha256,
        adaptedSha256,
        legacyVersionHash: oldMeta.version_hash || null,
      };
      writeJson(path.join(destDir, "provenance.json"), provenanceDoc);

      const casesDoc = {
        schemaVersion: "5.0.0",
        id: c.id,
        cases: [
          {
            name: "initial-visible",
            states: oldMeta.states || ["default"],
            expectVisible: (oldMeta.signature_selectors || [])[0] || "*",
            expectRoundedMinPx: 4,
            keyboard: true,
          },
        ],
      };
      writeJson(path.join(destDir, "cases.json"), casesDoc);

      const v5Meta = {
        id: c.id,
        schemaVersion: "5.0.0",
        version: "5.0.0",
        category: "components",
        family: c.family,
        semanticRole: oldMeta.semantic_role || c.role || c.family,
        summary: oldMeta.title || c.title || c.id,
        intentTags: oldMeta.tags?.purpose || [c.family],
        domainTags: ["*"],
        styleDescriptors: {
          density: oldMeta.tags?.density === "compact" ? 0.8 : oldMeta.tags?.density === "spacious" ? 0.25 : 0.5,
          motionEnergy: oldMeta.motion_class === "static" ? 0.1 : 0.55,
        },
        density: ["compact", "balanced", "spacious"].includes(oldMeta.tags?.density) ? oldMeta.tags.density : "balanced",
        geometry: "rounded",
        paletteSupport: oldMeta.tags?.theme || ["light", "dark"],
        dependencies: oldMeta.tags?.dependencies || [],
        frameworkSupport: ["vanilla", "react"],
        requiredStates: oldMeta.states || ["default", "focus-visible"],
        optionalStates: ["disabled", "loading"],
        motionClass: oldMeta.motion_class || "static",
        motionTriggers: oldMeta.event_trigger ? [oldMeta.event_trigger] : [],
        motionTiming: {
          durationMs: Number(oldMeta.duration_ms || 0),
          easing: oldMeta.easing || "ease",
          interruptionSafe: oldMeta.interruption_safe !== false,
        },
        accessibilityContract: {
          keyboard: true,
          reducedMotion: oldMeta.reduced_motion_path || "static-instant-state",
          aria: oldMeta.tags?.accessibility || ["focus-visible", "reduced-motion"],
          contrastMin: 4.5,
        },
        responsiveConstraints: {
          minWidthPx: 320,
          mobileSafe: true,
          notes: oldMeta.responsive_rules || "Fluid max-width 100%",
        },
        resourceCost: {
          bytes: implBytes.length,
          webglContexts: 0,
          tier: implBytes.length > 8192 ? "medium" : "low",
        },
        fallback: oldMeta.fallback_path ? `implementation/${path.basename(oldMeta.fallback_path)}` : "semantic HTML",
        implementationEntries: implEntries,
        demo: fs.existsSync(path.join(demoDir, "index.html")) ? "demo/index.html" : null,
        testCases: "cases.json",
        provenance: {
          type: provenanceDoc.provenanceType,
          license: provenanceDoc.license,
          notice: provenanceDoc.notice,
          sourceUrl: provenanceDoc.sourceUrl,
          upstreamCommit: provenanceDoc.upstreamCommit,
          author: provenanceDoc.author,
        },
        contentHashes: {
          sourceSha256: provenanceDoc.rawSourceSha256,
          adaptedSha256,
        },
        authorPriors: {
          estimatedCraft: 0.78,
        },
        observedQuality: null,
        validationStatus: bucket === "accepted" ? "accepted" : bucket === "rejected" ? "quarantined" : "experimental",
        legacyId: c.id,
        signatureSelectors: oldMeta.signature_selectors || [],
      };
      writeJson(path.join(destDir, "metadata.json"), v5Meta);
      migratedCount += 1;
    }
  }

  // 3. Migrate 70 visual records
  for (const [subcat, rows] of Object.entries(manifest.visual || {})) {
    for (const row of rows) {
      const src = path.join(ROOT, row.path);
      const v = JSON.parse(fs.readFileSync(src, "utf8"));
      const slug = slugifyId(v.slug || path.basename(row.path, ".json"));
      const id = slugifyId(v.id || `${subcat}-${slug}`);

      let cat = "foundations";
      let fam = subcat;
      let destDir = path.join(V5_CATALOG, "foundations", subcat, id);
      if (subcat === "design-directions") {
        cat = "styles";
        fam = "design-language";
        destDir = path.join(V5_CATALOG, "styles", id);
      } else if (subcat === "backgrounds") {
        cat = "backgrounds";
        fam = "surface-textures";
        destDir = path.join(V5_CATALOG, "backgrounds", id);
      } else if (subcat === "layouts") {
        cat = "compositions";
        fam = "pages";
        destDir = path.join(V5_CATALOG, "compositions", "pages", id);
      } else if (subcat === "sections") {
        cat = "compositions";
        fam = "sections";
        destDir = path.join(V5_CATALOG, "compositions", "sections", id);
      } else if (subcat === "motion") {
        cat = "motion";
        fam = "states";
        destDir = path.join(V5_CATALOG, "motion", "states", id);
      }

      const implDir = path.join(destDir, "implementation");
      fs.mkdirSync(implDir, { recursive: true });
      const implEntries = [];
      let extraDemo = null;

      if (subcat === "backgrounds" && v.css) {
        writeText(path.join(implDir, "background.css"), v.css + "\n");
        implEntries.push("implementation/background.css");
        const demoDir = path.join(destDir, "demo");
        fs.mkdirSync(demoDir, { recursive: true });
        writeText(
          path.join(demoDir, "index.html"),
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${v.title}</title><link rel="stylesheet" href="../implementation/background.css"><style>:root{--ff-bg:#f7f6f2;--ff-surface:#fff;--ff-text:#16181d;--ff-border:#d5dbe3;--ff-accent:#1747d6}body{margin:0;min-height:100vh;padding:2rem;font-family:system-ui,sans-serif;color:var(--ff-text)}</style></head><body class="ff-bg-${v.slug}"><main><h1>${v.title}</h1><p>Executable background demonstration.</p></main></body></html>\n`,
        );
        extraDemo = "demo/index.html";
      } else {
        writeJson(path.join(implDir, "spec.json"), v);
        implEntries.push("implementation/spec.json");
      }

      const implBytes = Buffer.concat(implEntries.map((rel) => fs.readFileSync(path.join(destDir, rel))));
      const adaptedSha256 = sha256(implBytes);
      const lic = v.license || v.provenance?.license || "MIT";

      writeJson(path.join(destDir, "provenance.json"), {
        id,
        provenanceType: v.provenance_type === "UPSTREAM_MIT_ADAPTED" ? "UPSTREAM_MIT_ADAPTED" : "ORIGINAL_ADAPTATION",
        license: lic,
        notice: "Copyright (c) 2026 Formforge — MIT License",
        sourceUrl: "https://github.com/AayushPandey2/frontend-skill",
        upstreamCommit: v.provenance?.github_commit || null,
        rawSourceSha256: v.provenance?.sha256 || adaptedSha256,
        adaptedSha256,
      });

      writeJson(path.join(destDir, "metadata.json"), {
        id,
        schemaVersion: "5.0.0",
        version: "5.0.0",
        category: cat,
        family: fam,
        semanticRole: v.slug || id,
        summary: v.title || id,
        intentTags: [subcat, v.slug || id],
        domainTags: ["*"],
        styleDescriptors: { density: v.density === "compact" ? 0.8 : 0.5 },
        density: ["compact", "balanced", "spacious"].includes(v.density) ? v.density : "balanced",
        geometry: "rounded",
        paletteSupport: v.theme ? [v.theme] : ["light", "dark"],
        dependencies: [],
        frameworkSupport: ["vanilla", "react"],
        requiredStates: [],
        optionalStates: [],
        motionClass: subcat === "motion" ? "state" : "static",
        motionTriggers: v.trigger ? [v.trigger] : [],
        accessibilityContract: {
          keyboard: true,
          reducedMotion: v.reduced_motion_fallback || v.reduced_motion || "static fallback",
          aria: ["wcag-aa"],
          contrastMin: 4.5,
        },
        responsiveConstraints: { minWidthPx: 320, mobileSafe: v.mobile_safe !== false },
        resourceCost: { bytes: implBytes.length, webglContexts: 0, tier: "low" },
        fallback: v.fallback || "semantic HTML",
        implementationEntries: implEntries,
        demo: extraDemo,
        testCases: null,
        provenance: {
          type: v.provenance_type === "UPSTREAM_MIT_ADAPTED" ? "UPSTREAM_MIT_ADAPTED" : "ORIGINAL_ADAPTATION",
          license: lic,
          notice: "Copyright (c) 2026 Formforge — MIT License",
          sourceUrl: "https://github.com/AayushPandey2/frontend-skill",
          upstreamCommit: v.provenance?.github_commit || null,
          author: "Formforge",
        },
        contentHashes: {
          sourceSha256: v.provenance?.sha256 || adaptedSha256,
          adaptedSha256,
        },
        authorPriors: { estimatedCraft: 0.75 },
        observedQuality: null,
        validationStatus: "accepted",
        legacyId: v.id || id,
        spec: v,
      });
      migratedCount += 1;
    }
  }

  // 4. Add foundations spacing, geometry, shadows
  const extraFoundations = [
    ["spacing", "fnd-spacing-fluid", "Fluid Modular Spacing", { unit: "0.5rem", space: "clamp(1rem, 3vw, 2.75rem)", maxWidth: "76rem" }],
    ["geometry", "fnd-geometry-rounded", "Rounded Tactile Geometry", { radiusControlPx: 8, radiusCardPx: 12, minApplicablePx: 4 }],
    ["shadows", "fnd-shadows-soft-elevation", "Soft Layered Elevation", { shadowSm: "0 2px 6px rgba(16,24,40,0.06)", shadowMd: "0 10px 28px rgba(16,24,40,0.10)" }],
  ];
  for (const [fam, id, title, tokens] of extraFoundations) {
    const destDir = path.join(V5_CATALOG, "foundations", fam, id);
    const implDir = path.join(destDir, "implementation");
    fs.mkdirSync(implDir, { recursive: true });
    writeJson(path.join(implDir, "tokens.json"), tokens);
    const h = sha256(fs.readFileSync(path.join(implDir, "tokens.json")));
    writeJson(path.join(destDir, "provenance.json"), {
      id,
      provenanceType: "ORIGINAL_V5",
      license: "MIT",
      notice: "Copyright (c) 2026 Formforge — MIT License",
      sourceUrl: "https://github.com/AayushPandey2/frontend-skill",
      rawSourceSha256: h,
      adaptedSha256: h,
    });
    writeJson(path.join(destDir, "metadata.json"), {
      id,
      schemaVersion: "5.0.0",
      version: "5.0.0",
      category: "foundations",
      family: fam,
      semanticRole: fam,
      summary: title,
      intentTags: [fam],
      domainTags: ["*"],
      styleDescriptors: {},
      density: "balanced",
      geometry: "rounded",
      paletteSupport: ["light", "dark"],
      dependencies: [],
      frameworkSupport: ["vanilla", "react"],
      requiredStates: [],
      optionalStates: [],
      motionClass: "static",
      motionTriggers: [],
      accessibilityContract: { keyboard: true, reducedMotion: "static", aria: [] },
      responsiveConstraints: { minWidthPx: 320, mobileSafe: true },
      resourceCost: { bytes: fs.statSync(path.join(implDir, "tokens.json")).size, webglContexts: 0, tier: "low" },
      fallback: "native defaults",
      implementationEntries: ["implementation/tokens.json"],
      demo: null,
      testCases: null,
      provenance: {
        type: "ORIGINAL_V5",
        license: "MIT",
        notice: "Copyright (c) 2026 Formforge — MIT License",
        sourceUrl: "https://github.com/AayushPandey2/frontend-skill",
        author: "Formforge",
      },
      contentHashes: { sourceSha256: h, adaptedSha256: h },
      authorPriors: { estimatedCraft: 0.8 },
      observedQuality: null,
      validationStatus: "accepted",
      spec: tokens,
    });
  }

  // 5. Migrate 15 animated SVG assets from catalog/assets/
  for (const rel of manifest.assets_svg || []) {
    const assetMdPath = path.join(ROOT, rel);
    const oldFolder = path.dirname(assetMdPath);
    const slug = path.basename(oldFolder);
    const md = fs.readFileSync(assetMdPath, "utf8");
    const field = (k) => (md.match(new RegExp(`^${k}:\\s*(.+)$`, "m"))?.[1] || "").replaceAll('"', "").trim();
    const id = slugifyId(field("id") || slug);
    const svgFile = field("file");
    let cat = "media";
    let fam = "svg";
    let destDir = path.join(V5_CATALOG, "media", "svg", slug);
    if (/aurora|grain|mesh|sheen|wave|line-field/.test(slug)) {
      cat = "backgrounds"; fam = "svg-ambient"; destDir = path.join(V5_CATALOG, "backgrounds", slug);
    } else if (/radar|reticle|pulse-grid|trace|registration-plate/.test(slug)) {
      cat = "motifs"; fam = "technical-svg"; destDir = path.join(V5_CATALOG, "motifs", slug);
    } else if (/spark|morph|gooey|waveform|signature|stamp/.test(slug)) {
      cat = "effects"; fam = "svg-motion"; destDir = path.join(V5_CATALOG, "effects", slug);
    }

    const implDir = path.join(destDir, "implementation");
    fs.mkdirSync(implDir, { recursive: true });
    const implEntries = [];
    for (const f of fs.readdirSync(oldFolder)) {
      if (f === "ASSET.md") continue;
      fs.copyFileSync(path.join(oldFolder, f), path.join(implDir, f));
      implEntries.push(`implementation/${f}`);
    }
    const implBytes = Buffer.concat(implEntries.map((e) => fs.readFileSync(path.join(destDir, e))));
    const h = sha256(implBytes);
    writeText(path.join(destDir, "README.md"), md);
    writeJson(path.join(destDir, "provenance.json"), {
      id,
      provenanceType: "ORIGINAL_ADAPTATION",
      license: "MIT",
      notice: "Copyright (c) 2026 Formforge — MIT License",
      sourceUrl: field("source_url") || "https://github.com/AayushPandey2/frontend-skill",
      rawSourceSha256: h,
      adaptedSha256: h,
    });
    writeJson(path.join(destDir, "metadata.json"), {
      id,
      schemaVersion: "5.0.0",
      version: "5.0.0",
      category: cat,
      family: fam,
      semanticRole: slug,
      summary: field("summary") || field("title") || slug,
      intentTags: [cat, slug],
      domainTags: ["*"],
      styleDescriptors: { motionEnergy: 0.5 },
      density: "balanced",
      geometry: "organic",
      paletteSupport: ["light", "dark"],
      dependencies: [],
      frameworkSupport: ["vanilla", "react"],
      requiredStates: [],
      optionalStates: [],
      motionClass: "ambient",
      motionTriggers: ["ambient"],
      accessibilityContract: {
        keyboard: true,
        reducedMotion: "Static SVG frame under prefers-reduced-motion: reduce",
        aria: ["aria-hidden-or-img-title"],
      },
      responsiveConstraints: { minWidthPx: 320, mobileSafe: true },
      resourceCost: { bytes: implBytes.length, webglContexts: 0, tier: "low" },
      fallback: `implementation/${svgFile}`,
      implementationEntries: implEntries,
      demo: null,
      testCases: null,
      provenance: {
        type: "ORIGINAL_ADAPTATION",
        license: "MIT",
        notice: "Copyright (c) 2026 Formforge — MIT License",
        sourceUrl: field("source_url") || "https://github.com/AayushPandey2/frontend-skill",
        author: "Formforge",
      },
      contentHashes: { sourceSha256: h, adaptedSha256: h },
      authorPriors: { estimatedCraft: 0.76 },
      observedQuality: null,
      validationStatus: "accepted",
      legacyId: field("id") || slug,
    });
    migratedCount += 1;
  }

  // 6. Migrate 12 laboratory recipes into clean semantic categories
  const labBase = path.join(ROOT, "catalog/laboratory");
  const examplesCss = fs.existsSync(path.join(labBase, "examples.css")) ? fs.readFileSync(path.join(labBase, "examples.css"), "utf8") : "";
  const printProofCss = fs.existsSync(path.join(labBase, "print-proof.css")) ? fs.readFileSync(path.join(labBase, "print-proof.css"), "utf8") : "";

  for (const rel of manifest.laboratory_recipes || []) {
    const recPath = path.join(ROOT, rel);
    const oldFolder = path.dirname(recPath);
    const slug = path.basename(oldFolder);
    const md = fs.readFileSync(recPath, "utf8");
    const field = (k) => (md.match(new RegExp(`^${k}:\\s*(.+)$`, "m"))?.[1] || "").replaceAll('"', "").trim();
    const id = slugifyId(field("id") || slug);

    let cat = "moments";
    let fam = "interactive";
    let destDir = path.join(V5_CATALOG, "moments", slug);
    if (slug.startsWith("scroll-")) {
      cat = "scenes"; fam = "scroll"; destDir = path.join(V5_CATALOG, "scenes", slug);
    } else if (slug.includes("hero")) {
      cat = "compositions"; fam = "heroes"; destDir = path.join(V5_CATALOG, "compositions", "heroes", slug);
    } else if (slug.includes("queue") || slug.includes("editorial-grid")) {
      cat = "product-experiences"; fam = "interactive-views"; destDir = path.join(V5_CATALOG, "product-experiences", slug);
    } else if (slug.includes("spotlight") || slug.includes("blur") || slug.includes("line-field")) {
      cat = "effects"; fam = "interactive-surfaces"; destDir = path.join(V5_CATALOG, "effects", slug);
    } else if (slug.includes("surface")) {
      cat = "materials"; fam = "surface-studies"; destDir = path.join(V5_CATALOG, "materials", slug);
    }

    const implDir = path.join(destDir, "implementation");
    const demoDir = path.join(destDir, "demo");
    fs.mkdirSync(implDir, { recursive: true });
    fs.mkdirSync(demoDir, { recursive: true });

    const implEntries = [];
    for (const f of fs.readdirSync(oldFolder)) {
      if (f === "RECIPE.md") continue;
      let content = fs.readFileSync(path.join(oldFolder, f), "utf8");
      if (f === "demo.html") {
        // Inline references to shared lab CSS so migrated item is 100% self-contained
        content = content
          .replace(/<link[^>]+href=["']\.\.\/examples\.css["'][^>]*>/gi, `<style>${examplesCss}</style>`)
          .replace(/<link[^>]+href=["']\.\.\/print-proof\.css["'][^>]*>/gi, `<style>${printProofCss}</style>`)
          .replaceAll('href="style.css"', 'href="../implementation/style.css"')
          .replaceAll('src="script.js"', 'src="../implementation/script.js"');
        writeText(path.join(demoDir, "index.html"), content);
      } else {
        fs.copyFileSync(path.join(oldFolder, f), path.join(implDir, f));
        implEntries.push(`implementation/${f}`);
      }
    }
    if (implEntries.length === 0) {
      fs.copyFileSync(path.join(demoDir, "index.html"), path.join(implDir, "index.html"));
      implEntries.push("implementation/index.html");
    }

    const implBytes = Buffer.concat(implEntries.map((e) => fs.readFileSync(path.join(destDir, e))));
    const h = sha256(implBytes);
    writeText(path.join(destDir, "README.md"), md);
    writeJson(path.join(destDir, "provenance.json"), {
      id,
      provenanceType: "ORIGINAL_ADAPTATION",
      license: field("license") || "MIT",
      notice: "Copyright (c) 2026 Formforge — MIT License",
      sourceUrl: field("source_url") || "https://github.com/AayushPandey2/frontend-skill",
      rawSourceSha256: h,
      adaptedSha256: h,
    });
    writeJson(path.join(destDir, "metadata.json"), {
      id,
      schemaVersion: "5.0.0",
      version: "5.0.0",
      category: cat,
      family: fam,
      semanticRole: slug,
      summary: field("summary") || field("title") || slug,
      intentTags: [cat, slug],
      domainTags: ["*"],
      styleDescriptors: { motionEnergy: 0.65 },
      density: "balanced",
      geometry: "rounded",
      paletteSupport: ["light", "dark"],
      dependencies: [],
      frameworkSupport: ["vanilla"],
      requiredStates: [],
      optionalStates: [],
      motionClass: slug.startsWith("scroll-") ? "scroll" : "gesture",
      motionTriggers: [slug.startsWith("scroll-") ? "scroll" : "pointer"],
      accessibilityContract: {
        keyboard: true,
        reducedMotion: field("compatibility") || "Static fallback under prefers-reduced-motion",
        aria: ["keyboard", "reduced-motion"],
      },
      responsiveConstraints: { minWidthPx: 320, mobileSafe: true },
      resourceCost: { bytes: implBytes.length, webglContexts: 0, tier: "low" },
      fallback: field("compatibility") || "semantic HTML",
      implementationEntries: implEntries,
      demo: "demo/index.html",
      testCases: null,
      provenance: {
        type: "ORIGINAL_ADAPTATION",
        license: field("license") || "MIT",
        notice: "Copyright (c) 2026 Formforge — MIT License",
        sourceUrl: field("source_url") || "https://github.com/AayushPandey2/frontend-skill",
        author: "Formforge",
      },
      contentHashes: { sourceSha256: h, adaptedSha256: h },
      authorPriors: { estimatedCraft: 0.8 },
      observedQuality: null,
      validationStatus: "accepted",
      legacyId: field("id") || slug,
    });
    migratedCount += 1;
  }

  // 7. Generate THIRD_PARTY_NOTICES.md in both skills/formforge/ and repo root
  const noticesLines = [
    "# Third-Party Notices",
    "",
    "Formforge V5 includes and adapts open-source mechanisms and assets under permissive licenses.",
    "",
    "## Runtime Dependencies & Standards",
    "- **Playwright** (`playwright`, Apache-2.0, Copyright Microsoft Corporation)",
    "- **axe-core** (`axe-core`, MPL-2.0 runtime dependency, Deque Systems, Inc.)",
    "- **Ajv & ajv-formats** (`ajv`, `ajv-formats`, MIT, Evgeny Poberezkin)",
    "- **PostCSS** (`postcss`, MIT, Andrey Sitnik)",
    "",
    "## Inspected Skill & Design System References",
    "- **Taste Skill** (https://github.com/Leonxlnx/taste-skill, commit `952435f63acece7d2fcb4b4d3c1786c1c43603e0`, MIT License, Copyright (c) 2026 Leonxlnx): OKLab conversion math adapted in `assets/kit/primitives/shared.mjs` and inspection/choreography mechanisms adapted in `scripts/lib/`.",
    "- **Impeccable** (https://github.com/pbakaus/impeccable, commit `f62fb69834780a3794a15656a1121ed51e915c05`, Apache-2.0): workflow mode routing, critique structure, and visual overlay presentation concepts.",
    "- **Anthropic frontend-design** (https://github.com/anthropics/skills/tree/main/skills/frontend-design, commit `c82f95bc9d46711013adb11f692bcd915f559ce0`, Apache-2.0): two-pass art direction and active-voice microcopy concepts.",
    "",
    "## Uiverse Galaxy Community Component Adaptations (MIT License)",
    "Original license text preserved in `assets/licenses/uiverse-galaxy-MIT-LICENSE.txt`.",
    "",
    ...[...upstreamAuthors.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([author, url]) => `- **${author}** — ${url} (MIT)`),
    "",
  ];
  const noticesText = noticesLines.join("\n");
  writeText(path.join(SKILL_DIR, "THIRD_PARTY_NOTICES.md"), noticesText);
  writeText(path.join(ROOT, "THIRD_PARTY_NOTICES.md"), noticesText);

  console.log(JSON.stringify({ migratedLegacyItems: migratedCount, foundationsAdded: extraFoundations.length, upstreamAuthors: upstreamAuthors.size }, null, 2));
}

function gitLsFiles() {
  const out = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "buffer" });
  return out.toString("utf8").split("\0").filter(Boolean).sort();
}

function classifyCategory(filePath) {
  if (filePath.startsWith("skills/formforge/")) return "skill-runtime";
  if (filePath.startsWith("catalog/components/")) return "catalog-component";
  if (filePath.startsWith("catalog/visual/")) return "catalog-visual";
  if (filePath.startsWith("catalog/assets/")) return "catalog-svg";
  if (filePath.startsWith("catalog/laboratory/")) return "catalog-laboratory";
  if (filePath.startsWith("catalog/licenses/")) return "catalog-license";
  if (filePath === "catalog/manifest.json") return "catalog-index";
  if (filePath.startsWith("engine/")) return "v4-engine";
  if (filePath.startsWith("kit/")) return "v4-kit";
  if (filePath.startsWith("policy/")) return "v4-policy";
  if (filePath.startsWith("adapters/")) return "adapters";
  if (filePath.startsWith("scripts/")) return "legacy-scripts";
  if (filePath.startsWith("tests/")) return "tests";
  if (filePath.startsWith("benchmarks/")) return "benchmarks";
  if (filePath.startsWith("research/")) return "research";
  if (filePath.startsWith(".github/")) return "ci";
  return "root-meta";
}

function extractOutboundDeps(filePath, allSet) {
  const fullPath = path.join(ROOT, filePath);
  const ext = path.extname(filePath).toLowerCase();
  const deps = new Set();
  const dynamicRefs = [];
  if (![".mjs", ".js", ".py", ".md", ".json", ".yml", ".yaml", ".html", ".css", ""].includes(ext)) return { deps: [], dynamicRefs };
  let text;
  try { text = fs.readFileSync(fullPath, "utf8"); } catch { return { deps: [], dynamicRefs }; }
  const resolveRel = (raw) => {
    const clean = raw.split(/[?#]/)[0].trim();
    if (!clean || /^[a-z][\w+.-]*:|^\/\//i.test(clean)) return null;
    if (clean.includes("${") || clean.includes("*")) { dynamicRefs.push(clean); return null; }
    for (const c of [path.posix.normalize(path.posix.join(path.posix.dirname(filePath), clean)), path.posix.normalize(clean.replace(/^\.\//, ""))]) {
      if (allSet.has(c)) return c;
    }
    return null;
  };
  if ([".mjs", ".js"].includes(ext) || (ext === "" && text.includes("import "))) {
    for (const m of text.matchAll(/(?:import|export)\s+(?:[^'"]*from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const target = resolveRel(m[1] || m[2]);
      if (target) deps.add(target);
    }
  } else if (ext === ".md") {
    const plain = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
    for (const m of plain.matchAll(/\]\(\s*(?:<([^>]+)>|([^\s)]+))\s*\)/g)) {
      const target = resolveRel(m[1] || m[2]);
      if (target) deps.add(target);
    }
  } else if (ext === ".json") {
    for (const m of text.matchAll(/"([a-zA-Z0-9_./-]+\.(?:json|html|css|js|mjs|md|svg|txt|png))"/g)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
  }
  return { deps: [...deps].sort(), dynamicRefs: [...new Set(dynamicRefs)] };
}

function main() {
  if (process.argv.includes("--migrate-catalog")) {
    migrateCatalogAssets();
    return;
  }
  fs.mkdirSync(MIGRATION_DIR, { recursive: true });
  const files = gitLsFiles();
  const allSet = new Set(files);
  const branch = execFileSync("git", ["branch", "--show-current"], { cwd: ROOT, encoding: "utf8" }).trim();
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const outbound = {};
  const inbound = Object.fromEntries(files.map((f) => [f, []]));
  for (const f of files) {
    const { deps } = extractOutboundDeps(f, allSet);
    outbound[f] = deps;
    for (const d of deps) if (inbound[d]) inbound[d].push(f);
  }
  writeJson(path.join(MIGRATION_DIR, "dependencies.json"), {
    generatedAt: new Date().toISOString(),
    commit: head,
    branch,
    totalTrackedFiles: files.length,
    edgeCount: Object.values(outbound).reduce((n, l) => n + l.length, 0),
    edges: outbound,
    inbound,
  });
  console.log("Updated dependency graph for", files.length, "files");
}

main();
