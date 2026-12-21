import { test } from "node:test";
import assert from "node:assert/strict";

import { loadSchema, validateWithSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { lintCopy } from "../../skills/formforge/scripts/lib/verify/copy-lint.mjs";

const issueSchema = loadSchema("issue");

function assertIssuesValid(issues) {
  for (const issue of issues) {
    const res = validateWithSchema(issueSchema, issue);
    assert.equal(res.valid, true, `Issue ${issue.id} failed schema validation: ${JSON.stringify(res.errors)}`);
  }
}

test("copy-lint: detects Lorem ipsum, unresolved templates, placeholder markers, empty CTAs, and missing button text", () => {
  const res = lintCopy({
    route: "/pricing",
    viewport: { width: 390, height: 844 },
    textBlocks: [
      { selector: "p.intro", tagName: "p", text: "Lorem ipsum dolor sit amet for your team." },
      { selector: "span.price", tagName: "span", text: "Plan starts at {{plan.monthlyPrice}} or ${currencyCode}/mo" },
      { selector: "div.note", tagName: "div", text: "[INSERT BILLING COPY] TODO: update annual tier" },
    ],
    controls: [
      { selector: "a.cta-primary", tagName: "a", role: "link", text: "   ", accessibleName: "", visible: true, isCTA: true },
      { selector: "button.icon-only-broken", tagName: "button", role: "button", text: "", accessibleName: "", visible: true },
      { selector: "button.icon-only-ok", tagName: "button", role: "button", text: "", accessibleName: "Close dialog", visible: true },
    ],
  });

  assert.equal(res.ok, false);
  assertIssuesValid(res.issues);
  const rules = new Set(res.issues.map((i) => i.ruleId));
  assert.ok(rules.has("COPY_LOREM_IPSUM"));
  assert.ok(rules.has("COPY_UNRESOLVED_TEMPLATE"));
  assert.ok(rules.has("COPY_PLACEHOLDER_MARKER"));
  assert.ok(rules.has("COPY_EMPTY_CTA"));
  assert.ok(rules.has("COPY_MISSING_ACCESSIBLE_LABEL"));
  assert.equal(res.counts.emptyLabels, 2);
});

test("copy-lint: supports non-English and RTL text cleanly without false positives", () => {
  const res = lintCopy({
    route: "/ar",
    textBlocks: [
      { selector: "h1", tagName: "h1", dir: "rtl", lang: "ar", text: "مرحباً بكم في منصة التحليل الهندسي" },
      { selector: "p.jp", tagName: "p", lang: "ja", text: "設計システムの検証を安全に実行します。" },
      { selector: "p.he", tagName: "p", dir: "rtl", lang: "he", text: "מערכת עיצוב מהירה ונגישה לכל הצוות" },
    ],
    controls: [
      { selector: "button.rtl-cta", tagName: "button", text: "ابدأ الآن", visible: true },
      { selector: "a.jp-link", tagName: "a", text: "詳細を見る", visible: true, isCTA: true },
    ],
  });

  assert.equal(res.ok, true);
  assert.deepEqual(res.issues, []);
});

test("copy-lint: avoids false positives on code/technical snippets and does not ban subjective marketing phrases", () => {
  const res = lintCopy({
    route: "/docs",
    textBlocks: [
      { selector: "pre.snippet", tagName: "pre", insideCode: true, text: "const msg = `Hello ${user.name}`; // TODO: example" },
      { selector: "code.inline", tagName: "code", text: "{{ mustache_variable }}" },
      { selector: "section.hero p", tagName: "p", text: "Unlock your potential and revolutionize your workflow in today's fast-paced world." },
    ],
    html: `
      <main>
        <p>Use syntax like <code>{{item.id}}</code> or <pre>const x = \${value}; // TODO: sample</pre> in templates.</p>
        <button aria-label="Copy snippet"></button>
      </main>
    `,
    controls: [
      { selector: "button.copy", tagName: "button", text: "", ariaLabel: "Copy snippet", visible: true },
    ],
  });

  assert.equal(res.ok, true);
  assert.deepEqual(res.issues, []);
});
