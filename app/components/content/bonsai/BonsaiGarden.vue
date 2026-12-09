<template>
  <div
    ref="frame"
    class="bonsai"
    :class="{ 'bonsai--full': full, 'bonsai--compact': compact, 'bonsai--narrow': narrow, 'bonsai--walk': s?.walk, 'bonsai--asking': asking, 'bonsai--zen': zen, 'bonsai--edge': nearEdge, 'bonsai--tour': step >= 0, 'bonsai--keys': s?.settings.keys }"
    :lang="lang === 'zh' ? 'zh-Hans' : lang"
    data-testid="bonsai"
    @pointerenter="inside = true"
    @pointerleave="inside = false; nearEdge = false"
    @pointermove="edge"
  >
    <div ref="stage" class="bonsai__stage" />

    <div v-if="!ready" class="bonsai__loading">
      <span class="bonsai__seal">盆</span>
      <span>{{ failed ? L.noWebgl : L.loading }}</span>
    </div>

    <template v-if="ready && s">
      <!-- The name of the tree in focus. It is also the door to everything known about it. -->
      <button v-if="focus" class="bonsai__title" :class="{ 'bonsai__title--open': notes }" :title="L.ui.notes" :aria-expanded="notes" data-testid="bonsai-title" @click="toggleNotes">
        <span class="bonsai__kanji">{{ allSpecies[focus.species].kanji }}</span>
        <strong data-testid="bonsai-name">{{ L.species[focus.species].name }}</strong>
        <i v-if="hintText && !notes" class="bonsai__dot" />
        <b class="bonsai__chev">{{ notes ? '▾' : '▸' }}</b>
      </button>

      <transition name="fade">
        <div v-if="notes && focus" class="panel bonsai__notes" data-testid="bonsai-notes">
          <p class="notes__sub">{{ allSpecies[focus.species].latin }} · {{ L.styles[focus.style].name }}{{ lang === 'en' ? ' ' + allStyles[focus.style].kanji : '' }}</p>
          <div class="meters__grid">
            <div v-for="m in meters" :key="m.label" class="meter" :title="m.title">
              <span class="meter__label">{{ m.label }}<b>{{ Math.round(m.value * 100) }}</b></span>
              <span class="meter__bar"><span class="meter__fill" :style="{ width: m.value * 100 + '%', background: m.color }" /></span>
            </div>
          </div>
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
          <!-- What the tree needs, and what has happened, newest last. -->
          <div class="feed" data-testid="bonsai-feed">
            <p v-if="hintText" class="feed__hint">{{ hintText }}</p>
            <ul><li v-for="e in recent" :key="e.id">{{ eventText(e) }}</li></ul>
            <p v-if="!recent.length && !hintText" class="feed__none">{{ L.ui.noEvents }}</p>
          </div>
        </div>
      </transition>

      <!-- One quiet line: what a click here will do, or what has just happened. -->
      <transition name="fade">
        <p v-if="lineText && step < 0" :key="lineText" class="bonsai__line" data-testid="bonsai-line">{{ lineText }}</p>
      </transition>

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
        <button class="icon" :title="L.ui.photo" data-testid="bonsai-photo" @click="photo">📷</button>
        <button class="icon" :class="{ 'icon--on': asking }" :title="L.ui.ask + ' — ' + L.ui.askTip" data-testid="bonsai-ask" @click="askMode">?</button>
        <button class="icon icon--zen" :title="L.ui.zenTip" data-testid="bonsai-zen" @click="setZen(true)">禅</button>
        <button class="icon icon--wide" :title="full ? L.ui.close : L.ui.fullscreen" data-testid="bonsai-fullscreen" @click="toggleFull">
          <span>{{ full ? '✕' : '⤢' }}</span><i>{{ full ? L.ui.close : L.ui.fullscreen }}</i>
        </button>
      </div>

      <!-- A diagram of the tree in focus: its structure, not its picture. -->
      <section v-if="branchView && focus && focus.where === 'table'" class="panel branch" :class="{ 'branch--aside': menu }">
        <h4>
          <span>{{ L.ui.branchView }}</span>
          <button v-if="zoom >= 0" class="branch__back" data-testid="bonsai-branch-whole" @click="zoom = -1">← {{ L.ui.wholeTree }}</button>
          <button class="x" @click="branchView = false">✕</button>
        </h4>
        <canvas
          ref="branchCanvas"
          width="640"
          height="720"
          data-testid="bonsai-branch"
          @pointermove="branchMove"
          @pointerleave="branchLeave"
          @click="branchClick"
        />
        <p class="branch__note">{{ branchNote }}</p>
      </section>

      <!-- Panels open at the bottom right, clear of the trees. -->
      <transition name="fade">
        <section v-if="menu === 'trees'" class="bonsai__pop bonsai__pop--wide panel">
          <h3>{{ L.ui.collection }} <small>{{ s.trees.length }} / {{ maxTrees }}</small></h3>
          <template v-for="group in groups" :key="group.where">
            <h4 v-if="group.list.length">{{ group.where === 'table' ? L.ui.onTable : L.ui.onShelf }}</h4>
            <ul class="trees">
              <li v-for="t in group.list" :key="t.id" class="tree" :class="{ 'tree--on': t.id === s.focus }">
                <button class="tree__pic" :title="L.ui.look" @click="game?.setFocus(t.id, true)">
                  <img v-if="portraits[t.id]" :src="portraits[t.id]" alt="">
                  <span v-else>{{ allSpecies[t.species].kanji.slice(0, 1) }}</span>
                  <b>{{ numberOf(t.id) }}</b>
                </button>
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
                    <button :title="L.ui.moveLeft" :disabled="t.slot === 0" @click="game?.shiftOnTable(t.id, -1)">◀</button>
                    <button :title="L.ui.moveRight" :disabled="t.slot >= s.onTable - 1" @click="game?.shiftOnTable(t.id, 1)">▶</button>
                    <button :title="L.ui.turn" @click="game?.rotate(t.id, -0.5)">↺</button>
                    <button :title="L.ui.turn" @click="game?.rotate(t.id, 0.5)">↻</button>
                  </template>
                  <button class="tree__move" :data-testid="'bonsai-move-' + t.where" @click="game?.moveTree(t.id, t.where === 'table' ? 'shelf' : 'table')">
                    {{ t.where === 'table' ? L.ui.toShelf : L.ui.toTable }}
                  </button>
                  <button :class="{ 'tree__open': detail === t.id }" :title="L.ui.details" :data-testid="'bonsai-info-' + t.id" @click="openDetail(t.id)">ⓘ</button>
                  <button :class="{ 'tree__sure': confirm === t.id }" :title="L.ui.giveAway" @click="giveAway(t.id)">{{ confirm === t.id ? L.ui.sure : '✕' }}</button>
                </div>
                <div v-if="detail === t.id && info" class="tree__info">
                  <p>{{ L.species[t.species].blurb }}</p>
                  <p><i>{{ L.styles[t.style].name }}: {{ L.styles[t.style].note }}</i></p>
                  <dl>
                    <div><dt>{{ L.ui.height }}</dt><dd>{{ fill(L.ui.cm, { n: info.height.toFixed(0) }) }}</dd></div>
                    <div><dt>{{ L.ui.spread }}</dt><dd>{{ fill(L.ui.cm, { n: info.spread.toFixed(0) }) }}</dd></div>
                    <div><dt>{{ L.ui.trunk }}</dt><dd>{{ fill(L.ui.cm, { n: info.girth.toFixed(1) }) }}</dd></div>
                    <div><dt>{{ L.ui.shoots }}</dt><dd>{{ info.shoots }}</dd></div>
                    <div><dt>{{ L.ui.leaves }}</dt><dd>{{ info.leaves }}</dd></div>
                    <div><dt>{{ L.ui.newGrowth }}</dt><dd>{{ info.young }}</dd></div>
                    <div><dt>{{ L.ui.deadwood }}</dt><dd>{{ info.deadwood }}</dd></div>
                    <div><dt>{{ L.ui.potShape }}</dt><dd>{{ L.shapes[info.shape] }}</dd></div>
                    <div><dt>{{ L.ui.balance }}</dt><dd>{{ t.tied ? L.ui.wiredIn : t.loose ? L.ui.leaning : L.ui.stable }}</dd></div>
                    <div><dt>{{ L.ui.weeds }}</dt><dd>{{ t.weeds }}</dd></div>
                    <div><dt>{{ L.ui.cuts }}</dt><dd>{{ t.cuts }}</dd></div>
                  </dl>
                  <p class="code" :title="L.ui.codeTip">
                    <span>{{ L.ui.code }}</span><code :data-testid="'bonsai-code-' + t.id">{{ codeOf(t, info.seed) }}</code>
                    <button @click="copy(codeOf(t, info.seed))">{{ copied === codeOf(t, info.seed) ? L.ui.copied : L.ui.copy }}</button>
                  </p>
                  <button class="btnb btnb--quiet" :data-testid="'bonsai-roots-' + t.id" @click="game?.setGlass(t.id, !t.glass)">{{ t.glass ? L.ui.hideRoots : L.ui.seeRoots }}</button>
                </div>
              </li>
            </ul>
          </template>

          <h3>{{ L.ui.grow }}</h3>
          <div class="pick">
            <button
              v-for="id in speciesOrder"
              :key="id"
              class="pick__card"
              :class="{ 'pick__card--on': id === speciesPick }"
              :data-testid="'bonsai-species-' + id"
              @click="choose(id)"
            >
              <img v-if="cards[id]" :src="cards[id]" alt="">
              <span v-else class="pick__wait">{{ allSpecies[id].kanji.slice(0, 1) }}</span>
              <em>{{ L.species[id].name }}</em>
            </button>
          </div>
          <div class="candidate">
            <div class="candidate__pic">
              <img v-if="candidate" :src="candidate" alt="" data-testid="bonsai-candidate">
              <span v-else class="pick__wait">{{ allSpecies[speciesPick].kanji.slice(0, 1) }}</span>
            </div>
            <div class="candidate__side">
              <strong>{{ L.species[speciesPick].name }}</strong>
              <span>{{ L.styles[candidateStyle].name }}{{ lang === 'en' ? ' · ' + allStyles[candidateStyle].kanji : '' }}</span>
              <label class="pop__label pop__label--stack">{{ L.ui.style }}
                <select v-model="stylePick" class="pop__select" @change="reroll(false)">
                  <option value="random">{{ L.ui.letDecide }}</option>
                  <option v-for="id in styleOrder" :key="id" :value="id">{{ L.styles[id].name }}{{ lang === 'en' ? ' · ' + allStyles[id].kanji : '' }}</option>
                </select>
              </label>
              <button class="btnb btnb--quiet" data-testid="bonsai-another" @click="reroll(true)">🎲 {{ L.ui.another }}</button>
              <button class="btnb" :disabled="s.trees.length >= maxTrees" data-testid="bonsai-new" @click="grow">✦ {{ L.ui.growThis }}</button>
            </div>
          </div>
          <!-- Every tree has a code, and a code always grows the same tree. -->
          <p class="code" :title="L.ui.codeTip">
            <span>{{ L.ui.code }}</span><code data-testid="bonsai-candidate-code">{{ candidateCode }}</code>
            <button @click="copy(candidateCode)">{{ copied === candidateCode ? L.ui.copied : L.ui.copy }}</button>
          </p>
          <form class="code code--in" @submit.prevent="growFromCode">
            <span>{{ L.ui.fromCode }}</span>
            <input v-model="codeText" class="code__field" :class="{ 'code__field--bad': codeBad }" :placeholder="L.ui.codeHint" spellcheck="false" autocapitalize="off" autocomplete="off" data-testid="bonsai-code-input" @input="codeBad = false">
            <button type="submit" :disabled="!codeText.trim() || s.trees.length >= maxTrees" data-testid="bonsai-code-grow">✦</button>
          </form>
          <p class="pop__tip">{{ codeBad ? L.ui.badCode : L.ui.codeTip }}</p>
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
          <div class="pop__label">{{ L.ui.tableWood }}
            <div class="seg">
              <button v-for="w in woods" :key="w" :class="{ 'seg--on': s.settings.tableWood === w }" :data-testid="'bonsai-wood-' + w" @click="game?.setSettings({ tableWood: w })">{{ L.woods[w] }}</button>
            </div>
          </div>
          <div class="pop__label">{{ L.ui.snap }}
            <div class="seg">
              <button :class="{ 'seg--on': s.settings.snap === 0 }" @click="game?.setSettings({ snap: 0 })">{{ L.ui.snapOff }}</button>
              <button :class="{ 'seg--on': s.settings.snap === 1 }" @click="game?.setSettings({ snap: 1 })">{{ L.ui.snapSmall }}</button>
              <button :class="{ 'seg--on': s.settings.snap === 2 }" data-testid="bonsai-snap-wide" @click="game?.setSettings({ snap: 2 })">{{ L.ui.snapWide }}</button>
            </div>
          </div>
          <label class="pop__check" :title="L.ui.pruneGuideTip"><input type="checkbox" :checked="s.settings.guide" @change="game?.setSettings({ guide: checked($event) })"> {{ L.ui.pruneGuide }}</label>
          <p v-if="s.settings.guide" class="pop__tip">{{ L.ui.pruneGuideTip }}</p>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.waterAnim" @change="game?.setSettings({ waterAnim: checked($event) })"> {{ L.ui.waterAnim }}</label>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.waterSound" @change="game?.setSettings({ waterSound: checked($event) })"> {{ L.ui.waterSound }}</label>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.showCan" @change="game?.setSettings({ showCan: checked($event) })"> {{ L.ui.showCan }}</label>
          <label class="pop__check"><input type="checkbox" :checked="s.settings.keys" @change="game?.setSettings({ keys: checked($event) })"> {{ L.ui.showKeys }}</label>
          <label class="pop__label">{{ L.ui.volume }}
            <input v-model.number="volume" type="range" min="0" max="1" step="0.01" @input="game?.audio.setSfxVolume(volume)">
          </label>
          <p class="pop__tip">{{ s.kept ? L.ui.savedKept : L.ui.saved }} · {{ fill(L.ui.version, { v: version }) }}</p>
          <button class="btnb btnb--quiet" :class="{ 'btnb--sure': sureOver }" :title="L.ui.startOverTip" data-testid="bonsai-startover" @click="startOver">{{ sureOver ? L.ui.startOverSure : L.ui.startOver }}</button>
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
          <article v-for="r in rows" :key="r.t.id" class="stat" :class="{ 'stat--on': r.t.id === s.focus }" @click="game?.setFocus(r.t.id, false)">
            <header>
              <strong>{{ L.species[r.t.species].name }}</strong>
              <span>{{ r.t.where === 'table' ? L.ui.onTable : L.ui.onShelf }}</span>
            </header>
            <div class="stat__grid">
              <div>
                <label>{{ L.ui.soil }}<b>{{ pct(r.t.moisture) }}</b></label>
                <span class="mini"><i :style="{ width: Math.min(1, r.t.moisture) * 100 + '%', background: '#78b4d6' }" /></span>
                <small>{{ fill(L.ui.driesIn, { n: r.t.dryIn.toFixed(0) }) }}</small>
              </div>
              <div>
                <label>{{ L.ui.food }}<b>{{ pct(r.t.nutrients) }}</b></label>
                <span class="mini"><i :style="{ width: Math.min(1, r.t.nutrients) * 100 + '%', background: r.t.nutrients > 1.15 ? '#d06a4c' : '#c9a45c' }" /></span>
              </div>
              <div>
                <label>{{ L.ui.health }}<b>{{ pct(r.t.health) }}</b></label>
                <span class="mini"><i :style="{ width: r.t.health * 100 + '%', background: '#86b85e' }" /></span>
              </div>
              <div>
                <label>{{ L.ui.pot }}<b>{{ pct(r.t.fill) }}</b></label>
                <span class="mini"><i :style="{ width: Math.min(1, r.t.fill) * 100 + '%', background: '#d08a5c' }" /></span>
              </div>
            </div>
            <div v-if="r.o" class="stat__year">
              <span v-for="(v, i) in r.o.seasons" :key="i" class="pill" :class="'pill--' + v">
                <i>{{ L.seasons[seasons[i] as Season] }}</i>{{ L.verdict[v] }}
              </span>
            </div>
            <small v-if="r.o" class="stat__note">{{ fill(L.ui.perYear, { w: r.o.waterings, f: r.o.feedings }) }}</small>
          </article>
          <p class="pop__tip">{{ L.ui.statsNote }} {{ scheduleText }}</p>
        </section>
      </transition>

      <transition name="fade">
        <section v-if="menu === 'photos'" class="bonsai__pop bonsai__pop--wide panel" data-testid="bonsai-photos">
          <h3>{{ L.ui.photoBook }} <small>{{ photos.length }}</small></h3>
          <p v-if="!photos.length" class="pop__tip">{{ L.ui.noPhotos }}</p>
          <div class="album">
            <figure v-for="p in photos" :key="p.id" :class="{ 'album--hung': p.id === s.wallPhoto }">
              <img :src="p.url" alt="">
              <figcaption>
                <span>{{ fill(L.ui.day, { n: p.day + 1 }) }}{{ p.id === s.wallPhoto ? ' · ' + L.ui.hung : '' }}</span>
                <span class="album__acts">
                  <button :data-testid="'bonsai-hang'" @click="game?.hangPhoto(p.id === s.wallPhoto ? -1 : p.id)">{{ p.id === s.wallPhoto ? L.ui.takeDown : L.ui.hang }}</button>
                  <button @click="download(p)">{{ L.ui.download }}</button>
                  <button @click="removePhoto(p.id)">{{ L.ui.remove }}</button>
                </span>
              </figcaption>
            </figure>
          </div>
        </section>
      </transition>

      <transition name="fade">
        <section v-if="menu === 'guide'" class="bonsai__pop bonsai__pop--wide bonsai__guide panel">
          <button class="btnb" data-testid="bonsai-tour-again" @click="startTour(1)">❖ {{ L.ui.tour }}</button>
          <h3>{{ L.guideTitle }}</h3>
          <template v-for="sec in L.guide" :key="sec.h">
            <h4>{{ sec.h }}</h4>
            <ul><li v-for="it in sec.items" :key="it">{{ it }}</li></ul>
          </template>
          <h4>{{ L.ui.keys }}</h4>
          <dl class="keys">
            <div v-for="k in L.keys" :key="k[0]"><dt>{{ k[0] }}</dt><dd>{{ k[1] }}</dd></div>
          </dl>
        </section>
      </transition>

      <!-- One chip a tree: the number is its key. -->
      <nav class="strip">
        <button
          v-for="(t, i) in ordered"
          :key="t.id"
          class="strip__b"
          :class="{ 'strip__b--on': t.id === s.focus, 'strip__b--shelf': t.where === 'shelf' }"
          :title="L.species[t.species].name"
          @click="game?.setFocus(t.id, true)"
        ><b>{{ i + 1 }}</b>{{ allSpecies[t.species].kanji.slice(0, 1) }}</button>
      </nav>

      <!-- One bar, flush with the bottom edge. In a narrow frame the views and
           the tools leave it and stand up the two sides instead. -->
      <div class="bonsai__bar">
        <nav class="dock views" :aria-label="L.ui.table">
          <button class="dock__b" :title="L.ui.table" @click="lookAt('table')"><span>▭</span>{{ L.ui.table }}<kbd>A</kbd></button>
          <button class="dock__b" :title="L.ui.shelf" data-testid="bonsai-shelf" @click="lookAt('shelf')"><span>☰</span>{{ L.ui.shelf }}<kbd>S</kbd></button>
          <button class="dock__b" :title="L.ui.garden" @click="lookAt('garden')"><span>🎋</span>{{ L.ui.garden }}<kbd>D</kbd></button>
          <button class="dock__b" :class="{ 'dock__b--on': s.walk }" :title="L.ui.walkTip" data-testid="bonsai-walk" @click="game?.setWalk(!s.walk)"><span>🚶</span>{{ L.ui.walk }}<kbd>V</kbd></button>
        </nav>

        <nav class="dock tools" :aria-label="L.ui.tools">
          <button
            v-for="(id, i) in toolOrder"
            :key="id"
            class="dock__b"
            :class="{ 'dock__b--on': s.settings.tool === id }"
            :title="L.tools[id].use"
            :data-testid="'bonsai-tool-' + id"
            @click="game?.setTool(id)"
          >
            <!-- eslint-disable-next-line vue/no-v-html -- fixed drawings defined in this file -->
            <span class="glyph" v-html="toolGlyph[id]" />{{ L.tools[id].name }}<kbd>{{ toolKeys[i] }}</kbd>
          </button>
          <button class="dock__b" :class="{ 'dock__b--on': branchView }" :title="L.ui.branchView" data-testid="bonsai-branch-toggle" @click="branchView = !branchView"><span>𐂷</span>{{ L.ui.branchView }}<kbd>B</kbd></button>
        </nav>

        <nav class="dock acts">
          <button class="dock__b" :disabled="!focus" :title="L.ui.doWater" data-testid="bonsai-water" @click="game?.water()"><span>💧</span>{{ L.ui.doWater }}</button>
          <button class="dock__b" :disabled="!focus" :title="L.ui.feed" @click="game?.feed()"><span>🌰</span>{{ L.ui.feed }}</button>
          <button class="dock__b" :disabled="!s.clippings" :title="L.ui.sweep" data-testid="bonsai-sweep" @click="game?.sweep()"><span>🧺</span>{{ L.ui.sweep }}<b v-if="s.clippings">{{ s.clippings }}</b></button>
          <button class="dock__b" :disabled="!s.canUndo" :title="L.ui.undo" data-testid="bonsai-undo" @click="game?.undo()"><span>↶</span>{{ L.ui.undo }}<kbd>Z</kbd></button>
        </nav>

        <nav class="dock tabs">
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'trees' }" :title="L.ui.trees" data-testid="bonsai-tree" @click="toggle('trees')"><span>🌱</span>{{ L.ui.trees }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'care' }" :title="L.ui.care" data-testid="bonsai-care" @click="toggle('care')"><span>☀</span>{{ L.ui.care }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'stats' }" :title="L.ui.stats" data-testid="bonsai-stats-tab" @click="toggle('stats')"><span>▤</span>{{ L.ui.stats }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'photos' }" :title="L.ui.photos" data-testid="bonsai-photos-tab" @click="toggle('photos')"><span>🖼</span>{{ L.ui.photos }}</button>
          <button class="dock__b" :class="{ 'dock__b--on': menu === 'guide' }" :title="L.ui.guide" data-testid="bonsai-guide-tab" @click="toggle('guide')"><span>📖</span>{{ L.ui.guide }}</button>
        </nav>
      </div>

      <!-- On foot: how to move, and a pad for fingers. -->
      <template v-if="s.walk">
        <p class="panel walk__help">{{ narrow ? L.ui.walkTouch : L.ui.walkHelp }}</p>
        <div class="walk__pad" data-testid="bonsai-pad">
          <button v-for="d in pad" :key="d.k" :class="'pad pad--' + d.k" :aria-label="d.k" @pointerdown.prevent="press(d.k, true)" @pointerup="press(d.k, false)" @pointerleave="press(d.k, false)" @pointercancel="press(d.k, false)">{{ d.glyph }}</button>
        </div>
      </template>

      <!-- The tour: one card at a time, and a ring round whatever it is talking about. -->
      <div v-if="ring" class="tour__ring" :style="ring" />
      <transition name="rise">
        <article v-if="step >= 0" :key="step" class="tour" :class="{ 'tour--first': step === 0 }" data-testid="bonsai-tour">
          <span class="tour__seal">{{ tourSeal }}</span>
          <div class="tour__body">
            <h3>{{ tourCard.t }}</h3>
            <p>{{ tourCard.b }}</p>
            <p v-if="step === lastStep" class="tour__again">{{ L.ui.tourAgain }}</p>
          </div>
          <footer v-if="step === 0">
            <button class="tour__quiet" data-testid="bonsai-tour-no" @click="endTour">{{ L.ui.tourNo }}</button>
            <button class="tour__go" data-testid="bonsai-tour-yes" @click="goStep(1)">{{ L.ui.tourYes }} →</button>
          </footer>
          <footer v-else>
            <button class="tour__quiet" @click="endTour">{{ L.ui.tourSkip }}</button>
            <span class="tour__dots"><i v-for="n in lastStep" :key="n" :class="{ 'tour__dot--on': n === step }" /></span>
            <button v-if="step > 1" class="tour__quiet" @click="goStep(step - 1)">← {{ L.ui.tourBack }}</button>
            <button class="tour__go" data-testid="bonsai-tour-next" @click="step === lastStep ? endTour() : goStep(step + 1)">{{ step === lastStep ? L.ui.tourBegin : L.ui.tourNext + ' →' }}</button>
          </footer>
        </article>
      </transition>

      <!-- Zen: nothing on the screen but the room. The way back waits at the edge. -->
      <template v-if="zen">
        <transition name="fade"><p v-if="zenNote" class="zen__note">{{ L.ui.zenHint }}</p></transition>
        <button class="zen__back" :title="L.ui.zenBack" data-testid="bonsai-zen-back" @click="setZen(false)"><span>禅</span>{{ L.ui.zenBack }}</button>
      </template>

      <!-- What the thing the player asked about is. -->
      <transition name="fade">
        <div v-if="thing" class="about" data-testid="bonsai-about" @click.self="game?.closeAbout()">
          <article class="panel about__card">
            <button class="x about__x" :title="L.ui.close" @click="game?.closeAbout()">✕</button>
            <span v-if="thing.native" class="about__native">{{ thing.native }}</span>
            <h3>{{ thing.name }}</h3>
            <p>{{ thing.text }}</p>
          </article>
        </div>
      </transition>
    </template>
  </div>
</template>

<script setup lang="ts">
import { SPECIES, STYLES, SPECIES_ORDER, STYLE_ORDER, SEASONS, type SpeciesId, type StyleId, type Season } from '~/lib/bonsai/species'
import { STRINGS, LANGS, fill, type Lang } from '~/lib/bonsai/i18n'
import type { BonsaiGame, GameState, TreeInfo, Event as FeedEvent } from '~/lib/bonsai/game'
import type { Outlook } from '~/lib/bonsai/care'
import type { ToolId, TableWood } from '~/lib/bonsai/store'
import { THINGS, type Thing } from '~/lib/bonsai/things'
import { treeCode, parseCode, newSeed } from '~/lib/bonsai/code'

type Menu = '' | 'trees' | 'care' | 'stats' | 'photos' | 'guide'
interface Shot { id: number, day: number, url: string, blob: Blob }

const frame = ref<HTMLElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const branchCanvas = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
const failed = ref(false)
const full = ref(false)
const compact = ref(false)
const narrow = ref(false)
const notes = ref(false)
const zen = ref(false)
const zenNote = ref(false)
const nearEdge = ref(false)
const step = ref(-1)
const ring = ref<Record<string, string> | null>(null)
const codeText = ref('')
const codeBad = ref(false)
const copied = ref('')
const sureOver = ref(false)
const toast = ref('')
const asking = ref(false)
const inside = ref(false)
const menu = ref<Menu>('')
const lang = ref<Lang>('en')
const speciesPick = ref<SpeciesId>('maple')
const stylePick = ref<StyleId | 'random'>('random')
const seedPick = ref(newSeed())
const candidate = ref('')
const candidateStyle = ref<StyleId>('moyogi')
const cards = ref<Partial<Record<SpeciesId, string>>>({})
const portraits = ref<Record<number, string>>({})
const scope = ref<'table' | 'all'>('all')
const confirm = ref(-1)
const detail = ref(-1)
const info = ref<ReturnType<BonsaiGame['info']>>(null)
const branchView = ref(false)
const photos = ref<Shot[]>([])
const volume = ref(0.8)
const s = ref<GameState | null>(null)
const outlooks = ref<Record<number, Outlook>>({})
// Not reactive: Vue must not wrap the scene graph in proxies.
let game: BonsaiGame | null = null
let outlookAt = 0
let version = '1.0'

const allSpecies = SPECIES
const allStyles = STYLES
const speciesOrder = SPECIES_ORDER
const styleOrder = STYLE_ORDER
const seasons = SEASONS
const langs = LANGS
const maxTrees = 9
const speeds = [0, 1, 5, 20, 60]
const woods: TableWood[] = ['walnut', 'keyaki', 'cedar', 'ebony']
const toolOrder: ToolId[] = ['shears', 'cutter', 'saw', 'tweezers', 'wire', 'knife']
const toolKeys = ['Q', 'W', 'E', 'R', 'T', 'Y']
const pad = [{ k: 'up', glyph: '▲' }, { k: 'left', glyph: '◀' }, { k: 'down', glyph: '▼' }, { k: 'right', glyph: '▶' }] as const
// Small line drawings of each tool, so the bar reads at a glance.
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const toolGlyph: Record<ToolId, string> = {
  shears: svg('<path d="M12 3l-2 9M12 3l2 9"/><ellipse cx="8.5" cy="17" rx="2.6" ry="4"/><ellipse cx="15.5" cy="17" rx="2.6" ry="4"/>'),
  cutter: svg('<path d="M9 3c-1 3 0 5 3 6c3-1 4-3 3-6M12 9l-4 12M12 9l4 12"/>'),
  saw: svg('<path d="M4 15l12-11l2 2l-11 12z"/><path d="M5 16l-2 5l5-2M9 7l1.5 1.5M11.5 5l1.5 1.5"/>'),
  tweezers: svg('<path d="M12 3l-3 14l3 4l3-4z"/><path d="M12 3v10"/>'),
  wire: svg('<path d="M5 19c0-6 3-7 5-7s2-3 0-3s-2 3 1 3s6-2 8-7"/>'),
  knife: svg('<path d="M5 20l5-5M10 15l9-11c1 4-1 9-6 13z"/><path d="M4 21l2-2"/>')
}

const L = computed(() => STRINGS[lang.value])
const focus = computed<TreeInfo | null>(() => s.value?.trees.find(t => t.id === s.value?.focus) ?? null)
/** The table from left to right, then the shelf: the order the number keys use. */
const ordered = computed(() => {
  const all = s.value?.trees ?? []
  return [...all.filter(t => t.where === 'table').sort((a, b) => a.slot - b.slot), ...all.filter(t => t.where === 'shelf').sort((a, b) => a.slot - b.slot)]
})
const groups = computed(() => (['table', 'shelf'] as const).map(where => ({ where, list: ordered.value.filter(t => t.where === where) })))
const numberOf = (id: number) => ordered.value.findIndex(t => t.id === id) + 1
const pct = (v: number) => Math.round(v * 100) + '%'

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

const named = (args?: Record<string, string | number>) => {
  const out = { ...args }
  const t = L.value
  if (typeof out.species === 'string') { out.species = t.species[out.species as SpeciesId]?.name ?? out.species }
  if (typeof out.season === 'string') { out.season = t.seasons[out.season as Season] ?? out.season }
  return out
}
const eventText = (e: FeedEvent) => fill(L.value.event[e.key as keyof typeof L.value.event] ?? e.key, named(e.args))
const recent = computed(() => (s.value?.events ?? []).slice(-4))
const hintText = computed(() => {
  const v = s.value
  if (!v) { return '' }
  if (!v.trees.some(x => x.where === 'table')) { return L.value.ui.empty }
  return v.hint ? fill(L.value.hint[v.hint.key as keyof typeof L.value.hint] ?? '', named(v.hint.args)) : ''
})
/** One line about whatever the pointer is over. */
const hoverText = computed(() => {
  const h = s.value?.hover
  if (!h) { return '' }
  const t = L.value.hover
  if (h.kind === 'cut') {
    if (h.look) { return t.look }
    const tool = s.value?.settings.tool
    if (tool === 'wire') { return t.bend }
    if (tool === 'knife') { return h.ok ? fill(t.jin, { pct: Math.round(h.share * 100) }) : t.cutNo }
    if (h.saw > 0) { return fill(t.saw, { pct: Math.round(h.saw * 100) }) }
    if (!h.ok) { return t.cutNo }
    return h.share >= 0.01 ? fill(t.cut, { pct: Math.round(h.share * 100) }) : ''
  }
  if (h.kind === 'tool') { return fill(t.tool, { tool: L.value.tools[h.tool].name }) }
  return t[h.kind]
})

/** The one line at the foot of the picture: how to ask, what a click will do, or what has just happened. */
const lineText = computed(() => asking.value ? L.value.ui.askOn : hoverText.value || toast.value)

const candidateCode = computed(() => treeCode({ species: speciesPick.value, style: candidateStyle.value, seed: seedPick.value }))
const codeOf = (t: TreeInfo, seed: number) => treeCode({ species: t.species, style: t.style, seed })

async function copy (text: string) {
  try { await navigator.clipboard.writeText(text); copied.value = text; window.setTimeout(() => { if (copied.value === text) { copied.value = '' } }, 1600) } catch { /* the code is on the screen to be read */ }
}

function growFromCode () {
  const spec = parseCode(codeText.value)
  if (!spec || !game) { codeBad.value = true; return }
  game.audio.start(); game.audio.click()
  if (game.addTree(spec)) { codeText.value = '' }
}

function startOver () {
  if (!sureOver.value) { sureOver.value = true; window.setTimeout(() => { sureOver.value = false }, 4000); return }
  sureOver.value = false
  portraits.value = {}
  for (const k of Object.keys(stamps)) { stamps[+k] = '' }
  game?.startOver()
  menu.value = ''
}

function toggleNotes () {
  notes.value = !notes.value
  try { localStorage.setItem('bonsai-notes', notes.value ? '1' : '0') } catch { /* not remembered */ }
}

// ------------------------------------------------------------ zen

let zenTimer = 0
function setZen (on: boolean) {
  zen.value = on
  window.clearTimeout(zenTimer)
  zenNote.value = on
  if (on) { menu.value = ''; branchView.value = false; notes.value = false; zenTimer = window.setTimeout(() => { zenNote.value = false }, 4200) }
}
/** In zen the way back shows itself when the pointer comes near an edge of the frame. */
function edge (e: PointerEvent) {
  if (!zen.value || !frame.value) { return }
  const r = frame.value.getBoundingClientRect()
  const m = 70
  nearEdge.value = e.clientX - r.left < m || r.right - e.clientX < m || e.clientY - r.top < m || r.bottom - e.clientY < m
}

// ------------------------------------------------------------ the tour

/** What each card of the tour shows: where the camera goes, and what on the screen it is about. */
const tourPlan: Array<{ seal: string, go?: (g: BonsaiGame) => void, at?: string }> = [
  { seal: '盆' },
  { seal: '間', go: g => g.debug.fly(0.62, 1.27, 7.4, [-0.9, 1.15, -1.7]) },
  { seal: '庭', go: g => g.viewGarden() },
  { seal: '棚', go: g => g.viewShelf() },
  { seal: '樹', go: (g) => { g.frameAll(true); const mid = ordered.value.filter(t => t.where === 'table')[1] ?? ordered.value[0]; if (mid) { g.setFocus(mid.id, true) } }, at: '.bonsai__title' },
  { seal: '鋏', go: g => g.debug.fly(0.2, 0.95, 1.5, [0, 0.03, 0.95]), at: '.tools' },
  { seal: '技', go: g => g.debug.fly(-0.35, 1.0, 1.6, [0.1, 0.03, 0.95]), at: '.tools' },
  { seal: '切', go: g => g.present(true), at: '[data-testid=bonsai-undo]' },
  { seal: '水', go: g => g.debug.fly(-0.6, 0.95, 2.0, [-1.4, 0.12, 0.8]), at: '.acts' },
  { seal: '他', go: g => g.frameAll(true), at: '.tabs' },
  { seal: '歩', go: g => g.debug.fly(-1.25, 1.3, 6.0, [-2.6, 1.0, -0.4]), at: '.views' },
  { seal: '禅', go: g => g.frameAll(true), at: '[data-testid=bonsai-zen]' },
  { seal: '始', go: g => g.present(true) }
]
const lastStep = tourPlan.length - 1
const tourSeal = computed(() => tourPlan[step.value]?.seal ?? '')
const tourCard = computed(() => {
  const c = L.value.tour[step.value] ?? { t: '', b: '' }
  return { t: c.t, b: fill(c.b, named({ species: focus.value?.species ?? 'pine' })) }
})

function placeRing () {
  const sel = tourPlan[step.value]?.at
  const el = sel && frame.value ? frame.value.querySelector(sel) as HTMLElement | null : null
  if (!el || !frame.value || !el.offsetParent) { ring.value = null; return }
  const a = el.getBoundingClientRect(); const b = frame.value.getBoundingClientRect()
  ring.value = { left: a.left - b.left - 5 + 'px', top: a.top - b.top - 5 + 'px', width: a.width + 10 + 'px', height: a.height + 10 + 'px' }
}

function goStep (n: number) {
  if (!game) { return }
  step.value = n
  menu.value = ''; branchView.value = false; notes.value = false; asking.value = false
  if (s.value?.walk) { game.setWalk(false) }
  game.audio.start()
  if (n > 0) { game.audio.click() }
  tourPlan[n]?.go?.(game)
  nextTick(placeRing)
}
function startTour (from = 0) {
  if (zen.value) { setZen(false) }
  goStep(from)
}
function endTour () {
  const was = step.value
  step.value = -1
  ring.value = null
  try { localStorage.setItem('bonsai-tour', '1') } catch { /* it will be offered again */ }
  if (was > 0 && was < lastStep) { game?.present(true) }
}

/** The entry for whatever was asked about. A tree answers with its species. */
const thing = computed<Thing | null>(() => {
  const key = s.value?.about
  if (!key) { return null }
  if (key.startsWith('species:')) {
    const id = key.slice(8) as SpeciesId
    const sp = L.value.species[id]
    return sp ? { name: sp.name, native: allSpecies[id].kanji, text: sp.blurb } : null
  }
  return THINGS[lang.value][key] ?? THINGS.en[key] ?? { name: key, text: '' }
})

function askMode () {
  if (!game) { return }
  asking.value = !asking.value
  game.askNext = asking.value
}

// Walking: the keys and the pad both hold a direction down.
const held = { up: false, down: false, left: false, right: false }
function press (k: keyof typeof held, on: boolean) {
  held[k] = on
  game?.setMove((held.up ? 1 : 0) - (held.down ? 1 : 0), (held.right ? 1 : 0) - (held.left ? 1 : 0))
}
const walkKey: Record<string, keyof typeof held> = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' }

const rows = computed(() => ordered.value.filter(t => scope.value === 'all' || t.where === 'table').map(t => ({ t, o: outlooks.value[t.id] })))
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
  if (menu.value === 'photos') { void loadPhotos() }
  if (menu.value === 'trees') { fillCards(); reroll(false); refreshPortraits() }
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

// ------------------------------------------------------------ choosing a tree

/** A picture for each species, drawn once, a tree at a time. */
function fillCards () {
  if (!game) { return }
  speciesOrder.forEach((id, i) => {
    if (cards.value[id]) { return }
    const seed = 4200 + i * 97
    void game?.preview(id, game.styleFor(id, 'random', seed), seed).then((url) => { cards.value = { ...cards.value, [id]: url } })
  })
}

function choose (id: SpeciesId) {
  speciesPick.value = id
  reroll(true)
}

/** Show a tree that could be grown: a new seed, or the same seed in another style. */
function reroll (fresh: boolean) {
  if (!game) { return }
  if (fresh) { seedPick.value = newSeed() }
  const species = speciesPick.value; const seed = seedPick.value
  const style = game.styleFor(species, stylePick.value, seed)
  candidateStyle.value = style
  candidate.value = ''
  void game.preview(species, style, seed).then((url) => {
    if (species === speciesPick.value && seed === seedPick.value) { candidate.value = url }
  })
}

function grow () {
  if (!game) { return }
  game.audio.start(); game.audio.click()
  if (game.addTree({ species: speciesPick.value, style: candidateStyle.value, seed: seedPick.value })) { reroll(true) }
}

const stamps: Record<number, string> = {}
/** Redraw the picture of any tree in the collection that has changed. */
function refreshPortraits () {
  if (!game || menu.value !== 'trees') { return }
  for (const t of s.value?.trees ?? []) {
    if (stamps[t.id] === t.stamp) { continue }
    stamps[t.id] = t.stamp
    void game.portrait(t.id, t.stamp).then((url) => { if (url) { portraits.value = { ...portraits.value, [t.id]: url } } })
  }
}

function openDetail (id: number) {
  detail.value = detail.value === id ? -1 : id
  info.value = detail.value >= 0 && game ? game.info(id) : null
}

function giveAway (id: number) {
  if (confirm.value !== id) { confirm.value = id; return }
  confirm.value = -1
  game?.removeTree(id)
}

function lookAt (v: 'table' | 'shelf' | 'garden') {
  if (s.value?.walk) { game?.setWalk(false) }
  if (v === 'table') { game?.frameAll(true) } else if (v === 'shelf') { game?.viewShelf() } else { game?.viewGarden() }
}

// ------------------------------------------------------------ photographs

async function loadPhotos () {
  const { listPhotos } = await import('~/lib/bonsai/store')
  const list = await listPhotos()
  for (const p of photos.value) { URL.revokeObjectURL(p.url) }
  photos.value = list.reverse().map(p => ({ id: p.id, day: p.day, blob: p.blob, url: URL.createObjectURL(p.blob) }))
}

async function photo () {
  if (!game) { return }
  await game.takePhoto()
  if (menu.value === 'photos') { await loadPhotos() }
}

function download (p: Shot) {
  const a = document.createElement('a')
  a.href = p.url
  a.download = `bonsai-day-${p.day + 1}.jpg`
  a.click()
}

async function removePhoto (id: number) {
  const { deletePhoto } = await import('~/lib/bonsai/store')
  if (s.value?.wallPhoto === id) { await game?.hangPhoto(-1) }
  await deletePhoto(id)
  await loadPhotos()
}

// ------------------------------------------------------------ the branch view

/** One segment of the diagram: eight numbers, as the game hands them over. */
const N = 8
let all: Float64Array = new Float64Array(0)
let part: Float64Array = new Float64Array(0)
let fit = { s: 1, ox: 0, oy: 0 }
/** The limb the view is zoomed in on, by the id of its first node; -1 for the whole tree. */
const zoom = ref(-1)
const branchNote = ref('')
let aimAt: { node: number, limb: number, t: number, base: boolean } | null = null
let lit = new Set<number>()
let litFor = -2
let branchTimer = 0

function bounds (d: Float64Array) {
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity
  for (let i = 0; i < d.length; i += N) {
    x0 = Math.min(x0, d[i] as number, d[i + 2] as number); x1 = Math.max(x1, d[i] as number, d[i + 2] as number)
    y0 = Math.min(y0, d[i + 1] as number, d[i + 3] as number); y1 = Math.max(y1, d[i + 1] as number, d[i + 3] as number)
  }
  return { x0, x1, y0, y1 }
}

function drawBranches () {
  const c = branchCanvas.value
  const f = focus.value
  if (!c || !game || !f) { return }
  all = game.diagram(f.id)
  part = zoom.value >= 0 ? game.diagram(f.id, zoom.value) : all
  // The limb in view may have been cut away, or grown over: go back to the whole tree.
  if (zoom.value >= 0 && !part.length) { zoom.value = -1; part = all }
  const ctx = c.getContext('2d') as CanvasRenderingContext2D
  const W = c.width; const H = c.height
  ctx.clearRect(0, 0, W, H)
  if (!part.length) { return }
  const b = bounds(part)
  const pad = 46
  const sc = Math.min((W - pad * 2) / Math.max(0.02, b.x1 - b.x0), (H - pad * 2) / Math.max(0.02, b.y1 - b.y0))
  fit = { s: sc, ox: W / 2 - (b.x0 + b.x1) / 2 * sc, oy: H / 2 + (b.y0 + b.y1) / 2 * sc }
  const X = (v: number) => fit.ox + v * sc; const Y = (v: number) => fit.oy - v * sc

  // What would come away at the place the pointer is on.
  const want = aimAt ? (zoom.value < 0 && aimAt.limb >= 0 ? game.limbOf(f.id, aimAt.node) : aimAt.node) : -1
  if (want !== litFor) {
    litFor = want
    lit = new Set()
    if (want >= 0) { const sub = game.diagram(f.id, want); for (let i = 0; i < sub.length; i += N) { lit.add(sub[i + 6] as number) } }
  }

  ctx.lineCap = 'round'
  for (let i = 0; i < part.length; i += N) {
    const flags = part[i + 5] as number
    const on = lit.has(part[i + 6] as number)
    ctx.strokeStyle = on ? '#ff7a45' : flags & 2 ? 'rgba(190,190,196,0.8)' : flags & 4 ? '#7cc8ff' : '#f3ead8'
    ctx.lineWidth = Math.max(1.6, Math.min(26, (part[i + 4] as number) * 2 * sc))
    ctx.beginPath(); ctx.moveTo(X(part[i] as number), Y(part[i + 1] as number)); ctx.lineTo(X(part[i + 2] as number), Y(part[i + 3] as number)); ctx.stroke()
  }
  // Foliage as dots, forks as rings: the places a cut can snap to.
  for (let i = 0; i < part.length; i += N) {
    const flags = part[i + 5] as number
    if (flags & 1) {
      ctx.fillStyle = lit.has(part[i + 6] as number) ? '#ffb48a' : '#86b85e'
      ctx.beginPath(); ctx.arc(X(part[i + 2] as number), Y(part[i + 3] as number), 3.2, 0, Math.PI * 2); ctx.fill()
    }
    if (flags & 8 && zoom.value >= 0) {
      ctx.strokeStyle = 'rgba(255,217,160,0.55)'; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(X(part[i] as number), Y(part[i + 1] as number), 5, 0, Math.PI * 2); ctx.stroke()
    }
  }
  // Where the cut would fall.
  if (aimAt && zoom.value >= 0) {
    for (let i = 0; i < part.length; i += N) {
      if (part[i + 6] !== aimAt.node) { continue }
      const ax = X(part[i] as number); const ay = Y(part[i + 1] as number); const bx = X(part[i + 2] as number); const by = Y(part[i + 3] as number)
      const px = ax + (bx - ax) * aimAt.t; const py = ay + (by - ay) * aimAt.t
      const len = Math.hypot(bx - ax, by - ay) || 1
      const nx = -(by - ay) / len; const ny = (bx - ax) / len
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(px - nx * 16, py - ny * 16); ctx.lineTo(px + nx * 16, py + ny * 16); ctx.stroke()
      if (aimAt.base) { ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.stroke() }
    }
  }
  // Zoomed in: a small map of the whole tree, with this limb marked on it.
  if (zoom.value >= 0) {
    const mb = bounds(all)
    const mw = 150; const mh = 170
    const ms = Math.min((mw - 16) / Math.max(0.02, mb.x1 - mb.x0), (mh - 16) / Math.max(0.02, mb.y1 - mb.y0))
    const mx = 10 + mw / 2 - (mb.x0 + mb.x1) / 2 * ms; const my = H - 10 - mh / 2 + (mb.y0 + mb.y1) / 2 * ms
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(10, H - 10 - mh, mw, mh)
    ctx.strokeStyle = 'rgba(243,234,216,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(10.5, H - 10.5 - mh, mw, mh)
    const mine = new Set<number>()
    for (let i = 0; i < part.length; i += N) { mine.add(part[i + 6] as number) }
    for (const pass of [0, 1]) {
      for (let i = 0; i < all.length; i += N) {
        const on = mine.has(all[i + 6] as number)
        if ((pass === 1) !== on) { continue }
        ctx.strokeStyle = on ? '#ff7a45' : 'rgba(243,234,216,0.5)'
        ctx.lineWidth = Math.max(1, (all[i + 4] as number) * 2 * ms)
        ctx.beginPath(); ctx.moveTo(mx + (all[i] as number) * ms, my - (all[i + 1] as number) * ms); ctx.lineTo(mx + (all[i + 2] as number) * ms, my - (all[i + 3] as number) * ms); ctx.stroke()
      }
    }
  }
}

/** The branch nearest a point on the drawing, how far along it, and whether that snaps to its base. */
function branchAt (ev: PointerEvent | MouseEvent) {
  const c = branchCanvas.value
  if (!c) { return null }
  const rect = c.getBoundingClientRect()
  const px = (ev.clientX - rect.left) / rect.width * c.width
  const py = (ev.clientY - rect.top) / rect.height * c.height
  let best: { node: number, limb: number, t: number, base: boolean } | null = null
  let bd = 16
  const snap = [0, 12, 30][s.value?.settings.snap ?? 1] as number
  for (let i = 0; i < part.length; i += N) {
    const ax = fit.ox + (part[i] as number) * fit.s; const ay = fit.oy - (part[i + 1] as number) * fit.s
    const bx = fit.ox + (part[i + 2] as number) * fit.s; const by = fit.oy - (part[i + 3] as number) * fit.s
    const ux = bx - ax; const uy = by - ay
    const len2 = ux * ux + uy * uy
    let t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * ux + (py - ay) * uy) / len2)) : 0
    const d = Math.hypot(px - (ax + ux * t), py - (ay + uy * t)) - (part[i + 4] as number) * fit.s
    if (d < bd) {
      // Near the fork of a side branch, the cut goes to the base of it.
      const base = !!((part[i + 5] as number) & 8) && t * Math.sqrt(len2) < snap
      if (base) { t = 0 }
      bd = d; best = { node: part[i + 6] as number, limb: part[i + 7] as number, t, base }
    }
  }
  return best
}

function note () {
  const u = L.value.ui
  if (!aimAt || !game) { branchNote.value = zoom.value < 0 ? u.branchPick : u.branchCut; return }
  const a = game.aimed()
  if (!a) { branchNote.value = zoom.value < 0 ? u.branchPick : u.branchCut; return }
  // One scene unit is about 40 cm.
  const bits = [fill(u.thick, { n: (a.radius * 2 * 400).toFixed(0) }), fill(u.falls, { pct: Math.round(a.share * 100) })]
  if (aimAt.base) { bits.push(u.atBase) }
  if (!a.ok) { bits.push(u.tooThick) }
  branchNote.value = bits.join(' · ')
}

function branchMove (ev: PointerEvent) {
  aimAt = branchAt(ev)
  if (focus.value) { game?.aim(focus.value.id, aimAt ? aimAt.node : -1, aimAt ? aimAt.t : 0) }
  note()
  drawBranches()
}
function branchLeave () {
  aimAt = null
  if (focus.value) { game?.aim(focus.value.id, -1, 0) }
  note()
  drawBranches()
}
function branchClick (ev: MouseEvent) {
  const hit = branchAt(ev)
  if (!hit || !focus.value || !game) { return }
  // On the whole tree a click picks a limb to look at closely; zoomed in, it cuts.
  if (zoom.value < 0 && hit.limb >= 0) {
    zoom.value = game.limbOf(focus.value.id, hit.node)
    aimAt = null
    game.aim(focus.value.id, -1, 0)
  } else {
    game.aim(focus.value.id, hit.node, hit.t)
    game.fire()
    aimAt = null
  }
  litFor = -2
  note()
  nextTick(drawBranches)
}

// ------------------------------------------------------------ full screen and keys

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

function onKeyUp (e: KeyboardEvent) {
  const dir = walkKey[e.key.toLowerCase()]
  if (dir && held[dir]) { press(dir, false) }
}

function onKey (e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (s.value?.about) { game?.closeAbout(); return }
    if (zen.value) { setZen(false); return }
    if (step.value >= 0) { endTour(); return }
    if (asking.value) { askMode(); return }
    if (s.value?.walk) { game?.setWalk(false); return }
    if (full.value && !nativeFull) { toggleFull(); return }
  }
  // Keys belong to the room only while the pointer is in it or it fills the screen.
  if (!game || !s.value || (!inside.value && !full.value)) { return }
  const el = e.target as HTMLElement | null
  if (el && ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) { return }
  if (e.metaKey || e.ctrlKey || e.altKey) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); game.undo() }
    return
  }
  const k = e.key.toLowerCase()
  const f = s.value.focus
  if (k === 'h') { setZen(!zen.value); e.preventDefault(); return }
  if (step.value >= 0) {
    // During the tour the keys turn its pages and nothing else.
    if (k === 'arrowright' || k === 'enter' || k === ' ') { if (step.value === lastStep) { endTour() } else { goStep(step.value + 1) } e.preventDefault() } else if (k === 'arrowleft' && step.value > 1) { goStep(step.value - 1); e.preventDefault() }
    return
  }
  if (k === 'v') { game.setWalk(!s.value.walk); e.preventDefault(); return }
  if (s.value.walk && walkKey[k]) { press(walkKey[k], true); e.preventDefault(); return }
  const tool = toolKeys.indexOf(k.toUpperCase())
  let used = true
  if (k >= '1' && k <= '9') { game.focusNumber(+k) } else if (tool >= 0) { game.setTool(toolOrder[tool] as ToolId) } else if (k === 'a') { lookAt('table') } else if (k === 's') { lookAt('shelf') } else if (k === 'd') { lookAt('garden') } else if (k === 'b') { branchView.value = !branchView.value } else if (k === 'x') { if (focus.value) { game.setGlass(f, !focus.value.glass) } } else if (k === ' ') { game.setSpeed(s.value.speed ? 0 : 1) } else if (k === 'z') { game.undo() } else if (k === 'p') { void photo() } else if (k === 'f') { void toggleFull() } else if (k === '[') { game.shiftOnTable(f, -1) } else if (k === ']') { game.shiftOnTable(f, 1) } else if (k === ',') { game.rotate(f, -0.25) } else if (k === '.') { game.rotate(f, 0.25) } else if (k === 'arrowleft') { game.nudge(-0.25, 0) } else if (k === 'arrowright') { game.nudge(0.25, 0) } else if (k === 'arrowup') { game.nudge(0, -0.25) } else if (k === 'arrowdown') { game.nudge(0, 0.25) } else { used = false }
  if (used) { e.preventDefault() }
}

let ro: ResizeObserver | null = null
let io: IntersectionObserver | null = null
let started = false

async function start () {
  if (started || !stage.value) { return }
  started = true
  try {
    const mod = await import('~/lib/bonsai/game')
    version = mod.VERSION
    game = await mod.BonsaiGame.create(stage.value, (state) => {
      s.value = state
      if (menu.value === 'stats') { refreshOutlooks() }
      if (menu.value === 'trees') { refreshPortraits() }
    })
    s.value = { ...game.state }
    ready.value = true
    // A first visit is met at the door; after that the tour waits in the Guide.
    let toured = false
    try { toured = localStorage.getItem('bonsai-tour') === '1' } catch { /* offer it */ }
    if (!toured && !new URLSearchParams(location.search).has('notour')) { window.setTimeout(() => { if (step.value < 0 && !zen.value) { step.value = 0 } }, 1400) }
    ;(window as unknown as { __bonsai?: BonsaiGame }).__bonsai = game
    ;(window as unknown as { __bonsaiAudio?: unknown }).__bonsaiAudio = (await import('~/lib/bonsai/audio')).BonsaiAudio
    branchTimer = window.setInterval(() => { if (branchView.value) { drawBranches() } }, 140)
  } catch (e) {
    console.error(e)
    failed.value = true
  }
}

watch(branchView, (on) => { if (on) { zoom.value = -1; note(); nextTick(drawBranches) } })
watch(() => s.value?.focus, () => { zoom.value = -1; litFor = -2 })
watch(lang, note)
// The newest thing that happened shows for a moment at the foot of the picture.
let toastTimer = 0
watch(() => s.value?.events.at(-1)?.id, (id, old) => {
  const e = s.value?.events.at(-1)
  if (id === undefined || old === undefined || id === old || !e) { return }
  toast.value = eventText(e)
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toast.value = '' }, 3600)
})
watch(lang, () => { toast.value = '' })
// The book on the table opens the guide.
watch(() => s.value?.guide, (n, old) => { if (n !== undefined && old !== undefined && n > old) { menu.value = 'guide' } })
watch(() => s.value?.about, (k) => { if (k) { asking.value = false } })
watch(() => s.value?.walk, (on) => { if (!on) { held.up = held.down = held.left = held.right = false } else { menu.value = ''; branchView.value = false } })

onMounted(() => {
  const el = frame.value
  if (!el) { return }
  let saved: string | null = null
  try { saved = localStorage.getItem('bonsai-lang'); notes.value = localStorage.getItem('bonsai-notes') === '1' } catch { /* default */ }
  const page = document.documentElement.lang || ''
  lang.value = saved === 'ja' || saved === 'zh' || saved === 'en' ? saved : page.startsWith('ja') ? 'ja' : page.startsWith('zh') ? 'zh' : 'en'
  ro = new ResizeObserver(() => {
    compact.value = el.clientWidth < 1240
    const was = narrow.value
    narrow.value = el.clientWidth < 760
    if (narrow.value !== was) { nextTick(placeRing) }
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
  document.addEventListener('keyup', onKeyUp)
  // A click in ask mode is used up by the room, whether or not it found anything.
  stage.value?.addEventListener('pointerup', () => { if (asking.value) { window.setTimeout(() => { asking.value = !!game?.askNext }, 0) } })
})

onBeforeUnmount(() => {
  ro?.disconnect(); io?.disconnect()
  window.clearInterval(branchTimer)
  window.clearTimeout(zenTimer); window.clearTimeout(toastTimer)
  document.removeEventListener('fullscreenchange', onFullChange)
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('keyup', onKeyUp)
  document.documentElement.classList.remove('bonsai-lock')
  for (const p of photos.value) { URL.revokeObjectURL(p.url) }
  game?.dispose()
  game = null
})
</script>

<style scoped>
.bonsai {
  --paper: #f3ead8;
  --ink: rgba(22, 18, 14, 0.7);
  --line: rgba(243, 234, 216, 0.16);
  --seal: #c8402a;
  --serif: Georgia, 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif;
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  min-height: 460px;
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
  background: radial-gradient(ellipse at 50% 45%, transparent 60%, rgba(8, 6, 4, 0.4) 100%);
}
.bonsai button { color: inherit; font: inherit; }
.bonsai p, .bonsai ul, .bonsai dl, .bonsai figure, .bonsai h3, .bonsai h4 { margin: 0; }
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
  font-family: var(--serif); letter-spacing: 0.04em;
}
.bonsai__seal {
  display: grid; place-items: center;
  width: 3rem; height: 3rem;
  background: var(--seal); color: var(--paper);
  border-radius: 4px; font-size: 1.7rem;
  animation: breathe 2.4s ease-in-out infinite;
}
@keyframes breathe { 50% { opacity: 0.55; } }

kbd {
  display: none;
  position: absolute; top: 1px; right: 3px;
  font: 600 0.58rem/1 ui-monospace, Menlo, monospace; letter-spacing: 0;
  opacity: 0.5;
}
.bonsai--keys kbd { display: block; }

/* The name of the tree: one small chip, and the way in to its notes. */
.bonsai__title {
  position: absolute; top: 12px; left: 12px; z-index: 3;
  display: flex; align-items: center; gap: 8px;
  height: 2.1rem; max-width: calc(100% - 420px); padding: 0 10px 0 3px;
  background: var(--ink); border: 1px solid var(--line); border-radius: 6px;
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  font-family: var(--serif);
}
.bonsai__title:hover, .bonsai__title--open { background: rgba(40, 32, 24, 0.82); border-color: rgba(243, 234, 216, 0.3); }
.bonsai__kanji {
  display: grid; place-items: center; flex: none;
  min-width: 1.62rem; height: 1.62rem; padding: 0 0.25rem;
  background: var(--seal); border-radius: 4px;
  font-size: 0.95rem; line-height: 1; white-space: nowrap;
}
.bonsai__title strong { min-width: 0; font-size: 0.98rem; font-weight: 600; letter-spacing: 0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bonsai__chev { flex: none; font-size: 0.62rem; font-weight: 400; opacity: 0.55; }
.bonsai__dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #ffb46a; box-shadow: 0 0 0 3px rgba(255, 180, 106, 0.22); }

.bonsai__notes { position: absolute; top: 52px; left: 12px; z-index: 3; width: 236px; padding: 10px 12px 11px; display: grid; gap: 9px; }
.notes__sub { font-family: var(--serif); font-style: italic; font-size: 0.78rem; opacity: 0.8; }
.meters__grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 12px; }
.meter { display: grid; gap: 3px; min-width: 0; }
.meter__label { display: flex; justify-content: space-between; font-size: 9.5px; line-height: 1; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.75; white-space: nowrap; }
.meter__label b { font-weight: 600; letter-spacing: 0; }
.meter__bar, .mini { height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.12); overflow: hidden; display: block; }
.meter__fill, .mini i { display: block; height: 100%; border-radius: 2px; transition: width 0.4s ease; }
.bonsai__day { font-size: 0.72rem; opacity: 0.9; display: flex; flex-wrap: wrap; gap: 0 6px; align-items: center; line-height: 1.3; padding-top: 7px; border-top: 1px solid var(--line); }
.season { opacity: 0.45; padding: 0 1px; }
.season:hover { opacity: 0.9; }
.season--on { opacity: 1; color: #ffd9a0; }
.feed { font-size: 0.76rem; display: grid; gap: 6px; padding-top: 8px; border-top: 1px solid var(--line); }
.feed ul { list-style: none; padding: 0; display: grid; gap: 4px; }
.feed li { opacity: 0.5; padding-left: 8px; border-left: 2px solid var(--line); line-height: 1.3; }
.feed li:nth-last-child(2) { opacity: 0.72; }
.feed li:last-child { opacity: 1; border-left-color: #ffd9a0; }
.feed__hint { padding: 5px 8px; border-radius: 5px; background: rgba(200, 64, 42, 0.32); font-family: var(--serif); font-size: 0.82rem; }
.feed__none { opacity: 0.5; }

/* One line at the foot of the picture, and nothing else in the way. */
.bonsai__line {
  position: absolute; left: 50%; bottom: 62px; z-index: 2; transform: translateX(-50%);
  max-width: min(560px, calc(100% - 40px)); padding: 5px 14px;
  background: rgba(18, 15, 11, 0.72); border: 1px solid var(--line); border-radius: 999px;
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  font-size: 0.78rem; text-align: center; pointer-events: none;
}

.bonsai__corner { position: absolute; top: 14px; right: 16px; z-index: 2; display: flex; gap: 6px; }
.icon, .langs {
  height: 2.1rem;
  background: var(--ink); border: 1px solid var(--line); border-radius: 6px;
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
}
.icon { position: relative; min-width: 2.1rem; padding: 0 0.5rem; font-size: 0.95rem; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.icon i { font-style: normal; font-size: 0.8rem; letter-spacing: 0.03em; }
.langs { display: flex; overflow: hidden; }
.langs button { padding: 0 0.55rem; font-size: 0.78rem; opacity: 0.65; }
.langs button + button { border-left: 1px solid var(--line); }
.langs .langs--on { opacity: 1; background: rgba(243, 234, 216, 0.16); }
.icon:hover, .dock__b:hover:not(:disabled), .langs button:hover, .tree__acts button:hover:not(:disabled), .strip__b:hover, .album button:hover { background: rgba(243, 234, 216, 0.14); }
.icon--on { background: var(--seal); border-color: transparent; }

/* The bar is one strip, flush with the bottom edge of the frame. */
.bonsai__bar {
  --bar: 50px;
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 3;
  height: var(--bar);
  display: flex; align-items: stretch; justify-content: space-between; gap: 0;
  padding: 0 6px;
  background: rgba(18, 15, 11, 0.82);
  border-top: 1px solid var(--line);
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
}
.dock { display: flex; align-items: stretch; gap: 1px; padding: 3px 4px; }
.bonsai__bar > .dock + .dock { border-left: 1px solid var(--line); }
.bonsai__bar > .tools { margin-left: auto; }
.bonsai__bar > .acts { margin-right: auto; }
.dock__b {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0;
  position: relative;
  min-width: 48px; padding: 2px 7px;
  border-radius: 5px; font-size: 0.66rem; letter-spacing: 0.02em; white-space: nowrap;
}
.dock__b span { font-size: 1.05rem; line-height: 1.2; display: grid; place-items: center; height: 1.4rem; }
.dock__b b {
  position: absolute; top: 1px; left: 3px;
  min-width: 1.05rem; padding: 0 3px; border-radius: 9px;
  background: var(--seal); font-size: 0.62rem; font-weight: 600;
}
.dock__b:disabled { opacity: 0.4; cursor: default; }
.dock__b--on { background: rgba(243, 234, 216, 0.18); box-shadow: inset 0 -2px 0 #ffd9a0; }
.strip { position: absolute; left: 10px; bottom: 58px; z-index: 2; display: flex; gap: 3px; }
.strip__b {
  position: relative; display: grid; place-items: center;
  width: 1.7rem; height: 1.7rem; border-radius: 5px;
  background: var(--ink); border: 1px solid var(--line);
  font-family: var(--serif); font-size: 0.82rem;
}
.strip__b b { position: absolute; top: -1px; left: 2px; font: 600 0.54rem/1.4 ui-monospace, Menlo, monospace; opacity: 0.6; }
.strip__b--shelf { opacity: 0.6; }
.strip__b--on { opacity: 1; background: var(--seal); border-color: transparent; }

.branch { position: absolute; top: 60px; right: 12px; width: 320px; padding: 8px; }
.branch__back { margin-left: auto; padding: 1px 7px; border: 1px solid var(--line); border-radius: 4px; text-transform: none; letter-spacing: 0; font-size: 0.72rem; opacity: 1; }
.branch__back:hover { background: rgba(243, 234, 216, 0.14); }
.branch__note { margin-top: 5px !important; min-height: 1.1rem; font-size: 0.74rem; opacity: 0.85; }
.branch--aside { right: 506px; }
.branch h4 { display: flex; gap: 8px; align-items: center; font-size: 0.68rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.75; }
.branch canvas { display: block; width: 100%; aspect-ratio: 64 / 72; margin-top: 4px; border-radius: 5px; background: rgba(0, 0, 0, 0.35); cursor: crosshair; }
.x { opacity: 0.6; padding: 0 4px; }
.branch h4 > span + .x { margin-left: auto; }

.bonsai__pop {
  position: absolute; right: 10px; bottom: 60px; z-index: 4;
  width: min(400px, calc(100% - 20px)); max-height: calc(100% - 124px);
  padding: 14px; overflow: auto;
  display: grid; gap: 10px; align-content: start;
  user-select: text; -webkit-user-select: text;
}
.bonsai__pop--wide { width: min(480px, calc(100% - 20px)); }
.bonsai__pop h3 { font-family: var(--serif); font-size: 1rem; font-weight: 600; display: flex; gap: 8px; align-items: baseline; }
.bonsai__pop h3 small { margin-left: auto; font-size: 0.75rem; opacity: 0.6; }
.bonsai__pop h3:not(:first-child) { margin-top: 4px; padding-top: 12px; border-top: 1px solid var(--line); }
.bonsai__pop h4 { font-size: 0.68rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.6; }
.pop__row { display: flex; flex-wrap: wrap; gap: 6px; }
.pop__label { display: grid; grid-template-columns: 84px 1fr; align-items: center; gap: 10px; font-size: 0.76rem; letter-spacing: 0.04em; }
.pop__label--stack { grid-template-columns: 1fr; gap: 3px; }
.pop__label input[type='range'] { width: 100%; accent-color: #e0a45a; }
.pop__select { width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid var(--line); background: rgba(0, 0, 0, 0.35); color: var(--paper); font-size: 0.85rem; }
.pop__check { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; }
.pop__check input { accent-color: #e0a45a; }
.pop__tip { font-size: 0.76rem; opacity: 0.7; }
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

.trees { list-style: none; padding: 0; display: grid; gap: 4px; }
.tree { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; padding: 5px 6px; border-radius: 6px; border: 1px solid transparent; }
.tree--on { border-color: var(--line); background: rgba(243, 234, 216, 0.07); }
.tree__pic { position: relative; width: 3rem; height: 3rem; border-radius: 5px; overflow: hidden; background: #2a241c; display: grid; place-items: center; font-family: var(--serif); font-size: 1.2rem; }
.tree__pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tree__pic b { position: absolute; top: 1px; left: 3px; font: 600 0.62rem/1.3 ui-monospace, Menlo, monospace; text-shadow: 0 0 3px #000; }
.tree__body { min-width: 0; }
.tree__name { font-size: 0.86rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tree__sub { font-size: 0.72rem; opacity: 0.65; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tree__bars { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 3px; max-width: 120px; }
.tree__bars .mini { height: 3px; }
.tree__acts { display: flex; gap: 3px; }
.tree__acts button { min-width: 1.6rem; height: 1.7rem; padding: 0 5px; border: 1px solid var(--line); border-radius: 5px; font-size: 0.74rem; white-space: nowrap; }
.tree__acts button:disabled { opacity: 0.3; cursor: default; }
.tree__acts .tree__sure, .tree__acts .tree__open { background: var(--seal); border-color: transparent; }
.tree__info { grid-column: 1 / -1; display: grid; gap: 7px; padding: 6px 2px 4px; font-size: 0.78rem; }
.tree__info p { opacity: 0.85; }
.tree__info dl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 10px; }
.tree__info dt { font-size: 0.62rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.55; }
.tree__info dd { margin: 0; font-size: 0.86rem; }

.pick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.pick__card { align-content: start; }
.pick__card { display: grid; gap: 3px; padding: 4px; border: 1px solid var(--line); border-radius: 6px; text-align: center; }
.pick__card img, .pick__wait { width: 100%; aspect-ratio: 1; border-radius: 4px; display: grid; place-items: center; background: #2a241c; object-fit: cover; font-family: var(--serif); font-size: 1.4rem; }
.pick__card em { font-style: normal; font-size: 0.66rem; line-height: 1.2; opacity: 0.85; }
.pick__card:hover { background: rgba(243, 234, 216, 0.1); }
.pick__card--on { border-color: var(--seal); background: rgba(200, 64, 42, 0.25); }
.candidate { display: grid; grid-template-columns: 180px 1fr; gap: 12px; align-items: start; }
.candidate__pic img, .candidate__pic .pick__wait { width: 100%; aspect-ratio: 1; border-radius: 6px; display: grid; object-fit: cover; }
.candidate__side { display: grid; gap: 7px; }
.candidate__side strong { font-family: var(--serif); font-size: 1rem; }
.candidate__side > span { font-size: 0.78rem; opacity: 0.75; margin-top: -5px; }

.verdict { padding: 7px 10px; border-radius: 6px; background: rgba(134, 184, 94, 0.16); font-size: 0.84rem; }
.verdict--bad { background: rgba(208, 106, 76, 0.2); }
.stat { display: grid; gap: 9px; padding: 11px 12px; border: 1px solid var(--line); border-radius: 7px; cursor: pointer; }
.stat--on { border-color: rgba(255, 217, 160, 0.5); }
.stat header { display: flex; justify-content: space-between; align-items: baseline; }
.stat header strong { font-family: var(--serif); font-size: 0.95rem; font-weight: 600; }
.stat header span { font-size: 0.7rem; opacity: 0.6; }
.stat__grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.stat__grid label { display: flex; justify-content: space-between; font-size: 0.66rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.75; margin-bottom: 4px; }
.stat__grid label b { font-weight: 600; opacity: 1; }
.stat__grid small { display: block; margin-top: 3px; font-size: 0.66rem; opacity: 0.6; white-space: nowrap; }
.stat__year { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.pill { display: grid; padding: 4px 7px; border-radius: 5px; font-size: 0.72rem; background: rgba(134, 184, 94, 0.22); border-left: 3px solid #86b85e; }
.pill i { font-style: normal; font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.65; }
.pill--dry { background: rgba(224, 162, 60, 0.22); border-left-color: #e0a23c; }
.pill--wet { background: rgba(90, 134, 200, 0.25); border-left-color: #5a86c8; }
.pill--hungry { background: rgba(154, 145, 124, 0.25); border-left-color: #9a917c; }
.pill--rich { background: rgba(208, 106, 76, 0.25); border-left-color: #d06a4c; }
.stat__note { font-size: 0.68rem; opacity: 0.6; }

.album { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.album figure { display: grid; gap: 4px; padding: 4px; border: 1px solid var(--line); border-radius: 6px; }
.album--hung { border-color: #ffd9a0 !important; }
.album img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 4px; display: block; }
.album figcaption { display: grid; gap: 3px; font-size: 0.68rem; }
.album__acts { display: flex; gap: 3px; flex-wrap: wrap; }
.album button { padding: 2px 6px; border: 1px solid var(--line); border-radius: 4px; font-size: 0.68rem; }

.bonsai__guide { font-size: 0.83rem; }
.bonsai__guide h4 { margin-top: 4px; color: #ffd9a0; opacity: 1; }
.bonsai__guide ul { padding-left: 1.1rem; list-style: disc; display: grid; gap: 4px; }
.keys { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 14px; }
.keys div { display: flex; gap: 8px; align-items: baseline; }
.keys dt { font: 600 0.72rem ui-monospace, Menlo, monospace; min-width: 5.4rem; color: #ffd9a0; }
.keys dd { margin: 0; font-size: 0.78rem; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* Walking about: only the views stay; a line of help and a pad for fingers. */
.bonsai--walk .bonsai__title, .bonsai--walk .bonsai__notes, .bonsai--walk .strip,
.bonsai--walk .tools, .bonsai--walk .acts, .bonsai--walk .branch { display: none; }
.walk__help { position: absolute; top: 14px; left: 12px; max-width: calc(100% - 320px); padding: 6px 10px; font-size: 0.76rem; pointer-events: none; }
.walk__pad { position: absolute; right: 12px; bottom: 62px; z-index: 3; display: none; grid-template-columns: repeat(3, 46px); grid-template-rows: repeat(2, 46px); gap: 4px; touch-action: none; }
.pad { background: var(--ink); border: 1px solid var(--line); border-radius: 8px; font-size: 1rem; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); touch-action: none; }
.pad:active { background: rgba(243, 234, 216, 0.25); }
.pad--up { grid-column: 2; grid-row: 1; }
.pad--left { grid-column: 1; grid-row: 2; }
.pad--down { grid-column: 2; grid-row: 2; }
.pad--right { grid-column: 3; grid-row: 2; }
.bonsai--narrow .walk__pad { display: grid; }
@media (hover: none), (pointer: coarse) { .walk__pad { display: grid; } }

/* What is this? A card of paper over the room. */
.bonsai--asking .bonsai__stage :deep(canvas) { cursor: help !important; }
.about { position: absolute; inset: 0; z-index: 6; display: grid; place-items: center; padding: 16px; background: rgba(8, 6, 4, 0.45); }
.about__card {
  position: relative; display: grid; grid-template-columns: 1fr auto; gap: 6px 16px;
  width: min(400px, 100%); max-height: 100%; overflow: auto; padding: 20px 20px 18px 22px;
  background: #f1e7d3; color: #2b231a; border: 0; border-radius: 4px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(43, 35, 26, 0.12), inset 0 0 60px rgba(160, 120, 60, 0.12);
  font-family: var(--serif); user-select: text; -webkit-user-select: text;
  -webkit-backdrop-filter: none; backdrop-filter: none;
}
.about__card h3 { grid-column: 1; align-self: end; font-size: 1.2rem; font-weight: 600; letter-spacing: 0.01em; padding-right: 8px; }
.about__card p { grid-column: 1; font-size: 0.92rem; line-height: 1.55; }
.about__native {
  grid-column: 2; grid-row: 1 / span 2; writing-mode: vertical-rl; align-self: start;
  padding: 8px 5px; background: var(--seal); color: #f6eedd; border-radius: 3px;
  font-size: 1.25rem; letter-spacing: 0.12em; line-height: 1.2; white-space: nowrap;
}
.about__x { position: absolute; top: 4px; left: 6px; font-size: 0.8rem; opacity: 0.45; }
.about__x:hover { opacity: 1; }

/* Below about 1240 px the bar keeps its drawings and drops its words. */
.bonsai--compact { font-size: 12px; }
.bonsai--compact .bonsai__bar { --bar: 42px; }
.bonsai--compact .dock__b { min-width: 34px; padding: 2px 5px; font-size: 0; }
.bonsai--compact .dock__b span { font-size: 1.1rem; }
.bonsai--compact .dock__b b { font-size: 0.62rem; }
.bonsai--compact kbd { display: none !important; }
.bonsai--compact .icon i { display: none; }
.bonsai--compact .bonsai__pop { bottom: 50px; max-height: calc(100% - 106px); }
.bonsai--compact .strip { bottom: 49px; }
.bonsai--compact .walk__pad { bottom: 52px; }
.bonsai--compact .branch { width: 240px; }
.bonsai--compact .branch--aside { display: none; }

/* In a narrow frame (a phone, or a slim column) the views stand up the left
   side and the tools up the right, above the guide; the bar keeps the rest. */
.bonsai--narrow .bonsai__bar { padding: 0 2px; justify-content: space-between; }
.bonsai--narrow .bonsai__bar > .acts { margin: 0; border-left: 0; }
.bonsai--narrow .acts, .bonsai--narrow .tabs { flex: 1; justify-content: space-around; }
.bonsai--narrow .views, .bonsai--narrow .tools {
  position: absolute; bottom: calc(100% + 6px);
  flex-direction: column; gap: 1px; padding: 3px; margin: 0;
  background: var(--ink); border: 1px solid var(--line) !important; border-radius: 8px;
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
}
.bonsai--narrow .views { left: 6px; }
.bonsai--narrow .tools { right: 6px; }
.bonsai--narrow .views .dock__b, .bonsai--narrow .tools .dock__b { width: 34px; height: 33px; min-width: 0; padding: 0; }
.bonsai--narrow .strip { display: none; }
.bonsai--narrow .bonsai__corner { top: 8px; right: 8px; gap: 4px; }
.bonsai--narrow .bonsai__pop { left: 6px; right: 6px; width: auto; bottom: 48px; max-height: calc(100% - 100px); z-index: 5; }
.bonsai--narrow .branch { top: 88px; right: 50px; width: min(230px, calc(100% - 100px)); }
.bonsai--narrow .walk__help { top: 50px; left: 8px; max-width: calc(100% - 16px); }
.bonsai--narrow .pick { grid-template-columns: repeat(3, 1fr); }
.bonsai--narrow .candidate { grid-template-columns: 110px 1fr; }
.bonsai--narrow .stat__grid, .bonsai--narrow .stat__year { grid-template-columns: 1fr 1fr; }
.bonsai--narrow .keys { grid-template-columns: 1fr; }
.bonsai--compact .bonsai__title { max-width: calc(100% - 330px); }
.bonsai--compact .bonsai__line { bottom: 52px; }
.bonsai--narrow .bonsai__title { top: 46px; left: 8px; height: 1.9rem; max-width: calc(100% - 16px); gap: 6px; }
.bonsai--narrow .bonsai__kanji { min-width: 1.42rem; height: 1.42rem; font-size: 0.82rem; }
.bonsai--narrow .bonsai__title strong { font-size: 0.86rem; }
.bonsai--narrow .bonsai__notes { top: 82px; left: 8px; width: min(236px, calc(100% - 60px)); }
.bonsai--narrow .bonsai__line { bottom: 50px; max-width: calc(100% - 104px); font-size: 0.72rem; padding: 4px 10px; border-radius: 10px; }
.bonsai--narrow .icon--zen { font-size: 0.8rem; }

/* A code is something to copy: set in a plain face, and selectable. */
.code { display: flex; align-items: center; gap: 8px; font-size: 0.74rem; }
.code > span { opacity: 0.65; white-space: nowrap; }
.code code { flex: 1; min-width: 0; padding: 3px 7px; border-radius: 4px; background: rgba(0, 0, 0, 0.35); font: 0.74rem ui-monospace, Menlo, monospace; color: #ffd9a0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; user-select: all; -webkit-user-select: all; }
.code button { padding: 3px 9px; border: 1px solid var(--line); border-radius: 5px; font-size: 0.72rem; white-space: nowrap; }
.code button:hover:not(:disabled) { background: rgba(243, 234, 216, 0.14); }
.code button:disabled { opacity: 0.4; }
.code__field { flex: 1; min-width: 0; padding: 4px 7px; border-radius: 4px; border: 1px solid var(--line); background: rgba(0, 0, 0, 0.35); color: var(--paper); font: 0.74rem ui-monospace, Menlo, monospace; }
.code__field--bad { border-color: #d06a4c; }
.btnb--sure { background: var(--seal) !important; border-color: transparent !important; }

/* The tour: a card of paper at the foot of the picture, and a ring round what it speaks of. */
.tour {
  position: absolute; left: 50%; bottom: 70px; z-index: 8; transform: translateX(-50%);
  display: grid; grid-template-columns: auto 1fr; gap: 6px 16px;
  width: min(540px, calc(100% - 24px)); padding: 18px 20px 14px;
  background: #f1e7d3; color: #2b231a; border-radius: 5px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(43, 35, 26, 0.12), inset 0 0 60px rgba(160, 120, 60, 0.12);
  font-family: var(--serif); user-select: text; -webkit-user-select: text;
}
.tour--first { width: min(500px, calc(100% - 24px)); padding: 22px 22px 16px; }
.tour__seal { grid-row: 1; align-self: start; display: grid; place-items: center; width: 2.5rem; height: 2.5rem; background: var(--seal); color: #f6eedd; border-radius: 4px; font-size: 1.35rem; }
.tour__body { display: grid; gap: 6px; }
.tour h3 { font-size: 1.18rem; font-weight: 600; letter-spacing: 0.01em; }
.tour p { font-size: 0.95rem; line-height: 1.6; }
.tour__again { font-size: 0.8rem !important; opacity: 0.6; font-style: italic; }
.tour footer { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; margin-top: 8px; padding-top: 10px; border-top: 1px solid rgba(43, 35, 26, 0.14); font-family: Montserrat, system-ui, sans-serif; }
.tour footer > :first-child { margin-right: auto; }
.tour__quiet { padding: 6px 8px; font-size: 0.78rem; opacity: 0.6; border-radius: 5px; }
.tour__quiet:hover { opacity: 1; background: rgba(43, 35, 26, 0.08); }
.tour__go { padding: 8px 16px; border-radius: 5px; background: var(--seal); color: #f6eedd !important; font-size: 0.85rem; font-weight: 600; letter-spacing: 0.02em; }
.tour__go:hover { filter: brightness(1.1); }
.tour__dots { display: flex; gap: 4px; margin-right: 4px; }
.tour__dots i { width: 5px; height: 5px; border-radius: 50%; background: rgba(43, 35, 26, 0.2); }
.tour__dots .tour__dot--on { background: var(--seal); transform: scale(1.4); }
.tour__ring {
  position: absolute; z-index: 7; pointer-events: none; border: 2px solid #ffd9a0; border-radius: 10px;
  box-shadow: 0 0 0 4px rgba(255, 217, 160, 0.18), 0 0 26px rgba(255, 217, 160, 0.55);
  animation: ring 1.8s ease-in-out infinite; transition: all 0.45s ease;
}
@keyframes ring { 50% { box-shadow: 0 0 0 9px rgba(255, 217, 160, 0.05), 0 0 34px rgba(255, 217, 160, 0.3); } }
.rise-enter-active { transition: opacity 0.35s ease 0.1s, margin 0.35s ease 0.1s; }
.rise-leave-active { transition: opacity 0.12s ease; position: absolute; }
.rise-enter-from { opacity: 0; margin-bottom: -10px; }
.rise-leave-to { opacity: 0; }
.bonsai--tour .bonsai__line { display: none; }
.bonsai--narrow .tour { bottom: 52px; padding: 14px 14px 10px; gap: 4px 12px; }
.bonsai--narrow .tour__seal { width: 2rem; height: 2rem; font-size: 1.1rem; }
.bonsai--narrow .tour h3 { font-size: 1.05rem; }
.bonsai--narrow .tour p { font-size: 0.88rem; line-height: 1.5; }
.bonsai--narrow .tour__dots { display: none; }

/* Zen: the room and nothing else. The way back waits at the edge of the frame. */
.bonsai--zen .bonsai__title, .bonsai--zen .bonsai__notes, .bonsai--zen .bonsai__corner, .bonsai--zen .bonsai__bar,
.bonsai--zen .strip, .bonsai--zen .bonsai__pop, .bonsai--zen .branch, .bonsai--zen .bonsai__line, .bonsai--zen .walk__help { display: none !important; }
.zen__back {
  position: absolute; right: 14px; bottom: 14px; z-index: 5;
  display: flex; align-items: center; gap: 8px; padding: 5px 12px 5px 5px;
  background: var(--ink); border: 1px solid var(--line); border-radius: 999px;
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  font-size: 0.78rem; opacity: 0; transition: opacity 0.35s ease;
}
.zen__back span { display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--seal); font-family: var(--serif); font-size: 0.85rem; }
.bonsai--edge .zen__back, .zen__back:hover, .zen__back:focus-visible { opacity: 1; }
@media (hover: none) { .zen__back { opacity: 0.45; } }
.zen__note {
  position: absolute; left: 50%; top: 18px; z-index: 5; transform: translateX(-50%);
  max-width: calc(100% - 32px); padding: 6px 16px; border-radius: 999px;
  background: rgba(18, 15, 11, 0.72); border: 1px solid var(--line); font-size: 0.8rem; text-align: center; pointer-events: none;
}
.bonsai--zen .walk__pad { bottom: 14px; right: auto; left: 14px; }

@media (max-width: 620px) {
  .bonsai { aspect-ratio: 3 / 4; }
  .bonsai--full { aspect-ratio: auto; }
}
</style>

<style>
html.bonsai-lock { overflow: hidden; }
</style>
