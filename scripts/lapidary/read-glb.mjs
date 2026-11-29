// Reads the triangles and vertex colours out of one of the site's compressed .glb models,
// without a browser, so the Node scripts can set a figure with stones the way the page does.
import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const NORMS = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }

export async function readGlb (file) {
  await MeshoptDecoder.ready
  const glb = readFileSync(file)
  const jsonLength = glb.readUInt32LE(12)
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString())
  const bin = glb.subarray(20 + jsonLength + 8)
  const view = (i) => {
    const v = json.bufferViews[i]
    const ext = v.extensions?.EXT_meshopt_compression
    if (!ext) { return new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength) }
    const out = new Uint8Array(ext.count * ext.byteStride)
    MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength), ext.mode, ext.filter)
    return out
  }
  const accessor = (i) => {
    const a = json.accessors[i]
    const bytes = view(a.bufferView)
    const Type = TYPES[a.componentType]
    const size = SIZES[a.type]
    const stride = json.bufferViews[a.bufferView].byteStride || json.bufferViews[a.bufferView].extensions?.EXT_meshopt_compression?.byteStride || size * Type.BYTES_PER_ELEMENT
    const data = new DataView(bytes.buffer, bytes.byteOffset + (a.byteOffset || 0))
    const read = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]
    const out = new Float32Array(a.count * size)
    const k = a.normalized ? 1 / NORMS[a.componentType] : 1
    for (let n = 0; n < a.count; n++) {
      for (let c = 0; c < size; c++) { out[n * size + c] = data[read](n * stride + c * Type.BYTES_PER_ELEMENT, true) * k }
    }
    return out
  }
  const node = json.nodes.find(n => n.mesh !== undefined)
  const prim = json.meshes[node.mesh].primitives[0]
  const raw = accessor(prim.attributes.POSITION)
  const scale = node.scale || [1, 1, 1]
  const move = node.translation || [0, 0, 0]
  // Stand it on y = 0, centred, about two units tall: the same as the page does.
  const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < raw.length; i += 3) {
    for (let c = 0; c < 3; c++) {
      raw[i + c] = raw[i + c] * scale[c] + move[c]
      min[c] = Math.min(min[c], raw[i + c]); max[c] = Math.max(max[c], raw[i + c])
    }
  }
  const k = 2.1 / Math.max(max[1] - min[1], (max[0] - min[0]) * 1.15, (max[2] - min[2]) * 1.15)
  const position = new Float32Array(raw.length)
  for (let i = 0; i < raw.length; i += 3) {
    position[i] = (raw[i] - (min[0] + max[0]) / 2) * k
    position[i + 1] = (raw[i + 1] - min[1]) * k
    position[i + 2] = (raw[i + 2] - (min[2] + max[2]) / 2) * k
  }
  const index = Uint32Array.from(accessor(prim.indices))
  let color = null
  if (prim.attributes.COLOR_0 !== undefined) {
    const linear = accessor(prim.attributes.COLOR_0)
    const size = SIZES[json.accessors[prim.attributes.COLOR_0].type]
    color = new Float32Array(linear.length / size * 3)
    const srgb = v => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
    for (let n = 0; n < linear.length / size; n++) {
      for (let c = 0; c < 3; c++) { color[n * 3 + c] = srgb(linear[n * size + c]) }
    }
  }
  // The file's own vertex directions: more trustworthy than the winding of its triangles.
  const normal = prim.attributes.NORMAL !== undefined ? accessor(prim.attributes.NORMAL) : null
  return { position, index, color, normal }
}
