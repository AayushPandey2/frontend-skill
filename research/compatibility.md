# Host compatibility

Status describes observations in this workspace. Only Codex generated the public trials. No cross-agent score is available.

|Host|Status|Evidence and limit|
|---|---|---|
|Codex CLI 0.172.0|partially tested|Fresh CLI sessions read staged instructions and generated the pilot pages. A clean .agents/skills copy was invoked for critique and loaded the correct playbook and version. [Sanitized trace](../evals/reports/codex-install.jsonl). Automatic activation accuracy over mixed prompts is UNVERIFIED.|
|GitHub Copilot CLI 1.0.117|partially tested|The skill appeared via the project .github/skills copy and `copilot skill list`. Generation and permission differences UNVERIFIED.|
|Antigravity|unverified|Desktop executable present. The help invocation opened the app. No discovery or generation test.|
|Claude Code|unverified|No claude executable on PATH.|
|Gemini CLI|unverified|No gemini executable on PATH.|
|Cursor|unverified|No cursor or cursor-agent executable on PATH.|
|OpenCode|unverified|No opencode executable on PATH.|

## Repeat the smoke test

Stage the directory in an empty project, exclude any stale global copy, and start a clean host session. Request the path and version, a read-only critique, an unknown command and a narrow implementation. Compare file changes with authorized scope, then repeat without explicitly naming the skill to measure discovery. Where a client reserves slash commands, send the command as ordinary text. Keep host-specific registration outside the portable runtime.
