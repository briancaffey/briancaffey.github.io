<template>
  <figure class="pp-fig" role="group" aria-label="Who does what: Claude directs, Inference Club passes on each request, five models make the pieces, and the editor joins them">
    <div class="pp-box pp-wide">
      <strong>Claude, the director</strong>
      <span>Writes the script and the instructions, looks at everything that comes back, decides what to keep</span>
    </div>
    <div class="pp-arrow" aria-hidden="true">
      ↓ ↑
    </div>
    <div class="pp-box pp-wide">
      <strong>Inference Club, the front desk</strong>
      <span>One address for every model. Sends each request to the right computer and hands back the file</span>
    </div>
    <div class="pp-arrow" aria-hidden="true">
      ↓ ↑
    </div>
    <ul class="pp-models">
      <li v-for="m in models" :key="m.job" class="pp-box">
        <strong>{{ m.job }}</strong>
        <span>{{ m.what }}</span>
        <em>{{ m.model }}</em>
      </li>
    </ul>
    <div class="pp-arrow" aria-hidden="true">
      ↓
    </div>
    <div class="pp-box pp-wide">
      <strong>The editing table</strong>
      <span>A Python program Claude wrote: cuts, captions, camera shakes, sound effects and the final mix</span>
    </div>
  </figure>
</template>

<script setup lang="ts">
const models = [
  { job: 'Paint', what: 'words → picture', model: 'FLUX 3 Klein' },
  { job: 'Speak', what: 'words → voice', model: 'Magpie TTS' },
  { job: 'Animate', what: 'picture + voice → moving shot', model: 'LTX-2.5' },
  { job: 'Compose', what: 'words → music', model: 'ACE-Step 1.5' },
  { job: 'Listen', what: 'voice → words, to check it', model: 'Nemotron ASR' }
]
</script>

<style scoped>
.pp-fig { margin: 1.75rem 0; }
.pp-box { display: flex; flex-direction: column; gap: 0.2rem; padding: 0.8rem 0.9rem; border: 1px solid var(--color-primary); border-radius: 0.6rem; background: var(--bg-secondary); text-align: center; font-size: 0.9rem; line-height: 1.4; }
.pp-box strong { font-size: 1rem; }
.pp-box em { font-size: 0.8rem; opacity: 0.8; font-style: normal; }
.pp-wide { max-width: 34rem; margin: 0 auto; }
.pp-arrow { text-align: center; color: var(--color-primary); font-weight: 700; line-height: 2rem; }
.pp-models { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.6rem; list-style: none; margin: 0; padding: 0; }
.pp-models li { margin: 0; }
@media (max-width: 480px) {
  .pp-models li:last-child { grid-column: 1 / -1; }
}
</style>
