import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { verifyControlInteraction, TRANSITION_STATUSES } from "../../skills/formforge/scripts/lib/verify/probe-v3.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const FF_BIN = path.join(path.resolve(TEST_DIR, "../.."), "skills/formforge/scripts/ff.mjs");

const ASYNC_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Async Transition Bench</title></head>
<body>
  <button id="async-save" type="button">Commit Asynchronous Change</button>
  <div id="save-status" role="status" hidden>Pending</div>
  <script>
    document.getElementById("async-save").addEventListener("click", () => {
      setTimeout(() => {
        const st = document.getElementById("save-status");
        st.hidden = false;
        st.textContent = "Committed after 650ms";
      }, 650);
    });
  </script>
</body>
</html>`;

describe("Live Chromium TC-02 async expected-state waiter (alpha.5)", () => {
  it("succeeds on >400ms transition (650ms) cleanly and exits early before 2500ms budget", async (t) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(ASYNC_HTML);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${server.address().port}`;
    const backend = await createBrowserBackend({ url });

    t.after(async () => {
      await backend.close();
      await new Promise((res) => server.close(res));
    });

    const page = await backend.openPage();
    await page.navigate(url);
    const passRes = await verifyControlInteraction(
      page,
      { selector: "#async-save", tagName: "button" },
      {
        route: "/",
        expected: { visibleTarget: "#save-status", textContains: "Committed after 650ms" },
        settleTimeoutMs: 2500,
        pollIntervalMs: 30,
      },
    );
    assert.equal(passRes.passed, true);
    assert.equal(passRes.status, TRANSITION_STATUSES.VERIFIED_TRANSITION);
    assert.ok(passRes.elapsedMs >= 420 && passRes.elapsedMs < 2000, `Expected early-exit (>400ms and <2000ms), got ${passRes.elapsedMs}ms`);

    // Tight timeout below 650ms must honestly fail as TIMEOUT
    await page.navigate(url);
    const timeoutRes = await verifyControlInteraction(
      page,
      { selector: "#async-save", tagName: "button" },
      {
        route: "/",
        expected: { visibleTarget: "#save-status", textContains: "Committed after 650ms" },
        settleTimeoutMs: 200,
        pollIntervalMs: 25,
      },
    );
    assert.equal(timeoutRes.passed, false);
    assert.equal(timeoutRes.status, TRANSITION_STATUSES.TIMEOUT);
    await page.close();

    // CLI rejects out-of-range --settle-timeout-ms and --max-routes with exit 2
    const badSettle = spawnSync(process.execPath, [FF_BIN, "verify", "--url", url, "--settle-timeout-ms", "10"], { encoding: "utf8" });
    assert.equal(badSettle.status, 2);
    const badRoutes = spawnSync(process.execPath, [FF_BIN, "verify", "--url", url, "--max-routes", "999"], { encoding: "utf8" });
    assert.equal(badRoutes.status, 2);
  });
});
