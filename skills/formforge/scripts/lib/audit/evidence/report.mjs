import { assertSchema } from "../../core/schema.mjs";
import { writeJsonAtomic } from "../../core/io.mjs";

export function makeFinding({
  ruleId,
  inspectorId,
  status,
  severity = "blocker",
  route = "/",
  viewport = 1440,
  state = "initial",
  instanceId = null,
  observed = {},
  expected = "",
  evidencePointer = "",
  evidenceHash = "",
  reproducibleConditions = {},
  correctionHint = "",
}) {
  return {
    ruleId,
    inspectorId,
    status,
    severity,
    route,
    viewport,
    state,
    instanceId,
    observed,
    expected,
    evidencePointer,
    evidenceHash,
    reproducibleConditions,
    correctionHint,
  };
}

export function writeFindingsReport(outPath, { runId, environment, findings }) {
  const doc = assertSchema(
    "findings",
    {
      schemaVersion: "5.0.0",
      runId,
      createdAt: new Date().toISOString(),
      environment,
      findings,
    },
    "reports/findings.json",
  );
  writeJsonAtomic(outPath, doc);
  return doc;
}
