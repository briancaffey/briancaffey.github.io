// A take drawn as magnetic tape on an editing bench: a strip with the
// waveform standing on it as bars. Used by the open, seeds and splice scenes.
// Everything is a pure function of the state passed to draw(): no clocks.
window.Tape = function Tape(THREE, canvas, opts) {
  const W = opts.width || 1920;
  const H = opts.height || 1080;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd8d4cc);
  scene.fog = new THREE.Fog(0xd8d4cc, 40, 110);
  const camera = new THREE.PerspectiveCamera(opts.fov || 32, W / H, 0.1, 200);

  // The bench.
  const bench = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.95, metalness: 0 })
  );
  bench.rotation.x = -Math.PI / 2;
  bench.receiveShadow = true;
  scene.add(bench);

  // Light: warm key upper left, cool rim behind, soft fill.
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb9b3a8, 0.55));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.2);
  key.position.set(-14, 22, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -40; sc.right = 40; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 80;
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd6ff, 1.2);
  rim.position.set(6, 10, -20);
  scene.add(rim);

  const C = {
    teal: new THREE.Color(0x0e8c7f),
    cut: new THREE.Color(0xf2551d),
    dim: new THREE.Color(0x8e8a82),
    tape: new THREE.Color(0x2b2420),
  };

  // One ribbon: `env` is peak per bucket (0-1), `seconds` its length in time,
  // `unit` world units per second. Bars sit on a strip; draw state per bar.
  function ribbon(env, seconds, unit, o) {
    o = o || {};
    const n = env.length;
    const len = seconds * unit;
    const group = new THREE.Group();
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.06, o.depth || 0.9),
      new THREE.MeshStandardMaterial({ color: C.tape, roughness: 0.55, metalness: 0.15 })
    );
    strip.castShadow = true;
    strip.receiveShadow = true;
    strip.position.y = 0.03;
    group.add(strip);
    const bw = (len / n) * 0.62;
    const geo = new THREE.BoxGeometry(bw, 1, (o.depth || 0.9) * 0.55);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 });
    const bars = new THREE.InstancedMesh(geo, mat, n);
    bars.castShadow = true;
    group.add(bars);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const r = {
      group, n, len, env, seconds, unit,
      // state: per-bar x (world, from ribbon start), lift, scale, color
      layout(fn) {
        // fn(i, tSec) -> {x, y, h, color, show}; strip spans [x0, x1]
        let x0 = Infinity, x1 = -Infinity;
        for (let i = 0; i < n; i++) {
          const tSec = (i + 0.5) / n * seconds;
          const st = fn(i, tSec);
          const h = Math.max(0.02, st.h);
          p.set(st.x, 0.06 + (st.y || 0), 0);
          s.set(st.show === false ? 0.0001 : 1, h, st.show === false ? 0.0001 : 1);
          m.compose(p, q, s);
          bars.setMatrixAt(i, m);
          bars.setColorAt(i, st.color || C.teal);
          if (st.show !== false && !st.y) { x0 = Math.min(x0, st.x - bw); x1 = Math.max(x1, st.x + bw); }
        }
        bars.instanceMatrix.needsUpdate = true;
        if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
        if (x1 > x0) {
          strip.scale.x = x1 - x0;
          strip.position.x = (x0 + x1) / 2;
          strip.visible = true;
        } else strip.visible = false;
      },
      dispose() { geo.dispose(); mat.dispose(); },
    };
    scene.add(group);
    return r;
  }

  function render() { renderer.render(scene, camera); }
  return { THREE, renderer, scene, camera, ribbon, render, C };
};

// Smooth 0..1 between a and b (seek-safe easing for hand-driven 3D).
window.Tape.ease = function (t, a, b) {
  const x = Math.min(1, Math.max(0, (t - a) / Math.max(1e-6, b - a)));
  return x * x * (3 - 2 * x);
};
