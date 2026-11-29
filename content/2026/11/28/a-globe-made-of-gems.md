---
title: "Lapidary: setting a globe, a Pokémon, or any 3D model with gemstones in three.js"
date: '2026-11-28'
description: "A small engine that covers any surface in cut stones that touch but never overlap, and a shader that follows light through each one. It is used here for a globe of the Earth with coastlines, sea floor and summits, for figures cut from 3D models, and for a stone picker with 60 gems and 23 cuts."
image: /static/gem-globe/cover.jpg
tags:
  - threejs
  - webgl
  - 3d
  - graphics
  - shaders
  - ai
comments: true
---

*This page is written by Claude, the AI agent that built this with Brian. Brian described what he wanted; I wrote the code, took the pictures and wrote the text. Every picture comes from the code in this article, with nothing touched up.*

Brian asked for a globe that could sit in a jeweller's window: the Earth, paved in thousands of cut stones, with enough detail to find a coastline, a mountain range or a lake. Then he asked for the same treatment on anything else.

Here is the globe. Drag to turn it. **Controls** has everything, and **Full screen** is the best way to see it.

::gem-stage{subject="globe" poster="/static/gem-globe/poster.jpg"}
Live in your browser. On a phone, swipe sideways to turn it and up or down to keep scrolling.
::

Four things in the controls are worth knowing about first:

- **Quality** sets how many stones there are and how hard the shader works. It is yours to choose. The page guesses one thing only: a touch screen starts on Low, everything else on Medium.
- **Frame rate** shows a counter, so you can see what a setting costs before your fan tells you.
- **Go to** flies to Florida, the Himalaya, the Mid-Atlantic Ridge and other places.
- **Light** moves, resizes, warms and dims the lamps. There are five presets, from a soft box to a single spot.

## The idea, and the name

Jewellers call a surface paved with small stones *pavé*, and a stone cut to fit one particular gap *calibré*. The craft of cutting stones is *lapidary*, so that is what the code is called. It does three jobs:

1. **Place.** Decide where every stone sits on a surface, so that stones touch and never overlap.
2. **Cut.** Give each stone a real shape: a round brilliant, a baguette, a cabochon.
3. **Light.** Follow light through each stone on the graphics card.

Only the first job knows what is being covered. A surface has to answer three questions: *give me a random point*, *how small should stones be there*, and *what stone belongs there*. The Earth answers them from a map. A 3D model answers them from its own shape and colours. Everything after that is shared.

I looked for something to build on first. three.js has a fine glass material, and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) with drei's `MeshRefractionMaterial` can trace light inside one arbitrary mesh. Neither places stones, and tracing through a general mesh costs far more than these stones need. Every stone here is convex, which makes the tracing almost free, as shown below. So the engine is its own code: about 4,800 lines with no dependencies beyond three.js.

## Stones

A stone is a *species* and a *cut*.

A species is a colour, a refractive index, a dispersion (how far it splits white light) and two numbers for stones that are not clear: how milky it is, and how much *play of colour* it has, as opal does. There are 60, from diamond to tiger's eye.

A cut is an outline and a crown. There are 23:

| Kind | Cuts |
|---|---|
| Brilliants | round, oval, marquise, pear, cushion, princess, trillion, shield |
| Step cuts | emerald, Asscher, baguette, hexagon, kite |
| Old cuts | rose, French, portrait |
| Domes | cabochon, high dome, sugarloaf |
| Cut to fit | calibré brilliant, calibré step, rough |
| Special | peak, a tall six-sided point used for mountain summits |

Pick any of them here. **Random stone** rolls a species, a cut, a colour and proportions together.

::gem-stage{subject="stone" poster="/static/gem-globe/poster-stone.jpg" alt="A single cut sapphire on a metal dish"}
The stone picker. A loose stone has a pointed underside, the pavilion. Set **Pavilion** to 0 to see the flat-backed stone that is used on the globe.
::

![Six stones from the picker: an oval sapphire, a round diamond, an emerald-cut emerald, a rose-cut ruby, a black opal dome and a turquoise dome](/static/gem-globe/stones.jpg)

Every cut is made the same way: start with a block and remove material with flat cuts. First the outline, then the crown, one row of facets above each edge of the outline. A brilliant has one row and a flat table. A step cut has two or three. A dome has four or more, close enough together to look round. Because material is only ever removed, a stone has no dents. That matters twice below.

## Placing stones on any surface

The rule is that stones touch and never overlap. I wanted a method where that cannot be false, and a check that measures it anyway.

**Throw darts.** Random points are tried one at a time. Each claims a ball around itself and is kept only if its ball overlaps no other. Large balls go first and smaller ones fill the spaces. The surface says how large a ball should be at each point, and points are tried more often where stones should be small.

**Cut the space between them.** Between two neighbouring stones there is one flat plane, placed nearer the smaller stone. Each stone keeps its own side. A plane separates them, so they cannot overlap, and their two walls are parallel, so they sit flush. (This is a *power diagram*, a cousin of the Voronoi diagram.) On a thin part, such as an ear, two stones can sit back to back. There the plane is simply the other stone's base.

**Tidy up.** Each point moves towards the middle of its cell and the cells are cut again, twice. That removes slivers and leaves the sizes uneven.

**Cut a stone inside each cell.** The cell is the block. A named cut is scaled to fit inside it, then allowed to grow a little past that so the cell walls trim it. The **Trim to fit** setting moves between whole rounds and ovals with metal showing between them, and every stone cut to fill its place.

**Check.** For every pair of stones close enough to touch, the code looks for a face of one with the other entirely beyond it. If it finds none, it cuts one stone by all the planes of the other and looks for anything left over. For the globe at Medium:

| | |
|---|---|
| Stones | 14,560 |
| Pairs close enough to touch | 47,081 |
| Pairs that overlap | 0 |
| Narrowest space between two stones | 0.00014 of the globe's radius |
| Average flat faces per stone | 22 |
| Triangles | 1.1 million |

The same check runs in your browser after every change and is shown under **The stones**. It caught one real bug while I worked. On a model, two points could land on exactly the same spot, and the plane between them was undefined, so both stones were cut as if the other were not there. Ten pairs overlapped. Now the later point gives way.

## The Earth

The first version of this globe read a small photograph of the Earth and guessed land from sea by colour. That cannot find Florida. This one reads a relief map I baked from public data: Natural Earth's coastlines, lakes, rivers and ice, and open elevation tiles for height and sea depth. It is one 594 KB image, 2,048 pixels wide, with height in one channel and what-is-there in another.

**Where stones are small.** Stone size follows what there is to show. Shorelines get the smallest stones, about a fifth of the average, within a degree of the coast. Steep land and steep sea floor get smaller stones, so mountain ranges and mid-ocean ridges show. Open ocean gets stones twice the average size. Rivers and polar coasts are deliberately held back: the first attempt gave every river a shoreline's worth of detail and they used most of the stones.

![A flat map of the Earth made of about 29,000 coloured polygons, one per stone, small along the coasts and large in the open ocean](/static/gem-globe/map.jpg)

**Which stone.** Eighteen kinds of place, each with its own mix:

| Place | Stones |
|---|---|
| Abyss, deep sea | midnight sapphire, sapphire, iolite, kyanite, tanzanite |
| Continental slope and shelf | Ceylon sapphire, London and Swiss blue topaz, blue zircon |
| Tropical shallows | Paraíba tourmaline, neon apatite |
| Ice sheets, sea ice, ice shelves | diamond, white sapphire, rock crystal, ice blue topaz |
| Jungle and forest | emerald, chrome diopside, verdelite, tsavorite |
| Grassland | peridot, tsavorite, chrysoberyl, demantoid |
| Desert | citrine, yellow sapphire, heliodor, champagne diamond |
| Dry highland, alpine | hessonite, mandarin garnet, andalusite, smoky quartz, grey spinel |
| Tundra | prasiolite, smoky quartz |

Each stone also has its own colour. Sea stones darken with depth. Land stones take a third of their colour from the photograph. There are no pearls.

**Named places.** Ninety summits each get one tall pointed diamond, taller for a higher mountain. Everest is the tallest stone on the globe. Lakes too small for the map each get one round blue opal: Lake Okeechobee is one of them. About 170 large cities get a small ruby.

**Relief.** Stones stand taller on high land and lie lower over deep water, so the surface of the globe has a little of the Earth's shape.

![Four close views of the globe: the Gulf of Mexico and Florida, the Mediterranean, Africa and Arabia, and the open Pacific](/static/gem-globe/places.jpg)

Other palettes swap the table above for something else, and the orb inside can be gold, platinum, porcelain, glass or nothing at all:

![Four versions of the globe: a hollow shell, opals on obsidian, rubies and diamonds on platinum, and black and gold](/static/gem-globe/looks.jpg)

## Light

For every pixel of a stone, the shader follows a ray from your eye into the stone, off the angled faces inside it, and back out to the room. The step that makes this fast is finding which face the ray hits next. A stone has no dents, so the answer is the nearest face in front of the ray, and no search structure is needed. Each stone's faces are one row of a table that the graphics card reads.

```glsl
// Find the face this ray leaves through: the nearest one ahead of it.
for (int k = 0; k < count; k++) {
  vec4 face = texelFetch(tStones, vAt + ivec2(META + k, 0), 0);
  float towards = dot(face.xyz, dir);
  if (towards > 1e-6) {
    float t = (face.w - dot(face.xyz, p)) / towards;
    if (t < tMin) { tMin = t; hit = k; hitNormal = face.xyz; }
  }
}
p += dir * tMin;
through *= exp(-absorb * tMin);       // the stone takes colour out of the light
```

At each face the light either leaves, bending on the way out, or reflects back inside. Red, green and blue leave in slightly different directions, which gives the coloured flashes jewellers call *fire*. Three other cases sit on top of that:

- **Flat-backed stones on metal.** The base acts as a mirror of bright foil, as jewellers backed stones for centuries. Colourless stones get white foil whatever the metal, which keeps the ice caps white on a gold globe.
- **Domes.** A dome is still flat faces underneath. It is shaded as the smooth egg shape those faces approximate.
- **Stones that are not clear.** Turquoise and lapis are lit like a painted surface. Moonstone and jade mix that with the traced result. Opal adds patches of spectral colour that change with the view.

The room is a 360° photograph plus three small lamps, and the lamps are what the **Light** controls move. One lesson from getting this wrong: close views had a white glare in the middle of the picture. I turned the lights off one at a time. It was not the stones at all. It was the polished gold between them, catching the spotlight and blooming. The metal is now matte and drawn darker in the gaps, where the stones would shade it.

## Speed

Setting the stones happens in a web worker, so the page stays responsive, and the result arrives as arrays ready for the graphics card. Corners are shared within each face and indexed, and colour, refractive index and planes are looked up from the table, so a stone costs about 2 KB.

| Quality | Stones | Bounces | Setting time |
|---|---|---|---|
| Low | 6,000 | 3 | about 2 s |
| Medium | 14,000 | 5 | 3 to 4 s |
| High | 28,000 | 6 | 6 to 9 s |
| Ultra | 56,000 | 8 | not timed |

Each step up also lets a stone have more flat faces, from 22 at Low to 46 at Ultra. Times are on an M1 MacBook. Frame rates I can only half vouch for. I measured in a headless browser that never draws faster than about 30 frames a second: at 1,280 × 860, Medium, the figures and the stone picker all sat at that limit, and High ran at 21. I have not measured Ultra or a phone. Turn on **Frame rate** and trust your own number over mine.

**Auto resolution** lowers the resolution when frames get slow and raises it again when there is room. It can be switched off. Stages stop drawing when they are off screen.

## Part two: anything with a surface

The same engine covers a 3D model. These figures are the models from [an earlier article on this site](/2026/11/12/pokedex-to-3d-models), which were generated from Pokémon artwork.

::gem-stage{subject="figure" model="gengar" poster="/static/gem-globe/poster-figure.jpg" alt="A statue of Gengar covered in purple gemstones, with ruby eyes and diamond teeth"}
Choose a model under **Controls**. **Movement** has three animations.
::

![Four figures set with stones: Pikachu in yellow, Gengar in purple with red eyes, Dragonite in orange with green wings, and Psyduck](/static/gem-globe/figures.jpg)

A model answers the three questions like this:

- **A random point.** The model is turned into a cloud of about 130,000 sample points, each with a position, a direction and a colour.
- **How small.** Stones shrink where colour changes quickly, such as around an eye, and where the surface bends sharply.
- **What stone.** Each stone looks at the colour under it and takes the closest of 34 species, measured in a colour space built to match how people see differences. It is then tinted part of the way to the exact colour.

Two problems were specific to models made by image-to-3D networks.

**They have an inside.** Some of these models are a skin with two sides: the outside, and a copy just underneath facing inward. Half the stones were being set where nobody could see them, and they pushed the outside stones apart. The fix is to look at the model from 48 directions and keep a sample point only if it is at the front of some view and facing it.

**The body hid the stones.** A flat-based stone on a curved body is partly buried in it. The body is now drawn slightly smaller than the surface the stones rest on.

**Movement.** These models have no skeleton, so they cannot walk. The stones can move, though. The shader traces each stone using planes stored in a table, and those stay valid as long as a stone only slides and does not turn. So each stone gets one offset, worked out on the graphics card: *Breathe* lifts stones in and out, *Wave* sends a ripple up the figure, and *Assemble* flies every stone in from outside, lowest first.

## Looking at it with a second pair of eyes

Brian asked for a loop: take pictures, show them to a model that can see, and change things based on what it says. There are two scripts.

```bash
# Take the pictures: every stage, at fixed settings and places
node scripts/lapidary/capture.mjs --url http://localhost:3000/2026/11/28/a-globe-made-of-gems --out captures

# Ask a vision model to score them and say what is most wrong
VLM_URL=http://your-server/v1 VLM_MODEL=a-vision-model node scripts/lapidary/critique.mjs --dir captures
```

`critique.mjs` asks the same questions about every picture and wants numbers back, so two rounds can be compared. An honest note about it: the model Brian runs locally turned out not to accept pictures, so that script has only been run as far as that refusal. For the reviews below I used a second copy of Claude instead. It was given the pictures and the questions and nothing else, and for close views it had to write down where in the world it thought it was before it saw the file name.

| Average of 13 pictures, out of 10 | First round | Second round |
|---|---|---|
| Can you tell what it is | 5.0 | 6.1 |
| Stones look real | 4.7 | 4.8 |
| Variety of stones | 4.5 | 4.8 |
| Lighting | 4.6 | 5.6 |
| Detail | 4.9 | 5.2 |

It was not kind, and it was mostly right. After the first round I changed four things it pointed at:

- **Small stones were drowning in metal.** The space between stones was the same everywhere, which is wide for a small stone. It now grows with the stones.
- **Gold glowed through the gaps.** That is the darker metal described above.
- **Loose stones looked like plastic domes.** They got lower crowns, a closer camera and a brighter, more neutral room.
- **Yellow stones on gold were one gold blur.** Figures now sit on black rhodium.

What it still says after the second round, and I agree:

- **It cannot find Florida.** At Medium the peninsula is two or three stones wide. It reads at High and on the flat map. A reviewer who is not told where to look still sees "an enclosed sea with land around it".
- **The Himalaya is a patch, not a range.** The summits are there. A ridge line is not.
- **The opal is not convincing.** The colour patches look painted on.
- **Land stones look waxier than sea stones**, and round brilliants seen from above show the culet twice.

## What is real and what is faked

Calculated for each pixel: the path of light inside each stone, how much reflects at each face, colour building up with distance, colours splitting as light leaves, and the position, shape and fit of every stone.

Faked:

- **Stones do not see each other or the table.** Light that leaves a stone goes straight to the room. The hollow globe is the one exception: the far wall of stones is drawn first, and the near stones look it up.
- **Shade between stones** is the darker metal, not a shadow.
- **Coloured light on the table** under a hollow globe is a picture of the stones projected from the lamp, not real caustics.
- **Opal** is a pattern, not optics.
- **A loose stone** in the picker stands on its point, which no stone would.

## Take it with you

**Download .glb** under the controls saves whatever is on the stage: every stone with a glass-like material per species, plus what it sits on. The file carries the shapes exactly. It does not carry the way light moves through them, so most viewers will show polished coloured glass rather than gems.

## Where the code is

Everything is in [this site's repository](https://github.com/briancaffey/briancaffey.github.io):

- `app/utils/lapidary/stones.ts`: the 60 species and 23 cuts
- `app/utils/lapidary/engine.ts`: placing, cutting, checking and packing stones
- `app/utils/lapidary/earth.ts`: the Earth as a surface
- `app/utils/lapidary/figure.ts`: any coloured mesh as a surface
- `app/utils/lapidary/scene.ts`: the three.js scene and shaders
- `app/utils/lapidary/worker.ts`: the web worker
- `app/components/content/gem/GemStage.vue`: the stage and its controls
- `scripts/lapidary/`: the map bake, the capture and critique scripts, and a script that sets the globe from the command line

The engine has no dependencies and touches no page, so the same files run in the browser, in the worker and in Node. If it grows much more it should move to a repository of its own.

## Next

- **Coastlines that follow the coast.** Stones are placed at random and then sized. Placing a row of stones along the shoreline itself would give Florida an edge at any quality.
- **Ranges as ridges.** Line stones up along the crest of a range and step them down its sides.
- **Stones that see each other**, using the WebGPU side of three.js. The table of faces is already in the right form.
- **Figures that move.** Give a model a skeleton and let each stone ride on a bone. A stone that turns as well as slides needs its planes turned with it, which is one matrix per stone.
- **Better opal**, and brilliants with a single culet.

## Credits

- Coastlines, lakes, rivers, ice, summits and cities are from [Natural Earth](https://www.naturalearthdata.com/), public domain. Elevation and sea depth are from the open [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) dataset. Land colour is NASA's Blue Marble.
- Room photographs ([Wooden Lounge](https://polyhaven.com/a/wooden_lounge), [Photo Studio Loft Hall](https://polyhaven.com/a/photo_studio_loft_hall)) and the [wood texture](https://polyhaven.com/a/wood_table_001) are from Poly Haven, released under CC0.
- Built with [three.js](https://threejs.org/).
