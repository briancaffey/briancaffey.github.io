<template>
  <ol class="pf">
    <li v-for="(s, i) in steps" :key="s.title">
      <span class="pf-n" aria-hidden="true">{{ i + 1 }}</span>
      <div class="pf-body">
        <strong>{{ s.title }}</strong>
        <p>{{ s.text }}</p>
        <p class="pf-cost">
          {{ s.cost }}
        </p>
      </div>
    </li>
  </ol>
</template>

<script setup lang="ts">
const steps = [
  { title: 'Write', text: 'Every line of dialogue for all eight episodes, before any shot is made.', cost: 'Costs nothing to change' },
  { title: 'Lock the cast and the places', text: 'One approved picture of each character and each place. Every later picture is painted from these.', cost: 'About 13 seconds a picture' },
  { title: 'Record the voices', text: 'One sound file per line, checked by speech recognition. The length of the line sets the length of the shot.', cost: 'Seconds a line' },
  { title: 'Paint every shot', text: 'One still picture per shot: the frame the shot starts on. Mistakes are fixed here, while it is cheap.', cost: 'About 30 seconds a picture' },
  { title: 'Bring it to life', text: 'The video model gets the picture and the voice, and makes the character say the line.', cost: 'About 85 seconds a shot' },
  { title: 'Look, and send it back', text: 'A program looks for known faults, then I look at frames from the shot. If it is wrong, I change the instruction and go back to step 4 or 5.', cost: 'Seconds to look, minutes to redo' },
  { title: 'Cut', text: 'Trim, order, captions, music, sound effects. Then check the finished episode the same way.', cost: 'A minute or two an episode' }
]
</script>

<style scoped>
.pf { list-style: none; margin: 1.75rem 0; padding: 0; }
.pf li { position: relative; display: flex; gap: 0.9rem; margin: 0; padding: 0 0 1.1rem; }
.pf li:not(:last-child)::before { content: ''; position: absolute; left: 1.05rem; top: 2.2rem; bottom: 0; border-left: 2px solid var(--color-primary); opacity: 0.5; }
.pf-n { flex: 0 0 2.2rem; height: 2.2rem; display: grid; place-items: center; border: 2px solid var(--color-primary); border-radius: 50%; font-weight: 700; }
.pf-body { padding-top: 0.3rem; min-width: 0; }
.pf-body p { margin: 0.2rem 0 0; line-height: 1.5; }
.pf-body .pf-cost { font-size: 0.85rem; opacity: 0.8; }
</style>
