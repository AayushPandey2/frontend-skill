import { badArgs } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { safeSlug } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";
import { classifyDomainProfile, classifyExperienceArchetype } from "./domains.mjs";

export function normalizeBrief(input, opts = {}) {
  const rawObj = typeof input === "string" ? { rawBrief: input } : { ...input };
  const rawText = String(rawObj.rawBrief || rawObj.brief || "").trim();
  if (!rawText) {
    throw badArgs("Brief text is required");
  }

  const domainInfo = classifyDomainProfile(rawText);
  const archetype = rawObj.experienceArchetype || classifyExperienceArchetype(rawText, domainInfo);
  const audienceMatch = rawText.match(/\bfor\s+([^.,;]+)/i)?.[1]?.trim() || null;
  const actionMatch =
    rawText.match(/\b(?:explore|compare|filter|inspect|configure|book|buy|start|run|select|view|read|manage)\b[^.!?]*/i)?.[0]?.trim() ||
    "Explore capabilities and complete primary task";

  const unknownList = Array.isArray(rawObj.knownUnknowns) ? [...rawObj.knownUnknowns] : [];
  const clientPhotos = rawObj.assetAvailability?.clientPhotos || rawObj.assets?.photos || [];
  const clientLogos = rawObj.assetAvailability?.clientLogos || rawObj.assets?.logos || [];
  if (clientPhotos.length === 0 && !unknownList.includes("client-photography-not-supplied")) {
    unknownList.push("client-photography-not-supplied");
  }
  if (!rawObj.brand && !rawObj.assetAvailability?.brandGuide && !unknownList.includes("brand-guidelines-not-supplied")) {
    unknownList.push("brand-guidelines-not-supplied");
  }

  const routes = Array.isArray(rawObj.routes) && rawObj.routes.length > 0
    ? rawObj.routes.map((r, i) => ({
        id: r.id || safeSlug(r.path, `route-${i + 1}`),
        path: r.path || "/",
        title: r.title || "Home",
        assertions: Array.isArray(r.assertions) ? r.assertions : [],
      }))
    : [
        {
          id: "home",
          path: "/",
          title: rawObj.title || rawText.split(/[.!?]/)[0].slice(0, 60),
          assertions: [
            {
              id: "primary-action",
              type: "click_selector",
              selector: "[data-ff-trigger]",
              expectText: "",
            },
          ],
        },
      ];

  const normalized = {
    schemaVersion: "5.0.0",
    id: rawObj.id || safeSlug(rawText.slice(0, 40), "brief"),
    runId: opts.runId || rawObj.runId || "run-001",
    producer: "formforge/planning/brief",
    inputDigest: sha256(rawObj),
    createdAt: new Date().toISOString(),
    rawBrief: rawText,
    audience: rawObj.audience ?? audienceMatch,
    domain: rawObj.domain || domainInfo.primary,
    secondaryDomains: rawObj.secondaryDomains || domainInfo.secondary,
    experienceArchetype: archetype,
    primaryUserTask: rawObj.primaryUserTask || rawObj.action || actionMatch,
    contentFacts: Array.isArray(rawObj.contentFacts)
      ? rawObj.contentFacts
      : rawText.split(/[.!?]/).map((s) => s.trim()).filter(Boolean),
    constraints: Array.isArray(rawObj.constraints) ? rawObj.constraints : [],
    stack: rawObj.stack || rawObj.framework || "vanilla",
    userPins: rawObj.userPins || {},
    assetAvailability: {
      clientPhotos,
      clientLogos,
      brandGuide: rawObj.assetAvailability?.brandGuide || null,
    },
    motionProfile: rawObj.motionProfile || rawObj.motion || domainInfo.profile.defaultMotionProfile,
    routes,
    knownUnknowns: unknownList,
  };

  return assertSchema("brief", normalized, "plan/brief.json");
}
