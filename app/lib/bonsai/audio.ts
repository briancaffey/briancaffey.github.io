// All sound is synthesised with the Web Audio API: no samples are loaded.
// Effects are modelled on what makes the sound: wood and metal are a few
// damped, inharmonic resonances rung by a short burst of noise; leaves, soil
// and the saw are band-limited noise that swells and dies away. Every voice
// rises from silence and returns to it before it stops, so nothing clicks.
// The music is a generative piece for plucked strings (Karplus-Strong) and a
// breathy flute, wandering over the miyako-bushi pentatonic scale.

import { makeRng, rand, pick, type Rng } from './rng'

// D, E flat, G, A, B flat: the "in" scale of koto music.
const SCALE = [0, 1, 5, 7, 8]
const ROOT = 50

export class BonsaiAudio {
  private ctx: BaseAudioContext | null = null
  private master!: GainNode
  private sfx!: GainNode
  private music!: GainNode
  private reverb!: ConvolverNode
  private noise!: AudioBuffer
  private plucks = new Map<number, AudioBuffer>()
  private timer: ReturnType<typeof setInterval> | null = null
  private nextNote = 0
  private nextFlute = 0
  private nextChime = 0
  private degree = 7
  private r: Rng = makeRng(Date.now() & 0xffff)
  private musicOn = false
  private sfxVol = 0.8
  private musicVol = 0.55
  private waterOn = true
  private hiss: { src: AudioBufferSourceNode, gain: GainNode, filter: BiquadFilterNode } | null = null
  private nextPatter = 0
  /** The effects' volume; `sfx` is where they go in, ahead of it. */
  private sfxOut!: GainNode
  /** A send for things heard from outside: mostly room, little direct sound. */
  private far!: GainNode
  private taps: AudioBuffer[] = []
  private curves = new Map<string, Float32Array>()
  private recent: Record<string, number[]> = {}
  /** Added to the clock, so effects can be laid out along an offline render. */
  private offset = 0

  /** Must be called from a user gesture; browsers will not start audio otherwise. */
  start () {
    if (this.ctx) { if (this.ctx.state === 'suspended') { void (this.ctx as AudioContext).resume() } return }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) { return }
    this.build(new AC())
    if (this.musicOn) { this.setMusic(true) }
  }

  /**
   * The music alone, rendered faster than real time into a buffer: the same
   * instruments and the same wandering line as in the room.
   */
  static async renderMusic (seconds: number, seed = 7): Promise<AudioBuffer> {
    const off = new OfflineAudioContext(2, Math.floor(44100 * seconds), 44100)
    const a = new BonsaiAudio()
    a.r = makeRng(seed)
    a.build(off)
    a.musicOn = true
    a.music.gain.value = a.musicVol
    a.nextNote = 0.8; a.nextFlute = 9; a.nextChime = 15
    a.schedule(seconds - 5)
    return off.startRendering()
  }

  /**
   * Effects alone, rendered into a buffer for measuring. `script` is handed
   * `at(time, fn)`: `fn` gets the instance and calls effects as the game
   * would, and they sound `time` seconds into the buffer.
   */
  static async renderEffects (seconds: number, script: (at: (time: number, fn: (a: BonsaiAudio) => void) => void) => void, sampleRate = 44100): Promise<AudioBuffer> {
    const off = new OfflineAudioContext(2, Math.floor(sampleRate * seconds), sampleRate)
    const a = new BonsaiAudio()
    a.build(off)
    script((time, fn) => { a.offset = time; fn(a) })
    return off.startRendering()
  }

  private build (ctx: BaseAudioContext) {
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14; comp.ratio.value = 4
    this.master = ctx.createGain(); this.master.gain.value = 0.9
    this.master.connect(comp).connect(ctx.destination)
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.master)

    // Effects have a path of their own, so a loud one cannot make the
    // compressor duck the music. Instead of a compressor they pass under a
    // soft ceiling that is exactly linear below 0.6 and has nothing to pump.
    // The shaper's table covers -1..1, so the signal is halved into it and
    // doubled out, and the table is written for levels up to 2.
    const ceil = ctx.createWaveShaper()
    const shape = new Float32Array(2049)
    for (let i = 0; i < shape.length; i++) {
      const x = (i / 1024 - 1) * 2
      const ax = Math.abs(x)
      shape[i] = Math.sign(x) * (ax < 0.6 ? ax : 0.6 + 0.35 * Math.tanh((ax - 0.6) / 0.35)) / 2
    }
    ceil.curve = shape
    const half = ctx.createGain(); half.gain.value = 0.5
    const twice = ctx.createGain(); twice.gain.value = 2
    this.sfxOut = ctx.createGain(); this.sfxOut.gain.value = this.sfxVol
    this.sfxOut.connect(half).connect(ceil).connect(twice).connect(ctx.destination)
    this.sfx = ctx.createGain(); this.sfx.connect(this.sfxOut)

    // White noise, reused by every effect.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1 }

    // A room: decaying noise as an impulse response.
    const len = Math.floor(ctx.sampleRate * 3.2)
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const x = ir.getChannelData(ch)
      let lp = 0
      for (let i = 0; i < len; i++) {
        const t = i / len
        lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * t)
        x[i] = lp * Math.pow(1 - t, 2.6)
      }
    }
    this.reverb = ctx.createConvolver(); this.reverb.buffer = ir
    const wet = ctx.createGain(); wet.gain.value = 0.5
    this.reverb.connect(wet).connect(this.music)

    // The room the effects are heard in: small, matted, quick to die away.
    const rl = Math.floor(ctx.sampleRate * 0.7)
    const rir = ctx.createBuffer(2, rl, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const x = rir.getChannelData(ch)
      let lp = 0
      for (let i = 0; i < rl; i++) {
        const t = i / rl
        lp += (Math.random() * 2 - 1 - lp) * (0.45 - 0.38 * t)
        x[i] = lp * Math.pow(1 - t, 3.2) * Math.min(1, i / 60)
      }
    }
    const room = ctx.createConvolver(); room.buffer = rir
    const roomWet = ctx.createGain(); roomWet.gain.value = 0.5
    room.connect(roomWet).connect(this.sfxOut)
    const send = ctx.createGain(); send.gain.value = 0.16
    this.sfx.connect(send).connect(room)
    this.far = ctx.createGain()
    this.far.connect(room)
    const farDry = ctx.createGain(); farDry.gain.value = 0.25
    this.far.connect(farDry).connect(this.sfxOut)

    this.taps = []
    // What strikes a resonator: a few milliseconds of noise under a window, so it starts and ends at nothing.
    for (let k = 0; k < 4; k++) {
      const n = Math.floor(ctx.sampleRate * 0.005)
      const buf = ctx.createBuffer(1, n, ctx.sampleRate)
      const x = buf.getChannelData(0)
      for (let i = 0; i < n; i++) { x[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * i / (n - 1)), 2) }
      this.taps.push(buf)
    }
  }

  setSfxVolume (v: number) { this.sfxVol = v; if (this.ctx) { this.sfxOut.gain.value = v } }
  setMusicVolume (v: number) { this.musicVol = v; if (this.ctx && this.musicOn) { this.music.gain.setTargetAtTime(v, this.ctx.currentTime, 0.3) } }

  setMusic (on: boolean) {
    this.musicOn = on
    if (!this.ctx) { return }
    const now = this.ctx.currentTime
    this.music.gain.setTargetAtTime(on ? this.musicVol : 0, now, on ? 1.2 : 0.4)
    if (on && !this.timer) {
      this.nextNote = now + 0.4; this.nextFlute = now + 9; this.nextChime = now + 16
      this.timer = setInterval(() => this.schedule(), 180)
    } else if (!on && this.timer) {
      clearInterval(this.timer); this.timer = null
    }
  }

  dispose () {
    if (this.timer) { clearInterval(this.timer) }
    this.timer = null
    this.hiss = null
    if (this.ctx) { void (this.ctx as AudioContext).close?.() }
    this.ctx = null
  }

  // ------------------------------------------------------------ primitives

  private now () { return (this.ctx as BaseAudioContext).currentTime + this.offset }

  /**
   * An envelope as a table, starting and ending at exactly zero.
   * 'hit': up in `a` of its length, then dying away, the faster the larger `b`.
   * 'swell': a hump, peaking early for `a` below 1 and late above it; `b` flattens the top.
   */
  private curve (kind: 'hit' | 'swell', a: number, b: number): Float32Array {
    const key = `${kind}:${a}:${b}`
    const hit = this.curves.get(key)
    if (hit) { return hit }
    const n = 256
    const c = new Float32Array(n)
    for (let i = 1; i < n - 1; i++) {
      const x = i / (n - 1)
      if (kind === 'hit') {
        const u = (x - a) / (1 - a)
        c[i] = x < a ? 0.5 - 0.5 * Math.cos(Math.PI * x / a) : Math.exp(-b * u) * (0.5 + 0.5 * Math.cos(Math.PI * u))
      } else {
        c[i] = Math.pow(Math.sin(Math.PI * Math.pow(x, a)), b)
      }
    }
    this.curves.set(key, c)
    return c
  }

  /** Whether another voice of this kind may start; returns how many are already sounding, or -1 for "too many". */
  private voice (kind: string, t: number, window: number, max: number) {
    const list = (this.recent[kind] ??= [])
    while (list.length && (list[0] as number) < t - window) { list.shift() }
    if (list.length >= max) { return -1 }
    list.push(t)
    return list.length - 1
  }

  /**
   * Filtered noise under an envelope: the stuff of leaves, soil, breath and
   * saw teeth. The source runs from before the envelope opens until after it
   * has closed, so it is never heard starting or stopping.
   */
  private noiseVoice (when: number, dur: number, o: { type: BiquadFilterType, f: number, f1?: number, q: number, gain: number, env: Float32Array, dest?: AudioNode, lp?: number }) {
    const ctx = this.ctx as BaseAudioContext
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true
    const f = ctx.createBiquadFilter(); f.type = o.type; f.Q.value = o.q
    f.frequency.setValueAtTime(o.f, when)
    if (o.f1) { f.frequency.exponentialRampToValueAtTime(o.f1, when + dur) }
    const env = ctx.createGain(); env.gain.value = 0
    env.gain.setValueCurveAtTime(o.env, when, dur)
    const level = ctx.createGain(); level.gain.value = o.gain
    let tail: AudioNode = src.connect(f)
    if (o.lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; l.Q.value = 0.5; tail = tail.connect(l) }
    tail.connect(env).connect(level).connect(o.dest ?? this.sfx)
    src.start(when, Math.random() * 1.7); src.stop(when + dur + 0.03)
    return env
  }

  /**
   * Something struck: a windowed tick of noise rings a few resonances, each
   * `[frequency, sharpness, level]`. They are not harmonics of one another,
   * which is what makes it wood or steel and not a note. `tone` dulls the blow.
   */
  private strike (when: number, modes: ReadonlyArray<readonly [number, number, number]>, level: number, o: { dest?: AudioNode, tone?: number, thud?: number } = {}) {
    const ctx = this.ctx as BaseAudioContext
    const src = ctx.createBufferSource(); src.buffer = this.taps[Math.floor(Math.random() * this.taps.length)] as AudioBuffer
    const dest = o.dest ?? this.sfx
    let head: AudioNode = src
    if (o.tone) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.tone; l.Q.value = 0.5; head = src.connect(l) }
    const drive = ctx.createGain(); drive.gain.value = level
    head.connect(drive)
    for (const [freq, q, g] of modes) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q
      // A narrow resonance lets less of the blow through; make up for it so `g` means loudness.
      const out = ctx.createGain(); out.gain.value = g * Math.sqrt(q) * 2.2
      drive.connect(bp).connect(out).connect(dest)
    }
    // The dull body of the blow itself, under the ring.
    if (o.thud) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.thud; l.Q.value = 0.7; const g = ctx.createGain(); g.gain.value = 1.4; drive.connect(l).connect(g).connect(dest) }
    src.start(when)
  }

  /** A pure partial under an envelope, for glass. */
  private partial (when: number, dur: number, freq: number, gain: number, env: Float32Array, dest: AudioNode) {
    const ctx = this.ctx as BaseAudioContext
    const o = ctx.createOscillator(); o.frequency.value = freq
    const g = ctx.createGain(); g.gain.value = 0
    g.gain.setValueCurveAtTime(env, when, dur)
    const level = ctx.createGain(); level.gain.value = gain
    o.connect(g).connect(level).connect(dest)
    o.start(when); o.stop(when + dur + 0.03)
  }

  // ------------------------------------------------------------ effects

  /** Shears closing. `thickness` 0..1 adds the crack of heavier wood. */
  snip (thickness: number) {
    if (!this.ctx) { return }
    const t = this.now()
    const k = Math.min(1, Math.max(0, thickness))
    // The blades slide over one another: a quick bright hiss that sharpens as they close...
    this.noiseVoice(t, 0.05, { type: 'bandpass', f: 4200, f1: 8200, q: 1.1, gain: 0.2, env: this.curve('swell', 1.6, 1.4) })
    // ...and meet with a snick, the steel ringing for a moment.
    const r = 1 + (Math.random() - 0.5) * 0.06
    this.strike(t + 0.034, [[3350 * r, 26, 0.5], [5720 * r, 38, 0.42], [8930 * r, 30, 0.22]], 0.3)
    // The wood: a twig parts with a tick, a branch with a short dry crack.
    this.strike(t + 0.026, [[1250 - 500 * k, 5, 0.5], [2300 - 700 * k, 6, 0.3]], 0.1 + 0.12 * k, { tone: 5000 })
    if (k > 0.15) {
      this.strike(t + 0.022, [[310 - 110 * k, 7, 0.6], [760 - 220 * k, 8, 0.45], [1420 - 300 * k, 6, 0.25]], 0.25 * k + 0.05, { tone: 3500, thud: 500 })
      this.noiseVoice(t + 0.018, 0.05 + 0.05 * k, { type: 'bandpass', f: 1500 - 500 * k, f1: 700, q: 0.8, gain: 0.12 * k, env: this.curve('hit', 0.08, 3) })
    }
  }

  /** Leaves landing: one soft breath of noise, uneven like foliage settling, never a patter of ticks. */
  rustle (amount: number) {
    if (!this.ctx) { return }
    const t = this.now()
    const others = this.voice('rustle', t, 0.25, 5)
    if (others < 0) { return }
    const k = Math.min(1, Math.max(0, amount))
    const g = (0.05 + 0.1 * k) / (1 + others * 0.7)
    const dur = 0.2 + 0.16 * k + Math.random() * 0.06
    const f = 2600 + Math.random() * 1800
    this.noiseVoice(t, dur, { type: 'bandpass', f, f1: f * 0.7, q: 0.6, gain: g, env: this.curve('swell', 0.55, 1.5), lp: 6500 })
    // A second, shorter breath a moment later, higher: the leaves on top.
    this.noiseVoice(t + 0.03 + Math.random() * 0.05, dur * 0.55, { type: 'bandpass', f: f * 1.7, q: 0.9, gain: g * 0.55, env: this.curve('swell', 0.7, 2), lp: 8000 })
  }

  /** Wood landing on wood. */
  knock (amount: number) {
    if (!this.ctx) { return }
    const t = this.now()
    const others = this.voice('knock', t, 0.12, 4)
    if (others < 0) { return }
    const k = Math.min(1, Math.max(0, amount))
    const f = (470 - 190 * k) * (0.9 + Math.random() * 0.2)
    // A stick is a bar: its overtones sit at 2.76 and 5.4 times the fundamental, not 2 and 3.
    this.strike(t, [[f, 9, 0.6], [f * 2.76, 11, 0.32], [f * 5.4, 9, 0.13]], (0.36 + 0.75 * k) / (1 + others * 0.6), { tone: 2600 + 2500 * k, thud: 320 })
  }

  /** Clippings dropped in the basket: a soft landing on woven cane, and the leaves settling. */
  drop () {
    if (!this.ctx) { return }
    const t = this.now()
    this.strike(t, [[150, 3, 0.7], [265, 5, 0.4], [540, 6, 0.16]], 0.9, { tone: 1400, thud: 220 })
    this.noiseVoice(t + 0.01, 0.26, { type: 'bandpass', f: 2100, f1: 1300, q: 0.6, gain: 0.1, env: this.curve('swell', 0.5, 1.4), lp: 5000 })
    this.noiseVoice(t + 0.07, 0.16, { type: 'bandpass', f: 3600, q: 0.9, gain: 0.035, env: this.curve('swell', 0.7, 2), lp: 7000 })
  }

  /** A tool or a switch touched: a small dry tap of wood. */
  click () {
    if (!this.ctx) { return }
    const r = 0.94 + Math.random() * 0.12
    this.strike(this.now(), [[1180 * r, 9, 0.5], [2900 * r, 10, 0.3], [5300 * r, 7, 0.12]], 0.26, { tone: 6000 })
  }

  /**
   * The watering can, for as long as it pours: a hiss of fine spray with
   * droplets pattering on soil. `level` is how hard it is pouring, 0..1.
   */
  setWater (level: number) {
    if (!this.ctx) { return }
    const ctx = this.ctx
    const on = this.waterOn ? level : 0
    const t = this.now()
    if (on > 0.01 && !this.hiss) {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.6
      const g = ctx.createGain(); g.gain.value = 0
      src.connect(f).connect(g).connect(this.sfx)
      src.start(t)
      this.hiss = { src, gain: g, filter: f }
    }
    if (!this.hiss) { return }
    if (on <= 0.01) {
      // Run it down to nothing, and only then stop the source.
      const h = this.hiss; this.hiss = null
      h.gain.gain.cancelScheduledValues(t)
      h.gain.gain.setTargetAtTime(0, t, 0.05)
      h.src.stop(t + 0.6)
      return
    }
    this.hiss.gain.gain.setTargetAtTime(0.1 * on, t, 0.12)
    this.hiss.filter.frequency.setTargetAtTime(1700 + 1100 * on + Math.random() * 300, t, 0.2)
    if (on > 0.05 && t > this.nextPatter) {
      // Drops on soil and moss: small wet taps of noise, each at its own pitch, and now and then a fuller one.
      const n = 1 + Math.floor(on * 3)
      for (let k = 0; k < n; k++) {
        const f0 = 900 + Math.random() * 2600
        this.noiseVoice(t + Math.random() * 0.08, 0.018 + Math.random() * 0.02, { type: 'bandpass', f: f0, f1: f0 * 0.7, q: 2.5, gain: 0.05 * on * (0.5 + Math.random() * 0.5), env: this.curve('hit', 0.12, 2.5) })
      }
      if (Math.random() < 0.3) { this.strike(t + Math.random() * 0.06, [[380 + Math.random() * 300, 5, 0.5]], 0.03 * on, { tone: 1500 }) }
      this.nextPatter = t + 0.07
    }
  }

  setWaterSound (on: boolean) { this.waterOn = on; if (!on) { this.setWater(0) } }

  /**
   * One stroke of the saw. The game calls this at each change of direction
   * and every 0.16 s or so within a stroke; each call is a breath of noise
   * a little longer than that, so strokes run into one another. The teeth
   * make it grainy, the wood gives it its pitch, and the pull (the cutting
   * stroke of a Japanese saw) is lower, longer and fuller than the push.
   */
  rasp (pull: boolean, amount: number) {
    if (!this.ctx) { return }
    const ctx = this.ctx
    const t = this.now()
    const k = Math.min(1, Math.max(0, amount))
    const dur = (pull ? 0.25 : 0.2) + 0.07 * k
    const level = (pull ? 0.6 : 0.42) * (0.75 + 0.35 * k)
    const env = this.curve('swell', pull ? 0.8 : 0.6, 0.8)
    const body = pull ? 1150 - 350 * k : 1750 - 450 * k
    // Teeth passing: the noise is chopped at the rate they meet the wood, quickest mid-stroke.
    const grain = ctx.createGain(); grain.gain.value = 0.62
    const lfo = ctx.createOscillator(); lfo.type = 'triangle'
    const rate = (pull ? 70 : 95) * (0.9 + Math.random() * 0.2)
    lfo.frequency.setValueAtTime(rate * 0.55, t)
    lfo.frequency.linearRampToValueAtTime(rate, t + dur * 0.5)
    lfo.frequency.linearRampToValueAtTime(rate * 0.5, t + dur)
    const depth = ctx.createGain(); depth.gain.value = 0.38
    lfo.connect(depth).connect(grain.gain)
    lfo.start(t); lfo.stop(t + dur + 0.03)
    grain.connect(this.sfx)
    this.noiseVoice(t, dur, { type: 'bandpass', f: body * 0.9, f1: body * 1.1, q: 1.3, gain: level, env, dest: grain, lp: 5200 })
    // The wood answering under the blade, and the fine hiss of the teeth above it.
    this.noiseVoice(t, dur, { type: 'bandpass', f: (pull ? 430 : 520) - 120 * k, q: 3.5, gain: level * 0.55, env, dest: grain })
    this.noiseVoice(t, dur, { type: 'highpass', f: 4800, q: 0.5, gain: level * (pull ? 0.1 : 0.16), env: this.curve('swell', pull ? 0.9 : 0.6, 1.2), lp: 9000 })
  }

  /** A camera shutter: the mirror goes up, the curtain runs, the mirror comes back. */
  shutter () {
    if (!this.ctx) { return }
    const t = this.now()
    this.strike(t, [[1350, 7, 0.5], [2850, 9, 0.4], [4700, 8, 0.25]], 0.4, { tone: 7000, thud: 400 })
    this.noiseVoice(t + 0.012, 0.05, { type: 'bandpass', f: 2600, f1: 1700, q: 1.2, gain: 0.12, env: this.curve('swell', 0.6, 1.2) })
    this.strike(t + 0.062, [[1050, 8, 0.5], [2300, 9, 0.35], [3900, 7, 0.2]], 0.32, { tone: 5500, thud: 300 })
  }

  /** The deer scarer in the garden: a length of bamboo tips over and knocks on stone. */
  thock () {
    if (!this.ctx) { return }
    const t = this.now()
    const f = 540 * (0.97 + Math.random() * 0.06)
    // A stopped tube of bamboo: the air in it and the wall of it both speak.
    this.strike(t, [[f, 16, 0.6], [f * 2.32, 14, 0.3], [f * 3.86, 10, 0.14], [185, 4, 0.35]], 2, { dest: this.far, tone: 4200, thud: 260 })
  }

  /** Something lifted out of the soil with tweezers: grit parting, and the tips touching. */
  pick () {
    if (!this.ctx) { return }
    const t = this.now()
    this.noiseVoice(t, 0.06, { type: 'bandpass', f: 1900, f1: 3600, q: 1.4, gain: 0.16, env: this.curve('swell', 0.6, 1.3) })
    this.strike(t + 0.03, [[5200, 30, 0.4], [7900, 34, 0.3]], 0.09)
  }

  /** Something small set down on soil: fertiliser. Three soft pats, each quieter. */
  pat () {
    if (!this.ctx) { return }
    const t = this.now()
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.085 + Math.random() * 0.012
      const g = 1 - i * 0.25
      this.strike(at, [[165 - i * 12, 2.5, 0.7], [330, 3, 0.3]], 0.75 * g, { tone: 1100, thud: 260 })
      this.noiseVoice(at, 0.045, { type: 'bandpass', f: 1500, f1: 900, q: 0.8, gain: 0.09 * g, env: this.curve('hit', 0.15, 2.5) })
    }
  }

  /** A tree carried across the room: its tray slides over the wood, and is set down. */
  slide () {
    if (!this.ctx) { return }
    const t = this.now()
    this.noiseVoice(t, 0.5, { type: 'bandpass', f: 520, f1: 880, q: 0.7, gain: 0.16, env: this.curve('swell', 0.7, 0.9), lp: 2600 })
    this.noiseVoice(t, 0.5, { type: 'bandpass', f: 2400, q: 0.8, gain: 0.03, env: this.curve('swell', 0.7, 1.2), lp: 5000 })
    this.strike(t + 0.6, [[128, 3, 0.7], [236, 5, 0.4], [610, 6, 0.14]], 0.7, { tone: 1600, thud: 240 })
  }

  /** A glass wind bell, far off: the clapper ticks the rim and the glass sings, its partials beating a little. */
  chime (when?: number) {
    if (!this.ctx) { return }
    const t = when ?? this.now()
    const base = 2100 + Math.random() * 500
    for (const [m, g, d] of [[1, 0.032, 2.3], [1.004, 0.014, 2.1], [1.52, 0.019, 1.6], [2.31, 0.011, 1.1], [3.18, 0.005, 0.7]] as const) {
      this.partial(t, d, base * m, g, this.curve('hit', 0.004 / d, 4.5), this.reverb)
    }
    this.strike(t, [[base * 2.31, 12, 0.5], [base * 3.9, 10, 0.3]], 0.012, { dest: this.reverb })
  }

  // ------------------------------------------------------------ music

  private pluckBuffer (midi: number): AudioBuffer {
    const hit = this.plucks.get(midi)
    if (hit) { return hit }
    const ctx = this.ctx as BaseAudioContext
    const sr = ctx.sampleRate
    const freq = 440 * Math.pow(2, (midi - 69) / 12)
    const N = Math.round(sr / freq)
    const len = Math.floor(sr * 3.6)
    const buf = ctx.createBuffer(1, len, sr)
    const y = buf.getChannelData(0)
    // Excite the string with a filtered noise burst, plucked off-centre so
    // some harmonics are missing, as on a koto.
    let lp = 0
    const pos = Math.floor(N * 0.18)
    const ex = new Float32Array(N)
    for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.55; ex[i] = lp }
    for (let i = 0; i < N; i++) { y[i] = (ex[i] as number) - (ex[(i + pos) % N] as number) * 0.9 }
    const damp = 0.9965 - (midi - 50) * 0.00012
    for (let i = N; i < len; i++) { y[i] = damp * 0.5 * ((y[i - N] as number) + (y[i - N + 1] as number)) }
    // Soften the very first samples so the attack is a pluck, not a click.
    for (let i = 0; i < 64; i++) { y[i] = (y[i] as number) * (i / 64) }
    this.plucks.set(midi, buf)
    return buf
  }

  private pluck (when: number, midi: number, gain: number, bend = 0) {
    const ctx = this.ctx as BaseAudioContext
    const src = ctx.createBufferSource(); src.buffer = this.pluckBuffer(midi)
    if (bend) {
      // Press behind the bridge: the note sags and returns.
      src.playbackRate.setValueAtTime(1, when + 0.12)
      src.playbackRate.linearRampToValueAtTime(Math.pow(2, bend / 12), when + 0.45)
      src.playbackRate.linearRampToValueAtTime(1, when + 1.1)
    }
    const g = ctx.createGain(); g.gain.value = gain
    const pan = ctx.createStereoPanner(); pan.pan.value = (midi - 62) / 40
    src.connect(g).connect(pan)
    pan.connect(this.music); pan.connect(this.reverb)
    src.start(when)
  }

  private flute (when: number, midi: number, dur: number) {
    const ctx = this.ctx as BaseAudioContext
    const f = 440 * Math.pow(2, (midi - 69) / 12)
    const o = ctx.createOscillator(); o.type = 'sine'
    const o2 = ctx.createOscillator(); o2.type = 'triangle'
    // Shakuhachi notes begin flat and are lifted into pitch.
    for (const osc of [o, o2]) {
      osc.frequency.setValueAtTime(f * 0.955, when)
      osc.frequency.exponentialRampToValueAtTime(f, when + 0.5)
      osc.frequency.setValueAtTime(f, when + dur - 0.6)
      osc.frequency.exponentialRampToValueAtTime(f * 0.97, when + dur)
    }
    const vib = ctx.createOscillator(); vib.frequency.value = 4.6
    const vg = ctx.createGain()
    vg.gain.setValueAtTime(0, when); vg.gain.linearRampToValueAtTime(f * 0.012, when + dur * 0.7)
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, when)
    g.gain.exponentialRampToValueAtTime(0.085, when + 0.45)
    g.gain.setValueAtTime(0.085, when + dur - 0.9)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    const g2 = ctx.createGain(); g2.gain.value = 0.25
    o.connect(g); o2.connect(g2).connect(g)
    // Breath: noise blown across the pipe.
    const br = ctx.createBufferSource(); br.buffer = this.noise; br.loop = true
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 1.5
    const bg = ctx.createGain()
    bg.gain.setValueAtTime(0.0001, when)
    bg.gain.exponentialRampToValueAtTime(0.5, when + 0.12)
    bg.gain.exponentialRampToValueAtTime(0.12, when + 0.7)
    bg.gain.setValueAtTime(0.12, when + dur - 0.4)
    bg.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    br.connect(bf).connect(bg).connect(g)
    g.connect(this.music); g.connect(this.reverb)
    for (const s of [o, o2, vib]) { s.start(when); s.stop(when + dur + 0.05) }
    br.start(when); br.stop(when + dur + 0.05)
  }

  private note (deg: number) {
    const oct = Math.floor(deg / SCALE.length)
    return ROOT + 12 * oct + (SCALE[((deg % SCALE.length) + SCALE.length) % SCALE.length] as number)
  }

  private schedule (until?: number) {
    const ctx = this.ctx
    if (!ctx || !this.musicOn) { return }
    const r = this.r
    const horizon = until ?? ctx.currentTime + 0.5
    while (this.nextNote < horizon) {
      const t = this.nextNote
      const roll = r()
      if (roll < 0.14) {
        // A run across the strings.
        const dir = r() < 0.5 ? 1 : -1
        const n = 4 + Math.floor(r() * 3)
        for (let i = 0; i < n; i++) { this.pluck(t + i * rand(r, 0.07, 0.1), this.note(this.degree + dir * i), 0.2 + 0.03 * i) }
        this.degree += dir * (n - 1)
        this.nextNote += rand(r, 2.6, 4.2)
      } else if (roll < 0.3) {
        // Octave with the bass string.
        this.pluck(t, this.note(this.degree - 5), 0.34)
        this.pluck(t + 0.03, this.note(this.degree), 0.26)
        this.nextNote += rand(r, 2.2, 3.4)
      } else if (roll < 0.42) {
        // Silence is part of it.
        this.nextNote += rand(r, 2.5, 4.5)
      } else {
        this.degree += pick(r, [-2, -1, -1, 1, 1, 2, 3, -3])
        this.pluck(t, this.note(this.degree), rand(r, 0.24, 0.36), r() < 0.22 ? pick(r, [1, 2]) : 0)
        this.nextNote += pick(r, [0.62, 1.24, 1.24, 1.86, 2.48]) * rand(r, 0.92, 1.1)
      }
      // Keep the line in the instrument's range, drifting home.
      if (this.degree > 13) { this.degree -= 4 }
      if (this.degree < 3) { this.degree += 4 }
    }
    while (this.nextFlute < horizon) {
      const d = pick(r, [5, 7, 8, 10])
      const dur = rand(r, 3.5, 6)
      this.flute(this.nextFlute, this.note(d) + 12, dur)
      if (r() < 0.5) { this.flute(this.nextFlute + dur * 0.92, this.note(d - 1) + 12, rand(r, 3, 4.5)) }
      this.nextFlute += rand(r, 18, 34)
    }
    while (this.nextChime < horizon) {
      this.chime(this.nextChime)
      if (r() < 0.6) { this.chime(this.nextChime + rand(r, 0.25, 0.7)) }
      this.nextChime += rand(r, 22, 50)
    }
  }
}
