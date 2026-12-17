import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  HUE_COLLISION_THRESHOLD_DEG,
  checkHueCollision,
  circularHueDistance,
  readTokenHistory,
  recordTokenHistory,
} from "../../skills/formforge/scripts/lib/tokens/history.mjs";

const tmpDirs = [];

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-history-test-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const d = tmpDirs.pop();
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe("tokens/history — circular hue distance, bounded storage, and advisory collisions", () => {
  it("computes exact circular hue distance including 359° vs 1° wrap-around and null achromatic handling", () => {
    assert.equal(HUE_COLLISION_THRESHOLD_DEG, 15);
    assert.equal(circularHueDistance(359, 1), 2);
    assert.equal(circularHueDistance(1, 359), 2);
    assert.equal(circularHueDistance(0, 180), 180);
    assert.equal(circularHueDistance(10, 350), 20);
    assert.equal(circularHueDistance(370, 10), 0);
    assert.equal(circularHueDistance(null, 120), null);
    assert.equal(circularHueDistance(120, null), null);
    assert.equal(circularHueDistance(null, null), null);
  });

  it("detects advisory hue collisions within 15° and suppresses when preserveBrand is true or seed is achromatic", () => {
    const history = [
      { seedHex: "#ff0044", oklch: { L: 0.6, C: 0.22, H: 359 }, timestamp: "2026-12-16T00:00:00.000Z" },
      { seedHex: "#1177cc", oklch: { L: 0.55, C: 0.14, H: 245 }, timestamp: "2026-12-16T01:00:00.000Z" },
    ];

    // Wrap-around collision: 1° vs 359° (distance 2° < 15°)
    const hit = checkHueCollision({ L: 0.6, C: 0.2, H: 1 }, history);
    assert.equal(hit.collision, true);
    assert.equal(hit.advisoryOnly, true);
    assert.equal(hit.suppressed, false);
    assert.equal(hit.nearest.distanceDeg, 2);
    assert.equal(hit.collisions.length, 1);
    assert.ok(typeof hit.advisory === "string" && hit.advisory.length > 0);

    // Suppressed when preserveBrand: true
    const suppressed = checkHueCollision({ L: 0.6, C: 0.2, H: 1 }, history, { preserveBrand: true });
    assert.equal(suppressed.collision, false);
    assert.equal(suppressed.suppressed, true);
    assert.equal(suppressed.reason, "preserve-brand-enabled");

    // Clear when far from all previous hues
    const clear = checkHueCollision({ L: 0.6, C: 0.15, H: 140 }, history);
    assert.equal(clear.collision, false);
    assert.equal(clear.collisions.length, 0);

    // Achromatic seed never collides
    const achromatic = checkHueCollision({ L: 0.5, C: 0, H: null }, history);
    assert.equal(achromatic.collision, false);
    assert.equal(achromatic.reason, "achromatic-seed");
  });

  it("persists project-local bounded history atomically under <project>/.formforge/history.json", () => {
    const projectDir = makeTempProject();
    const initial = readTokenHistory(projectDir);
    assert.deepEqual(initial.entries, []);

    for (let i = 0; i < 6; i += 1) {
      recordTokenHistory(
        projectDir,
        {
          seedHex: `#00000${i}`,
          oklch: { L: 0.5, C: 0.1, H: i * 40 },
        },
        { maxEntries: 4 },
      );
    }

    const after = readTokenHistory(projectDir);
    assert.equal(after.entries.length, 4);
    assert.equal(after.entries[0].seedHex, "#000002");
    assert.equal(after.entries[3].seedHex, "#000005");
    assert.equal(fs.existsSync(path.join(projectDir, ".formforge", "history.json")), true);
  });
});
