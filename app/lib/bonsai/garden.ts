// The garden beyond the veranda: a bamboo grove that moves in the wind,
// moss, raked gravel, stepping stones, a stone lantern and a water basin.
// It is only ever seen through the open screen, so everything here is
// cheap: a few instanced meshes and no shadows.

import {
  Group, Mesh, InstancedMesh, PlaneGeometry, CylinderGeometry, SphereGeometry, BoxGeometry, ConeGeometry, LatheGeometry,
  MeshStandardMaterial, MeshBasicMaterial, PointsMaterial, Points, BufferGeometry, BufferAttribute, Matrix4, Quaternion, Vector3, Vector2, Euler, Color, DoubleSide, BackSide,
  type Material, type IUniform
} from 'three'
import { makeRng, rand, lerp, noise3 } from './rng'
import { lump } from './pot'
import type { Season } from './species'
import { skyTexture, mossSurface, gravelSurface, stoneSurface, bambooSurface, bambooLeafTexture, type Surface } from './textures'

export interface Garden {
  group: Group
  setSun (v: number): void
  setSeason (season: Season): void
  /** Advance what moves. Returns true on the frame the deer scarer knocks. */
  update (time: number, dt: number): boolean
  dispose (): void
}

export type Wind = Record<'uTime' | 'uBreeze' | 'uSunDir' | 'uSun', IUniform>

/** Ground level outside: the room's floor is raised above it. */
const GY = -1.35

export function buildGarden (seed: number, edge: number, wind: Wind): Garden {
  const g = new Group()
  const r = makeRng(seed)
  const disposables: Array<{ dispose(): void }> = []
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x }
  /** Materials that should pick up light from the open sky. */
  const lit: MeshStandardMaterial[] = []

  const std = (s: Surface, repeat: [number, number], sky: number, extra: Record<string, unknown> = {}) => {
    const map = keep(s.map.clone()); const nm = keep(s.normalMap.clone())
    map.repeat.set(repeat[0], repeat[1]); nm.repeat.set(repeat[0], repeat[1])
    const m = keep(new MeshStandardMaterial({ map, normalMap: nm, roughness: s.roughness, emissiveMap: map, emissive: new Color('#ffffff'), ...extra }))
    m.userData.sky = sky
    lit.push(m)
    return m
  }
  const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number) => {
    const m = new Mesh(keep(geo), mat)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }

  const moss = mossSurface(seed + 1); const gravel = gravelSurface(seed + 2); const stone = stoneSurface(seed + 3); const cane = bambooSurface(seed + 4)
  for (const s of [moss, gravel, stone, cane]) { keep(s.map); keep(s.normalMap) }

  // ------------------------------------------------------------ far distance
  const skyMat = keep(new MeshBasicMaterial({ map: keep(skyTexture(seed + 5)), side: BackSide }))
  add(new CylinderGeometry(30, 30, 26, 40, 1, true, Math.PI * 0.95, Math.PI * 1.1), skyMat, edge + 4, 7, 0)

  // ------------------------------------------------------------ ground
  const mossMat = std(moss, [20, 38], 0.1, { color: '#b9c9a0' })
  const ground = add(new PlaneGeometry(16, 30, 24, 40), mossMat, edge - 8, GY, 0)
  ground.rotation.x = -Math.PI / 2
  // Gentle mounds, so the moss is not a billiard table.
  const gp = ground.geometry.getAttribute('position')
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i); const y = gp.getY(i)
    gp.setZ(i, Math.max(0, noise3(x * 0.35, y * 0.35, 3, seed)) * 0.5 * Math.min(1, Math.max(0, (-x - 1) / 3)))
  }
  ground.geometry.computeVertexNormals()
  const gravelMat = std(gravel, [3, 12], 0.12, { color: '#b8b2a2' })
  const bed = add(new PlaneGeometry(3.6, 30), gravelMat, edge - 1.8, GY + 0.012, 0)
  bed.rotation.x = -Math.PI / 2

  const stoneMat = std(stone, [1.5, 1.5], 0.1, { color: '#c9c9c0' })
  const rockGeo = keep(lump(3, 0.2, seed + 21))
  const stepGeo = keep(lump(3, 0.08, seed + 22))
  const collar = std(moss, [2, 1], 0.08, { color: '#6f8f58' })
  const collarGeo = keep(lump(2, 0.2, seed + 23))
  const rock = (x: number, z: number, s: number, flat: number) => {
    // Set a third of the way into the ground, as garden stones are, with moss grown up to it.
    const m = add(flat < 0.4 ? stepGeo : rockGeo, stoneMat, x, GY + s * flat * 0.3, z)
    const wide = s * rand(r, 0.8, 1.1)
    m.scale.set(s, s * flat, wide)
    m.rotation.y = rand(r, 0, 6.28)
    if (flat < 0.4) { return }
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + rand(r, -0.2, 0.2)
      const c = add(collarGeo, collar, x + Math.cos(a) * s * 0.95, GY + 0.02, z + Math.sin(a) * wide * 0.95)
      const k = rand(r, 0.16, 0.3) * s
      c.scale.set(k * 1.5, k * 0.45, k * 1.5)
    }
  }
  // Stepping stones wander from the veranda toward the grove.
  for (let i = 0; i < 6; i++) { rock(edge - 0.9 - i * 0.95, -0.9 + Math.sin(i * 1.1) * 0.55 - i * 0.12, rand(r, 0.36, 0.46), 0.22) }
  rock(edge - 4.6, -4.3, 1.1, 0.7); rock(edge - 5.6, -3.6, 0.6, 0.6); rock(edge - 3.9, 2.9, 0.8, 0.65)

  // Clipped azaleas.
  const shrubMat = std(moss, [9, 6], 0.08, { color: '#5f8052' })
  for (const [x, z, s] of [[-3.6, -3.1, 0.9], [-4.5, 1.9, 1.1], [-5.3, 2.8, 0.8], [-2.9, 3.9, 0.7], [-6.1, -5.4, 1.2]] as const) {
    const m = add(new SphereGeometry(1, 14, 10), shrubMat, edge + x, GY + s * 0.3, z)
    m.scale.set(s, s * 0.62, s * 0.9)
  }

  // ------------------------------------------------------------ stone lantern
  const lx = edge - 3.3; const lz = -1.9
  const hexa = (rTop: number, rBot: number, h: number, y: number) => add(new CylinderGeometry(rTop, rBot, h, 6), stoneMat, lx, GY + y + h / 2, lz)
  hexa(0.42, 0.5, 0.16, 0)
  add(new CylinderGeometry(0.13, 0.17, 1.05, 10), stoneMat, lx, GY + 0.16 + 0.525, lz)
  hexa(0.44, 0.3, 0.14, 1.21)
  hexa(0.3, 0.3, 0.42, 1.35)
  const lampMat = keep(new MeshBasicMaterial({ color: '#ffd68a' }))
  for (let i = 0; i < 6; i += 2) {
    const a = i * Math.PI / 3 + Math.PI / 6
    const w = add(new PlaneGeometry(0.2, 0.26), lampMat, lx + Math.sin(a) * 0.262, GY + 1.56, lz + Math.cos(a) * 0.262)
    w.rotation.y = a
  }
  add(new ConeGeometry(0.72, 0.34, 6), stoneMat, lx, GY + 1.77 + 0.17, lz)
  add(new SphereGeometry(0.1, 10, 8), stoneMat, lx, GY + 2.16, lz)

  // ------------------------------------------------------------ water basin
  const bx = edge - 2.5; const bz = 0.9
  const basinPts = [[0, 0], [0.42, 0], [0.5, 0.14], [0.48, 0.36], [0.4, 0.38], [0.36, 0.26], [0, 0.24]].map(([x, y]) => new Vector2(x, y))
  add(new LatheGeometry(basinPts, 20), stoneMat, bx, GY, bz)
  const waterMat = keep(new MeshStandardMaterial({ color: '#2c3a36', roughness: 0.05, metalness: 0.6 }))
  const water = add(new CylinderGeometry(0.385, 0.385, 0.01, 20), waterMat, bx, GY + 0.33, bz)
  void water
  const caneMat = std(cane, [1, 2], 0.1)
  const spout = add(new CylinderGeometry(0.03, 0.03, 0.75, 8), caneMat, bx - 0.32, GY + 0.66, bz + 0.1)
  spout.rotation.z = -1.15
  add(new CylinderGeometry(0.045, 0.045, 0.95, 8), caneMat, bx - 0.62, GY + 0.47, bz + 0.1)

  // ------------------------------------------------------------ bamboo
  // Wind: the whole grove leans with height, each stem a little out of step.
  const sway = [
    'vec4 mvPosition = vec4( transformed, 1.0 );',
    '#ifdef USE_INSTANCING',
    'mvPosition = instanceMatrix * mvPosition;',
    '#endif',
    `float hgt = max(mvPosition.y - (${GY.toFixed(2)}), 0.0);`,
    'float ph = mvPosition.x * 0.31 + mvPosition.z * 0.23;',
    'float bend = hgt * hgt * 0.0011 * uBreeze;',
    'mvPosition.x += (sin(uTime * 0.45 + ph) + 0.4 * sin(uTime * 1.1 + ph * 2.3)) * bend * 0.45;',
    'mvPosition.z += cos(uTime * 0.38 + ph * 1.3) * bend * 0.7;',
    'FLUTTER',
    'mvPosition = modelViewMatrix * mvPosition;',
    'gl_Position = projectionMatrix * mvPosition;'
  ].join('\n')
  const windy = (mat: MeshStandardMaterial, flutter: string, extra?: (shader: { vertexShader: string, fragmentShader: string }) => void) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = wind.uTime; shader.uniforms.uBreeze = wind.uBreeze
      shader.uniforms.uSunDir = wind.uSunDir; shader.uniforms.uSun = wind.uSun
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uBreeze;')
        .replace('#include <project_vertex>', sway.replace('FLUTTER', flutter))
      extra?.(shader)
    }
  }

  const culmMat = std(cane, [1, 1], 0.1, { roughness: 0.4 })
  windy(culmMat, '', (shader) => {
    // One texture tile per internode, however tall the stem.
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', [
      '#include <uv_vertex>',
      '#ifdef USE_INSTANCING',
      'float tall = length(instanceMatrix[1].xyz) * 1.4;',
      'vMapUv.y *= tall;',
      '#ifdef USE_NORMALMAP',
      'vNormalMapUv.y *= tall;',
      '#endif',
      '#ifdef USE_EMISSIVEMAP',
      'vEmissiveMapUv.y *= tall;',
      '#endif',
      '#endif'
    ].join('\n'))
  })
  const culmGeo = keep(new CylinderGeometry(0.72, 1, 1, 9, 1, true))
  culmGeo.translate(0, 0.5, 0)

  const leafTex = keep(bambooLeafTexture(seed + 6))
  const leafMat = keep(new MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: DoubleSide, roughness: 0.6 }))
  windy(leafMat, 'mvPosition.x += sin(uTime * 1.3 + ph * 9.0 + position.y * 3.0) * 0.012 * uBreeze * uv.y;', (shader) => {
    // Thin leaves against the sky: the light comes through them.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform float uSun;')
      .replace('#include <emissivemap_fragment>', [
        '#include <emissivemap_fragment>',
        'float through = pow(clamp(dot(normalize(vViewPosition), -uSunDir), 0.0, 1.0), 1.5);',
        'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.98, 0.7) * (0.05 + through * 0.5) * uSun;'
      ].join('\n'))
  })
  const leafGeo = keep(new PlaneGeometry(1, 1, 1, 2))
  leafGeo.translate(0, 0.5, 0)
  // Droop toward the tip.
  const lp = leafGeo.getAttribute('position')
  for (let i = 0; i < lp.count; i++) { lp.setZ(i, -0.22 * lp.getY(i) * lp.getY(i)) }
  leafGeo.computeVertexNormals()

  const stems: Array<{ x: number, z: number, h: number, rad: number }> = []
  const place = (n: number, x0: number, x1: number, z0: number, z1: number) => {
    for (let i = 0; i < n; i++) {
      stems.push({ x: edge + rand(r, x0, x1), z: rand(r, z0, z1), h: rand(r, 8, 12.5), rad: rand(r, 0.07, 0.125) })
    }
  }
  place(46, -11.5, -6.2, -9, 5.5)
  place(7, -5.6, -4.6, -7.5, -4.4)
  place(5, -5.8, -4.8, 2.6, 5.5)

  const culms = new InstancedMesh(culmGeo, culmMat, stems.length)
  const perStem = 30
  const leaves = new InstancedMesh(leafGeo, leafMat, stems.length * perStem)
  const m4 = new Matrix4(); const q = new Quaternion(); const q2 = new Quaternion(); const p = new Vector3(); const s = new Vector3(); const col = new Color()
  const tip = new Vector3(); const out = new Vector3(); const up = new Vector3(0, 1, 0)
  let k = 0
  stems.forEach((st, i) => {
    const lean = new Euler(rand(r, -0.07, 0.07), rand(r, 0, 6.28), rand(r, -0.07, 0.07))
    q.setFromEuler(lean)
    culms.setMatrixAt(i, m4.compose(p.set(st.x, GY, st.z), q, s.set(st.rad, st.h, st.rad)))
    culms.setColorAt(i, col.setHSL(rand(r, 0.2, 0.27), rand(r, 0.35, 0.6), rand(r, 0.3, 0.46)))
    for (let j = 0; j < perStem; j++) {
      // Sprays leave the stem in the upper two thirds, most of them near the top.
      const f = 1 - 0.68 * Math.pow(r(), 1.4)
      tip.set(0, st.h * f, 0).applyQuaternion(q)
      const a = rand(r, 0, 6.28)
      out.set(Math.cos(a), rand(r, -0.35, 0.5), Math.sin(a)).normalize()
      q2.setFromUnitVectors(up, out)
      const size = rand(r, 1.1, 1.9) * lerp(1.1, 0.75, f)
      leaves.setMatrixAt(k, m4.compose(p.set(st.x + tip.x, GY + tip.y, st.z + tip.z), q2, s.set(size, size, size)))
      leaves.setColorAt(k, col.setHSL(rand(r, 0.22, 0.31), rand(r, 0.45, 0.7), rand(r, 0.2, 0.36)))
      k++
    }
  })
  culms.frustumCulled = false; leaves.frustumCulled = false
  g.add(culms, leaves)

  // A fence at the back of the grove.
  const fenceMat = std(cane, [1, 3], 0.06, { color: '#6a5a3a' })
  const pole = keep(new CylinderGeometry(0.035, 0.035, 2.2, 6))
  const fence = new InstancedMesh(pole, fenceMat, 90)
  for (let i = 0; i < 90; i++) {
    fence.setMatrixAt(i, m4.compose(p.set(edge - 12.2, GY + 1.1, -13 + i * 0.3), q.identity(), s.set(1, 1, 1)))
  }
  fence.frustumCulled = false
  g.add(fence)
  for (const y of [0.5, 1.2, 1.9]) {
    const rail = add(new CylinderGeometry(0.04, 0.04, 27, 6), fenceMat, edge - 12.15, GY + y, 0.5)
    rail.rotation.x = Math.PI / 2
  }

  // The lip of the veranda, seen from inside as a dark edge.
  add(new BoxGeometry(0.12, 0.5, 30), stoneMat, edge - 0.06, GY + 0.25, 0)

  // ------------------------------------------------------------ deer scarer
  // Shishi-odoshi: a length of bamboo on a pivot fills from the spout, tips,
  // empties, and knocks on a stone as it swings back.
  const sx = bx + 0.7; const sz = bz + 0.9
  for (const dz of [-0.09, 0.09]) { add(new CylinderGeometry(0.03, 0.03, 0.6, 8), caneMat, sx, GY + 0.3, sz + dz) }
  const arm = new Group()
  arm.position.set(sx, GY + 0.5, sz)
  const tube = new Mesh(keep(new CylinderGeometry(0.045, 0.045, 0.95, 10)), caneMat)
  tube.rotation.z = Math.PI / 2
  tube.position.x = 0.14
  arm.add(tube)
  g.add(arm)
  const knock = add(stepGeo, stoneMat, sx + 0.55, GY + 0.04, sz)
  knock.scale.set(0.2, 0.09, 0.2)
  const feed = add(new CylinderGeometry(0.022, 0.022, 0.7, 8), caneMat, sx - 0.3, GY + 0.86, sz)
  feed.rotation.z = -1.25
  add(new CylinderGeometry(0.03, 0.03, 0.95, 8), caneMat, sx - 0.6, GY + 0.47, sz)
  let knocked = false

  // ------------------------------------------------------------ the air
  // Something is always falling or drifting out there: petals in spring,
  // fireflies on a summer evening, leaves in autumn, snow in winter.
  const nDrift = 220
  const dp = new Float32Array(nDrift * 3)
  const dseed = new Float32Array(nDrift)
  for (let i = 0; i < nDrift; i++) {
    dp[i * 3] = edge - rand(r, 0.3, 8); dp[i * 3 + 1] = GY + rand(r, 0, 6); dp[i * 3 + 2] = rand(r, -6, 4)
    dseed[i] = r() * 100
  }
  const driftGeo = keep(new BufferGeometry())
  driftGeo.setAttribute('position', new BufferAttribute(dp, 3))
  const driftMat = keep(new PointsMaterial({ color: '#ffd0dc', size: 0.07, transparent: true, opacity: 0.9, depthWrite: false }))
  const drift = new Points(driftGeo, driftMat)
  drift.frustumCulled = false
  g.add(drift)
  let season: Season = 'spring'
  let sunNow = 1

  g.traverse((o) => { o.castShadow = false; o.receiveShadow = false })
  g.updateMatrixWorld(true)

  return {
    group: g,
    setSun (v: number) {
      sunNow = v
      for (const m of lit) { m.emissiveIntensity = (m.userData.sky as number) * lerp(0.03, 1, v) }
      skyMat.color.setScalar(lerp(0.035, 0.95, v)).lerp(col.set('#ffb070').multiplyScalar(lerp(0.035, 0.95, v)), Math.max(0, 0.5 - v) * 1.2)
      lampMat.color.set('#ffd68a').multiplyScalar(lerp(2.4, 0.5, v))
    },
    setSeason (next: Season) { season = next },
    update (time: number, dt: number) {
      // The deer scarer: nine seconds filling, then over and back.
      const ph = (time % 11) / 11
      const rest = -0.42
      let a = rest
      if (ph > 0.8 && ph < 0.87) { a = lerp(rest, 0.5, (ph - 0.8) / 0.07) } else if (ph >= 0.87 && ph < 0.93) { a = 0.5 } else if (ph >= 0.93 && ph < 0.97) { a = lerp(0.5, rest, (ph - 0.93) / 0.04) }
      arm.rotation.z = -a
      const hit = ph >= 0.97 && !knocked
      knocked = ph >= 0.97
      // The air.
      const firefly = season === 'summer' && sunNow < 0.35
      const falling = season !== 'summer'
      drift.visible = falling || firefly
      if (drift.visible) {
        driftMat.color.set(firefly ? '#d8ff7a' : season === 'spring' ? '#ffb4c8' : season === 'autumn' ? '#e8862a' : '#ffffff')
        driftMat.size = firefly ? 0.07 : season === 'winter' ? 0.04 : 0.05
        driftMat.opacity = firefly ? 0.5 + 0.5 * Math.sin(time * 2) : 0.9
        const fall = firefly ? 0 : season === 'winter' ? 0.35 : 0.55
        for (let i = 0; i < nDrift; i++) {
          const k = dseed[i] as number
          let y = (dp[i * 3 + 1] as number) - fall * dt * (0.6 + (k % 1) * 0.8) + (firefly ? Math.sin(time * 0.7 + k) * 0.004 : 0)
          if (y < GY) { y = GY + 6 }
          dp[i * 3 + 1] = firefly ? Math.min(y, GY + 2.2) : y
          dp[i * 3] = (dp[i * 3] as number) + Math.sin(time * 0.6 + k) * 0.004
          dp[i * 3 + 2] = (dp[i * 3 + 2] as number) + Math.cos(time * 0.5 + k * 1.7) * 0.004
        }
        driftGeo.getAttribute('position').needsUpdate = true
      }
      return hit
    },
    dispose () { for (const d of disposables) { d.dispose() } }
  }
}
