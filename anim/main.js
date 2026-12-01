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

const Q = new URLSearchParams(location.search);
const LITE = Q.has('lite');   // 无头截图用：关掉 AO

/* ================= 渲染器 + 后期 ================= */
const W = () => innerWidth, H = () => innerHeight;
const gl = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true });
gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(W(), H());
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0;
gl.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070a);
const pmrem = new THREE.PMREMGenerator(gl);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .1;
const camera = new THREE.PerspectiveCamera(24, W() / H(), .05, 80);

const composer = new EffectComposer(gl);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, W(), H());
gtao.updateGtaoMaterial({ radius: .32, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 });
gtao.blendIntensity = .95;
if (!LITE) composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), .55, .5, .82);
composer.addPass(bloom);
const vignette = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amt: { value: .5 } },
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
const wallM = M(0xefe7da, { roughness: .95 });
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
const trim = M(0xe7dfd2);
mesh(new THREE.BoxGeometry(S * 2, .025, T + .012), trim, [0, WALL_H + .012, -S + T / 2], scene, false);
mesh(new THREE.BoxGeometry(T + .012, .025, S * 2), trim, [wallX, WALL_H + .012, 0], scene, false);
mesh(new THREE.BoxGeometry(S * 2, .09, .02), trim, [0, .045, -S + T + .01]);
mesh(new THREE.BoxGeometry(.02, .09, S * 2), trim, [-S + T + .01, .045, 0]);
const wzc = (WZ0 + WZ1) / 2, wyc = (WY0 + WY1) / 2;
for (const z of [WZ0, wzc, WZ1]) mesh(new THREE.BoxGeometry(.06, WY1 - WY0, .045), frameM, [wallX, wyc, z]);
for (const y of [WY0, wyc + .25, WY1]) mesh(new THREE.BoxGeometry(.06, .04, WZ1 - WZ0), frameM, [wallX, y, wzc]);
mesh(new THREE.BoxGeometry(.24, .035, WZ1 - WZ0 + .1), M(0xfaf7f2), [wallX + .1, WY0 - .015, wzc]);
const skyT = canvasTex(1024, 512, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#2b2a5e'); g.addColorStop(.45, '#a8507a'); g.addColorStop(.75, '#ff9a52'); g.addColorStop(1, '#ffd08a'); c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 40; i++) { const x = (i * 97) % 1024, w = 30 + (i * 13) % 50, h = 80 + (i * 53) % 200; c.fillStyle = '#1d1630'; c.fillRect(x, 512 - h, w, h); for (let wy = 512 - h + 10; wy < 500; wy += 16) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (((wx * 7 + wy * 3 + i) % 5) < 2) { c.fillStyle = 'rgba(255,200,120,.85)'; c.fillRect(wx, wy, 4, 6); } }
});
mesh(new THREE.PlaneGeometry(2.4, 1.62), new THREE.MeshBasicMaterial({ map: skyT, toneMapped: false }), [-S - .22, wyc, wzc], scene, false).rotation.y = Math.PI / 2;

/* ================= 阳光：光束 + 灰尘 ================= */
const SUN_DIR = new THREE.Vector3(6.2, -3.0, -1.5).normalize();
const beamT = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,170,100,0)'); g.addColorStop(.3, 'rgba(255,170,100,.9)'); g.addColorStop(1, 'rgba(255,170,100,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
const beamM = new THREE.MeshBasicMaterial({ map: beamT, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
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
scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffc58a, size: .012, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })));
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
const screenMesh = mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ map: scrTex, color: 0xcfcfcf, toneMapped: false }), [0, .114, .0006], lid, false);
const screenGlow = new THREE.PointLight(0x9fb4ff, .45, 1.2, 2); screenGlow.position.set(DESK_X, DESK_Y + .2, DESK_Z + .4); scene.add(screenGlow);

/* ================= 桌面道具 ================= */
const recorder = new THREE.Group(); recorder.position.set(DESK_X + .5, DESK_Y, DESK_Z + .2); scene.add(recorder);
mesh(new THREE.CylinderGeometry(.03, .032, .014, 40), M(0xf4f2ee, { roughness: .35 }), [0, .007, 0], recorder);
const led = mesh(new THREE.SphereGeometry(.004, 12, 12), new THREE.MeshBasicMaterial({ color: 0x552222, toneMapped: false }), [0, .015, 0], recorder, false);
mesh(new THREE.CylinderGeometry(.04, .034, .1, 32), M(0xffffff, { roughness: .3 }), [DESK_X + .46, DESK_Y + .05, DESK_Z - .14]);
mesh(new THREE.CylinderGeometry(.034, .034, .002, 32), M(0x4a2c1a), [DESK_X + .46, DESK_Y + .1, DESK_Z - .14], scene, false);
const steam = []; for (let i = 0; i < 3; i++) steam.push(mesh(new THREE.SphereGeometry(.012, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .25, depthWrite: false }), [DESK_X + .46, DESK_Y + .12, DESK_Z - .14], scene, false));
mesh(RB(.16, .012, .22, .004), M(0xffcf1f, { roughness: .8 }), [DESK_X - .42, DESK_Y + .006, DESK_Z + .1]).rotation.y = .18;
mesh(RB(.15, .008, .2, .003), M(0xf5f1e8, { roughness: .9 }), [DESK_X - .41, DESK_Y + .016, DESK_Z + .09]).rotation.y = .1;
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
const tvC = document.createElement('canvas'); tvC.width = 768; tvC.height = 432; const tc = tvC.getContext('2d');
const tvT = new THREE.CanvasTexture(tvC); tvT.colorSpace = THREE.SRGBColorSpace;
function drawTV(t) {
  tc.fillStyle = '#0e1015'; tc.fillRect(0, 0, 768, 432);
  tc.fillStyle = '#fff'; tc.font = '600 30px "PingFang SC",sans-serif'; tc.fillText('业务看板', 36, 58);
  [['周活', 34.7 + Math.sin(t) * .4], ['转化率', 12.4 + Math.sin(t * 1.3) * .3]].forEach(([n, v], i) => {
    tc.fillStyle = 'rgba(255,255,255,.45)'; tc.font = '22px "PingFang SC",sans-serif'; tc.fillText(n, 36 + i * 250, 112);
    tc.fillStyle = i ? '#ffcf1f' : '#fff'; tc.font = '600 52px monospace'; tc.fillText(v.toFixed(1), 36 + i * 250, 168);
  });
  tc.strokeStyle = '#ffcf1f'; tc.lineWidth = 5; tc.beginPath();
  for (let x = 0; x <= 690; x += 10) { const y = 360 - Math.sin(x / 70 + t) * 30 - x * .1; x ? tc.lineTo(40 + x, y) : tc.moveTo(40, y); } tc.stroke();
  tvT.needsUpdate = true;
}
const tv = new THREE.Group(); tv.position.set(1.15, 1.68, -S + T + .03); scene.add(tv);
mesh(RB(1.06, .62, .045, .014), M(0x111317, { roughness: .3 }), [0, 0, 0], tv);
mesh(new THREE.PlaneGeometry(1.0, .5625), new THREE.MeshBasicMaterial({ map: tvT, color: 0xcfcfcf, toneMapped: false }), [0, 0, .024], tv, false);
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
mesh(new THREE.CylinderGeometry(.95, .95, .012, 64), M(0xe9dcc0, { roughness: 1 }), [DESK_X, .006, -.85], scene, false);
mesh(new THREE.TorusGeometry(.88, .008, 6, 96), M(0xd6c39d, { roughness: 1 }), [DESK_X, .013, -.85], scene, false).rotation.x = Math.PI / 2;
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
scene.add(new THREE.HemisphereLight(0x5a66a8, 0x2a1d16, .38));
const sun = new THREE.DirectionalLight(0xff8f45, 3.6);
sun.position.copy(new THREE.Vector3(-.4, .4, -.7).addScaledVector(SUN_DIR, -9)); sun.target.position.set(-.4, .4, -.7);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 2, far: 20 });
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0x8f9cff, .22); fill.position.set(5, 6, 6); scene.add(fill);
const recGlow = new THREE.PointLight(0xff4a4a, 0, .5, 2); recGlow.position.copy(recorder.position).add(new THREE.Vector3(0, .05, 0)); scene.add(recGlow);

/* ================= 室内灯光（傍晚开灯） ================= */
// 台灯
const lampL = new THREE.SpotLight(0xffb067, 3.5, 2.2, .8, .6, 1.6);
lampL.position.set(DESK_X - .5, DESK_Y + .48, DESK_Z - .12); lampL.target.position.set(DESK_X - .25, DESK_Y, DESK_Z + .1);
lampL.castShadow = true; lampL.shadow.mapSize.set(1024, 1024); lampL.shadow.bias = -.0005; lampL.shadow.radius = 4; scene.add(lampL, lampL.target);
// 桌后灯带：品牌黄，洗亮后墙
mesh(new THREE.BoxGeometry(1.36, .012, .012), new THREE.MeshBasicMaterial({ color: 0xffc21f, toneMapped: false }), [DESK_X, DESK_Y - .05, -S + T + .025], scene, false);
const strip = new THREE.RectAreaLight(0xffb81f, 9, 1.4, .06); strip.position.set(DESK_X, DESK_Y - .03, -S + T + .05); strip.lookAt(DESK_X, DESK_Y + .3, -S); scene.add(strip);
const strip2 = new THREE.RectAreaLight(0xffb81f, 4, 1.4, .06); strip2.position.set(DESK_X, DESK_Y - .08, -S + T + .05); strip2.lookAt(DESK_X, -.5, -S + T + .4); scene.add(strip2);
// 大屏背光：冷紫
const tvBack = new THREE.RectAreaLight(0x7b5cff, 10, 1.1, .66); tvBack.position.set(1.15, 1.68, -S + T + .005); tvBack.lookAt(1.15, 1.68, -S - 1); scene.add(tvBack);
const tvFront = new THREE.RectAreaLight(0x9fb4ff, 2.5, 1.0, .56); tvFront.position.set(1.15, 1.68, -S + T + .06); tvFront.lookAt(1.15, 1.2, 0); scene.add(tvFront);
// 笔记本屏幕照亮人物
const scrLight = new THREE.RectAreaLight(0xaab8ff, 1.1, .3, .19); scrLight.position.set(DESK_X, DESK_Y + .13, DESK_Z + .08); scrLight.lookAt(DESK_X, DESK_Y + .2, 0); scene.add(scrLight);
// 霓虹招牌
const neonT = canvasTex(1024, 320, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 320); c.font = '700 200px "Helvetica Neue",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffcf1f'; c.shadowBlur = 30; c.fillStyle = '#ffe27a'; c.fillText('AI · ON', 512, 168); });
mesh(new THREE.PlaneGeometry(.9, .28), new THREE.MeshBasicMaterial({ color: 0xb0b0b0, map: neonT, blending: THREE.AdditiveBlending, transparent: true, toneMapped: false, depthWrite: false }), [-1.0, 2.33, -S + T + .02], scene, false);
const neonL = new THREE.PointLight(0xffc21f, .15, .8, 2); neonL.position.set(-1.0, 2.33, -S + T + .2); scene.add(neonL);
// 落地灯
const floorL = new THREE.PointLight(0xffa860, 2.2, 3, 2); floorL.position.set(-1.72, 1.45, .58); floorL.castShadow = false; scene.add(floorL);
mesh(new THREE.SphereGeometry(.07, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffd7a0, toneMapped: false }), [-1.72, 1.45, .58], scene, false);

/* ================= 更多道具 ================= */
mesh(RB(.24, .004, .19, .02), M(0x24262c, { roughness: .9 }), [DESK_X + .34, DESK_Y + .002, DESK_Z + .2]);
mesh(RB(.04, .02, .065, .018), M(0xeeeeee, { roughness: .4 }), [DESK_X + .34, DESK_Y + .012, DESK_Z + .22]);
mesh(RB(.07, .008, .145, .009), M(0x111214, { roughness: .2 }), [DESK_X - .22, DESK_Y + .004, DESK_Z + .25]).rotation.y = -.3;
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

/* ================= 屏幕画面：每幕一个大标题 + 一个动画主体 ================= */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (u, a, b) => clamp((u - a) / (b - a));
const eo = t => 1 - Math.pow(1 - t, 3);
const back = t => t <= 0 ? 0 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const FONT = '"PingFang SC","Helvetica Neue",sans-serif';
const Y = '#ffcf1f', OK = '#3ddc84', BG = '#0c0d11';
function rr(x, y, w, h, r) { sx.beginPath(); sx.roundRect(x, y, w, h, r); }
function txt(s, x, y, size, color = '#fff', weight = 600, align = 'center', alpha = 1) {
  sx.globalAlpha = alpha; sx.fillStyle = color; sx.font = `${weight} ${size}px ${FONT}`; sx.textAlign = align; sx.textBaseline = 'middle'; sx.fillText(s, x, y); sx.globalAlpha = 1;
}
function check(x, y, r, a) { if (a <= 0) return; sx.globalAlpha = a; sx.fillStyle = OK; sx.beginPath(); sx.arc(x, y, r, 0, 7); sx.fill(); sx.strokeStyle = '#06240f'; sx.lineWidth = r * .22; sx.lineCap = 'round'; sx.beginPath(); sx.moveTo(x - r * .4, y); sx.lineTo(x - r * .1, y + r * .32); sx.lineTo(x + r * .42, y - r * .3); sx.stroke(); sx.globalAlpha = 1; }
function frameBase(label) {
  sx.setTransform(K, 0, 0, K, 0, 0);
  sx.fillStyle = BG; sx.fillRect(0, 0, 1440, 900);
  const g = sx.createRadialGradient(720, 400, 50, 720, 400, 820); g.addColorStop(0, 'rgba(255,207,31,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = g; sx.fillRect(0, 0, 1440, 900);
  if (label) txt(label, 64, 64, 24, Y, 600, 'left');
}

const SCENES = [
  { step: 0, k: '01 规划派活', cap: '周一一句话，AI 小队接活', dur: 4.6, draw(u) {
    frameBase('01 · 规划派活');
    txt('本周 3 件事', 720, 170, 80, '#fff', 700, 'center', eo(seg(u, 0, .5)));
    const tasks = ['比价结论前置', '新人首单方案', '周报自动化'], agents = ['Claude', 'Codex', 'Grok'];
    for (let i = 0; i < 3; i++) {
      const cx = 360 + i * 360, ap = back(seg(u, .5 + i * .1, 1.0 + i * .1));
      const pr = eo(seg(u, 2.0 + i * .15, 3.2 + i * .15));
      if (ap > 0) {
        sx.save(); sx.translate(cx, 640); sx.scale(ap, ap);
        sx.fillStyle = '#1a1c22'; sx.beginPath(); sx.arc(0, 0, 92, 0, 7); sx.fill();
        sx.strokeStyle = 'rgba(255,255,255,.08)'; sx.lineWidth = 10; sx.beginPath(); sx.arc(0, 0, 92, 0, 7); sx.stroke();
        sx.strokeStyle = pr >= 1 ? OK : Y; sx.lineCap = 'round'; sx.beginPath(); sx.arc(0, 0, 92, -Math.PI / 2, -Math.PI / 2 + pr * Math.PI * 2); sx.stroke();
        txt(agents[i], 0, 0, 34, '#fff', 700);
        sx.restore();
      }
      check(cx + 68, 574, 26, eo(seg(u, 3.2 + i * .15, 3.5 + i * .15)));
      const fl = eo(seg(u, 1.1 + i * .15, 1.9 + i * .15)), ty = 330 + fl * 450, a = eo(seg(u, .3 + i * .1, .7 + i * .1));
      sx.globalAlpha = a; sx.fillStyle = fl > .99 ? 'rgba(255,207,31,.14)' : Y; rr(cx - 150, ty - 34, 300, 68, 34); sx.fill(); sx.globalAlpha = 1;
      txt(tasks[i], cx, ty, 30, fl > .99 ? Y : '#111', 700, 'center', a);
    }
  } },
  { step: 1, k: '02 需求收集', cap: '开会时，AI 在听', dur: 4.4, draw(u) {
    frameBase('02 · 需求收集');
    const cx = 380, cy = 470;
    for (let r = 0; r < 3; r++) { const k = (u * .9 + r / 3) % 1; sx.strokeStyle = `rgba(255,90,90,${.5 * (1 - k)})`; sx.lineWidth = 4; sx.beginPath(); sx.arc(cx, cy, 90 + k * 150, 0, 7); sx.stroke(); }
    sx.fillStyle = '#23252c'; sx.beginPath(); sx.arc(cx, cy, 90, 0, 7); sx.fill(); sx.strokeStyle = 'rgba(255,255,255,.12)'; sx.lineWidth = 3; sx.stroke();
    sx.fillStyle = '#ff4a4a'; sx.beginPath(); sx.arc(cx, cy, 22 + Math.sin(u * 8) * 3, 0, 7); sx.fill();
    txt('录音中', cx, cy + 170, 30, 'rgba(255,255,255,.6)', 500);
    for (let i = 0; i < 14 && u < 3.4; i++) { const k = (u * 1.2 + i / 14) % 1; sx.fillStyle = `rgba(255,207,31,${Math.sin(k * Math.PI)})`; sx.beginPath(); sx.arc(cx + 100 + k * 220, cy - 60 + Math.sin(k * 6 + i) * 40 - k * 60, 5, 0, 7); sx.fill(); }
    txt('会议纪要', 720, 250, 46, '#fff', 700, 'left', eo(seg(u, .3, .7)));
    txt('AI 自动整理', 940, 252, 24, Y, 600, 'left', eo(seg(u, .5, .9)));
    ['比价点击高，下单低', '历史价数据已就绪', '结论前置：买还是等'].forEach((l, i) => {
      const a = eo(seg(u, 1.0 + i * .7, 1.5 + i * .7));
      sx.globalAlpha = a; sx.fillStyle = Y; sx.beginPath(); sx.arc(736, 370 + i * 110, 9, 0, 7); sx.fill(); sx.globalAlpha = 1;
      txt(l, 770 + (1 - a) * 30, 370 + i * 110, 44, '#fff', 500, 'left', a);
    });
  } },
  { step: 2, k: '03 写方案', cap: '说一句需求，AI 出原型和文档', dur: 4.8, draw(u) {
    frameBase('03 · 写方案');
    const say = '画个原型，写份 PRD', n = Math.floor(seg(u, .2, 1.3) * say.length);
    rr(330, 120, 780, 110, 55); sx.fillStyle = '#1a1c22'; sx.fill();
    for (let i = 0; i < 9; i++) { const h = 14 + Math.abs(Math.sin(u * 9 + i)) * (u < 1.3 ? 40 : 6); sx.fillStyle = Y; rr(380 + i * 12, 175 - h / 2, 6, h, 3); sx.fill(); }
    txt(say.slice(0, n), 520, 176, 44, '#fff', 600, 'left');
    const px = 360, py = 290;
    sx.globalAlpha = eo(seg(u, 1.4, 1.8)); rr(px, py, 300, 520, 44); sx.fillStyle = '#16171c'; sx.fill(); sx.strokeStyle = 'rgba(255,255,255,.18)'; sx.lineWidth = 4; sx.stroke(); sx.globalAlpha = 1;
    let by = py + 40;
    [[60, '#2c2e35'], [140, '#22242a'], [80, 'rgba(255,207,31,.22)'], [56, '#22242a'], [60, Y]].forEach(([h, c], i) => {
      const a = back(seg(u, 1.7 + i * .2, 2.1 + i * .2));
      if (a > .01) { sx.save(); sx.translate(px + 150, by + h / 2); sx.scale(1, a); sx.fillStyle = c; rr(-120, -h / 2, 240, h, 14); sx.fill(); sx.restore(); }
      by += h + 18;
    });
    txt('原型', px + 150, py + 570, 30, 'rgba(255,255,255,.6)', 500, 'center', eo(seg(u, 1.4, 1.8)));
    const dx = 780, dy = 290;
    sx.globalAlpha = eo(seg(u, 1.5, 1.9)); rr(dx, dy, 300, 520, 24); sx.fillStyle = '#1d1f25'; sx.fill(); sx.strokeStyle = 'rgba(255,255,255,.12)'; sx.lineWidth = 3; sx.stroke(); sx.globalAlpha = 1;
    [[.5, '#e6e6e6', 22], [.9], [.75], [.5, '#e6e6e6', 22], [.85], [.6], [.8]].forEach((r, i) => { const w = eo(seg(u, 2.0 + i * .2, 2.4 + i * .2)) * r[0] * 240; if (w > 1) { sx.fillStyle = r[1] || '#4a4d56'; rr(dx + 30, dy + 50 + i * 62, w, r[2] || 14, 7); sx.fill(); } });
    txt('PRD', dx + 150, dy + 570, 30, 'rgba(255,255,255,.6)', 500, 'center', eo(seg(u, 1.5, 1.9)));
    const ok = eo(seg(u, 3.6, 4.0));
    if (ok > 0) { sx.globalAlpha = ok; rr(1130, 512, 240, 80, 40); sx.fillStyle = 'rgba(61,220,132,.14)'; sx.fill(); sx.globalAlpha = 1; check(1174, 552, 22, ok); txt('已同步语雀', 1208, 552, 28, OK, 600, 'left', ok); }
  } },
];
function drawIdle(u) {
  frameBase(); txt('本周要做什么？', 720, 450, 84, '#fff', 700);
  if (Math.floor(u * 2) % 2 === 0) { sx.fillStyle = Y; sx.fillRect(1070, 408, 6, 84); }
}

/* ================= 镜头 + 时间轴 ================= */
scene.updateMatrixWorld(true);
const scrPos = screenMesh.getWorldPosition(new THREE.Vector3()), scrQuat = screenMesh.getWorldQuaternion(new THREE.Quaternion());
const scrNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(scrQuat);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const cam = { p: new THREE.Vector3(), l: new THREE.Vector3() }; let camTween = null;
function fly(p, l, ms, fov = 24) { camTween = { p0: cam.p.clone(), l0: cam.l.clone(), p1: new THREE.Vector3(...p), l1: new THREE.Vector3(...l), f0: camera.fov, f1: fov, t0: performance.now(), ms }; return sleep(ms); }
const ISO = new THREE.Vector3(1, .8, 1).normalize(), LOOK = [.0, 1.2, -.75];
const shotWide = [new THREE.Vector3(...LOOK).add(ISO.clone().multiplyScalar(11)).toArray(), LOOK];
const shotScreen = [scrPos.clone().add(scrNormal.clone().multiplyScalar(.3)).toArray(), scrPos.toArray(), 1500, 46];

const STEPS = ['规划派活', '需求收集', '写方案', '自查', '测试验收', '数据监控', '汇报'];
const flowEl = document.getElementById('flow');
flowEl.innerHTML = STEPS.map((s, i) => (i ? '<span class="sep"></span>' : '') + `<span class="n" data-i="${i}"><i></i>${s}</span>`).join('');
const setFlow = i => flowEl.querySelectorAll('.n').forEach(n => { const k = +n.dataset.i; n.className = 'n' + (k === i ? ' on' : k < i ? ' done' : ''); });
const capEl = document.getElementById('cap');
function caption(k, t) { capEl.className = 'cap'; void capEl.offsetWidth; capEl.innerHTML = `<div class="k">${k}</div><h2>${t}</h2>`; capEl.className = 'cap show'; }

const pops = [];
let cur = null, curT0 = 0;
async function play() {
  setFlow(-1); caption('MY AI WORKFLOW', '一个人 + 一支 AI 小队');
  cam.p.copy(new THREE.Vector3(...LOOK).add(new THREE.Vector3(1.3, .9, .7).normalize().multiplyScalar(16))); cam.l.set(...LOOK);
  await fly(...shotWide, 2400);
  await sleep(700);
  await fly(...shotScreen);
  for (; ;) for (const s of SCENES) {
    cur = s; curT0 = performance.now(); setFlow(s.step); caption(s.k, s.cap);
    if (s.step === 0) notes.forEach((n, i) => { n.scale.setScalar(.01); pops.push({ o: n, t: -i * .3 }); });
    if (s.step === 1) { led.material.color.set(0xff3030); recGlow.intensity = 1.4; } else { led.material.color.set(0x552222); recGlow.intensity = 0; }
    await sleep(s.dur * 1000);
  }
}

/* ================= 渲染循环 ================= */
const clk = new THREE.Clock();
function frame(now) {
  const dt = clk.getDelta(), t = clk.elapsedTime;
  if (camTween) { const k = Math.min(1, (now - camTween.t0) / camTween.ms), e = ease(k); cam.p.lerpVectors(camTween.p0, camTween.p1, e); cam.l.lerpVectors(camTween.l0, camTween.l1, e); camera.fov = camTween.f0 + (camTween.f1 - camTween.f0) * e; camera.updateProjectionMatrix(); if (k >= 1) camTween = null; }
  camera.position.copy(cam.p); camera.lookAt(cam.l);
  bloom.strength = THREE.MathUtils.mapLinear(clamp(cam.p.distanceTo(scrPos), .3, 3), .3, 3, 0, .55);
  for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt / .4; if (p.t < 0) continue; const k = Math.min(1, p.t); p.o.scale.setScalar(Math.max(.01, back(k))); if (k >= 1) pops.splice(i, 1); }
  if (typing) typing.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.max(0, Math.sin(t * 14 + i * 2.1)) * .12, 0, 0))));
  phones.forEach((p, i) => p.material.color.setHSL(.6, .45, .14 + Math.max(0, Math.sin(t * 2 + i * 1.7)) * .3));
  minH.rotation.z = -t * 1.2; hourH.rotation.z = -t * .1;
  steam.forEach((s, i) => { const k = (t * .35 + i / 3) % 1; s.position.y = DESK_Y + .12 + k * .12; s.position.x = DESK_X + .46 + Math.sin(k * 6 + i) * .01; s.material.opacity = .22 * Math.sin(k * Math.PI); s.scale.setScalar(.6 + k); });
  updateDust(t);
  if (Math.floor(t * 12) % 2 === 0) drawTV(t * .6);
  if (cur) cur.draw((now - curT0) / 1000); else drawIdle(t);
  scrTex.needsUpdate = true;
  composer.render();
  requestAnimationFrame(frame);
}

drawTV(0); cam.p.set(...shotWide[0]); cam.l.set(...LOOK);
requestAnimationFrame(frame);
await loadModels();
document.title = 'ready';
if (!Q.has('still')) play();
