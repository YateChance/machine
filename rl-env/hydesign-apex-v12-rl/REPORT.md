# Release verification — 2026-12-16

Linux x86-64, Node 22.23.5, Chromium 159.0.8154.6, SwiftShader. The two primary runs used offline scoring. The starter rendered normally and failed all ten repair checks. The repaired build passed all ten and every measured gate.

| Run | Status | Measured | Reward | Elapsed |
| --- | --- | ---: | ---: | ---: |
| Starter | VALID | 0/75 | 0 | 46.920 s |
| Repaired | VALID | 75/75 | 1 | 51.272 s |

The source catalogue produces 453 instances and 139 part numbers, not the intake estimate of 451 and 138. The repaired scene bound all 453 IDs to rendered meshes. It had 991,526 physical triangles, no failed UV triangles, six mapped finishes, four tyre minima at −0.20 mm and 120.5 mm floor clearance. The front tyre envelope cleared the sampled fenders and liners by at least 26.62 mm. All eight module extractions returned without measured translation drift.

The repaired main view issued 2,616 draws versus 7 with the root hidden. Readback changed by 152,348 pixels on hide and 179,930 on orbit; independent screen captures changed by 146,164 and 200,234 pixels. Both 1280 × 720 sheets were inspected. The repaired sheet shows the full car, engine bay, complete extraction, isolated engine, front wheel stack and four engineering panes without blank or misplaced panels. Both replays reproduced all seven image hashes for their respective runs.

## Regression record

- Source hygiene: 21/21. Extracted archive: 23/23, including closed file identity. Math and scoring tests: 8/8. A fresh locked install reproduced both HTML files byte for byte.
- Controlled cases: 12/12 matched `captures/calibration_report.json`; slowest run 68.508 s. The six single-defect variants each lost exactly their intended row. A failed row reduces dense reward; it does not automatically veto acceptance.
- Empty and flat submissions received confirmed zeros. Fabricated diagnostics did not raise the starter score. Judge outage exhausted three attempts, returned exit 2 and left no reward file.
- `captures/terminal_checks.json` additionally covers stale HTML, compilation and runtime errors, nonfinite vertices, an opaque overlay and a missing browser executable.

Archive: `dist/apex-v12-cad-harbor.tar.gz`, 1,413,774 bytes compressed; 248,622 uncompressed bytes outside `environment/` including the manifest. SHA-256: `4e706a9374b73e401075bd66191df982fdcd19cdafbe20b7e56eadc6a45c9798`.

## Scope

These are host CPU runs, not a container or scheduler execution. No container engine was available. The 25-point reviewer path was exercised with response fixtures and an unreachable endpoint, not a live visual review. No model rollout or blind calibration is claimed. The 53-line template parses as three model entries; the external field-order example was not supplied for comparison. Swept clearance is sampled, not a continuous collision proof. Browser instrumentation and source rebinding are evidence checks, not a security boundary against arbitrary hostile scripts.
