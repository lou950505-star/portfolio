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
const screenMesh = mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ map: scrTex, color: 0xf7f7f7, toneMapped: false }), [0, .114, .0006], lid, false);
const screenGlow = new THREE.PointLight(0x9fb4ff, .45, 1.2, 2); screenGlow.position.set(DESK_X, DESK_Y + .2, DESK_Z + .4); scene.add(screenGlow);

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
  const root = new THREE.Group(); root.add(g); root.rotation.y = Math.PI; scene.add(root); person = root;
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


/* =====================================================================
   v4 短片：3D 广角 → 越过肩膀推近笔记本 → 屏幕里的 Grok Bot 界面铺满
   → 语音交代 → 派活 → 执行（确认卡）→ 自查（机检 → 独立评审，演示一次打回重写）
   → 交付（4 份产出）→ 界面缩回屏幕 → 拉回广角落版
   render(t) 只依赖 t：可任意跳转 / 逐帧导出
   ===================================================================== */
const DUR = 33, GAP = 1.2;
const CH = [[0, 9.7, '交代'], [9.7, 12.6, '开工卡'], [12.6, 15.6, '执行'], [15.6, 21.0, '自查'], [21.0, DUR, '交付']];
// 规则标签：[起, 止, 编号, 名称, 说明]
const RULES = [[9.9, 12.5, '规则 ①', '开工卡', '动手前只问 3 个点'], [15.7, 20.6, '规则 ②', '自查闭环', '机检 → 独立评审 → 不达标打回，最多 3 轮'], [22.2, 26.0, '规则 ③', '决策分级', '本地产出直接交付，发给别人先问我']];
// 转场时刻
const T_IN0 = 3.35, T_IN1 = 4.5;        // 界面淡入（与屏幕贴图重合）→ 铺满
const T_OUT0 = 26.2, T_OUT1 = 27.2;     // 界面缩回屏幕
const T_FADE = 27.5;                    // 界面淡出，只剩 3D
const CAM_IN = [0.5, 3.4], CAM_OUT = [27.5, 30.2];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const p = (t, a, b) => clamp((t - a) / (b - a));
const eOut = (x) => 1 - Math.pow(1 - x, 3);
const eInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eBack = (x) => { const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const $ = (id) => document.getElementById(id);
const UIF = '"Geist Variable","Geist",-apple-system,"SF Pro Display","PingFang SC","Hiragino Sans GB",system-ui,sans-serif';

/* ---------------- 静态屏幕：电视、手机 ---------------- */
{
  const x = tc, w = tvC.width, h = tvC.height;
  x.fillStyle = '#0e1015'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff'; x.font = `600 56px ${UIF}`; x.textBaseline = 'middle'; x.fillText('本周', 70, 84);
  x.fillStyle = 'rgba(255,255,255,.4)'; x.font = `500 30px ${UIF}`; x.fillText('Grok Bot · 收件箱', 210, 88);
  [['用户反馈调研', .8], ['竞品分析', .6], ['比价转化分析', .7], ['新人首单 PRD', .5], ['7.1.6 真机验收', .4]].forEach(([str, k], i) => {
    const y = 160 + i * 132;
    x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect(60, y, w - 120, 108, 22); x.fill();
    x.fillStyle = '#fff'; x.font = `600 38px ${UIF}`; x.fillText(str, 100, y + 42);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.roundRect(100, y + 76, w - 200, 10, 5); x.fill();
    x.fillStyle = '#ffcf1f'; x.beginPath(); x.roundRect(100, y + 76, (w - 200) * k, 10, 5); x.fill();
  });
  tvT.needsUpdate = true;
  const y = pc, W2 = phC.width, H2 = phC.height;
  const g = y.createLinearGradient(0, 0, 0, H2); g.addColorStop(0, '#2b2a36'); g.addColorStop(1, '#4b4960'); y.fillStyle = g; y.fillRect(0, 0, W2, H2);
  y.fillStyle = '#fff'; y.textAlign = 'center'; y.font = `300 150px ${UIF}`; y.fillText('18:30', W2 / 2, 360);
  y.font = `500 34px ${UIF}`; y.fillStyle = 'rgba(255,255,255,.7)'; y.fillText('11月 10日 星期一', W2 / 2, 440);
  phT.needsUpdate = true;
}

/* ---------------- 笔记本屏幕贴图：和 HTML 界面首帧 / 末帧同构 ---------------- */
// HTML 在屏幕尺寸时的取景 = 对话卡 [300,60,680,520]，缩放 s = min(.92W/680, .8H/520)，中心 (W/2, .46H)
const MIC = new Path2D('M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21');
const DOC = new Path2D('M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5');
const FILES = [
  ['竞品对比表', '飞书文档 · 带截图'],
  ['比价转化分析报告', '飞书文档 · 含数据口径'],
  ['新人首单 PRD', '语雀 · <u>yuque.com/…/prd</u>'],
  ['7.1.6 验收问题清单', '飞书文档 · 带截图'],
];
const FILE_Y = (k) => 98 + k * 62;
const DELIV_TXT = '4 件已交付；调研报告要发飞书群，等你确认。';
function drawThumb(c, state) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  const bg = x.createRadialGradient(W / 2, H * .35, 0, W / 2, H * .35, W * .8); bg.addColorStop(0, '#f8f7f4'); bg.addColorStop(1, '#f3f1ed');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const s = Math.min((W * .92) / 680, (H * .8) / 520);
  x.save(); x.translate(W / 2 - 340 * s, H * .46 - 260 * s); x.scale(s, s);
  const T = (str, px, py, size, w = 500, col = '#161616', al = 'left') => { x.font = `${w} ${size}px ${UIF}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(str, px, py); return x.measureText(str).width; };
  const G = (cx, cy) => { x.fillStyle = '#161616'; x.beginPath(); x.arc(cx, cy, 22, 0, 7); x.fill(); T('G', cx, cy + 1, 20, 700, '#fff', 'center'); };
  x.shadowColor = 'rgba(22,22,22,.16)'; x.shadowBlur = 50; x.shadowOffsetY = 24;
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(0, 0, 680, 520, 28); x.fill();
  x.shadowColor = 'transparent'; x.strokeStyle = 'rgba(22,22,22,.1)'; x.lineWidth = 1; x.stroke();
  G(52, 50);
  const nw = T('Grok Bot', 88, 50, 22, 600);
  T('总管', 88 + nw + 12, 51, 15, 400, 'rgba(22,22,22,.34)');
  x.fillStyle = 'rgba(61,220,132,.18)'; x.beginPath(); x.arc(645, 50, 9, 0, 7); x.fill();
  x.fillStyle = '#3ddc84'; x.beginPath(); x.arc(645, 50, 4.5, 0, 7); x.fill();
  x.fillStyle = 'rgba(22,22,22,.1)'; x.fillRect(30, 94, 620, 1);
  if (state === 'start') {
    x.fillStyle = '#f3f1ed'; x.beginPath(); x.roundRect(30, 342, 620, 150, 22); x.fill();
    x.strokeStyle = 'rgba(22,22,22,.1)'; x.stroke();
    T('按住说话，告诉总管本周要做什么…', 54, 377, 22, 400, 'rgba(22,22,22,.34)');
    x.fillStyle = '#161616'; x.beginPath(); x.arc(610, 452, 24, 0, 7); x.fill();
    x.save(); x.translate(599, 441); x.scale(22 / 24, 22 / 24); x.strokeStyle = '#ffcf1f'; x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(MIC); x.restore();
  } else {
    G(52, 148);
    x.font = `500 19px ${UIF}`; const bw = x.measureText(DELIV_TXT).width + 40 + 32;
    x.fillStyle = '#f3f1ed'; x.beginPath(); x.roundRect(86, 126, bw, 56, [6, 22, 22, 22]); x.fill();
    x.fillStyle = '#161616'; x.beginPath(); x.arc(117, 154, 11, 0, 7); x.fill();
    const tick = (cx, cy, col) => { x.strokeStyle = col; x.lineWidth = 2.5; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(cx - 5, cy); x.lineTo(cx - 1, cy + 4); x.lineTo(cx + 5, cy - 4); x.stroke(); };
    tick(117, 154, '#ffcf1f');
    T(DELIV_TXT, 138, 155, 19);
    T('本地产出 · 直接交付', 86, 213, 13, 600, 'rgba(22,22,22,.34)');
    T('要发给别人 · 先问我', 376, 213, 13, 600, 'rgba(22,22,22,.34)');
    FILES.forEach(([ft, fs], i) => {
      const X = 86, Y = 126 + FILE_Y(i);
      x.shadowColor = 'rgba(22,22,22,.12)'; x.shadowBlur = 20; x.shadowOffsetY = 8;
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(X, Y, 274, 54, 14); x.fill(); x.shadowColor = 'transparent';
      x.strokeStyle = 'rgba(22,22,22,.1)'; x.lineWidth = 1; x.stroke();
      x.fillStyle = '#161616'; x.beginPath(); x.roundRect(X + 12, Y + 10, 34, 34, 9); x.fill();
      x.save(); x.translate(X + 20, Y + 18); x.scale(18 / 24, 18 / 24); x.strokeStyle = '#ffcf1f'; x.lineWidth = 2; x.stroke(DOC); x.restore();
      T(ft, X + 58, Y + 18, 16, 600);
      T(fs.replace(/<\/?u>/g, ''), X + 58, Y + 38, 12, 400, 'rgba(22,22,22,.34)');
      x.fillStyle = '#ffcf1f'; x.beginPath(); x.arc(X + 274 - 23, Y + 27, 11, 0, 7); x.fill(); tick(X + 274 - 23, Y + 27, '#161616');
    });
    const GX = 376, GY = 224;
    x.shadowColor = 'rgba(22,22,22,.12)'; x.shadowBlur = 20; x.shadowOffsetY = 8;
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(GX, GY, 274, 200, 16); x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = '#ffcf1f'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#ffcf1f'; x.beginPath(); x.arc(GX + 33, GY + 33, 15, 0, 7); x.fill(); tick(GX + 33, GY + 33, '#161616');
    T('用户反馈调研报告', GX + 18, GY + 73, 18, 600);
    T('已放行 · 发到飞书群', GX + 18, GY + 101, 13, 400, 'rgba(22,22,22,.56)');
    x.font = `700 14px ${UIF}`; const sw = x.measureText('✓ 已发到飞书群').width + 24;
    x.fillStyle = '#ffcf1f'; x.beginPath(); x.roundRect(GX + 274 - 16 - sw, GY + 200 - 22 - 27, sw, 27, 14); x.fill();
    T('✓ 已发到飞书群', GX + 274 - 16 - sw + 12, GY + 200 - 22 - 13, 14, 700);
  }
  x.restore();
}
const thumbStart = document.createElement('canvas'), thumbDone = document.createElement('canvas');
thumbStart.width = thumbDone.width = SW; thumbStart.height = thumbDone.height = SH;
const texStart = new THREE.CanvasTexture(thumbStart), texDone = new THREE.CanvasTexture(thumbDone);
for (const tx of [texStart, texDone]) { tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16; }
// 屏幕贴图预补偿：OutputPass 会对整帧做 ACES 色调映射（白色被压灰）。
// 对贴图每个通道做 ACES 反解（灰阶近似：three 的 ACES 输入/输出矩阵行和≈1），材质再乘 SCR_K，
// 映射后正好落回 HTML 界面的原色，转场时屏幕和界面亮度一致
const SCR_K = 6;
screenMesh.material.color.setScalar(SCR_K);
const s2l = (c) => (c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4));
const l2s = (c) => (c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055);
const ACES_LUT = new Uint8ClampedArray(256);
for (let i = 0; i < 256; i++) {
  const T = Math.min(.97, s2l(i / 255));                       // 目标：映射后的线性值
  const a = 1 - .983729 * T, b = .0245786 - .432951 * T, c = -(.000090537 + .238081 * T);
  const y = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);      // RRTAndODTFit 反解
  const lin = Math.max(0, y) * .6 / gl.toneMappingExposure / SCR_K;
  ACES_LUT[i] = Math.round(l2s(Math.min(1, lin)) * 255);
}
function precomp(cv) {
  const x = cv.getContext('2d'), im = x.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = ACES_LUT[d[i]]; d[i + 1] = ACES_LUT[d[i + 1]]; d[i + 2] = ACES_LUT[d[i + 2]]; }
  x.putImageData(im, 0, 0);
}
screenMesh.material.map = texStart;
screenGlow.color.set(0xfff4dc);

/* ---------------- 3D 镜头：广角 → 越肩 → 正对屏幕 ---------------- */
scene.updateMatrixWorld(true);
const scrP = screenMesh.getWorldPosition(new THREE.Vector3());
const scrN = new THREE.Vector3(0, 0, 1).applyQuaternion(screenMesh.getWorldQuaternion(new THREE.Quaternion()));
const WIDE = { p: new THREE.Vector3(8.2, 7.3, 7.0), l: new THREE.Vector3(0, 1.2, -.75), f: 21.5 };
const CLOSE_FOV = 34;
function closeShot() {
  // 让屏幕约占视口宽 78% / 高 86%（取较远者，保证完整入画）
  const th = Math.tan(THREE.MathUtils.degToRad(CLOSE_FOV / 2)), asp = innerWidth / innerHeight;
  const d = Math.max(SCR_H / (2 * th * .86), SCR_W / (2 * th * asp * .78));
  return { p: scrP.clone().addScaledVector(scrN, d), l: scrP.clone(), f: CLOSE_FOV };
}
let head = new THREE.Vector3(DESK_X, 1.22, -.8);
let person = null; // 人物：镜头越过头顶后隐藏，避免近景拍到方块手
let path = null;
function buildPath() {
  const C = closeShot();
  // 越过头顶后，在脸和笔记本之间下落（head 是头部骨骼根，头顶约 +.45，脸前约 -.25）
  const over = new THREE.Vector3(head.x + .04, head.y + .78, head.z - .34);
  const mid = new THREE.Vector3(3.2, 3.6, 3.0);
  path = { C, curve: new THREE.CatmullRomCurve3([WIDE.p, mid, over, C.p], false, 'centripetal') };
}
buildPath();
addEventListener('resize', buildPath);
function cam3(t) {
  let u;
  if (t <= CAM_IN[0]) u = 0;
  else if (t < CAM_IN[1]) u = eInOut(p(t, CAM_IN[0], CAM_IN[1]));
  else if (t < CAM_OUT[0]) u = 1;
  else u = 1 - eInOut(p(t, CAM_OUT[0], CAM_OUT[1]));
  const pos = path.curve.getPoint(u);
  const lu = Math.pow(u, .6);
  const look = WIDE.l.clone().lerp(path.C.l, lu);
  const fov = WIDE.f + (path.C.f - WIDE.f) * eInOut(u);
  return { pos, look, fov, u };
}
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(a * SCR_W / 2, b * SCR_H / 2, 0));
function screenRect() {
  camera.updateMatrixWorld();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of corners) {
    const v = c.clone().applyMatrix4(screenMesh.matrixWorld).project(camera);
    const sx2 = (v.x + 1) / 2 * innerWidth, sy2 = (1 - v.y) / 2 * innerHeight;
    x0 = Math.min(x0, sx2); x1 = Math.max(x1, sx2); y0 = Math.min(y0, sy2); y1 = Math.max(y1, sy2);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/* ---------------- 界面 DOM：泳道、连线、产出、声波 ---------------- */
const LANES = [
  { t: '用户反馈调研', s: ['捞 badcase', '归类痛点'], start: 14.0, done: [14.7, 15.6], qc: { m: [15.7, 16.0], r: [16.0, 16.7] } },
  { t: '竞品分析', s: ['真机走查', '出对比表'], start: 14.1, done: [14.9, 15.9], qc: { m: [16.0, 16.3], r: [16.3, 17.0] } },
  { t: '数据分析', s: ['取数', '体检出结论'], start: 14.2, done: [14.8, 16.0],
    qc: { m: [16.1, 16.5], r: [16.5, 17.5], fail: true, redo: [17.7, 18.9], m2: [19.0, 19.3], r2: [19.3, 20.1] } },
  { t: '写 PRD', s: ['起草 PRD', '出原型'], start: 14.3, done: [15.0, 16.2], qc: { m: [16.3, 16.6], r: [16.6, 17.3] } },
  { t: '真机验收', s: ['双端跑用例', '出问题清单'], start: 14.4, done: [15.2, 16.1], qc: { m: [16.2, 16.5], r: [16.5, 17.2] } },
];
const LX = (i) => 32 + i * 246;
const star = '<svg viewBox="0 0 24 24"><path d="M12 2.5l1.6 6.2 5.6-3.2-3.2 5.6 6.2 1.6-6.2 1.6 3.2 5.6-5.6-3.2L12 21.5l-1.6-6.2-5.6 3.2 3.2-5.6-6.2-1.6 6.2-1.6-3.2-5.6 5.6 3.2z" fill="currentColor"/></svg>';
const wires = $('wires');
LANES.forEach((L, i) => {
  const d = document.createElement('div');
  d.className = 'abs card lane';
  d.style.left = LX(i) + 'px';
  d.innerHTML = `<p class="lane__k">${star}Claude ${'①②③④⑤'[i]}</p><p class="lane__t">${L.t}</p>`
    + `<ul class="steps">${L.s.map((s) => `<li><span class="dot"></span><span class="tx">${s}</span></li>`).join('')}</ul>`
    + `<div class="qc"><div class="qc__hd"><span class="qcn">第 1 轮</span><b class="qc__res"></b></div>`
    + `<div class="qc__row"><span class="pill pm"><span class="dot"></span>机检</span><em>→</em><span class="pill pr"><span class="dot"></span>评审</span></div></div>`
    + `<span class="lane__st">排队</span>`;
  $('lanes').appendChild(d);
  Object.assign(L, { el: d, li: [...d.querySelectorAll('li')], st: d.querySelector('.lane__st'), qcEl: d.querySelector('.qc'), qcn: d.querySelector('.qcn'), res: d.querySelector('.qc__res'), pm: d.querySelector('.pm'), pr: d.querySelector('.pr') });
  const x = LX(i) + 116, path2 = `M640 834 C640 868 ${x} 866 ${x} 900`;
  wires.insertAdjacentHTML('beforeend', `<path id="w${i + 1}b" class="w-base" pathLength="1" d="${path2}"/><path id="w${i + 1}g" class="w-glow" pathLength="1" d="${path2}"/>`);
});
FILES.forEach(([t, s], i) => {
  $('files').insertAdjacentHTML('beforeend', `<div class="file" style="top:${FILE_Y(i)}px"><span class="ic"><svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/></svg></span><b>${t}</b><small>${s}</small><i class="ok"></i></div>`);
});
const fileEls = [...$('files').children];
const WAVE_N = 34;
$('wave').innerHTML = '<i></i>'.repeat(WAVE_N);
const waveBars = [...$('wave').children];
const HEARD = ['本周：', '用户反馈调研、', '竞品分析、', '比价转化分析、', '新人首单 PRD、', '7.1.6 真机验收。'];
const HEARD_T = [5.3, 5.75, 6.25, 6.7, 7.2, 7.7];
$('meTxt').textContent = HEARD.join('');

/* ---------------- 界面镜头：聚焦框插值 ---------------- */
const CHAT = [300, 60, 680, 520];
const LANESW = [20, 740, 1240, 470];
const KICK = [300, 20, 680, 560];
const COMP = [300, 300, 680, 300];
const QCZ = [370, 856, 540, 350], QCZn = [512, 880, 256, 320];
const N0 = [20, 880, 500, 330], N1 = [390, 880, 500, 330], N2 = [760, 880, 500, 330];
const KEYS = [
  [0, CHAT], [4.6, CHAT],
  [5.2, CHAT, COMP], [8.2, CHAT, COMP], [8.7, CHAT],
  [9.85, CHAT], [10.35, KICK], [12.05, KICK],
  [12.6, CHAT], [13.6, LANESW, N0],
  [14.7, LANESW, N0], [15.2, LANESW, N1], [15.6, LANESW, N1], [16.0, LANESW, N2],
  [16.5, QCZ, QCZn], [20.2, QCZ, QCZn],
  [20.7, LANESW, N1], [21.5, CHAT], [DUR, CHAT],
];
function camUI(t, VW, VH) {
  const narrow = VW < 600;
  const fit = (k) => {
    const [x, y, w, h] = (narrow && k[2]) || k[1];
    const s = Math.min((VW * .92) / w, (VH * .8) / h);
    return { cx: x + w / 2, cy: y + h / 2, s };
  };
  let i = 0;
  while (i < KEYS.length - 1 && t >= KEYS[i + 1][0]) i++;
  const a = fit(KEYS[i]);
  if (i === KEYS.length - 1) return a;
  const b = fit(KEYS[i + 1]), u = eInOut(p(t, KEYS[i][0], KEYS[i + 1][0]));
  return { cx: a.cx + (b.cx - a.cx) * u, cy: a.cy + (b.cy - a.cy) * u, s: a.s * Math.pow(b.s / a.s, u) };
}

// 光标（世界坐标）：麦克风、开工卡「行」、闸口「发送」
const MIC_XY = [910, 512];
const wxy = (el) => { let x = el.offsetWidth / 2, y = el.offsetHeight / 2; for (let e = el; e && e.id !== 'world'; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };
let YES_XY = [900, 440], SEND_XY = [900, 400];
const glide = (t, a, b, from, to) => { const u = eInOut(p(t, a, b)); return [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u]; };
function cursorAt(t) {
  if (t >= 4.5 && t < 8.75) return glide(t, 4.5, 5.0, [820, 600], MIC_XY);
  if (t >= 10.8 && t < 12.0) return glide(t, 10.8, 11.45, [YES_XY[0] - 120, YES_XY[1] + 90], YES_XY);
  if (t >= 23.7 && t < 25.0) return glide(t, 23.7, 24.4, [SEND_XY[0] - 150, SEND_XY[1] + 80], SEND_XY);
  return null;
}
const show = (el, o, y = 0, s = 1) => { el.style.opacity = o; el.style.transform = `translateY(${y}px) scale(${s})`; };
const setCls = (el, c) => { if (el.className !== c) el.className = c; };

/* ---------------- 每帧 ---------------- */
let lastMap = null, glVisible = true;
function renderAt(t) {
  t = clamp(t, 0, DUR);
  const VW = innerWidth, VH = innerHeight;

  // ---- 3D ----
  const c3 = cam3(t);
  camera.position.copy(c3.pos); camera.lookAt(c3.look);
  if (person) person.visible = c3.u < .55;
  if (camera.fov !== c3.fov) { camera.fov = c3.fov; camera.updateProjectionMatrix(); }
  const need3D = t < T_IN1 + .05 || t > T_OUT0 - .05;
  const map = t < 21 ? texStart : texDone;
  if (map !== lastMap) { screenMesh.material.map = map; screenMesh.material.needsUpdate = true; lastMap = map; }
  // 傍晚广角时屏幕压暗（不然整块发白泛光），推近到屏幕时恢复全亮，和 HTML 界面亮度对齐
  screenMesh.material.color.setScalar(SCR_K * (.28 + .72 * Math.pow(c3.u, 2)));
  vignette.uniforms.amt.value = .5 * (1 - c3.u);
  bloom.strength = .55 * Math.pow(1 - c3.u, 3);   // 推近屏幕时泛光快速退掉，屏幕不发白   // 推近屏幕时关掉泛光，屏幕不发灰
  if (need3D) {
    if (typing) typing.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.max(0, Math.sin(t * 9 + i * 2.1)) * .06, 0, 0))));
    minH.rotation.z = -t * 1.2; hourH.rotation.z = -t * .1;
    steam.forEach((s, i) => { const k = (t * .35 + i / 3) % 1; s.position.y = DESK_Y + .12 + k * .12; s.position.x = DESK_X + .46 + Math.sin(k * 6 + i) * .01; s.material.opacity = .22 * Math.sin(k * Math.PI); s.scale.setScalar(.6 + k); });
    phones.forEach((ph, i) => ph.material.color.setHSL(.7, .2, .5 + Math.max(0, Math.sin(t * 2 + i * 1.7)) * .25));
    updateDust(t);
    composer.render();
  }
  if (need3D !== glVisible) { gl.domElement.style.visibility = need3D ? 'visible' : 'hidden'; glVisible = need3D; }

  // ---- 界面容器：屏幕矩形 ↔ 全屏 ----
  const ui = $('ui');
  const expand = t < 15 ? eInOut(p(t, T_IN0 + .15, T_IN1)) : 1 - eInOut(p(t, T_OUT0, T_OUT1));
  const uiOp = t < 15 ? p(t, T_IN0, T_IN0 + .25) : 1 - p(t, T_OUT1 + .05, T_FADE);
  let R = { x: 0, y: 0, w: VW, h: VH };
  if (expand < 1) {
    const S = screenRect();
    R = { x: S.x + (0 - S.x) * expand, y: S.y + (0 - S.y) * expand, w: S.w + (VW - S.w) * expand, h: S.h + (VH - S.h) * expand };
  }
  ui.style.opacity = uiOp;
  ui.style.visibility = uiOp > 0 ? 'visible' : 'hidden';
  ui.style.left = R.x.toFixed(2) + 'px'; ui.style.top = R.y.toFixed(2) + 'px';
  ui.style.width = R.w.toFixed(2) + 'px'; ui.style.height = R.h.toFixed(2) + 'px';
  ui.style.borderRadius = ((1 - expand) * Math.max(2, R.w * .012)).toFixed(1) + 'px';
  if (uiOp <= 0) return renderOverlay(t);

  const c = camUI(t, R.w, R.h);
  $('world').style.transform = `translate(${(R.w / 2 - c.cx * c.s).toFixed(2)}px,${(R.h * .46 - c.cy * c.s).toFixed(2)}px) scale(${c.s.toFixed(4)})`;

  // ---- 01 语音交代：按住麦克风 → 声波 + 逐段转写 → 松开发送 → 总管回复 ----
  const hold = t >= 5.0 && t < 8.3;
  const lis = p(t, 5.0, 5.2) * (1 - p(t, 8.3, 8.45));
  $('ph').style.opacity = 1 - p(t, 5.0, 5.15) + p(t, 8.4, 8.6);
  $('listen').style.opacity = lis;
  let heard = '';
  HEARD.forEach((s, k) => {
    const q = p(t, HEARD_T[k], HEARD_T[k] + .35);
    const n = Math.round(s.length * q);
    if (n > 0) heard += s.slice(0, n) + (q < 1 ? '' : '');
  });
  const lastK = HEARD_T.reduce((a, T, k) => (t >= T ? k : a), -1);
  const firm = lastK < 0 ? '' : HEARD.slice(0, lastK).join('');
  $('heard').innerHTML = firm + (lastK >= 0 ? `<span>${heard.slice(firm.length)}</span>` : '');
  waveBars.forEach((b, k) => {
    const amp = hold ? .35 + .65 * Math.abs(Math.sin(t * 7.3 + k * .55) * Math.sin(t * 3.1 + k * 1.7)) : .1;
    b.style.height = (4 + 22 * amp * lis).toFixed(1) + 'px';
  });
  const mic = $('mic');
  mic.style.background = hold ? '#ffcf1f' : '#161616';
  mic.querySelector('svg').style.stroke = hold ? '#161616' : '#ffcf1f';
  mic.style.transform = `scale(${1 + (hold ? .08 : 0) - (p(t, 4.95, 5.0) - p(t, 5.0, 5.1)) * .1})`;
  [...mic.querySelectorAll('.ring')].forEach((r, k) => { const q = ((t * .9 + k * .5) % 1); r.style.opacity = hold ? (1 - q) * .8 : 0; r.style.transform = `scale(${1 + q * .9})`; });
  const sendU = eOut(p(t, 8.35, 8.75));
  const deliv0 = p(t, 21.2, 21.7);
  show($('me'), sendU * (1 - deliv0), (1 - sendU) * 170 - deliv0 * 220);
  $('dots').style.display = t < 9.2 ? 'flex' : 'none';
  $('dots').style.opacity = p(t, 8.8, 8.95);
  [...$('dots').children].forEach((d, k) => (d.style.transform = `translateY(${Math.sin(t * 9 - k * .9) * 3}px)`));
  $('botTxt').style.display = t >= 9.2 ? 'block' : 'none';
  const bt = eOut(p(t, 9.2, 9.55));
  $('botTxt').style.opacity = bt; $('botTxt').style.transform = `translateY(${(1 - bt) * 10}px)`;
  show($('bot'), (t < 8.8 ? 0 : 1) * (1 - deliv0), -deliv0 * 220);
  const compOut = eInOut(p(t, 21.0, 21.4));
  $('composer').style.opacity = 1 - compOut;
  $('composer').style.transform = `translateY(${compOut * 40}px)`;

  // ---- 02 派活 / 03 执行 ----
  const flowOn = t > 12.8 && t < 20.9;
  const wire = (id, a, b, glowFrom) => {
    const d = eOut(p(t, a, b)), base = $(id + 'b'), g = $(id + 'g');
    base.style.strokeDasharray = `${d} 1`;
    g.style.strokeDasharray = '0.08 0.92';
    g.style.strokeDashoffset = (-(t * .55) % 1).toFixed(3);
    g.style.opacity = flowOn && t > glowFrom ? Math.min(1, (t - glowFrom) * 3) * (t > 20.4 ? 1 - p(t, 20.4, 20.9) : 1) : 0;
  };
  wire('w0', 12.6, 13.1, 13.0);
  const cn = eBack(p(t, 13.0, 13.45));
  show($('claude'), p(t, 13.0, 13.2), 0, .6 + .4 * cn);
  $('claudeSub').textContent = t >= 20.1 ? '全部通过自查' : t >= 15.7 ? '自查中' : '5 条并行推进中';

  LANES.forEach((L, i) => {
    wire('w' + (i + 1), 13.35 + i * .08, 13.85 + i * .08, 13.85 + i * .08);
    const a = 13.8 + i * .1, o = eBack(p(t, a, a + .45));
    show(L.el, p(t, a, a + .2), (1 - o) * 30, .9 + .1 * o);
    const Q = L.qc;
    const redo = Q.redo && t >= Q.redo[0] && t < Q.redo[1];
    let doneN = 0;
    L.li.forEach((li, k) => {
      const st = k === 0 ? L.start : L.done[k - 1];
      let ok = t >= L.done[k], on = !ok && t >= st;
      if (k === L.s.length - 1 && redo) { ok = false; on = true; }
      if (ok) doneN++;
      setCls(li, ok ? 'ok' : on ? 'on' : '');
      li.querySelector('.dot').style.setProperty('--r', (t * 360 * 1.3) % 360 + 'deg');
      if (k === L.s.length - 1 && Q.redo) li.querySelector('.tx').textContent = redo ? '按意见重写' : L.s[k];
    });
    // 自查：机检 → 独立评审 → 通过 / 打回（第 1 条演示一次：打回 → 按意见重写 → 第 2 轮通过）
    const round2 = !!(Q.m2 && t >= Q.redo[1]);
    const M = round2 ? Q.m2 : Q.m, Rv = round2 ? Q.r2 : Q.r;
    const failNow = !!(Q.fail && !round2 && t >= Q.r[1]);
    const passNow = !failNow && t >= Rv[1];
    const qcLive = t >= Q.m[0];
    L.qcEl.classList.toggle('live', qcLive);
    L.qcn.textContent = round2 ? '第 2 轮' : '第 1 轮';
    setCls(L.pm, 'pill pm' + (t >= M[1] ? ' ok' : t >= M[0] ? ' on' : ''));
    setCls(L.pr, 'pill pr' + (failNow ? ' bad' : t >= Rv[1] ? ' ok' : t >= Rv[0] ? ' on' : ''));
    L.pm.querySelector('.dot').style.setProperty('--r', (t * 470) % 360 + 'deg');
    L.pr.querySelector('.dot').style.setProperty('--r', (t * 470) % 360 + 'deg');
    setCls(L.res, 'qc__res' + (passNow ? ' pass' : failNow ? ' fail' : ''));
    L.res.textContent = passNow ? '✓ 评审通过' : failNow ? '✕ 打回重写' : '';
    const waiting = !!(L.wait && t >= L.wait[0] && t < L.wait[1]);
    const qcing = qcLive && !passNow && !failNow;
    L.el.classList.toggle('wait', waiting);
    L.el.classList.toggle('fail', failNow);
    L.el.classList.toggle('qcing', qcing);
    L.el.classList.toggle('done', passNow);
    L.st.textContent = passNow ? '已通过' : failNow ? (redo ? '重写中' : '打回') : qcing ? '自查中' : waiting ? '等你确认' : t >= L.start ? '进行中' : '排队';
  });

  // 规则 ① 开工卡：弹出 → 点「行」→ 收起
  const ki = eBack(p(t, 9.8, 10.25)), kout = eInOut(p(t, 12.0, 12.4));
  $('scrim').style.opacity = p(t, 9.8, 10.1) * (1 - p(t, 12.0, 12.3));
  const kc = $('kick');
  kc.style.opacity = p(t, 9.8, 9.95) * (1 - kout);
  kc.style.transform = `translateY(${(1 - ki) * 40 - kout * 120}px) scale(${(.88 + .12 * ki) * (1 - kout * .35)})`;
  [...kc.querySelectorAll('.kk__rows li')].forEach((li, k) => { const q = eOut(p(t, 10.2 + k * .15, 10.5 + k * .15)); li.style.opacity = q; li.style.transform = `translateX(${(1 - q) * 16}px)`; });
  const yp = p(t, 11.55, 11.63) - p(t, 11.67, 11.8);
  $('yes').style.transform = `scale(${1 - yp * .08})`;
  const rp = p(t, 11.6, 12.0);
  $('ripple').style.opacity = rp > 0 && rp < 1 ? .9 * (1 - rp) + .1 : 0;
  $('ripple').style.transform = `scale(${.1 + rp * 1.2})`;
  $('yes').style.color = t > 11.63 && t < 12.05 ? '#161616' : '#fff';

  // 光标
  const cp = cursorAt(t), cu = $('cursor');
  if (cp) {
    const press = t < 9 ? (hold ? 1 : 0) : t < 13 ? p(t, 11.55, 11.63) - p(t, 11.67, 11.8) : p(t, 24.5, 24.58) - p(t, 24.62, 24.75);
    cu.style.opacity = t < 9 ? p(t, 4.5, 4.65) * (1 - p(t, 8.45, 8.75)) : t < 13 ? p(t, 10.8, 10.95) * (1 - p(t, 11.75, 11.95)) : p(t, 23.7, 23.85) * (1 - p(t, 24.75, 24.95));
    cu.style.transform = `translate(${cp[0]}px,${cp[1]}px) scale(${1 - press * .16})`;
  } else cu.style.opacity = 0;

  // ---- 05 交付 · 规则 ③ 决策分级：本地产出直接交付；要发给别人的停在闸口，点「发送」才放行 ----
  const dv = eOut(p(t, 21.5, 21.9));
  $('deliv').style.opacity = dv;
  $('deliv').style.transform = `translateY(${(1 - dv) * 24}px)`;
  $('kL').style.opacity = p(t, 22.0, 22.3); $('kR').style.opacity = p(t, 22.6, 22.9);
  fileEls.forEach((f, k) => { const q = eBack(p(t, 22.2 + k * .3, 22.6 + k * .3)); f.style.opacity = p(t, 22.2 + k * .3, 22.35 + k * .3); f.style.transform = `translateY(${(1 - q) * 22}px) scale(${.94 + .06 * q})`; });
  const gq = eBack(p(t, 22.9, 23.35)), open = t >= 24.6;
  const gate = $('gate');
  gate.style.opacity = p(t, 22.9, 23.05);
  gate.style.transform = `translateY(${(1 - gq) * 22}px) scale(${.94 + .06 * gq})`;
  gate.classList.toggle('open', open);
  $('lkI').innerHTML = open ? '<path d="M6 12.5l4 4 8-9"/>' : '<path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z"/>';
  $('gateTxt').textContent = open ? '已放行 · 发到飞书群' : '要发到飞书群，需要你确认';
  const sp = p(t, 24.5, 24.58) - p(t, 24.62, 24.75);
  $('send').style.transform = `scale(${1 - sp * .08})`;
  $('send').style.opacity = 1 - p(t, 24.7, 24.85);
  const rp2 = p(t, 24.55, 24.95);
  $('ripple2').style.opacity = rp2 > 0 && rp2 < 1 ? .9 * (1 - rp2) + .1 : 0;
  $('ripple2').style.transform = `scale(${.1 + rp2 * 1.2})`;
  const sq = eBack(p(t, 24.75, 25.1));
  $('sent').style.opacity = p(t, 24.75, 24.9);
  $('sent').style.transform = `scale(${.7 + .3 * sq})`;

  renderOverlay(t);
}

const segEls = [];
function renderOverlay(t) {
  // 落版：叠在 3D 广角上
  const f = eOut(p(t, 29.0, 29.8));
  $('final').style.opacity = f;
  $('final').style.transform = `translateY(${(1 - f) * 20}px)`;
  $('final').style.setProperty('--hl', eOut(p(t, 29.7, 30.4)) * 100 + '%');
  [...$('final').querySelectorAll('.rules span')].forEach((r, k) => { const q = eBack(p(t, 30.0 + k * .15, 30.4 + k * .15)); r.style.opacity = p(t, 30.0 + k * .15, 30.15 + k * .15); r.style.transform = `scale(${.7 + .3 * q})`; });
  $('final').querySelector('p').style.opacity = p(t, 30.5, 31.0);
  const R = RULES.find(([a, b]) => t >= a - .3 && t < b + .3);
  if (R) { $('ruleN').textContent = R[2]; $('ruleT').textContent = R[3]; $('ruleS').textContent = R[4]; }
  const ro = R ? p(t, R[0] - .3, R[0]) * (1 - p(t, R[1], R[1] + .3)) : 0, rq = R ? eBack(p(t, R[0] - .3, R[0] + .1)) : 0;
  $('rule').style.opacity = ro;
  $('rule').style.transform = `translateX(-50%) translateY(${(1 - rq) * -14}px) scale(${.9 + .1 * rq})`;
  // 章节 + 进度
  let k = CH.findIndex(([a, b]) => t >= a && t < b); if (k < 0) k = CH.length - 1;
  $('capN').textContent = '0' + (k + 1);
  $('capT').textContent = CH[k][2];
  $('cap').style.opacity = 1 - p(t, 28.7, 29.1);
  segEls.forEach((s, j) => { s.classList.toggle('on', j === k); s.firstChild.firstChild.style.width = p(t, CH[j][0], CH[j][1]) * 100 + '%'; });
}

/* ---------------- 播放控制 ---------------- */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let TT = Q.has('t') ? +Q.get('t') : 0;
let playing = !Q.has('t') && !reduced, visible = true, last = performance.now();
if (reduced && !Q.has('t')) TT = DUR;
CH.forEach(([a, b, name]) => {
  const el = document.createElement('button');
  el.className = 'seg';
  el.style.setProperty('--w', `clamp(${(b - a) * 4}px, ${(b - a) * .9}vw, ${(b - a) * 14}px)`);
  el.innerHTML = `<i><b></b></i><span>${name}</span>`;
  el.onclick = () => { TT = a === 0 ? 0 : a + .001; renderAt(TT); };
  $('segs').appendChild(el);
  segEls.push(el);
});
const ppIcon = () => ($('ppI').innerHTML = playing ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' : '<path d="M8 5l11 7-11 7z"/>');
$('pp').onclick = () => { playing = !playing; if (playing && TT >= DUR) TT = 0; ppIcon(); $('pp').setAttribute('aria-label', playing ? '暂停' : '播放'); };
ppIcon();
new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: .2 }).observe(document.body);
window.__seek = (t) => { playing = false; ppIcon(); TT = t; renderAt(Math.min(t, DUR)); return true; };
addEventListener('resize', () => renderAt(Math.min(TT, DUR)));
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing && visible && !document.hidden) { TT += dt; if (TT > DUR + GAP) TT = 0; }
  if (visible && !document.hidden) renderAt(Math.min(TT, DUR));
  requestAnimationFrame(loop);
}

await document.fonts.ready;
YES_XY = wxy($('yes')); SEND_XY = wxy($('send'));
drawThumb(thumbStart, 'start'); drawThumb(thumbDone, 'done');
precomp(thumbStart); precomp(thumbDone);
texStart.needsUpdate = texDone.needsUpdate = true;
renderAt(Math.min(TT, DUR));
await loadModels();
scene.traverse((o) => { if (o.isBone && o.name === 'Head') head = o.getWorldPosition(new THREE.Vector3()); });
buildPath();
renderAt(Math.min(TT, DUR));
document.title = 'ready';
requestAnimationFrame(loop);
