// Lapidary: the three.js scene. One class draws all three subjects: the globe, a figure cut
// from a 3D model, and a single stone. Loaded only in the browser, only when a stage scrolls
// into view, so three.js stays out of the site's main bundle.

import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { META, SPECIES } from './engine'
import type { Packed, SettingReport } from './engine'
import { latLonToVec } from './earth'
import { DEFAULT_PARAMS, ENVIRONMENTS, GEM_BASE, LAYOUT_KEYS, ORBS, QUALITIES } from './params'
import type { GemParams, Subject } from './params'
import type { Job, Reply, StoneInfo } from './worker'

const GLOBE_Y = 1.1

// ---------------------------------------------------------------- shaders

const gemVertex = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2D;
attribute vec2 ref;
uniform sampler2D tStones;
uniform int uWidth;
uniform int uRows;
uniform int uMotion;
uniform float uTime;
uniform float uAssemble;
uniform float uScale;
flat varying ivec2 vAt;
flat varying float vPlane;
flat varying vec3 vNrm;
flat varying vec3 vShift;
varying vec3 vPos;

void main () {
  int gem = int(ref.x + 0.5);
  vAt = ivec2((gem / uRows) * uWidth, gem % uRows);
  vPlane = ref.y;
  vNrm = texelFetch(tStones, vAt + ivec2(${META} + int(ref.y + 0.5), 0), 0).xyz;
  vPos = position;

  // Stones can move, but only by sliding: every corner of a stone gets the same shift, so
  // the planes the fragment shader traces stay valid.
  vec3 shift = vec3(0.0);
  if (uMotion > 0) {
    vec4 c = texelFetch(tStones, vAt + ivec2(2, 0), 0);
    float rnd = texelFetch(tStones, vAt + ivec2(4, 0), 0).w;
    vec3 up = -texelFetch(tStones, vAt + ivec2(${META}, 0), 0).xyz;
    if (uMotion == 1) {
      shift = up * uScale * 0.9 * (0.5 + 0.5 * sin(uTime * 1.3 + rnd * 6.2832));
    } else if (uMotion == 2) {
      float w = sin(c.y * 5.0 - uTime * 2.2 + c.x * 1.5);
      shift = up * uScale * 2.6 * pow(max(w, 0.0), 6.0);
    } else {
      // Assemble: stones arrive from outside, lowest first.
      float start = (c.y * 0.5 + 0.5) * 0.7 + rnd * 0.12;
      float t = clamp((uAssemble - start) / 0.18, 0.0, 1.0);
      float ease = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
      shift = (up * 1.6 + vec3(0.0, 0.5, 0.0)) * (1.0 - ease) + up * uScale * 1.2 * sin(ease * 3.1416) * 0.4;
      if (t <= 0.0) { shift = up * 1e4; }
    }
  }
  vShift = shift;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + shift, 1.0);
}
`

// Everything happens in the subject's own coordinates, where the stones' planes are stored.
const gemFragment = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tStones;
uniform sampler2D tEnv;
uniform sampler2D tBack;
uniform mat4 uMVP;
uniform mat3 uLocalToWorld;
uniform vec3 uCamLocal;
uniform float uBackPass;
uniform int uBounces;
uniform float uRefraction;
uniform float uFire;
uniform float uSaturation;
uniform float uScale;
uniform float uSparkle;
uniform vec2 uLampEdge;
uniform vec3 uLightDir[3];
uniform vec3 uLightColor[3];
uniform vec3 uBaseReflect;
uniform vec3 uBaseDiffuse;
uniform vec3 uBaseTransmit;
uniform vec3 uBaseEmit;
uniform float uBaseIor;
uniform float uRoomGain;
uniform float uRoomCap;

flat varying ivec2 vAt;
flat varying float vPlane;
flat varying vec3 vNrm;
flat varying vec3 vShift;
varying vec3 vPos;

// The room: the HDR photograph plus three small, very bright lamps. The lamps are what
// make the stones flash as they turn.
vec3 room (vec3 dl, float lod) {
  vec3 d = normalize(uLocalToWorld * dl);
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  // Windows in the photograph are far brighter than anything else in it. Left alone they
  // wash whole patches of stones out to white, so the room is capped and the lamps do the flashing.
  vec3 c = min(textureLod(tEnv, uv, lod).rgb, vec3(uRoomCap)) * uRoomGain;
  if (lod < 3.0) {
    for (int i = 0; i < 3; i++) {
      c += uLightColor[i] * uSparkle * smoothstep(uLampEdge.x, uLampEdge.y, dot(d, uLightDir[i]));
    }
  }
  return c;
}

float schlick (float cosTheta, float n1, float n2) {
  float r0 = (n1 - n2) / (n1 + n2);
  r0 *= r0;
  float x = 1.0 - clamp(cosTheta, 0.0, 1.0);
  return r0 + (1.0 - r0) * x * x * x * x * x;
}

// Leave the stone through a facet. Red, green and blue bend by slightly different
// amounts, which is where a diamond's coloured flashes come from.
vec3 leave (vec3 dir, vec3 n, float ior, float spread) {
  vec3 r = refract(dir, -n, ior - spread);
  vec3 g = refract(dir, -n, ior);
  vec3 b = refract(dir, -n, ior + spread);
  vec3 c = vec3(0.0);
  if (dot(g, g) > 0.0) { c.g = room(g, 0.0).g; }
  if (dot(r, r) > 0.0) { c.r = room(r, 0.0).r; } else { c.r = c.g; }
  if (dot(b, b) > 0.0) { c.b = room(b, 0.0).b; } else { c.b = c.g; }
  return c;
}

float hash13 (vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Smooth noise: random values on a grid, blended.
float vnoise (vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

void main () {
  if (uBackPass > 0.5 && dot(vPos, normalize(uCamLocal)) > 0.0) { discard; }

  vec4 info = texelFetch(tStones, vAt, 0);
  vec4 more = texelFetch(tStones, vAt + ivec2(1, 0), 0);
  vec4 where = texelFetch(tStones, vAt + ivec2(2, 0), 0);
  int flags = int(where.w + 0.5);
  float whiteFoil = float((flags / 2) % 2);
  bool hasBase = (flags / 4) % 2 == 0;
  vec3 tint = max(info.rgb, vec3(0.012));
  float ior = 1.0 + (info.a - 1.0) * uRefraction;
  float spread = more.x * uFire;
  int count = int(more.y + 0.5);
  float milk = more.z;
  float play = more.w;
  vec3 absorb = -log(tint) * uSaturation / (uScale * 2.4);

  vec3 cam = uCamLocal - vShift;
  vec3 n = normalize(vNrm);
  vec3 rd = normalize(vPos - cam);
  if (flags % 2 == 1 && vPlane > 0.5) {
    // A polished dome: shade it as the ellipsoid its facets approximate.
    vec4 qa = texelFetch(tStones, vAt + ivec2(3, 0), 0);
    vec4 qb = texelFetch(tStones, vAt + ivec2(4, 0), 0);
    vec3 d = vPos - where.xyz;
    vec3 sm = vec3(qa.x * d.x + qa.w * d.y + qb.x * d.z, qa.w * d.x + qa.y * d.y + qb.y * d.z, qb.x * d.x + qb.y * d.y + qa.z * d.z);
    sm = normalize(sm);
    if (dot(sm, n) > 0.2) { n = sm; }
  }
  if (dot(rd, n) > 0.0) { n = -n; }

  vec3 baseReflect = mix(uBaseReflect, vec3(max(uBaseReflect.r, max(uBaseReflect.g, uBaseReflect.b))) * 1.08, whiteFoil);
  vec3 baseDiffuse = mix(uBaseDiffuse, vec3(max(uBaseDiffuse.r, max(uBaseDiffuse.g, uBaseDiffuse.b))), whiteFoil);

  float fresnel = schlick(dot(-rd, n), 1.0, ior);
  vec3 mirror = room(reflect(rd, n), 0.0);

  vec3 p = vPos;
  vec3 dir = refract(rd, n, 1.0 / ior);
  vec3 through = vec3(1.0);
  vec3 col = vec3(0.0);

  if (milk < 0.98) {
    for (int bounce = 0; bounce < uBounces; bounce++) {
      // Find the facet this ray leaves through: the nearest plane ahead of it.
      float tMin = 1e9;
      int hit = -1;
      vec3 hn = vec3(0.0);
      for (int k = 0; k < count; k++) {
        vec4 pl = texelFetch(tStones, vAt + ivec2(${META} + k, 0), 0);
        float dn = dot(pl.xyz, dir);
        if (dn > 1e-6) {
          float t = (pl.w - dot(pl.xyz, p)) / dn;
          if (t < tMin) { tMin = t; hit = k; hn = pl.xyz; }
        }
      }
      if (hit < 0) { break; }
      float t = max(tMin, 0.0);
      p += dir * t;
      through *= exp(-absorb * t);

      if (hit == 0 && hasBase) {
        // The flat base, resting on whatever the stones are set in.
        col += through * uBaseEmit;
        if (uBaseTransmit.g > 0.0) {
          vec3 o = refract(dir, -hn, ior / uBaseIor);
          if (dot(o, o) > 0.0) {
            float fr = schlick(dot(dir, hn), ior, uBaseIor);
            vec3 seen = room(o, 0.0);
            if (uBackPass < 0.5) {
              // Follow the ray across the inside of the globe and look up what the far
              // wall of stones looks like there.
              vec3 q = p + o * max(-2.0 * dot(p, o), 0.0);
              vec4 clip = uMVP * vec4(q, 1.0);
              vec4 back = texture(tBack, clip.xy / clip.w * 0.5 + 0.5);
              seen = mix(seen, back.rgb, back.a);
            }
            col += through * (1.0 - fr) * uBaseTransmit * seen;
            through *= fr;
          }
        } else {
          vec3 up = -hn;
          vec3 light = room(up, 6.0);
          for (int i = 0; i < 3; i++) {
            light += uLightColor[i] * 0.02 * max(dot(normalize(uLocalToWorld * up), uLightDir[i]), 0.0);
          }
          // That light also crossed the stone on its way in.
          col += through * baseDiffuse * light * pow(tint, vec3(0.5 * uSaturation));
          through *= baseReflect;
        }
        dir = reflect(dir, hn);
      } else {
        vec3 o = refract(dir, -hn, ior);
        if (dot(o, o) > 0.0) {
          float fr = schlick(dot(dir, hn), ior, 1.0);
          col += through * (1.0 - fr) * leave(dir, hn, ior, spread);
          through *= fr;
        }
        // Otherwise the angle is too shallow to escape: total internal reflection.
        dir = reflect(dir, hn);
      }
      if (max(through.r, max(through.g, through.b)) < 0.012) { break; }
    }
    // Whatever is still bouncing around gets a soft, averaged view of the room.
    col += through * room(dir, 3.5) * 0.6;
  }

  if (milk > 0.0 || play > 0.0) {
    // Stones that scatter light inside are lit like a surface, with some of the traced
    // result left in according to how clear they are.
    vec3 nw = normalize(uLocalToWorld * n);
    vec3 light = room(n, 5.5) * 1.3;
    for (int i = 0; i < 3; i++) {
      light += uLightColor[i] * 0.028 * max(dot(nw, uLightDir[i]) * 0.75 + 0.25, 0.0);
    }
    vec3 body = tint * light;
    if (play > 0.0) {
      // Play of colour: soft-edged patches, each flashing one spectral colour that shifts
      // as the view changes. The patches come from smooth noise through the stone.
      float rnd = texelFetch(tStones, vAt + ivec2(4, 0), 0).w;
      vec3 q = mat3(0.8, 0.5, -0.33, -0.6, 0.72, -0.35, 0.06, 0.48, 0.87) * (vPos / uScale * 2.4) + rnd * 37.0;
      float ang = dot(reflect(rd, n), normalize(vec3(0.3, 0.8, 0.5)));
      float hue = 0.45 + vnoise(q * 3.4) * 1.3 + vnoise(q * 8.0) * 0.4 + ang * 0.9;
      float spot = smoothstep(0.54, 0.66, vnoise(q * 5.2 + 11.0) + 0.2 * sin(ang * 5.0 + hue * 4.0));
      vec3 flash = (0.5 + 0.5 * cos(6.28318 * (hue + vec3(0.0, 0.33, 0.67)))) * spot;
      body += flash * play * light * 0.85;
    }
    col = mix(col, body, max(milk, play * 0.6));
  }

  gl_FragColor = vec4(mix(col, mirror, fresnel), 1.0);
}
`

// Seen from the key light: how much light each stone lets through, and in what colour.
// Rendered into a small texture that the spotlight then projects onto the table.
const causticVertex = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2D;
attribute vec2 ref;
uniform sampler2D tStones;
uniform int uWidth;
uniform int uRows;
varying vec3 vTint;
flat varying vec3 vNrm;
void main () {
  int gem = int(ref.x + 0.5);
  ivec2 at = ivec2((gem / uRows) * uWidth, gem % uRows);
  vTint = texelFetch(tStones, at, 0).rgb;
  vNrm = texelFetch(tStones, at + ivec2(${META} + int(ref.y + 0.5), 0), 0).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const causticFragment = /* glsl */`
uniform float uStrength;
varying vec3 vTint;
flat varying vec3 vNrm;
void main () {
  float h = fract(sin(dot(vNrm, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  float focus = 0.6 + 3.2 * pow(h, 4.0);
  gl_FragColor = vec4(mix(vec3(1.0), pow(vTint, vec3(0.18)) * focus, uStrength), 1.0);
}
`

// ---------------------------------------------------------------- scene

export interface GemSceneEvents {
  onProgress?: (message: string, done: number) => void
  onBuilt?: (stats: { stones: number, triangles: number, ms: number, info: StoneInfo | null }) => void
  onReport?: (report: SettingReport) => void
  onFps?: (fps: number, pixelRatio: number, worstMs: number) => void
}

export interface GemSceneOptions {
  subject: Subject
  // Where a figure's model file lives, by name.
  models?: Record<string, string>
}

export class GemScene {
  params: GemParams
  readonly subject: Subject
  // The last measurement, for scripts that drive the stage.
  measured = { fps: 0, pixelRatio: 1, worstMs: 0, stones: 0, triangles: 0, buildMs: 0 }
  private container: HTMLElement
  private events: GemSceneEvents
  private models: Record<string, string>
  private renderer!: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private backScene = new THREE.Scene()
  private causticScene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
  controls!: OrbitControls
  private composer!: EffectComposer
  private bloom!: UnrealBloomPass
  private tilt = new THREE.Group()
  globe = new THREE.Group()
  private backGlobe = new THREE.Group()
  private causticGlobe = new THREE.Group()
  private gemMesh: THREE.Mesh | null = null
  private backMesh: THREE.Mesh | null = null
  private causticMesh: THREE.Mesh | null = null
  private orb: THREE.Mesh | null = null
  private orbMaterial!: THREE.MeshPhysicalMaterial
  private lamp = new THREE.PointLight(0xffb45a, 0, 0, 2)
  private table = new THREE.Group()
  private stand = new THREE.Group()
  private keyLight!: THREE.SpotLight
  private fillLight!: THREE.DirectionalLight
  private shared: Record<string, THREE.IUniform> = {}
  private tracedMaterial!: THREE.ShaderMaterial
  private backMaterial!: THREE.ShaderMaterial
  private causticMaterial!: THREE.ShaderMaterial
  private backTarget!: THREE.WebGLRenderTarget
  private causticTarget!: THREE.WebGLRenderTarget
  private stoneTexture: THREE.DataTexture | null = null
  private envCache = new Map<string, THREE.DataTexture>()
  private worker: Worker | null = null
  private job = 0
  private waiting: (() => void) | null = null
  private packed: Packed | null = null
  private loadedModel = ''
  private bodyRest: Float32Array | null = null
  private lift = 0
  private frame = 0
  private running = false
  private last = 0
  private time = 0
  private assemble = 1
  private pixelRatio = 1
  private maxPixelRatio = 2
  private fpsFrames = 0
  private fpsTime = 0
  private worst = 0
  private slowStreak = 0
  private observer: ResizeObserver | null = null
  private disposed = false
  private black = new THREE.Color(0, 0, 0)
  private flight: { t: number, fromY: number, toY: number, from: THREE.Vector3, to: THREE.Vector3 } | null = null
  private maxRows = 4096

  constructor (container: HTMLElement, options: GemSceneOptions, params: Partial<GemParams> = {}, events: GemSceneEvents = {}) {
    this.container = container
    this.subject = options.subject
    this.models = options.models || {}
    this.params = { ...DEFAULT_PARAMS, ...params }
    this.events = events
  }

  get canvas () { return this.renderer.domElement }

  async init () {
    const quality = QUALITIES[this.params.quality] || QUALITIES.medium!
    this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, quality.pixelRatio)
    this.pixelRatio = this.maxPixelRatio

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })
    this.renderer = renderer
    renderer.setPixelRatio(this.pixelRatio)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    this.container.appendChild(renderer.domElement)
    this.maxRows = Math.min(4096, renderer.capabilities.maxTextureSize)

    const figure = this.subject === 'figure'
    const stone = this.subject === 'stone'
    this.camera.position.set(4.3, 2.2, 4.2)
    if (stone) { this.camera.position.set(2.2, 2.3, 2.9) }
    if (figure) { this.camera.position.set(1.5, 1.4, 3.5) }
    this.controls = new OrbitControls(this.camera, renderer.domElement)
    this.controls.target.set(0, stone ? 0.35 : figure ? 0.8 : GLOBE_Y - 0.12, 0)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.06
    this.controls.enablePan = false
    this.controls.minDistance = stone ? 1.5 : 1.35
    this.controls.maxDistance = 11
    this.controls.maxPolarAngle = Math.PI * 0.497
    this.setImmersive(false)

    this.backTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true })
    this.causticTarget = new THREE.WebGLRenderTarget(768, 768, { depthBuffer: false })
    this.causticTarget.texture.colorSpace = THREE.SRGBColorSpace

    this.buildMaterials()
    this.buildRoom()

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.2, 3.0)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())

    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = event => this.onReply(event.data as Reply)
    this.worker.onerror = () => {
      this.events.onProgress?.('The stone setter could not start', 1)
      this.waiting?.(); this.waiting = null
    }

    this.events.onProgress?.('Loading the room', 0)
    const jobs: Promise<unknown>[] = [this.loadEnvironment(this.params.environment), this.loadWood()]
    if (this.subject === 'globe') { jobs.push(this.loadEarth()) }
    if (figure) { jobs.push(this.loadModel(this.params.model)) }
    await Promise.all(jobs)
    if (this.disposed) { return }

    this.applyParams()
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(this.container)
    this.resize()
    await this.rebuild()
  }

  // ---- loading

  private async loadEnvironment (key: string) {
    const env = ENVIRONMENTS[key] || ENVIRONMENTS.lounge!
    let texture = this.envCache.get(env.file)
    if (!texture) {
      texture = await new HDRLoader().loadAsync(`${GEM_BASE}/${env.file}`)
      texture.mapping = THREE.EquirectangularReflectionMapping
      // Mipmaps give the shader cheap blurred views of the room for soft light.
      texture.generateMipmaps = true
      texture.minFilter = THREE.LinearMipmapLinearFilter
      texture.wrapS = THREE.RepeatWrapping
      texture.needsUpdate = true
      this.envCache.set(env.file, texture)
    }
    if (this.disposed) { return }
    this.scene.background = texture
    this.scene.environment = texture
    this.backScene.environment = texture
    this.shared.tEnv!.value = texture
  }

  private async loadEarth () {
    try {
      const read = async (file: string) => {
        const img = new Image()
        img.src = `${GEM_BASE}/${file}`
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0)
        return ctx.getImageData(0, 0, canvas.width, canvas.height)
      }
      const [relief, color] = await Promise.all([read('earth-relief.webp'), read('earth-color.jpg')])
      this.post({
        id: 0,
        kind: 'earth-data',
        data: { relief: relief.data, rw: relief.width, rh: relief.height, color: color.data, cw: color.width, ch: color.height }
      })
    } catch { /* without the map the globe is set with stones at random */ }
  }

  private async loadWood () {
    const loader = new THREE.TextureLoader()
    const load = async (name: string, srgb: boolean) => {
      const t = await loader.loadAsync(`${GEM_BASE}/wood/wood_table_001_${name}_1k.jpg`)
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(2, 2)
      t.anisotropy = 8
      if (srgb) { t.colorSpace = THREE.SRGBColorSpace }
      return t
    }
    try {
      const [map, normalMap] = await Promise.all([load('diff', true), load('nor_gl', false)])
      const material = (this.table.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
      material.map = map; material.normalMap = normalMap
      material.color.set(0xd8c8b8)
      material.normalScale.set(0.35, 0.35)
      material.needsUpdate = true
    } catch { /* the table stays plain brown */ }
  }

  // A figure: read the model, stand it on the table, and hand its triangles to the worker.
  private async loadModel (name: string) {
    const url = this.models[name]
    if (!url || this.loadedModel === name) { return }
    this.events.onProgress?.('Loading the model', 0)
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js')
    ])
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const gltf = await loader.loadAsync(url)
    if (this.disposed) { return }
    gltf.scene.updateMatrixWorld(true)
    const positions: number[] = []
    const normals: number[] = []
    const colors: number[] = []
    const indices: number[] = []
    const v = new THREE.Vector3()
    const c = new THREE.Color()
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) { return }
      const g = mesh.geometry
      const pos = g.getAttribute('position')
      const col = g.getAttribute('color')
      const nor = g.getAttribute('normal')
      const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
      const base = positions.length / 3
      const flat = (mesh.material as THREE.MeshStandardMaterial).color
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
        positions.push(v.x, v.y, v.z)
        if (nor) { v.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize() } else { v.set(0, 0, 0) }
        normals.push(v.x, v.y, v.z)
        if (col) { c.fromBufferAttribute(col, i) } else { c.copy(flat || new THREE.Color(0.8, 0.7, 0.3)) }
        // Vertex colours arrive linear; the stone tables are written in sRGB.
        c.convertLinearToSRGB()
        colors.push(c.r, c.g, c.b)
      }
      const idx = g.getIndex()
      if (idx) {
        for (let i = 0; i < idx.count; i++) { indices.push(base + idx.getX(i)) }
      } else {
        for (let i = 0; i < pos.count; i++) { indices.push(base + i) }
      }
    })
    // Stand it on the table: feet on y = 0, centred, about two units tall.
    const box = new THREE.Box3()
    for (let i = 0; i < positions.length; i += 3) { box.expandByPoint(v.set(positions[i]!, positions[i + 1]!, positions[i + 2]!)) }
    const size = box.getSize(new THREE.Vector3())
    const mid = box.getCenter(new THREE.Vector3())
    const k = 2.1 / Math.max(size.y, size.x * 1.15, size.z * 1.15)
    const position = new Float32Array(positions.length)
    for (let i = 0; i < positions.length; i += 3) {
      position[i] = (positions[i]! - mid.x) * k
      position[i + 1] = (positions[i + 1]! - box.min.y) * k
      position[i + 2] = (positions[i + 2]! - mid.z) * k
    }
    const index = new Uint32Array(indices)
    const hasNormals = normals.some(x => x !== 0)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position.slice(), 3))
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    if (hasNormals) { geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3)) } else { geometry.computeVertexNormals() }
    this.bodyRest = position
    if (this.orb) { this.orb.removeFromParent(); this.orb.geometry.dispose() }
    this.orb = new THREE.Mesh(geometry, this.orbMaterial)
    this.orb.castShadow = true
    this.orb.renderOrder = -1
    this.globe.add(this.orb)
    this.loadedModel = name
    this.post({ id: 0, kind: 'figure-data', key: name, mesh: { position: position.slice(), index: index.slice(), color: new Float32Array(colors), normal: hasNormals ? new Float32Array(normals) : null } })
  }

  // ---- construction

  private buildMaterials () {
    const s = this.shared
    s.tStones = { value: null }
    s.uWidth = { value: 1 }
    s.uRows = { value: 1 }
    s.tEnv = { value: null }
    s.tBack = { value: this.backTarget.texture }
    s.uMVP = { value: new THREE.Matrix4() }
    s.uLocalToWorld = { value: new THREE.Matrix3() }
    s.uCamLocal = { value: new THREE.Vector3() }
    s.uBounces = { value: 5 }
    s.uRefraction = { value: 1 }
    s.uFire = { value: 1 }
    s.uSaturation = { value: 1 }
    s.uScale = { value: 0.03 }
    s.uSparkle = { value: 1 }
    s.uLampEdge = { value: new THREE.Vector2(0.9988, 0.9996) }
    s.uLightDir = { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }
    s.uLightColor = { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }
    s.uBaseReflect = { value: new THREE.Color() }
    s.uBaseDiffuse = { value: new THREE.Color() }
    s.uBaseTransmit = { value: new THREE.Color() }
    s.uBaseEmit = { value: new THREE.Color() }
    s.uBaseIor = { value: 1 }
    s.uRoomGain = { value: 1.25 }
    s.uRoomCap = { value: 4 }
    s.uMotion = { value: 0 }
    s.uTime = { value: 0 }
    s.uAssemble = { value: 1 }

    this.tracedMaterial = new THREE.ShaderMaterial({
      uniforms: { ...s, uBackPass: { value: 0 } }, vertexShader: gemVertex, fragmentShader: gemFragment
    })
    this.backMaterial = new THREE.ShaderMaterial({
      // The back pass draws into tBack, so it must not also read from it.
      uniforms: { ...s, uBackPass: { value: 1 }, tBack: { value: null } }, vertexShader: gemVertex, fragmentShader: gemFragment
    })
    this.causticMaterial = new THREE.ShaderMaterial({
      uniforms: { tStones: s.tStones, uWidth: s.uWidth, uRows: s.uRows, uStrength: { value: 1 } },
      vertexShader: causticVertex,
      fragmentShader: causticFragment,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  }

  private buildRoom () {
    // Table
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.5, 0.22, 96, 1),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.55, metalness: 0, envMapIntensity: 0.9 })
    )
    top.position.y = -0.11
    top.receiveShadow = true
    this.table.add(top)
    this.scene.add(this.table)

    this.orbMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffc558, roughness: 0.2, metalness: 1 })
    this.orbMaterial.name = 'orb'
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 1 })

    if (this.subject === 'globe') {
      // A small brass ring so the globe has something to sit in.
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 24, 96), brass)
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.065
      ring.castShadow = true
      ring.receiveShadow = true
      this.stand.add(ring)
      this.tilt.position.set(0, GLOBE_Y, 0)
      this.tilt.rotation.z = -23.4 * Math.PI / 180
      this.globe.rotation.y = 0.4
      this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.9985, 128, 80), this.orbMaterial)
      this.orb.renderOrder = -1
      this.globe.add(this.orb)
    } else if (this.subject === 'figure') {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.09, 96), brass)
      plinth.position.y = 0.045
      plinth.castShadow = true
      plinth.receiveShadow = true
      this.stand.add(plinth)
      this.tilt.position.set(0, 0.085, 0)
    } else {
      // One stone, on a dish of whatever metal is chosen.
      this.orb = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.38, 0.07, 96), this.orbMaterial)
      this.orb.position.y = -0.035
      this.orb.receiveShadow = true
      this.globe.add(this.orb)
      this.tilt.position.set(0, 0.075, 0)
    }
    this.scene.add(this.stand)
    this.tilt.add(this.globe)
    this.scene.add(this.tilt)
    this.backScene.add(this.backGlobe)
    this.causticScene.add(this.causticGlobe)
    this.backGlobe.matrixAutoUpdate = false
    this.causticGlobe.matrixAutoUpdate = false
    this.tilt.add(this.lamp)

    // Lights. The key light throws the shadow and carries the caustic texture; all three
    // also appear inside the gem shader as small bright lamps.
    const key = new THREE.SpotLight(0xfff1dc, 130, 0, 0.26, 0.5, 2)
    key.castShadow = true
    const quality = QUALITIES[this.params.quality] || QUALITIES.medium!
    key.shadow.mapSize.set(quality.shadow, quality.shadow)
    key.shadow.camera.near = 3
    key.shadow.camera.far = 14
    key.shadow.bias = -0.0004
    key.shadow.radius = 5
    key.map = this.causticTarget.texture
    this.keyLight = key
    this.scene.add(key, key.target)
    this.fillLight = new THREE.DirectionalLight(0xcfe0ff, 0.5)
    this.fillLight.position.set(-4, 3, -2)
    this.scene.add(this.fillLight)
  }

  private post (job: Job, transfer: Transferable[] = []) {
    this.worker?.postMessage(job, transfer)
  }

  // Ask the worker to set the stones again. Resolves when the new stones are on screen.
  rebuild (): Promise<void> {
    const p = this.params
    const id = ++this.job
    const set = { count: p.count, seed: p.seed, variety: p.variety, gap: p.gap, height: p.height, irregularity: p.irregularity, fill: p.fill, facets: p.facets }
    if (this.subject === 'globe') {
      this.post({ id, kind: 'globe', set, earth: { palette: p.palette, cutMix: p.cutMix, detail: p.detail, relief: p.relief }, maxRows: this.maxRows })
    } else if (this.subject === 'figure') {
      this.post({ id, kind: 'figure', key: p.model, set, figure: { palette: p.palette, cutMix: p.cutMix, detail: p.detail, match: p.match }, maxRows: this.maxRows })
    } else {
      this.post({ id, kind: 'stone', recipe: { ...p.recipe, color: p.recipe.color ? [...p.recipe.color] : null } })
    }
    return new Promise((resolve) => { this.waiting = resolve })
  }

  private onReply (reply: Reply) {
    if (this.disposed || reply.id !== this.job) { return }
    if (reply.kind === 'progress') {
      this.events.onProgress?.(reply.label, reply.done)
    } else if (reply.kind === 'packed') {
      this.lift = reply.info?.lift || 0
      this.show(reply.packed)
      Object.assign(this.measured, { stones: reply.packed.stones, triangles: reply.packed.triangles, buildMs: reply.ms })
      this.events.onBuilt?.({ stones: reply.packed.stones, triangles: reply.packed.triangles, ms: reply.ms, info: reply.info })
      this.waiting?.(); this.waiting = null
    } else if (reply.kind === 'report') {
      this.events.onReport?.(reply.report)
    } else {
      this.events.onProgress?.(reply.message, 1)
      this.waiting?.(); this.waiting = null
    }
  }

  private show (packed: Packed) {
    for (const mesh of [this.gemMesh, this.backMesh, this.causticMesh]) { mesh?.removeFromParent() }
    this.gemMesh?.geometry.dispose()
    this.stoneTexture?.dispose()
    this.packed = packed

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(packed.position, 3))
    geometry.setAttribute('ref', new THREE.BufferAttribute(packed.ref, 2))
    geometry.setIndex(new THREE.BufferAttribute(packed.index, 1))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.subject === 'globe' ? 0 : 1, 0), 3)

    const texture = new THREE.DataTexture(packed.table, packed.width * packed.blocks, packed.rows, THREE.RGBAFormat, THREE.FloatType)
    texture.needsUpdate = true
    this.stoneTexture = texture
    this.shared.tStones!.value = texture
    this.shared.uWidth!.value = packed.width
    this.shared.uRows!.value = packed.rows
    this.shared.uScale!.value = packed.scale

    if (this.subject === 'figure' && this.orb && this.bodyRest) {
      // The stones rest on the model's surface, so the metal body is drawn a little smaller.
      const pos = this.orb.geometry.getAttribute('position') as THREE.BufferAttribute
      const nor = this.orb.geometry.getAttribute('normal')
      const inset = packed.scale * 0.42
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i, this.bodyRest[i * 3]! - nor.getX(i) * inset, this.bodyRest[i * 3 + 1]! - nor.getY(i) * inset, this.bodyRest[i * 3 + 2]! - nor.getZ(i) * inset)
      }
      pos.needsUpdate = true
    }
    this.gemMesh = new THREE.Mesh(geometry, this.tracedMaterial)
    // A loose stone stands on its culet.
    this.gemMesh.position.y = this.subject === 'stone' ? this.lift : 0
    this.backMesh = new THREE.Mesh(geometry, this.backMaterial)
    this.causticMesh = new THREE.Mesh(geometry, this.causticMaterial)
    this.causticMesh.position.y = this.gemMesh.position.y
    // Stones slide about when animated, so never cull them by their resting place.
    this.gemMesh.frustumCulled = false
    this.globe.add(this.gemMesh)
    this.backGlobe.add(this.backMesh)
    this.causticGlobe.add(this.causticMesh)
    if (this.params.motion === 'assemble') { this.assemble = 0 }
    this.applyParams()
    if (!this.running) { this.render(0) }
  }

  // ---- parameters

  async set (patch: Partial<GemParams>) {
    const before = this.params
    this.params = { ...before, ...patch }
    const p = this.params
    if (patch.quality && patch.quality !== before.quality && QUALITIES[patch.quality]) {
      const q = QUALITIES[patch.quality]!
      p.count = this.subject === 'figure' ? q.figure : q.globe
      p.facets = q.facets
      p.bounces = q.bounces
      this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, q.pixelRatio)
      this.pixelRatio = this.maxPixelRatio
      this.keyLight.shadow.mapSize.set(q.shadow, q.shadow)
      this.keyLight.shadow.map?.dispose()
      this.keyLight.shadow.map = null
      this.resize()
    }
    if (patch.orb && patch.orb !== before.orb && ORBS[patch.orb]) {
      p.orbColor = ORBS[patch.orb]!.color
      p.glow = ORBS[patch.orb]!.glow
    }
    if (patch.environment && patch.environment !== before.environment) {
      await this.loadEnvironment(patch.environment)
    }
    if (patch.motion === 'assemble') { this.assemble = 0 }
    if (this.subject === 'figure' && p.model !== before.model) { await this.loadModel(p.model) }
    const again = this.subject === 'stone'
      ? JSON.stringify(p.recipe) !== JSON.stringify(before.recipe)
      : LAYOUT_KEYS.some(k => p[k] !== before[k])
    if (again) { await this.rebuild() } else { this.applyParams() }
  }

  private applyParams () {
    const p = this.params
    const s = this.shared
    s.uBounces!.value = Math.round(p.bounces)
    s.uRefraction!.value = p.refraction
    s.uFire!.value = p.fire
    s.uSaturation!.value = p.saturation
    s.uSparkle!.value = p.sparkle / Math.max(0.35, p.lampSize)
    s.uRoomGain!.value = 1.6 * p.roomLight
    s.uMotion!.value = p.motion === 'breathe' ? 1 : p.motion === 'wave' ? 2 : p.motion === 'assemble' ? 3 : 0

    // The lamps. Their angular size sets how sharp the flashes are.
    const radius = 2.4 * Math.PI / 180 * Math.max(0.2, p.lampSize)
    ;(s.uLampEdge!.value as THREE.Vector2).set(Math.cos(radius * 1.2), Math.cos(radius * 0.7))
    const dirs = s.uLightDir!.value as THREE.Vector3[]
    const cols = s.uLightColor!.value as THREE.Color[]
    const base: [number, number, [number, number, number]][] = [
      // azimuth and elevation in degrees, then colour
      [82, 48, [46, 42, 36]],
      [-62, 33.4, [22, 27, 38]],
      [-165, 53, [30, 26, 20]]
    ]
    base.forEach(([az, el, c], i) => {
      const a = (az + p.lampAngle) * Math.PI / 180
      const e = Math.min(88, Math.max(6, el + p.lampHeight)) * Math.PI / 180
      dirs[i]!.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a))
      cols[i]!.setRGB(c[0] * (1 + 0.28 * p.warmth), c[1], c[2] * (1 - 0.28 * p.warmth))
    })
    const centre = this.subject === 'globe' ? GLOBE_Y : this.subject === 'figure' ? 1.1 : 0.2
    this.keyLight.position.copy(dirs[0]!).multiplyScalar(7.8).add(new THREE.Vector3(0, centre, 0))
    this.keyLight.target.position.set(0, centre - 0.5, 0)
    this.keyLight.intensity = 130 * p.keyLight
    this.keyLight.color.setRGB(1 + 0.1 * p.warmth, 0.945, 0.86 - 0.14 * p.warmth)
    this.fillLight.intensity = 0.5 * p.roomLight

    const orb = ORBS[p.orb] || ORBS.gold!
    const color = new THREE.Color(p.orbColor)
    const clear = orb.kind === 'clear' || orb.kind === 'none'
    const reflect = s.uBaseReflect!.value as THREE.Color
    const diffuse = s.uBaseDiffuse!.value as THREE.Color
    const transmit = s.uBaseTransmit!.value as THREE.Color
    const emit = s.uBaseEmit!.value as THREE.Color
    reflect.setScalar(0); diffuse.setScalar(0); transmit.setScalar(0)
    if (orb.kind === 'metal') {
      // The stones are foil-backed, as jewellers did for centuries: mostly a neutral mirror
      // with a little of the metal's colour, so blue stones over gold do not turn muddy.
      const foil = color.clone().lerp(new THREE.Color(1, 1, 1), 0.7)
      reflect.copy(foil).multiplyScalar(0.8)
      diffuse.copy(foil).multiplyScalar(0.14)
    } else if (orb.kind === 'matte') {
      diffuse.copy(color).multiplyScalar(orb.albedo)
      // A dark, polished orb still mirrors the room; a pale matte one mostly scatters it.
      reflect.setScalar(0.04 + 0.3 * (1 - orb.roughness) * (1 - Math.max(color.r, color.g, color.b)))
    } else {
      transmit.copy(color).lerp(new THREE.Color(1, 1, 1), 0.5)
    }
    emit.copy(color).multiplyScalar(p.glow)
    s.uBaseIor!.value = orb.ior

    const m = this.orbMaterial
    m.color.copy(color)
    // Metal seen between stones sits in their shadow. Nothing here casts that shadow, so
    // the metal is simply drawn darker than the foil the stones rest on.
    if (orb.kind === 'metal' && this.subject !== 'stone') { m.color.multiplyScalar(0.38) }
    m.metalness = orb.kind === 'metal' ? 1 : 0
    m.roughness = orb.roughness
    m.emissive.copy(color)
    m.emissiveIntensity = p.glow
    m.transparent = orb.kind === 'clear'
    m.opacity = orb.kind === 'clear' ? 0.16 : 1
    m.depthWrite = orb.kind !== 'clear'
    m.clearcoat = orb.kind === 'matte' ? 0.6 : 0
    if (this.orb) {
      this.orb.visible = orb.kind !== 'none'
      this.orb.castShadow = !clear && this.subject !== 'stone'
    }
    this.lamp.color.copy(color)
    this.lamp.intensity = p.glow * 3
    this.causticMaterial.uniforms.uStrength!.value = clear ? 1 : 0
    // Clear orbs let the key light through the stones; otherwise the stones shade the table.
    if (this.gemMesh) { this.gemMesh.castShadow = !clear }

    this.table.visible = p.table
    this.stand.visible = p.table
    this.scene.backgroundBlurriness = p.backgroundBlur
    this.scene.backgroundIntensity = 0.75 * p.roomLight
    this.scene.environmentIntensity = 0.85 * p.roomLight
    this.renderer.toneMappingExposure = p.exposure
    this.bloom.strength = p.bloom
    this.bloom.enabled = p.bloom > 0.01
    if (!this.running) { this.render(0) }
  }

  // Inline, a vertical swipe scrolls the page and the wheel is left alone.
  // Full screen, the stage gets every gesture.
  setImmersive (on: boolean) {
    this.controls.enableZoom = on
    this.renderer.domElement.style.touchAction = on ? 'none' : 'pan-y'
  }

  // Turn the globe so a place faces the camera, and move in. Distance is from the centre.
  lookAt (lat: number, lon: number, distance = 2.1) {
    if (this.subject !== 'globe') { return }
    const p = new THREE.Vector3(...latLonToVec(lat, lon))
    const cam = this.camera.position.clone().sub(this.tilt.position)
    // Try every half degree of spin and keep the one that brings the place closest to the camera.
    let best = 0; let bestDot = -2
    const dir = cam.clone().setY(0).normalize()
    const q = new THREE.Vector3()
    for (let k = 0; k < 720; k++) {
      const turn = k * Math.PI / 360
      q.copy(p).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).applyEuler(this.tilt.rotation)
      const d = q.clone().setY(0).normalize().dot(dir)
      if (d > bestDot) { bestDot = d; best = turn }
    }
    q.copy(p).applyAxisAngle(new THREE.Vector3(0, 1, 0), best).applyEuler(this.tilt.rotation)
    // Look from straight above the place where the table allows, a little higher for the far south.
    const elevation = Math.max(0.12, Math.asin(Math.max(-1, Math.min(1, q.y))))
    const flat = Math.cos(elevation)
    const to = new THREE.Vector3(dir.x * flat, Math.sin(elevation), dir.z * flat).multiplyScalar(distance).add(this.tilt.position)
    let fromY = this.globe.rotation.y % (Math.PI * 2)
    if (best - fromY > Math.PI) { fromY += Math.PI * 2 }
    if (fromY - best > Math.PI) { fromY -= Math.PI * 2 }
    this.params.spin = 0
    this.flight = { t: 0, fromY, toY: best, from: this.camera.position.clone(), to }
    if (!this.running) {
      this.flight.t = 1
      this.render(0)
    }
  }

  // ---- rendering

  resize () {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(this.pixelRatio)
    this.composer.setSize(w, h)
    this.backTarget.setSize(Math.round(w * this.pixelRatio), Math.round(h * this.pixelRatio))
    this.camera.aspect = w / h
    // Keep the whole subject in view on tall, narrow screens.
    this.camera.fov = w < h ? Math.min(60, 34 * Math.pow(h / w, 0.75)) : 34
    this.camera.updateProjectionMatrix()
    if (!this.running) { this.render(0) }
  }

  start () {
    if (this.running || this.disposed) { return }
    this.running = true
    this.last = performance.now()
    const loop = (now: number) => {
      if (!this.running) { return }
      this.frame = requestAnimationFrame(loop)
      const raw = (now - this.last) / 1000
      const dt = Math.min(0.1, raw)
      this.last = now
      this.render(dt)
      this.measure(raw)
    }
    this.frame = requestAnimationFrame(loop)
  }

  stop () {
    this.running = false
    cancelAnimationFrame(this.frame)
  }

  // Count frames. If asked to, drop the resolution when they get slow and bring it back
  // when there is room.
  private measure (dt: number) {
    this.fpsFrames++
    this.fpsTime += dt
    this.worst = Math.max(this.worst, dt * 1000)
    if (this.fpsTime < 0.5) { return }
    const fps = this.fpsFrames / this.fpsTime
    const worst = this.worst
    this.fpsFrames = 0; this.fpsTime = 0; this.worst = 0
    if (this.params.autoResolution) {
      if (fps < 28 && this.pixelRatio > 0.6) {
        if (++this.slowStreak >= 3) {
          this.pixelRatio = Math.max(0.6, this.pixelRatio * 0.8)
          this.slowStreak = 0
          this.resize()
        }
      } else {
        this.slowStreak = 0
        if (fps > 55 && this.pixelRatio < this.maxPixelRatio) {
          this.pixelRatio = Math.min(this.maxPixelRatio, this.pixelRatio * 1.12)
          this.resize()
        }
      }
    } else if (this.pixelRatio !== this.maxPixelRatio) {
      this.pixelRatio = this.maxPixelRatio
      this.resize()
    }
    Object.assign(this.measured, { fps, pixelRatio: this.pixelRatio, worstMs: worst })
    this.events.onFps?.(fps, this.pixelRatio, worst)
  }

  render (dt: number) {
    if (!this.gemMesh || this.disposed) { return }
    const renderer = this.renderer
    this.time += dt
    this.globe.rotation.y += dt * this.params.spin
    if (this.flight) {
      const f = this.flight
      f.t = Math.min(1, f.t + dt / 1.4)
      const e = f.t * f.t * (3 - 2 * f.t)
      this.globe.rotation.y = f.fromY + (f.toY - f.fromY) * e
      this.camera.position.lerpVectors(f.from, f.to, e)
      if (f.t >= 1) { this.flight = null }
    }
    if (this.assemble < 1) { this.assemble = Math.min(1, this.assemble + dt / 5) }
    this.shared.uTime!.value = this.time
    this.shared.uAssemble!.value = this.assemble
    this.controls.update()
    this.scene.updateMatrixWorld()
    this.camera.updateMatrixWorld()

    const world = this.globe.matrixWorld
    this.backGlobe.matrix.copy(world); this.backGlobe.matrixWorldNeedsUpdate = true
    this.causticGlobe.matrix.copy(world); this.causticGlobe.matrixWorldNeedsUpdate = true
    const s = this.shared
    ;(s.uLocalToWorld!.value as THREE.Matrix3).setFromMatrix4(world)
    ;(s.uCamLocal!.value as THREE.Vector3).copy(this.camera.position).applyMatrix4(world.clone().invert())
    ;(s.uMVP!.value as THREE.Matrix4).multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(world)

    const seeThrough = this.subject === 'globe' && (s.uBaseTransmit!.value as THREE.Color).g > 0
    const previous = renderer.getClearColor(new THREE.Color())
    const previousAlpha = renderer.getClearAlpha()

    if (seeThrough) {
      // The far wall of stones, drawn on its own so the near stones can look through to it.
      renderer.setRenderTarget(this.backTarget)
      renderer.setClearColor(this.black, 0)
      renderer.clear()
      renderer.render(this.backScene, this.camera)
    }

    // What the key light sees. The spotlight projects this onto whatever it lights.
    const shadowCamera = this.keyLight.shadow.camera
    this.keyLight.shadow.updateMatrices(this.keyLight)
    renderer.setRenderTarget(this.causticTarget)
    renderer.setClearColor(0xffffff, 1)
    renderer.clear()
    if (seeThrough) { renderer.render(this.causticScene, shadowCamera) }
    renderer.setRenderTarget(null)
    renderer.setClearColor(previous, previousAlpha)

    this.composer.render(dt)
  }

  // Play the assemble animation again from the start.
  replay () { this.assemble = 0 }

  // ---- output

  async screenshot (type = 'image/png', quality = 0.92): Promise<Blob | null> {
    this.render(0)
    return await new Promise(resolve => this.renderer.domElement.toBlob(resolve, type, quality))
  }

  // The piece as a .glb file: every stone with a glass-like material per species, and what it sits on.
  async exportGLB (): Promise<Blob> {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
    const packed = this.packed!
    const root = new THREE.Group()
    root.name = 'lapidary'
    const triangles = packed.index.length / 3
    const position = new Float32Array(triangles * 9)
    const normal = new Float32Array(triangles * 9)
    // Order the triangles by species, so each species is one material group.
    const order = new Uint32Array(triangles)
    for (let t = 0; t < triangles; t++) { order[t] = t }
    const speciesOf = (t: number) => packed.species[packed.ref[packed.index[t * 3]! * 2]!]!
    order.sort((a, b) => speciesOf(a) - speciesOf(b))
    const geometry = new THREE.BufferGeometry()
    const materials: THREE.MeshPhysicalMaterial[] = []
    let start = 0; let current = -1
    const rowOf = (gem: number) => ((gem % packed.rows) * packed.width * packed.blocks + Math.floor(gem / packed.rows) * packed.width) * 4
    for (let k = 0; k < triangles; k++) {
      const t = order[k]!
      const sp = speciesOf(t)
      if (sp !== current) {
        if (current >= 0) { geometry.addGroup(start, k * 3 - start, materials.length - 1) }
        const g = SPECIES[sp]!
        const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: g.milk > 0.4 ? 0.25 : 0, metalness: 0, transmission: 1 - g.milk, ior: g.ior })
        m.name = g.key
        const tint = new THREE.Color().setRGB(g.color[0], g.color[1], g.color[2], THREE.SRGBColorSpace)
        if (g.milk > 0.4) { m.color.copy(tint) } else { m.attenuationColor = tint }
        m.thickness = packed.scale * 1.6
        m.attenuationDistance = packed.scale * 2.2
        m.dispersion = g.dispersion * 20 / (g.ior - 1)
        materials.push(m)
        start = k * 3; current = sp
      }
      for (let c = 0; c < 3; c++) {
        const v = packed.index[t * 3 + c]!
        position.set(packed.position.subarray(v * 3, v * 3 + 3), k * 9 + c * 3)
        const o = rowOf(packed.ref[v * 2]!) + (META + packed.ref[v * 2 + 1]!) * 4
        normal.set(packed.table.subarray(o, o + 3), k * 9 + c * 3)
      }
    }
    if (current >= 0) { geometry.addGroup(start, triangles * 3 - start, materials.length - 1) }
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
    const gems = new THREE.Mesh(geometry, materials)
    gems.name = 'stones'
    root.add(gems)
    if (this.orb?.visible) {
      const orb = new THREE.Mesh(this.orb.geometry, this.orbMaterial)
      orb.position.copy(this.orb.position)
      orb.name = 'setting'
      root.add(orb)
    }
    const buffer = await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer
    geometry.dispose()
    return new Blob([buffer], { type: 'model/gltf-binary' })
  }

  dispose () {
    this.disposed = true
    this.stop()
    this.worker?.terminate()
    this.observer?.disconnect()
    this.controls?.dispose()
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      mesh.geometry?.dispose()
    })
    for (const t of this.envCache.values()) { t.dispose() }
    this.stoneTexture?.dispose()
    this.backTarget?.dispose()
    this.causticTarget?.dispose()
    this.composer?.dispose()
    this.renderer?.dispose()
    this.renderer?.domElement.remove()
  }
}
