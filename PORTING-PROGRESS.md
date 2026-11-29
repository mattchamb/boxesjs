# Porting progress: the remaining boxes.py generators

Working notes for an in-flight job. Delete this file once every branch below is
merged and PORTING.md §9 is rewritten.

The plan: port the 52 stable boxes.py generators that have no port yet, and
skip the 8 that boxes.py marks Unstable or hides from its own web UI (Castle,
OrganPipe, Planetary2, Platonic, Rotary, Silverware, Lamp, JigsawPuzzle). The
full plan is at
`~/.claude/plans/i-want-you-to-purring-finch-of-ff4f48ea-762c-4136-8ad5-dc6fd813b9f8.md`.

- **Base branch:** `port-remaining-generators`. Phase 0 is done (`f73a598`):
  synced to boxes.py `9ae1b7a`, the reference venv needs `affine>=3`, and
  every golden regenerates byte-identical.
- **Agent branches:** `port/*`, one git worktree each under
  `.claude/worktrees/agent-*`. Each worktree symlinks `node_modules` and
  `.venv-ref` from the main checkout.
- **Commits marked `WIP:`** were committed by hand after the agents stopped.
  Typecheck and golden tests pass on them, but nobody has run the full
  `npm test`.

## Branch status (2026-11-30)

| Branch | Done (committed) | WIP commit (goldens pass) | Not started |
|---|---|---|---|
| `port/p1-small-a` | – | Arcade, BirdHouse, DiceTower, EngravingFrame, OttoLegs, OttoSoles, SideHingeBox. **upstream.json entries are missing** | – |
| `port/p1-small-b` | BeeQueenCage, DinRailBox, SlidingLidBox, Shoe | – | HobbyCase, FatBallDispenser |
| `port/p1-subclass` | Rack19Box, Rack10Box, SevenSegmentPattern, SevenSegmentClock, FilamentSpool, SideDoorHousing, Keypad, Atreus21 (`src/lib/keyboard.ts` mixin); full `npm test` green at `975ce3d` | – | – |
| `port/p1-large-a` | Shadowbox, StevensonScreenBox | – | PhotoFrame |
| `port/p1-large-b` | – | Sphere | BeeQueenTransportBox |
| `port/p2-parts` | roundKnob, wavyKnob, concaveKnob and nutHole engine pieces; WavyKnob, ConcaveKnob, PoleHook | CoinBankSafe | – |
| `port/p3-hinges` | `edges/hinge.ts` (iIjJkK), `chesthinge.ts` (oOpPqQ), `cabinethinge.ts` (uUvV); `hexHolesCircle`; `i`/`k`/`v` tops on UniversalBox, TypeTray, BasedBox and StorageShelf, with goldens; Ramp, HingeBox, IntegratedHingeBox, DiceBox, PirateChest, OttoBody, NightLightBox (`bd65c6c`) | – | – |
| `port/p5-mech` | NEMA, showBorderPoly and flex2D engine pieces; NemaMount, NemaPattern, FlexTest2, Pulley (`src/lib/pulley.ts`) | – | FrontPanel; RobotArm (servos.py and robot.py) |
| `port/p5-fillholes` | – | A start on `src/lib/geom/polygon.ts`, plus scratch `test/_probe*.test.ts` to delete | fillHoles itself; FillTest, HolePattern, CanStorage |

**Merged into `port-remaining-generators` as of `52c1d38`:**
`port/p5-mech`, `port/p2-parts`, `port/p1-small-b`, `port/p1-large-a`,
`port/p1-large-b`, `port/p1-small-a`, `port/p1-subclass` (complete) and `port/p3-hinges` (complete), everything committed on them at that
point, including the WIP commits. The full suite passes (7168 tests), the
goldens regenerate unchanged, and the upstream.json gaps are filled. Work not
yet started on those branches (the last column) should go on new branches
cut from `port-remaining-generators`.

Merge conflicts in the JSON files are resolved structurally (by case name or
key) with a small script. `registry.ts` takes `git merge-file --union`.

## Still to come after these branches

- **Wave 2, Phase 4** (needs p2-parts and p3-hinges merged first): the
  SlideOnLid (`lLmMnN`) and Click (`cC`) edges; `L`/`c` tops back-filled;
  `addTopEdgeSettings`; then RoyalGame, SmallPartsTray2, UBox, and Kamishibai
  last.
- **Wave 3, Phase 6:** the RackEdge `R`, then AllEdges and TriangularWall,
  and RectangularWall's edge choices widened to match.
- **At the end:** rewrite PORTING.md §9. Its claim about what is left is
  wrong, its "Not ported" list is stale (it still lists Grooved), and the 8
  skips need their reasons recorded.

## Merging

- Conflicts will land in `registry.ts`, `test/golden.cases.json`,
  `scripts/upstream.json`, `boxes.ts` `buildObjects`, and `scripts/gen-golden.py`.
  All of these are append-style.
- p5-mech and p5-fillholes both add `showBorderPoly`, so keep one.
- After each merge, run `./scripts/gen-golden.sh && npm test && npm run check`.

## Resuming

Run **at most two or three agents at once**: nine in parallel burned through
the usage limit. For each one, point it at its worktree and this file, and tell
it to carry on from its branch's last commit. Merge each branch into
`port-remaining-generators` as it finishes, before starting the next.

## Notes for the PORTING.md §9 rewrite

- **`src/lib/keyboard.ts`** (from Keypad, then Atreus21): the `keyboard.py`
  mixin as `keyboardParts(Base)`, in the style of `drillStandParts`, plus
  `parseColumnsDefinition` and `keyboardParams()`. The cutout type is offered
  as castle or simple. boxes.py takes any string and treats everything but
  "castle" as simple.
- Keypad's deeper top edge (`gGH`) copies the finger-joint settings with a
  larger thickness, as CoinDisplay and StackableBin do. `fj_surroundingspaces`
  defaults to 1, as upstream.
- **Divergence:** boxes.py draws all eight Atreus21 plates as one unlabelled
  part. The port makes each plate its own named part, as SevenSegmentPattern
  does. The geometry is identical.

- **Hinge families** (`edges/hinge.ts`, `chesthinge.ts`, `cabinethinge.ts`):
  `i`/`k`/`v` tops are offered on UniversalBox, TypeTray, BasedBox and
  StorageShelf. TypeTray and BasedBox gained boxes.py's `flush_inset` style.
  `hexHolesCircle` is in `boxes.ts`; OttoBody is its first user.
- Form keys `hinge_*` route to HingeSettings only when `hingeParams()`
  declares them (as do the chest and cabinet hinge prefixes), because
  SideHingeBox's own `hinge_center`/`hinge_radius` share the prefix.
  `gen-golden.py` excludes those two keys the same way.
- **Upstream `ValueError`s become warnings:** IntegratedHingeBox, DiceBox and
  PirateChest (box or lid too low for the hinge, a lid with fewer than 3
  sides) warn on the field and draw nothing, as DeskSign does.
- PirateChest offers no hinge options: boxes.py registers HingeSettings
  there, not ChestHingeSettings, so its chest hinge always uses defaults.
- NightLightBox: the `style="flush"` default its argparse ignores stays
  dropped, and `side()` sets `flush_inset` as boxes.py does. It skips blank
  `BackExtraHoles` lines (boxes.py crashes on them) and warns on unreadable
  ones. It shows no stackable options, since no edge param picks `s`.
- Labels boxes.py lacks: HingeBox's walls, OttoBody's clamps, clip and
  button, and NightLightBox's pins. The labelled goldens still match.

- **`port/p1-rest` (merged at `81efd3b`):** HobbyCase, FatBallDispenser and
  PhotoFrame, with no engine changes. Notes:
  - All three name parts boxes.py leaves unlabelled through
    `ctx.nameCurrentPart`.
  - **PhotoFrame divergence:** where boxes.py raises `ValueError` (golden
    matting combined with explicit borders or glass, or a size coming out
    negative), the port warns on the parameter and draws nothing when a size
    is negative. Its one-piece middle layer is not ported, because boxes.py's
    switch for it never reaches the argument parser. Labels round with
    Python's ties-to-even `:.0f`.
  - **FatBallDispenser divergence:** with `roof_hole_diameter = 0`, boxes.py
    raises ZeroDivisionError; the port runs the sanding line to the tip.
  - HobbyCase throws a clear error when `shelves_n` is shorter than the
    column count, where boxes.py raises IndexError.

- **`port/p5-mech2` (merged at `913e6db`):** FrontPanel and RobotArm, plus
  `src/lib/servos.ts` (`EyeEdge`, the `m`/`M`/`n`/`N` knuckle edges, `Servo`,
  `Servo9g`) and `src/lib/robot.ts` (five arm classes). FrontPanel carries
  the `shlex.split` subset its layout needs. Notes:
  - **Servo9gt is not offered:** servos.py's own `ServoArg.choices()` lists
    only Servo9g, so boxes.py's argparse rejects Servo9gt.
  - **RobotArm default diverges:** boxes.py defaults every segment to `none`
    and draws an empty page; the port defaults `type1` to RobotArmMM. Its
    walls are named through the first callback. Uu takes all four knuckle
    walls' edges from the first servo, as upstream does.
  - **FrontPanel errors become warnings:** a bad number, the wrong argument
    count, an unclosed quote, an unknown alignment, or a command in capitals
    (boxes.py checks `la[0].lower()` but dispatches `la[0]`, so it raises
    KeyError) all warn on `layout` with the line number, and the rest
    draws. Underscored numbers and `inf`/`nan` are rejected. An unknown NEMA
    size warns where boxes.py skips it silently. All panels are one part.
- Agents sharing the scratchpad should each use their own subfolder.

- **`port/p4-topedge` (merged at `786da6b`):** `edges/slideonlid.ts`
  (`lLmMnN`), `edges/click.ts` (`cC`), `L`/`c` tops (`TOP_EDGE_CHOICES` is
  now `'efFhcSikvLtG'`) on UniversalBox, TypeTray, BasedBox and
  StorageShelf, and `addTopEdgeSettings` in `topedge.ts` (lids.py's
  per-family overrides as `paramDefaults`), plus UBox, RoyalGame and
  SmallPartsTray2. Notes:
  - `SlideOnLidSettings.edgeObjects` defaults `chars` to None upstream, so
    each edge keeps its class char (n is the lid's right edge, m its left).
    Assigning the documented `lLmMnN` swaps left and right.
  - `drawLid` passes no bed bolts for `c`, since the click edges ignore them.
    The minimum click hook length (1× thickness) is the port's choice.
  - RoyalGame offers no slide-on settings (boxes.py registers none for it).
    Its pieces stay unlabelled: a label is wider than a 20 mm piece and would
    widen the sheet.
  - SmallPartsTray2 fixes its edges at `e` (top) and `F` (bottom), with no
    lid, as boxes.py does. Its local edge is `SlopeTopEdge`.
  - UBox always sets `flush_inset` on the hinge settings, as boxes.py does;
    its "hinged" branch is true only for a `k` top.

- **`port/p4-kamishibai` (merged at `3f4ffe2`):** Kamishibai, 12 cases, with
  no engine changes. Notes:
  - **Upstream bug kept:** every three-part-cover test compares against
    `"three-part lid, higes not provided"`, which isn't how the choice is
    spelt, so boxes.py never draws that cover. The port offers it as "None
    (three-part lid)" and says so in the help. The `HingeHoles*` params and the
    dead branches (`coverPanel3Side`, `coverPanel3Top`,
    `boxFrontSideCallback`) are not ported.
  - It extends `Boxes`, not `_TopEdge`: upstream never calls `topEdges`.
  - It reads class defaults, not overrides: `HingeSettings.relative_params`
    (so the minimum `FrontExtraDepth` is 3) and `SlideOnLidSettings` play 0.05
    for the screw offsets. These are module constants.
  - Drawing the `k` front sets the shared hinge style to `flush_inset`, so the
    door hinges drawn later are flush_inset too, as upstream.
  - `lockExtra`'s mismatched open and close `move` sizes are kept for parity.

- **`port/p5-fill` (merged at `7365ef6`):** `Boxes.fillHoles`,
  `src/lib/fillholes.ts` (form keys `fillHoles_*`, boxes.py's own names) and
  `src/lib/geom/polygon.ts` (the shapely subset), then FillTest,
  HolePattern and CanStorage. `hex`/`square`/`hbar`/`vbar` and all five
  hole styles match, concave borders included. Notes:
  - **`random` divergence:** boxes.py's is unseeded; the port uses seeded
    Mulberry32 (`seededRandom(1)`), covered by invariants in
    `test/fillholes.test.ts`.
  - shapely is emulated for simple polygons only. The mitre buffer follows
    GEOS (mitre limit 5, input simplification, the inverted-ring skip, line
    intersection relative to the envelope centre) and answers horizontal-line
    queries rather than building the polygon. A circle is GEOS's 64-gon.
    `split` breaks only at crossings, not at touches; no golden reaches that
    case.
  - Upstream errors become warnings (CanStorage `canDiameter < 4t`,
    `canNum < 4`). An empty `randrange` and divisions by zero return early.
  - CanStorage forces `surroundingspaces` to 0, as upstream does; its debug
    annotations are not ported.
  - A golden with hundreds of tiny holes can fail the 0.05 mm cut-length
    check from 3-decimal rounding alone, so keep such cases small.

## Remaining work (as of `7365ef6`)

- **BeeQueenTransportBox: merged at `816be61`** (16 cases; `Lid.boxes` and
  `handleCallback` are now protected in lids.py). **Open bug:** the queen
  icon's yellow outlines go to the *cut* layer, because `layerForRGB` maps
  unknown colours to cut; boxes.py's LightBurn writer gives yellow its own
  layer. Fix that in the colour-to-layer mapping. `debugview` is not ported.
  More than three `sh` values warn where upstream raises AttributeError.
- **Phase 6:** the RackEdge `R` (`GearSettings`, reusing `gears.ts` `rack()`),
  then AllEdges and TriangularWall, and RectangularWall's edge choices widened
  to match what `buildObjects` registers.
- **PORTING.md §9 rewrite**, from the notes above. Then delete this file.
