// Materials, textures and leaf shapes shared by every tree in the room.
// Each species gets one bark material and each foliage texture one leaf
// material, however many trees use them.

import {
  MeshStandardMaterial, MeshDepthMaterial, RGBADepthPacking, DoubleSide, Vector2, Vector3, Color, InstancedMesh, InstancedBufferAttribute,
  type BufferGeometry, type Texture
} from 'three'
import { SPECIES, type SpeciesId, type BarkId, type FoliageLook, type FoliageKind } from './species'
import { barkSurface, foliageTexture, type Surface, type FoliageTexture } from './textures'
import { foliageGeometry, foliageCount, layoutFoliage } from './treeMesh'
import type { TNode } from './tree'

export class TreeAssets {
  /** Shared shader inputs: time for the breeze, and where the sun is. */
  readonly uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSun: { value: 1 },
    uBreeze: { value: 1 }
  }

  readonly capMat = new MeshStandardMaterial({ color: '#e6cfa4', roughness: 0.75 })
  private surfaces = new Map<BarkId, Surface>()
  private barks = new Map<SpeciesId, { surface: Surface, mat: MeshStandardMaterial }>()
  private leafTex = new Map<FoliageTexture, Texture>()
  private leafMats = new Map<FoliageTexture, { mat: MeshStandardMaterial, depth: MeshDepthMaterial }>()
  private leafGeo = new Map<FoliageKind, BufferGeometry>()

  bark (species: SpeciesId): MeshStandardMaterial {
    let b = this.barks.get(species)
    if (!b) {
      const sp = SPECIES[species]
      const recipe = sp.bark ?? (species as BarkId)
      let surface = this.surfaces.get(recipe)
      if (!surface) { surface = barkSurface(recipe, 11); this.surfaces.set(recipe, surface) }
      const mat = new MeshStandardMaterial({ map: surface.map, normalMap: surface.normalMap, roughness: surface.roughness, color: sp.barkTint ?? '#ffffff' })
      mat.normalScale = new Vector2(1.5, 1.5)
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aTint;\nattribute float aMoss;\nvarying vec3 vTint;\nvarying float vMoss;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint;\nvMoss = aMoss;')
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vTint;\nvarying float vMoss;')
          .replace('#include <map_fragment>', [
            '#include <map_fragment>',
            'float lum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));',
            // Low on an old trunk moss fills the fissures and lichen dusts the ridges.
            '#ifdef USE_MAP',
            'float patchy = texture2D(map, vMapUv * 0.23 + 0.37).g + texture2D(map, vMapUv * 0.61).r * 0.5;',
            'float green = smoothstep(0.78, 1.15, vMoss * (0.4 + patchy * 0.8) + (0.25 - lum) * 0.5);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.23, 0.07) * (0.6 + lum * 2.2), green * 0.7);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.63, 0.52), vMoss * smoothstep(1.05, 1.3, patchy) * (1.0 - green) * 0.3);',
            '#endif',
            // Deadwood bleaches to silver; this year's overlong shoots show
            // cool; the part about to be cut glows warm.
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.6, 0.55) * (0.5 + lum * 1.6), vTint.y * 0.92);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.35, 0.75, 1.0), vTint.z * 0.55);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.4, 0.16), vTint.x * 0.5);'
          ].join('\n'))
      }
      b = { surface, mat }
      this.barks.set(species, b)
    }
    return b.mat
  }

  private leafMaterial (key: FoliageTexture) {
    let m = this.leafMats.get(key)
    if (!m) {
      let t = this.leafTex.get(key)
      if (!t) { t = foliageTexture(key); this.leafTex.set(key, t) }
      const u = this.uniforms
      // A breeze: each card rocks a little about its base, out of step with its neighbours.
      const sway = [
        '#include <begin_vertex>',
        '#ifdef USE_INSTANCING',
        'float ph = dot(instanceMatrix[3].xyz, vec3(37.0, 17.0, 29.0));',
        'float sw = (sin(uTime * 0.9 + ph) + 0.5 * sin(uTime * 1.7 + ph * 1.7)) * uBreeze;',
        // The free end moves most: every cluster is attached at y = 0.
        'float free = max(position.y, 0.0);',
        'transformed.x += sw * 0.014 * free;',
        'transformed.z += sw * 0.009 * free * cos(ph);',
        '#endif'
      ].join('\n')
      // A mass of foliage is lit as one rounded thing: each card's normal
      // leans toward the direction out of the pad it belongs to.
      const round = [
        '#include <defaultnormal_vertex>',
        '#ifdef USE_INSTANCING',
        'vec3 padN = normalMatrix * aPad.xyz;',
        'transformedNormal = normalize(mix(transformedNormal * (dot(transformedNormal, padN) < 0.0 ? -1.0 : 1.0), padN, 0.35 + 0.4 * aPad.w));',
        '#endif'
      ].join('\n')
      const mat = new MeshStandardMaterial({ map: t, alphaTest: 0.4, side: DoubleSide, roughness: 0.72, metalness: 0 })
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = u.uTime; shader.uniforms.uBreeze = u.uBreeze
        shader.uniforms.uSunDir = u.uSunDir; shader.uniforms.uSun = u.uSun
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uBreeze;\nattribute vec4 aPad;')
          .replace('#include <begin_vertex>', sway)
          .replace('#include <defaultnormal_vertex>', round)
        // Leaves are thin: seen against the sun they glow with the light coming through.
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform float uSun;')
          // Both faces of a card take the pad's light, not a mirrored copy of it.
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
          .replace('#include <emissivemap_fragment>', [
            '#include <emissivemap_fragment>',
            'float through = pow(clamp(dot(normalize(vViewPosition), -uSunDir), 0.0, 1.0), 2.0);',
            'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.7) * through * uSun * 0.55;'
          ].join('\n'))
      }
      const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: t, alphaTest: 0.4 })
      m = { mat, depth }
      this.leafMats.set(key, m)
    }
    return m
  }

  /** An instanced mesh of leaf cards for a set of nodes, or null if they carry none. */
  makeFoliage (nodes: TNode[], look: FoliageLook, origin: Vector3, health: number, spare: number): { mesh: InstancedMesh | null, map: Int32Array } {
    const count = foliageCount(nodes, look)
    if (!count) { return { mesh: null, map: new Int32Array(0) } }
    let geo = this.leafGeo.get(look.kind)
    if (!geo) { geo = foliageGeometry(look.kind); this.leafGeo.set(look.kind, geo) }
    const m = this.leafMaterial(look.texture)
    // Each tree's foliage carries its own per-cluster data, so it has its own copy of the shape.
    const size = Math.ceil(count * spare)
    const own = geo.clone()
    own.setAttribute('aPad', new InstancedBufferAttribute(new Float32Array(size * 4), 4))
    const mesh = new InstancedMesh(own, m.mat, size)
    mesh.addEventListener('dispose', () => own.dispose())
    mesh.customDepthMaterial = m.depth
    mesh.castShadow = true; mesh.receiveShadow = true
    mesh.setColorAt(0, new Color(1, 1, 1))
    mesh.userData = { kind: look.kind, tex: look.texture }
    const map = layoutFoliage(mesh, nodes, look, origin, health)
    return { mesh, map }
  }

  dispose () {
    this.capMat.dispose()
    for (const b of this.barks.values()) { b.mat.dispose() }
    for (const x of this.surfaces.values()) { x.map.dispose(); x.normalMap.dispose() }
    for (const t of this.leafTex.values()) { t.dispose() }
    for (const m of this.leafMats.values()) { m.mat.dispose(); m.depth.dispose() }
    for (const g of this.leafGeo.values()) { g.dispose() }
  }
}
