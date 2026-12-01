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
   v6 短片「漫威 / JARVIS 全息风」
   傍晚办公室广角 → 推近笔记本屏幕 → 闪光切入全息空间：深蓝透视网格、投影台、全息人像升起
   → 语音派任务 → 开工卡（规则①）→ 5 块悬浮全息屏弧形展开干活 → 自查（规则②，数据分析打回重写）
   → 审批（规则③，调研报告飞到面前，点「批准」）→ 全部收拢成光 → 闪回办公室广角落版
   renderAt(t) 只依赖 t：可任意跳转 / 逐帧导出
   ===================================================================== */
const DUR = 36.6, GAP = 1.2;               // 实际片长；旧时间轴（33s）用 warp(t) 映射
// v6c：语音转写 + 对话内开工卡占实际 6.9–16.5s，旧时间轴里这段只有 6.9–12.9s → 中间线性拉伸，之后整体后移 3.6s
const W0 = 6.9, W1 = 16.5, S1 = 12.9, SHIFT = W1 - S1;
const warp = (t) => (t <= W0 ? t : t < W1 ? W0 + (t - W0) * (S1 - W0) / (W1 - W0) : t - SHIFT);
// 语音 / 开工卡（实际时间）
const VT = { listen: [6.9, 13.3], heard: [7.2, 12.9], reply: 13.6, kick: 14.0, click: [14.8, 15.2], press: 15.25, out: [15.9, 16.4] };
const CH = [[0, 11.35, '交代'], [11.35, 12.9, '开工卡'], [12.4, 18.2, '执行'], [18.2, 23.0, '自查'], [23.0, DUR, '审批']];
const RULES = [[11.4, 12.53, '规则 ①', '开工卡', '动手前只问 3 个点'], [18.3, 22.7, '规则 ②', '自查闭环', '机检 → 独立评审 → 不达标打回，最多 3 轮'], [23.3, 27.4, '规则 ③', '决策分级', '发给别人的，先问我']];
const T_CUT1 = 4.0, T_CUT2 = 28.2;            // 办公室 → 全息 / 全息 → 办公室（闪光中切换）
const CAM_IN = [0.4, 3.7];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const p = (t, a, b) => clamp((t - a) / (b - a));
const eOut = (x) => 1 - Math.pow(1 - x, 3);
const eInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eBack = (x) => { const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const lerp = (a, b, u) => a + (b - a) * u;
const $ = (id) => document.getElementById(id);
const UIF = '"PingFang SC","Hiragino Sans GB","Geist Variable",-apple-system,system-ui,sans-serif';
const MONO = '"SF Mono","Menlo","Geist Mono",ui-monospace,monospace';

/* ---------------- 办公室静态屏幕：电视、手机、笔记本 ---------------- */
{
  const x = tc, w = tvC.width, h = tvC.height;
  x.fillStyle = '#06142b'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#bff3ff'; x.font = `600 56px ${UIF}`; x.textBaseline = 'middle'; x.fillText('本周', 70, 84);
  x.fillStyle = 'rgba(191,243,255,.45)'; x.font = `500 30px ${UIF}`; x.fillText('Grok Bot · 收件箱', 210, 88);
  [['用户反馈调研', .8], ['竞品分析', .6], ['比价转化分析', .7], ['新人首单 PRD', .5], ['7.1.6 真机验收', .4]].forEach(([str, k], i) => {
    const y = 160 + i * 132;
    x.strokeStyle = 'rgba(58,214,255,.35)'; x.lineWidth = 2; x.beginPath(); x.roundRect(60, y, w - 120, 108, 14); x.stroke();
    x.fillStyle = '#dff8ff'; x.font = `600 38px ${UIF}`; x.fillText(str, 100, y + 42);
    x.fillStyle = 'rgba(58,214,255,.15)'; x.fillRect(100, y + 76, w - 200, 8);
    x.fillStyle = '#3ad6ff'; x.fillRect(100, y + 76, (w - 200) * k, 8);
  });
  tvT.needsUpdate = true;
  const y = pc, W2 = phC.width, H2 = phC.height;
  const g = y.createLinearGradient(0, 0, 0, H2); g.addColorStop(0, '#2b2a36'); g.addColorStop(1, '#4b4960'); y.fillStyle = g; y.fillRect(0, 0, W2, H2);
  y.fillStyle = '#fff'; y.textAlign = 'center'; y.font = `300 150px ${UIF}`; y.fillText('18:30', W2 / 2, 360);
  y.font = `500 34px ${UIF}`; y.fillStyle = 'rgba(255,255,255,.7)'; y.fillText('11月 10日 星期一', W2 / 2, 440);
  phT.needsUpdate = true;
}
// 笔记本屏幕：深蓝 HUD 版 Grok Bot（推近后闪光切进全息空间，颜色和全息面板一致）
function drawLaptop() {
  const x = sx, w = SW, h = SH;
  const g = x.createRadialGradient(w / 2, h * .45, 0, w / 2, h * .45, w * .7); g.addColorStop(0, '#0b2a55'); g.addColorStop(1, '#031024');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(58,214,255,.08)'; x.lineWidth = 2;
  for (let i = 0; i < w; i += 80) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
  for (let j = 0; j < h; j += 80) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
  hudFrame(x, 360, 250, 1200, 700, '#3ad6ff', 1);
  x.fillStyle = '#3ad6ff'; x.beginPath(); x.arc(470, 360, 44, 0, 7); x.fill();
  x.fillStyle = '#03142b'; x.font = `700 44px ${MONO}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('G', 470, 362);
  x.textAlign = 'left'; x.fillStyle = '#e8fbff'; x.font = `600 52px ${UIF}`; x.fillText('Grok Bot', 540, 350);
  x.fillStyle = 'rgba(191,243,255,.6)'; x.font = `500 28px ${MONO}`; x.fillText('ONLINE · 总管', 540, 400);
  x.fillStyle = 'rgba(191,243,255,.55)'; x.font = `500 40px ${UIF}`; x.fillText('按住说话，告诉总管本周要做什么…', 440, 760);
  x.strokeStyle = '#3ad6ff'; x.lineWidth = 3; x.beginPath(); x.arc(1460, 760, 46, 0, 7); x.stroke();
  x.save(); x.translate(1436, 736); x.scale(2, 2); x.strokeStyle = '#3ad6ff'; x.lineWidth = 2; x.lineCap = 'round'; x.stroke(MIC); x.restore();
  scrTex.needsUpdate = true;
}
const MIC = new Path2D('M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21');
screenMesh.material.color.setScalar(1.6);
screenGlow.color.set(0x7fdcff);

/* ---------------- HUD 绘制工具 ---------------- */
function hudFrame(x, X, Y, W, H, col, a = 1, fill = 'rgba(3,22,48,.82)') {
  x.save(); x.globalAlpha = a;
  x.fillStyle = fill; x.fillRect(X, Y, W, H);
  // 内扫描线
  x.fillStyle = 'rgba(58,214,255,.05)'; for (let j = Y + 3; j < Y + H; j += 6) x.fillRect(X, j, W, 1);
  x.strokeStyle = col; x.globalAlpha = a * .45; x.lineWidth = 2; x.strokeRect(X + 1, Y + 1, W - 2, H - 2);
  x.globalAlpha = a; x.lineWidth = 6; const L = Math.min(W, H) * .12;
  for (const [cx, cy, dx, dy] of [[X, Y, 1, 1], [X + W, Y, -1, 1], [X, Y + H, 1, -1], [X + W, Y + H, -1, -1]]) {
    x.beginPath(); x.moveTo(cx + dx * L, cy); x.lineTo(cx, cy); x.lineTo(cx, cy + dy * L); x.stroke();
  }
  x.restore();
}
function tick(x, cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = r * .28; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(cx - r * .45, cy); x.lineTo(cx - r * .1, cy + r * .38); x.lineTo(cx + r * .5, cy - r * .38); x.stroke(); }
function cross(x, cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = r * .26; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - r * .4, cy - r * .4); x.lineTo(cx + r * .4, cy + r * .4); x.moveTo(cx + r * .4, cy - r * .4); x.lineTo(cx - r * .4, cy + r * .4); x.stroke(); }
function spinner(x, cx, cy, r, t, col) { x.strokeStyle = 'rgba(58,214,255,.25)'; x.lineWidth = r * .24; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.strokeStyle = col; x.beginPath(); x.arc(cx, cy, r, t * 7, t * 7 + 1.9); x.stroke(); }
function cursorIcon(x, cx, cy, s, press) {
  x.save(); x.translate(cx, cy); x.scale(s * (1 - press * .15), s * (1 - press * .15));
  x.fillStyle = '#ffffff'; x.strokeStyle = '#03142b'; x.lineWidth = 1.6; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(0, 0); x.lineTo(16, 9); x.lineTo(9, 11); x.lineTo(5, 18); x.closePath(); x.fill(); x.stroke(); x.restore();
}
const CY = '#3ad6ff', CY2 = '#bff3ff', WH = '#e8fbff', OR = '#ff8a3d', YE = '#ffcf1f';
const TX = (x, str, X, Y, size, w = 500, col = WH, font = UIF, al = 'left') => { x.font = `${w} ${size}px ${font}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(str, X, Y); return x.measureText(str).width; };

/* ---------------- 全息空间 ---------------- */
const holo = new THREE.Scene();
holo.background = new THREE.Color(0x020a1c);
holo.fog = new THREE.Fog(0x020a1c, 6, 16);
const hcam = new THREE.PerspectiveCamera(38, W() / H(), .05, 60);
const hcomp = new EffectComposer(gl);
hcomp.addPass(new RenderPass(holo, hcam));
const hbloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), .45, .45, .97);
hcomp.addPass(hbloom);
const hpost = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t; varying vec2 vUv;
    void main(){ vec2 d = vUv - .5; float r = length(d);
      vec4 c = texture2D(tDiffuse, vUv);
      // 轻微色差 + 暗角 + 极淡扫描线：电影 HUD 质感
      c.r = texture2D(tDiffuse, vUv + d * .004).r; c.b = texture2D(tDiffuse, vUv - d * .004).b;
      c.rgb *= mix(.55, 1., smoothstep(.85, .25, r));
      c.rgb *= .965 + .035 * sin(vUv.y * 900. + t * 6.);
      gl_FragColor = c; }`,
});
hcomp.addPass(hpost);
hcomp.addPass(new OutputPass());
addEventListener('resize', () => { hcam.aspect = W() / H(); hcam.updateProjectionMatrix(); hcomp.setSize(W(), H()); });

// 背景：深蓝径向光
{
  const bg = canvasTex(1024, 1024, (c) => { const g = c.createRadialGradient(512, 600, 0, 512, 600, 620); g.addColorStop(0, '#0a3a7a'); g.addColorStop(.45, '#05204a'); g.addColorStop(1, '#020a1c'); c.fillStyle = g; c.fillRect(0, 0, 1024, 1024); });
  const m = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ map: bg, side: THREE.BackSide, fog: false, toneMapped: false }));
  m.rotation.x = -.4; holo.add(m);
}
// 地面透视网格（中心亮、四周渐隐，网格线随时间缓慢流动）
const gridM = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  uniforms: { t: { value: 0 }, op: { value: 1 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform float t; uniform float op; varying vec2 vP;
    float line(float v, float w){ float f = abs(fract(v) - .5); return smoothstep(w, 0., .5 - f); }
    void main(){ float r = length(vP);
      vec2 g = vP * 2.;
      float l = max(line(g.x, .025), line(g.y, .025));
      float ring = line(r * 1.6 - t * .25, .03) * .6;
      float a = (l * .5 + ring) * smoothstep(9., 1.5, r) * op;
      gl_FragColor = vec4(vec3(.23,.84,1.) * a, a); }`,
});
const grid = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), gridM); grid.rotation.x = -Math.PI / 2; holo.add(grid);
// 投影台
const padM = new THREE.MeshStandardMaterial({ color: 0x0b1f3a, roughness: .35, metalness: .8, emissive: 0x041428 });
const pad = new THREE.Mesh(new THREE.CylinderGeometry(.62, .7, .12, 64), padM); pad.position.y = .06; holo.add(pad);
holo.add(new THREE.HemisphereLight(0x3a7dff, 0x020a1c, .8));
const padRingM = new THREE.MeshBasicMaterial({ color: 0x3ad6ff, transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
const padRing = new THREE.Mesh(new THREE.TorusGeometry(.58, .012, 8, 96), padRingM); padRing.rotation.x = Math.PI / 2; padRing.position.y = .125; holo.add(padRing);
const padRing2 = new THREE.Mesh(new THREE.RingGeometry(.3, .5, 64, 1, 0, Math.PI * 1.4), new THREE.MeshBasicMaterial({ color: 0x3ad6ff, transparent: true, opacity: .35, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
padRing2.rotation.x = -Math.PI / 2; padRing2.position.y = .127; holo.add(padRing2);
// 光柱
const coneT = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(58,214,255,0)'); g.addColorStop(1, 'rgba(58,214,255,.22)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
const coneM = new THREE.MeshBasicMaterial({ map: coneT, transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const cone = new THREE.Mesh(new THREE.CylinderGeometry(.42, .58, 2.1, 48, 1, true), coneM); cone.position.y = 1.17; holo.add(cone);
// 漂浮微粒
const motesN = 220, motesP = new Float32Array(motesN * 3), motesS = [];
for (let i = 0; i < motesN; i++) motesS.push([(Math.random() - .5) * 9, Math.random() * 3.2, (Math.random() - .5) * 7, Math.random()]);
const motesG = new THREE.BufferGeometry(); motesG.setAttribute('position', new THREE.BufferAttribute(motesP, 3));
const motesM = new THREE.PointsMaterial({ color: 0x7fe4ff, size: .018, transparent: true, opacity: .7, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
holo.add(new THREE.Points(motesG, motesM));

// 全息人像材质：fresnel 边缘光 + 水平扫描线 + 闪烁 + 自下而上显影（uReveal）
const holoU = { t: { value: 0 }, reveal: { value: 0 }, op: { value: 1 }, gold: { value: 0 } };
function holoMat(src) {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { hT: holoU.t, hReveal: holoU.reveal, hOp: holoU.op, hGold: holoU.gold });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHY = (modelMatrix * vec4(transformed, 1.)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHY; uniform float hT, hReveal, hOp, hGold;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        vec3 nv = normalize(normal); float fr = pow(1. - abs(dot(nv, normalize(vViewPosition))), 1.6);
        float scan = .55 + .45 * step(.5, fract(vHY * 70. - hT * 1.4));
        float band = smoothstep(.06, 0., abs(fract(vHY * .6 - hT * .35) - .5)) * .8;
        float flick = .9 + .1 * sin(hT * 37.) * sin(hT * 13.);
        float edge = smoothstep(.06, 0., abs(vHY - hReveal)) * 1.4;
        if (vHY > hReveal + .002) discard;
        vec3 col = mix(vec3(.18,.72,1.), vec3(1.,.82,.25), hGold);
        float a = (.04 + fr * .5) * scan * flick + band * .12;
        gl_FragColor = vec4(col * (a + edge) * hOp, 1.);`);
  };
  return m;
}
const figure = new THREE.Group(); figure.position.y = .12; holo.add(figure);
async function loadHolo() {
  const g = (await loader.loadAsync('./models/Casual.glb')).scene;
  g.scale.setScalar(.95);
  g.traverse((o) => { if (o.isMesh) { o.material = holoMat(o.material); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; } });
  figure.add(g);
  const B = {}; g.traverse((o) => { if (o.isBone) B[o.name] = o; });
  g.updateMatrixWorld(true);
  const rq = g.getWorldQuaternion(new THREE.Quaternion());
  const aim = (bn, cn, d) => {
    const b = B[bn], c = B[cn]; if (!b || !c) return; b.updateWorldMatrix(true, true);
    const cur = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(cur, new THREE.Vector3(...d).normalize().applyQuaternion(rq));
    const bw = b.getWorldQuaternion(new THREE.Quaternion()), pw = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pw.invert().multiply(delta.multiply(bw))); b.updateWorldMatrix(false, true);
  };
  // 站姿：手臂自然下垂、右手微抬（像在操作面板）
  aim('UpperArmL', 'LowerArmL', [.28, -1, .05]); aim('LowerArmL', 'HandL', [.12, -1, .2]);
  aim('UpperArmR', 'LowerArmR', [-.32, -.9, .25]); aim('LowerArmR', 'HandR', [-.15, -.15, 1]);
  const box = new THREE.Box3().setFromObject(g); FIG_H = box.max.y;
}
let FIG_H = 1.75;
const CHEST = new THREE.Vector3(0, 1.25, 0);

/* ---------------- 全息面板 ---------------- */
class Panel {
  constructor(w, h, px = 1024) {
    this.c = document.createElement('canvas'); this.c.width = px; this.c.height = Math.round(px * h / w);
    this.x = this.c.getContext('2d'); this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat); this.key = '';
    holo.add(this.mesh);
  }
  draw(key, fn) { if (key === this.key) return; this.key = key; const x = this.x; x.clearRect(0, 0, this.c.width, this.c.height); fn(x, this.c.width, this.c.height); this.tex.needsUpdate = true; }
}
const pId = new Panel(.9, .32, 900), pVoice = new Panel(1.6, 1.0, 1280), pKick = new Panel(1.0, .62, 1000);
// 5 条支线：按她真实工作流，每条 3 步 + 自查 + 产出（不放任何编造数字）
const WORK = [
  { t: '用户反馈调研', s: ['调用 badcase skill 捞线上对话', '识别 badcase', '按问题归类'], k: ['feishu-badcase-sync', '', ''], out: 'badcase 日报（带消息 ID + 截图）' },
  { t: '竞品分析', s: ['iPhone Use 真机走查值得买 / 京东', '截图对比', '按竞品评分标准写报告'], k: ['iphone-use', '', 'selfcheck-competitor'], out: '竞品报告' },
  { t: '数据分析', s: ['ADB 取数 skill 生成 SQL', '跑数', '按口径卡体检'], k: ['fx-adb-ai-butler', '', ''], out: '数据分析报告' },
  { t: '写 PRD', s: ['读语雀现有 PRD', '按我的写法起草 PRD', '出 HTML 原型'], k: ['', 'prd-generator', ''], out: 'PRD + 原型', fail: true, why: '评审打回：待定点没写为什么' },
  { t: '真机验收', s: ['验收 skill 从蒲公英装包', '安卓 + iOS 并行跑用例', '整理问题清单'], k: ['fx-app-acceptance-test', '', ''], out: '问题清单（带截图）' },
];
const ARC_R = 2.5, ARC_A = [-1.1, -.55, 0, .55, 1.1];
WORK.forEach((wk, i) => {
  wk.p = new Panel(1.3, .86, 1024);
  const a = ARC_A[i];
  wk.home = new THREE.Vector3(Math.sin(a) * ARC_R, 2.2, -Math.cos(a) * ARC_R + .45);
  wk.rot = -a;
  wk.start = 13.2 + i * .12; wk.d1 = 14.3 + i * .2; wk.d2 = 15.4 + i * .24; wk.d3 = 16.5 + i * .28;
  wk.n = new THREE.Vector3(Math.sin(-a), 0, Math.cos(-a)); // 面板朝向
  wk.qcM = [18.4 + i * .18, 18.9 + i * .18]; wk.qcR = [18.9 + i * .18, 19.7 + i * .18];
  if (wk.fail) Object.assign(wk, { redo: [20.2, 21.4], qcM2: [21.4, 21.7], qcR2: [21.7, 22.3] });
  // 连线（人像胸口 → 面板底边）+ 流动光点
  const end = wk.home.clone().add(new THREE.Vector3(0, -.44, 0));
  wk.curve = new THREE.QuadraticBezierCurve3(CHEST.clone(), CHEST.clone().lerp(end, .5).add(new THREE.Vector3(0, .55, 0)), end);
  wk.lineM = new THREE.MeshBasicMaterial({ color: 0x3ad6ff, transparent: true, opacity: 0, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
  wk.line = new THREE.Mesh(new THREE.TubeGeometry(wk.curve, 40, .0045, 6), wk.lineM); holo.add(wk.line);
  wk.dots = []; for (let k = 0; k < 4; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 10), new THREE.MeshBasicMaterial({ color: 0xbff3ff, transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false })); holo.add(d); wk.dots.push(d); }
});
// 金色脉冲环（批准后扩散）
const pulse = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 96), new THREE.MeshBasicMaterial({ color: 0xffcf1f, transparent: true, opacity: 0, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
pulse.rotation.x = -Math.PI / 2; pulse.position.y = .13; holo.add(pulse);
// 收拢光束
const beamM2 = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
const beam2 = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 4, 16, 1, true), beamM2); beam2.position.y = 2.1; holo.add(beam2);

const ID_POS = new THREE.Vector3(.98, 1.82, .25), VOICE_POS = new THREE.Vector3(-.95, 1.4, .9), KICK_POS = new THREE.Vector3(1.0, 1.3, .95);
const APPROVE_POS = new THREE.Vector3(0, 1.42, 1.35);
const pInbox = new Panel(1.5, 1.0, 1200); pInbox.mesh.position.copy(APPROVE_POS); pInbox.mesh.visible = false;
pId.mesh.position.copy(ID_POS); pId.mesh.rotation.y = -.35;
pVoice.mesh.position.copy(VOICE_POS); pVoice.mesh.rotation.y = .42;
pKick.mesh.position.copy(KICK_POS); pKick.mesh.rotation.y = -.42;
// 人像 → 名牌的引线
const idLineM = new THREE.LineBasicMaterial({ color: 0x3ad6ff, transparent: true, opacity: 0, toneMapped: false });
const idLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(.18, 1.62, .05), new THREE.Vector3(.5, 1.75, .18), new THREE.Vector3(ID_POS.x - .44, ID_POS.y - .1, ID_POS.z + .08)]), idLineM); holo.add(idLine);

/* ---------------- 面板内容 ---------------- */
const HEARD = '本周帮我做 5 件事：① 捞近 30 天的线上对话，整理用户反馈和 badcase；② 对比值得买、京东的比价功能，出一份竞品报告；③ 查一下比价转化率为什么低，出数据分析；④ 写新人首单的 PRD 和原型；⑤ 7.1.6 提测了，安卓和 iOS 都跑一遍验收。';
const KICK = [['反馈样本', '近 30 天'], ['竞品范围', '值得买、京东'], ['验收机型', 'iPhone + 安卓']];
// 按宽度断行：英文/数字成词不拆
function wrap(x, str, maxW) {
  const out = []; let cur = '';
  for (const tok of (str.match(/[A-Za-z0-9.+]+|./g) || [])) {
    if (cur && x.measureText(cur + tok).width > maxW) { out.push(cur); cur = tok.trim() ? tok : ''; } else cur += tok;
  }
  if (cur) out.push(cur);
  return out;
}
function drawId(x, W, H, a) {
  hudFrame(x, 6, 6, W - 12, H - 12, CY, 1);
  TX(x, '楼贝怡', 44, H * .4, 74, 700, WH);
  TX(x, 'AI 产品经理', 44 + x.measureText('楼贝怡').width + 30, H * .42, 40, 500, CY2);
  TX(x, 'ID 0001 · ONLINE', 46, H * .76, 28, 500, 'rgba(191,243,255,.6)', MONO);
  x.fillStyle = '#3ddc84'; x.beginPath(); x.arc(W - 50, H * .76, 8, 0, 7); x.fill();
}
function drawVoice(x, W, H, t) {
  hudFrame(x, 6, 6, W - 12, H - 12, CY, 1);
  // 头部
  x.fillStyle = CY; x.beginPath(); x.arc(70, 66, 30, 0, 7); x.fill();
  TX(x, 'G', 70, 68, 30, 700, '#03142b', MONO, 'center');
  TX(x, 'Grok Bot', 116, 60, 38, 600, WH); TX(x, 'VOICE LINK', 116 + x.measureText('Grok Bot').width + 24, 62, 24, 500, 'rgba(191,243,255,.55)', MONO);
  const listening = t >= VT.listen[0] && t < VT.listen[1];
  const mx = W - 92, my = 66;
  x.strokeStyle = listening ? YE : CY; x.lineWidth = 3; x.beginPath(); x.arc(mx, my, 32, 0, 7); x.stroke();
  if (listening) for (let k = 0; k < 2; k++) { const q = (t * .9 + k * .5) % 1; x.globalAlpha = 1 - q; x.beginPath(); x.arc(mx, my, 32 + q * 30, 0, 7); x.stroke(); x.globalAlpha = 1; }
  x.save(); x.translate(mx - 18, my - 18); x.scale(1.5, 1.5); x.strokeStyle = listening ? YE : CY; x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(MIC); x.restore();
  // 声波（头部中间，说话时跳动）
  const n = 30, wx0 = 470, wx1 = W - 160, bw = (wx1 - wx0) / n;
  for (let k = 0; k < n; k++) {
    const amp = listening ? .25 + .75 * Math.abs(Math.sin(t * 7.3 + k * .55) * Math.sin(t * 3.1 + k * 1.7)) : .05;
    const h = 4 + 44 * amp;
    x.fillStyle = listening ? CY : 'rgba(58,214,255,.3)'; x.fillRect(wx0 + k * bw + 2, my - h / 2, bw - 5, h);
  }
  x.fillStyle = 'rgba(58,214,255,.25)'; x.fillRect(40, 118, W - 80, 2);

  // 对话区：内容从上往下堆，超出可视区就整体上滚（最新的在底部）
  const top = 138, bot = H - 26, PAD = 40, IW = W - 2 * PAD;
  x.save(); x.beginPath(); x.rect(10, top, W - 20, bot - top); x.clip();
  const items = [];
  // ① 我的语音（流式转写）：只保留最近 4 行，旧行上推
  const q = p(t, VT.heard[0], VT.heard[1]);
  x.font = `600 38px ${UIF}`;
  const LH = 54, all = wrap(x, HEARD, IW - 60);
  const total = HEARD.length;
  const linesAt = (tt) => { const qq = p(tt, VT.heard[0], VT.heard[1]); return wrap(x, HEARD.slice(0, Math.round(total * qq)), IW - 60).length; };
  const shown = HEARD.slice(0, Math.round(total * q));
  const lines = wrap(x, shown, IW - 60);
  let sm = 0; for (let k = 0; k < 5; k++) sm += linesAt(t - k * .06); sm /= 5;      // 平滑行数，旧行上推不跳
  const visL = Math.min(4, Math.max(1, lines.length));
  const meH = 46 + visL * LH + 24;
  items.push({ h: meH, q: t >= VT.heard[0] - .2 ? 1 : 0, draw: (y) => {
    TX(x, t < VT.listen[1] ? '我 · 正在说…' : '我 · 语音转文字', PAD + 24, y + 26, 24, 600, listening ? YE : 'rgba(191,243,255,.6)');
    x.strokeStyle = 'rgba(58,214,255,.3)'; x.lineWidth = 2; x.strokeRect(PAD, y, IW, meH - 6);
    x.save(); x.beginPath(); x.rect(PAD, y + 46, IW, visL * LH + 10); x.clip();
    const scroll = Math.max(0, sm - 4) * LH;
    lines.forEach((ln, k) => TX(x, ln, PAD + 24, y + 46 + LH / 2 + k * LH - scroll, 38, 600, WH));
    x.restore();
    if (t < VT.heard[0]) TX(x, '按住说话，告诉总管本周要做什么…', PAD + 24, y + 46 + LH / 2, 34, 500, 'rgba(191,243,255,.5)');
  } });
  // ② 总管回复
  const rq = eOut(p(t, VT.reply, VT.reply + .3));
  items.push({ h: 96 * rq, q: rq, draw: (y) => {
    x.fillStyle = 'rgba(58,214,255,.14)'; x.fillRect(PAD, y + 8, IW, 76); x.fillStyle = CY; x.fillRect(PAD, y + 8, 6, 76);
    TX(x, '收到，先出开工卡。', PAD + 30, y + 46, 36, 600, CY2);
  } });
  // ③ 开工卡（同一对话里）
  const kq = eOut(p(t, VT.kick, VT.kick + .45)), KH = 476;
  items.push({ h: KH * kq, q: kq, draw: (y) => {
    hudFrame(x, PAD, y + 8, IW, KH - 16, YE, 1, 'rgba(20,24,30,.9)');
    TX(x, '开工卡', PAD + 30, y + 58, 40, 700, WH); TX(x, '动手前只问 3 个点', PAD + 30 + x.measureText('开工卡').width + 22, y + 60, 28, 500, 'rgba(191,243,255,.65)');
    KICK.forEach(([k, v], i) => {
      const yy = y + 128 + i * 72, rr = p(t, VT.kick + .3 + i * .15, VT.kick + .55 + i * .15);
      x.globalAlpha = rr;
      x.strokeStyle = 'rgba(58,214,255,.35)'; x.lineWidth = 2; x.strokeRect(PAD + 24, yy - 28, IW - 48, 56);
      TX(x, String(i + 1), PAD + 52, yy, 28, 700, CY, MONO, 'center');
      TX(x, k, PAD + 86, yy, 30, 500, 'rgba(191,243,255,.7)');
      TX(x, v, PAD + 250, yy, 32, 600, WH);
      x.fillStyle = YE; x.fillRect(W - PAD - 150, yy - 17, 96, 34); TX(x, '推荐', W - PAD - 102, yy + 1, 22, 700, '#03142b', UIF, 'center');
      x.globalAlpha = 1;
    });
    const press = p(t, VT.press, VT.press + .08) - p(t, VT.press + .12, VT.press + .25), done = t >= VT.press + .08;
    const bw2 = 170, bh = 60, bx = W - PAD - 24 - bw2, by = y + KH - 16 - bh - 18;
    x.fillStyle = done ? YE : 'rgba(255,207,31,.18)'; x.fillRect(bx, by, bw2, bh);
    x.strokeStyle = YE; x.lineWidth = 3; x.strokeRect(bx, by, bw2, bh);
    TX(x, done ? '✓ 行' : '行', bx + bw2 / 2, by + bh / 2 + 1, 34, 700, done ? '#03142b' : YE, UIF, 'center');
    const cu = p(t, VT.click[0], VT.click[1]);
    if (t > VT.click[0] - .05 && t < VT.out[0]) cursorIcon(x, lerp(bx - 160, bx + bw2 * .55, eInOut(cu)), lerp(by + 120, by + bh * .55, eInOut(cu)), 3, press);
  } });
  const sum = items.reduce((a, it) => a + it.h + 12, 0), vis = bot - top;
  let y = top + 4 - Math.max(0, sum - vis);
  items.forEach((it) => { if (it.q > 0) { x.globalAlpha = Math.min(1, it.q * 1.4); it.draw(y); x.globalAlpha = 1; } y += it.h + 12; });
  x.restore();
}
function workState(wk, t) {
  const redo = wk.redo && t >= wk.redo[0] && t < wk.redo[1];
  const r2 = !!(wk.qcM2 && t >= wk.redo[1]);
  const M = r2 ? wk.qcM2 : wk.qcM, R = r2 ? wk.qcR2 : wk.qcR;
  const fail = !!(wk.fail && !r2 && t >= wk.qcR[1]);
  const pass = !fail && t >= R[1];
  const qc = t >= wk.qcM[0];
  const s1 = t >= wk.d1 ? 2 : t >= wk.start ? 1 : 0;
  const s2 = t >= wk.d2 ? 2 : t >= wk.d1 ? 1 : 0;
  const s3 = redo ? 0 : t >= wk.d3 ? 2 : t >= wk.d2 ? 1 : 0;
  const mS = t >= M[1] ? 2 : t >= M[0] ? 1 : 0, rS = fail ? 3 : t >= R[1] ? 2 : t >= R[0] ? 1 : 0;
  const approved = t >= 25.65;
  return { redo, r2, fail, pass, qc, s1, s2, s3, mS, rS, approved };
}
function drawWork(wk, i, x, W, H, t, S) {
  const col = S.fail ? OR : CY;
  hudFrame(x, 6, 6, W - 12, H - 12, col, 1, S.fail ? 'rgba(52,18,6,.86)' : 'rgba(3,22,48,.84)');
  TX(x, `CLAUDE 0${i + 1}`, 40, 48, 24, 500, 'rgba(191,243,255,.55)', MONO);
  TX(x, wk.t, 40, 112, 66, 700, WH);
  // 状态签
  const st = S.pass ? '通过' : S.fail ? (S.redo ? '重写中' : '打回') : S.qc ? '自查中' : t >= wk.start ? '进行中' : '待命';
  const sc = S.fail ? OR : CY;
  x.font = `700 28px ${UIF}`; const sw = x.measureText(st).width + 36;
  x.fillStyle = S.pass ? sc : 'rgba(0,0,0,0)'; x.fillRect(W - 40 - sw, 30, sw, 44);
  x.strokeStyle = sc; x.lineWidth = 2.5; x.strokeRect(W - 40 - sw, 30, sw, 44);
  TX(x, st, W - 40 - sw / 2, 53, 28, 700, S.pass ? '#03142b' : sc, UIF, 'center');
  // 步骤（3 步）
  wk.s.forEach((s, k) => {
    const y = 178 + k * 74, v = [S.s1, S.s2, S.s3][k];
    const redoRow = wk.fail && k === 1 && S.redo;
    const label = redoRow ? '按意见重写 PRD' : s;
    if (v === 2 && !redoRow) { x.fillStyle = CY; x.beginPath(); x.arc(58, y, 15, 0, 7); x.fill(); tick(x, 58, y, 15, '#03142b'); }
    else if (v === 1 || redoRow) spinner(x, 58, y, 13, t + i, redoRow ? OR : CY);
    else { x.strokeStyle = 'rgba(58,214,255,.3)'; x.lineWidth = 3; x.beginPath(); x.arc(58, y, 13, 0, 7); x.stroke(); }
    TX(x, label, 90, y + 1, 33, v ? 600 : 500, v ? WH : 'rgba(191,243,255,.45)');
    if (wk.k[k]) TX(x, '▸ skill · ' + wk.k[k], 92, y + 32, 21, 500, v ? 'rgba(58,214,255,.85)' : 'rgba(58,214,255,.35)', MONO);
  });
  // 产出：三步做完后显示
  if (S.s3 === 2 && !S.redo) TX(x, '产出 · ' + wk.out, 40, 418, 28, 600, S.pass ? CY2 : 'rgba(191,243,255,.6)');
  if (wk.why && (S.fail || S.redo)) TX(x, S.redo ? wk.why + ' → 按意见重写' : wk.why, 40, 466, 28, 600, OR);
  // 自查：机检 → 评审
  const qy = H - 100;
  x.globalAlpha = S.qc ? 1 : .3;
  x.strokeStyle = 'rgba(58,214,255,.3)'; x.lineWidth = 2; x.strokeRect(40, qy - 50, W - 80, 100);
  TX(x, 'selfcheck', 62, qy - 16, 20, 500, 'rgba(58,214,255,.7)', MONO);
  TX(x, S.r2 ? '自查 · 第 2 轮' : '自查 · 第 1 轮', 62, qy + 16, 28, 600, 'rgba(191,243,255,.8)');
  const pill = (label, X, v) => {
    if (v === 2) { x.fillStyle = CY; x.beginPath(); x.arc(X, qy, 15, 0, 7); x.fill(); tick(x, X, qy, 15, '#03142b'); }
    else if (v === 3) { x.fillStyle = OR; x.beginPath(); x.arc(X, qy, 15, 0, 7); x.fill(); cross(x, X, qy, 15, '#1a0800'); }
    else if (v === 1) spinner(x, X, qy, 13, t * 1.3, CY);
    else { x.strokeStyle = 'rgba(58,214,255,.3)'; x.lineWidth = 3; x.beginPath(); x.arc(X, qy, 13, 0, 7); x.stroke(); }
    TX(x, label, X + 28, qy + 1, 36, 600, v === 3 ? OR : v ? WH : 'rgba(191,243,255,.45)');
  };
  pill('机检', 330, S.mS);
  TX(x, '→', 482, qy, 32, 500, 'rgba(191,243,255,.5)', MONO, 'center');
  pill('独立评审', 540, S.rS);
  x.globalAlpha = 1;
  if (S.pass && t >= 26.0) { x.fillStyle = YE; x.beginPath(); x.arc(W - 86, qy, 22, 0, 7); x.fill(); tick(x, W - 86, qy, 22, '#03142b'); }
}

function drawInbox(x, W, H, t) {
  hudFrame(x, 6, 6, W - 12, H - 12, CY, 1, 'rgba(3,16,36,.97)');
  x.fillStyle = CY; x.beginPath(); x.arc(70, 68, 30, 0, 7); x.fill();
  TX(x, 'G', 70, 70, 30, 700, '#03142b', MONO, 'center');
  TX(x, 'Grok Bot · 收件箱', 116, 66, 36, 600, WH);
  TX(x, '本周 5 件已完成', 44, 156, 56, 700, WH);
  const sent = t >= 25.65;
  const rows = [['badcase 日报', 0], ['竞品报告', 0], ['数据分析报告', 0], ['PRD + 原型 → 上传语雀', 1], ['问题清单 → 发给开发', 1]];
  rows.forEach(([n, out], k) => {
    const y = 236 + k * 70, q = p(t, 23.9 + k * .1, 24.2 + k * .1);
    x.globalAlpha = q;
    x.fillStyle = out && !sent ? 'rgba(255,207,31,.08)' : 'rgba(58,214,255,.06)'; x.fillRect(40, y - 28, W - 80, 56);
    const c = out && !sent ? YE : CY;
    x.fillStyle = c; x.beginPath(); x.arc(70, y, 14, 0, 7); x.fill();
    if (!out || sent) tick(x, 70, y, 14, '#03142b'); else { x.fillStyle = '#03142b'; x.fillRect(68, y - 8, 4, 10); x.fillRect(68, y + 5, 4, 4); }
    TX(x, n, 100, y + 1, 32, 600, WH);
    const tag = out ? (sent ? '✓ 已发出' : '发给别人 · 等你确认') : '已交付';
    TX(x, tag, W - 56, y + 1, 28, 700, c, UIF, 'right');
    x.globalAlpha = 1;
  });
  // 她的回复（语音转文字）
  const rq = p(t, 24.7, 25.0);
  if (rq > 0) {
    x.globalAlpha = rq;
    const bw = 300, bx = W - 40 - bw, by = H - 118;
    x.fillStyle = YE; x.fillRect(bx, by, bw, 80);
    x.save(); x.translate(bx + 26, by + 22); x.scale(1.45, 1.45); x.strokeStyle = '#03142b'; x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(MIC); x.restore();
    for (let k = 0; k < 7; k++) { const h = 8 + 22 * Math.abs(Math.sin(k * 1.7 + (t < 25.4 ? t * 9 : 0))); x.fillStyle = '#03142b'; x.fillRect(bx + 80 + k * 14, by + 40 - h / 2, 7, h); }
    TX(x, '发', bx + bw - 54, by + 41, 40, 800, '#03142b', UIF, 'center');
    TX(x, '语音转文字', bx - 20, by + 41, 24, 500, 'rgba(191,243,255,.55)', UIF, 'right');
    x.globalAlpha = 1;
  }
}

/* ---------------- 镜头 ---------------- */
// 办公室：广角 → 越肩 → 正对笔记本屏幕
scene.updateMatrixWorld(true);
const scrP = screenMesh.getWorldPosition(new THREE.Vector3());
const scrN = new THREE.Vector3(0, 0, 1).applyQuaternion(screenMesh.getWorldQuaternion(new THREE.Quaternion()));
const WIDE = { p: new THREE.Vector3(8.2, 7.3, 7.0), l: new THREE.Vector3(0, 1.2, -.75), f: 21.5 };
const CLOSE_FOV = 34;
function closeShot() {
  const th = Math.tan(THREE.MathUtils.degToRad(CLOSE_FOV / 2)), asp = innerWidth / innerHeight;
  const d = Math.max(SCR_H / (2 * th * .9), SCR_W / (2 * th * asp * .9));
  return { p: scrP.clone().addScaledVector(scrN, d * .55), l: scrP.clone(), f: CLOSE_FOV };
}
let head = new THREE.Vector3(DESK_X, 1.22, -.8);
let person = null;
let path = null;
function buildPath() {
  const C = closeShot();
  const over = new THREE.Vector3(head.x + .04, head.y + .78, head.z - .34);
  const mid = new THREE.Vector3(3.2, 3.6, 3.0);
  path = { C, curve: new THREE.CatmullRomCurve3([WIDE.p, mid, over, C.p], false, 'centripetal') };
}
buildPath();
addEventListener('resize', buildPath);
function cam3(u) {
  const pos = path.curve.getPoint(u);
  const look = WIDE.l.clone().lerp(path.C.l, Math.pow(u, .6));
  const fov = WIDE.f + (path.C.f - WIDE.f) * eInOut(u);
  return { pos, look, fov, u };
}
// 全息空间镜头关键帧：[秒, 位置, 看向, fov]
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const voiceN = V(Math.sin(.42), 0, Math.cos(.42));
const HK = [
  [4.0, VOICE_POS.clone().addScaledVector(voiceN, .95), VOICE_POS.clone(), 40],
  [4.5, VOICE_POS.clone().addScaledVector(voiceN, 1.15), VOICE_POS.clone(), 40],
  [6.6, V(-.15, 1.45, 3.9), V(-.3, 1.1, 0), 40],
  [7.3, V(-.35, 1.5, 3.3), V(-.62, 1.3, .5), 40],
  [10.3, V(-.45, 1.5, 3.05), V(-.66, 1.32, .55), 40],
  [12.3, V(-.5, 1.5, 2.9), V(-.7, 1.35, .55), 40],
  [13.8, V(0, 1.95, 4.7), V(0, 1.8, -.7), 44],
  [14.4, V(0, 1.95, 4.5), V(0, 1.8, -.7), 44],
  [15.3, V(-.55, 2.2, .95), V(-1.77, 2.2, -1.18), 44],
  [16.2, V(-.55, 2.2, .9), V(-1.6, 2.2, -1.3), 44],
  [17.5, V(.55, 2.2, .9), V(1.6, 2.2, -1.3), 44],
  [18.0, V(.55, 2.2, .95), V(1.77, 2.2, -1.18), 44],
  [19.0, V(.48, 2.22, -.36), V(1.307, 2.2, -1.681), 46],
  [22.6, V(.46, 2.22, -.33), V(1.307, 2.2, -1.681), 46],
  [23.8, V(0, 1.5, 3.05), V(0, 1.42, 1.0), 42],
  [26.4, V(0, 1.5, 2.95), V(0, 1.42, 1.0), 42],
  [27.6, V(0, 1.7, 5.4), V(0, 1.4, 0), 44],
  [28.2, V(0, 1.7, 5.6), V(0, 1.4, 0), 44],
];
function holoCam(t) {
  let i = 0; while (i < HK.length - 1 && t >= HK[i + 1][0]) i++;
  const a = HK[i], b = HK[Math.min(i + 1, HK.length - 1)];
  const u = b === a ? 0 : eInOut(p(t, a[0], b[0]));
  hcam.position.copy(a[1]).lerp(b[1], u);
  hcam.lookAt(a[2].clone().lerp(b[2], u));
  const f = lerp(a[3], b[3], u); if (hcam.fov !== f) { hcam.fov = f; hcam.updateProjectionMatrix(); }
}

/* ---------------- 每帧 ---------------- */
const tmpQ = new THREE.Quaternion();
function face(mesh, rotY, s = 1) { mesh.rotation.set(0, rotY, 0); mesh.scale.setScalar(s); }
function renderAt(tReal) {
  tReal = clamp(tReal, 0, DUR);
  const t = warp(tReal);
  const inHolo = t >= T_CUT1 && t < T_CUT2;
  // 闪光转场
  const fl = Math.max(p(t, T_CUT1 - .35, T_CUT1) * (1 - p(t, T_CUT1, T_CUT1 + .55)), p(t, T_CUT2 - .3, T_CUT2) * (1 - p(t, T_CUT2, T_CUT2 + .6)));
  $('flash').style.opacity = fl.toFixed(3);

  if (!inHolo) {
    // ---- 办公室 ----
    let u;
    if (t < T_CUT1) u = t <= CAM_IN[0] ? 0 : eInOut(p(t, CAM_IN[0], CAM_IN[1]));
    else u = .3 * (1 - eOut(p(t, T_CUT2, T_CUT2 + 2.2)));
    const c3 = cam3(u);
    camera.position.copy(c3.pos); camera.lookAt(c3.look);
    if (camera.fov !== c3.fov) { camera.fov = c3.fov; camera.updateProjectionMatrix(); }
    if (person) person.visible = u < .55;
    vignette.uniforms.amt.value = .5 * (1 - u);
    bloom.strength = .55 * (1 - u * .4);
    if (typing) typing.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(tmpQ.setFromEuler(new THREE.Euler(Math.max(0, Math.sin(tReal * 9 + i * 2.1)) * .06, 0, 0))));
    minH.rotation.z = -t * 1.2; hourH.rotation.z = -t * .1;
    steam.forEach((s, i) => { const k = (t * .35 + i / 3) % 1; s.position.y = DESK_Y + .12 + k * .12; s.position.x = DESK_X + .46 + Math.sin(k * 6 + i) * .01; s.material.opacity = .22 * Math.sin(k * Math.PI); s.scale.setScalar(.6 + k); });
    phones.forEach((ph, i) => ph.material.color.setHSL(.55, .5, .35 + Math.max(0, Math.sin(t * 2 + i * 1.7)) * .25));
    updateDust(t);
    composer.render();
    return renderOverlay(t);
  }

  // ---- 全息空间 ----
  holoCam(t);
  holoU.t.value = t; hpost.uniforms.t.value = t; gridM.uniforms.t.value = t;
  const rise = eInOut(p(t, 4.7, 6.4));
  holoU.reveal.value = .12 + rise * (FIG_H + .2);
  const collapse = eInOut(p(t, 26.6, 27.7));
  holoU.op.value = 1;
  holoU.gold.value = p(t, 25.7, 26.1) * (1 - p(t, 27.4, 28.0));
  figure.rotation.y = Math.sin(t * .35) * .18;
  gridM.uniforms.op.value = eOut(p(t, 4.0, 4.9));
  padRingM.opacity = .4 + .6 * p(t, 4.4, 4.8);
  padRing2.rotation.z = t * .6;
  coneM.opacity = p(t, 4.5, 5.0) * (.7 + .3 * Math.sin(t * 5)) * (1 - collapse * .5);
  for (let i = 0; i < motesN; i++) { const [mx, my, mz, ms] = motesS[i]; motesP[i * 3] = mx + Math.sin(t * .3 + ms * 6) * .1; motesP[i * 3 + 1] = (my + t * .05 * (.4 + ms)) % 3.2; motesP[i * 3 + 2] = mz; }
  motesG.attributes.position.needsUpdate = true;

  // 名牌
  const idq = eOut(p(t, 6.0, 6.5)) * (1 - p(t, 12.6, 13.0));
  pId.mesh.visible = idq > 0; idLineM.opacity = idq;
  if (idq > 0) { face(pId.mesh, -.35, .7 + .3 * idq); pId.mat.opacity = idq; pId.draw('id', drawId); }
  // 语音面板（开场就在镜头前，之后退到人像左前方）
  const vq = 1 - p(tReal, VT.out[0], VT.out[1]);
  pVoice.mesh.visible = vq > 0;
  if (vq > 0) {
    pVoice.mat.opacity = vq * (.4 + .6 * p(t, 4.0, 4.4));
    pVoice.mesh.scale.setScalar(.85 + .15 * vq);
    const tk = tReal < VT.heard[0] - .3 ? 'v0' : tReal > VT.press + .4 ? 'v1' : 'v' + Math.round(tReal * 30);
    pVoice.draw(tk, (x, W, H) => drawVoice(x, W, H, tReal));
  }
  pKick.mesh.visible = false;   // 开工卡已并入对话面板

  // 5 块工作屏
  WORK.forEach((wk, i) => {
    const o = eBack(p(t, 12.9 + i * .1, 13.5 + i * .1));
    const vis = t >= 12.9 + i * .1;
    wk.p.mesh.visible = vis && collapse < 1;
    const S = workState(wk, t);
    // 位置：从人像身后展开 → 弧形；收件箱出现时整体退暗
    let pos = CHEST.clone().lerp(wk.home, clamp(o)), rot = wk.rot, sc = Math.max(.01, o);
    // 自查聚焦：写 PRD 屏沿朝向轻微前移
    if (wk.fail) { const f = eInOut(p(t, 18.6, 19.0)) * (1 - eInOut(p(t, 22.4, 22.9))); pos.addScaledVector(wk.n, f * .3); }
    if (collapse > 0) { pos.lerp(CHEST.clone().add(V(0, .6, 0)), collapse); sc *= 1 - collapse; }
    wk.p.mesh.position.copy(pos); face(wk.p.mesh, rot, sc);
    wk.p.mat.opacity = clamp(o) * (1 - collapse) * (1 - .55 * eInOut(p(t, 23.2, 23.8)));
    if (wk.p.mesh.visible) {
      const anim = (S.qc && !S.pass) || (t >= wk.start && t < wk.d3 + .1) || S.redo;
      const key = [S.s1, S.s2, S.s3, S.mS, S.rS, S.redo, S.r2, S.pass, t >= 26].join() + (anim ? '|' + Math.round(t * 20) : '');
      wk.p.draw(key, (x, W, H) => drawWork(wk, i, x, W, H, t, S));
    }
    // 连线 + 流动光点
    const lineOn = p(t, 13.3 + i * .1, 13.8 + i * .1) * (1 - p(t, 23.2, 23.6)) * (1 - collapse);
    wk.lineM.opacity = lineOn * .85;
    wk.lineM.color.set(S.fail ? 0xff8a3d : 0x3ad6ff);
    wk.dots.forEach((d, k) => { const q = (t * .45 + k / 4 + i * .13) % 1; d.position.copy(wk.curve.getPoint(q)); d.material.opacity = lineOn * Math.sin(q * Math.PI); });
  });
  // 收件箱：5 件完成后飞到人像正前方，发给别人的 2 件等她回「发」
  const iq = eBack(p(t, 23.4, 24.1)) * (1 - collapse);
  pInbox.mesh.visible = iq > .001;
  if (pInbox.mesh.visible) {
    pInbox.mesh.position.copy(CHEST.clone().add(V(0, .4, -.6)).lerp(APPROVE_POS, clamp(eInOut(p(t, 23.4, 24.1)))));
    face(pInbox.mesh, 0, Math.max(.01, iq)); pInbox.mat.opacity = clamp(iq);
    const ik = 'i' + (t < 24.6 ? 0 : t < 25.65 ? Math.round(t * 30) : t < 26 ? 'a' + Math.round(t * 30) : 'z');
    pInbox.draw(ik, (x, W, H) => drawInbox(x, W, H, t));
  }
  // 批准：金色脉冲 + 收拢光束
  const pq = p(t, 25.7, 26.9);
  pulse.material.opacity = pq > 0 && pq < 1 ? (1 - pq) * .9 : 0;
  pulse.scale.setScalar(.4 + pq * 4.2);
  beamM2.opacity = Math.sin(p(t, 26.6, 28.0) * Math.PI) * .9;
  hbloom.strength = .42 + holoU.gold.value * .3 + beamM2.opacity * .3;

  hcomp.render();
  renderOverlay(t);
}

const segEls = [];
function renderOverlay(t) {
  const f = eOut(p(t, 29.2, 30.0));
  $('final').style.opacity = f;
  $('final').style.transform = `translateY(${(1 - f) * 20}px)`;
  $('final').style.setProperty('--hl', eOut(p(t, 29.9, 30.6)) * 100 + '%');
  [...$('final').querySelectorAll('.rules span')].forEach((r, k) => { const q = eBack(p(t, 30.2 + k * .15, 30.6 + k * .15)); r.style.opacity = p(t, 30.2 + k * .15, 30.35 + k * .15); r.style.transform = `scale(${.7 + .3 * q})`; });
  $('final').querySelector('p').style.opacity = p(t, 30.7, 31.2);
  const R = RULES.find(([a, b]) => t >= a - .3 && t < b + .3);
  if (R) { $('ruleN').textContent = R[2]; $('ruleT').textContent = R[3]; $('ruleS').textContent = R[4]; }
  const ro = R ? p(t, R[0] - .3, R[0]) * (1 - p(t, R[1], R[1] + .3)) : 0, rq = R ? eBack(p(t, R[0] - .3, R[0] + .1)) : 0;
  $('rule').style.opacity = ro;
  $('rule').style.transform = `translateX(-50%) translateY(${(1 - rq) * -14}px) scale(${.9 + .1 * rq})`;
  let k = CH.findIndex(([a, b]) => t >= a && t < b); if (k < 0) k = CH.length - 1;
  $('capN').textContent = '0' + (k + 1);
  $('capT').textContent = CH[k][2];
  $('cap').style.opacity = 1 - p(t, 28.7, 29.1);
}

/* ---------------- 播放控制 ---------------- */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let TT = Q.has('t') ? +Q.get('t') : 0;
let playing = !Q.has('t') && !reduced, visible = true, last = performance.now();
if (reduced && !Q.has('t')) TT = DUR;
new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: .2 }).observe(document.body);
window.__seek = (t) => { playing = false; TT = t; renderAt(Math.min(t, DUR)); return true; };
addEventListener('resize', () => renderAt(Math.min(TT, DUR)));
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing && visible && !document.hidden) { TT += dt; if (TT > DUR + GAP) TT = 0; }
  if (visible && !document.hidden) renderAt(Math.min(TT, DUR));
  requestAnimationFrame(loop);
}

await document.fonts.ready;
drawLaptop();
renderAt(Math.min(TT, DUR));
await Promise.all([loadModels(), loadHolo()]);
scene.traverse((o) => { if (o.isBone && o.name === 'Head') head = o.getWorldPosition(new THREE.Vector3()); });
buildPath();
renderAt(Math.min(TT, DUR));
document.title = 'ready';
requestAnimationFrame(loop);
