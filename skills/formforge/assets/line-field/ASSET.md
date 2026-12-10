---
id: FF-ASSET-0001
schema_version: 1
kind: asset
title: Contour field
summary: 21 cubic curves with gradually displaced control points.
category: graphics
status: active
compatibility: Inert local SVG. Keep bundled under the skill’s MIT license.
creator: FORMFORGE Contributors
provenance: Original SVG authored for the FORMFORGE Phase 03 pilot.
license: MIT
attribution: Preserve the bundled MIT copyright and license notice.
redistribution: ORIGINAL
modification_allowed: true
restrictions: MIT notice applies on redistribution.
file: field.svg
bytes: 1431
sha256: 427e4c7f732c4cc3eb797d295f2bfdf73a7a88dedcd80579fe4e772a7eb2a4f9
relations:
  COMPLEMENTS:
  - FF-TECH-0005
evidence:
- kind: static_inspection
  method: Original source and XML inspection
  scope: Local geometry and package rights declaration
  result: PASS
  limitations: Visual inspection does not certify accessibility.
---

# Contour field

[SVG source](field.svg) uses fixed paths that follow a quadratic displacement across
successive curves. Tune the number of paths, curve control points, stroke width and
opacity. Crop it away from reading areas. Use it decoratively and retain a solid ground.
It depicts a fictional material signal, not measurement data.

## Related knowledge

- COMPLEMENTS [FF-TECH-0005](../../atlas/materials/procedural-line-field.md).
