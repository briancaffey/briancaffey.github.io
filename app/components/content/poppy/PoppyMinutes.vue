<template>
  <figure class="pm">
    <figcaption>
      <strong>Minutes of computer time, by job</strong><br>
      363 minutes in all. It fits in 261 because two computers worked at once.
    </figcaption>
    <dl>
      <div v-for="r in rows" :key="r.name" :title="`${r.name}: ${r.min} minutes, ${r.n}`">
        <dt>{{ r.name }} <span>{{ r.n }}</span></dt>
        <dd><i :style="{ width: `${r.min / 168 * 82}%` }" /><b>{{ r.min }}</b></dd>
      </div>
    </dl>
  </figure>
</template>

<script setup lang="ts">
const rows = [
  { name: 'Talking shots', min: 168, n: '112 takes for 88 shots' },
  { name: 'Pictures of shots', min: 124, n: '157 pictures, waiting in line included' },
  { name: 'Action shots', min: 61, n: '39 takes for 31 shots' },
  { name: 'First character and place pictures', min: 7, n: '32 pictures' },
  { name: 'Music', min: 4, n: '14 pieces' }
]
</script>

<style scoped>
.pm { margin: 1.75rem 0; }
.pm figcaption { font-size: 0.9rem; line-height: 1.45; }
.pm dl { margin: 0.9rem 0 0; }
.pm dl > div { margin-bottom: 0.7rem; }
.pm dt { font-size: 0.9rem; font-weight: 600; }
.pm dt span { font-weight: 400; opacity: 0.8; font-size: 0.82rem; }
.pm dd { display: flex; align-items: center; gap: 0.5rem; margin: 0.2rem 0 0; }
.pm dd i { height: 0.9rem; min-width: 3px; background: var(--color-primary); border-radius: 0 4px 4px 0; }
.pm dd b { font-size: 0.85rem; }
</style>
