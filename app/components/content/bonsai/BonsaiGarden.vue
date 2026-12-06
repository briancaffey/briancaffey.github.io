<template>
  <div
    ref="frame"
    class="bonsai"
    :class="{ 'bonsai--full': full, 'bonsai--compact': compact }"
    :lang="lang === 'zh' ? 'zh-Hans' : lang"
    data-testid="bonsai"
  >
    <div ref="stage" class="bonsai__stage" />

    <div v-if="!ready" class="bonsai__loading">
      <span class="bonsai__seal">盆</span>
      <span>{{ failed ? L.noWebgl : L.loading }}</span>
    </div>

    <template v-if="ready && s">
      <header v-if="focus" class="bonsai__title">
        <span class="bonsai__kanji">{{ allSpecies[focus.species].kanji }}</span>
        <span class="bonsai__names">
          <strong data-testid="bonsai-name">{{ L.species[focus.species].name }}</strong>
          <em>{{ allSpecies[focus.species].latin }} · {{ L.styles[focus.style].name }}{{ lang === 'en' ? ' ' + allStyles[focus.style].kanji : '' }}</em>
        </span>
      </header>

      <div class="bonsai__meters panel">
        <template v-if="focus">
          <div v-for="m in meters" :key="m.label" class="meter" :title="m.title">
            <span class="meter__label">{{ m.label }}</span>
            <span class="meter__bar"><span class="meter__fill" :style="{ width: m.value * 100 + '%', background: m.color }" /></span>
          </div>
        </template>
        <div class="bonsai__day">
          <span>{{ fill(L.ui.day, { n: s.day + 1 }) }}</span>
          <button
            v-for="x in seasons"
            :key="x"
            class="season"
            :class="{ 'season--on': x === s.season }"
            :title="L.ui.skipTo + ' ' + L.seasons[x]"
            @click="game?.setSeason(x)"
          >{{ L.seasons[x] }}</button>
        </div>
      </div>

      <div class="bonsai__corner">
        <div class="langs" role="group" aria-label="Language">
          <button
            v-for="l in langs"
            :key="l.id"
            :class="{ 'langs--on': l.id === lang }"
            :data-testid="'bonsai-lang-' + l.id"
            @click="setLang(l.id)"
          >{{ l.label }}</button>
        </div>
        <button class="icon" :class="{ 'icon--on': s.music }" :aria-pressed="s.music" :title="L.ui.music" @click="game?.setMusic(!s.music)">♪</button>
        <button class="icon" :title="L.ui.photo" @click="photo">◉</button>
        <button class="icon icon--wide" :title="full ? L.ui.close : L.ui.fullscreen" data-testid="bonsai-fullscreen" @click="toggleFull">
          <span>{{ full ? '✕' : '⤢' }}</span><i>{{ full ? L.ui.close : L.ui.fullscreen }}</i>
        </button>
      </div>

      <transition name="fade">
        <p v-if="banner" :key="banner" class="bonsai__hint panel">{{ banner }}</p>
      </transition>

      <!-- Panels open at the bottom right, clear of the trees. -->
      <transition name="fade">
        <section v-if="menu === 'trees'" class="bonsai__pop panel">
          <h3>{{ L.ui.collection }} <small>{{ s.trees.length }} / {{ maxTrees }}</small></h3>
          <template v-for="group in groups" :key="group.where">
            <h4 v-if="group.list.length">{{ group.where === 'table' ? L.ui.onTable : L.ui.onShelf }}</h4>
            <ul class="trees">
              <li v-for="t in group.list" :key="t.id" class="tree" :class="{ 'tree--on': t.id === s.focus }">
                <button class="tree__seal" :title="L.ui.look" @click="game?.setFocus(t.id, true)">{{ allSpecies[t.species].kanji.slice(0, 1) }}</button>
                <div class="tree__body">
                  <div class="tree__name">{{ L.species[t.species].name }}</div>
                  <div class="tree__sub">{{ L.styles[t.style].name }} · {{ fill(L.ui.age, { n: t.age }) }}</div>
                  <div class="tree__bars">
                    <span class="mini" :title="L.ui.water"><i :style="{ width: Math.min(1, t.moisture) * 100 + '%', background: '#78b4d6' }" /></span>
                    <span class="mini" :title="L.ui.health"><i :style="{ width: t.health * 100 + '%', background: '#86b85e' }" /></span>
                  </div>
                </div>
                <div class="tree__acts">
                  <template v-if="t.where === 'table'">
                    <button :title="L.ui.turn" @click="game?.rotate(t.id, -0.5)">↺</button>
                    <button :title="L.ui.turn" @click="game?.rotate(t.id, 0.5)">↻</button>
                  </template>
                  <button class="tree__move" :data-testid="'bonsai-move-' + t.where" @click="game?.moveTree(t.id, t.where === 'table' ? 'shelf' : 'table')">
                    {{ t.where === 'table' ? L.ui.toShelf : L.ui.toTable }}
                  </button>
                  <button :class="{ 'tree__sure': confirm === t.id }" :title="L.ui.giveAway" @click="giveAway(t.id)">{{ confirm === t.id ? L.ui.sure : '✕' }}</button>
                </div>
              </li>
            </ul>
          </template>
          <h3>{{ L.ui.grow }}</h3>
          <div class="pop__row">
            <button
              v-for="id in speciesOrder"
              :key="id"
              class="chipb"
              :class="{ 'chipb--on': id === speciesPick }"
              :data-testid="'bonsai-species-' + id"
              @click="speciesPick = id"
            >
              <span class="chipb__k">{{ allSpecies[id].kanji.slice(0, 1) }}</span>{{ L.species[id].name }}
            </button>
          </div>
          <label class="pop__label">{{ L.ui.style }}
            <select v-model="stylePick" class="pop__select">
              <option value="random">{{ L.ui.letDecide }}</option>
              <option v-for="id in styleOrder" :key="id" :value="id">{{ L.styles[id].name }}{{ lang === 'en' ? ' · ' + allStyles[id].kanji : '' }}</option>
            </select>
          </label>
          <button class="btnb" :disabled="s.trees.length >= maxTrees" data-testid="bonsai-new" @click="grow">✦ {{ L.ui.grow }}</button>
        </section>
      </transition>

      <transition name="fade">
        <section v-if="menu === 'care'" class="bonsai__pop panel">
          <h3>{{ L.ui.schedule }}</h3>
          <div class="pop__label">{{ L.ui.watering }}
            <div class="seg">
              <button :class="{ 'seg--on': s.schedule.water === 'off' }" @click="game?.setSchedule({ water: 'off' })">{{ L.ui.off }}</button>
              <button :class="{ 'seg--on': s.schedule.water === 'dry' }" data-testid="bonsai-water-dry" @click="game?.setSchedule({ water: 'dry' })">{{ L.ui.whenDry }}</button>
              <button :class="{ 'seg--on': s.schedule.water === 'days' }" @click="game?.setSchedule({ water: 'days' })">
                {{ L.ui.every }} <input class="num" type="number" min="1" max="60" :value="s.schedule.waterEvery" @click.stop @change="game?.setSchedule({ water: 'days', waterEvery: +($event.target as HTMLInputElement).value })"> {{ L.ui.days }}
              </button>
            </div>
          </div>
          <div class="pop__label">{{ L.ui.feeding }}
            <div class="seg">
              <button :class="{ 'seg--on': s.schedule.feed === 'off' }" @click="game?.setSchedule({ feed: 'off' })">{{ L.ui.off }}</button>
              <button :class="{ 'seg--on': s.schedule.feed === 'days' }" @click="game?.setSchedule({ feed: 'days' })">
                {{ L.ui.every }} <input class="num" type="number" min="5" max="120" :value="s.schedule.feedEvery" @click.stop @change="game?.setSchedule({ feed: 'days', feedEvery: +($event.target as HTMLInputElement).value })"> {{ L.ui.days }}
              </button>
            </div>
          </div>
          <label class="pop__check"><input type="checkbox" :checked="s.schedule.restInWinter" @change="game?.setSchedule({ restInWinter: checked($event) })"> {{ L.ui.restInWinter }}</label>
          <div class="pop__row">
            <button class="btnb btnb--quiet" @click="game?.waterAll()">💧 {{ L.ui.waterAll }}</button>
            <button class="btnb btnb--quiet" @click="game?.feedAll()">🌰 {{ L.ui.feedAll }}</button>
          </div>

          <h3>{{ L.ui.options }}</h3>
          <label class="pop__label">{{ L.ui.sunlight }}
            <input type="range" min="0" max="1" step="0.01" :value="s.sun" @input="game?.setSun(+($event.target as HTMLInputElement).value)">
          </label>
          <div class="pop__label">{{ L.ui.time }}
            <div class="seg">
              <button v-for="sp in speeds" :key="sp" :class="{ 'seg--on': s.speed === sp }" @click="game?.setSpeed(sp)">{{ sp ? sp + '×' : L.ui.pause }}</button>
            </div>
          </div>
          <label class="pop__check" :title="L.ui.pruneGuideTip"><input type="checkbox" :checked="s.settings.guide" @change="game?.setSettings({ guide: checked($event) })"> {{ L.ui.pruneGuide }}</label>
          <p v-if="s.settings.guide" class="pop__tip">{{ L.ui.pruneGuideTip }}</p>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.waterAnim" @change="game?.setSettings({ waterAnim: checked($event) })"> {{ L.ui.waterAnim }}</label>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.waterSound" @change="game?.setSettings({ waterSound: checked($event) })"> {{ L.ui.waterSound }}</label>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.showCan" @change="game?.setSettings({ showCan: checked($event) })"> {{ L.ui.showCan }}</label>
          <label class="pop__label">{{ L.ui.volume }}
            <input v-model.number="volume" type="range" min="0" max="1" step="0.01" @input="game?.audio.setSfxVolume(volume)">
          </label>
        </section>
      </transition>

      <transition name="fade">
        <section v-if="menu === 'stats'" class="bonsai__pop bonsai__pop--wide panel" data-testid="bonsai-stats">
          <h3>{{ L.ui.year }}</h3>
          <div class="seg seg--slim">
            <button :class="{ 'seg--on': scope === 'table' }" @click="scope = 'table'">{{ L.ui.scopeTable }}</button>
            <button :class="{ 'seg--on': scope === 'all' }" @click="scope = 'all'">{{ L.ui.scopeAll }}</button>
          </div>
          <p class="verdict" :class="{ 'verdict--bad': troubled > 0 }">
            {{ troubled ? fill(L.ui.someBad, { n: troubled, m: rows.length }) : L.ui.allGood }}
          </p>
          <table class="stats">
            <thead>
              <tr>
                <th>{{ L.ui.tree }}</th><th>{{ L.ui.soil }}</th><th>{{ L.ui.food }}</th><th>{{ L.ui.health }}</th>
                <th v-for="x in seasons" :key="x" class="stats__s">{{ L.seasons[x].slice(0, lang === 'en' ? 2 : 1) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rows" :key="r.t.id" :class="{ 'stats--on': r.t.id === s.focus }" @click="game?.setFocus(r.t.id, false)">
                <td>
                  <b>{{ L.species[r.t.species].name }}</b>
                  <small>{{ r.o ? fill(L.ui.perYear, { w: r.o.waterings, f: r.o.feedings }) : '' }}</small>
                </td>
                <td>
                  <span class="mini"><i :style="{ width: Math.min(1, r.t.moisture) * 100 + '%', background: '#78b4d6' }" /></span>
                  <small>{{ L.ui.driesIn }} {{ fill(L.ui.age, { n: r.t.dryIn.toFixed(0) }) }}</small>
                </td>
                <td><span class="mini"><i :style="{ width: Math.min(1, r.t.nutrients) * 100 + '%', background: r.t.nutrients > 1.15 ? '#d06a4c' : '#c9a45c' }" /></span></td>
                <td>{{ Math.round(r.t.health * 100) }}%</td>
                <td v-for="(v, i) in (r.o ? r.o.seasons : [])" :key="i" class="stats__s">
                  <span class="dot" :class="'dot--' + v" :title="L.seasons[seasons[i] as Season] + ': ' + L.verdict[v]" />
                </td>
              </tr>
            </tbody>
          </table>
          <p class="legend">
            <span v-for="v in verdicts" :key="v"><span class="dot" :class="'dot--' + v" /> {{ L.verdict[v] }}</span>
          </p>
          <p class="pop__tip">{{ L.ui.statsNote }} {{ scheduleText }}</p>
        </section>
      </transition>

      <transition name="fade">
        <section v-if="menu === 'guide'" class="bonsai__pop bonsai__pop--wide bonsai__guide panel">
          <h3>{{ L.guideTitle }}</h3>
          <template v-for="sec in L.guide" :key="sec.h">
            <h4>{{ sec.h }}</h4>
            <ul><li v-for="it in sec.items" :key="it">{{ it }}</li></ul>
          </template>
          <template v-if="focus">
            <h4>{{ L.species[focus.species].name }}</h4>
            <p>{{ L.species[focus.species].blurb }}</p>
            <p><i>{{ L.styles[focus.style].name }}: {{ L.styles[focus.style].note }}</i></p>
          </template>
        </section>
      </transition>

      <div class="bonsai__bar">
        <nav class="dock panel">
          <button class="dock__b" :class="{ 'dock__b--on': view === 'table' }" @click="lookAt('table')"><span>▭</span>{{ L.ui.table }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': view === 'shelf' }" data-testid="bonsai-shelf" @click="lookAt('shelf')"><span>☰</span>{{ L.ui.shelf }}</button>
        </nav>
        <nav class="dock panel">
          <button class="dock__b" :disabled="!focus" data-testid="bonsai-water" @click="game?.water()"><span>💧</span>{{ L.ui.doWater }}</button>
          <button class="dock__b" :disabled="!focus" @click="game?.feed()"><span>🌰</span>{{ L.ui.feed }}</button>
          <button class="dock__b" :disabled="!s.clippings" data-testid="bonsai-sweep" @click="game?.sweep()"><span>🧺</span>{{ L.ui.sweep }}<b v-if="s.clippings">{{ s.clippings }}</b></button>
          <button class="dock__b" :disabled="!s.canUndo" data-testid="bonsai-undo" @click="game?.undo()"><span>↶</span>{{ L.ui.undo }}</button>
        </nav>
        <nav class="dock panel">
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'trees' }" data-testid="bonsai-tree" @click="toggle('trees')"><span>🌱</span>{{ L.ui.trees }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'care' }" data-testid="bonsai-care" @click="toggle('care')"><span>☀</span>{{ L.ui.care }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'stats' }" data-testid="bonsai-stats-tab" @click="toggle('stats')"><span>▤</span>{{ L.ui.stats }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'guide' }" @click="toggle('guide')"><span>?</span>{{ L.ui.guide }}</button>
        </nav>
      </div>

      <p class="bonsai__tally">{{ s.cuts }} {{ L.ui.cuts }} · {{ s.tidied }} {{ L.ui.tidied }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { SPECIES, STYLES, SPECIES_ORDER, STYLE_ORDER, SEASONS, type SpeciesId, type StyleId, type Season } from '~/lib/bonsai/species'
import { STRINGS, LANGS, fill, type Lang } from '~/lib/bonsai/i18n'
import type { BonsaiGame, GameState, TreeInfo } from '~/lib/bonsai/game'
import type { Outlook, Verdict } from '~/lib/bonsai/care'

type Menu = '' | 'trees' | 'care' | 'stats' | 'guide'

const frame = ref<HTMLElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const ready = ref(false)
const failed = ref(false)
const full = ref(false)
const compact = ref(false)
const menu = ref<Menu>('')
const view = ref<'table' | 'shelf'>('table')
const lang = ref<Lang>('en')
const speciesPick = ref<SpeciesId>('maple')
const stylePick = ref<StyleId | 'random'>('random')
const scope = ref<'table' | 'all'>('all')
const confirm = ref(-1)
const volume = ref(0.8)
const s = ref<GameState | null>(null)
const outlooks = ref<Record<number, Outlook>>({})
// Not reactive: Vue must not wrap the scene graph in proxies.
let game: BonsaiGame | null = null
let outlookAt = 0

const allSpecies = SPECIES
const allStyles = STYLES
const speciesOrder = SPECIES_ORDER
const styleOrder = STYLE_ORDER
const seasons = SEASONS
const langs = LANGS
const maxTrees = 9
const speeds = [0, 1, 5, 20, 60]
const verdicts: Verdict[] = ['ok', 'dry', 'wet', 'hungry', 'rich']

const L = computed(() => STRINGS[lang.value])
const focus = computed<TreeInfo | null>(() => s.value?.trees.find(t => t.id === s.value?.focus) ?? null)
const sorted = computed(() => [...(s.value?.trees ?? [])].sort((a, b) => (a.where === 'table' ? 0 : 1) - (b.where === 'table' ? 0 : 1) || a.id - b.id))

const meters = computed(() => {
  const v = focus.value
  if (!v) { return [] }
  const u = L.value.ui
  return [
    { label: u.water, value: Math.min(1, v.moisture), color: v.soggy > 0.45 ? '#5a86c8' : '#78b4d6', title: u.waterTip },
    { label: u.food, value: Math.min(1, v.nutrients), color: v.nutrients > 1.15 ? '#d06a4c' : '#c9a45c', title: u.foodTip },
    { label: u.health, value: v.health, color: '#86b85e', title: u.healthTip },
    { label: u.pot, value: Math.min(1, v.fill), color: '#d08a5c', title: u.potTip }
  ]
})

/** One line at the top: what just happened, what the pointer is over, or what the tree needs. */
const banner = computed(() => {
  const v = s.value
  if (!v || menu.value === 'guide') { return '' }
  const t = L.value
  if (v.note) { return fill(t.note[v.note.key as keyof typeof t.note] ?? '', v.note.args) }
  if (v.hover) {
    if (v.hover.kind === 'cut') { return v.hover.share >= 0.01 ? fill(t.hover.cut, { pct: Math.round(v.hover.share * 100) }) : '' }
    return t.hover[v.hover.kind]
  }
  if (!v.trees.some(x => x.where === 'table')) { return t.ui.empty }
  if (v.hint) {
    const args = { ...v.hint.args }
    if (typeof args.species === 'string') { args.species = t.species[args.species as SpeciesId].name }
    return fill(t.hint[v.hint.key as keyof typeof t.hint] ?? '', args)
  }
  return ''
})

const rows = computed(() => {
  const list = sorted.value.filter(t => scope.value === 'all' || t.where === 'table')
  return list.map(t => ({ t, o: outlooks.value[t.id] }))
})
const groups = computed(() => (['table', 'shelf'] as const).map(where => ({ where, list: sorted.value.filter(t => t.where === where) })))
const troubled = computed(() => rows.value.filter(r => r.o && r.o.seasons.some(v => v !== 'ok')).length)
const scheduleText = computed(() => {
  const v = s.value
  if (!v) { return '' }
  const u = L.value.ui
  const w = v.schedule.water === 'off' ? u.never : v.schedule.water === 'dry' ? u.whenDry : `${u.every} ${v.schedule.waterEvery} ${u.days}`.trim()
  const f = v.schedule.feed === 'off' ? u.never : `${u.every} ${v.schedule.feedEvery} ${u.days}`.trim()
  return `${u.watering}: ${w} · ${u.feeding}: ${f}`
})

const checked = (e: Event) => (e.target as HTMLInputElement).checked

function toggle (m: Menu) {
  menu.value = menu.value === m ? '' : m
  confirm.value = -1
  if (menu.value === 'stats') { refreshOutlooks(true) }
}

function refreshOutlooks (force = false) {
  const now = performance.now()
  if (!game || (!force && now - outlookAt < 1000)) { return }
  outlookAt = now
  outlooks.value = game.outlooks()
}

function setLang (l: Lang) {
  lang.value = l
  try { localStorage.setItem('bonsai-lang', l) } catch { /* not remembered */ }
}

function grow () {
  game?.audio.start()
  game?.audio.click()
  if (game?.addTree({ species: speciesPick.value, style: stylePick.value })) { view.value = 'table' }
}

function giveAway (id: number) {
  if (confirm.value !== id) { confirm.value = id; return }
  confirm.value = -1
  game?.removeTree(id)
}

function lookAt (v: 'table' | 'shelf') {
  view.value = v
  if (v === 'table') { game?.frameAll(true) } else { game?.viewShelf() }
}

function photo () {
  if (!game) { return }
  const a = document.createElement('a')
  a.href = game.photo()
  a.download = 'bonsai.png'
  a.click()
}

function onFullChange () {
  if (!document.fullscreenElement && full.value && nativeFull) { full.value = false; nativeFull = false }
  nextTick(() => game?.resize())
}
let nativeFull = false
async function toggleFull () {
  const el = frame.value
  if (!el) { return }
  if (!full.value) {
    full.value = true
    // Where the Fullscreen API is missing (iPhone Safari) the widget still
    // fills the viewport through CSS.
    if (el.requestFullscreen) {
      try { await el.requestFullscreen(); nativeFull = true } catch { nativeFull = false }
    }
    document.documentElement.classList.add('bonsai-lock')
  } else {
    full.value = false
    if (nativeFull && document.fullscreenElement) { await document.exitFullscreen() }
    nativeFull = false
    document.documentElement.classList.remove('bonsai-lock')
  }
  nextTick(() => game?.resize())
}
function onKey (e: KeyboardEvent) {
  if (e.key === 'Escape' && full.value && !nativeFull) { toggleFull() }
  if ((e.metaKey || e.ctrlKey) && e.key === 'z' && full.value) { e.preventDefault(); game?.undo() }
}

let ro: ResizeObserver | null = null
let io: IntersectionObserver | null = null
let started = false

async function start () {
  if (started || !stage.value) { return }
  started = true
  try {
    const { BonsaiGame } = await import('~/lib/bonsai/game')
    game = new BonsaiGame(stage.value, (state) => {
      s.value = state
      if (menu.value === 'stats') { refreshOutlooks() }
    })
    s.value = { ...game.state }
    ready.value = true
    ;(window as unknown as { __bonsai?: BonsaiGame }).__bonsai = game
  } catch (e) {
    console.error(e)
    failed.value = true
  }
}

onMounted(() => {
  const el = frame.value
  if (!el) { return }
  let saved: string | null = null
  try { saved = localStorage.getItem('bonsai-lang') } catch { /* default */ }
  const page = document.documentElement.lang || ''
  lang.value = saved === 'ja' || saved === 'zh' || saved === 'en' ? saved : page.startsWith('ja') ? 'ja' : page.startsWith('zh') ? 'zh' : 'en'
  ro = new ResizeObserver(() => {
    compact.value = el.clientWidth < 760
    game?.resize()
  })
  ro.observe(el)
  // Build the scene only when the widget is about to be seen, and stop
  // drawing when it scrolls away.
  io = new IntersectionObserver((entries) => {
    const visible = entries.some(e => e.isIntersecting)
    if (visible) { start() }
    game?.setActive(visible)
  }, { rootMargin: '200px' })
  io.observe(el)
  document.addEventListener('fullscreenchange', onFullChange)
  document.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  ro?.disconnect(); io?.disconnect()
  document.removeEventListener('fullscreenchange', onFullChange)
  document.removeEventListener('keydown', onKey)
  document.documentElement.classList.remove('bonsai-lock')
  game?.dispose()
  game = null
})
</script>

<style scoped>
.bonsai {
  --paper: #f3ead8;
  --ink: rgba(22, 18, 14, 0.68);
  --line: rgba(243, 234, 216, 0.16);
  --seal: #c8402a;
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  min-height: 440px;
  margin: 1.5rem 0;
  overflow: hidden;
  border-radius: 6px;
  background: #14110d;
  color: var(--paper);
  font-size: 13px;
  line-height: 1.35;
  user-select: none;
  -webkit-user-select: none;
}
.bonsai--full {
  position: fixed;
  inset: 0;
  z-index: 1000;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  margin: 0;
  aspect-ratio: auto;
  border-radius: 0;
}
.bonsai__stage { position: absolute; inset: 0; }
.bonsai::after {
  /* A soft vignette, like looking into a lit room. */
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 50% 45%, transparent 58%, rgba(8, 6, 4, 0.45) 100%);
}
.bonsai button { color: inherit; font: inherit; }
.panel {
  background: var(--ink);
  border: 1px solid var(--line);
  border-radius: 8px;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  z-index: 2;
}
.bonsai__loading {
  position: absolute; inset: 0; z-index: 3;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem;
  font-family: Georgia, 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif;
  letter-spacing: 0.04em;
}
.bonsai__seal {
  display: grid; place-items: center;
  width: 3rem; height: 3rem;
  background: var(--seal); color: var(--paper);
  border-radius: 4px; font-size: 1.7rem;
  animation: breathe 2.4s ease-in-out infinite;
}
@keyframes breathe { 50% { opacity: 0.55; } }

.bonsai__title {
  position: absolute; top: 14px; left: 16px; z-index: 2;
  display: flex; align-items: center; gap: 10px;
  max-width: calc(100% - 340px);
  font-family: Georgia, 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.7);
  pointer-events: none;
}
.bonsai__kanji {
  display: grid; place-items: center;
  min-width: 2.5rem; height: 2.5rem; padding: 0 0.3rem;
  background: var(--seal); border-radius: 4px;
  font-size: 1.35rem; line-height: 1;
}
.bonsai__names { display: flex; flex-direction: column; min-width: 0; }
.bonsai__names strong, .bonsai__names em { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bonsai__names strong { font-size: 1.15rem; font-weight: 600; letter-spacing: 0.02em; }
.bonsai__names em { font-size: 0.82rem; opacity: 0.8; }

.bonsai__meters {
  position: absolute; top: 76px; left: 16px;
  padding: 8px 10px; width: 190px;
  display: grid; gap: 5px;
}
.meter { display: grid; grid-template-columns: 56px 1fr; align-items: center; gap: 6px; }
.meter__label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.75; white-space: nowrap; }
.meter__bar, .mini { height: 5px; border-radius: 3px; background: rgba(255, 255, 255, 0.12); overflow: hidden; display: block; }
.meter__fill, .mini i { display: block; height: 100%; border-radius: 3px; transition: width 0.4s ease; }
.bonsai__day { margin-top: 3px; font-size: 0.74rem; opacity: 0.9; display: flex; flex-wrap: wrap; gap: 2px 6px; align-items: center; }
.season { opacity: 0.45; padding: 0 1px; }
.season:hover { opacity: 0.9; }
.season--on { opacity: 1; color: #ffd9a0; }

.bonsai__corner { position: absolute; top: 14px; right: 16px; z-index: 2; display: flex; gap: 6px; }
.icon, .langs {
  height: 2.1rem;
  background: var(--ink); border: 1px solid var(--line); border-radius: 6px;
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
}
.icon { min-width: 2.1rem; padding: 0 0.5rem; font-size: 0.95rem; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.icon i { font-style: normal; font-size: 0.8rem; letter-spacing: 0.03em; }
.langs { display: flex; overflow: hidden; }
.langs button { padding: 0 0.55rem; font-size: 0.78rem; opacity: 0.65; }
.langs button + button { border-left: 1px solid var(--line); }
.langs .langs--on { opacity: 1; background: rgba(243, 234, 216, 0.16); }
.icon:hover, .dock__b:hover:not(:disabled), .chipb:hover, .langs button:hover, .tree__acts button:hover { background: rgba(243, 234, 216, 0.14); }
.icon--on { background: var(--seal); border-color: transparent; }

.bonsai__hint {
  position: absolute; top: 60px; left: 50%; transform: translateX(-50%);
  max-width: min(46%, 460px); margin: 0; padding: 7px 14px;
  font-family: Georgia, 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif; font-size: 0.9rem; text-align: center;
  border-left: 3px solid var(--seal);
  pointer-events: none;
}

.bonsai__bar {
  position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 2;
  display: flex; align-items: flex-end; justify-content: space-between; gap: 8px;
  pointer-events: none;
}
.dock { display: flex; align-items: stretch; gap: 2px; padding: 4px; pointer-events: auto; }
.dock__b {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  position: relative;
  min-width: 54px; padding: 5px 8px;
  border-radius: 6px; font-size: 0.72rem; letter-spacing: 0.03em; white-space: nowrap;
}
.dock__b span { font-size: 1.1rem; line-height: 1.2; }
.dock__b b {
  position: absolute; top: 2px; right: 4px;
  min-width: 1.1rem; padding: 0 3px; border-radius: 9px;
  background: var(--seal); font-size: 0.68rem; font-weight: 600;
}
.dock__b:disabled { opacity: 0.4; cursor: default; }
.dock__b--on { background: rgba(243, 234, 216, 0.16); }

.bonsai__pop {
  position: absolute; right: 12px; bottom: 78px;
  width: min(400px, calc(100% - 24px)); max-height: calc(100% - 150px);
  padding: 12px; overflow: auto;
  display: grid; gap: 9px; align-content: start;
  user-select: text; -webkit-user-select: text;
}
.bonsai__pop--wide { width: min(470px, calc(100% - 24px)); }
.bonsai__pop h3 { margin: 0; font-family: Georgia, 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif; font-size: 1rem; font-weight: 600; display: flex; gap: 8px; align-items: baseline; }
.bonsai__pop h3 small { margin-left: auto; font-size: 0.75rem; opacity: 0.6; font-family: inherit; }
.bonsai__pop h4 { margin: 0; font-size: 0.68rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.6; }
.bonsai__pop h3:not(:first-child) { margin-top: 4px; padding-top: 10px; border-top: 1px solid var(--line); }
.pop__row { display: flex; flex-wrap: wrap; gap: 6px; }
.chipb {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 9px 4px 5px; border: 1px solid var(--line); border-radius: 999px; font-size: 0.8rem;
}
.chipb__k { display: grid; place-items: center; min-width: 1.5rem; height: 1.5rem; border-radius: 50%; background: rgba(255, 255, 255, 0.1); font-size: 0.8rem; }
.chipb--on { background: var(--seal); border-color: transparent; }
.chipb--on .chipb__k { background: rgba(0, 0, 0, 0.2); }
.pop__label { display: grid; grid-template-columns: 84px 1fr; align-items: center; gap: 10px; font-size: 0.76rem; letter-spacing: 0.04em; }
.pop__label input[type='range'] { width: 100%; accent-color: #e0a45a; }
.pop__select { width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid var(--line); background: rgba(0, 0, 0, 0.35); color: var(--paper); font-size: 0.85rem; }
.pop__check { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; }
.pop__check input { accent-color: #e0a45a; }
.pop__tip { margin: 0; font-size: 0.76rem; opacity: 0.7; }
.seg { display: flex; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
.seg button { flex: 1; padding: 4px 6px; font-size: 0.78rem; white-space: nowrap; }
.seg button + button { border-left: 1px solid var(--line); }
.seg .seg--on { background: var(--seal); }
.seg--slim { width: max-content; }
.num { width: 2.6rem; padding: 0 2px; border-radius: 4px; border: 1px solid var(--line); background: rgba(0, 0, 0, 0.35); color: var(--paper); font-size: 0.78rem; text-align: center; }
.btnb { padding: 7px 12px; border-radius: 6px; background: var(--seal); font-size: 0.85rem; letter-spacing: 0.02em; }
.btnb:disabled { opacity: 0.4; cursor: default; }
.btnb--quiet { flex: 1; background: transparent; border: 1px solid var(--line); font-size: 0.8rem; }
.btnb--quiet:hover { background: rgba(243, 234, 216, 0.14); }

.trees { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.tree { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; padding: 5px 6px; border-radius: 6px; border: 1px solid transparent; }
.tree--on { border-color: var(--line); background: rgba(243, 234, 216, 0.07); }
.tree__seal { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 4px; background: var(--seal); font-family: 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif; font-size: 1.05rem; }
.tree__body { min-width: 0; }
.tree__name { font-size: 0.86rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tree__sub { font-size: 0.72rem; opacity: 0.65; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tree__bars { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 3px; max-width: 120px; }
.tree__bars .mini { height: 3px; }
.tree__acts { display: flex; gap: 3px; }
.tree__acts button { min-width: 1.7rem; height: 1.7rem; padding: 0 6px; border: 1px solid var(--line); border-radius: 5px; font-size: 0.76rem; white-space: nowrap; }
.tree__acts .tree__sure { background: var(--seal); border-color: transparent; }

.verdict { margin: 0; padding: 6px 10px; border-radius: 6px; background: rgba(134, 184, 94, 0.16); font-size: 0.84rem; }
.verdict--bad { background: rgba(208, 106, 76, 0.2); }
.stats { width: 100%; border-collapse: collapse; font-size: 0.78rem; }
.stats th { text-align: left; font-weight: 400; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.6; padding: 0 6px 4px 0; }
.stats td { padding: 5px 6px 5px 0; border-top: 1px solid var(--line); vertical-align: middle; }
.stats tbody tr { cursor: pointer; }
.stats--on td:first-child b { color: #ffd9a0; }
.stats b { display: block; font-weight: 500; white-space: nowrap; }
.stats small { display: block; font-size: 0.66rem; opacity: 0.6; white-space: nowrap; }
.stats .mini { width: 54px; }
.stats__s { text-align: center !important; padding: 5px 3px !important; width: 1.7rem; }
.dot { display: inline-block; width: 0.62rem; height: 0.62rem; border-radius: 50%; background: #86b85e; vertical-align: middle; }
.dot--dry { background: #e0a23c; }
.dot--wet { background: #5a86c8; }
.dot--hungry { background: #9a917c; }
.dot--rich { background: #d06a4c; }
.legend { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 0.72rem; opacity: 0.8; }

.bonsai__guide { font-size: 0.83rem; }
.bonsai__guide h4 { margin: 4px 0 0; font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: #ffd9a0; }
.bonsai__guide ul { margin: 0; padding-left: 1.1rem; list-style: disc; display: grid; gap: 4px; }
.bonsai__guide p { margin: 0; opacity: 0.88; }

.bonsai__tally {
  position: absolute; left: 16px; bottom: 76px; z-index: 2; margin: 0;
  font-size: 0.72rem; opacity: 0.55; pointer-events: none; text-shadow: 0 1px 4px #000;
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* In the article column the frame is small: keep the trees clear. */
.bonsai--compact { font-size: 12px; }
.bonsai--compact .bonsai__meters { top: 66px; width: 158px; padding: 6px 8px; }
.bonsai--compact .bonsai__hint { top: auto; bottom: 74px; left: 12px; transform: none; max-width: 52%; text-align: left; }
.bonsai--compact .bonsai__tally { display: none; }
.bonsai--compact .dock__b { min-width: 0; padding: 4px 6px; font-size: 0; gap: 0; }
.bonsai--compact .dock__b span { font-size: 1.15rem; }
.bonsai--compact .dock__b b { font-size: 0.66rem; }
.bonsai--compact .bonsai__names em, .bonsai--compact .icon i { display: none; }
.bonsai--compact .bonsai__title { max-width: calc(100% - 270px); }
.bonsai--compact .bonsai__pop { bottom: 62px; max-height: calc(100% - 120px); }
.bonsai--compact .langs button { padding: 0 0.4rem; }
@media (max-width: 520px) {
  .bonsai { aspect-ratio: 3 / 4; }
  .bonsai .bonsai__title { top: 56px; max-width: calc(100% - 32px); }
  .bonsai .bonsai__names strong { font-size: 1rem; }
  .bonsai .bonsai__meters { top: 106px; width: 132px; }
  .bonsai .meter { grid-template-columns: 46px 1fr; }
  .bonsai--full { aspect-ratio: auto; }
  .bonsai .bonsai__bar { flex-wrap: wrap; justify-content: center; left: 6px; right: 6px; bottom: 8px; gap: 4px; }
  .bonsai .dock__b { padding: 5px 7px; }
  .bonsai .bonsai__pop { right: 6px; bottom: 108px; max-height: calc(100% - 230px); }
  .bonsai .bonsai__hint { bottom: 108px; max-width: calc(100% - 24px); }
}
</style>

<style>
html.bonsai-lock { overflow: hidden; }
</style>
