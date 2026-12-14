// Stormcrest 3D scene: a procedural house whose roof is built from ~570 instanced shingles.
// No model files. Roof pitch, layer explode, shingle color and pointer response are all live.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const SHINGLE_COLORS = {
  charcoal: 0x2b2f35, weathered: 0x6b6259, slate: 0x45576b, barkwood: 0x5a3f2e, driftwood: 0x8d8478,
};

export function createScene(canvas, { reduced = false, mobile = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const dprMax = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  let dpr = dprMax;
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x15212d, 16, 34);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(mobile ? 40 : 30, 1, 0.1, 80);
  const camTarget = new THREE.Vector3(0, 1.7, 0);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0x9fb8d0, 0x1a1f26, 0.9);
  const key = new THREE.DirectionalLight(0xe2ebf5, 2.0); key.position.set(5, 9, 7);
  const rim = new THREE.DirectionalLight(0xd08a4e, 1.6); rim.position.set(-7, 3, -6);
  const bolt = new THREE.DirectionalLight(0xdbe8ff, 0); bolt.position.set(-2, 12, 4);
  const torch = new THREE.PointLight(0xcfe2ff, 6, 9, 2); torch.position.set(0, 4, 4);
  scene.add(hemi, key, rim, bolt, torch);

  // ---------- house ----------
  const house = new THREE.Group();          // pointer + scroll rotation
  const model = new THREE.Group();          // the building itself
  house.add(model); scene.add(house);

  const W = 6.4, D = 4.6, wallH = 2.5, OH = 0.38, RW = W + 0.5; // RW = roof width incl. gable overhang

  const sidingTex = makeSidingTexture();
  const sidingMat = new THREE.MeshStandardMaterial({ color: 0xb4bec9, map: sidingTex, roughness: 0.82 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(W, wallH, D), sidingMat);
  walls.position.y = wallH / 2;
  const found = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.22, D + 0.1), new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.95 }));
  found.position.y = 0.11;
  const wallGroup = new THREE.Group(); wallGroup.add(walls, found); model.add(wallGroup);

  // windows + door
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x241a10, emissive: 0xffb466, emissiveIntensity: 1.5, roughness: 0.4 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe9edf1, roughness: 0.6 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x2c333c, roughness: 0.5 });
  const addWindow = (x, z, rotY = 0, w = 0.78, h = 0.92) => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.05), trimMat);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowMat); pane.position.z = 0.03;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.02), trimMat); bar.position.z = 0.04;
    g.add(frame, pane, bar); g.position.set(x, 1.45, z); g.rotation.y = rotY; wallGroup.add(g);
  };
  [-2.2, -0.95, 1.9].forEach(x => addWindow(x, D / 2 + 0.02));
  [-1.6, 1.6].forEach(x => addWindow(x, -D / 2 - 0.02, Math.PI));
  addWindow(W / 2 + 0.02, 0, Math.PI / 2, 0.7, 0.8);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.75, 0.06), doorMat); door.position.set(0.5, 0.22 + 0.875, D / 2 + 0.02);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd08a4e, metalness: 1, roughness: 0.3 }));
  knob.position.set(0.8, 1.05, D / 2 + 0.07);
  wallGroup.add(door, knob);

  // gable triangles (rebuilt when the pitch changes)
  const gables = [-1, 1].map(side => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), sidingMat); m.userData.side = side; model.add(m); return m;
  });

  // copper gutters
  const copper = new THREE.MeshStandardMaterial({ color: 0xc27a42, metalness: 1, roughness: 0.32 });
  const gutters = [-1, 1].map(() => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, RW, 12), copper);
    g.rotation.z = Math.PI / 2; model.add(g); return g;
  });
  const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, wallH, 8), copper);
  downspout.position.set(W / 2 - 0.15, wallH / 2, D / 2 + 0.12); model.add(downspout);

  // roof slopes: each is a group whose local +Y is the slope normal
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xb08a5e, map: makeWoodTexture(), roughness: 0.85 });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x4d7fa6, roughness: 0.55, metalness: 0.1 });
  const underMat = new THREE.MeshStandardMaterial({ color: 0xc9cfd6, roughness: 0.75 });
  const shingleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const COLS = mobile ? 16 : 20, ROWS = 14;

  const slopes = [1, -1].map(s => {
    const g = new THREE.Group(); g.userData.s = s; model.add(g);
    const deck = new THREE.Mesh(unitBox, deckMat);
    const ice = new THREE.Mesh(unitBox, iceMat);
    const under = new THREE.Mesh(unitBox, underMat);
    g.add(deck, ice, under);
    // shingle layout (x positions fixed; z depends on slope length)
    const items = [];
    const sw = RW / COLS;
    for (let r = 0; r < ROWS; r++) {
      const odd = r % 2, n = COLS + odd;
      for (let j = 0; j < n; j++) {
        const l0 = -RW / 2 + (j - odd * 0.5) * sw;
        const l = Math.max(-RW / 2, l0), rr = Math.min(RW / 2, l0 + sw);
        items.push({ r, x: (l + rr) / 2, w: (rr - l) * 0.97, v: 0.82 + Math.random() * 0.3, delay: r / ROWS * 0.75 + (s < 0 ? 0.12 : 0) + Math.random() * 0.12, lift: 0, kick: 0 });
      }
    }
    const inst = new THREE.InstancedMesh(unitBox, shingleMat, items.length);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    g.add(inst);
    return { s, g, deck, ice, under, inst, items };
  });
  // colors
  const tmpC = new THREE.Color();
  const colorFrom = new THREE.Color(SHINGLE_COLORS.charcoal), colorTo = new THREE.Color(SHINGLE_COLORS.charcoal);
  let colorWaveStart = -10, colorName = "charcoal";
  for (const sl of slopes) {
    sl.items.forEach((it, i) => sl.inst.setColorAt(i, tmpC.copy(colorTo).multiplyScalar(it.v)));
    sl.inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
  const ridge = new THREE.Mesh(unitBox, new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.9 }));
  model.add(ridge);

  // contact shadow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(11, 8.5), new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; house.add(shadow);

  // wet ground with rain ripples
  const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ color: 0x14202b, roughness: 0.22, metalness: 0.35, transparent: true, alphaMap: makeGroundAlpha(), depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const RIPPLES = mobile ? 18 : 36;
  const ripples = new THREE.InstancedMesh(new THREE.RingGeometry(0.9, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), RIPPLES);
  ripples.rotation.x = -Math.PI / 2; ripples.position.y = 0.02; scene.add(ripples);
  const rippleData = Array.from({ length: RIPPLES }, () => ({ x: 0, z: 0, t: Math.random() * 1.4 }));
  for (let i = 0; i < RIPPLES; i++) ripples.setColorAt(i, tmpC.setRGB(0, 0, 0));

  // rain: GPU-animated line segments
  const DROPS = reduced ? 0 : (mobile ? 600 : 1500);
  const rainGeo = new THREE.BufferGeometry();
  const seeds = new Float32Array(DROPS * 2 * 4), ends = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const x = (Math.random() - 0.5) * 22, z = (Math.random() - 0.5) * 14 + 1, y0 = Math.random() * 14, sp = 9 + Math.random() * 5;
    for (let k = 0; k < 2; k++) { seeds.set([x, z, y0, sp], (i * 2 + k) * 4); ends[i * 2 + k] = k; }
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 2 * 3), 3));
  rainGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  rainGeo.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0.45 }, uFlash: { value: 0 } },
    vertexShader: `attribute vec4 aSeed; attribute float aEnd; uniform float uTime; varying float vE;
      void main(){ float y = mod(aSeed.z - uTime * aSeed.w, 14.0) - 1.0;
        vec3 p = vec3(aSeed.x + aEnd * 0.07, y + aEnd * 0.42, aSeed.y); vE = aEnd;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uAlpha; uniform float uFlash; varying float vE;
      void main(){ gl_FragColor = vec4(vec3(0.78, 0.86, 0.95) + uFlash * 0.3, uAlpha * (0.2 + vE * 0.8)); }`,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; scene.add(rain);

  // ---------- state ----------
  const state = {
    rotY: -0.55, explode: 0, houseX: 0, houseY: 0, scale: 1, camDist: mobile ? 19 : 16.5, camY: 3.4,
    pitch: 6, storm: 1, intro: reduced ? 99 : 0,
  };
  const cur = { ...state, pitch: 6 };
  const pointer = { x: 0, y: 0, active: false, moved: false };
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const dummy = new THREE.Object3D();
  const v3 = new THREE.Vector3();
  let builtPitch = -1, slopeL = 1, angle = 0, ridgeY = 0, eaveY = 0;

  function buildRoof(pitch) {
    angle = Math.atan(pitch / 12);
    const t = Math.tan(angle);
    ridgeY = wallH + (D / 2) * t;
    eaveY = wallH - OH * t;
    slopeL = (D / 2 + OH) / Math.cos(angle);
    for (const sl of slopes) {
      const s = sl.s;
      sl.g.position.set(0, (ridgeY + eaveY) / 2, s * (D / 2 + OH) / 2);
      sl.g.rotation.set(s * angle, 0, 0);
    }
    for (const gb of gables) {
      const geo = new THREE.BufferGeometry();
      const x = gb.userData.side * (W / 2 + 0.001);
      geo.setAttribute("position", new THREE.Float32BufferAttribute([x, wallH, -D / 2, x, wallH, D / 2, x, ridgeY - 0.02, 0], 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, (ridgeY - wallH) / wallH], 2));
      geo.setIndex(gb.userData.side > 0 ? [0, 2, 1] : [0, 1, 2]);
      geo.computeVertexNormals();
      gb.geometry.dispose(); gb.geometry = geo;
    }
    gutters.forEach((g, i) => { const s = i ? -1 : 1; g.position.set(0, eaveY - 0.06, s * (D / 2 + OH + 0.02)); });
    builtPitch = pitch;
  }

  function layout(time) {
    const e = cur.explode;
    const rowStep = slopeL / ROWS;
    for (const sl of slopes) {
      const s = sl.s;
      // layers lift along the slope normal when exploded
      sl.deck.scale.set(RW, 0.07, slopeL + 0.02); sl.deck.position.set(0, -0.035, 0);
      sl.ice.scale.set(RW - 0.02, 0.02, slopeL * 0.3); sl.ice.position.set(0, 0.012 + e * 0.6, s * (slopeL / 2 - slopeL * 0.15));
      sl.under.scale.set(RW - 0.02, 0.015, slopeL * 0.98); sl.under.position.set(0, 0.03 + e * 1.15, 0);
      const shY = 0.06 + e * 1.75;
      for (let i = 0; i < sl.items.length; i++) {
        const it = sl.items[i];
        // intro drop-in
        let p = 1;
        if (cur.intro < 5) { p = Math.min(1, Math.max(0, (cur.intro - 0.55 - it.delay) / 0.45)); }
        const drop = (1 - easeOutBack(p)) * 3.2;
        it.lift += (it.kick - it.lift) * 0.16; it.kick *= 0.9;
        const z = s * (slopeL / 2 - (it.r + 0.72) * rowStep);
        dummy.position.set(it.x, shY + it.r * 0.0045 + it.lift * 0.32 + drop, z);
        dummy.rotation.set(-s * (0.05 + it.lift * 0.9), 0, 0);
        const sc = p < 1 ? Math.max(0.001, p) : 1;
        dummy.scale.set(it.w * sc, 0.034, rowStep * 1.55 * sc);
        dummy.updateMatrix();
        sl.inst.setMatrixAt(i, dummy.matrix);
      }
      sl.inst.instanceMatrix.needsUpdate = true;
      sl.g.visible = cur.intro > 0.35;
    }
    ridge.position.set(0, ridgeY + 0.08 + e * 2.3, 0);
    ridge.scale.set(RW, 0.16, 0.16); ridge.rotation.set(Math.PI / 4, 0, 0);
    ridge.visible = cur.intro > 1.6;
    // walls rise in the intro
    const w = cur.intro >= 5 ? 1 : easeOutCubic(Math.min(1, cur.intro / 0.55));
    wallGroup.scale.y = Math.max(0.001, w);
    gables.forEach(g => (g.visible = w > 0.98));
    gutters.forEach(g => (g.visible = cur.intro > 1.4));
  }

  function updateColors(time) {
    const t = time - colorWaveStart;
    if (t > 2.2) return;
    for (const sl of slopes) {
      sl.items.forEach((it, i) => {
        const d = (it.x / RW + 0.5) * 0.9 + it.r * 0.02;
        const k = Math.min(1, Math.max(0, (t - d) / 0.22));
        if (k > 0 && k < 1) it.kick = Math.max(it.kick, 0.55 * Math.sin(k * Math.PI));
        tmpC.copy(colorFrom).lerp(colorTo, k).multiplyScalar(it.v);
        sl.inst.setColorAt(i, tmpC);
      });
      sl.inst.instanceColor.needsUpdate = true;
    }
  }

  // pointer: shingles lift near the cursor like wind is getting under them
  function pointerHits(strength, radius) {
    ndc.set(pointer.x, pointer.y);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(slopes.map(s => s.deck), false)[0];
    if (!hit) return false;
    for (const sl of slopes) {
      if (hit.object !== sl.deck) continue;
      const local = sl.g.worldToLocal(v3.copy(hit.point));
      const rowStep = slopeL / ROWS;
      for (const it of sl.items) {
        const z = sl.s * (slopeL / 2 - (it.r + 0.72) * rowStep);
        const d = Math.hypot(it.x - local.x, z - local.z);
        if (d < radius) it.kick = Math.max(it.kick, strength * (1 - d / radius) ** 2);
      }
    }
    return true;
  }

  // lightning
  let boltT = -10, nextBolt = 4 + Math.random() * 4;
  const listeners = { bolt: [] };
  function strike() { boltT = clock.elapsedTime; listeners.bolt.forEach(f => f()); }

  function emitRipples(dt) {
    if (!state.storm || reduced) { ripples.visible = false; return; }
    ripples.visible = true;
    rippleData.forEach((r, i) => {
      r.t += dt;
      if (r.t > 1.4) { r.t = 0; const a = Math.random() * Math.PI * 2, rad = 3.8 + Math.random() * 8; r.x = Math.cos(a) * rad; r.z = Math.sin(a) * rad * 0.7 + 1; }
      const k = r.t / 1.4, sc = 0.05 + k * 0.45;
      dummy.position.set(r.x, -r.z, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
      ripples.setMatrixAt(i, dummy.matrix);
      ripples.setColorAt(i, tmpC.setRGB(0.32, 0.42, 0.52).multiplyScalar((1 - k) * cur.storm));
    });
    ripples.instanceMatrix.needsUpdate = true; ripples.instanceColor.needsUpdate = true;
  }

  // ---------- sizing + adaptive resolution ----------
  let vw = 1, vh = 1;
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    renderer.setSize(vw, vh, false); camera.aspect = vw / vh; camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize); resize();
  const perf = { fps: 60, frames: 0, acc: 0, good: 0 };
  function adapt(dt) {
    perf.frames++; perf.acc += dt;
    if (perf.acc < 1) return;
    perf.fps = perf.frames / perf.acc; perf.frames = 0; perf.acc = 0;
    if (perf.fps < 45 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); perf.good = 0; }
    else if (perf.fps > 58 && dpr < dprMax && ++perf.good > 3) { dpr = Math.min(dprMax, dpr + 0.25); renderer.setPixelRatio(dpr); perf.good = 0; }
  }

  // ---------- loop ----------
  const clock = new THREE.Clock();
  let running = true, last = 0;
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const time = clock.getElapsedTime();
    const dt = Math.min(0.05, Math.max(0, time - last)); last = time;
    adapt(dt);
    cur.intro = state.intro >= 99 ? 99 : (state.intro += dt);
    const k = 1 - Math.pow(0.0015, dt); // frame-rate independent smoothing
    for (const p of ["rotY", "explode", "houseX", "houseY", "scale", "camDist", "camY", "storm"]) cur[p] += (state[p] - cur[p]) * k;
    cur.pitch += (state.pitch - cur.pitch) * k;
    if (Math.abs(cur.pitch - builtPitch) > 0.01) buildRoof(cur.pitch);

    if (pointer.moved) { pointer.moved = false; if (cur.intro > 2.4) pointerHits(mobile ? 0 : 0.8, 1.3); }
    updateColors(time);
    layout(time);

    // house pose: scroll stage + pointer lean
    const lean = reduced ? 0.4 : 1;
    house.rotation.y = cur.rotY + pointer.x * 0.32 * lean;
    house.rotation.x = -pointer.y * 0.06 * lean;
    house.position.set(cur.houseX, cur.houseY, 0);
    house.scale.setScalar(cur.scale);
    if (!reduced) house.position.y += Math.sin(time * 0.8) * 0.03;

    camera.position.set(0, cur.camY, cur.camDist);
    camera.lookAt(camTarget);
    // torch follows the pointer in front of the house
    v3.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
    torch.position.copy(camera.position).addScaledVector(v3, cur.camDist - 4);
    torch.intensity = pointer.active ? 9 : 0;

    // storm + lightning
    if (!reduced && state.storm > 0.5 && state.autoBolt !== false && time > nextBolt) { strike(); nextBolt = time + 7 + Math.random() * 7; }
    const bt = time - boltT;
    const flash = bt < 0.6 ? Math.max(0, Math.sin(bt * 38) * (1 - bt / 0.6)) : 0;
    bolt.intensity = flash * 7;
    hemi.intensity = 0.9 + flash * 1.4;
    rainMat.uniforms.uTime.value = time;
    rainMat.uniforms.uAlpha.value = 0.45 * cur.storm;
    rainMat.uniforms.uFlash.value = flash;
    rain.visible = cur.storm > 0.02;
    emitRipples(dt);

    renderer.render(scene, camera);
    api.flash = flash;
  }

  buildRoof(state.pitch);
  layout(0);

  const api = {
    state, flash: 0,
    start() { clock.start(); last = 0; frame(); },
    stop() { running = false; },
    setPointer(x, y) { pointer.x = x; pointer.y = y; pointer.active = true; pointer.moved = true; },
    clearPointer() { pointer.active = false; pointer.x *= 0.5; pointer.y *= 0.5; },
    poke(x, y) { pointer.x = x; pointer.y = y; return pointerHits(1.2, 1.6); },
    strike,
    onBolt(f) { listeners.bolt.push(f); },
    setColor(name) {
      if (!SHINGLE_COLORS[name] || name === colorName) return;
      // start from whatever color is showing now
      colorFrom.copy(colorTo); colorTo.set(SHINGLE_COLORS[name]); colorName = name;
      colorWaveStart = reduced ? clock.elapsedTime - 5 : clock.elapsedTime;
      if (reduced) { updateColors(clock.elapsedTime + 5); }
    },
    // screen positions of each layer, for the floating labels
    anchors() {
      const sl = slopes[0], out = {};
      const e = cur.explode, xL = RW * 0.5 - 0.2;
      const pts = {
        ridge: null,
        shingles: [xL, 0.06 + e * 1.75, -slopeL * 0.15],
        underlay: [xL, 0.03 + e * 1.15, slopeL * 0.05],
        ice: [xL, 0.012 + e * 0.6, slopeL / 2 - slopeL * 0.15],
        deck: [xL, -0.03, slopeL * 0.38],
      };
      house.updateMatrixWorld(true);
      for (const [k, p] of Object.entries(pts)) {
        if (p) v3.set(p[0], p[1], p[2]).applyMatrix4(sl.g.matrixWorld);
        else v3.set(RW / 2 - 0.2, ridgeY + 0.08 + e * 2.3, 0).applyMatrix4(model.matrixWorld);
        v3.project(camera);
        out[k] = { x: (v3.x * 0.5 + 0.5) * vw, y: (-v3.y * 0.5 + 0.5) * vh };
      }
      return out;
    },
    stats() {
      return { fps: Math.round(perf.fps), dpr, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, explode: +cur.explode.toFixed(2), pitch: +cur.pitch.toFixed(2), color: colorName, shingles: slopes[0].items.length + slopes[1].items.length, rain: DROPS };
    },
  };
  return api;
}

// ---------- helpers ----------
function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

function makeSidingTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const grd = g.createLinearGradient(0, y, 0, y + 16);
    grd.addColorStop(0, "#d7dde3"); grd.addColorStop(0.85, "#ffffff"); grd.addColorStop(1, "#8f99a3");
    g.fillStyle = grd; g.fillRect(0, y, 256, 16);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2.2); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeWoodTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#c9a57a"; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(120,80,40,${Math.random() * 0.25})`; g.beginPath(); const y = Math.random() * 128; g.moveTo(0, y); g.bezierCurveTo(80, y + 6, 170, y - 6, 256, y + 2); g.stroke(); }
  g.strokeStyle = "rgba(60,40,20,.6)"; g.lineWidth = 2;
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeGroundAlpha() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 10, 64, 64, 64);
  grd.addColorStop(0, "#fff"); grd.addColorStop(0.45, "#bbb"); grd.addColorStop(1, "#000");
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function makeShadowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  grd.addColorStop(0, "rgba(0,0,0,.7)"); grd.addColorStop(0.55, "rgba(0,0,0,.35)"); grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
