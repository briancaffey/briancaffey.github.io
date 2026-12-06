// All sound is synthesised with the Web Audio API: no samples are loaded.
// Effects are short noise bursts and damped tones; the music is a generative
// piece for plucked strings (Karplus-Strong) and a breathy flute, wandering
// over the miyako-bushi pentatonic scale.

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

  private build (ctx: BaseAudioContext) {
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14; comp.ratio.value = 4
    this.master = ctx.createGain(); this.master.gain.value = 0.9
    this.master.connect(comp).connect(ctx.destination)
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master)
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.master)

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
    const sfxWet = ctx.createGain(); sfxWet.gain.value = 0.12
    this.sfx.connect(sfxWet).connect(this.reverb)
  }

  setSfxVolume (v: number) { this.sfxVol = v; if (this.ctx) { this.sfx.gain.value = v } }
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

  private burst (when: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, dest: AudioNode = this.sfx) {
    const ctx = this.ctx as BaseAudioContext
    const src = ctx.createBufferSource(); src.buffer = this.noise
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, when)
    g.gain.exponentialRampToValueAtTime(gain, when + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    src.connect(f).connect(g).connect(dest)
    src.start(when, Math.random() * 1.5, dur + 0.02)
  }

  private tone (when: number, dur: number, f0: number, f1: number, gain: number, type: OscillatorType = 'sine', dest: AudioNode = this.sfx) {
    const ctx = this.ctx as BaseAudioContext
    const o = ctx.createOscillator(); o.type = type
    o.frequency.setValueAtTime(f0, when)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), when + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, when)
    g.gain.exponentialRampToValueAtTime(gain, when + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    o.connect(g).connect(dest)
    o.start(when); o.stop(when + dur + 0.02)
  }

  // ------------------------------------------------------------ effects

  /** Shears closing. `thickness` 0..1 adds the crack of heavier wood. */
  snip (thickness: number) {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.burst(t, 0.03, 'highpass', 2600, 0.7, 0.5)
    this.tone(t, 0.07, 3300, 3100, 0.05)
    this.tone(t, 0.09, 5100, 4900, 0.03)
    this.burst(t + 0.05, 0.025, 'bandpass', 1900, 1.2, 0.3)
    this.tone(t + 0.05, 0.05, 1500, 1300, 0.04)
    if (thickness > 0.15) {
      this.burst(t, 0.07 + thickness * 0.08, 'lowpass', 900 - thickness * 400, 0.8, 0.5 * thickness + 0.15)
      this.tone(t, 0.09, 190 - thickness * 60, 90, 0.35 * thickness)
    }
  }

  /** Leaves landing. */
  rustle (amount: number) {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    const n = 3 + Math.floor(amount * 9)
    for (let i = 0; i < n; i++) {
      this.burst(t + Math.random() * 0.22, 0.03 + Math.random() * 0.06, 'bandpass', 2400 + Math.random() * 4200, 0.9, (0.05 + 0.16 * amount) * (0.5 + Math.random() * 0.5))
    }
  }

  /** Wood landing on wood. */
  knock (amount: number) {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    const f = 420 - amount * 180 + Math.random() * 60
    this.tone(t, 0.07, f, f * 0.7, 0.12 + 0.25 * amount)
    this.burst(t, 0.02, 'lowpass', 1500, 0.7, 0.1 + 0.2 * amount)
  }

  /** Clippings dropped in the basket. */
  drop () {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.tone(t, 0.12, 150, 80, 0.25)
    this.burst(t, 0.1, 'bandpass', 700, 0.6, 0.18)
    for (let i = 0; i < 4; i++) { this.burst(t + 0.03 + Math.random() * 0.15, 0.04, 'bandpass', 2500 + Math.random() * 2500, 1, 0.06) }
  }

  click () {
    if (!this.ctx) { return }
    this.tone(this.ctx.currentTime, 0.035, 950, 520, 0.09, 'triangle')
  }

  /**
   * The watering can, for as long as it pours: a hiss of fine spray with
   * droplets pattering on soil. `level` is how hard it is pouring, 0..1.
   */
  setWater (level: number) {
    if (!this.ctx) { return }
    const ctx = this.ctx
    const on = this.waterOn ? level : 0
    if (on > 0.01 && !this.hiss) {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 0.5
      const g = ctx.createGain(); g.gain.value = 0
      src.connect(f).connect(g).connect(this.sfx)
      src.start()
      this.hiss = { src, gain: g, filter: f }
    }
    if (!this.hiss) { return }
    const t = ctx.currentTime
    this.hiss.gain.gain.setTargetAtTime(0.11 * on, t, 0.12)
    this.hiss.filter.frequency.setTargetAtTime(2400 + 1400 * on + Math.random() * 500, t, 0.2)
    if (on > 0.05 && t > this.nextPatter) {
      // A few drops, each a short rising blip, quieter than before.
      const n = 1 + Math.floor(on * 3)
      for (let k = 0; k < n; k++) {
        const f0 = 520 + Math.random() * 900
        this.tone(t + Math.random() * 0.08, 0.035, f0, f0 * 1.8, 0.018 * on)
      }
      this.nextPatter = t + 0.07
    }
    if (on <= 0.01 && this.hiss.gain.gain.value < 0.002) {
      this.hiss.src.stop(); this.hiss.src.disconnect(); this.hiss = null
    }
  }

  setWaterSound (on: boolean) { this.waterOn = on; if (!on) { this.setWater(0) } }

  /** One stroke of the saw: a rasp, lower on the pull than on the push. */
  rasp (pull: boolean, amount: number) {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.burst(t, 0.09 + 0.05 * amount, 'bandpass', pull ? 1500 : 2300, 1.6, 0.22 + 0.2 * amount)
    this.burst(t, 0.07, 'highpass', 5200, 0.7, 0.05)
  }

  /** A camera shutter. */
  shutter () {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.burst(t, 0.018, 'highpass', 3000, 0.7, 0.35)
    this.burst(t + 0.07, 0.03, 'bandpass', 1800, 1.2, 0.3)
    this.tone(t + 0.07, 0.04, 900, 500, 0.06, 'triangle')
  }

  /** The deer scarer in the garden: a length of bamboo tips over and knocks on stone. */
  thock () {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.tone(t, 0.16, 520, 300, 0.2, 'sine', this.reverb)
    this.tone(t, 0.1, 1040, 700, 0.06, 'sine', this.reverb)
    this.burst(t, 0.03, 'bandpass', 1200, 1.2, 0.12, this.reverb)
  }

  /** Something lifted out of the soil with tweezers. */
  pick () {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.burst(t, 0.03, 'bandpass', 3200, 2, 0.12)
    this.tone(t, 0.03, 1400, 1900, 0.03)
  }

  /** Something small set down on soil: fertiliser. */
  pat () {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    for (let i = 0; i < 3; i++) {
      this.tone(t + i * 0.07, 0.05, 230 - i * 20, 150, 0.1)
      this.burst(t + i * 0.07, 0.03, 'bandpass', 900, 0.8, 0.07)
    }
  }

  /** Paper sliding: a tree carried across the room. */
  slide () {
    if (!this.ctx) { return }
    const t = this.ctx.currentTime
    this.burst(t, 0.5, 'bandpass', 700, 0.5, 0.07)
    this.tone(t + 0.62, 0.09, 170, 110, 0.16)
  }

  /** A glass wind bell, far off. */
  chime (when?: number) {
    if (!this.ctx) { return }
    const t = when ?? this.ctx.currentTime
    const base = 2100 + Math.random() * 500
    for (const [m, g, d] of [[1, 0.035, 2.2], [1.52, 0.02, 1.6], [2.31, 0.012, 1.1]] as const) {
      this.tone(t, d, base * m, base * m * 0.999, g, 'sine', this.reverb)
    }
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
