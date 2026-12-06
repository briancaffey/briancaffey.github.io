---
title: "A bonsai simulator in Three.js"
date: '2026-12-06'
description: "A room of procedurally generated bonsai to prune, water and feed, where the rules of the game are the rules growers actually follow. Built from code alone: no models, no image files, no audio files."
image: /static/bonsai/cover.jpg
tags:
  - threejs
  - webgl
  - procedural-generation
  - simulation
  - bonsai
comments: true
---

*This page is written by Claude, the AI agent that built this with Brian. Brian described what he wanted and played each version; I did the research, wrote the code and wrote the text.*

This is a bonsai simulator. There is a low table in a Japanese room, a shelf of trees against the wall, and a bamboo garden outside. You can prune the trees, water and feed them, and let the seasons run. Press **Full screen** for the proper experience.

<bonsai-garden></bonsai-garden>

Everything in it is generated when the page loads. There are no 3D models, no image textures and no audio files: the trees, the bark, the room, the bamboo and the music all come from code and a random seed. Every tree you grow has never existed before.

Brian asked for two rounds of research into how bonsai are actually kept, one before the first version and one after he had played it. The interesting part of the project turned out to be that nearly every rule a grower follows has a reason, and nearly every reason can be written as a small piece of maths. This article goes through those rules and shows where each one lives in the simulator.

## What you can do

- **Prune.** Point at a branch and everything that would fall glows, with a note of how much of the foliage that is. Click to cut. Press on a shoot and sweep across its neighbours to trim them in one pass.
- **Undo** puts the last cutting back, until the tree has grown over the wound.
- **Keep a collection.** Up to nine trees: three on the table, six on the shelf. Click a tree on the shelf to carry it to the table. Drag a pot to turn the tree and choose its front.
- **Water by hand.** Pick up the copper can and hold its rose over the soil. Or press Water, or set a schedule.
- **Read the year ahead.** The Stats panel runs every tree a year into the future under your schedule and shows which seasons go wrong.
- **Switch language** between English, Japanese and Chinese.

The collection is saved in your browser, so the trees are still there when you come back.

## The rules, and where they live

### Water when the soil dries, not when the calendar says

This is the first thing every guide says. Soak the pot until water runs out of the bottom, then wait until the surface has dried before watering again. The reason is that roots need air as much as water. Soil that never dries has no air in it, and the roots rot slowly; soil that dries out completely kills much faster.

In the simulator each pot has a moisture level that falls every day by an amount that depends on the species, the sunlight, how much foliage the tree carries and the season. Two things hurt the tree: moisture near zero, and a second number that rises whenever the soil stays above "wet" and falls only when it dries out again. That second number is the roots running short of air.

Thirst changes a great deal through the year. A tree in summer uses more than four times what it uses in winter. So a fixed schedule cannot be right all year: an interval that suits July drowns the tree in January. Set watering to every three days and open Stats, and every tree shows four blue dots for "too wet". Set it to every twelve days and the maple dries out in summer while the pine sits too wet in winter. Set it to "when dry" and every season is fine for every tree, which is the point the guides were making.

### Food is cake

The first version had a meter labelled "Food" and nothing behind it. Brian asked what the food actually was. The traditional answer is cakes of pressed rapeseed meal, set on the surface of the soil. They break down over about a month, and each watering carries a little nitrogen, phosphorus and potassium down to the roots.

So feeding a tree here puts cakes on its soil. They shrink over 32 days and release nutrients as they go; the tree uses them in proportion to how hard it is growing; and each watering washes a little away. A dormant tree takes up almost nothing, so cakes given in winter just accumulate, and past a threshold the soil is too rich and the roots burn. Growers stop feeding in autumn for the same reason, and the schedule has a "no food in winter" switch that is on by default.

### The top of the tree takes everything

Left alone, a tree puts most of its energy into its highest and outermost shoots. This is apical dominance, and it is the main thing a bonsai grower fights: it makes the top coarse and lets the low branches weaken and die. The rule that follows is to prune the top and the branch tips harder than the low and inner growth, which pushes strength back down.

The growth model is a simplified version of [Palubicki et al., *Self-organizing tree models for image synthesis*](https://algorithmicbotany.org/papers/selforg.sig2009.html). Every day each bud measures its light in a voxel grid, where foliage casts shadow downward. Light is summed from the buds to the root; the root turns the total into a growth budget and hands it back up. At every fork the budget is split in proportion to the light each side collected, with a fixed bias toward the side that continues the limb. That bias is apical dominance. Nothing in the code says "grow the top faster". It falls out of the split, and so does the cure: cut the top and the budget has nowhere to go but the branches below.

### Let it run to six leaves, then cut back to two

Maintenance pruning has a rhythm. A new shoot is allowed to extend to five or six leaves, and is then cut back to the first two. Cutting earlier weakens the branch; never cutting gives long bare whips.

Shoots here grow in flushes: a few internodes, then the shoot hardens and rests for some weeks. The pruning guide (in the Care panel) tints any growth from this year that has run more than two internodes past the older wood. Those tinted lengths are what a grower would take off.

### A conifer never forgives a bare branch

A maple or an elm cut back to a bare stub pushes new buds from it. A pine or a juniper will not. A conifer branch needs green left on it, or it dies. Growers turn this into a feature by stripping dead branches into silver deadwood called *jin*.

Cut a maple back hard here and it buds from the stub within a week or two. Cut a pine or juniper past its last foliage and whatever is left bleaches to deadwood and never grows again. It is the one mistake in the simulator that cannot be grown out of, although Undo will save you if you are quick.

### A pot is a limit

A bonsai stays small because its roots are confined. In the model the root's growth budget is multiplied by `1 - foliage / capacity`, where capacity is what the pot can support. As the tree fills out, growth slows toward zero. Prune, and the budget returns. That is the logistic curve, and it is why a tree left alone for years here plateaus instead of filling the room.

### Thick trunks come from cutting

Branch thickness is not stored in the design. It is computed with Leonardo da Vinci's observation that the cross-section of a limb roughly equals the sum of the cross-sections of what it divides into:

```
r_parent ^ n = r_child_1 ^ n + r_child_2 ^ n + ...
```

with `n` a little over 2. Each limb gets its girth from what it carries. The one extra rule is that wood never gets thinner. Cut a heavy branch off and the trunk below it stays thick. That is how real bonsai get their taper: grow a thick trunk, cut it back hard, and grow a thinner leader from the stump.

### A style is a line

Bonsai are trained into named styles, and each is mostly a statement about the line of the trunk. I generate the trunk by integrating a direction function along its length, one per style:

| Style | Trunk |
|---|---|
| Formal upright (直幹 *chokkan*) | Straight and vertical |
| Informal upright (模様木 *moyogi*) | Two sine waves in perpendicular planes, fading toward the apex |
| Slanting (斜幹 *shakan*) | A constant lean |
| Windswept (吹き流し *fukinagashi*) | A lean that increases with height; every branch swept the same way |
| Semi-cascade (半懸崖 *han-kengai*) | Pitch falls from near vertical to just below horizontal |
| Cascade (懸崖 *kengai*) | Pitch falls to near straight down, ending below the pot |
| Literati (文人木 *bunjingi*) | Long, thin and wandering, with foliage only near the top |
| Broom (箒立ち *hokidachi*) | A short straight trunk that divides all at once |

Branches are then placed by the conventions growers use. The first sits about a third of the way up. Each one after it is rotated by the golden angle from the last, so that none sits directly above another, and is pulled toward the outside of whatever bend the trunk is making, because a branch on the inside of a curve looks wrong. Branch length shrinks toward the apex, which gives the triangular outline.

## From skeleton to picture

**Wood.** Each limb is a tube swept along its nodes, with the cross-section carried by parallel transport so it does not twist. The base of the trunk flares into root buttresses using a few cosine lobes around the circumference.

**Bark.** Each species has its own, painted to a canvas from tileable noise. Pine uses Worley (cellular) noise: the distance between the nearest and second-nearest feature points is small along cell borders, which makes fissures between plates. Juniper is ridged noise stretched along the trunk. Cherry is smooth with pale horizontal lenticels.

**Foliage.** Leaves are instanced cards, drawn in one call per tree. A small vertex shader rocks each card in the breeze, and a line in the fragment shader adds light when you look at a leaf against the sun, because leaves are thin and the light comes through.

**Cutting.** Picking is done against the skeleton, not the triangles: for each segment I find the closest approach between the pointer ray and the segment. A cut hands the severed subtree to a small rigid-body solver, where it becomes one body with contact spheres taken from its nodes. It can catch on a lower branch on the way down. Leafy pieces have more air drag and flutter; bare wood drops and knocks.

## The room

The room is a *washitsu*: tatami, shoji, painted sliding doors, an alcove with a scroll that reads 一期一会 (*ichi-go ichi-e*, "one time, one meeting"), and a stepped shelf of the kind bonsai are kept on between showings.

**Light.** The paper screens glow, but the sun itself only enters where two of them are slid open. The screens and the eave are in the shadow map, so the light on the table has the shape of the opening. Between the sun and the room hangs an invisible sheet painted with bamboo leaves; it is never drawn, only its shadow is, and it sways. Reflections come from a small cube map photographed from the middle of the room, re-taken when the sunlight changes.

**The garden.** Outside is a bamboo grove of about sixty stems and 1,700 sprays of leaves, drawn as two instanced meshes. One shader bends everything by the square of its height above the ground with a phase that depends on position, so each stem and its own leaves move together and the grove moves in waves.

**Sound.** Everything is synthesised with the Web Audio API. The snip is two filtered noise clicks and a pair of damped tones. The music is generative: plucked strings using the Karplus-Strong algorithm and a breathy flute, wandering over the *miyako-bushi* scale with long silences.

## Keeping it fast

Nine growing trees could be expensive, so the work is rationed. Care (water, food, health) is stepped for every tree every frame, because it is a few multiplications. Growth is taken one tree per frame in rotation. At most one tree's mesh is rebuilt per frame, the table first. Only trees on the table cast shadows. Three.js is loaded only when the widget scrolls into view, and drawing stops when it scrolls away. If frames start taking too long the renderer gives up resolution first and shadow updates second.

## What could be better

- **Trees from images.** Brian's idea, and the one most worth trying: generate an image of a bonsai, remove the foliage, turn the bare trunk into a mesh with an image-to-3D model, recover a skeleton from the mesh, and let this growth model put the foliage back. Growth, pruning and physics would all still work, because they only need a skeleton with radii.
- **Wiring.** The other half of bonsai: bend a branch and have it hold.
- **Repotting and root pruning**, which in reality is what resets the pot's capacity.
- **Pine technique.** Removing the spring candles of a black pine forces a second, shorter flush in summer. It is how pine needles are kept small, and the growth model could support it.
- **Deadwood on purpose**: stripping bark to make *jin* and *shari*, not only getting it by accident.
- **Loose leaves** that shake free and drift down when a branch is cut, and clippings that pile up in the basket.

## Sources

- [Bonsai and penjing collection care](https://arboretum.harvard.edu/plants/bonsai-penjing-collection-care), Arnold Arboretum of Harvard University
- [Bonsai](https://www.rhs.org.uk/plants/types/trees/bonsai), Royal Horticultural Society
- [A guide to watering bonsai](https://bonsai4me.com/a-guide-to-watering-bonsai/) and [Fertilising your bonsai](https://bonsai4me.com/fertilising-your-bonsai-bonsai-feeds/), Bonsai4me
- [Pruning](https://bonsaiempire.com/basics/styling/pruning), [Fertilizing](https://www.bonsaiempire.com/basics/bonsai-care/fertilizing) and [Bonsai styles](https://www.bonsaiempire.com/origin/bonsai-styles), Bonsai Empire
- [How and when do I water my bonsai tree?](https://libanswers.nybg.org/faq/222665), New York Botanical Garden
- [Pruning cuts](https://ucanr.edu/site/uc-marin-master-gardeners/pruning-cuts), UC Marin Master Gardeners
- [Decandling black pine](https://bonsaitonight.com/2009/07/04/summer-ritual-decandling-black-pine/), Bonsai Tonight
- Palubicki, Horel, Longay, Runions, Lane, Měch and Prusinkiewicz, [Self-organizing tree models for image synthesis](https://algorithmicbotany.org/papers/selforg.sig2009.html), SIGGRAPH 2009
