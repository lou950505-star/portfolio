import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/addons/RoundedBoxGeometry.js';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from './vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from './vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/addons/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from './vendor/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from './vendor/addons/postprocessing/ShaderPass.js';
import { OutputPass } from './vendor/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from './vendor/addons/lights/RectAreaLightUniformsLib.js';
RectAreaLightUniformsLib.init();

import { META, COLOR, FLOW, BEATS } from './timeline.js';

const Q = new URLSearchParams(location.search);
const LITE = Q.has('lite');   // 无头截图用：关掉 AO

/* ================= 渲染器 + 后期 ================= */
const W = () => innerWidth, H = () => innerHeight;
const gl = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true });
gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(W(), H());
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = .95;
gl.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe8e6ee);
const pmrem = new THREE.PMREMGenerator(gl);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .34;
const camera = new THREE.PerspectiveCamera(24, W() / H(), .05, 80);

const composer = new EffectComposer(gl);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, W(), H());
gtao.updateGtaoMaterial({ radius: .32, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 });
gtao.blendIntensity = .95;
if (!LITE) composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), .12, .4, .98);
composer.addPass(bloom);
const vignette = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amt: { value: .22 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float amt; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - .5; float v = smoothstep(.85, .2, length(d * vec2(1.1, 1.0))); c.rgb *= mix(1. - amt, 1., v); gl_FragColor = c; }',
});
composer.addPass(vignette);
composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = W() / H(); camera.updateProjectionMatrix(); gl.setSize(W(), H()); composer.setSize(W(), H()); });

/* ================= 工具 ================= */
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, metalness: 0, ...o });
function mesh(geo, m, pos, parent = scene, cast = true) {
  const o = new THREE.Mesh(geo, m); if (pos) o.position.set(...pos);
  o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const RB = (w, h, d, r = .01) => new RoundedBoxGeometry(w, h, d, 3, r);
const loader = new GLTFLoader();
async function model(name, s, pos, rotY = 0) {
  const g = (await loader.loadAsync(`./models/${name}.glb`)).scene;
  g.scale.setScalar(s); g.position.set(...pos); g.rotation.y = rotY;
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(g); return g;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/* ================= 房间 ================= */
const S = 2.2, WALL_H = 2.7, T = .14;
const wallM = M(0xe8e6ee, { roughness: .95 });
const frameM = M(0x2a2d33, { roughness: .4, metalness: .35 });
mesh(RB(S * 2 + .04, .26, S * 2 + .04, .04), M(0x8a6a4c, { roughness: .75 }), [0, -.13, 0], scene, false);
const plankT = canvasTex(1024, 1024, (c) => {
  c.fillStyle = '#d9bf98'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 3; j++) {
      const y0 = ((i * 331) % 1024) + j * 380; const L = 300 + (i * 53 + j * 31) % 120;
      c.fillStyle = `hsl(${30 + (i + j) % 4},${40 + ((i * 3 + j) % 5) * 2}%,${68 + ((i * 7 + j * 3) % 6)}%)`;
      c.fillRect(i * 85.3, y0 % 1024, 84, L);
      for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(110,75,40,.05)'; c.fillRect(i * 85.3 + 6 + k * 13, y0 % 1024, 1, L); }
      c.fillStyle = 'rgba(90,60,30,.22)'; c.fillRect(i * 85.3, (y0 + L) % 1024, 84, 2);
    }
    c.fillStyle = 'rgba(90,60,30,.25)'; c.fillRect(i * 85.3 + 84, 0, 2, 1024);
  }
});
mesh(new THREE.PlaneGeometry(S * 2, S * 2), M(0xffffff, { map: plankT, roughness: .45 }), [0, .001, 0], scene, false).rotation.x = -Math.PI / 2;
mesh(new THREE.BoxGeometry(S * 2, WALL_H, T), wallM, [0, WALL_H / 2, -S + T / 2]);
const WZ0 = -1.45, WZ1 = .45, WY0 = .8, WY1 = 2.3, wallX = -S + T / 2;
mesh(new THREE.BoxGeometry(T, WY0, S * 2), wallM, [wallX, WY0 / 2, 0]);
mesh(new THREE.BoxGeometry(T, WALL_H - WY1, S * 2), wallM, [wallX, (WALL_H + WY1) / 2, 0]);
mesh(new THREE.BoxGeometry(T, WY1 - WY0, WZ0 + S), wallM, [wallX, (WY0 + WY1) / 2, (-S + WZ0) / 2]);
mesh(new THREE.BoxGeometry(T, WY1 - WY0, S - WZ1), wallM, [wallX, (WY0 + WY1) / 2, (WZ1 + S) / 2]);
const trim = M(0xdcd9e4);
mesh(new THREE.BoxGeometry(S * 2, .025, T + .012), trim, [0, WALL_H + .012, -S + T / 2], scene, false);
mesh(new THREE.BoxGeometry(T + .012, .025, S * 2), trim, [wallX, WALL_H + .012, 0], scene, false);
mesh(new THREE.BoxGeometry(S * 2, .09, .02), trim, [0, .045, -S + T + .01]);
mesh(new THREE.BoxGeometry(.02, .09, S * 2), trim, [-S + T + .01, .045, 0]);
const wzc = (WZ0 + WZ1) / 2, wyc = (WY0 + WY1) / 2;
for (const z of [WZ0, wzc, WZ1]) mesh(new THREE.BoxGeometry(.06, WY1 - WY0, .045), frameM, [wallX, wyc, z]);
for (const y of [WY0, wyc + .25, WY1]) mesh(new THREE.BoxGeometry(.06, .04, WZ1 - WZ0), frameM, [wallX, y, wzc]);
mesh(new THREE.BoxGeometry(.24, .035, WZ1 - WZ0 + .1), M(0xfaf7f2), [wallX + .1, WY0 - .015, wzc]);
const skyT = canvasTex(1024, 512, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#8cc2f2'); g.addColorStop(.75, '#d9ecfb'); g.addColorStop(1, '#f6efe2'); c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 40; i++) { const x = (i * 97) % 1024, w = 30 + (i * 13) % 50, h = 80 + (i * 53) % 200; c.fillStyle = `rgba(${170 + (i * 7) % 30},${185 + (i * 5) % 25},${208 + (i * 3) % 20},.9)`; c.fillRect(x, 512 - h, w, h); }
});
mesh(new THREE.PlaneGeometry(2.4, 1.62), new THREE.MeshBasicMaterial({ map: skyT, toneMapped: false }), [-S - .22, wyc, wzc], scene, false).rotation.y = Math.PI / 2;

/* ================= 阳光：光束 + 灰尘 ================= */
const SUN_DIR = new THREE.Vector3(6.2, -4.4, -1.7).normalize();
const beamT = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,236,200,0)'); g.addColorStop(.3, 'rgba(255,236,200,.9)'); g.addColorStop(1, 'rgba(255,236,200,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
const beamM = new THREE.MeshBasicMaterial({ map: beamT, transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
for (let i = 0; i < 4; i++) {
  // 平面沿太阳方向拉长，从窗口一直延伸到地面
  const len = 2.6, p = new THREE.Mesh(new THREE.PlaneGeometry(len, (WZ1 - WZ0) * .9), beamM);
  const g = new THREE.Group(); g.position.set(wallX, WY0 + (i + .5) * (WY1 - WY0) / 4, wzc);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), SUN_DIR); g.add(p); p.position.x = len / 2; p.rotation.x = Math.PI / 2 + (i - 1.5) * .25;
  scene.add(g);
}
const dustN = 160, dustPos = new Float32Array(dustN * 3), dustSeed = [];
for (let i = 0; i < dustN; i++) dustSeed.push([Math.random(), Math.random(), Math.random()]);
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff1d6, size: .012, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })));
const tmpV = new THREE.Vector3();
function updateDust(t) {
  for (let i = 0; i < dustN; i++) {
    const [a, b, c] = dustSeed[i], k = (a + t * .015 * (.5 + b)) % 1;
    tmpV.set(wallX, WY0 + b * (WY1 - WY0), WZ0 + c * (WZ1 - WZ0)).addScaledVector(SUN_DIR, .2 + k * 2.4);
    dustPos[i * 3] = tmpV.x; dustPos[i * 3 + 1] = tmpV.y + Math.sin(t * .6 + i) * .03; dustPos[i * 3 + 2] = tmpV.z + Math.cos(t * .5 + i * 1.3) * .03;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

/* ================= 桌子 ================= */
const DESK_Y = .74, DESK_Z = -1.62, DESK_X = .1;
const woodT = canvasTex(1024, 512, (c) => {
  c.fillStyle = '#c99a6a'; c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 140; i++) { c.strokeStyle = `rgba(${110 + (i % 5) * 8},${70 + (i % 4) * 6},40,${.08 + (i % 3) * .04})`; c.lineWidth = 1 + (i % 3); c.beginPath(); const y = (i * 37) % 512; c.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) c.lineTo(x, y + Math.sin(x / 140 + i) * 6); c.stroke(); }
});
mesh(RB(1.5, .04, .72, .012), M(0xffffff, { map: woodT, roughness: .42 }), [DESK_X, DESK_Y - .02, DESK_Z]);
for (const x of [-.7, .7]) {
  for (const z of [-.3, .3]) mesh(RB(.045, DESK_Y - .04, .045, .01), frameM, [DESK_X + x, (DESK_Y - .04) / 2, DESK_Z + z]);
  mesh(new THREE.BoxGeometry(.045, .04, .6), frameM, [DESK_X + x, DESK_Y - .07, DESK_Z]);
}

/* ================= 笔记本（屏幕 = 画布贴图） ================= */
const laptop = new THREE.Group(); laptop.position.set(DESK_X, DESK_Y, DESK_Z + .17); scene.add(laptop);
const aluM = M(0xc4c8cf, { roughness: .28, metalness: .75 });
mesh(RB(.34, .014, .235, .006), aluM, [0, .007, 0], laptop);
mesh(new THREE.PlaneGeometry(.29, .1), M(0x1b1c20), [0, .0142, -.035], laptop).rotation.x = -Math.PI / 2;
mesh(new THREE.PlaneGeometry(.12, .07), M(0xa9adb5, { roughness: .25, metalness: .6 }), [0, .0142, .068], laptop).rotation.x = -Math.PI / 2;
const hinge = new THREE.Group(); hinge.position.set(0, .014, -.115); laptop.add(hinge);
const lid = new THREE.Group(); hinge.add(lid); lid.rotation.x = -.22;
mesh(RB(.34, .225, .008, .005), aluM, [0, .1125, -.004], lid);
mesh(new THREE.PlaneGeometry(.334, .219), M(0x050506, { roughness: .2 }), [0, .1125, .0002], lid, false);
const SCR_W = .312, SCR_H = .195;
const SW = 1920, SH = 1200, K = SW / 1440;
const scrCanvas = document.createElement('canvas'); scrCanvas.width = SW; scrCanvas.height = SH;
const sx = scrCanvas.getContext('2d');
const scrTex = new THREE.CanvasTexture(scrCanvas); scrTex.colorSpace = THREE.SRGBColorSpace; scrTex.anisotropy = 16;
const screenMesh = mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ map: scrTex, color: 0xf7f7f7, toneMapped: false }), [0, .114, .0006], lid, false);
const screenGlow = new THREE.PointLight(0xb8c4ff, .3, 1.2, 2); screenGlow.position.set(DESK_X, DESK_Y + .2, DESK_Z + .4); scene.add(screenGlow);

/* ================= 桌面道具 ================= */
const recorder = new THREE.Group(); recorder.position.set(DESK_X + .5, DESK_Y, DESK_Z + .2); scene.add(recorder);
mesh(new THREE.CylinderGeometry(.03, .032, .014, 40), M(0xf4f2ee, { roughness: .35 }), [0, .007, 0], recorder);
const led = mesh(new THREE.SphereGeometry(.004, 12, 12), new THREE.MeshBasicMaterial({ color: 0x552222, toneMapped: false }), [0, .015, 0], recorder, false);
mesh(new THREE.CylinderGeometry(.04, .034, .1, 32), M(0xffffff, { roughness: .3 }), [DESK_X + .46, DESK_Y + .05, DESK_Z - .14]);
mesh(new THREE.CylinderGeometry(.034, .034, .002, 32), M(0x4a2c1a), [DESK_X + .46, DESK_Y + .1, DESK_Z - .14], scene, false);
const steam = []; for (let i = 0; i < 3; i++) steam.push(mesh(new THREE.SphereGeometry(.012, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .25, depthWrite: false }), [DESK_X + .46, DESK_Y + .12, DESK_Z - .14], scene, false));
const hp = new THREE.Group(); hp.position.set(DESK_X + .3, DESK_Y + .012, DESK_Z - .2); hp.rotation.set(-Math.PI / 2, 0, .4); scene.add(hp);
mesh(new THREE.TorusGeometry(.07, .008, 10, 40, Math.PI), frameM, [0, 0, 0], hp);
for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(.03, .03, .025, 24), frameM, [s * .07, 0, 0], hp).rotation.z = Math.PI / 2;

/* ================= 白板 ================= */
const board = new THREE.Group(); board.position.set(-1.0, 1.62, -S + T + .02); scene.add(board);
mesh(RB(1.3, .84, .035, .012), M(0xcdd0d6, { metalness: .55, roughness: .3 }), [0, 0, 0], board);
mesh(new THREE.PlaneGeometry(1.24, .78), M(0xfdfdfb, { roughness: .25 }), [0, 0, .019], board, false);
mesh(RB(1.0, .025, .06, .008), M(0xcdd0d6, { metalness: .5 }), [0, -.44, .035], board);
for (const [i, c] of [[0, 0x2a2d33], [1, 0xd9534f], [2, 0x3a7bd5]]) mesh(new THREE.CylinderGeometry(.008, .008, .1, 12), M(c), [-.3 + i * .05, -.42, .045], board).rotation.z = Math.PI / 2;
const noteCol = [0xffd84a, 0xffd84a, 0xffb4a2, 0xa8d8ff, 0xffd84a, 0xbfe8b5, 0xffd84a, 0xa8d8ff];
const notes = [];
for (let i = 0; i < 8; i++) {
  const n = mesh(new THREE.BoxGeometry(.16, .14, .004), M(noteCol[i], { roughness: .9 }), [-.42 + (i % 3) * .42 + ((i * 37) % 7 - 3) * .008, .2 - Math.floor(i / 3) * .19, .024], board, false);
  n.rotation.z = ((i * 53) % 9 - 4) * .015; notes.push(n);
}
for (const x of [-.42, 0, .42]) mesh(new THREE.PlaneGeometry(.3, .008), M(0x9aa0a8), [x, .33, .021], board, false);

/* ================= 墙上大屏 + 挂钟 ================= */
const tvC = document.createElement('canvas'); tvC.width = 1536; tvC.height = 864; const tc = tvC.getContext('2d');
const tvT = new THREE.CanvasTexture(tvC); tvT.colorSpace = THREE.SRGBColorSpace;
const tv = new THREE.Group(); tv.position.set(1.15, 1.68, -S + T + .03); scene.add(tv);
mesh(RB(1.06, .62, .045, .014), M(0x111317, { roughness: .3 }), [0, 0, 0], tv);
const tvScreen = mesh(new THREE.PlaneGeometry(1.0, .5625), new THREE.MeshBasicMaterial({ map: tvT, color: 0xf7f7f7, toneMapped: false }), [0, 0, .024], tv, false);
const clock = new THREE.Group(); clock.position.set(.1, 2.22, -S + T + .02); scene.add(clock);
mesh(new THREE.CylinderGeometry(.16, .16, .035, 48), M(0x2a2d33), [0, 0, 0], clock).rotation.x = Math.PI / 2;
mesh(new THREE.CircleGeometry(.14, 48), M(0xfbfaf6, { roughness: .3 }), [0, 0, .019], clock, false);
for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; mesh(new THREE.BoxGeometry(.006, i % 3 ? .012 : .024, .002), M(0x2a2d33), [Math.sin(a) * .12, Math.cos(a) * .12, .021], clock, false).rotation.z = -a; }
const hourH = new THREE.Group(), minH = new THREE.Group(); hourH.position.z = minH.position.z = .023; clock.add(hourH, minH);
mesh(new THREE.BoxGeometry(.008, .07, .003), M(0x2a2d33), [0, .03, 0], hourH, false);
mesh(new THREE.BoxGeometry(.005, .1, .003), M(0xe0a800), [0, .045, .002], minH, false);

/* ================= 右侧柜子 + 测试手机 + 打印机 ================= */
const cab = new THREE.Group(); cab.position.set(1.62, 0, -1.72); scene.add(cab);
mesh(RB(.95, .62, .48, .015), M(0xf7f3ec, { roughness: .5 }), [0, .31, 0], cab);
for (const x of [-.24, .24]) mesh(RB(.14, .016, .016, .006), frameM, [x, .47, .245], cab, false);
mesh(new THREE.BoxGeometry(.002, .5, .001), M(0xe3ddd2), [0, .31, .2405], cab, false);
const phones = [];
for (const x of [-.2, .0]) {
  const st = new THREE.Group(); st.position.set(x, .62, .02); cab.add(st);
  mesh(RB(.08, .012, .08, .004), frameM, [0, .006, 0], st);
  const ph = new THREE.Group(); ph.position.set(0, .088, 0); ph.rotation.x = -.25; st.add(ph);
  mesh(RB(.075, .155, .009, .008), M(0x0b0b0d, { roughness: .25 }), [0, 0, 0], ph);
  phones.push(mesh(new THREE.PlaneGeometry(.066, .143), new THREE.MeshBasicMaterial({ color: 0x1a1c22, toneMapped: false }), [0, 0, .0047], ph, false));
}
mesh(RB(.24, .1, .2, .018), M(0xe9e6e0, { roughness: .45 }), [.3, .67, -.02], cab);
mesh(new THREE.BoxGeometry(.16, .004, .1), M(0xffffff), [.3, .722, .06], cab, false);

/* ================= 地毯 + 书 ================= */
mesh(new THREE.CylinderGeometry(.95, .95, .012, 64), M(0xcfcbd9, { roughness: 1 }), [DESK_X, .006, -.85], scene, false);
mesh(new THREE.TorusGeometry(.88, .008, 6, 96), M(0xb8b3c6, { roughness: 1 }), [DESK_X, .013, -.85], scene, false).rotation.x = Math.PI / 2;
const bookColors = [0xffcf1f, 0x2f3a4f, 0xe9e5de, 0x8fb8de, 0xd96c4f, 0x3c6e5a, 0xf2efe9];
{
  let k = 0;
  for (const [y, z0, z1] of [[.275, .8, 1.45], [.535, 1.05, 1.7], [.8, .8, 1.3], [1.065, 1.1, 1.7], [1.325, .8, 1.35]]) {
    let z = z0;
    while (z < z1) { const h = .15 + ((k * 37) % 7) * .009, w = .028 + ((k * 13) % 3) * .007; mesh(RB(.19, h, w, .003), M(bookColors[(k * 5) % 7], { roughness: .8 }), [-S + T + .19, y + h / 2, z + w / 2]); z += w + .003; k++; }
  }
}

/* ================= 办公椅 ================= */
const CHAIR = new THREE.Vector3(DESK_X, 0, -.82);
const chair = new THREE.Group(); chair.position.copy(CHAIR); scene.add(chair);
const fabric = M(0x3a3e46, { roughness: .95 });
mesh(RB(.5, .08, .48, .035), fabric, [0, .46, 0], chair);
mesh(RB(.46, .54, .07, .035), fabric, [0, .81, .27], chair).rotation.x = .1;
mesh(new THREE.BoxGeometry(.04, .3, .03), frameM, [0, .55, .25], chair);
mesh(new THREE.CylinderGeometry(.025, .03, .34, 16), frameM, [0, .26, 0], chair);
for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; mesh(RB(.03, .025, .3, .008), frameM, [Math.sin(a) * .14, .07, Math.cos(a) * .14], chair).rotation.y = a; mesh(new THREE.SphereGeometry(.025, 12, 12), M(0x111111), [Math.sin(a) * .28, .025, Math.cos(a) * .28], chair); }
for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(.03, .18, .03), frameM, [s * .26, .58, .02], chair); mesh(RB(.06, .03, .26, .01), fabric, [s * .26, .68, 0], chair); }

/* ================= 灯光 ================= */
scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb9a27c, .5));
const sun = new THREE.DirectionalLight(0xffdcaa, 4.0);
sun.position.copy(new THREE.Vector3(-.4, .4, -.7).addScaledVector(SUN_DIR, -9)); sun.target.position.set(-.4, .4, -.7);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 2, far: 20 });
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xdfe7ff, .45); fill.position.set(5, 6, 6); scene.add(fill);
const recGlow = new THREE.PointLight(0xff4a4a, 0, .5, 2); recGlow.position.copy(recorder.position).add(new THREE.Vector3(0, .05, 0)); scene.add(recGlow);

/* ================= 更多道具 ================= */
mesh(RB(.24, .004, .19, .02), M(0x24262c, { roughness: .9 }), [DESK_X + .34, DESK_Y + .002, DESK_Z + .2]);
mesh(RB(.04, .02, .065, .018), M(0xeeeeee, { roughness: .4 }), [DESK_X + .34, DESK_Y + .012, DESK_Z + .22]);

{ const duck = new THREE.Group(); duck.position.set(DESK_X - .2, DESK_Y, DESK_Z - .27); duck.rotation.y = .7; scene.add(duck); const dm = M(0xffcf1f, { roughness: .45 });
  mesh(new THREE.SphereGeometry(.035, 20, 16), dm, [0, .03, 0], duck).scale.set(1.25, .9, 1); mesh(new THREE.SphereGeometry(.024, 20, 16), dm, [.025, .068, 0], duck);
  mesh(new THREE.ConeGeometry(.01, .025, 12), M(0xff8a1f), [.05, .066, 0], duck).rotation.z = -Math.PI / 2; }
[[0x2f3a4f, .03], [0xd96c4f, .028], [0xe9e5de, .03]].reduce((y, [c, h], i) => { mesh(RB(.2, h, .26, .004), M(c, { roughness: .8 }), [DESK_X - .64, DESK_Y + y + h / 2, DESK_Z + .2]).rotation.y = i * .12 - .1; return y + h; }, 0);
mesh(new THREE.CylinderGeometry(.03, .03, .09, 20), M(0x2a2d33, { roughness: .5 }), [DESK_X - .45, DESK_Y + .045, DESK_Z - .27]);
for (const [dx, c] of [[-.01, 0xd9534f], [.01, 0x3a7bd5], [0, 0xffcf1f]]) mesh(new THREE.CylinderGeometry(.004, .004, .12, 8), M(c), [DESK_X - .45 + dx, DESK_Y + .1, DESK_Z - .27 + dx], scene, false).rotation.z = dx * 8;
{ const bp = new THREE.Group(); bp.position.set(DESK_X + .66, 0, -.6); bp.rotation.set(0, -.5, .08); scene.add(bp); const bm = M(0x3c6e5a, { roughness: .9 });
  mesh(RB(.32, .4, .17, .06), bm, [0, .2, 0], bp); mesh(RB(.3, .16, .05, .03), bm, [0, .3, .09], bp); mesh(RB(.24, .12, .05, .03), M(0x335d4c, { roughness: .9 }), [0, .12, .1], bp); }
model('Light_Floor1', .95, [-1.72, 0, .58]);

/* ================= 人物（坐姿） ================= */
let typing = null;
async function loadModels() {
  await Promise.all([
    model('Bookshelf', .42, [-S + T + .17, 0, 1.25], Math.PI / 2),
    model('Houseplant_6', .55, [-1.82, 0, -1.8]),
    model('Houseplant_3', .5, [1.95, .62, -1.82]),
    model('Houseplant_1', .7, [1.9, 0, -.55]),
    model('Light_Desk', .5, [DESK_X - .6, DESK_Y, DESK_Z - .2], .5),
    model('Trashcan_Small1', .45, [DESK_X + .95, 0, -1.25]),
  ]);
  const g = (await loader.loadAsync('./models/Casual.glb')).scene;
  const P = .9; g.scale.setScalar(P);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const mn = o.material?.name;
    if (mn === 'White') o.material = M(0xf2d27a, { roughness: .9 }); else if (mn?.startsWith('Hair')) o.material = M(0x15110e, { roughness: .55 }); else if (mn === 'Orange') o.material = M(0x2f3a4f, { roughness: .85 }); } });
  const root = new THREE.Group(); root.add(g); root.rotation.y = Math.PI; scene.add(root);
  const B = {}; g.traverse(o => { if (o.isBone) B[o.name] = o; });
  root.position.set(CHAIR.x, .5 - P, CHAIR.z + .02); root.updateMatrixWorld(true);
  const rq = root.getWorldQuaternion(new THREE.Quaternion());
  const aim = (bn, cn, d) => {
    const b = B[bn], c = B[cn]; b.updateWorldMatrix(true, true);
    const cur = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(cur, new THREE.Vector3(...d).normalize().applyQuaternion(rq));
    const bw = b.getWorldQuaternion(new THREE.Quaternion()), pw = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pw.invert().multiply(delta.multiply(bw))); b.updateWorldMatrix(false, true);
  };
  aim('Chest', 'Neck', [0, 1, .22]);
  for (const [s, sd] of [[1, 'L'], [-1, 'R']]) {
    aim('UpperLeg' + sd, 'LowerLeg' + sd, [s * .08, -.05, 1]);
    aim('LowerLeg' + sd, 'Foot' + sd, [0, -1, .12]);
    aim('UpperArm' + sd, 'LowerArm' + sd, [s * .14, -.62, .78]);
    aim('LowerArm' + sd, 'Hand' + sd, [-s * .2, .12, 1]);
    aim('Hand' + sd, 'Middle1' + sd, [-s * .05, -.3, 1]);
  }
  typing = ['HandL', 'HandR'].map(n => ({ b: B[n], q: B[n].quaternion.clone() }));
}
/* ================= 桌上手机（支架斜放，屏幕 = 画布贴图） ================= */
const PW = 640, PH = 1386;
const phC = document.createElement('canvas'); phC.width = PW; phC.height = PH; const pc = phC.getContext('2d');
const phT = new THREE.CanvasTexture(phC); phT.colorSpace = THREE.SRGBColorSpace; phT.anisotropy = 16;
const phone = new THREE.Group(); phone.position.set(DESK_X - .36, DESK_Y + .05, DESK_Z + .2); phone.rotation.set(-.95, .22, 0, 'YXZ'); scene.add(phone);
mesh(RB(.075, .155, .009, .009), M(0x1b1a21, { roughness: .25 }), [0, 0, 0], phone);
const phScreen = mesh(new THREE.PlaneGeometry(.068, .147), new THREE.MeshBasicMaterial({ map: phT, color: 0xf7f7f7, toneMapped: false }), [0, 0, .0047], phone, false);
{ const st = new THREE.Group(); st.position.set(DESK_X - .36, DESK_Y, DESK_Z + .17); st.rotation.y = .22; scene.add(st);
  mesh(RB(.08, .01, .07, .004), frameM, [0, .005, .0], st); mesh(RB(.07, .05, .006, .003), frameM, [0, .03, -.03], st).rotation.x = -.6; }

/* ================= 工具 ================= */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (u, a, b) => clamp((u - a) / (b - a));
const eo = t => 1 - Math.pow(1 - t, 3);
const back = t => t <= 0 ? 0 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const FONT = '"PingFang SC","Helvetica Neue",sans-serif', MONO = '"SF Mono",ui-monospace,Menlo,monospace';
const C = { bg: COLOR.scrBg, ink: COLOR.scrInk, lilac: COLOR.lilac, ai: COLOR.ai, ok: COLOR.ok, sub: 'rgba(35,33,43,.5)', line: 'rgba(35,33,43,.1)', card: '#ffffff' };
function pen(x) {
  return {
    rr(px, py, w, h, r, fill, stroke, lw = 2) { x.beginPath(); x.roundRect(px, py, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.stroke(); } },
    txt(s, px, py, size, color = C.ink, weight = 500, align = 'left', alpha = 1, font = FONT) { x.globalAlpha = alpha; x.fillStyle = color; x.font = `${weight} ${size}px ${font}`; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(s, px, py); x.globalAlpha = 1; },
    w(s, size, weight = 500, font = FONT) { x.font = `${weight} ${size}px ${font}`; return x.measureText(s).width; },
    check(px, py, r, a = 1) { if (a <= 0) return; x.globalAlpha = a; x.fillStyle = C.ok; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = r * .24; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(px - r * .42, py); x.lineTo(px - r * .1, py + r * .32); x.lineTo(px + r * .44, py - r * .3); x.stroke(); x.globalAlpha = 1; },
    spin(px, py, r, t) { x.lineWidth = r * .28; x.strokeStyle = 'rgba(255,207,31,.3)'; x.beginPath(); x.arc(px, py, r, 0, 7); x.stroke(); x.strokeStyle = '#e0a800'; x.lineCap = 'round'; x.beginPath(); x.arc(px, py, r, t * 8, t * 8 + 1.8); x.stroke(); },
    dot(px, py, r, c, a = 1) { x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.globalAlpha = 1; },
  };
}
const P = pen(pc), V = pen(tc), L = pen(sx);

/* ================= 时间轴：事件表 ================= */
const DUR = META.dur;
const EV = [];
BEATS.forEach((b) => Object.entries(b.screen || {}).forEach(([scr, list]) => list.forEach(([s, act, arg]) => EV.push({ T: b.t0 + s, scr, act, arg }))));
const at = (scr, act, arg) => EV.find(e => e.scr === scr && e.act === act && (arg === undefined || e.arg === arg))?.T ?? 1e9;
const beatAt = t => Math.max(0, BEATS.findIndex(b => t >= b.t0 && t < b.t1) < 0 ? BEATS.length - 1 : BEATS.findIndex(b => t >= b.t0 && t < b.t1));

/* ================= 手机屏：和总管的对话 ================= */
const tMe1 = at('phone', 'msgMe', '做个 20 秒短片脚本'), tBot1 = at('phone', 'msgBot'), tCard = at('phone', 'card'), tYes = at('phone', 'msgMe', '行'), tTap = at('phone', 'cursorTap'), tNotify = at('phone', 'notify');
function bubble(y, side, text, a, opt = {}) {
  const size = 34, padX = 28, h = 84, w = Math.min(470, P.w(text, size, 500) + padX * 2), x = side === 'me' ? PW - 36 - w : 112;
  pc.globalAlpha = a; pc.save(); pc.translate(0, (1 - a) * 24);
  if (side === 'bot') { P.dot(68, y + 42, 28, C.lilac); P.txt('总', 68, y + 43, 28, '#fff', 700, 'center'); }
  P.rr(x, y, w, h, 28, side === 'me' ? C.ai : C.card, side === 'me' ? null : C.line);
  P.txt(text, x + padX, y + h / 2 + 1, size, C.ink, side === 'me' ? 600 : 500);
  if (opt.label) P.txt(opt.label, x + w, y - 18, 22, C.sub, 500, 'right');
  pc.restore(); pc.globalAlpha = 1;
  return h + (opt.label ? 44 : 26);
}
function drawPhone(t) {
  pc.setTransform(1, 0, 0, 1, 0, 0);
  pc.fillStyle = C.bg; pc.fillRect(0, 0, PW, PH);
  P.txt('9:41', 52, 46, 28, C.ink, 600);
  P.rr(PW - 96, 34, 52, 24, 7, null, C.ink, 3); P.rr(PW - 92, 38, 34, 16, 3, C.ink);
  // 顶栏
  pc.fillStyle = '#fff'; pc.fillRect(0, 86, PW, 128); pc.fillStyle = C.line; pc.fillRect(0, 213, PW, 2);
  P.dot(84, 150, 40, C.lilac); P.txt('总', 84, 152, 38, '#fff', 700, 'center');
  P.txt('总管', 142, 132, 40, C.ink, 700); P.txt('Grok Bot · 在线', 142, 176, 26, C.sub);
  // 消息流：自下而上溢出时整体上推
  const items = [];
  if (t >= tMe1) items.push({ T: tMe1, h: 128, draw: (y, a) => bubble(y, 'me', '做个 20 秒短片脚本', a, { label: '语音转文字' }) });
  if (t >= tBot1 - .45) items.push({ T: tBot1 - .45, h: 110, draw: (y, a) => t < tBot1 ? typingDots(y, a) : bubble(y, 'bot', '收到，编号 T12', 1) });
  if (t >= tCard) items.push({ T: tCard, h: 446, draw: (y, a) => kickCard(y, a, t) });
  if (t >= tYes) items.push({ T: tYes, h: 110, draw: (y, a) => bubble(y, 'me', '行', a) });
  if (t >= tNotify + .2) items.push({ T: tNotify + .2, h: 110, draw: (y, a) => bubble(y, 'bot', 'T12 已完成 · 分镜说明.md', a) });
  const top = 250, bottom = PH - 170;
  let total = items.reduce((n, it) => n + it.h, 0);
  let y = top - Math.max(0, total - (bottom - top));
  pc.save(); pc.beginPath(); pc.rect(0, 216, PW, bottom - 216 + 20); pc.clip();
  for (const it of items) { it.draw(y, eo(seg(t, it.T, it.T + .35))); y += it.h; }
  pc.restore();
  // 输入栏：第 1 幕先「按住说话」录音，再发送
  pc.fillStyle = '#fff'; pc.fillRect(0, PH - 150, PW, 150); pc.fillStyle = C.line; pc.fillRect(0, PH - 150, PW, 2);
  const rec = t > .15 && t < tMe1;
  P.rr(36, PH - 122, PW - 72, 84, 42, rec ? C.ai : C.bg);
  if (rec) { for (let i = 0; i < 15; i++) { const h = 12 + Math.abs(Math.sin(t * 11 + i * .9)) * 38; P.rr(PW / 2 - 150 + i * 20, PH - 80 - h / 2, 9, h, 4, C.ink); } }
  else P.txt('按住 说话', PW / 2, PH - 79, 30, C.sub, 500, 'center');
  // 光标点「行」
  if (t > tYes - .45 && t < tTap + .6) {
    const k = eo(seg(t, tYes - .45, tYes - .05)), cx = 244 + (1 - k) * 140, cy = cardBtnY + (1 - k) * 140;
    const press = t > tYes - .1 && t < tYes + .15;
    if (t > tYes - .1) { const r = seg(t, tYes - .1, tYes + .4); P.dot(cx, cy, 20 + r * 50, C.ink, .25 * (1 - r)); }
    P.dot(cx, cy, press ? 17 : 21, C.ink, .9); P.dot(cx, cy, press ? 7 : 9, '#fff', .9);
  }
  // 系统通知
  if (t >= tNotify) {
    const k = eo(seg(t, tNotify, tNotify + .4)), y0 = -150 + k * 186;
    pc.save(); pc.shadowColor = 'rgba(35,33,43,.22)'; pc.shadowBlur = 30; pc.shadowOffsetY = 8;
    P.rr(24, y0, PW - 48, 130, 30, '#fff'); pc.restore();
    P.dot(84, y0 + 65, 32, C.lilac); P.txt('总', 84, y0 + 67, 30, '#fff', 700, 'center');
    P.txt('总管 · 刚刚', 134, y0 + 42, 24, C.sub, 500);
    P.txt('T12 已完成', 134, y0 + 86, 36, C.ink, 700); P.check(PW - 72, y0 + 65, 22);
  }
  phT.needsUpdate = true;
}
function typingDots(y, a) {
  P.dot(68, y + 42, 28, C.lilac, a); P.txt('总', 68, y + 43, 28, '#fff', 700, 'center', a);
  P.rr(112, y, 120, 84, 28, C.card, C.line);
  for (let i = 0; i < 3; i++) P.dot(146 + i * 26, y + 42, 7, C.sub, .4 + .6 * Math.abs(Math.sin(clk2 * 6 + i)));
  return 110;
}
let clk2 = 0, cardBtnY = 0;
function kickCard(y, a, t) {
  const x = 112, w = PW - 148, h = 420;
  pc.globalAlpha = a; pc.save(); pc.translate(0, (1 - a) * 40);
  P.dot(68, y + 42, 28, C.lilac); P.txt('总', 68, y + 43, 28, '#fff', 700, 'center');
  P.rr(x, y, w, h, 28, C.card, C.line);
  pc.save(); pc.beginPath(); pc.roundRect(x, y, w, 78, [28, 28, 0, 0]); pc.fillStyle = C.lilac; pc.fill(); pc.restore();
  P.txt('开工卡 · T12', x + 28, y + 40, 32, '#fff', 700);
  const rows = [['目标', '20 秒派活短片'], ['默认值', '6 幕 · 无配音'], ['待定', '3 条']];
  rows.forEach(([k, v], i) => {
    const ry = y + 120 + i * 62;
    if (i === 2) P.rr(x + 18, ry - 26, w - 36, 52, 12, 'rgba(255,207,31,.35)');
    P.txt(k, x + 32, ry, 28, C.sub); P.txt(v, x + 150, ry, 30, C.ink, 600);
  });
  const ok = t >= tTap;
  cardBtnY = y + 350;
  P.rr(x + 24, y + 318, (w - 60) / 2, 66, 33, ok ? C.ok : C.ai); P.txt(ok ? '✓ 已确认' : '行', x + 24 + (w - 60) / 4, y + 352, 30, ok ? '#fff' : C.ink, 700, 'center');
  P.rr(x + 36 + (w - 60) / 2, y + 318, (w - 60) / 2, 66, 33, null, C.line, 3); P.txt('改', x + 36 + (w - 60) * .75, y + 352, 30, C.sub, 600, 'center');
  pc.restore(); pc.globalAlpha = 1;
  return h + 26;
}

/* ================= 电视：总管调度台（收件箱） ================= */
const tFile = at('tv', 'file'), tLine = at('tv', 'typeLine'), tDot = at('tv', 'dot'), tStatus = at('tv', 'status');
const tDispatch = BEATS[2].t0;
function drawTVScreen(t) {
  tc.setTransform(2, 0, 0, 2, 0, 0); // 按 768×432 坐标画，2 倍清晰度
  tc.fillStyle = C.bg; tc.fillRect(0, 0, 768, 432);
  tc.fillStyle = '#fff'; tc.fillRect(0, 0, 768, 56); tc.fillStyle = C.line; tc.fillRect(0, 56, 768, 1);
  V.dot(34, 28, 15, C.lilac); V.txt('总', 34, 29, 15, '#fff', 700, 'center');
  V.txt('总管 · 调度台', 58, 28, 22, C.ink, 700);
  V.rr(640, 15, 106, 26, 13, 'rgba(107,104,128,.12)'); V.txt('Grok Bot', 693, 28, 14, C.lilac, 600, 'center');
  // 左：收件箱文件
  const fa = eo(seg(t, tFile - .2, tFile + .2));
  V.rr(20, 72, 440, 340, 14, '#fff', C.line);
  V.rr(32, 84, 220, 32, 8, fa > .5 ? 'rgba(255,207,31,.35)' : 'rgba(35,33,43,.05)');
  V.txt('inbox/requests.md', 44, 100, 15, C.ink, 600, 'left', 1, MONO);
  const lines = [['## T08 周报草稿', 1], ['## T09 竞品报告', 1]];
  lines.forEach(([s], i) => { V.txt(s, 64, 150 + i * 46, 19, C.sub, 500, 'left', 1, MONO); V.check(430, 150 + i * 46, 9); });
  if (t >= tLine) {
    const full = '## T12 短片脚本', n = Math.ceil(seg(t, tLine, tLine + .8) * full.length), y = 150 + 2 * 46;
    if (t < tLine + 2) V.rr(40, y - 20, 410, 40, 8, 'rgba(255,207,31,.18)');
    V.txt(full.slice(0, n), 64, y, 19, C.ink, 700, 'left', 1, MONO);
    if (t < tLine + 1.1 && Math.floor(t * 4) % 2 === 0) { tc.fillStyle = C.ink; tc.fillRect(64 + V.w(full.slice(0, n), 19, 700, MONO) + 3, y - 12, 3, 24); }
    if (t >= tDot) V.dot(48, y, 7 * back(seg(t, tDot, tDot + .4)), '#e0a800');
  }
  // 右：任务状态
  V.rr(476, 72, 272, 340, 14, '#fff', C.line);
  V.txt('任务状态', 494, 100, 16, C.sub, 600);
  [['T08', '已完成'], ['T09', '已完成']].forEach(([k, s], i) => { V.txt(k, 494, 140 + i * 40, 17, C.ink, 600, 'left', 1, MONO); V.txt(s, 728, 140 + i * 40, 15, '#1f9d57', 600, 'right'); });
  if (t >= tLine + .8) {
    const y = 140 + 2 * 40 + 14;
    V.rr(486, y - 26, 252, t >= tStatus ? 110 : 52, 10, t >= tStatus ? 'rgba(61,220,132,.14)' : 'rgba(255,207,31,.2)');
    V.txt('T12', 494, y, 19, C.ink, 800, 'left', 1, MONO);
    if (t < tDispatch) V.txt('待派发', 728, y, 16, C.sub, 600, 'right');
    else if (t < tStatus) { V.txt('后台执行中', 700, y, 16, C.ink, 600, 'right'); V.spin(720, y, 7, t); }
    else {
      const k = back(seg(t, tStatus, tStatus + .5));
      V.txt('已完成', 700, y, 18, '#1f9d57', 700, 'right'); V.check(722, y, 10 * k);
      V.rr(494, y + 34, 18, 24, 3, '#fff', C.sub, 1.5); V.txt('分镜说明.md', 522, y + 46, 16, C.ink, 600, 'left', eo(seg(t, tStatus + .2, tStatus + .6)), MONO);
    }
  }
  tvT.needsUpdate = true;
}

/* ================= 笔记本：后台 Claude ================= */
const tLane = [1, 2, 3].map(i => at('laptop', 'lane', i)), tQueue = at('laptop', 'queue'), tLaneDone = at('laptop', 'laneDone'), tQ2L = at('laptop', 'queueToLane');
const tKCard = at('laptop', 'card'), tLogs = EV.filter(e => e.scr === 'laptop' && e.act === 'log'), tRing = at('laptop', 'ring');
const LANES = ['T12 短片脚本', 'T10 周报草稿', 'T11 竞品报告'];
function lane(i, y, t) {
  const on = t >= tLane[i], done2 = i === 1 && t >= tLaneDone && t < tQ2L, t13 = i === 1 && t >= tQ2L;
  const t12done = i === 0 && t >= tRing + .6;
  L.rr(48, y, 640, 128, 20, on ? '#fff' : 'rgba(35,33,43,.03)', on ? C.line : 'rgba(35,33,43,.12)', 2);
  if (on) { L.rr(48, y, 12, 128, [20, 0, 0, 20], done2 || t12done ? C.ok : C.ai); }
  L.txt('Claude ' + '①②③'[i], 84, y + 40, 26, C.sub, 600);
  if (!on) { L.txt('空闲', 84, y + 88, 34, 'rgba(35,33,43,.3)', 600); return; }
  const slide = t13 ? eo(seg(t, tQ2L, tQ2L + .5)) : 1;
  const name = t13 ? 'T13 看板刷新' : LANES[i];
  sx.save(); if (t13) sx.translate(0, (1 - slide) * 300); sx.globalAlpha = t13 ? slide : eo(seg(t, tLane[i], tLane[i] + .3));
  L.txt(name, 84, y + 88, 38, C.ink, 700); sx.restore(); sx.globalAlpha = 1;
  if (done2 || t12done) L.check(640, y + 64, 26, back(seg(t, done2 ? tLaneDone : tRing + .6, (done2 ? tLaneDone : tRing + .6) + .4)));
  else L.spin(640, y + 64, 20, t + i);
}
function drawLaptop(t) {
  sx.setTransform(K, 0, 0, K, 0, 0);
  sx.fillStyle = C.bg; sx.fillRect(0, 0, 1440, 900);
  sx.fillStyle = '#fff'; sx.fillRect(0, 0, 1440, 64); sx.fillStyle = C.line; sx.fillRect(0, 64, 1440, 2);
  L.dot(48, 32, 16, '#d97757'); L.txt('后台 Claude', 76, 33, 28, C.ink, 700);
  L.txt('最多 3 个并行', 1392, 33, 24, C.sub, 600, 'right');
  L.txt('并行泳道', 48, 112, 26, C.sub, 600);
  for (let i = 0; i < 3; i++) lane(i, 140 + i * 150, t);
  // 排队槽
  L.txt('排队', 48, 622, 26, C.sub, 600);
  L.rr(48, 648, 640, 110, 20, null, 'rgba(35,33,43,.18)', 2); sx.setLineDash([]);
  if (t >= tQueue && t < tQ2L + .05) {
    const a = back(seg(t, tQueue, tQueue + .4));
    sx.save(); sx.translate(368, 703); sx.scale(a, a); L.rr(-300, -40, 600, 80, 16, 'rgba(107,104,128,.14)'); L.txt('T13 看板刷新', -270, 0, 32, C.lilac, 700); L.txt('排队中', 270, 0, 26, C.sub, 600, 'right'); sx.restore();
  } else if (t < tQueue) L.txt('—', 368, 703, 30, 'rgba(35,33,43,.25)', 500, 'center');
  // 右侧：按阶段切换
  const X = 736, Wd = 656;
  if (t < tKCard) {
    L.rr(X, 96, Wd, 300, 24, '#fff', C.line);
    L.txt('收到总管派活', X + 36, 150, 28, C.sub, 600);
    L.txt(t >= tLane[0] ? 'T12 短片脚本' : '等待任务…', X + 36, 220, 48, C.ink, 800);
    if (t >= tLane[0]) L.txt('来自 inbox/requests.md', X + 36, 290, 26, C.sub, 500, 'left', 1, MONO);
  } else if (t < BEATS[4].t0) {
    const a = back(seg(t, tKCard, tKCard + .5)), fly = eo(seg(t, BEATS[3].t0 + 1.1, BEATS[3].t0 + 1.7));
    sx.save(); sx.translate(X + Wd / 2, 420); sx.scale(a * (1 - fly * .3), a * (1 - fly * .3)); sx.translate(fly * 260, -fly * 220); sx.globalAlpha = 1 - fly * .6;
    sx.shadowColor = 'rgba(35,33,43,.18)'; sx.shadowBlur = 40; sx.shadowOffsetY = 12; L.rr(-Wd / 2, -320, Wd, 640, 28, '#fff'); sx.shadowColor = 'transparent';
    sx.save(); sx.beginPath(); sx.roundRect(-Wd / 2, -320, Wd, 100, [28, 28, 0, 0]); sx.fillStyle = C.lilac; sx.fill(); sx.restore();
    L.txt('开工卡 · T12', -Wd / 2 + 40, -270, 40, '#fff', 800);
    const rows = [['目标', '20 秒派活短片'], ['默认值', '6 幕 · 无配音 · 灰丁香'], ['待定', '3 条，等你拍板']];
    rows.forEach(([k, v], i) => {
      const ry = -150 + i * 110, ra = eo(seg(t, tKCard + .2 + i * .15, tKCard + .5 + i * .15));
      if (i === 2) L.rr(-Wd / 2 + 24, ry - 42, Wd - 48, 84, 16, `rgba(255,207,31,${.25 + .25 * Math.abs(Math.sin(t * 5))})`);
      L.txt(k, -Wd / 2 + 48, ry, 30, C.sub, 600, 'left', ra); L.txt(v, -Wd / 2 + 210, ry, 36, C.ink, 700, 'left', ra);
    });
    L.txt('已发到你手机，等你回复…', -Wd / 2 + 48, 250, 26, C.sub, 500);
    sx.restore(); sx.globalAlpha = 1;
  } else {
    L.rr(X, 96, Wd, 80, 20, 'rgba(61,220,132,.12)');
    L.check(X + 44, 136, 18); L.txt('开工卡已确认 · T12 短片脚本', X + 76, 137, 28, C.ink, 700);
    L.rr(X, 196, Wd, 360, 24, '#fff', C.line);
    L.txt('执行日志', X + 36, 240, 26, C.sub, 600);
    tLogs.forEach((e, i) => {
      if (t < e.T) return;
      const y = 300 + i * 64, nx = tLogs[i + 1]?.T ?? tRing, a = eo(seg(t, e.T, e.T + .25));
      if (t >= nx) L.check(X + 52, y, 18, 1); else L.spin(X + 52, y, 15, t);
      L.txt(e.arg, X + 90, y, 32, C.ink, 600, 'left', a);
    });
    // 交付前自查圆环
    L.rr(X, 576, Wd, 220, 24, '#fff', C.line);
    if (t >= tRing) {
      const p = eo(seg(t, tRing, tRing + .8)), ok = p >= 1;
      sx.lineWidth = 16; sx.strokeStyle = C.line; sx.beginPath(); sx.arc(X + 130, 686, 64, 0, 7); sx.stroke();
      sx.strokeStyle = ok ? C.ok : '#e0a800'; sx.lineCap = 'round'; sx.beginPath(); sx.arc(X + 130, 686, 64, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); sx.stroke();
      if (ok) L.check(X + 130, 686, 30, back(seg(t, tRing + .8, tRing + 1.2)));
      L.txt('交付前自查', X + 240, 650, 28, C.sub, 600);
      L.txt(ok ? '自查通过' : '检查中…', X + 240, 712, 48, ok ? '#1f9d57' : C.ink, 800);
    } else L.txt('交付前自查 · 待执行', X + 36, 686, 28, 'rgba(35,33,43,.35)', 600);
  }
  scrTex.needsUpdate = true;
}

/* ================= 镜头：机位 ================= */
scene.updateMatrixWorld(true);
const wp = (o, d) => { const p = o.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())); return { p, n, cam: p.clone().addScaledVector(n, d) }; };
const PHN = wp(phScreen, .25), TVS = wp(tvScreen, .95), LAP = wp(screenMesh, .355);
// 时间轴里的特写机位按实物屏幕法线重算（保证屏幕正对镜头、字可读），广角沿用时间轴
const SHOTS = {
  wide: { p: new THREE.Vector3(8.2, 7.3, 7.0), l: new THREE.Vector3(0, 1.2, -.75), f: 24 },
  phone: { p: PHN.cam.clone().add(new THREE.Vector3(0, .02, 0)), l: PHN.p.clone(), f: 40 },
  tv: { p: TVS.cam, l: TVS.p, f: 40 },
  laptop: { p: LAP.cam, l: LAP.p, f: 46 },
};
// 关键帧 → 分段插值（每段从上一段在该时刻的位置出发）
const KF = [];
BEATS.forEach(b => b.cam.forEach(([s, shot, d]) => KF.push({ T: b.t0 + s, to: SHOTS[shot], d })));
const camSegs = [];
KF.forEach((k, i) => {
  const prev = camSegs[i - 1];
  const from = prev ? evalSeg(prev, k.T) : { p: k.to.p.clone(), l: k.to.l.clone(), f: k.to.f };
  camSegs.push({ T: k.T, d: Math.max(.001, k.d), from, to: k.to });
});
function evalSeg(sg, t) { const e = ease(clamp((t - sg.T) / sg.d)); return { p: sg.from.p.clone().lerp(sg.to.p, e), l: sg.from.l.clone().lerp(sg.to.l, e), f: sg.from.f + (sg.to.f - sg.from.f) * e }; }
function camAt(t) { let sg = camSegs[0]; for (const s of camSegs) if (t >= s.T) sg = s; return evalSeg(sg, t); }

/* ================= 黄光连线 ================= */
const beamMat = () => new THREE.MeshBasicMaterial({ color: 0xffcf1f, toneMapped: false, transparent: true, depthWrite: false });
const ANCH = { phone: PHN.p.clone().addScaledVector(PHN.n, .01), tv: TVS.p.clone().addScaledVector(TVS.n, .02), laptop: LAP.p.clone().addScaledVector(LAP.n, .01) };
function arc(a, b) { const m = a.clone().add(b).multiplyScalar(.5); m.y += .35; m.z += .25; return new THREE.QuadraticBezierCurve3(a, m, b); }
function makeBeam(curve, T, d, persist) {
  const geo = new THREE.TubeGeometry(curve, 120, .005, 8, false), mat = beamMat(), m = new THREE.Mesh(geo, mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.018, 16, 12), beamMat());
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.04, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false, transparent: true, opacity: .35, depthWrite: false }));
  scene.add(m, head, halo);
  return { curve, T, d, persist, m, head, halo, n: geo.index.count };
}
const beams = [];
BEATS.forEach(b => (b.beam || []).forEach(([s, from, to, d]) => {
  if (from === 'loop') {
    const pts = [ANCH.phone, ANCH.phone.clone().lerp(ANCH.tv, .5).add(new THREE.Vector3(0, .3, .35)), ANCH.tv, ANCH.tv.clone().lerp(ANCH.laptop, .5).add(new THREE.Vector3(0, .25, .35)), ANCH.laptop, ANCH.laptop.clone().lerp(ANCH.phone, .5).add(new THREE.Vector3(0, .12, .2))];
    beams.push(makeBeam(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .5), b.t0 + s, d, true));
  } else beams.push(makeBeam(arc(ANCH[from], ANCH[to]), b.t0 + s, d, false));
}));
// 第 4 幕：开工卡从笔记本飞到手机（分镜画面描述，时间轴未单列）
beams.push(makeBeam(arc(ANCH.laptop, ANCH.phone), BEATS[3].t0 + 1.1, .6, false));
function updateBeams(t) {
  for (const b of beams) {
    const k = seg(t, b.T, b.T + b.d), fade = b.persist ? 1 : 1 - seg(t, b.T + b.d + .25, b.T + b.d + .75);
    const vis = t >= b.T && fade > 0;
    b.m.visible = b.head.visible = b.halo.visible = vis;
    if (!vis) continue;
    b.m.geometry.setDrawRange(0, Math.floor(b.n * eo(k) / 6) * 6);
    b.m.material.opacity = .9 * fade;
    const hp = b.persist && k >= 1 ? ((t - b.T - b.d) * .35) % 1 : eo(k);
    b.head.position.copy(b.curve.getPoint(hp)); b.halo.position.copy(b.head.position);
    b.head.material.opacity = fade; b.halo.material.opacity = .35 * fade * (1 + .3 * Math.sin(t * 9));
  }
}

/* ================= HTML 叠层：流程条 / 字幕 / 控制 ================= */
const flowEl = document.getElementById('flow'), capEl = document.getElementById('cap'), barEl = document.getElementById('bar'), btn = document.getElementById('pp');
flowEl.innerHTML = FLOW.map((s, i) => (i ? '<span class="sep"></span>' : '') + `<button class="n" data-i="${i}" title="跳到：${s}"><i></i><span>${s}</span></button>`).join('');
let lastFlow = -2, lastCap = '';
function capAt(t) { const b = BEATS[beatAt(t)]; if (!Array.isArray(b.cap)) return b.cap; let c = b.cap[0][1]; for (const [s, x] of b.cap) if (t >= b.t0 + s) c = x; return c; }
function updateOverlay(t) {
  const bi = beatAt(t);
  if (bi !== lastFlow) { lastFlow = bi; flowEl.querySelectorAll('.n').forEach(n => { const k = +n.dataset.i; n.className = 'n' + (k === bi ? ' on' : k < bi ? ' done' : ''); }); }
  const c = capAt(t);
  if (c !== lastCap) { lastCap = c; capEl.innerHTML = `<span class="k">${String(bi + 1).padStart(2, '0')} / ${String(BEATS.length).padStart(2, '0')}</span><h2>${c}</h2>`; if (!TIMELINE) { capEl.classList.remove('show'); void capEl.offsetWidth; capEl.classList.add('show'); } }
  barEl.style.transform = `scaleX(${(t / DUR).toFixed(4)})`;
}

/* ================= 渲染一帧（只依赖 t，可逐帧复现） ================= */
const TIMELINE = Q.has('timeline');
function renderAt(t) {
  t = clamp(t, 0, DUR); clk2 = t;
  const c = camAt(t);
  camera.position.copy(c.p); camera.lookAt(c.l); if (camera.fov !== c.f) { camera.fov = c.f; camera.updateProjectionMatrix(); }
  if (typing) typing.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.max(0, Math.sin(t * 14 + i * 2.1)) * .12, 0, 0))));
  phones.forEach((p, i) => p.material.color.setHSL(.7, .2, .5 + Math.max(0, Math.sin(t * 2 + i * 1.7)) * .25));
  minH.rotation.z = -t * 1.2; hourH.rotation.z = -t * .1;
  steam.forEach((s, i) => { const k = (t * .35 + i / 3) % 1; s.position.y = DESK_Y + .12 + k * .12; s.position.x = DESK_X + .46 + Math.sin(k * 6 + i) * .01; s.material.opacity = .22 * Math.sin(k * Math.PI); s.scale.setScalar(.6 + k); });
  updateDust(t);
  drawPhone(t); drawTVScreen(t); drawLaptop(t);
  updateBeams(t); updateOverlay(t);
  composer.render();
}

/* ================= 播放控制 ================= */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let T0 = Q.has('t') ? +Q.get('t') : 0, playing = !TIMELINE && !reduced, userPaused = false, inView = true, hold = 0;
if (reduced && !Q.has('t')) T0 = DUR;
const setBtn = () => { btn.dataset.state = playing ? 'pause' : 'play'; btn.setAttribute('aria-label', playing ? '暂停' : '播放'); };
btn.onclick = () => { userPaused = playing; playing = !playing; if (playing && T0 >= DUR) T0 = 0; setBtn(); };
flowEl.onclick = (e) => { const n = e.target.closest('.n'); if (!n) return; T0 = BEATS[+n.dataset.i].t0; hold = 0; renderAt(T0); };
document.getElementById('track').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); T0 = clamp((e.clientX - r.left) / r.width) * DUR; hold = 0; renderAt(T0); };
// 进视口自动播、离开暂停（同源 iframe 里 IO 按顶层视口计算）
new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { threshold: .35 }).observe(document.body);
window.__seek = (t) => { T0 = t; renderAt(t); return true; };
setBtn();

let last = performance.now();
function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!TIMELINE && inView && !document.hidden) {
    if (playing) {
      if (T0 < DUR) T0 += dt; else { T0 = DUR; hold += dt; if (hold >= 1.5) { hold = 0; T0 = 0; } }
    }
    renderAt(T0);
  }
  requestAnimationFrame(tick);
}
renderAt(T0);
await loadModels();
renderAt(T0);
document.title = 'ready';
if (!TIMELINE) requestAnimationFrame(tick);
