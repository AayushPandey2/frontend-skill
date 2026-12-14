import { limits } from "./core.mjs";
export const causes = [
  "brief interpretation",
  "art direction",
  "selection",
  "catalog quality",
  "composition",
  "implementation",
  "motion",
  "audit",
  "policy",
  "framework adapter",
  "context routing",
];
export function next(history, trial) {
  if (
    history.length >= limits.max_iterations ||
    (history.length >= limits.stagnant_limit &&
      history.slice(-limits.stagnant_limit).every((x) => !x.improved))
  )
    throw Error("Stop iteration cycle");
  if (
    !causes.includes(trial.cause) ||
    !trial.hypothesis ||
    !trial.fixture ||
    !trial.beforeHash ||
    !trial.afterHash ||
    trial.beforeHash === trial.afterHash ||
    ![trial.before, trial.after].every(Number.isFinite)
  )
    throw Error("Incomplete experiment");
  const improved =
    trial.after - trial.before >= limits.min_meaningful_score_delta &&
    trial.focused === true &&
    trial.regression === true &&
    trial.freshBuild === true;
  return [
    ...history,
    { ...trial, improved, decision: improved ? "retain" : "revert" },
  ];
}
