import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FONT_AUDIT_STATUS,
  classifyNodeFontAudit,
  parseFontFamilyList,
  verifyRenderedFonts,
} from "../../skills/formforge/scripts/lib/verify/fonts-cdp.mjs";
import { validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";

function assertValidIssues(issues) {
  assert.ok(Array.isArray(issues));
  for (const issue of issues) {
    const res = validateSchema("issue", issue);
    assert.equal(res.valid, true, `Invalid issue ${issue.id}: ${JSON.stringify(res.errors)}`);
  }
}

describe("verify/fonts-cdp — Declared vs Loaded vs Rendered Platform Fonts", () => {
  it("parses CSS font-family stacks accurately including quoted names", () => {
    assert.deepEqual(
      parseFontFamilyList(`"JetBrains Mono", 'IBM Plex Sans', system-ui, -apple-system, sans-serif`),
      ["JetBrains Mono", "IBM Plex Sans", "system-ui", "-apple-system", "sans-serif"],
    );
    assert.deepEqual(parseFontFamilyList(""), []);
  });

  it("distinguishes declared, loaded, and actuallyRendered and never fails intentional system stacks or multilingual glyph fallback", () => {
    const systemStack = classifyNodeFontAudit({
      tagName: "p",
      selector: "body > p",
      textSample: "Operational telemetry",
      declaredFontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      documentFonts: [],
      platformFonts: [{ familyName: "DejaVu Sans", isCustomFont: false, glyphCount: 20 }],
      cdpAvailable: true,
    });
    assert.equal(systemStack.classification, FONT_AUDIT_STATUS.INTENTIONAL_SYSTEM_FONT);
    assert.equal(systemStack.ok, true);

    const glyphFallback = classifyNodeFontAudit({
      tagName: "h1",
      selector: "main > h1",
      textSample: "Hello 東京 🚀",
      declaredFontFamily: '"Inter", sans-serif',
      documentFonts: [{ family: "Inter", status: "loaded", weight: "400", style: "normal" }],
      platformFonts: [
        { familyName: "Inter", isCustomFont: true, glyphCount: 5 },
        { familyName: "Noto Sans CJK JP", isCustomFont: false, glyphCount: 2 },
        { familyName: "Noto Color Emoji", isCustomFont: false, glyphCount: 1 },
      ],
      cdpAvailable: true,
    });
    assert.equal(glyphFallback.classification, FONT_AUDIT_STATUS.GLYPH_FALLBACK);
    assert.equal(glyphFallback.ok, true);

    const pureCjkFallback = classifyNodeFontAudit({
      tagName: "p",
      selector: "p.jp",
      textSample: "東京の天気",
      declaredFontFamily: '"Inter", sans-serif',
      documentFonts: [{ family: "Inter", status: "loaded", weight: "400", style: "normal" }],
      platformFonts: [{ familyName: "Noto Sans CJK JP", isCustomFont: false, glyphCount: 5 }],
      cdpAvailable: true,
    });
    assert.equal(pureCjkFallback.classification, FONT_AUDIT_STATUS.GLYPH_FALLBACK);
    assert.equal(pureCjkFallback.ok, true);
  });

  it("detects MISSING_REQUIRED_WEBFONT and UNEXPECTED_FALLBACK accurately", () => {
    const missing = classifyNodeFontAudit({
      tagName: "h1",
      selector: "h1.display",
      textSample: "Editorial Monograph",
      declaredFontFamily: '"Fraunces", Georgia, serif',
      documentFonts: [{ family: "Fraunces", status: "error", weight: "600", style: "normal" }],
      platformFonts: [{ familyName: "Georgia", isCustomFont: false, glyphCount: 18 }],
      cdpAvailable: true,
    });
    assert.equal(missing.classification, FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT);
    assert.equal(missing.ok, false);
    assert.equal(missing.declared.primary, "Fraunces");
    assert.equal(missing.loaded.primaryStatus, "error");
    assert.equal(missing.actuallyRendered[0].familyName, "Georgia");

    const unexpected = classifyNodeFontAudit({
      tagName: "button",
      selector: "button.cta",
      textSample: "Deploy Release",
      declaredFontFamily: '"BrandDisplay", sans-serif',
      documentFonts: [],
      platformFonts: [{ familyName: "DejaVu Sans", isCustomFont: false, glyphCount: 14 }],
      cdpAvailable: true,
    });
    assert.equal(unexpected.classification, FONT_AUDIT_STATUS.UNEXPECTED_FALLBACK);
    assert.equal(unexpected.ok, false);
  });

  it("verifies platform fonts via CDP CSS.enable and CSS.getPlatformFontsForNode", async () => {
    const cdpCalls = [];
    const mockPage = {
      async evaluate() {
        return {
          nodes: [
            {
              tagName: "h1",
              selector: "main > h1",
              textSample: "Chronos Observatory",
              declaredFontFamily: '"Fraunces", serif',
            },
            {
              tagName: "p",
              selector: "main > p",
              textSample: "Telemetry stream online",
              declaredFontFamily: '"Inter", sans-serif',
            },
            {
              tagName: "code",
              selector: "pre > code",
              textSample: "ff verify --url http://127.0.0.1:4173",
              declaredFontFamily: "ui-monospace, monospace",
            },
          ],
          documentFonts: [
            { family: "Fraunces", status: "loaded", weight: "600", style: "normal" },
            { family: "Inter", status: "error", weight: "400", style: "normal" },
          ],
        };
      },
      async sendCdp(method, params) {
        cdpCalls.push({ method, params });
        if (method === "DOM.enable" || method === "CSS.enable") return {};
        if (method === "DOM.getDocument") return { root: { nodeId: 1 } };
        if (method === "DOM.querySelector") {
          if (params.selector === "main > h1") return { nodeId: 101 };
          if (params.selector === "main > p") return { nodeId: 102 };
          if (params.selector === "pre > code") return { nodeId: 103 };
          return { nodeId: 0 };
        }
        if (method === "CSS.getPlatformFontsForNode") {
          if (params.nodeId === 101) {
            return { fonts: [{ familyName: "Fraunces", isCustomFont: true, glyphCount: 19 }] };
          }
          if (params.nodeId === 102) {
            return { fonts: [{ familyName: "DejaVu Sans", isCustomFont: false, glyphCount: 23 }] };
          }
          if (params.nodeId === 103) {
            return { fonts: [{ familyName: "DejaVu Sans Mono", isCustomFont: false, glyphCount: 36 }] };
          }
        }
        return null;
      },
    };

    const report = await verifyRenderedFonts(mockPage, {
      route: "/",
      viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
    });

    assert.equal(report.cdpAvailable, true);
    assert.equal(report.ok, false);
    assert.equal(report.status, FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT);
    assert.equal(report.summary.VERIFIED_WEBFONT, 1);
    assert.equal(report.summary.MISSING_REQUIRED_WEBFONT, 1);
    assert.equal(report.summary.INTENTIONAL_SYSTEM_FONT, 1);
    assert.ok(cdpCalls.some((c) => c.method === "CSS.enable"));
    assert.ok(cdpCalls.some((c) => c.method === "CSS.getPlatformFontsForNode"));
    assertValidIssues(report.issues);
  });

  it("reports UNVERIFIED_CDP_UNAVAILABLE honestly when sendCdp is unsupported", async () => {
    const degradedPage = {
      async evaluate() {
        return {
          nodes: [
            {
              tagName: "h1",
              selector: "h1",
              textSample: "Offline Page",
              declaredFontFamily: '"Inter", sans-serif',
            },
          ],
          documentFonts: [{ family: "Inter", status: "loaded", weight: "400", style: "normal" }],
        };
      },
      async sendCdp() {
        return { supported: false };
      },
    };

    const report = await verifyRenderedFonts(degradedPage, { route: "/offline" });
    assert.equal(report.cdpAvailable, false);
    assert.equal(report.status, FONT_AUDIT_STATUS.UNVERIFIED_CDP_UNAVAILABLE);
    assert.equal(report.nodes[0].actuallyRendered, null);
    assert.equal(report.issues.length, 1);
    assert.equal(report.issues[0].ruleId, "UNVERIFIED_CDP_UNAVAILABLE");
    assert.equal(report.issues[0].status, "UNVERIFIED");
    assertValidIssues(report.issues);
  });
});
