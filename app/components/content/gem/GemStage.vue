<template>
  <figure class="gg">
    <div
      ref="stage"
      class="gg-stage"
      :data-subject="subject"
      :class="{ 'gg-fill': filled, 'gg-open': panel }"
      :style="filled ? undefined : { height }"
    >
      <div ref="mount" class="gg-canvas" />
      <img
        v-if="poster"
        class="gg-poster"
        :class="{ 'gg-hidden': ready }"
        :src="poster"
        :alt="alt"
        loading="lazy"
      >

      <div v-if="!ready || busy" class="gg-status">
        <button v-if="!started" type="button" class="gg-start" @click="begin">
          {{ startLabel }}
        </button>
        <span v-else-if="failed">{{ failed }}</span>
        <span v-else>{{ progress }}… {{ done > 0 ? Math.round(done * 100) + '%' : '' }}</span>
      </div>

      <template v-if="ready">
        <div class="gg-bar">
          <button v-if="subject === 'stone'" type="button" class="gg-btn gg-primary" @click="randomStone">
            Random stone
          </button>
          <button type="button" class="gg-btn" :aria-pressed="panel" @click="panel = !panel">
            {{ panel ? 'Hide controls' : 'Controls' }}
          </button>
          <button type="button" class="gg-btn" @click="toggleFullscreen">
            {{ filled ? 'Exit full screen' : 'Full screen' }}
          </button>
        </div>

        <p v-if="showFps" class="gg-fps" aria-live="off">
          <b>{{ fps ? Math.round(fps) : '–' }}</b> fps
          <span>worst frame {{ worst.toFixed(0) }} ms</span>
          <span>{{ pixelRatio.toFixed(2) }}× pixels</span>
          <span>{{ stats.stones.toLocaleString('en') }} stones</span>
          <span>{{ Math.round(stats.triangles / 1000).toLocaleString('en') }}k triangles</span>
        </p>

        <p class="gg-hint">
          <template v-if="subject === 'stone' && info">
            {{ info.species }}, {{ info.cut.toLowerCase() }} · {{ info.facets }} faces
          </template>
          <template v-else>
            {{ filled ? 'Drag to turn, scroll or pinch to zoom' : 'Drag to turn' }}
            <span v-if="stats.stones"> · {{ stats.stones.toLocaleString('en') }} stones</span>
          </template>
        </p>

        <div v-if="panel" class="gg-panel">
          <section>
            <h4>Quality</h4>
            <div class="gg-chips">
              <button
                v-for="(q, key) in QUALITIES"
                :key="key"
                type="button"
                class="gg-chip"
                :class="{ 'gg-on': params.quality === key }"
                :title="q.about"
                @click="update({ quality: key })"
              >
                {{ q.name }}
              </button>
            </div>
            <label class="gg-row">
              <span>Frame rate</span>
              <input v-model="showFps" type="checkbox">
            </label>
            <label class="gg-row" title="Lower the resolution when frames get slow, and raise it again when there is room">
              <span>Auto resolution</span>
              <input type="checkbox" :checked="params.autoResolution" @change="update({ autoResolution: checked($event) })">
            </label>
          </section>

          <section v-if="subject === 'stone'">
            <h4>The stone</h4>
            <label class="gg-row">
              <span>Stone</span>
              <select :value="params.recipe.species" @change="recipe({ species: value($event), color: null })">
                <optgroup v-for="group in SPECIES_GROUPS" :key="group.name" :label="group.name">
                  <option v-for="g in group.species" :key="g.key" :value="g.key">
                    {{ g.name }}
                  </option>
                </optgroup>
              </select>
            </label>
            <label class="gg-row">
              <span>Cut</span>
              <select :value="params.recipe.cut" @change="recipe({ cut: value($event) })">
                <option v-for="k in CUTS" :key="k.key" :value="k.key">
                  {{ k.name }}
                </option>
              </select>
            </label>
            <p class="gg-report">
              {{ cutAbout }}
            </p>
            <label class="gg-row">
              <span>Colour</span>
              <input type="color" :value="recipeColor" @input="recipe({ color: hexToRgb(value($event)) })">
            </label>
            <label v-for="s in STONE_SLIDERS" :key="s.key" class="gg-row" :title="s.title">
              <span>{{ s.label }}</span>
              <input
                type="range"
                :min="s.min"
                :max="s.max"
                :step="s.step"
                :value="params.recipe[s.key]"
                @input="recipe({ [s.key]: number($event) })"
              >
              <output>{{ Number(params.recipe[s.key]).toFixed(s.digits) }}</output>
            </label>
            <div class="gg-chips">
              <button type="button" class="gg-chip" @click="randomStone">
                Random stone
              </button>
              <button type="button" class="gg-chip" @click="recipe({ seed: params.recipe.seed + 1 })">
                Cut it again
              </button>
            </div>
            <p v-if="speciesNow" class="gg-report">
              {{ speciesNow.name }}: refractive index {{ speciesNow.ior.toFixed(2) }}, dispersion {{ speciesNow.dispersion.toFixed(3) }},
              hardness {{ speciesNow.hardness }}. {{ speciesNow.milk > 0.9 ? 'Opaque.' : speciesNow.milk > 0.3 ? 'Translucent.' : 'Clear.' }}
            </p>
          </section>

          <section v-if="subject === 'figure'">
            <h4>The model</h4>
            <div class="gg-chips">
              <button
                v-for="m in modelList"
                :key="m.key"
                type="button"
                class="gg-chip"
                :class="{ 'gg-on': params.model === m.key }"
                @click="update({ model: m.key })"
              >
                {{ m.name }}
              </button>
            </div>
          </section>

          <section v-if="subject === 'globe'">
            <h4>Go to</h4>
            <div class="gg-chips">
              <button v-for="place in PLACES" :key="place.name" type="button" class="gg-chip" @click="goTo(place)">
                {{ place.name }}
              </button>
            </div>
            <h4 class="gg-gap">
              Looks
            </h4>
            <div class="gg-chips">
              <button v-for="(look, key) in LOOKS" :key="key" type="button" class="gg-chip" @click="applyLook(key)">
                {{ look.name }}
              </button>
            </div>
          </section>

          <section>
            <h4>Light</h4>
            <label v-for="s in LIGHT_SLIDERS" :key="s.key" class="gg-row" :title="s.title">
              <span>{{ s.label }}</span>
              <input
                type="range"
                :min="s.min"
                :max="s.max"
                :step="s.step"
                :value="params[s.key]"
                @input="update({ [s.key]: number($event) })"
              >
              <output>{{ Number(params[s.key]).toFixed(s.digits) }}</output>
            </label>
            <div class="gg-chips gg-gap">
              <button v-for="(preset, key) in LIGHTS" :key="key" type="button" class="gg-chip" @click="update(preset.patch)">
                {{ preset.name }}
              </button>
            </div>
          </section>

          <section>
            <h4>Light in the stones</h4>
            <label v-for="s in GEM_SLIDERS" :key="s.key" class="gg-row" :title="s.title">
              <span>{{ s.label }}</span>
              <input
                type="range"
                :min="s.min"
                :max="s.max"
                :step="s.step"
                :value="params[s.key]"
                @input="update({ [s.key]: number($event) })"
              >
              <output>{{ Number(params[s.key]).toFixed(s.digits) }}</output>
            </label>
          </section>

          <section>
            <h4>{{ subject === 'globe' ? 'The orb inside' : 'The metal underneath' }}</h4>
            <div class="gg-chips">
              <button
                v-for="(preset, key) in orbChoices"
                :key="key"
                type="button"
                class="gg-chip"
                :class="{ 'gg-on': params.orb === key }"
                @click="update({ orb: key })"
              >
                {{ preset.name }}
              </button>
            </div>
            <label class="gg-row">
              <span>Colour</span>
              <input type="color" :value="params.orbColor" @input="update({ orbColor: value($event) })">
            </label>
            <label class="gg-row">
              <span>Glow</span>
              <input type="range" min="0" max="5" step="0.05" :value="params.glow" @input="update({ glow: number($event) })">
              <output>{{ params.glow.toFixed(1) }}</output>
            </label>
          </section>

          <section v-if="subject !== 'stone'">
            <h4>The stones</h4>
            <label class="gg-row">
              <span>Palette</span>
              <select :value="params.palette" @change="update({ palette: value($event) })">
                <option v-for="(p, key) in palettes" :key="key" :value="key">
                  {{ p.name }}
                </option>
              </select>
            </label>
            <label class="gg-row">
              <span>Cuts</span>
              <select :value="params.cutMix" @change="update({ cutMix: value($event) })">
                <option v-for="(p, key) in CUT_MIXES" :key="key" :value="key">
                  {{ p.name }}
                </option>
              </select>
            </label>
            <label v-for="s in layoutSliders" :key="s.key" class="gg-row" :title="s.title">
              <span>{{ s.label }}</span>
              <input
                type="range"
                :min="s.min"
                :max="s.max"
                :step="s.step"
                :value="params[s.key]"
                @change="update({ [s.key]: number($event) })"
              >
              <output>{{ Number(params[s.key]).toFixed(s.digits) }}</output>
            </label>
            <div class="gg-row">
              <span>Arrangement</span>
              <button type="button" class="gg-chip" @click="update({ seed: params.seed + 1 })">
                Shuffle
              </button>
            </div>
            <p class="gg-report">
              {{ stats.stones.toLocaleString('en') }} stones set in {{ (stats.ms / 1000).toFixed(1) }} s.
              <template v-if="report">
                {{ report.pairsChecked.toLocaleString('en') }} pairs of neighbours checked:
                {{ report.overlapping }} overlapping,
                tightest space {{ (report.minClearance * 1000).toFixed(2) }} thousandths of the {{ subject === 'globe' ? "globe's radius" : "model's height" }}.
              </template>
              <template v-else>
                Checking the fit…
              </template>
            </p>
          </section>

          <section>
            <h4>Movement</h4>
            <div v-if="subject !== 'stone'" class="gg-chips">
              <button
                v-for="(name, key) in MOTIONS"
                :key="key"
                type="button"
                class="gg-chip"
                :class="{ 'gg-on': params.motion === key }"
                @click="update({ motion: key })"
              >
                {{ name }}
              </button>
            </div>
            <label class="gg-row" title="How fast it turns">
              <span>Spin</span>
              <input type="range" min="0" max="1" step="0.01" :value="params.spin" @input="update({ spin: number($event) })">
              <output>{{ params.spin.toFixed(2) }}</output>
            </label>
          </section>

          <section>
            <h4>The room</h4>
            <label class="gg-row">
              <span>Place</span>
              <select :value="params.environment" @change="update({ environment: value($event) })">
                <option v-for="(e, key) in ENVIRONMENTS" :key="key" :value="key">
                  {{ e.name }}
                </option>
              </select>
            </label>
            <label class="gg-row" title="How out of focus the room is">
              <span>Background blur</span>
              <input type="range" min="0" max="1" step="0.01" :value="params.backgroundBlur" @input="update({ backgroundBlur: number($event) })">
              <output>{{ params.backgroundBlur.toFixed(2) }}</output>
            </label>
            <label class="gg-row">
              <span>Table</span>
              <input type="checkbox" :checked="params.table" @change="update({ table: checked($event) })">
            </label>
          </section>

          <section>
            <h4>Take it with you</h4>
            <div class="gg-chips">
              <button type="button" class="gg-chip" @click="savePicture">
                Save picture
              </button>
              <button type="button" class="gg-chip" :disabled="exporting" @click="saveModel">
                {{ exporting ? 'Exporting…' : 'Download .glb' }}
              </button>
            </div>
          </section>
        </div>
      </template>
    </div>
    <figcaption v-if="$slots.default">
      <slot />
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
// One stage for the three lapidary subjects: the globe, a figure cut from a 3D model, and
// a single stone. three.js and the scene code are fetched when the figure comes near the
// viewport; until then the stage shows a still picture.
import { PALETTES } from '~/utils/lapidary/earth'
import type { SettingReport } from '~/utils/lapidary/engine'
import { FIGURE_PALETTES } from '~/utils/lapidary/figure'
import { DEFAULT_PARAMS, ENVIRONMENTS, MOTIONS, ORBS, QUALITIES } from '~/utils/lapidary/params'
import type { GemParams, Subject } from '~/utils/lapidary/params'
import type { GemScene } from '~/utils/lapidary/scene'
import { CUTS, CUT_MIXES, SPECIES, randomRecipe } from '~/utils/lapidary/stones'
import type { StoneRecipe, Vec3 } from '~/utils/lapidary/stones'
import type { StoneInfo } from '~/utils/lapidary/worker'

const props = defineProps({
  subject: { type: String as PropType<Subject>, default: 'globe' },
  height: { type: String, default: 'min(78vh, 46rem)' },
  poster: { type: String, default: '' },
  alt: { type: String, default: 'A globe covered in cut gemstones, sitting on a wooden table' },
  // Start as soon as the figure is near the viewport. Otherwise wait for a click.
  auto: { type: Boolean, default: true },
  orb: { type: String, default: '' },
  palette: { type: String, default: '' },
  model: { type: String, default: 'pikachu' },
  frameRate: { type: Boolean, default: false }
})

// The figures: 3D models made from Pokémon artwork for an earlier article on this site.
const MODELS: { key: string, name: string, file: string }[] = [
  { key: 'pikachu', name: 'Pikachu', file: '025-base' },
  { key: 'charizard', name: 'Charizard', file: '006-base' },
  { key: 'gengar', name: 'Gengar', file: '094-legacy' },
  { key: 'psyduck', name: 'Psyduck', file: '054-legacy' },
  { key: 'arcanine', name: 'Arcanine', file: '059-legacy' },
  { key: 'cubone', name: 'Cubone', file: '104-legacy' },
  { key: 'dragonite', name: 'Dragonite', file: '149-legacy' },
  { key: 'umbreon', name: 'Umbreon', file: '197-legacy' },
  { key: 'garchomp', name: 'Garchomp', file: '445-legacy' }
]
const modelList = MODELS
const modelFiles = Object.fromEntries(MODELS.map(m => [m.key, `/static/pokedex-3d/models/${m.file}.glb`]))

type SliderKey = { [K in keyof GemParams]: GemParams[K] extends number ? K : never }[keyof GemParams]
interface Slider { key: SliderKey, label: string, min: number, max: number, step: number, digits: number, title: string }
type RecipeKey = 'height' | 'table' | 'aspect' | 'irregularity' | 'facets' | 'pavilion'
interface StoneSlider { key: RecipeKey, label: string, min: number, max: number, step: number, digits: number, title: string }

const LIGHT_SLIDERS: Slider[] = [
  { key: 'exposure', label: 'Exposure', min: 0.2, max: 2.5, step: 0.01, digits: 2, title: 'Overall brightness of the picture, like a camera setting' },
  { key: 'sparkle', label: 'Sparkle', min: 0, max: 4, step: 0.05, digits: 2, title: 'Brightness of the three small lamps the stones catch' },
  { key: 'lampSize', label: 'Lamp size', min: 0.25, max: 6, step: 0.05, digits: 2, title: 'Small lamps give sharp pinpoint flashes; large lamps give soft, even light' },
  { key: 'lampAngle', label: 'Lamp angle', min: -180, max: 180, step: 1, digits: 0, title: 'Walk the lamps around the room' },
  { key: 'lampHeight', label: 'Lamp height', min: -40, max: 35, step: 1, digits: 0, title: 'Raise or lower the lamps' },
  { key: 'warmth', label: 'Warmth', min: -1, max: 1, step: 0.01, digits: 2, title: 'From cool daylight to warm candlelight' },
  { key: 'keyLight', label: 'Shadow light', min: 0, max: 2.5, step: 0.01, digits: 2, title: 'The lamp that lights the table and throws the shadow' },
  { key: 'roomLight', label: 'Room light', min: 0, max: 2.5, step: 0.01, digits: 2, title: 'How bright the room around the piece is' },
  { key: 'bloom', label: 'Glints', min: 0, max: 1.5, step: 0.01, digits: 2, title: 'Glow around the brightest flashes' }
]
const LIGHTS: Record<string, { name: string, patch: Partial<GemParams> }> = {
  showroom: { name: 'Showroom', patch: { exposure: 0.8, sparkle: 0.55, lampSize: 1, warmth: 0, keyLight: 1, roomLight: 1, bloom: 0.07, lampAngle: 0, lampHeight: 0 } },
  soft: { name: 'Soft box', patch: { exposure: 0.85, sparkle: 0.5, lampSize: 5, warmth: 0, keyLight: 0.7, roomLight: 1.15, bloom: 0.03 } },
  candle: { name: 'Candlelight', patch: { exposure: 0.75, sparkle: 1.1, lampSize: 0.7, warmth: 0.85, keyLight: 0.8, roomLight: 0.45, bloom: 0.22 } },
  spot: { name: 'Single spot', patch: { exposure: 0.9, sparkle: 2.2, lampSize: 0.45, warmth: 0.1, keyLight: 1.6, roomLight: 0.2, bloom: 0.3 } },
  dim: { name: 'Dim', patch: { exposure: 0.5, sparkle: 0.4, lampSize: 1.4, warmth: 0.2, keyLight: 0.6, roomLight: 0.6, bloom: 0.04 } }
}
const GEM_SLIDERS: Slider[] = [
  { key: 'bounces', label: 'Brilliance', min: 1, max: 9, step: 1, digits: 0, title: 'How many times light is followed as it bounces around inside each stone' },
  { key: 'refraction', label: 'Refraction', min: 0.3, max: 1.6, step: 0.01, digits: 2, title: 'Scales how strongly every stone bends light. 1 is the real value for each gem' },
  { key: 'fire', label: 'Fire', min: 0, max: 6, step: 0.05, digits: 1, title: 'How far the colours of white light are spread apart. 1 is the real value' },
  { key: 'saturation', label: 'Colour depth', min: 0, max: 3, step: 0.02, digits: 2, title: 'How much colour a stone takes out of light passing through it' }
]
const LAYOUT_SLIDERS: Slider[] = [
  { key: 'count', label: 'How many', min: 1000, max: 60000, step: 500, digits: 0, title: 'Roughly how many stones' },
  { key: 'detail', label: 'Detail', min: 0, max: 1.5, step: 0.01, digits: 2, title: 'How much smaller stones get where there is more to show: coasts, mountains, edges of colour' },
  { key: 'relief', label: 'Relief', min: 0, max: 1.6, step: 0.01, digits: 2, title: 'How much the height of a stone follows the height of the land and the depth of the sea' },
  { key: 'match', label: 'Colour match', min: 0, max: 1, step: 0.01, digits: 2, title: 'How closely each stone is tinted to the model, rather than left its natural colour' },
  { key: 'variety', label: 'Size mix', min: 0, max: 1, step: 0.01, digits: 2, title: 'From all about the same size to a wide mix of large and small' },
  { key: 'fill', label: 'Trim to fit', min: 0, max: 1, step: 0.01, digits: 2, title: 'From whole rounds, ovals and pears with metal between them, to every stone trimmed to fill its place' },
  { key: 'gap', label: 'Spacing', min: 0, max: 0.4, step: 0.005, digits: 3, title: 'Space between neighbouring stones' },
  { key: 'height', label: 'Height', min: 0.3, max: 1.4, step: 0.01, digits: 2, title: 'How tall the stones stand' },
  { key: 'irregularity', label: 'Hand-cut', min: 0, max: 1, step: 0.01, digits: 2, title: 'From crisp machine cuts to uneven hand-cut stones' },
  { key: 'facets', label: 'Facets', min: 16, max: 48, step: 1, digits: 0, title: 'How many flat faces a stone may have. More is rounder and slower' }
]
const STONE_SLIDERS: StoneSlider[] = [
  { key: 'aspect', label: 'Length', min: 1, max: 3.4, step: 0.01, digits: 2, title: 'How long the stone is compared to its width, within what the cut allows' },
  { key: 'height', label: 'Height', min: 0.4, max: 1.8, step: 0.01, digits: 2, title: 'How tall the stone stands' },
  { key: 'table', label: 'Table', min: 0.25, max: 0.75, step: 0.01, digits: 2, title: 'Width of the flat top' },
  { key: 'pavilion', label: 'Pavilion', min: 0, max: 1.5, step: 0.01, digits: 2, title: 'Depth of the pointed underside. 0 gives a flat back, the way stones are cut for the globe' },
  { key: 'irregularity', label: 'Hand-cut', min: 0, max: 1, step: 0.01, digits: 2, title: 'From crisp machine cuts to an uneven hand-cut stone' },
  { key: 'facets', label: 'Facets', min: 16, max: 96, step: 1, digits: 0, title: 'How many flat faces the stone may have' }
]

// Places worth a close look, as [latitude, longitude, distance from the centre of the globe].
const PLACES: { name: string, at: [number, number, number] }[] = [
  { name: 'Florida', at: [27, -82, 1.8] },
  { name: 'Great Lakes', at: [45, -84, 1.7] },
  { name: 'Himalaya', at: [30, 85, 1.7] },
  { name: 'Sahara and Nile', at: [22, 18, 2.0] },
  { name: 'Andes', at: [-18, -68, 1.9] },
  { name: 'Mediterranean', at: [40, 15, 1.75] },
  { name: 'Indonesia', at: [-2, 118, 1.85] },
  { name: 'Greenland', at: [70, -42, 1.9] },
  { name: 'Mid-Atlantic Ridge', at: [10, -35, 2.1] },
  { name: 'Whole globe', at: [18, -40, 6.2] }
]

// A few starting points that show different sides of the scene.
const LOOKS: Record<string, { name: string, patch: Partial<GemParams> }> = {
  jeweller: { name: 'Gold and gems', patch: { orb: 'gold', palette: 'earth', cutMix: 'jeweller', fill: DEFAULT_PARAMS.fill, gap: DEFAULT_PARAMS.gap, irregularity: DEFAULT_PARAMS.irregularity } },
  platinum: { name: 'Platinum pavé', patch: { orb: 'platinum', palette: 'earth', cutMix: 'brilliant', fill: 0.15, gap: 0.03 } },
  hollow: { name: 'Hollow shell', patch: { orb: 'hollow', palette: 'earth', cutMix: 'calibre', gap: 0.06 } },
  lantern: { name: 'Lantern', patch: { orb: 'lantern', palette: 'earth', cutMix: 'calibre', exposure: 0.7, sparkle: 0.5, saturation: 1.8 } },
  royal: { name: 'Rubies and diamonds', patch: { orb: 'platinum', palette: 'royal', cutMix: 'jeweller' } },
  midnight: { name: 'Black and gold', patch: { orb: 'gold', palette: 'midnight', cutMix: 'step' } },
  opal: { name: 'Opals', patch: { orb: 'obsidian', palette: 'opal', cutMix: 'cabochon' } },
  rough: { name: 'Rough treasure', patch: { orb: 'gold', palette: 'treasure', cutMix: 'rough', irregularity: 1, variety: 1, gap: 0.08 } }
}

const SPECIES_GROUPS = [
  { name: 'Clear', species: SPECIES.filter(g => g.milk <= 0.3) },
  { name: 'Translucent', species: SPECIES.filter(g => g.milk > 0.3 && g.milk < 0.9) },
  { name: 'Opaque', species: SPECIES.filter(g => g.milk >= 0.9) }
]

const stage = ref<HTMLElement | null>(null)
const mount = ref<HTMLElement | null>(null)
const firstOrb = ORBS[props.orb] ? props.orb : props.subject === 'stone' ? 'platinum' : props.subject === 'figure' ? 'rhodium' : DEFAULT_PARAMS.orb
// Scripts and tests can open a stage with its frame counter showing.
const startFps = props.frameRate
const params = reactive<GemParams>({
  ...DEFAULT_PARAMS,
  orb: firstOrb,
  orbColor: ORBS[firstOrb]!.color,
  glow: ORBS[firstOrb]!.glow,
  palette: props.palette || (props.subject === 'figure' ? 'natural' : 'earth'),
  model: props.model,
  // A single stone is shown in a brighter, more neutral room, with softer lamps.
  ...(props.subject === 'stone' ? { environment: 'loft', lampSize: 2.2, sparkle: 0.9, bloom: 0.03 } : {}),
  recipe: { ...DEFAULT_PARAMS.recipe }
})
const started = ref(false)
const ready = ref(false)
const busy = ref(false)
const failed = ref('')
const progress = ref('Loading')
const done = ref(0)
const panel = ref(false)
const filled = ref(false)
const showFps = ref(startFps)
const report = ref<SettingReport | null>(null)
const stats = reactive({ stones: 0, triangles: 0, ms: 0 })
const info = ref<StoneInfo | null>(null)
const fps = ref(0)
const worst = ref(0)
const pixelRatio = ref(1)
const exporting = ref(false)

const startLabel = computed(() => props.subject === 'globe' ? 'Load the globe' : props.subject === 'figure' ? 'Load the figure' : 'Load the stone picker')
const palettes = computed(() => props.subject === 'figure' ? FIGURE_PALETTES : PALETTES)
// A figure or a single stone has nothing to see through to, so only solid backings are offered.
const orbChoices = computed(() => props.subject === 'globe'
  ? ORBS
  : Object.fromEntries(Object.entries(ORBS).filter(([, o]) => o.kind === 'metal' || o.kind === 'matte')))
const layoutSliders = computed(() => LAYOUT_SLIDERS.filter(s => props.subject === 'globe' ? s.key !== 'match' : s.key !== 'relief'))
const speciesNow = computed(() => SPECIES.find(g => g.key === params.recipe.species))
const cutAbout = computed(() => CUTS.find(k => k.key === params.recipe.cut)?.about || '')
const toHex = (c: Vec3) => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
const hexToRgb = (hex: string): Vec3 => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255]
const recipeColor = computed(() => toHex(params.recipe.color || speciesNow.value?.color || [1, 1, 1]))

let scene: GemScene | null = null
let watcher: IntersectionObserver | null = null
let visible = false
let randomSeed = 1

const value = (e: Event) => (e.target as HTMLInputElement).value
const number = (e: Event) => Number((e.target as HTMLInputElement).value)
const checked = (e: Event) => (e.target as HTMLInputElement).checked

async function begin () {
  if (started.value || !mount.value) { return }
  started.value = true
  try {
    const probe = document.createElement('canvas')
    if (!probe.getContext('webgl2')) { throw new Error('This browser does not offer WebGL 2, which this needs.') }
    // The one thing guessed about the device: a touch screen starts one step lower.
    const quality = window.matchMedia('(pointer: coarse)').matches ? 'low' : 'medium'
    const q = QUALITIES[quality]!
    Object.assign(params, { quality, count: props.subject === 'figure' ? q.figure : q.globe, facets: q.facets, bounces: q.bounces })
    const { GemScene } = await import('~/utils/lapidary/scene')
    scene = new GemScene(mount.value, { subject: props.subject, models: modelFiles }, { ...params, recipe: { ...params.recipe } }, {
      onProgress: (message, share) => { progress.value = message; done.value = share },
      onBuilt: (s) => { Object.assign(stats, s); info.value = s.info; report.value = null },
      onReport: (r) => { report.value = r },
      onFps: (f, ratio, slowest) => { fps.value = f; pixelRatio.value = ratio; worst.value = slowest }
    })
    // Scripts that take pictures of the stage drive it through this.
    await scene.init()
    Object.assign(stage.value!, { lapidary: scene })
    Object.assign(params, scene.params)
    ready.value = true
    if (visible || filled.value) { scene.start() }
  } catch (error) {
    failed.value = error instanceof Error ? error.message : 'This could not be started.'
  }
}

async function update (patch: Partial<GemParams>) {
  if (!scene) { return }
  busy.value = true
  done.value = 0
  try {
    await scene.set(patch)
    Object.assign(params, scene.params)
  } finally {
    busy.value = false
  }
}

function recipe (patch: Partial<StoneRecipe>) {
  update({ recipe: { ...params.recipe, ...patch } })
}

function randomStone () {
  randomSeed = Math.floor(Math.random() * 1e9)
  update({ recipe: randomRecipe(randomSeed) })
}

function applyLook (key: string) {
  update(LOOKS[key]!.patch)
}

function goTo (place: { at: [number, number, number] }) {
  scene?.lookAt(place.at[0], place.at[1], place.at[2])
  if (scene) { params.spin = scene.params.spin }
}

function onFullscreenChange () {
  const on = document.fullscreenElement === stage.value
  if (!on && filled.value && document.fullscreenElement === null && usedNative) { setFilled(false) }
  if (on) { setFilled(true) }
}

let usedNative = false
function setFilled (on: boolean) {
  filled.value = on
  scene?.setImmersive(on)
  document.documentElement.classList.toggle('gg-locked', on && !usedNative)
  nextTick(() => {
    scene?.resize()
    if (on || visible) { scene?.start() }
  })
}

async function toggleFullscreen () {
  if (!stage.value) { return }
  if (filled.value) {
    if (document.fullscreenElement) { await document.exitFullscreen() }
    usedNative = false
    setFilled(false)
    return
  }
  // Phones mostly cannot put an element full screen, so fall back to covering the window.
  usedNative = false
  if (stage.value.requestFullscreen) {
    try {
      await stage.value.requestFullscreen()
      usedNative = true
    } catch { /* fall through */ }
  }
  setFilled(true)
}

function onKey (e: KeyboardEvent) {
  if (e.key === 'Escape' && filled.value && !usedNative) { setFilled(false) }
}

function download (blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

async function savePicture () {
  const blob = await scene?.screenshot()
  if (blob) { download(blob, `gem-${props.subject}.png`) }
}

async function saveModel () {
  if (!scene) { return }
  exporting.value = true
  try {
    download(await scene.exportGLB(), `gem-${props.subject}.glb`)
  } finally {
    exporting.value = false
  }
}

onMounted(() => {
  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.addEventListener('keydown', onKey)
  if (!stage.value) { return }
  watcher = new IntersectionObserver((entries) => {
    visible = entries.some(e => e.isIntersecting)
    // On a touch device only the globe starts by itself; the others wait for a tap, so a
    // phone is not asked to run three scenes at once.
    const touch = window.matchMedia('(pointer: coarse)').matches
    if (visible && props.auto && (props.subject === 'globe' || !touch)) { begin() }
    if (visible) { scene?.start() } else if (!filled.value) { scene?.stop() }
  }, { rootMargin: '200px' })
  watcher.observe(stage.value)
})

onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  document.removeEventListener('keydown', onKey)
  document.documentElement.classList.remove('gg-locked')
  watcher?.disconnect()
  scene?.dispose()
  scene = null
})
</script>

<style scoped>
.gg {
  margin: 2rem 0;
}

/* The stage is dark in every colour mode: it is a window into a lit room. */
.gg-stage {
  position: relative;
  overflow: hidden;
  border-radius: 0.5rem;
  border: 1px solid var(--border-color);
  background: #17120e;
  color: #f4efe6;
  font-size: 0.8125rem;
  line-height: 1.35;
}

.gg-fill {
  position: fixed;
  inset: 0;
  z-index: 1000;
  height: 100dvh;
  border: 0;
  border-radius: 0;
}

.gg-canvas,
.gg-poster {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.gg-canvas {
  cursor: grab;
}

.gg-canvas:active {
  cursor: grabbing;
}

.gg-poster {
  margin: 0 !important;
  object-fit: cover;
  pointer-events: none;
  transition: opacity 0.9s ease;
}

.gg-hidden {
  opacity: 0;
}

.gg-status {
  position: absolute;
  left: 50%;
  bottom: 1rem;
  transform: translateX(-50%);
  padding: 0.45rem 0.8rem;
  border-radius: 999px;
  background: rgba(15, 12, 9, 0.72);
  backdrop-filter: blur(6px);
  white-space: nowrap;
  z-index: 4;
}

.gg-start,
.gg-btn,
.gg-chip {
  font: inherit;
  color: inherit;
  cursor: pointer;
}

.gg-bar {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
  z-index: 3;
}

.gg-btn {
  padding: 0.4rem 0.75rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(15, 12, 9, 0.6);
  backdrop-filter: blur(6px);
}

.gg-primary {
  border-color: #e9c98a;
  background: rgba(233, 201, 138, 0.22);
}

.gg-btn:hover,
.gg-chip:hover {
  border-color: rgba(255, 255, 255, 0.6);
}

.gg-hint,
.gg-fps {
  position: absolute;
  left: 0.75rem;
  margin: 0;
  padding: 0.3rem 0.6rem;
  border-radius: 999px;
  background: rgba(15, 12, 9, 0.5);
  font-size: 0.75rem;
  pointer-events: none;
}

.gg-hint {
  bottom: 0.6rem;
  opacity: 0.85;
}

.gg-fps {
  top: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.7rem;
  max-width: calc(100% - 15rem);
  border-radius: 0.5rem;
  font-variant-numeric: tabular-nums;
  background: rgba(15, 12, 9, 0.66);
}

.gg-fps b {
  color: #e9c98a;
}

.gg-fps span {
  opacity: 0.8;
}

.gg-panel {
  position: absolute;
  top: 3.25rem;
  right: 0.75rem;
  bottom: 0.75rem;
  width: min(21rem, calc(100% - 1.5rem));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.25rem 0.9rem 0.75rem;
  border-radius: 0.6rem;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(15, 12, 9, 0.74);
  backdrop-filter: blur(10px);
  z-index: 2;
}

/* On a phone the controls take the lower half, so the piece stays in view above them. */
@media (max-width: 640px) {
  .gg-panel {
    top: auto;
    left: 0.5rem;
    right: 0.5rem;
    bottom: 0.5rem;
    width: auto;
    height: 52%;
  }

  .gg-open .gg-hint {
    display: none;
  }

  .gg-fps {
    top: 3.4rem;
    max-width: calc(100% - 1.5rem);
  }
}

.gg-panel section {
  padding: 0.6rem 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.gg-panel section:last-child {
  border-bottom: 0;
}

.gg-panel h4 {
  margin: 0 0 0.45rem;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #e9c98a;
}

.gg-panel h4.gg-gap,
.gg-chips.gg-gap {
  margin-top: 0.6rem;
}

.gg-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-bottom: 0.4rem;
}

.gg-chip {
  padding: 0.28rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.05);
}

.gg-chip:disabled {
  opacity: 0.5;
  cursor: default;
}

.gg-on {
  border-color: #e9c98a;
  background: rgba(233, 201, 138, 0.2);
}

.gg-row {
  display: grid;
  grid-template-columns: 6.6rem 1fr 2.6rem;
  align-items: center;
  gap: 0.5rem;
  min-height: 1.75rem;
}

.gg-row output {
  text-align: right;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}

.gg-row input[type='range'] {
  width: 100%;
  accent-color: #e9c98a;
}

.gg-row input[type='checkbox'] {
  justify-self: start;
  accent-color: #e9c98a;
}

.gg-row input[type='color'] {
  width: 2.5rem;
  height: 1.5rem;
  padding: 0;
  border: 0;
  background: none;
}

.gg-row select {
  grid-column: 2 / 4;
  width: 100%;
  padding: 0.2rem 0.3rem;
  border-radius: 0.3rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: #241c15;
  color: inherit;
  font: inherit;
}

.gg-row .gg-chip {
  grid-column: 2 / 4;
  justify-self: start;
}

.gg-report {
  margin: 0.4rem 0 0;
  font-size: 0.71875rem;
  opacity: 0.7;
}

figcaption {
  margin-top: 0.5rem;
  font-size: 0.875rem;
  line-height: 1.45;
  text-align: center;
  color: var(--color-secondary);
  opacity: 0.85;
}
</style>

<style>
/* While a stage covers the window, the page behind it does not scroll. */
html.gg-locked {
  overflow: hidden;
}
</style>
