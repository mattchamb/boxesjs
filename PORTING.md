# Porting guide

How to continue porting Boxes.py generators into this codebase, written for
whoever picks this up next.

The engine port is done and verified, and so is every generator that was on the
list — see §9 for what the engine now has. Adding another generator from
boxes.py is mechanical: translate one file, then prove it matches the original.
This document is about doing that faithfully.

---

## 1. The one rule

**Never consider a generator done until it matches boxes.py numerically.**

The Python original at `~/src/boxes` is the specification. Not the docs, not
your reading of the algorithm — the actual coordinates it emits. Kerf
compensation and finger arithmetic are exactly the places where a plausible
translation is silently wrong, and "silently wrong" here means a box whose
parts do not fit together, discovered after cutting a sheet of plywood.

Two bugs already got through review and were caught only by this check:

- **TypeTray overrides a shared setting.** `addSettingsArgs(FingerJointSettings,
  surroundingspaces=0.5)` changes the finger count on every wall. Missing it
  produced geometry that looked completely reasonable and was wrong everywhere.
- **`text()` needs `@restore`.** boxes.py decorates it; the first port did not.
  Drawing a part label left the cursor displaced and shifted the layout of every
  subsequent part. The golden tests missed it because they ran with labels off.

Both were invisible by eye. Both were obvious the moment coordinates were
compared.

---

## 2. The verification loop

### Setup (once)

`./scripts/gen-golden.sh` creates `.venv-ref/` and installs the subset of
boxes.py's dependencies needed to render SVG (`affine qrcode markdown shapely
numpy typing_extensions`). It expects a boxes.py checkout at `~/src/boxes`; set
`BOXES_PY` otherwise.

Python is needed **only** to regenerate reference files. Nothing in the app or
the normal test run touches it.

The script sets boxes.py's `metadata["reproducible"]` flag, which drops the
creation date from the SVG comment and the `dc:date` tag. Regenerating is
therefore byte-stable: a `git diff` after a run shows only the cases whose
geometry actually moved, instead of every file at once.

### Adding a case

Add to `test/golden.cases.json` — both the Python script and the TypeScript test
read this one file:

```json
{
  "name": "ref_drillbox",
  "generator": "drillbox",
  "pythonClass": "DrillBox",
  "params": { "sx": "25*3", "sy": "60*4", "h": 50, "thickness": 3, "burn": 0.1 }
}
```

- `name` — golden file basename and the test title.
- `generator` — id in our registry.
- `pythonClass` — class name in boxes.py.
- `pythonModule` — only when the module name is not the lowercased class name
  (e.g. `RectangularWall` lives in `rectangularWall.py`).
- `pythonFixture` — the class is in `scripts/golden-fixtures/<module>.py`
  instead of boxes.py. For a generator of the port's own that boxes.py's
  engine can still draw: Rack and Pinion uses the engine's `draw_rack`, which
  no boxes.py generator calls. The fixture makes the same engine calls as the
  TypeScript generator, so the two have to be kept in step by hand.

Then `./scripts/gen-golden.sh && npx vitest run test/golden.test.ts`.

**Bolted cases.** boxes.py wires captive-nut bolts into ClosedBox,
UniversalBox and a few others, then switches them off with `d2 = d3 = None`.
A case with `"assembly": "bolts"` makes `gen-golden.py` load the generator's
source with that line taken out, so the reference is boxes.py's own bolted
geometry. The bolt itself goes in a top-level `"bedBoltSettings": [d, d_nut,
h_nut, l, l1]`, which must be what `bedBoltSettingsFor` derives from the case's
`bolt_*` params; leave it out to get boxes.py's built-in `(3, 5.5, 2, 20, 15)`.
The script applies it after `open()`, which resets it. `assembly`, `bolts` and
`bolt_*` are the port's own keys and never reach boxes.py's argument parser.

### Parameter name mapping

`scripts/gen-golden.py` rewrites our flat form keys into boxes.py's prefixed
settings arguments:

| our key | boxes.py argument |
| --- | --- |
| `fj_*` | `--FingerJoint_*` |
| `lid_*` | `--Lid_*`, or `--<Class>Lid_*` where the generator registers its own lid settings (BeeQueenTransportBox) |
| `rt_*` | `--RoundedTriangleEdge_*` |
| `st_*` | `--Stackable_*` |
| `he_*` | `--HandleEdge_*` |
| `gr_*` | `--Grooved_*` |
| `flex_*` | `--Flex_*` |
| `dt_*` | `--DoveTail_*` |
| `mount_*` | `--Mounting_*` |
| `plainwall_*`, `slatwall_*`, `dinrail_*`, `frenchcleat_*`, `skadis_*` | `--Wall_*`, `--SlatWall_*`, `--DinRail_*`, `--FrenchCleat_*`, `--Skadis_*`. Not `wall_*`: WallRack and RoundedTrapezoidBox have keys of that name |
| `hinge_*`, `chesthinge_*`, `cabinethinge_*` | `--Hinge_*`, `--ChestHinge_*`, `--CabinetHinge_*`, except SideHingeBox's own `hinge_center`/`hinge_radius` |
| `slideonlid_*`, `click_*` | `--SlideOnLid_*`, `--Click_*` |
| `gear_*` | `--Gear_*` (the rack edge; `rack_*` is RackGear's own) |
| `fhe_*` | `--FingerHoleEdge_*` (TypeTray's finger scoops) |
| everything else | `--<key>` verbatim |

A key the generator itself defines is passed verbatim even when it has one of
these prefixes: CoffeeCapsuleHolder's `lid_size` is its own argument, not a
lid setting.

The golden run turns off argparse's abbreviations. Without that, a misspelt
key such as `st_bottom_stabilizer` passes as an abbreviation of
`--Stackable_bottom_stabilizers`: boxes.py applies it, the port ignores the
unknown key, and the case fails for no visible reason.

If you expose a new settings family in the UI, add its prefix to that map or the
golden run will pass an argument boxes.py rejects. That is three parallel edits:
a `xx_*` block in `common.ts`, an entry in `toBoxesConfig`'s `edgeSettings`, and
the prefix here. `st_*` was added this way for PaintStorage, `he_*` for
DividerTray.

Settings a generator declares for itself (DividerTray's `SlotSettings`,
`NotchSettings`, `DividerSettings`) are not edge families: boxes.py's
`parseArgs` sets them straight onto the box as `Slot_depth` and so on. Those
keys keep boxes.py's spelling and need no prefix entry.

### What to cover

Per generator, aim for **three or four cases**:

1. Defaults, or close to them.
2. A different thickness *and* kerf — these scale everything and catch
   proportional errors.
3. Each structurally distinct option that changes the part list (a lid style, a
   bottom edge that adds a panel, a top edge that closes the box).
4. **At least one with `"labels": true`.** Labels move the cursor; a port that
   gets this wrong looks fine with labels off. `gen-golden.py` only passes
   `--labels 0` when the case does not mention `labels`.

### Reading a failure

The test reports the first differing token:

```
path 8 token 4: expected 17, got 23
```

`test/helpers/golden.ts` tokenises both sides, so numeric formatting differences
are already normalised — a mismatch is a real geometry difference. Useful
follow-ups:

- **Wrong number of paths** — a part is missing, or paths are merging
  differently. Compare part counts and per-part path counts against the `<g
  id="p-N">` groups in the golden SVG.
- **A coordinate off by a multiple of `space + finger`** — finger count is
  wrong. Nearly always a missing generator-level setting override (see §5).
- **Everything after part *n* is shifted** — a cursor was left displaced.
  Look for a missing `savedContext` or `withRestore`.

Write a throwaway `test/_probe.test.ts` that prints part names, bboxes and path
counts side by side with the golden file; delete it when done. That is how both
bugs above were found. Note that `renderPreview` gives you names and boxes only
— use `buildDrawing` when the probe needs the actual path commands.

### The other test file

`test/generators.test.ts` enrols every registered generator automatically: it
renders at defaults, requires every part to be named, and sweeps the extremes of
every numeric parameter and every choice of every `edge` and `enum` parameter,
asserting only that nothing throws. **A new generator is covered by these the
moment you add it to the registry** — including parameter combinations you did
not think about, which is the point. If one of the sweeps fails, the fix is
usually in the generator, not the test.

Its overlap check is path-level, not bounding-box level: boxes overlapping is
only a prefilter, and a pair is reported only when their cut outlines actually
intersect or nest. Finger tabs interleave routinely, so boxes.py packs layouts
whose part boxes touch at a corner while the outlines stay millimetres apart —
CardBox at defaults is one.

The one exception is `SHARED_SEAMS`, for parts boxes.py lays out on a single
shared cut line: UnevenHeightBox stacks each lid wall on the sloped top of
the wall it completes. Kerf-compensated separately, the two outlines cross by
the kerf. A pair belongs there only if they coincide exactly at `burn` 0;
anything else is a real overlap.

### Snapshots of the port's own geometry

Wedged tenons and chosen bolts (§9) have no boxes.py output to compare against.
`test/snapshots.test.ts` renders every entry in `test/variants.ts` and compares
it with an SVG in `test/snapshots/`, one group per part and one path per line,
with any warnings as comments. These are not evidence of correctness, only of
change: they exist so that re-translating a generator after an upstream change
cannot move its wedged or bolted parts without a diff to review. After a
deliberate change, `npx vitest run test/snapshots.test.ts -u`, then read the
diff before committing it.

### Upstream drift

`scripts/upstream.json` records, for the engine and for each generator, the
boxes.py files it was translated from (including other generators it imports,
such as RegularBox's `bayonetbox.py`) and the commit it was last checked
against. `./scripts/upstream-drift.py [id…]` lists every boxes.py commit since
then that touched those files. Goldens only see drift that an existing case
exercises; a new option or lid style changes no reference file, and this is
how it gets noticed. When you re-verify a generator against a newer boxes.py,
bump its `sha`; when you port a new one, add it.

---

## 3. Architecture

```
src/lib/
  geom/
    affine.ts     2x3 matrix, same element order as Python `affine`
    extents.ts    bounding boxes
    context.ts    Context / Surface / Part / Path — path recording,
                  arc→bézier, fasterEdges (inner-corner cleanup)
    colors.ts     colour → layer mapping; layer metadata incl. LightBurn indices
  boxes.ts        the Boxes base class: turtle ops, move(), walls, holes, text
  edges/          one file per edge family
  generators/     one file per generator + registry.ts
  params/         schema.ts (ParamSpec types), common.ts (shared params),
                  sections.ts ("50*3" mini-language)
  lids.ts         lid styles
  topedge.ts      top-edge → four edges, and which lid parts to draw
  export/         svg.ts, lbrn2.ts
  render.ts       params → Drawing (the single geometry pass)
  preview.ts      Drawing → PreviewData (worker payload)
```

`render.ts` runs the engine once; the preview, the SVG writer and the LightBurn
writer all consume its output. Anything you add to a generator flows to all
three automatically.

**Dependency direction:** `edges/*` import `Boxes` as `import type` only.
`boxes.ts` imports edge classes at runtime. Keep it that way or you get a cycle.

---

## 4. Porting a generator, step by step

Take `src/lib/generators/typetray.ts` as the reference — it is the most involved
one done so far and exercises nearly everything.

**1. Read the whole Python file first.** Including the tail. The first TypeTray
port missed the last 40 lines, which draw the side walls and the second set of
dividers, and got the divider slot direction backwards as a result.

**2. Check what it needs that does not exist yet.** Grep the Python for
`addSettingsArgs`, `edges.`, `self.parts.`, `polygonWall`, `partsMatrix`,
`CompoundEdge`. If it needs an unported edge family, port that first (§7).

**3. Write the class.** Constructor takes plain typed parameters, not a values
bag; `create()` in the export does the unpacking. Implement `render()`.

**4. Write the `GeneratorDef`.** Meta, `params`, and `paramDefaults` for any
shared setting the Python overrides (§5).

**5. Register it** in `src/lib/generators/registry.ts`. This automatically
enrolls it in `test/generators.test.ts`, which asserts it renders at defaults,
names every part, never overlaps parts, and survives every edge type, enum
option and numeric extreme the UI can produce.

**6. Add golden cases** (§2) and make them pass, and record the files and
boxes.py commit you ported from in `scripts/upstream.json`.

**7. Check the UI.** `npm run dev`, open `/b/<id>`, confirm the parameter panel
reads sensibly and the preview looks like the thing it claims to be.

---

## 5. Generator-level setting overrides

This is the single easiest thing to get wrong.

```python
self.addSettingsArgs(edges.FingerJointSettings, surroundingspaces=0.5)
```

means "this generator's default edge margin is 0.5, not the library default of
2.0". Users can still change it. In our schema:

```ts
export const typeTray: GeneratorDef = {
  // Tray dividers are short walls; the standard edge margin would leave many of
  // them with no fingers at all, so this generator starts with a smaller one.
  paramDefaults: { fj_surroundingspaces: 0.5 },
  params: [ ... ],
  ...
};
```

`registry.paramsFor()` applies these over both `COMMON_PARAMS` and the
generator's own list, because the shared blocks (`LID_PARAMS`, `HANDLE_PARAMS`)
are spread into that list rather than added globally. The keys are the **form
keys** (`fj_finger`, `fj_space`, `lid_height`, `rt_outset`…), see
`src/lib/params/common.ts`.

Grep every `addSettingsArgs(...)` call in the Python file for keyword arguments
and translate all of them.

---

## 6. Python → TypeScript reference

### Calls

| boxes.py | here |
| --- | --- |
| `self.rectangularWall(x, y, "ffff", move="up", label="Top")` | `this.rectangularWall(x, y, 'ffff', { move: 'up', label: 'Top' })` |
| `..., callback=[a, b], ignore_widths=[1, 6]` | `..., { callback: [a, b], ignoreWidths: [1, 6] }` |
| `self.trapezoidSideWall(w, h0, h1, e, radius=r, move=...)` | `this.trapezoidSideWall(w, h0, h1, e, { radius: r, move: ... })` |
| `self.regularPolygonWall(corners=n, r=r, edges='F', move=...)` | `this.regularPolygonWall(n, { r, edges: 'F', move: ... })` |
| `self.edges["f"](length)` | `this.getEdge('f').call(length)` |
| `self.edges.get(c, c)` | `this.getEdge(c)` |
| `with self.saved_context():` | `this.savedContext(() => { ... })` |
| `self.mirrorX(f, offset)` | `this.mirrorX(f, offset)` |
| `edges.CompoundEdge(self, "fe", [a, b])` | `new CompoundEdge(this, [this.getEdge('f'), this.getEdge('e')], [a, b])` |
| `edges.SlottedEdge(self, sx, "A", slots=n)` | `new SlottedEdge(this, sx, 'A', n)` |
| `self.lid(x, y, top_edge)` | `this.lid(x, y, topEdge)` |
| `self.topEdges(e)` / `self.drawLid(...)` | `topEdges(this, e)` / `drawLid(this, x, y, e)` from `../topedge` |

### Idioms

| Python | TypeScript |
| --- | --- |
| `self.polyline(0, (90, r), l)` | `this.polyline(0, [90, r], l)` — angle/radius and length/tabs pairs become arrays |
| `sx[::-1]` | `[...sx].reverse()` — never `.reverse()` on the original, it mutates |
| `list(reversed(poly))` | `[...poly].reverse()` |
| `sum(sx) + (len(sx) - 1) * t` | `sx.reduce((a, b) => a + b, 0) + (sx.length - 1) * t` |
| `math.radians(a)` / `math.degrees(a)` | `a * DEG` / `a / DEG` where `const DEG = Math.PI / 180` |
| `int(x // y)` | `Math.floor(x / y)` — both floor toward −∞ |
| `for l in self.sections[:-1]:` | `for (const l of sections.slice(0, -1))` |

### Settings classes

No `__getattr__`, so every value needs an explicit getter. The base accessors
are `getNum` / `getStr` / `getBool` — deliberately prefixed, because subclasses
expose properties called `num`, `width`, `style`.

```ts
export class FooSettings extends Settings {
  static override absoluteParams = {
    style: ['a', 'b'] as const,   // tuple default = enum, first entry is default
    count: 2,
  };
  static override relativeParams = { depth: 0.3 };  // multiples of thickness

  angle = 90;   // plain class field: settable via setValues, like Python

  get style(): string { return this.getStr('style'); }
  get count(): number { return this.getNum('count'); }
  get depth(): number { return this.getNum('depth'); }

  override checkValues(): void { /* throw on impossible combinations */ }

  edgeObjects(boxes: Boxes, chars = 'x', add = true): BaseEdge[] { ... }
}
```

### Edge classes

`__call__` becomes `call(length: number, opts: EdgeCallOptions = {})`.
`BaseEdge` provides protected forwarders for the common turtle ops
(`edge`, `corner`, `polyline`, `moveTo`, `hole`, `thickness`, `burn`); anything
else goes through `this.boxes.*`.

Register the family in `Boxes.buildObjects()` (`src/lib/boxes.ts`).

---

## 7. Adding an edge family

1. New file in `src/lib/edges/`.
2. Settings class + edge classes, following the shapes above.
3. Instantiate in `Boxes.buildObjects()`.
4. Add an entry to `EDGE_INFO` in `src/lib/params/schema.ts` (name and
   description — this is what the picker shows instead of a bare letter).
5. Add a glyph to `EDGE_GLYPHS` in `src/components/controls.tsx`, a small SVG
   path on a `0 0 48 26` viewBox showing the profile.
6. If it is a valid top or bottom edge, add its char to `TOP_EDGE_CHOICES` /
   `BOTTOM_EDGE_CHOICES` in `src/lib/topedge.ts`, and handle it in `topEdges()`
   and `drawLid()` if it implies extra parts.

Edge chars are single characters and some are non-ASCII (`š`, `Š`). Keep the
original characters — permalinks and golden cases use them.

### Generator-local edges

Steps 4-6 only apply to edges the user can pick. Several generators define edge
classes in their own file that are never registered and exist only to be passed
to a `rectangularWall` call — CardBox's `InsetEdge` and `CardFingerHoleEdge`,
NotesHolder's `USlotEdge` and `HalfStackableEdge`. boxes.py does the same. Keep
them in the generator file rather than `src/lib/edges/`, even when they share a
name with a library edge, because they do not share its geometry.

Watch for boxes.py passing something other than a `Settings` object as the
`settings` argument — it relies on duck typing where we cannot. `USlotEdge`'s
"settings" is the opening percentage as a bare float, and `OutSetEdge`'s is the
outset distance. For the latter, `OutSetEdge` takes an explicit optional
`width: number | null` in our port; when translating a similar case, add a real
constructor argument rather than widening the `settings` type.

---

## 8. Gotchas

**Check for Python decorators before porting any method.** `@restore` saves and
restores the coordinate system *and* resets the cursor to the origin;
`@holeCol` switches to the inner-cut colour. In `Boxes` these are the protected
helpers `withRestore` and `withHoleColor`, so a generator can wrap its own
methods the same way (see Console2's `latchHole`).

`withRestore` is not the same as `savedContext` — it additionally does
`ctx.moveTo(0, 0)` at the end. Using the wrong one leaves a stale cursor.

The full `@restore` list in `boxes/__init__.py`:

```
circle  dHole  fillHoles  fingerHoleRectangle  flatHole  hole  mountingHole
NEMA  polygonWalls  rectangularHole  regularPolygonAt  regularPolygonHole
showBorderPoly  text  TX
```

plus `NutHole.__call__`. Of these, the ported ones all use `withRestore`; if you
port any of the rest, check the decorator first. A missing `@restore` shifts
everything drawn afterwards — which is exactly the `text()` bug from §1.

To find them: `grep -B3 "    def " boxes/__init__.py | grep -A3 "@restore"`.

**Text stands above its anchor.** `text()` puts a line's bottom at its
anchor and counts a font size above it in the part's extents, and every
writer draws text hanging down from its origin, so boxes.py's SVG writer
raises each text by its font size (`m @ translation(0, -fs)`, after the y-flip)
and its LightBurn writer does the same in y-up space. Here that happens once,
where `renderBox` builds each `DrawingText`, so the SVG, the preview and
LightBurn all get it. The port first left it out, drawing every text a font
size low, and nothing noticed because the golden check compared paths only;
`golden.test.ts` now also matches every boxes.py text by position. New text
needs no correction of its own: `'middle center'` at a point centres it there.

**Port `move()`-adjacent code literally.** `Boxes.move()` interacts with the
save/restore stack in a way that looks redundant and is not. Do not tidy it.

**`move="right only"` still needs correct dimensions.** It advances the cursor
by the part's size, so passing different dimensions than the Python does moves
everything after it. TypeTray's `rectangularWall(x, hi, "ffff", move="right
only")` is a real example — `hi` and `"ffff"`, not the front wall's parameters.

**Watch for name shadowing in the Python.** `SlottedEdge.__init__` assigns
`self.edge = ...`, shadowing the inherited `edge()` method; subsequent
`self.edge(l)` calls the edge object, not the method. Here it is
`sectionEdge`. Read carefully when a generator assigns to an attribute that is
also a method.

**Egg-crate dividers slot in opposite directions.** One set slots down from the
top, the other up from the bottom. Getting both the same way produces geometry
that assembles in the preview and not in reality.

**Do not silently degrade unsupported options.** If a generator offers a top
edge needing an unported family, remove it from the `choices` string rather than
mapping it to something else. A UI that only offers what works is honest; one
that quietly substitutes is not.

**boxes.py is the specification, but it is not always right.** `notesholder.py:161`
writes `font_edge = back_edge = outer_edge` where it means `front_edge`, so
`front_edge` is unbound and `--opening 0` raises `NameError` upstream. Our port
assigns the name the author meant, which is a deliberate divergence recorded in
`notesholder.ts`. When you find one of these: fix it only where the intent is
unambiguous, comment it at the site, and remember you cannot write a golden case
for a configuration boxes.py refuses to render — so the fixed path is covered by
the invariant tests only.

**Check `outside` defaults against `buildArgParser`.** A bare `"outside"`
argument defaults to **True** in boxes.py; only `outside=False` makes it false.
DividerTray was first ported with `false` and its goldens still passed, because
every case set `outside` explicitly — the golden tests never see a UI default.
The same goes for any default: copy it from the argparser, not from intuition.

**Part bounding boxes exclude the label.** `renderBox` sizes the page from the
surface extents, which include text just as boxes.py's do, but a *part's* box
covers only its drawn geometry. Otherwise a name that overhangs its part reports
neighbouring parts as colliding when only their labels overlap.

**Labelling a part boxes.py leaves unlabelled can change the sheet size.** Every
part needs a label — an unnamed part is named `default`, which the invariant
tests reject — but the text counts towards the page extents on both sides, so a
label wider than its part will fail a golden case with `"labels": true` on sheet
size alone. Keep such labels short, or pick case parameters that make the part
wide enough (NotesHolder's labelled case uses a small `opening` for exactly
this reason).

---

## 9. State of the port

**Every stable boxes.py generator is ported.** 186 generators are registered,
the port's own included, and 178 of them have golden cases (817 in all),
regenerated against boxes.py master at `9ae1b7a` (2026-11-30). Every case
matches coordinate for coordinate. The reference venv needs `affine>=3`, since
`drawing.py` multiplies with `@` from that commit on.

The last 52 came in one job (November 2026): the Misc and Part generators the
earlier survey missed (Arcade, BirdHouse, DiceTower, EngravingFrame, the Otto
robot parts, SideHingeBox, BeeQueenCage, DinRailBox, HobbyCase, SlidingLidBox,
Shoe, FatBallDispenser, PhotoFrame, Shadowbox, StevensonScreenBox, Sphere,
BeeQueenTransportBox), the subclass pairs (Rack19Box and Rack10Box, the two
seven-segment generators, FilamentSpool on BayonetBox, SideDoorHousing on
Console2, Keypad and Atreus21 on `keyboard.ts`), the knobs (WavyKnob,
ConcaveKnob, CoinBankSafe, PoleHook), the hinged boxes (Ramp, NightLightBox,
DiceBox, IntegratedHingeBox, PirateChest, OttoBody, HingeBox), the slide-on
and click lids (RoyalGame, Kamishibai, SmallPartsTray2, UBox), the hole
patterns (NemaMount, NemaPattern, FrontPanel, FillTest, HolePattern,
CanStorage), the mechanical parts (FlexTest2, Pulley, RobotArm), and the edge
showcases (TriangularWall, AllEdges). The engine pieces they brought are in
the table below.

When the boxes.py checkout moves, run `./scripts/upstream-drift.py`, then
regenerate and diff before porting anything new: a golden that changes for a
generator you did not touch is upstream drift to port, not noise.

### Skipped, and why

Eight boxes.py generators are deliberately not ported:

- **Unstable group:** Castle (a fixed-size table decoration with no
  parameters of its own), OrganPipe, Planetary2 (its own description says the
  middle stage cannot mesh), Platonic, Rotary and Silverware. boxes.py marks
  them untested or needing manual adjustment.
- **Hidden from boxes.py's own web interface** (`webinterface = False`):
  Lamp, which would also need `roundedPlate`'s `holesMargin`, and
  JigsawPuzzle.

Two more boxes.py classes are not generators in any useful sense here, and
are hidden from its web interface too: `Edges` (in `edges.py`) prints the edge
list to stdout, and `TrayLayoutFile` (in `traylayout.py`) writes a layout as
a text file; the TrayLayout editor covers that.

If you port one anyway, §§1-8 still apply, and the table below says what the
engine already has.

### Engine machinery, and which generator brought it

| Piece | Python | Here |
| --- | --- | --- |
| `polygonWall` | `__init__.py:2916` | `boxes.ts` — DisplayShelf `slope_top`, every RegularBox side wall |
| `_closePolygon` | `__init__.py:2872` | `boxes.ts` `closePolygon`, private |
| `_polygonWallExtend` | `__init__.py:2795` | `boxes.ts` `polygonWallExtend`, private |
| `regularPolygonAt` | `__init__.py:1041` | `boxes.ts` — RegularBox `angled hole` / `angled lid2` |
| `regularPolygonWall`, `regularPolygon` | `__init__.py:1019` | `boxes.ts` |
| `parts.disc` | `parts.py:34` | `src/lib/parts.ts` — RegularBox `round lid`, every BayonetBox part |
| `Gears` (`self.gears`) | `gears.py` | `src/lib/gears.ts` — Gears, GearBox, Planetary. Spur and ring gears, `sizes()`, `gearCarrier()`; boxes.py's argparse round-trip of the keyword options becomes a typed `GearOptions`. The rack is `rack()` and `rackSize()` (Rack and Pinion, against a fixture); upstream's rack branch of `sizes()` reads names it never defines, so is not ported. Annotations, undercut warnings and the centre-cross/pitch-circle guides are not ported: nothing calls them; `digsInto` is the mesh check the generators warn with. `generate_spokes` grows every mount support by 1.2 mm because its first angle difference wraps to −2π; kept for parity |
| `drawPoints`, `kerf` | `__init__.py:1712`, `vectors.py:94` | `boxes.ts`, `src/lib/geom/vectors.ts` — gear outlines. Point lists are offset along each vertex's bisector, not through the turtle's corner arcs |
| `dHole` | `__init__.py:1453` | `boxes.ts` — Gears' shaft holes. `@restore` and `@holeCol`, like `hole` |
| `BayonetBox` lug geometry | `generators/bayonetbox.py` | `src/lib/bayonet.ts` — BayonetBox, RegularBox `bayonet mount` |
| `Settings.clone()` | `copy.deepcopy` | `src/lib/edges/settings.ts` — RegularBox |
| `hexHolesRectangle`, `HexHolesSettings` | | `src/lib/hexholes.ts` — PaintStorage |
| `CrossingFingerHoleEdge` | `edges.py:1138` | `src/lib/edges/crossingfingerhole.ts` — TrayLayout, its only user in the whole library |
| `FlexSettings`, `FlexEdge` (`X`) | `edges.py` | `src/lib/edges/flex.ts` — the `chest` lid. Call it as `call(length, { h })`; boxes.py's second positional argument |
| `_WallMountedBox`, wall edges (`aAbBcCdD\|`) | `walledges.py` | `src/lib/walledges.ts` — WallHopper; base class `WallMountedBox`, shared `WALL_PARAMS` |
| `DoveTailSettings` (`d`, `D`) | `edges.py` | `src/lib/edges/dovetail.ts` — offered on RectangularWall, the only ported generator boxes.py offers it on. The wall generators rebind `d`/`D` to wall edges, as boxes.py does |
| `flangedWall` | `__init__.py:2620` | `boxes.ts` — WallCaliper, WallHook. boxes.py indexes `flanges[i-1]` at `i = 0`, i.e. Python's `[-1]`; the port spells that out |
| `roundedPlate`, `_splitWall` | `__init__.py:2299` | `boxes.ts` — WallRollHolder. Without `holesMargin` (see below) |
| `polygonWalls` | `__init__.py:3059` | `boxes.ts` — Coffin and the other five. boxes.py draws every wall into one part; the port opens a part per wall, named `wall N`, so each can be named and packed on its own. The paths and their order are boxes.py's |
| `surroundingWall`, `surroundingWallPiece` | `__init__.py:2398` | `boxes.ts` — RoundedBox. Every flex box defines its own `surroundingWall` instead, renamed `flexWall` in the port since it cannot shadow the base method's signature; the same goes for RoundedBox's argument-less `hole` (`holeCB`) and Console2's `latch` (`latchPart`) |
| `latch`, `grip`, `_latchHole`, `_latchGrip` | `__init__.py:1123` | `boxes.ts` — the flex boxes' door latch. The private helpers are `doorLatchHole`/`doorLatchGrip`, since Console2 has a `latchHole` of its own |
| `FLEX_PARAMS` | | `params/common.ts` — the living-hinge fields the chest lid already had, for generators that bend walls (RoundedTrapezoidBox, RoundedRegularBox, HeartBox) |
| `MOUNTING_PARAMS` (`mount_*`) | `MountingSettings` | `params/common.ts` — the `G` edge's keyhole options, first offered by HalfBox, then KeyHolder and WallRack. `side` is the separate `MOUNTING_SIDE_PARAM`, since only `topEdges` reads it |
| `ctx.joinPartsFrom`, `ctx.nextPartIndex` | | `geom/context.ts` — JointPanel. Folds pieces drawn abutting as one sheet into a single part, so their shared seams are not read as parts lying on each other. boxes.py has no parts to fold |
| `ctx.cutSharedOnce`, `dropSharedRuns` | | `geom/context.ts`, `geom/shared.ts` — Gridfinity Strip Grid's shared cuts. Marks the current part; `renderBox` then removes, after `fasterEdges`, every axis-aligned straight run another path of that part on the same layer already cuts, and records the part's `area` while its outlines are still closed. Parts that do not ask are untouched. boxes.py has no shared cuts |
| DrillStand's part methods | `generators/drillstand.py` | `drillstand.ts`, as a mixin over `Boxes` (DrillStand) or `WallMountedBox` (WallDrillBox), standing in for boxes.py's multiple inheritance |
| `GroovedSettings`, `GroovedEdge` (`z`, `Z`) | `edges.py:544` | `src/lib/edges/grooved.ts` — CardHolder, SlidingDrawer, UnevenHeightBox. `gr_*` in the form, from `groovedParams()`, which takes the condition the block shows under: UnevenHeightBox picks its grooves in a string, not an `_edge` field. The only family whose booleans (`inverse`, `interleave`) reach its settings |
| `HandleEdge`, `HandleHoleEdge` (`y`, `Y`) | `edges.py:2611` | `src/lib/edges/handle.ts` — DividerTray's bottom-panel handle; not offered as a top edge |
| `Bolts`, `bedBoltHole`, `bedBolts` on `f`/`F`/`h`/`e` | `edges.py:122`, `__init__.py:994` | `BoltsPolicy` in `fingerjoint.ts`, `bedBoltHole` in `boxes.ts` — ClosedBox and UniversalBox with `assembly: 'bolts'`, as wired upstream (five bolted goldens); RectangularWall's `bolts`; the shelves, below. Choosing the bolt, and where it goes on a shelf, is `src/lib/edges/bolts.ts`. `polygonWall` takes `bedBolts` per leg, which boxes.py's does not |
| `HingeSettings` (`iIjJkK`), `ChestHingeSettings` (`oOpPqQ`), `CabinetHingeSettings` (`uUvV`) | `edges.py:1311`, `:1592`, `:1783` | `src/lib/edges/hinge.ts`, `chesthinge.ts`, `cabinethinge.ts` — the hinged boxes; `i`/`k`/`v` tops on UniversalBox, TypeTray, BasedBox, StorageShelf. Form keys `hinge_*`/`chesthinge_*`/`cabinethinge_*` route only the keys `hingeParams()` and friends declare, since SideHingeBox has its own `hinge_center`/`hinge_radius` |
| `SlideOnLidSettings` (`lLmMnN`), `ClickSettings` (`cC`) | `edges.py:1975`, `:2157` | `src/lib/edges/slideonlid.ts`, `click.ts` — RoyalGame, Kamishibai; `L`/`c` tops. `edgeObjects` keeps each class's own char, as upstream's `chars=None` does: `n` is the lid's right edge, `m` its left. Assigning the documented `lLmMnN` in order swaps them |
| `_TopEdge.addTopEdgeSettings` | `lids.py:361` | `topedge.ts` — the per-family overrides as `paramDefaults`. `TOP_EDGE_CHOICES` is `'efFhcSikvLtG'` |
| `GearSettings`, `RackEdge` (`R`) | `edges.py:2481` | `src/lib/edges/rack.ts` — TriangularWall, AllEdges, RectangularWall. Form keys are `gear_*`, since `rack_*` is RackGear's |
| `parts.roundKnob`, `wavyKnob`, `concaveKnob`; `NutHole` | `parts.py`, `__init__.py:155` | `src/lib/parts.ts`; `nutHole` in `boxes.ts` — WavyKnob, ConcaveKnob, CoinBankSafe, PoleHook, Kamishibai |
| `hexHolesCircle` | `__init__.py:2150` | `boxes.ts` — OttoBody |
| `NEMA`, `showBorderPoly`, `flex2D` | `__init__.py:1690`, `:1744`, `:2223` | `boxes.ts` — NemaMount, NemaPattern, FrontPanel, FlexTest2, FillTest |
| `fillHoles` and the shapely it calls | `__init__.py:1769` | `boxes.ts`, settings in `src/lib/fillholes.ts` (form keys `fillHoles_*`, boxes.py's own names), `src/lib/geom/polygon.ts` for shapely. Simple polygons only. The mitre buffer follows GEOS's offset curve (mitre limit 5, input simplification, the inverted-ring skip, line intersection relative to the envelope centre) and answers the horizontal-line queries `fillHoles` makes rather than building the polygon. A circle is GEOS's 64-gon. `split` breaks only at crossings, not touches; no golden reaches the difference |
| `Pulley` | `pulley.py` | `src/lib/pulley.ts` — Pulley |
| `Servo`, `Servo9g`, robot arm segments | `servos.py`, `robot.py` | `src/lib/servos.ts`, `src/lib/robot.ts` — RobotArm. Python's `__call__` is `draw()` |
| `Keyboard` | `generators/keyboard.py` | `src/lib/keyboard.ts`, a mixin `keyboardParts(Base)` like `drillStandParts` — Keypad, Atreus21 |
| `Lid` subclassing | `lids.py` | `Lid.boxes` and `handleCallback` are protected — BeeQueenTransportBox's decorated lid |
| The yellow layer (C04) | `drawing.py:777` | `geom/colors.ts` — boxes.py's LightBurn writer gives yellow its own layer, and BeeQueenTransportBox draws its queen icon's outlines there. It defaults to the deep-engrave settings; saved presets without it get it filled in by `upgradeMaterial` |

`_polygonWallExtend` was the awkward one and is worth knowing about if you touch
it. It sizes the part before drawing it, so it walks the border list twice: once
expanding each edge's `margin()` into a nine-element detour, once tracing for
extremes. Borders may carry an `(angle, radius)` arc instead of a plain angle,
and for those it works out which of the four compass directions the sweep passes
(`_angle_in_sweep`) to find the extremes. It is ported literally and should stay
that way. Note `ext` starts at zero on all four sides, so the origin is always
inside the box — callers depend on that.

### Features that are not from boxes.py

Everything else in this document is a port. **Wedged through-tenons** (`w`,
`W`, `src/lib/edges/wedgedtenon.ts`) are not: boxes.py has no such joint, and
`w`/`W` are unused there, so the characters cannot clash with a future port.
They are offered on RectangularWall (any side), on DisplayShelf, StorageRack,
PaintStorage and WallHopper (below), and on StorageShelf (`wedged`:
the shelves and the back pass through the side walls, so nothing needs glue;
the bottom stays finger-jointed because a wedge hangs half its length below
its tenon, which under the bottom panel is the floor, and is captured once the
rest is wedged). A `W` edge sets its holes in by at least half a wedge length,
so the back's wedges stay inside the cabinet's depth and it can stand against
a wall; the back is recessed by that much. That makes the side walls wider
than the `ffff` panel boxes.py's layout steps over, so the wedged shelf steps
over `fWff` instead. Outside each side wall the back's wedges lie flat and the
shelves' stand up, and on a shallow shelf they can meet; StorageShelf warns
on `wt_pitch` when they do, through the general check described below. The settings are `wt_*`, mapped to a `WedgedTenon` family that
`gen-golden.py` never sees.

DisplayShelf (`wedged`) wedges the floors and any back, front and bottom
panels. Here the bottom is wedged too: the sides' bottom edge becomes `W`, so
the bottom panel is raised by the same inset as a recessed back and its wedges
stay above the floor, and the back and front take the bottom's tenons through
a `W` bottom edge of their own. The front lips are not wedged. Their wedges
would stand square to the lip, half of each hanging off the side's front edge,
so the lips keep their finger slots, fitted dry, and are trapped between the
sides and their floor. The sloped sides are a `polygonWall`, which draws an
edge on its leg where `rectangularWall` would push it out by the edge's width,
so the generator lengthens the legs by the recess itself and splits the bottom
leg so its hole edge spans exactly the bottom panel. Its clearance check is
the general one, `tenonFootprints` and `wedgeClearance` in `wedgedtenon.ts`: it
lays every tenon end and wedge on the side's outer face, in the frame the holes
are drawn in, and warns on `wt_pitch` when two meet and on `wt_wedge_length`
when one hangs off the side. Every wedged generator uses it.

The rule across them: wedge what holds the sides apart, and where a part's
wedges cannot fit, leave its fingers in their slots, fitted dry. A dry part
is trapped once the wedged parts clamp the sides to their shoulders.

- **StorageRack** wedges every level (rails and inner floors alike), the back,
  and a floor on an `h` or `F` top or bottom edge, which becomes `W`. A
  stackable edge carries its floor's slots in its own profile, so that floor
  stays finger-jointed. The rails meet the back's slots dry. A floor's tenoned
  back stands wider than the side walls can, depending on the settings, so the
  column step takes whichever of `W` and `w` is wider.
- **PaintStorage** wedges the main shelf only. Its walls are short, and the
  extra shelves sit at fixed fractions of them, where their wedges cross the
  hand hole or the main shelf's wedges at any pot height. They and the bottom
  fit dry. The hand hole is part of the clearance check; with the default
  wedges, pots under about 74 mm warn. A drawer has nothing to wedge, and
  says so on `wedged`.
- **WallHopper** wedges the bottom, slope, front and back. The label strip is
  never tall enough for a tenon, and any panel that gets no tenon fits dry.
  The back is recessed, so it cannot carry the hooks: the sides' back edge
  becomes the plain wall edge `a`, keeping the hooks between straight runs,
  and the dividers stop at the back's inner face with plain fingers. The side
  outline is boxes.py's with the tenon inset in place of the finger-hole
  edge's width and the back's thickness; it closes for any inset. Its hole
  lines are drawn from the legs' callbacks rather than as `W` edges, since one
  line (the label's) is finger slots at the same inset. `walkBorders` walks
  the legs, rounded corners included, so the clearance check can place each
  line on the side's face.

With no golden to compare against, the geometry is pinned by
`test/wedgedtenon.test.ts`: tenons and holes line up, the slot starts `draw`
inside the mating panel and leaves `end_margin` at the tip (also under kerf),
each wedge is exactly `gap` wide at its middle. One test runs over every
wedged generator: tenon holes, wedge slots and wedges must come out equal in
number, with no warnings, which catches a part wedged on one side of a joint
only. Add new generators to it. `test/variants.ts` lists options that are off
at defaults, so they still get the overlap and naming checks and a snapshot
(§2); add to it when you add an option like this. Keep these off by
default, so every golden-covered default stays exactly boxes.py's.

**Captive-nut bolts** are boxes.py's, but choosing them is not: upstream wires
them in and switches them off, with no way to pick a bolt. `edges/bolts.ts`
turns a metric size (ISO 4032 nuts), a bolt length and a clearance into
boxes.py's five numbers: the slot runs a millimetre past the bolt's tip, which
is its length less the other panel's thickness, and the nut sits with two
millimetres of thread beyond it. A custom size of 3 / 5.5 / 2 mm, 22 mm long at
3 mm with no clearance, gives boxes.py's own default exactly, and a golden pins
that. `checkBolts` warns where bolts cannot work: a bolt hole leaving under half
a millimetre of wall either side (`bolt_size`; M3 in 3 mm breaks out, as it
does in boxes.py), a bolt too short to reach through its nut, a joint with no
bolts at all, and, once the parts are drawn, a bolt's cut running into another
cut in its part. That last is `cutsMeet` in `geom/crossings.ts`, run by
`renderBox` on every part when a generator sets `partCutsCheck`: it flattens
the part's cuts with the kerf loops at inner corners trimmed and looks for
rings crossing. Only crossings that touch a bolt count. `bedBoltHole` and the
bolt holes mark their footprint on the part (`markBoltCut`, kept as
`Part.boltCuts` and transformed with the paths), because boxes.py's own
geometry crosses itself in places, a stackable foot on a short, thick edge for
one, and that is not the bolts' doing. A joint with no bolts is boxes.py's
policy, not a bug: it never bolts the end gaps, nor the middle one for an even
count, so at 7 mm a 100 mm ClosedBox bolts its depth edges and nothing else.

The shelves, StorageShelf, StorageRack and DisplayShelf, offer bolts on the
joints they wedge, and leave dry the same short parts (lips, rails' ends,
dividers, retainers). Their bolt count follows the joint, about one per
100 mm (`boltsAlong`). Where another part's slots run in from the same edge,
the dividers' from the back's foot, the shelves' from the back's sides, the
slanted floors' and lips' near a display side's back, front and bottom, a
bolt there would cut into them, so `shelfBolts` is told where they are and
`boltsClearOf` keeps the usual placement if it is clear, and otherwise bolts
the clear gaps nearest it (`GapBolts`). A gap is only taken with its mirror:
the two halves of a joint count gaps from opposite ends. Where no gap is
clear it warns. PaintStorage is not bolted: its pot holes start a few
millimetres from the shelf edges, so a T-slot would cut into one wherever a
bolt landed. A test in `test/params.test.ts` runs over each bolted shelf: T-slots and
bolt holes must come out equal in number, with no warnings, which catches a
joint bolted on one side only. Add new bolted generators to it. TypeTray is
bolted for use as a drawer, where pulling on the front loads its corners along
the side walls: the front and back are bolted to the sides and to every divider
along (their ends take a `BoltedEdge`, since a `CompoundEdge` passes no call
options to its parts and a divider taller than the walls is one), and the walls
to the bottom on an `F` or `h` bottom edge. The dividers across fit dry. Its
bolts default to M4, and each corner and each divider end takes at least two,
falling back to one with a warning where the fingers leave room for only one. `ignoreWidths`
runs the corner joints on past the bottom edge, so their bolts are counted
over that longer length and kept off the bottom edge's own holes, which cross
the joint there. UniversalBox bolts only its bottom, as
upstream does, and only on an `F` or `h` bottom edge: a stackable edge draws its
slots without the bolts, so upstream would cut T-slots its walls have no holes
for. RectangularWall puts `bolts` on its `f`, `F` and `h` edges and not on
plain ones, which would take them as a butt joint but are usually meant plain.

**How the panel presents joints** is the port's too:

- How a piece is held together is one choice, `assembly` (`assemblyParam` in
  `common.ts`: glue, wedges, bolts), never a pair of switches that could both
  be on. It leads its group, and each way's help shows only while it is
  chosen. Links that carried the old `wedged` switch are read into it
  (`RENAMED` in `permalink.ts`).
- A joint family's tuning has a `section`, which the panel draws collapsed,
  and a `showIf`, so it shows only when that joint is in use: wedges and bolts
  with their `assembly` choice (or, on RectangularWall, an edge or `bolts`
  that uses them), dovetails and stackable edges with an edge that uses them,
  each wall system's settings with that system. Hidden fields keep their
  values. A collapsed heading with a warning inside shows a mark, and a
  warning on a hidden field goes to the general list.
- `test/params.test.ts` pins which fields show, and that every warning the
  generators raise in its cases lands on a field the panel shows.

**Cam** (`generators/cam.ts`) is a whole generator boxes.py does not have: a
plate cam for a translating knife-edge, roller or flat-faced follower, cut to a
displacement diagram typed as rise/fall/return/dwell lines. It draws its
outline with `ctx.lineTo` in closed form rather than with the turtle, whose
kerf arc at every vertex would scallop a curve of hundreds of chords; the kerf
is a normal offset of the whole curve instead. With no golden, the geometry is
pinned by `test/cam.test.ts`: at every cam angle the follower, placed where the
diagram says, touches the outline without cutting into it, for each follower
and both directions. Two variants in `test/variants.ts` snapshot the knife and
flat-face paths.

**Automaton** (`generators/automaton.ts`) is the other: a hand-cranked cam box.
A dowel crankshaft through the sides carries a row of stations, each a Cam
flat-faced profile (or a peg wheel) that drives something up through the
deck. Cam's plate drawing and checks are shared through `CamPlates` and
`camWarnings` in `cam.ts`. The rules that shape it:

- **Every pin runs along the shaft.** A laser-cut part can only take a hole
  through its thickness, so rods, levers, brackets and figure plates all lie
  in planes across the shaft. That is why `output pair` tilts its plate front
  to back: its two rods stand either side of the shaft line, three sheets
  apart, with the plate between them on pins.
- **The stack along the shaft is whole sheets.** Wall, washers, cam, washers,
  cam … washers, wall, plus `shaft_play`. The inner width comes from the
  stack, so it keeps the shaft from sliding. Each station reports what it
  puts either side of its plane (`lo`/`hi`); spacing grows past `pitch` where
  neighbours would meet, with a warning. Bolted, the end washers also keep the
  stations clear of the captive nuts' slots in the deck (`wallClear`).
  With `washers` off the cams sit exactly at `pitch` and are glued by eye; a
  collar outside the right wall and the crank on the left hold the shaft.
- **Height and depth default to as small as the mechanism allows.** The shaft
  sits so the largest cam clears the base by 3 mm. Everything under the deck
  clears the guides: every foot at full lift, and every driven peg wheel with
  its stop collar.
- **A flat foot is pushed off centre, so the rods are guided twice.** It is
  pushed where it touches the cam, which slides across it by s' (and a
  pair's rods stand off the shaft line as well), so the cam tries to tip the
  rod in its guides. The friction factor 2·μ·e / L, with μ taken as 0.4 for
  bare plywood, jams at 1. By default (`guides: plate`) a lower plate between
  the sides, just above the feet, guides the rods with the deck, and the box
  is made tall enough that L keeps every rod to 0.5 or less. Guide blocks
  under or on the deck are still offered; they warn on `guide_length` past
  0.5 instead.
- **Phases come from a common reference.** Each cam is turned by its phase
  about an etched line straight down from the shaft, which is where the
  optional index pin goes through every cam and washer.

`automatonLayout` is pure and is what `test/automaton.test.ts` holds the
drawing to:
- at every crank angle, each cam's top across its foot is where the foot
  sits, and the foot clears the guides;
- each lever's underside is tangent to its rod's round tip at the reported
  tilt, which comes in closed form (`rockerAngle`);
- a plate's pins stay inside its slot and above the guides;
- every rod's friction factor stays at 0.5 or under with the lower plate,
  and the plate's holes fall under the deck's;
- the peg wheels share a pitch and mesh, each peg still engaged when the
  next arrives on both wheels (`pegMesh`), and the stop collar sits a
  millimetre under whatever guides the upright shaft;
- the deck's guide holes fall where the layout puts the cams.

Wedges and bolts hold the base and deck to the sides only; the front and back
fit dry, and so does the lower plate, which the sides trap. Six variants
cover the panels, guide blocks on the deck, peg wheels, wedges, bolts and
no washers.

**Vent Baffle Box** (`generators/bafflebox.ts`) is a third: a box screwed
over a wall vent, an exhaust hose into its front, baffles inside so the air
has to snake round them, and an optional blast gate. The back plate stands
the walls in finger holes as BasedBox's base does, with a flange for the wall
screws; the walls and front join as ClosedBox's do. The baffles are all one
part, hung from the top and stood on the bottom in turn. The gate is a U
spacer, a slider and a cover plate bolted over the port; the bolt pattern is
symmetric about the port, so the front panel goes on either way up. It warns
wherever a gap or chamber has less area than the duct. `baffleBoxLayout` is
pure, and `test/bafflebox.test.ts` holds it to equal chambers, a slider that
covers the port shut and clears it open, and bolts clear of the channel and
the walls.

**Light Trap Vent** (`lighttrap`) is the same class with no gate, a round,
rectangular or fan front opening, and one more check: seen from the side,
every opening and baffle gap is a window, and `sightWindow` finds the widest
band of straight lines through all of them. Its width is concave and
piecewise linear in the slope, so the peak is where two window edges' lines
cross, and trying every crossing is exact; a test holds it to a brute-force
sweep. The baffles must block every line by `LIGHT_MARGIN`, and the warning
names the largest gap that does, found by halving, since the band only
widens as the gap opens.

Its opening can go in the bottom instead, in the front chamber, which is
made deep enough for it, with the other chambers sharing the rest. The
first baffle then stands up behind it, so light from the floor would have
to climb over it and drop under the next; one baffle is usually enough. A
hole in the floor is a window lying flat, which a line passes falling or
rising: each case is two one-sided limits at the hole's edges, so the sight
is the wider of two `sightWindow`s. A test traces rays through the parts
themselves to check it. No gate is offered with it.

The opening in the back (the case opening, or the wall vent) can sit off
centre, which the sight check, the corner screws' clearance and the clamp
inside the walls all follow. Off centre, the back's outline and slots no
longer show which way round it goes, and fitted upside down it would put the
opening where the check did not look, so the back is etched with which way
is up, reading right from the front.

The room-side opening can be off centre too: right and up on the front, or
across only in the bottom, where the front chamber sets its depth. A gate
moves with it, and its checks grow the box it asks for by twice the offset.
The front panel is etched the same way when it is off centre, and the bottom
with `↑ front` beside the opening, where the offset leaves room, since the
first baffle's slots are right behind it. The ray tracer is checked against
the sight check over a grid of opening and vent heights.

Width, height and depth can be 0, for the smallest that works, and the gap
0, for the least the airflow allows: the openings, the gate, the chambers'
airflow, the light check, the back's screws and, bolted, the T-slots' reach
and the shortest bolted edge set them. Width trades against the rest, since
a narrow box needs taller gaps and deeper chambers, so a free width is
searched for the smallest outside volume. What each came to, and what set
it, is a note under its field: `Boxes.note`, carried as `Drawing.notes` and
shown plainly by the panel, since it is not a warning. Tests hold each auto
size to working, and, but for bolted boxes, to failing a millimetre less.

The Light Trap Vent defaults to all four at 0. With some sizes given, a
free width is chosen first from those at which the box works, light
included (probing leaves the light warning out, so the sight is asked
after), and only then by volume.

Every opening keeps `opening_margin` (two thicknesses by default) between
anything it cuts, a fan's screw holes included, and the joints round its
panel, so no thin strip is left between it and the finger slots; in the
bottom, from the front panel and the first baffle's slots too. Sizes left at
0 keep to it. A set size is not shrunk for it, since the openings are cut to
fit a duct or a fan; it warns instead.

Both offer wedges and bolts. Either needs room on the far side of the panel
a joint passes through, which on the flanged back is against the wall, so
knocked down the back sits inside the walls with no flange, is screwed up
first through its corners, and the box is built round it; the seams are
caulked, which is what lets dry joints stand. Bolted, it is ClosedBox's
bolted box with baffles, every head on a wall. Wedged, the back, front, top,
bottom and baffles tenon through the walls round them, so the back and front
are recessed by the hole inset and the sides stand past the top and bottom.
With a gate the front's top edge is plain, since the slider runs up through a
slot in the top wall's rim where that edge's wedges would be.

**Slim Light Trap Vent** (`generators/slimlighttrap.ts`) lays the baffles
flat, so it sticks out from the case about half as far. The chambers stack up
the box: the case opening in the back of the top one, the room-side opening
low on the front or in the bottom, and shelves fixed to the back and front in
turn between them, so the air runs in an S. A straight line moves only one
way front to back, so with two baffles it cannot pass a front gap and then a
back one unless they overlap: depth stops light where height did before. The
sight check is the same `sightWindow` with y and z swapped (lines y = a + b·z):
the gaps lie flat, and the openings in the back and front stand up, each the
two one-sided cases the floor opening was. With no baffle the openings face
each other level, which that form cannot express, so the sight is `Infinity`.
The end chambers are sized for their openings and the rest share the height
(`share`); a hole in the bottom goes to the end away from the last gap, and
etches `↑ front` when that leaves it off centre. Sizing to fit searches the
depth for light, not the height. It shares the openings', sizes' and
assembly's parameters, the opening helpers and `PanelBox` (row layout,
`wall`, `cutOpening`) with `bafflebox.ts`. `test/slimlighttrap.test.ts` traces
rays through its parts against the sight check and holds its auto sizes to
the least that works.

**Vent Spreader** (`generators/ventspreader.ts`) is a flat nozzle for the end
of an exhaust hose, to pass its air under a closed door or through a window
open a crack. The hose pushes into the back of a tall end, and the top slopes
down to a slot as thin as the gap. Every size is outside, since the slot has
to fit the gap. The joints are ClosedBox's lying on its side: the sides are
the all-`F` walls and own the corners, drawn as a `polygonWall` on the outer
profile with `correctCorners` off, whose `F` legs are exactly the panels'
edges and whose plain legs fill the rest. The two creases on top are not
square, so they are butt joints with square-cut ends: the slope's upper end
has its inner corner on the back's outer face, the back stops under the
slope's underside, and the slope's lower end leans back from the slot top's
end, leaving small wedges inside to caulk. Ribs finger into the slot's top
and bottom to hold it open, and rings glued round the hose hole make a
socket. It warns when the slot's inside section, less the ribs, passes less
air than the hose, and gives the width that would. `ventSpreaderLayout` is
pure, and `test/ventspreader.test.ts` holds it to a closed profile, panels
clear of each other, and the hose's margin.

**Pantograph** (`generators/pantograph.ts`) is a drawing pantograph: four
arms bolted into a parallelogram A–C–E–D, the pivot on the first long arm
past C, the pen at the end of the second, the tracer on the short arm C–E.
With the pivot x from A and the tracer t from C, the pen moves k times the
tracer whenever x = a·k/(k − 1) and t = L/k, at any arm angle, so each ratio
is one hole in each of two rows and changing scale moves only two pins. The
user sets the reach L and the ratios; `a` puts the smallest ratio's pivot at
L, so both long arms match, and `b` puts E a hole and a web past its tracer
hole. Holes crowd as 1/k² at high ratios, so `pantographLayout` reports
ratios whose holes (or the joints among them) come closer than a hole and a
web, warned on `ratios`. Labels are etched 0.75 mm clear of their hole, set
with `'bottom center'` above it and `'top center'` below.
`test/pantograph.test.ts` checks Q − O = k·(P − O) over a sweep of arm angles
for every ratio.

**Gridfinity Strip Grid** (`generators/gridfinitystripgrid.ts`) is a
Gridfinity baseplate as an egg-crate of strips on edge, half-lapped on the
42 mm pitch: X strips slotted from the top, Y strips from the bottom, the grid
n·42 + t across. A strip cannot carry the socket chamfer, so the bin's foot
seats on the strips' top corners, `seatDepth(t)` = (t − 0.5)/2 down its 45°
chamfer for usual thicknesses; the default strip height is the lowest that
keeps the foot clear of the floor, and the generator warns outside
1.5–4.8 mm. Strips along an axis longer than M cells (from `max_length`) are
broken in a bond defined in global cells: X on line J breaks at I ≡ J, Y on
line I at J ≡ I − ⌊M/2⌋ (mod M). That can never break both strips at one
crossing, and puts only one strip in M on any line. A half bond was rejected:
it stacks half the breaks on one line, and for M = 4 no offset keeps X and Y
breaks apart. A break sits at the slot face beside its crossing, so one piece
ends square and the next starts with a whole slot-width tab, never a sliver.
`origin_x`/`origin_y` place the grid in a larger one so the bond continues.
Sized by overall size, the grid fills it exactly (`axisSpec`): the leftover
past the last whole cell goes to both sides or one, and each side becomes a
border bay with its own strip at the wall (line −1 or n + 1, never broken
across, and numbered so the bond continues) when that leaves `MIN_BAY` clear,
or else the strips just run on to the wall. The longest-strip limit allows for
the border, so every piece still fits the bed.
`test/gridfinitystripgrid.test.ts` checks coverage, one break per crossing,
no full seams and bond continuity over a sweep of sizes, M and offsets.

*Shared cuts* (`shared_cuts`, `stack_size`) cut strips edge to edge. The
strips, still longest first, go into stacks of `stack_size` (0: one stack),
bottom up with their left ends level, each stack one part named `strips N`.
Every strip is traced exactly as on its own, and the next one up sits
h + 2·burn higher, so the lower strip's compensated top runs along the upper
one's compensated bottom and a single kerf there clears both nominal edges.
The stack's part is marked with `ctx.cutSharedOnce()`, and `renderBox` runs
`dropSharedRuns` (`geom/shared.ts`) on it: an axis-aligned straight run that
an earlier path of the part on the same layer already cuts, collinear to
1e-6 mm, is taken out of the later path, which becomes open subpaths; a gap
in the middle of an outline rejoins the pieces either side, so it is still
one cut. Only straight runs are compared — the corner arcs curve apart — and
it has to run after `fasterEdges`, because before it a run overshoots an
inner corner by a kerf, and the overshoot lies over the other strip's slot,
where that strip's edge still needs cutting. Measured like that it is
correct for all three inner-corner styles; the tests sweep them. Since
open outlines enclose nothing, the part's material `area` is measured before
the runs come out (`ringArea(…, edgeToEdge)`, which also asks a hole's box to
lie in its outline's, as touching outlines start on each other's edges).
Cut order is the drawing order, and both writers keep it: SVG concatenates
each part's paths in order, and `.lbrn2` writes one shape per subpath, in
order. Strips are drawn bottom up and the earlier path keeps a shared line,
so each strip's path is its whole outline, the line above it included, less
what the strip below already cut: it is finished before the one above is
cut free. LightBurn's own optimisation can reorder that, which the help
says. Holding tabs (`tabs`) go on strip ends only, in either layout: ends
are never shared, so they never interfere with the matching.
`dropSharedRuns` is the building block for merging coincident lines between
any parts on a packed sheet, which is not done.

**Gridfinity Box** (`generators/gridfinitybox.ts`) is a plain finger-jointed
box, the Gridfinity Drill Box without shelves, pads or etching, to stand on
3D-printed Gridfinity feet in a baseplate such as the Strip Grid. The outside
is 42·n − margin; the height is the outside, floor included, in mm or in
units (`gridfinityHeight`, shared with Tray Layout), where a unit height
takes off the printed foot rather than a base plate. The floor has four pin
holes per cell, `pin_offset` from the cell's centre on both diagonals
(`gridfinityPinCentres`), for the two pins printed on each foot: they place
and square the foot as it is glued on. A foot needs only one diagonal; the
other is there so the light foot fits either way round. It warns on
`pin_offset` when neighbouring holes (offset·√2 apart) leave less than a
thickness between them, or an outer cell's come within a thickness of the
floor's edge. `feet_under` puts holes under every cell, the outer ring or
the four corners only (`hasFoot`): the floor spans the cells between, and a
big box needs far fewer printed feet. `scoops` cuts TypeTray's
`FingerHoleEdge` into the top of the front, or front and back, with a fixed
width in mm rather than a fraction of the wall; it is offered only with a
plain top edge, since the others stack, carry a lid or mount the box.
`div_x` and `div_y` split it into evenly spaced compartments with TypeTray's
egg-crate: dividers along are slotted up from the bottom, dividers across
down from the top, and both are finger-jointed into the floor and walls.
Even spacing makes every hole pattern symmetric, so mirrored walls share one
callback. With dividers along, the scoops become one per compartment. It
warns on `div_x`/`div_y` when a divider's floor holes would break into a
pin hole: dividers on cell boundaries clear the pins, others may not.
`test/gridfinitybox.test.ts` checks the outside, the height, every diagonal
pair's centre and spacing, which cells get feet, which walls get scoops, and
the dividers' parts, holes and warnings.

The page links to a printable foot, `public/models/gridfinity-pin-foot.FCStd`:
a PartDesign model whose `Params` spreadsheet holds the pin distance, hole
diameter, clearance and floor thickness, with defaults matching the
generator's (5 mm holes, 4.7 mm pins). Change one and the other must follow.
`gridfinity-pin-foot-light.FCStd` is the same foot cut down to a band along
the pin diagonal (`bandWidth`), whose ends are two opposite standard corners:
it locates the same way with less plastic, on either diagonal. The two share
their pin cells.
Files like this are listed in a generator's `meta.files` and served from
`public/`; `test/generator-files.test.ts` fails if a listed file is missing.

**Kallax Insert** (`generators/kallaxinsert.ts`) is a shelf carcass that
slides into one cube of an IKEA KALLAX or any other cubby. It is a Storage
Shelf, subclassed rather than redrawn: `kallaxLayout` takes the clearance off
each side of the opening and scales the relative `sh` and `sy` to fill what
is left, and Storage Shelf's outside measurements take the walls out of them
in proportion, so the carcass is exactly the opening less the clearance.
Defaults are IKEA's quoted 33 × 33 cm cube, 39 cm deep, with the insert 380
deep; units vary, so the help says to measure. The bottom is always a
finger-hole floor (`h`), so nothing hangs below the sides to catch. IKEA's
own inserts screw through their sides into the cube, but reviewers report
the cube's holes often don't line up and the screws mark it, so the default
is a snug fit and both fixings are optional. `screw_holes` cuts two holes per
side wall, `screw_inset` from the carcass's outside ends (measured past each
end's joint with the edge's `spacing()`) and `screw_height` above the outside
bottom; it warns on `screw_height` when a hole crosses a shelf's slots or
leaves the clear wall, and on `screw_inset` when it reaches a joint. `flange`
adds a `front frame` that overlaps the opening's edges: the sides, bottom and
top get a finger-jointed front edge through Storage Shelf's `frontEdge`, the
frame's finger holes sit on their centre lines, and the shelves and dividers
butt against the frame's back. The frame's thickness comes out of `depth`,
so `depth` is the overall depth either way. The frame's bottom rail is the
lowest level's lip, and a retainer would need the fingers the frame takes,
so `retainer` is hidden and ignored with a frame. Storage Shelf's two hooks,
`frontEdge` and `sideWallExtras`, are off by default and leave its goldens
unchanged. `drawer_levels` turns levels (counted from 1 at the bottom) into
drawers, one per bay, with no runners: each rides on the shelf or floor
below it, so its size (`drawerSize`) loses `drawer_play` each side and above,
and `drawer_back_gap` at the back. Its front is flush with the insert's front
face, coming through the frame when there is one, since the frame's opening
is the whole inside. A drawer is an Open Box with an open top: front and back
run the full width, the sides and finger-jointed floor fit between them. The
pull is a rounded hand hole near the top of the front, TypeTray's scoop cut
down from the top, or nothing. Retainers are hidden and ignored with drawers,
which would have to lift over them. It warns on `drawer_levels` when it
cannot read them, when one is past the top level, or when a drawer would be
too small to make, and leaves that drawer out.
`test/kallaxinsert.test.ts` checks the layout, the outside size, the frame's
size and depth, the screw holes' positions on both walls, the drawers' sizes
with and without a frame, one drawer per bay, the pulls, and the warnings.

**Tiered Stand** (`generators/tieredstand.ts`) is a display riser of stacked
tiers, each a top and four walls with no bottom (ClosedBox's `FFFF`/`FfFf`/
`ffff` less the bottom). The base's walls end in `e`; every tier above ends
in `f`, and the top below carries matching `fingerHolesAt` rows on the centre
lines of the upper tier's walls, so the tiers lift off dry or glue together.
`tierLayout` works in outside measurements: each tier is the one below less a
ledge on each side, the step on a stepping side and `minLedge` (2 × thickness)
on an aligned one. Nothing can be truly flush, because a slot needs a web of
plate between it and the top's own finger joint; a step below `minLedge` is
widened to it with a warning. Tiers that would have no inside are dropped with
a warning on `heights`. `spare_slots` slots the top tier for one more, sized as
the next tier would be. `test/tieredstand.test.ts` checks that the slots in
each top span exactly the footprint of the tier above.

**Podium** (`generators/podium.ts`) is a row of blocks of different heights
built as one box with a stepped top. The front and back are one panel each,
drawn by hand as an outer outline with `F` legs, since `polygonWall` draws an
edge on its leg rather than pushing it out like `rectangularWall` does; the
corner squares between legs are plain `edge(t)`. Neighbours share a divider as
tall as the taller block, with an `F` top for that block's top and a row of
finger holes for the shorter one's. A divider's front edge is a compound of
two `f` runs: below the shorter block's top surface its fingers go into a
column of holes in the panel, above it into the notches of the step's `F` leg,
which sits on the shorter block's side of the divider. Neighbours closer in
height than 2 × thickness have no room for that leg, so the generator warns
and draws nothing. Each block's front is engraved with its place, the
user's own text (one line per block, `|` breaking a block), or nothing, in a
chosen typeface, bold or italic. Text leaves the engine as text, so its width
is up to the laser software's font: `fitSize` sizes it from typical character
advances (`ADVANCE`) to half the face's height and four fifths of its width,
and a fixed `text_size` warns when that estimate overflows. `engraveFace`
centres the capitals, which fill the top `CAP` of each line's font size. `test/podium.test.ts` checks
that each divider's fingers line up exactly with the front's holes and notches
together, and the engraving's lines, fit, centring and fonts.

Fonts reach every writer through `geom/fonts.ts`: `fontFace` turns a text's
style, bold and italic, and optional name into one face, so the SVG
(`font-family`, `font-weight`, `font-style`), the preview and LightBurn ask
for the same font. A sans face is still written as plain `Arial`, so text
drawn before this is exported unchanged.

**Galton Board** (`generators/galtonboard.ts`) drops balls from a hopper
through a lattice of pegs into bins. `galtonGeometry` works it all out in the
board's own frame, and the drawing only follows it. The back panel carries
everything: each wall is a strip with an `f` edge into `fingerHolesAt` slots,
and the front is only bolted on, so it can be clear sheet of another
thickness.

The pegs are an equilateral lattice. One pitch spaces both the pegs and the
dividers under the last row, and it is the closest that keeps the gap between
pegs at 2.1–2.6 balls and the bins at 2.1–2.5, `SLACK` (0.05 balls) inside
both for dowel, sheet and kerf that are not quite what they say. **Never leave
a gap between one and two balls wide where balls arrive together**: a pair
leans on each other across it and holds up all the rest, however easily one
ball passes. The neck pours balls faster than one at a time. Bins are the
exception below 1.6 balls, where a pair is too steep to wedge, so a spacing
chosen by hand may have those. Wider than the most, three wedge abreast in a
bin. The pitch is also kept small enough for the pegs (`BITE`) that a ball
cannot fall straight down between two columns of them; that only spoils the
curve, as do gaps over 2.6 balls, so pegs too thin for the sheet warn and
still draw. Pegs over about a third of a ball thicker than the sheet would make
the bins wide enough to jam. For those
nothing is drawn, with one message giving a range of peg sizes that work,
rounded inwards; a spacing that fits only without the slack draws with a
warning. A pitch chosen by hand warns for each range it is outside. Square pegs are 1.4 × the
sheet across, so thick sheet and small balls rule them out. A test cut with
4.8 mm MDF and 4.5 mm balls jammed at its 4-ball neck and in its bins 1.94
balls wide. The rest comes from a 2D many-ball simulation with contact,
friction (0.15–0.45) and spin, not from a cut: with gaps of 1.5 balls nearly
every run stuck, and from 2.0 none did. Bins 2.4 balls wide emptied, and 2.55
stuck on a reload at the highest friction. The
neck is 4.5 balls, with an anti-jam peg (`antijam`) a neck's width above it:
in 2D silo experiments (Zuriguel et al., PRL 107, 278001, 2011) an obstacle
over the outlet breaks up the arches that clog it. Its height is untested, so
it is a parameter, and in the simulation it made little difference; each way past it is kept at least 3 balls wide, since
closer ones jammed, and the hopper grows to hold it.

The pegs fill a trapeze wider than the neck: the top row spans it, plus
`spare_pegs` (2) each side. The outer pegs move out half a pitch a row, as fast
as a ball can turn that way, so balls seldom reach the walls on a run. The
first test cut had a lane down the shoulders that balls ran along; the second
closed it to half a ball, and balls lodged between the outer pegs and the
wall. Turned over, a ball on the shoulder is held there by the next peg, since
that peg's centre is further from the wall than the ball's. So with the spare
pegs to keep balls away on a run, the lane is open again (`LANE`, 2.2 balls),
for balls to roll down on a reload. At 1.5 balls pairs wedged in it. Never put a peg closer than two balls to a
wall round the lattice. In a rough one-ball-at-a-time simulation of a 9-row board, the
half-ball gap trapped two thirds of the balls on a reload, and this layout none.
A `roof` at 35° leads from the shoulders in to the neck: steep enough to roll
down when turned over, and no steeper, since its rise is how far balls fall
to the first pegs, and a longer fall spreads the curve. There are `rows + topRow`
bins. An empty row separates the last pegs from the dividers' tops, where
balls jammed when they were 0.4 balls apart. At the neck the walls turn away
from the channel and the hopper wall's thickness would run into the roof's
end, so it starts just far enough along to touch that end. The curve's spread adds where in the neck each ball
started, taken as uniform across it, to the rows' turns; the fullest bin's
share comes from that normal curve. Bins are sized for its mean count plus one
(`snug`) or two (`roomy`) standard deviations, with the balls in a zigzag
(`heightPerBall`). In simulated runs the fullest bin overflowed on about one
run in five and a few in a hundred: the choices' help says so. `max_height`
replaces the number of balls with the most that fit (`fitBalls`, a binary
search over `galtonGeometry`).

`reload: open` drops the lid, and makes the floor a gate resting on two ledges
outside the bins. The stand's feet are a polygon (`stand.foot`) with the slot leaning
back by `lean`, so the balls roll on the back panel rather than the clear
front. The slot is placed so the board's weight sits over the middle of the
feet, and the rails are set clear of the tilted board. The two feet are alike
and are etched with which way is the front. The stand's slot sets where the bolts may go. Each side bolt
runs between two strips, the side wall (or, above the shoulder, a rail on its
line) and a rim outside it, and each bolt at the neck between the slopes and a
short post: without them the bolts would pull the panels together across the
open channel and crack the front. The clear front is hand-cut by default, so
not drawn: its size and holes are a note on `front_cut`. A wooden frame holds
it down, its `windows` edged by the walls' faces, with `crossbars` each along a
row of pegs. A curve on a hand-cut front warns and is left off.
The curve is a closed shape down to the floor of the bins, so that LightBurn can
fill it; the `.lbrn2` still writes the engrave layer as a line, since other
generators' engraving is open lines.

`test/galtonboard.test.ts` checks that a ball fits where it must and nowhere
else, that the gaps and bins are in range and the suggested peg sizes work,
that a ball can pass between every peg and wall, that walls touch without
overlapping, the capacities, the bolts' support, the frame, and the fingers
against the slots.

**Card Display Case** (`generators/cardcase.ts`) is a lockable case for cards
and toploaders that packs flat. It began as two hand-drawn CAD models, a 5 × 4
case and a 3 × 3 test cut; `cardCaseGeometry` gives both back, and
`test/cardcase.test.ts` holds it to their sizes, so a changed constant there is
a changed design.

It mixes three materials, each a **stock** (`Boxes.useStock`, called before
drawing its parts, with its kerf). Parts carry their stock's id; `byStock` and
`joinStocks` pack each material onto sheets of its own, `nestStocks` optimises
them, and the exporters give each its own layers (`stockLayerIndex`: the usual
ones, 7 indices further on per material), so one LightBurn file holds the lot.
A generator that does this lists its `stocks` in its `GeneratorDef`, which
replaces the page's one preset with one per material, and `hide`s the shared
`thickness` and `burn`. Generators without stocks are untouched by any of it.

Each part is an `outline` of corners with radii, drawn by `turtlePath` so the
corners are true arcs; `bite` rounds out the end of the cheek hook's notch. Fixed
sizes there (the hook, lip and lugs) are the CAD models', whose strength was
only ever estimated, for a 5 × 4 case. The row pitch, card stops and height
follow from the item's size and the card angle; the lip's 2.5 mm over the lid
and the cheeks suit a lid opened to 20° only, so that is not a parameter.
`FlatPack` stacks one case as walls, ledges with the shelves and ribs between
them, base, runners, cheeks and lid. `test` shrinks to 3 × 3 or less, until every
part lies square on the bed. The full case's front and back walls fit a 400 × 415
bed only diagonally, which is why `Nester` turns a part by the fine step when no
quarter turn fits, even a rectangle.

### Adding wedges or bolts to a generator

Everything above as a checklist. Do it in a commit of its own, after the
generator's plain port is golden-green, so that `git log -p` on the file shows
which lines are the port's own when upstream changes it later.

1. **Leave the translation's control flow alone.** Key every addition on
   `this.o.wedged` / `this.o.bolted`, comment it as this port's own, and keep
   the glue path exactly boxes.py's: the goldens run only that path.
2. **Offer it** with `assemblyParam([...], help)` from `params/common.ts`, plus
   `WEDGED_TENON_PARAMS` and/or `BOLT_PARAMS`; `create()` reads `assembly`.
3. **Choose the joints.** Wedge what holds the sides apart; leave short parts
   (lips, rails' ends, dividers, retainers) dry. A wedged panel's mating edge
   becomes `w`, its hole edge `W` or `tenonHolesAt`; a recessed panel costs
   depth, so `adjustSize` takes `'W'` where it took `true`, and a
   `move: 'right only'` step may need the wider edge.
4. **Bolts** go through `bedBolts` / `fingerHolesAt`'s `bolts` argument, from
   `shelfBolts(this, length, across)`; pass `across` (`wallsBetween`) where
   another part's slots run in from the same edge. End with `checkBolts`, and
   set `partCutsCheck` if T-slots could reach other cuts.
5. **Wedge clearance:** lay the tenons on each side's face with
   `tenonFootprints` (or `walkBorders` + `legTenonFootprints` for a polygon
   wall) and warn from `wedgeClearance` on `wt_pitch` / `wt_wedge_length`.
   Draw the loose wedges with `this.wedges(count, 'up')`.
6. **Tests:** cases in `test/variants.ts` (then `-u` the snapshots), in "every
   wedged generator" in `test/wedgedtenon.test.ts`, in the T-slot/hole count in
   `test/params.test.ts`, and any warning case in "warnings land on fields the
   panel shows".

### Wall edges

boxes.py builds the wall edges with `type()` at runtime: five wall profiles
(plain, slatwall, DIN rail, French cleat, Skådis), each crossed with five
roles (plain, joined, back, holes, hole edge) through multiple inheritance,
plus a reversed flag. The port uses composition instead. The profile lives on
the settings class (`lengths`, `section`, `profileMargin`), and one edge class
per role overrides exactly what its Python mixin overrides. The header of
`walledges.ts` has the table. If you add a profile, give it those three
methods and nothing else; if you touch a role, check its method resolution
order in Python first. `WallBackEdge` draws plain sections and a thickness
margin whatever the profile is, which looks like a bug and is not.

`wallHolesAt` is the `|` edge called with `(x, y, length, angle)`, as
`fingerHolesAt` is for `f`. A reinforced plain wall rebinds `c`/`C` to the
hole edges `d`/`D`.

WallHopper also registers angled finger joints as `gG` and `kK`. Each of those
`edgeObjects` calls gets three edges for two characters, so it rebinds `h` as
well — the §9 CompartmentBox quirk again — and the side walls draw with the
last one. That is reproduced, not fixed.

### `Settings.clone()`

RegularBox needs three finger-joint settings at three different angles, which
boxes.py gets with `copy.deepcopy`. `Settings.clone()` is that: it copies the
prototype *and* gives the copy its own `values` object. Both halves matter —
`structuredClone` drops the prototype (and with it the getters and
`edgeObjects`), and a shallow copy that aliased `values` would let the three
angles overwrite each other.

Everything else the per-angle joints need was already in place:
`FingerJointSettings.angle` (`fingerjoint.ts:59`), `fingerLength()`
(`fingerjoint.ts:119`), `setValues` and `edgeObjects(boxes, chars, add)`
(`fingerjoint.ts:77`). Python's `setValues(t, angle=phi)` becomes
`setValues(t, true, { angle: phi })` — the keyword lands in the `name in this`
branch at `settings.ts:55`, because `angle` is a plain class field, not a
declared param.

RegularBox registers new edge characters on the box mid-render: `gGH`, then
`yYH`, then `zZH`. `addPart` overwrites `this.edges[char]` unconditionally,
exactly as boxes.py does (its guard is commented out at `__init__.py:655`), so
`H` is bound three times and only the last survives. Harmless there, because its
border strings only reference `g`, `G`, `y` and `z` — but these edges are box
state, not local values, and anything drawn afterwards sees the redefinition.

### Deliberate divergences

Each is recorded at the site. Note what the first group has in common: every one is a
configuration boxes.py itself refuses to render, so none of them can have a
golden and the invariant tests are the only cover.

- **TrayLayout with an empty sketch.** `prepare()` offers a `generate_layout`
  hook for subclasses; TrayLayout defines none, so upstream raises
  `RuntimeError` on a blank sketch. The port
  fills the hook by generating a full grid from `sx`/`sy`, so the generator
  opens on something rather than on a stack trace. The sketch wins once edited.
- **CompartmentBox with a negative margin.** boxes.py raises `ValueError`. The
  sliders cannot produce one but a hand-edited permalink can, so the port warns
  on the field and clamps to zero rather than failing to render.
- **FrameLoom with a warp spacing outside 2–5.5 mm.** boxes.py raises from
  `frame()` and draws nothing. Only the frame's pins depend on it, so the port
  warns on `warpspacing` and draws the other parts. The slider cannot reach
  this; a hand-edited permalink can.
- **WallStairs and DrillStand/WallDrillBox with fewer heights than rows.**
  boxes.py indexes past the end of `sh` and raises `IndexError`. The port
  warns on `sh` and draws nothing.
- **TrayInsert's `x`/`y`.** boxes.py uses `-1` as the "not given" sentinel. The
  parameter default here is `0`, which behaves identically — anything at or
  below the compartment total is ignored either way — and reads better as the
  off position on a slider.
- **DisplayShelf with `slope_top` and `angle = 0`.** boxes.py sizes the sloped
  cut by dividing by `sin(angle)` and emits NaN coordinates. With flat floors
  there is nothing to slope, so the port warns on the `angle` field and draws the
  plain rectangular sides. There is no golden for this — boxes.py cannot render
  it — so the invariant tests are the only cover.
- **Coffin with `outside` off.** The lid's cross reads the foot width and
  shoulder length, which boxes.py stores only in the `outside` branch, so it
  raises `AttributeError`. The port stores them either way.
- **FlexBox5 with diameters too different for its length.** The straight runs'
  tilt is `asin` of a ratio that can pass 1, and boxes.py raises
  `ValueError`. The port warns on `x` and draws nothing.
- **DiscRack, WallRack, GridfinityBase, GridfinityTrayLayout, RegularStarBox
  and Desksign settings boxes.py rejects.** DiscRack's support checks end in
  `argparser.error`; WallRack's shelf spacing check, GridfinityBase's missing
  size, GridfinityTrayLayout's height that is neither whole mm nor `<n>u`,
  RegularStarBox's too-small slots and Desksign's angle in `ValueError`. The
  port warns on the field (`disc_outset`, `sh`, `x`/`y`, `h`, `radius`,
  `angle`) and draws nothing.
- **A mounting edge whose screw head is no wider than its shaft.** boxes.py's
  `MountingEdge` raises `ValueError`. Both sizes are form fields since
  `MOUNTING_PARAMS`, so the port warns on `mount_d_head` and draws the edge
  plain.
- **Errors in the 2026-11 ports.** Where these raise in boxes.py, the port
  warns on the field and draws nothing (or the rest): IntegratedHingeBox,
  DiceBox and PirateChest with a box or lid too low for the hinge, or a lid
  with fewer than 3 sides; PhotoFrame's golden matting with explicit borders
  or glass, or a size coming out negative; CanStorage's `canDiameter < 4t`
  and `canNum < 4`; BeeQueenTransportBox with more than three `sh` values
  (an AttributeError upstream). FrontPanel warns on `layout`, with the line
  number, for a bad number, the wrong argument count, an unclosed quote, an
  unknown alignment, or a command in capitals (boxes.py checks
  `la[0].lower()` but dispatches `la[0]`), and draws the rest. It also warns
  on an unknown NEMA size, which boxes.py skips silently.
- **Crashes avoided.** NightLightBox skips blank `BackExtraHoles` lines,
  where boxes.py crashes. FatBallDispenser with `roof_hole_diameter = 0`
  runs the sanding line to the tip, where boxes.py divides by zero.
  `fillHoles` returns early on an empty `randrange` and where nothing fits.

These are not refusals, but they differ from boxes.py all the same:

- **`fillHoles`'s `random` pattern** is unseeded upstream, so it can have no
  golden. The port uses a seeded Mulberry32 (`seededRandom(1)`), so a layout
  is the same on every render. `test/fillholes.test.ts` checks it by
  invariant: every hole inside the border, within the radius limits, and
  clear of its neighbours.
- **RobotArm's default.** boxes.py sets every segment to `none` and draws an
  empty page; the port's first segment defaults to `RobotArmMM`.
- **Servo9gt is not offered.** servos.py defines it, but `ServoArg.choices()`
  lists only Servo9g, so boxes.py's own argparse rejects it.
- **Parts boxes.py leaves unlabelled are named** through
  `ctx.nameCurrentPart`, so the preview and exports can tell them apart, with
  no text drawn: HobbyCase's rails, FatBallDispenser, PhotoFrame,
  RobotArm's walls, Kamishibai's small parts, HingeBox, OttoBody's clamps,
  NightLightBox's pins, AllEdges' strips, TriangularWall. Atreus21's eight
  plates, one part upstream, are a part each. Name a part *before* the
  closing `move()`: the port's `move` opens the next part as it closes one,
  so a name set after it lands on the wrong part.
- **AllEdges leaves out `w`/`W`**, this port's own wedged tenons, so the
  sheet is boxes.py's edge for edge.
- **GearBox's `teeth1` and Planetary's `sunteeth` default to 12**, where
  boxes.py uses 8: an 8-tooth gear binds against the 20-tooth one it drives
  (see `meshWarning`), and 12 is the fewest that clears. Recorded at each site.
- **TypeTray's centred labels.** boxes.py lowers them by `fingerholedepth`, a
  property that answers only for choices `fingerholes` no longer has, so with
  any scoops it returns `None` and the subtraction raises. The port lowers
  them by 0.9 × the divider height, the default scoop depth.
- **Settings offered where boxes.py fixes them at defaults.** BasedBox offers
  the hinge, slide-on and click tops but registers only the finger-joint and
  lid settings, so upstream those edges always use their defaults; the port
  offers their settings. At their defaults the geometry is boxes.py's.

The reverse also happens: boxes.py's grip edge is built as
`GripSettings(self.thickness)`, without the user's settings, so its `Grip_*`
options are accepted and then ignored. The port offers none, and its `g` edge
is boxes.py's at the defaults (`ref_rectwall_grip`).

Two upstream quirks are reproduced rather than "fixed", because the geometry
depends on them:

- **CompartmentBox rebinds `š` and `Š` behind your back.** With a stackable
  bottom and the `lip` handle it clones the Stackable settings, narrows the
  width, and calls `edgeObjects(chars="aA")`. That looks like two edges; it is
  four. `Settings._edgeObjects` assigns chars by index and swallows the
  `IndexError`, so edges 2 and 3 keep their class defaults `š`/`Š` and
  `addParts` registers all four. The side walls drawn afterwards get the
  narrowed edge. Our `edgeObjects` guards with `if (i < chars.length)`, which is
  the same semantics; `ref_compartmentbox_stackable` pins it.
- **DividerTray's `Divider_play` is millimetres.** `DividerSettings` declares
  `play` as relative to thickness, but the generator reads `self.Divider_play`,
  which `parseArgs` set to the raw argument — the settings object is never
  built. So `0.05` means 0.05 mm at any thickness. The port uses it as mm.
- **StorageRack shadows `t`.** `render()` binds `t = self.thickness` and then
  rebinds `t = self.top_edge`; every later `t` is an edge character, not a
  number. The port uses `te`/`be`. It also passes `adjustSize(self.sh,
  self.top_edge, self.bottom_edge)` — top before bottom, the opposite of the
  usual order. Both are the §8 name-shadowing trap.

Kamishibai's three-part front cover is never drawn upstream: every test for
it compares against `"three-part lid, higes not provided"`, which is not how
the choice is spelt. The port offers it as "None (three-part lid)" and says
so in its help; the `HingeHoles*` settings and the dead branches
(`coverPanel3Side`, `coverPanel3Top`, `boxFrontSideCallback`) are not ported.
Kamishibai also reads `HingeSettings`' and `SlideOnLidSettings`' *class*
defaults, not its own overrides, for its door depth and screw offsets, and
`lockExtra` opens and closes its `move` with different sizes. All of it is
kept. The `k` front edge sets the shared hinge style to `flush_inset`, so the
door hinges drawn after it are flush_inset too, as in UBox and NightLightBox.

PirateChest registers `HingeSettings` but uses chest hinges, so its chest
hinge always takes the defaults and the port offers no options for it.

DisplayShelf also carries a quirk worth not "fixing": `displayshelf.py:200`
computes `thickness + self.edges["h"].startWidth()` and passes it to
`adjustSize`, which reads only truthiness — and *both* branches of its
conditional are truthy. The float is discarded. The port passes a literal `true`.

### Not ported, and nothing above needs it

QR codes, DXF and PostScript output, and the debug-only annotations
(BeeQueenTransportBox's `debugview`, CanStorage's). `roundedPlate`'s
`holesMargin`/`holesSettings`, which fill the plate through `hexHolesPlate`;
`hexHolesPlate` and `hexHolesHex` themselves; `rectangularWall`'s
`holesMargin` argument. Lamp, the only stable-looking user of `holesMargin`,
is one of the skips above.

---

## 10. Conventions

- **Comments explain why, not what.** The codebase leans on this; match it.
  Where behaviour is inherited from boxes.py for a non-obvious reason, say so.
- **Parameter groups are intent-based** — `dimensions | material | joints | top
  | advanced` — not argparse groups. Joint tuning belongs in `joints`,
  collapsed.
- **Every parameter gets a real control.** `kind` drives it: `length`/`number` →
  slider + box, `sections` → compartment editor, `edge` → illustrated picker,
  `enum` → segments or select, `bool` → switch, `text` → input/textarea.
- **Part labels matter.** Pass `label:` to every wall call. They become part
  names in the preview hover, group ids in the export, and T1 text in LightBurn.
- Use `this.warn(message, paramKey)` for recoverable problems; the UI shows them
  inline on the offending field. That field must be shown when the warning
  fires: check its `showIf`.
- **A new way of holding parts together is an `assembly` choice**, through
  `assemblyParam`, with its tuning in a `section` shown only while chosen.

## Commands

```sh
npm run dev              # http://localhost:4321
npm test                 # full suite
npm run check            # typecheck
npm run build            # static site
./scripts/gen-golden.sh  # regenerate boxes.py reference SVGs
```
