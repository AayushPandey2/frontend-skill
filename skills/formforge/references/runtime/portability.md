# Portability Contract

`skills/formforge/` is the sole canonical distribution unit for Formforge.

- Resolve every internal policy, schema, reference, kit, and catalog path from the installed skill root via `import.meta.dirname`.
- Never require access to the repository root, Git metadata, or development-only directories (`tools/`, `studio/`, `tests/`).
- Resolve target project paths strictly from an explicit validated `--project` root using path-traversal guards.
- Exclude `.formforge/`, audit workspaces, and raw provenance archives from client build output and HTTP serving.
