# Phase 1 · interface freeze

Scale and silhouette authority: supplied `hero_props_industrial_ref.jpg` and P1 work order, not a reproduction of a branded product. Right-handed mm, +Y up, +Z service side, origin at floor, seconds, positive angles right-handed. CAD envelope targets are estimates. Ring and hinge fits are demonstrator dimensions, not pressure or electrical ratings.

Family references (for construction only):

* AVK, 55/26-003, flanged valve, p. 2, sections A–D, handwheel, bonnet and stem stack: https://files.avkvalves.com/updated-ftp/downloads/55-26-003_avk021_en%202414_546650.pdf
* Southco, 97 over-center draw latch, catalog pp. 330–332, spring/lever/keeper separation: https://files.southco.com/static/Literature/97.en.pdf . The larger bent-wire version on the crate uses custom dimensions.
* nVent HOFFMAN, compact enclosure family, mounting plate and double-bit lock: https://devinstance.nvent.com/en-lt/hoffman/products/mild-steel-single-door-compact-enclosure-mks-0
* No model-specific OEM fit or hidden wiring dimensions assumed. The ornamental ironwork, drum closures, internal layout, nonfunctional can storage and wear are original interpretations based on the supplied design and work order.

|Chain / trait|BOM prefix, interface, removal order|Witness and negative check|
|---|---|---|
|Showcase / support|one floor datum per prop, no shared pedestal; rail spacing from transformed surfaces|lineup, unknown selection and nonselected matrix comparison|
|Sheet metal / optics|vending_machine: case → tray → 6 cans per row; flap swings inward, luminaires separate from clamps|neon, outlet travel, detached lead|
|Cast tower / optics|streetlamp: octagonal foot → fluted shaft → socket → pane cage → cap → finial|lamp close-up, roof seating|
|Fastener / latch|ammo_crate: disengage twin bails, X pin, then rotate lid towards −Z, or withdraw pins axially before splitting leaves|latch, missing pin and skew tests|
|Sheet metal / closures|oil_drum: spun shell → top head → bosses → seals → threaded plugs|bung, section and screw clearance|
|Harness / hinge|junction_box: separate base sockets → straight paired conduits → glands → harness; external Y pivots, swing towards +Z|breaker detail, post-only cable ends|
|Pipework / screw|pipe_manifold: shoe → riser → elbow → valve → outlet; free studs before separating flanges, brass indicator and two independent drapes|flange, cable end and full-turn tests|

All props use hero-prop-showcase, joinery-fastener and material-states. Additional traits: sheet-metal-enclosure, electronics-harness, cyber-neon-optics, manifold-boolean. No simulated fluid, refrigeration, live electricity or load rating. In a 4 mm/rev valve drive 360° gives 4 mm and 720° gives 8 mm. A lid point 420 mm ahead of its X pin rises 297.0 mm at 45° and 418.4 mm at 95° (without initial vertical offset). The box door swings around a negative Y axis. Pin and cable bodies are separate inspection items. Phase 1 excludes the four fantasy objects, turntable film and game-engine LODs.

## Phase 2 · construction and interface freeze

The two supplied hero photographs define the material language. The macro witnesses in `refs/studies` are crops, not new measurements. The geometry is an original kit, not an OEM replica. No factory drawings were available for the depicted lock, tap, knots, turned pedestal or waxwork. Their hidden geometry and dimensions are design estimates. No claim of load, weather, locking or pressure performance.

* [ISC, Barrel Anatomy, p. 1](https://www.iscbarrels.com/wp-content/uploads/2022/10/ISC-Barrels-Asset-Library-PDFs_07.pdf) and [Barrel Assembly, crozing and hooping](https://www.iscbarrels.com/barrel-assembly/). The short horizontal tavern variant uses four bands per the brief, not the larger industrial barrel's hoop count.
* [ABUS 100/80, technical drawing](https://www.abus.com/int/Commercial-Security/Industrial-padlocks/Padlock-finder/Hasps/100-80): hinge and eye reference only. The kit's arched lid and forged captive lock do not use the catalogue dimensions.
* [Panther Primitives, Catalog 27, pp. 32–33](https://www.pantherprimitives.com/catalog27/Catalog27web.pdf#page=32): ridge, canvas and ground rigging. Crossed end timbers and lamp follow the supplied fantasy image.
* [Round table with fluted leg, assembly instruction p. 2](https://images.thdstatic.com/catalog/pdfImages/af/af90faf9-ea18-42e0-8c49-5b57713fbd3c.pdf#page=2): pedestal assembly sequence. The carved mortised feet and bearer section are bespoke.

|Added system / trait|Interfaces and work order|Positive / negative witness|
|---|---|---|
|oak_barrel / joinery-fastener|Grounded transverse saddles, longitudinal tenons, coopered Z staves held under taper bands. Withdraw bung, stand and hoops before radial spread. Tap turns about +Y.|Head and hoop contact, 0/45/90° stop; lost band or out-of-range travel. Tap crop.|
|treasure_chest / manifold-boolean, joinery-fastener|X journals behind the rear arris. Captive lock and front latch clear before lid travel. Withdraw both pins along X before leaves separate.|Check registration and 0.25 mm radial play; missing pin fault. Lock crop. A point 440 mm forward rises 311.1 mm at 45°, 438.3 mm at 85°.|
|camp_tent / joinery-fastener|Shoe → A timber → ridge → lined canvas; rope tie to four driven pegs. Separate rigging before fabric. Pendant fixed to front bracket.|Independent ground contacts, closed cloth, thimble contact and detached-end test. Lantern crop. No dynamic wind model.|
|tavern_table_set / joinery-fastener|Two ground trees: feet → turned post → bearer → seven boards → lighting; stool legs, rails, pins and seat.|Post and candle contact, missing support. Wax crop. No thermal simulation.|

All four inherit hero-prop-showcase; electronics-harness remains industrial only. Check each domain and the transformed full layout against the unchanged hero-prop-kit 4.5 profile. Source of truth for measured status: `captures/final/spatial.json`, `verification.json` and `bom.json`.
