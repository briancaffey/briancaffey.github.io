<template>
  <figure class="pt">
    <figcaption>
      <strong>One evening, five minutes at a time</strong><br>
      The darker the block, the busier that job was. The numbered circles are finished episodes.
    </figcaption>
    <div class="pt-plot">
      <div v-for="r in rows" :key="r.name" class="pt-row">
        <span class="pt-name">{{ r.name }}</span>
        <div class="pt-cells" role="img" :aria-label="`${r.name}: ${r.alt}`">
          <i v-for="(v, k) in r.cells" :key="k" :title="v ? `${r.name}, ${clock(k * 5)} to ${clock(k * 5 + 5)}` : undefined" :style="{ opacity: v ? 0.3 + 0.7 * v : 0.07 }" />
        </div>
      </div>
      <div class="pt-row">
        <span class="pt-name">Finished</span>
        <div class="pt-dots" role="img" aria-label="Episodes finished after 65, 87, 118, 147, 171, 203, 228 and 260 minutes">
          <b v-for="(m, k) in done" :key="m" :style="{ left: `${m / 2.65}%` }" :title="`Episode ${k + 1}, ${clock(m)}`">{{ k + 1 }}</b>
        </div>
      </div>
      <div class="pt-row pt-axis" aria-hidden="true">
        <span class="pt-name" />
        <div class="pt-dots">
          <span v-for="h in [0, 1, 2, 3, 4]" :key="h" :style="{ left: `${h * 60 / 2.65}%` }">{{ h ? `${h} h` : 'start' }}</span>
        </div>
      </div>
    </div>
  </figure>
</template>

<script setup lang="ts">
// Taken from the production log: the share of each five minutes that a job was running.
const N = 53
const fill = (o: Record<number, number>) => Array.from({ length: N }, (_, k) => o[k] ?? 0)
const list = (a: number[]) => Array.from({ length: N }, (_, k) => Math.min(1, (a[k] ?? 0) / 5))
const paint = [1.9, 2.2, 1.7, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, ...Array(27).fill(0), 0.4]
const talk = [0, 0, 0, 0, 0, 0, 2.6, 4.1, 5, 5, 3.1, 3.6, 1.7, 2.7, 5, 5, 0.7, 3.5, 4.9, 5, 5, 4, 3.5, 4.8, 2.4, 3.3, 3.5, 5, 3.3, 1.4, 4.7, 4.9, 3.5, 4, 4.2, 5, 5, 3.4, 5, 5, 5, 2.3, 5, 2.3, 4.4, 1.4, 2.8, 5, 5, 0.6, 1.3]
const silent = [0, 0, 3, 3, 0, 3, 1.1, 0, 0, 0, 1.5, 0, 3.1, 2.2, 0, 0, 4.3, 1.4, 0, 0, 0, 1, 1.5, 0.2, 2.6, 1.6, 1.4, 0, 1.6, 3.5, 0.3, 0, 1.4, 1, 0.4, 0, 0, 1.5, 0, 0, 0, 2.7, 0, 2.7, 0.6, 3.5, 2.2, 0, 0, 4.3, 1.9, 2.3]
const rows = [
  { name: 'Writing', alt: 'the first half hour', cells: fill({ 2: 1, 3: 1, 5: 1, 6: 0.6 }) },
  { name: 'Painting', alt: 'the first hour and a half, with a few repairs later', cells: list(paint) },
  { name: 'Voices', alt: 'from 7 to 37 minutes', cells: fill({ 1: 0.6, 2: 1, 7: 0.2 }) },
  { name: 'Music', alt: 'four minutes, about 25 minutes in', cells: fill({ 4: 0.14, 5: 0.7 }) },
  { name: 'Talking', alt: 'almost without a break from 33 minutes to the end', cells: list(talk) },
  { name: 'Action', alt: 'in short bursts through the whole evening', cells: list(silent) }
]
const done = [65, 87, 118, 147, 171, 203, 228, 260]
const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
</script>

<style scoped>
.pt { margin: 1.75rem 0; }
.pt figcaption { margin-bottom: 0.9rem; font-size: 0.9rem; line-height: 1.45; }
.pt-plot { padding-right: 0.75rem; }
.pt-row { display: flex; align-items: center; gap: 0.6rem; height: 1.9rem; }
.pt-name { flex: 0 0 4.6rem; font-size: 0.82rem; text-align: right; }
.pt-cells { flex: 1; display: grid; grid-template-columns: repeat(53, 1fr); gap: 1px; height: 1.25rem; min-width: 0; }
.pt-cells i { background: var(--color-primary); border-radius: 1px; }
.pt-dots { position: relative; flex: 1; height: 100%; min-width: 0; }
.pt-dots b, .pt-dots span { position: absolute; top: 50%; transform: translate(-50%, -50%); font-size: 0.75rem; white-space: nowrap; }
.pt-dots b { width: 1.35rem; height: 1.35rem; display: grid; place-items: center; border: 2px solid var(--color-primary); border-radius: 50%; background: var(--bg); }
.pt-axis { height: 1.4rem; opacity: 0.8; }
</style>
