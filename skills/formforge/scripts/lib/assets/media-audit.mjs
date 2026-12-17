/**
 * Local visual asset integrity, budget, deduplication, and license auditor
 * for Formforge v6.0.0-alpha.4 (`ff assets audit`).
 *
 * - Strictly local & read-only: ZERO remote HTTP fetches, ZERO source/asset mutations.
 * - Enforces project boundary & symlink escape rejection via core/paths.mjs.
 * - Uses streaming SHA-256 (crypto.createHash + fs.createReadStream) for duplicate detection.
 * - Validates manifests against visual-manifest.schema.json (exit 2 on schema/arg error).
 * - Emits Envelope v1.1.0 with inline summary preserving critical failure counts & codes.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import { EXIT_CODES, buildEnvelope, buildErrorEnvelope, createTimer } from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import { canonicalizeTargetPath, isPathInside, resolveProjectRoot } from "../core/paths.mjs";
import { validateSchema } from "../core/schema.mjs";
import { inspectAssetFile, SUPPORT_STATUS } from "./magic-bytes.mjs";
import {
  evaluateAssetLicense,
  loadLicensePolicy,
  loadSourceRegistry,
  validateFontBundlePolicy,
} from "./license-gate.mjs";

export const DECIMAL_KB_DIVISOR = 1000;

export const DEFAULT_BUDGETS = Object.freeze({
  unitConvention: "decimal-kb-1000-bytes",
  maxImageKb: 500,
  maxHeroImageKb: 800,
  maxFontKb: 200,
  maxBundledFontsKb: 400,
  maxRouteAssetsKb: 1500,
  maxTotalAuditedAssets: 200,
  mandatoryLimits: Object.freeze(["maxBundledFontsKb"]),
});

/**
 * Compute SHA-256 hex digest of a file using streaming I/O (fs.createReadStream).
 * Never buffers the entire file into memory.
 *
 * @param {string} filePath
 * @returns {Promise<{ sha256: string, bytes: number }>}
 */
export function streamHashFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    let bytes = 0;
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => {
      bytes += chunk.length;
      hash.update(chunk);
    });
    stream.on("error", (err) => reject(err));
    stream.on("end", () => {
      resolve({ sha256: hash.digest("hex"), bytes });
    });
  });
}

/**
 * Resolve a project-relative (or absolute) path and strictly reject any escape
 * outside `projectRoot`, including via symlinks.
 *
 * @param {string} projectRoot
 * @param {string} targetPath
 * @param {string} label
 * @returns {string} Canonicalized absolute path inside projectRoot
 */
function assertInsideProjectBoundary(projectRoot, targetPath, label) {
  const candidate = path.isAbsolute(targetPath)
    ? path.resolve(targetPath)
    : path.resolve(projectRoot, targetPath);

  if (!isPathInside(projectRoot, candidate, { resolveSymlinks: true })) {
    throw new FormforgeError(
      `Path escapes project boundary (${label}): ${targetPath}`,
      "PATH_OUTSIDE_PROJECT",
      EXIT_CODES.BLOCKED,
      {
        projectRoot,
        targetPath,
        resolvedPath: canonicalizeTargetPath(candidate),
        label,
      },
    );
  }
  return canonicalizeTargetPath(candidate);
}

/**
 * Detect exact byte-identical duplicate files using streaming SHA-256.
 * Read-only: never deletes, moves, or modifies any file.
 *
 * @param {string[]} filePaths
 * @param {{ projectDir?: string | null }} [options]
 * @returns {Promise<{
 *   groups: Array<{ sha256: string, bytes: number, count: number, files: string[], reclaimableBytes: number }>,
 *   totalFilesHashed: number,
 *   uniqueFileCount: number,
 *   duplicateFileCount: number,
 *   bytesReclaimable: number,
 *   skippedFiles: Array<{ path: string, reason: string }>,
 *   readOnly: true,
 * }>}
 */
export async function detectDuplicates(filePaths, options = {}) {
  const projectRoot = options?.projectDir ? resolveProjectRoot(options.projectDir) : null;
  const inputs = Array.isArray(filePaths) ? filePaths : [];

  /** @type {Map<string, { bytes: number, files: string[] }>} */
  const byHash = new Map();
  const seenResolvedPaths = new Set();
  const skippedFiles = [];
  let totalFilesHashed = 0;

  for (const rawPath of inputs) {
    if (typeof rawPath !== "string" || rawPath.trim().length === 0) {
      continue;
    }

    let resolvedPath;
    if (projectRoot) {
      resolvedPath = assertInsideProjectBoundary(projectRoot, rawPath, "deduplication-input");
    } else {
      resolvedPath = canonicalizeTargetPath(rawPath);
    }

    // Deduplicate identical file path strings (same path listed twice is not two files)
    const displayPath = projectRoot ? path.relative(projectRoot, resolvedPath) : resolvedPath;
    if (seenResolvedPaths.has(resolvedPath)) {
      continue;
    }
    seenResolvedPaths.add(resolvedPath);

    let stat;
    try {
      stat = fs.statSync(resolvedPath);
    } catch (err) {
      skippedFiles.push({
        path: displayPath,
        reason: err && err.code === "ENOENT" ? "FILE_NOT_FOUND" : "IO_ERROR",
      });
      continue;
    }

    if (!stat.isFile()) {
      skippedFiles.push({ path: displayPath, reason: "NOT_A_FILE" });
      continue;
    }

    const { sha256, bytes } = await streamHashFileSha256(resolvedPath);
    totalFilesHashed += 1;

    if (!byHash.has(sha256)) {
      byHash.set(sha256, { bytes, files: [displayPath] });
    } else {
      byHash.get(sha256).files.push(displayPath);
    }
  }

  const groups = [];
  let duplicateFileCount = 0;
  let bytesReclaimable = 0;

  for (const [sha256, entry] of byHash.entries()) {
    if (entry.files.length > 1) {
      const sortedFiles = [...entry.files].sort();
      const reclaimableBytes = entry.bytes * (sortedFiles.length - 1);
      duplicateFileCount += sortedFiles.length - 1;
      bytesReclaimable += reclaimableBytes;
      groups.push({
        sha256,
        bytes: entry.bytes,
        count: sortedFiles.length,
        files: sortedFiles,
        reclaimableBytes,
      });
    }
  }

  groups.sort((a, b) => b.reclaimableBytes - a.reclaimableBytes || a.sha256.localeCompare(b.sha256));

  return {
    groups,
    totalFilesHashed,
    uniqueFileCount: byHash.size,
    duplicateFileCount,
    bytesReclaimable,
    skippedFiles,
    readOnly: true,
  };
}

/**
 * Determine whether a given budget key is mandatory under manifest.budgets.mandatoryLimits.
 * @param {string} key
 * @param {boolean | string[]} mandatoryLimits
 * @returns {boolean}
 */
function isBudgetMandatory(key, mandatoryLimits) {
  if (key === "maxBundledFontsKb") return true;
  if (mandatoryLimits === true) return true;
  if (Array.isArray(mandatoryLimits)) {
    return mandatoryLimits.includes(key);
  }
  return false;
}

/**
 * Normalize a format string for comparison.
 * @param {string | null | undefined} fmt
 * @returns {string | null}
 */
function normalizeFormatName(fmt) {
  if (typeof fmt !== "string" || fmt.trim().length === 0) return null;
  const lower = fmt.trim().toLowerCase().replace(/^\./, "");
  if (lower === "jpg" || lower === "jpe") return "jpeg";
  return lower;
}

/**
 * Audit a Formforge visual manifest locally without remote fetches or mutations.
 *
 * @param {Record<string, any>} manifest
 * @param {{
 *   projectDir: string,
 *   manifestPath?: string | null,
 *   licensePolicy?: Record<string, any>,
 *   sourceRegistry?: Record<string, any>,
 * }} options
 */
export async function auditVisualManifest(manifest, options) {
  if (!options || typeof options.projectDir !== "string" || options.projectDir.trim().length === 0) {
    throw badArgs("auditVisualManifest requires a valid projectDir option");
  }

  const projectRoot = resolveProjectRoot(options.projectDir);
  if (!fs.existsSync(projectRoot) || !fs.statSync(projectRoot).isDirectory()) {
    throw new FormforgeError(
      `Project directory does not exist or is not a directory: ${options.projectDir}`,
      "PROJECT_DIR_NOT_FOUND",
      EXIT_CODES.BLOCKED,
      { projectDir: options.projectDir },
    );
  }

  const schemaCheck = validateSchema("visual-manifest", manifest);
  if (!schemaCheck.valid) {
    throw new FormforgeError(
      `Visual manifest failed schema validation (${schemaCheck.errors.length} error(s)).`,
      "INVALID_MANIFEST_SCHEMA",
      EXIT_CODES.BAD_ARGS,
      { errors: schemaCheck.errors },
    );
  }

  const licensePolicy = options.licensePolicy ?? loadLicensePolicy();
  const sourceRegistry = options.sourceRegistry ?? loadSourceRegistry();
  const knownSourceIds = new Set(
    (Array.isArray(sourceRegistry?.sources) ? sourceRegistry.sources : [])
      .map((s) => (typeof s.id === "string" ? s.id.toLowerCase() : null))
      .filter(Boolean),
  );

  const budgets = {
    ...DEFAULT_BUDGETS,
    ...(manifest.budgets || {}),
  };
  if (budgets.maxBundledFontsKb === null || budgets.maxBundledFontsKb === undefined) {
    budgets.maxBundledFontsKb = 400;
  }

  const formatChecks = [];
  const dimensionChecks = [];
  const sizeBudgetChecks = [];
  const licenseChecks = [];
  const responsiveVariantChecks = [];
  const requiredActions = [];
  const futureVerification = [];
  const warnings = [];
  const mandatoryFailureCodes = new Set();

  const optionalProviderNeeds = new Map();
  const routeBytesMap = new Map();
  const localFilesForDedup = [];
  const bundledFontEntries = [];

  let auditedLocalFiles = 0;
  let formatFailures = 0;
  let dimensionFailures = 0;
  let budgetFailures = 0;
  let licenseFailures = 0;
  let variantFailures = 0;

  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];

  // Check maxTotalAuditedAssets budget
  if (
    typeof budgets.maxTotalAuditedAssets === "number" &&
    assets.length > budgets.maxTotalAuditedAssets
  ) {
    const mandatory = isBudgetMandatory("maxTotalAuditedAssets", budgets.mandatoryLimits);
    const code = "BUDGET_MAX_TOTAL_ASSETS_EXCEEDED";
    sizeBudgetChecks.push({
      scope: "manifest",
      budgetKey: "maxTotalAuditedAssets",
      actual: assets.length,
      limit: budgets.maxTotalAuditedAssets,
      unit: "assets",
      status: mandatory ? "FAIL" : "WARN",
      mandatory,
      code,
    });
    if (mandatory) {
      budgetFailures += 1;
      mandatoryFailureCodes.add(code);
      requiredActions.push(`Reduce total audited assets (${assets.length}) to <= ${budgets.maxTotalAuditedAssets}.`);
    } else {
      warnings.push(`Total audited assets (${assets.length}) exceeds advisory limit ${budgets.maxTotalAuditedAssets}.`);
    }
  }

  for (const asset of assets) {
    const assetId = asset.id;
    const category = asset.category;
    const isFont = category === "font";
    const isHero =
      category === "background" ||
      (typeof asset.role === "string" && /hero/i.test(asset.role));

    // 1. License & provenance gate
    const licenseEval = evaluateAssetLicense(asset, {
      policy: licensePolicy,
      registry: sourceRegistry,
    });

    const sourceId = asset?.source?.sourceId ?? null;
    let sourceRegistryStatus = "NOT_APPLICABLE";
    if (typeof sourceId === "string" && sourceId.trim().length > 0) {
      if (knownSourceIds.has(sourceId.trim().toLowerCase())) {
        sourceRegistryStatus = "REGISTERED";
      } else {
        sourceRegistryStatus = "UNREGISTERED";
        warnings.push(`Asset "${assetId}" references unregistered sourceId "${sourceId}".`);
      }
    }

    licenseChecks.push({
      ...licenseEval,
      sourceRegistryStatus,
    });

    for (const w of licenseEval.warnings || []) {
      warnings.push(`[${assetId}] ${w}`);
    }

    if (!licenseEval.allowed) {
      licenseFailures += 1;
      mandatoryFailureCodes.add(licenseEval.code);
      requiredActions.push(
        `Resolve license violation on "${assetId}" (${licenseEval.code}): ${licenseEval.reasons.join(" ")}`,
      );
    }

    // 2. Local file inspection (strictly inside project boundary, zero remote fetches)
    let inspected = null;
    let measuredBytes = null;

    if (typeof asset.localPath === "string" && asset.localPath.trim().length > 0) {
      const absPath = assertInsideProjectBoundary(projectRoot, asset.localPath, `asset:${assetId}`);

      if (!fs.existsSync(absPath)) {
        formatFailures += 1;
        mandatoryFailureCodes.add("ASSET_FILE_MISSING");
        formatChecks.push({
          assetId,
          localPath: asset.localPath,
          status: "FAIL",
          code: "ASSET_FILE_MISSING",
          message: `Local asset file does not exist: ${asset.localPath}`,
          headerOnlyInspection: true,
        });
        requiredActions.push(`Provide missing local asset file for "${assetId}" at ${asset.localPath}.`);
      } else {
        auditedLocalFiles += 1;
        localFilesForDedup.push(absPath);
        inspected = inspectAssetFile(absPath);
        measuredBytes = inspected.fileBytes;

        const assetFormatErrors = [...inspected.errors];
        const assetFormatWarnings = [...inspected.warnings];

        if (inspected.extensionMismatch) {
          assetFormatErrors.push({
            code: "EXTENSION_MISMATCH",
            message: `File extension (${inspected.declaredExtensionFormat}) does not match detected magic bytes (${inspected.detectedFormat}).`,
          });
        }

        const declaredFmt = normalizeFormatName(asset?.declaredMetadata?.format);
        if (
          declaredFmt &&
          inspected.detectedFormat !== "unknown" &&
          declaredFmt !== inspected.detectedFormat
        ) {
          assetFormatErrors.push({
            code: "DECLARED_FORMAT_MISMATCH",
            message: `Declared format (${declaredFmt}) does not match detected format (${inspected.detectedFormat}).`,
          });
        }

        if (
          inspected.supportStatus === SUPPORT_STATUS.REQUIRES_OPTIONAL_PROVIDER ||
          inspected.metadataStatus === "UNRESOLVED_METADATA"
        ) {
          const suggested = inspected.details?.suggestedProvider || (isFont ? "fonttools" : "sharp");
          const existing = optionalProviderNeeds.get(suggested) || [];
          existing.push(assetId);
          optionalProviderNeeds.set(suggested, existing);
          futureVerification.push(
            `Asset "${assetId}" (${inspected.detectedFormat}) requires optional provider "${suggested}" for deeper inspection.`,
          );
        }

        const formatOk = inspected.valid && assetFormatErrors.length === 0;
        if (!formatOk) {
          formatFailures += 1;
          for (const err of assetFormatErrors) {
            mandatoryFailureCodes.add(err.code);
          }
          requiredActions.push(
            `Fix format/integrity issue on "${assetId}" (${assetFormatErrors.map((e) => e.code).join(", ")}).`,
          );
        }

        for (const w of assetFormatWarnings) {
          warnings.push(`[${assetId}] ${w}`);
        }

        formatChecks.push({
          assetId,
          localPath: asset.localPath,
          status: formatOk ? "PASS" : "FAIL",
          detectedFormat: inspected.detectedFormat,
          declaredExtensionFormat: inspected.declaredExtensionFormat,
          extensionMismatch: inspected.extensionMismatch,
          supportStatus: inspected.supportStatus,
          metadataStatus: inspected.metadataStatus,
          headerOnlyInspection: inspected.headerOnlyInspection,
          fileBytes: inspected.fileBytes,
          details: inspected.details,
          warnings: assetFormatWarnings,
          errors: assetFormatErrors,
          limitations: inspected.limitations,
        });
      }
    } else {
      formatChecks.push({
        assetId,
        localPath: null,
        status: "SKIPPED_NO_LOCAL_FILE",
        detectedFormat: normalizeFormatName(asset?.declaredMetadata?.format) || "unknown",
        headerOnlyInspection: true,
        note: "No localPath declared; remote URLs are never fetched during local audit.",
      });
    }

    // 3. Dimension & crop intention checks (fonts do NOT require width/height)
    if (!isFont && inspected && inspected.width !== null && inspected.height !== null) {
      const dimErrors = [];
      const dimWarnings = [];
      const declW = asset?.declaredMetadata?.width;
      const declH = asset?.declaredMetadata?.height;

      if (typeof declW === "number" && declW !== inspected.width) {
        dimErrors.push({
          code: "DECLARED_WIDTH_MISMATCH",
          message: `Declared width (${declW}) does not match measured width (${inspected.width}).`,
        });
      }
      if (typeof declH === "number" && declH !== inspected.height) {
        dimErrors.push({
          code: "DECLARED_HEIGHT_MISMATCH",
          message: `Declared height (${declH}) does not match measured height (${inspected.height}).`,
        });
      }

      // Check cropIntentions against measured dimensions
      const crop = asset.cropIntentions;
      if (crop && typeof crop === "object") {
        const measuredRatio = inspected.width / inspected.height;
        for (const vp of ["desktop", "tablet", "mobile"]) {
          const vpCrop = crop[vp];
          if (!vpCrop || typeof vpCrop !== "object") continue;
          if (typeof vpCrop.targetWidth === "number" && vpCrop.targetWidth > inspected.width * 1.25) {
            dimWarnings.push(
              `Crop intention for ${vp} targetWidth (${vpCrop.targetWidth}px) exceeds measured width (${inspected.width}px) by >25% (upscaling risk).`,
            );
          }
          if (typeof vpCrop.targetHeight === "number" && vpCrop.targetHeight > inspected.height * 1.25) {
            dimWarnings.push(
              `Crop intention for ${vp} targetHeight (${vpCrop.targetHeight}px) exceeds measured height (${inspected.height}px) by >25% (upscaling risk).`,
            );
          }
          if (typeof vpCrop.targetAspectRatio === "number" && vpCrop.targetAspectRatio > 0) {
            const ratioDivergence = Math.max(
              measuredRatio / vpCrop.targetAspectRatio,
              vpCrop.targetAspectRatio / measuredRatio,
            );
            if (ratioDivergence > 2.0) {
              dimWarnings.push(
                `Crop intention for ${vp} aspect ratio (${vpCrop.targetAspectRatio.toFixed(2)}) diverges >2x from measured aspect ratio (${measuredRatio.toFixed(2)}); consider an art-direction variant.`,
              );
            }
          }
        }
      }

      if (dimErrors.length > 0) {
        dimensionFailures += 1;
        for (const e of dimErrors) mandatoryFailureCodes.add(e.code);
        requiredActions.push(
          `Update declaredMetadata dimensions for "${assetId}" to match measured ${inspected.width}x${inspected.height}.`,
        );
      }
      for (const w of dimWarnings) warnings.push(`[${assetId}] ${w}`);

      dimensionChecks.push({
        assetId,
        status: dimErrors.length === 0 ? "PASS" : "FAIL",
        measuredWidth: inspected.width,
        measuredHeight: inspected.height,
        declaredWidth: declW ?? null,
        declaredHeight: declH ?? null,
        aspectRatio: Math.round((inspected.width / inspected.height) * 1000) / 1000,
        warnings: dimWarnings,
        errors: dimErrors,
      });
    }

    // 4. Size budget checks (decimal KB = 1000 bytes)
    const effectiveBytes = measuredBytes ?? asset?.declaredMetadata?.bytes ?? null;
    if (typeof effectiveBytes === "number" && Number.isFinite(effectiveBytes)) {
      const actualKb = Math.round((effectiveBytes / DECIMAL_KB_DIVISOR) * 100) / 100;
      let budgetKey = null;
      let limitKb = null;

      if (isFont && typeof budgets.maxFontKb === "number") {
        budgetKey = "maxFontKb";
        limitKb = budgets.maxFontKb;
      } else if (!isFont && isHero && typeof budgets.maxHeroImageKb === "number") {
        budgetKey = "maxHeroImageKb";
        limitKb = budgets.maxHeroImageKb;
      } else if (
        (category === "image" || category === "illustration") &&
        typeof budgets.maxImageKb === "number"
      ) {
        budgetKey = "maxImageKb";
        limitKb = budgets.maxImageKb;
      }

      if (budgetKey && limitKb !== null) {
        const exceeded = actualKb > limitKb;
        const mandatory = isBudgetMandatory(budgetKey, budgets.mandatoryLimits);
        const status = !exceeded ? "PASS" : mandatory ? "FAIL" : "WARN";
        const code = exceeded ? `BUDGET_${budgetKey.toUpperCase()}_EXCEEDED` : "BUDGET_OK";
        sizeBudgetChecks.push({
          scope: "asset",
          assetId,
          budgetKey,
          actualBytes: effectiveBytes,
          actualKb,
          limitKb,
          unit: "decimal-kb-1000-bytes",
          status,
          mandatory,
          code,
        });
        if (exceeded && mandatory) {
          budgetFailures += 1;
          mandatoryFailureCodes.add(code);
          requiredActions.push(
            `Reduce "${assetId}" size (${actualKb} KB) to <= ${limitKb} KB (${budgetKey}).`,
          );
        } else if (exceeded) {
          warnings.push(`[${assetId}] Size ${actualKb} KB exceeds advisory ${budgetKey} (${limitKb} KB).`);
        }
      }

      // Accumulate per-route byte totals
      const routes = Array.isArray(asset?.usage?.routes) ? asset.usage.routes : [];
      for (const route of routes) {
        routeBytesMap.set(route, (routeBytesMap.get(route) || 0) + effectiveBytes);
      }
    }

    // 5. Collect bundled font entries for 400 KB bundled font policy check
    if (
      isFont &&
      (asset?.source?.type === "bundled" || asset?.license?.intendedUsage === "BUNDLE_IN_FORMFORGE")
    ) {
      bundledFontEntries.push({
        id: assetId,
        bytes: measuredBytes ?? asset?.declaredMetadata?.bytes ?? null,
        format: inspected?.detectedFormat || normalizeFormatName(asset?.declaredMetadata?.format),
        license: asset?.license?.identifier ?? null,
        sourceId: asset?.source?.sourceId ?? null,
        sourceUrl: asset?.source?.sourceUrl ?? null,
        redistributable: asset?.license?.status === "VERIFIED",
      });
    }

    // 6. Responsive variants check
    const variants = Array.isArray(asset.responsiveVariants) ? asset.responsiveVariants : [];
    const seenVariantKeys = new Set();
    for (const variant of variants) {
      const variantKey = `${variant.purpose}:${normalizeFormatName(variant.format) || variant.format}:${variant.width}`;
      const variantErrors = [];
      const variantWarnings = [];

      if (seenVariantKeys.has(variantKey)) {
        variantWarnings.push(`Duplicate responsive variant width (${variant.width}px) for ${variant.format}/${variant.purpose}.`);
        warnings.push(`[${assetId}] Duplicate responsive variant width ${variant.width}px (${variant.format}).`);
      }
      seenVariantKeys.add(variantKey);

      if (variant.verificationStatus === "PLANNED") {
        futureVerification.push(
          `Generate and verify planned responsive variant for "${assetId}" (${variant.width}w ${variant.format} at ${variant.path}).`,
        );
        responsiveVariantChecks.push({
          assetId,
          path: variant.path,
          width: variant.width,
          format: variant.format,
          purpose: variant.purpose,
          verificationStatus: "PLANNED",
          status: "PLANNED",
          warnings: variantWarnings,
          errors: [],
        });
        continue;
      }

      // GENERATED or VERIFIED variants must exist inside project boundary and match declared width/format
      const absVariantPath = assertInsideProjectBoundary(
        projectRoot,
        variant.path,
        `variant:${assetId}:${variant.width}w`,
      );

      if (!fs.existsSync(absVariantPath)) {
        variantErrors.push({
          code: "VARIANT_FILE_MISSING",
          message: `Responsive variant marked ${variant.verificationStatus} is missing on disk: ${variant.path}`,
        });
      } else {
        localFilesForDedup.push(absVariantPath);
        const vInspect = inspectAssetFile(absVariantPath);
        if (!vInspect.valid) {
          variantErrors.push({
            code: "VARIANT_INVALID_BINARY",
            message: `Responsive variant ${variant.path} failed magic-byte inspection.`,
          });
        }
        const expectedFmt = normalizeFormatName(variant.format);
        if (expectedFmt && vInspect.detectedFormat !== "unknown" && expectedFmt !== vInspect.detectedFormat) {
          variantErrors.push({
            code: "VARIANT_FORMAT_MISMATCH",
            message: `Variant ${variant.path} declared format ${expectedFmt} but detected ${vInspect.detectedFormat}.`,
          });
        }
        if (vInspect.width !== null && vInspect.width !== variant.width) {
          variantErrors.push({
            code: "VARIANT_WIDTH_MISMATCH",
            message: `Variant ${variant.path} declared width ${variant.width}px but measured ${vInspect.width}px.`,
          });
        }
        if (typeof variant.height === "number" && vInspect.height !== null && vInspect.height !== variant.height) {
          variantErrors.push({
            code: "VARIANT_HEIGHT_MISMATCH",
            message: `Variant ${variant.path} declared height ${variant.height}px but measured ${vInspect.height}px.`,
          });
        }
      }

      const vOk = variantErrors.length === 0;
      if (!vOk) {
        variantFailures += 1;
        for (const e of variantErrors) mandatoryFailureCodes.add(e.code);
        requiredActions.push(
          `Fix responsive variant "${variant.path}" for "${assetId}" (${variantErrors.map((e) => e.code).join(", ")}).`,
        );
      }

      responsiveVariantChecks.push({
        assetId,
        path: variant.path,
        width: variant.width,
        format: variant.format,
        purpose: variant.purpose,
        verificationStatus: variant.verificationStatus,
        status: vOk ? "PASS" : "FAIL",
        warnings: variantWarnings,
        errors: variantErrors,
      });
    }

    // Track visual inspection honesty
    if (
      asset.visualInspectionStatus === "NOT_INSPECTED" ||
      asset.visualInspectionStatus === "METADATA_ONLY"
    ) {
      futureVerification.push(
        `Visually inspect rendered "${assetId}" in browser (currently ${asset.visualInspectionStatus}).`,
      );
    }
  }

  // Per-route budget checks
  if (typeof budgets.maxRouteAssetsKb === "number") {
    for (const [route, routeBytes] of routeBytesMap.entries()) {
      const routeKb = Math.round((routeBytes / DECIMAL_KB_DIVISOR) * 100) / 100;
      const exceeded = routeKb > budgets.maxRouteAssetsKb;
      const mandatory = isBudgetMandatory("maxRouteAssetsKb", budgets.mandatoryLimits);
      const status = !exceeded ? "PASS" : mandatory ? "FAIL" : "WARN";
      const code = exceeded ? "BUDGET_MAX_ROUTE_ASSETS_KB_EXCEEDED" : "BUDGET_OK";
      sizeBudgetChecks.push({
        scope: "route",
        route,
        budgetKey: "maxRouteAssetsKb",
        actualBytes: routeBytes,
        actualKb: routeKb,
        limitKb: budgets.maxRouteAssetsKb,
        unit: "decimal-kb-1000-bytes",
        status,
        mandatory,
        code,
      });
      if (exceeded && mandatory) {
        budgetFailures += 1;
        mandatoryFailureCodes.add(code);
        requiredActions.push(
          `Reduce total asset weight on route "${route}" (${routeKb} KB) to <= ${budgets.maxRouteAssetsKb} KB.`,
        );
      } else if (exceeded) {
        warnings.push(`Route "${route}" total assets (${routeKb} KB) exceeds advisory limit ${budgets.maxRouteAssetsKb} KB.`);
      }
    }
  }

  // Bundled font policy evaluation
  const effectiveFontPolicy = {
    ...licensePolicy,
    bundledFontPolicy: {
      ...(licensePolicy?.bundledFontPolicy || {}),
      maxTotalKb: budgets.maxBundledFontsKb,
      maxTotalBytes: Math.round(budgets.maxBundledFontsKb * DECIMAL_KB_DIVISOR),
    },
  };
  const fontBundle = validateFontBundlePolicy(bundledFontEntries, effectiveFontPolicy);
  const fontBundleFailures = fontBundle.violations.length;
  if (!fontBundle.ok) {
    for (const v of fontBundle.violations) {
      mandatoryFailureCodes.add(v.code);
      requiredActions.push(v.message);
    }
  }

  // Streaming SHA-256 duplicate detection (read-only)
  const dedupResult = await detectDuplicates(localFilesForDedup, { projectDir: projectRoot });
  if (dedupResult.groups.length > 0) {
    warnings.push(
      `Detected ${dedupResult.groups.length} byte-identical duplicate asset group(s) (${dedupResult.bytesReclaimable} bytes reclaimable; read-only audit made zero mutations).`,
    );
  }

  const optionalProviders = Array.from(optionalProviderNeeds.entries()).map(([provider, assetIds]) => ({
    provider,
    reason: "Deeper format/pixel/font inspection or responsive variant generation",
    affectedAssetIds: assetIds,
  }));

  const mandatoryFailureCount =
    formatFailures +
    dimensionFailures +
    budgetFailures +
    licenseFailures +
    variantFailures +
    fontBundleFailures;
  const ok = mandatoryFailureCount === 0;

  return {
    manifestPath: options.manifestPath ?? null,
    projectId: manifest.projectId,
    summary: {
      ok,
      status: ok ? "PASS" : "FAIL",
      totalAssets: assets.length,
      auditedLocalFiles,
      mandatoryFailureCount,
      mandatoryFailureCodes: [...mandatoryFailureCodes].sort(),
      warningCount: warnings.length,
      formatFailures,
      dimensionFailures,
      budgetFailures,
      licenseFailures,
      variantFailures,
      fontBundleFailures,
      duplicateGroupCount: dedupResult.groups.length,
    },
    formatChecks,
    dimensionChecks,
    sizeBudgetChecks,
    licenseChecks,
    duplicateGroups: dedupResult.groups,
    responsiveVariantChecks,
    fontBundle,
    optionalProviders,
    requiredActions,
    futureVerification,
    warnings,
    coverage: {
      headerOnlyInspection: true,
      remoteFetchesPerformed: 0,
      sourceFilesMutated: 0,
      unitConvention: "decimal-kb-1000-bytes",
      supportedFormats: ["png", "jpeg", "webp", "avif", "woff2"],
      partiallySupportedFormats: ["svg", "gif", "ico", "woff", "ttf", "otf"],
      optionalProviderFormats: ["mp4", "webm"],
    },
  };
}

/**
 * Custom summary projector for Envelope v1.1.0 offloading so critical failure counts
 * and codes remain inline even when the full report is offloaded to `.formforge/artifacts/`.
 */
function projectAssetsAuditSummary(data) {
  return {
    summary: true,
    manifestPath: data.manifestPath ?? null,
    projectId: data.projectId ?? null,
    auditSummary: data.summary ?? {},
    mandatoryFailureCount: data.summary?.mandatoryFailureCount ?? 0,
    mandatoryFailureCodes: data.summary?.mandatoryFailureCodes ?? [],
    warningCount: data.summary?.warningCount ?? 0,
    duplicateGroupCount: data.summary?.duplicateGroupCount ?? 0,
    fontBundleOk: data.fontBundle?.ok ?? true,
    requiredActions: Array.isArray(data.requiredActions) ? data.requiredActions.slice(0, 10) : [],
    coverage: data.coverage ?? {},
  };
}

function buildAssetsHelpData() {
  return {
    command: "assets",
    subcommands: ["audit"],
    usage: [
      "ff assets audit --manifest <path> --project <dir> [--json]",
    ],
    options: [
      "--manifest <path>   Path to visual-manifest.json (required)",
      "--project <dir>     Project root directory (default: cwd)",
      "--json[=bool]       Emit Envelope v1.1.0 JSON (default: true)",
      "--help              Show help for ff assets",
    ],
  };
}

/**
 * CLI command runner for `ff assets audit --manifest <path> --project <dir> [--json]`.
 *
 * @param {string[]} [argv]
 * @param {{ stdout?: { write: (s: string) => unknown }, stderr?: { write: (s: string) => unknown }, jsonMode?: boolean }} [opts]
 */
export async function runAssetsCommand(argv = [], opts = {}) {
  const timer = createTimer();
  const args = Array.isArray(argv) ? argv : [];

  try {
    if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
      const data = buildAssetsHelpData();
      const envelope = await buildEnvelope({
        command: "assets",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
      });
      return {
        envelope,
        exitCode: EXIT_CODES.OK,
        data,
        warnings: [],
        humanText: `Formforge Assets\n${data.usage.join("\n")}\n`,
      };
    }

    const subcommand = args[0];
    const subArgv = args.slice(1);

    if (subArgv.includes("--help") || subArgv.includes("-h")) {
      const data = buildAssetsHelpData();
      const envelope = await buildEnvelope({
        command: `assets ${subcommand}`,
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
      });
      return {
        envelope,
        exitCode: EXIT_CODES.OK,
        data,
        warnings: [],
        humanText: `Formforge Assets:${subcommand}\n${data.usage.join("\n")}\n`,
      };
    }

    if (subcommand !== "audit") {
      const envelope = buildErrorEnvelope({
        command: "assets",
        code: "BAD_ARGS",
        message: `Unknown assets subcommand "${subcommand}". Expected "audit".`,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: { subcommand, allowedSubcommands: ["audit"] },
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS, data: envelope.data, warnings: [] };
    }

    const parsed = parseArgs(subArgv, {
      options: {
        manifest: { type: "string", required: true },
        project: { type: "string", default: process.cwd() },
        json: { type: "boolean", default: true },
      },
      positionals: { min: 0, max: 0 },
    });

    const projectDir = resolveProjectRoot(parsed.options.project);
    if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
      const envelope = buildErrorEnvelope({
        command: "assets audit",
        code: "PROJECT_DIR_NOT_FOUND",
        message: `Project directory does not exist: ${parsed.options.project}`,
        exitCode: EXIT_CODES.BLOCKED,
        durationMs: timer.elapsedMs(),
        details: { projectDir: parsed.options.project },
      });
      return { envelope, exitCode: EXIT_CODES.BLOCKED, data: envelope.data, warnings: [] };
    }

    const manifestPath = path.isAbsolute(parsed.options.manifest)
      ? path.resolve(parsed.options.manifest)
      : path.resolve(projectDir, parsed.options.manifest);

    if (!fs.existsSync(manifestPath)) {
      const envelope = buildErrorEnvelope({
        command: "assets audit",
        code: "MANIFEST_NOT_FOUND",
        message: `Visual manifest file not found: ${parsed.options.manifest}`,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: { manifestPath },
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS, data: envelope.data, warnings: [] };
    }

    let manifestObj;
    try {
      manifestObj = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    } catch (err) {
      const envelope = buildErrorEnvelope({
        command: "assets audit",
        code: "INVALID_MANIFEST_JSON",
        message: `Invalid JSON in visual manifest: ${err instanceof Error ? err.message : String(err)}`,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: { manifestPath },
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS, data: envelope.data, warnings: [] };
    }

    const report = await auditVisualManifest(manifestObj, {
      projectDir,
      manifestPath,
    });

    const exitCode = report.summary.ok ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED;
    const envelopeWarnings = Array.isArray(report.warnings) ? report.warnings : [];
    const { warnings: _ignoredWarnings, ...reportData } = report;

    const envelope = await buildEnvelope({
      command: "assets audit",
      ok: exitCode === EXIT_CODES.OK,
      exitCode,
      durationMs: timer.elapsedMs(),
      data: reportData,
      warnings: envelopeWarnings,
      projectDir,
      summaryProjector: projectAssetsAuditSummary,
    });

    const humanLines = [
      `Formforge Assets Audit — ${report.projectId}`,
      `Status: ${report.summary.status} | Assets: ${report.summary.totalAssets} | Local Audited: ${report.summary.auditedLocalFiles}`,
      `Mandatory Failures: ${report.summary.mandatoryFailureCount} | Warnings: ${report.summary.warningCount} | Duplicate Groups: ${report.summary.duplicateGroupCount}`,
    ];
    if (report.summary.mandatoryFailureCodes.length > 0) {
      humanLines.push(`Failure Codes: ${report.summary.mandatoryFailureCodes.join(", ")}`);
    }

    return {
      envelope,
      exitCode,
      data: reportData,
      warnings: envelopeWarnings,
      humanText: `${humanLines.join("\n")}\n`,
    };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "assets audit",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS, data: envelope.data, warnings: [] };
    }

    if (err instanceof FormforgeError) {
      const envelope = buildErrorEnvelope({
        command: "assets audit",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: err.exitCode, data: envelope.data, warnings: [] };
    }

    const envelope = buildErrorEnvelope({
      command: "assets audit",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
      details: { errorName: err instanceof Error ? err.name : typeof err },
    });
    return { envelope, exitCode: EXIT_CODES.INTERNAL_ERROR, data: envelope.data, warnings: [] };
  }
}
