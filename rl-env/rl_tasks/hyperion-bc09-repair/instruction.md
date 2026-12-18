# Mechanical CAD Assembly Repair — hyperion-bc09-repair

## Objective

Repair the Three.js offline mechanical CAD assembly in `/app` so that all physical clearance, support connectivity, exploded-view separation, disassembly dependency DAG, topology, Metric UV0, and PBR rendering requirements are satisfied.

## Initial State

The starter workspace in `/app` builds and renders an offline Three.js WebGL2 application (`dist/index.html`), with the following assembly defects to resolve:
- Severe inter-part static penetrations between subassembly components.
- Disconnected floating part(s) lacking physical support back to domain anchors (`multi_root`, tolerance `2 mm`).
- Collapsed exploded-view trajectories causing part overlaps and terminal gap violations at `t = 1.0` (minimum gap `5 mm`).
- Incomplete or stripped `blockedBy` disassembly prerequisite DAG.

## Editable Scope & Protected Files

- **Editable**: `/app/src/**`
- **Protected (do not modify)**: `/app/scripts/build.mjs`, `/app/package.json`, `/app/package-lock.json`, `/app/assets/**`, `/app/refs/**`

## Completion Requirements

1. Rebuild the single-file offline bundle via `npm run build` so `/app/dist/index.html` (< 10 MB, zero external requests, zero runtime errors) matches the editable source tree exactly.
2. Achieve zero severe static penetrations, zero floating parts under non-penetrating support connectivity, and zero collisions at full explosion (`t = 1.0`) with zero roundtrip drift (`0 -> 1 -> 0`).
3. Maintain an acyclic, non-trivial `blockedBy` disassembly DAG, positive outward winding, finite non-degenerate Metric UV0, and profile PBR policy (`spacecraft-starship`, `pbrFamiliesMin = 3`).
4. Preserve interactive workbench controls exposed on `window.__CAD_APP__` (explode, standalone isolation, section cut, workbench/orthographic views, and clean reset).

## Acceptance

The verifier independently inspects the rebuilt offline HTML in headless Chromium (CPU SwiftShader) and audits world-space triangles from `src/model.js` using Dual-BVH geometry checks. Acceptance requires `Q >= 80` (10/90 general/task rubric, integer weights, 0-4 anchors) and all required gates passing.
