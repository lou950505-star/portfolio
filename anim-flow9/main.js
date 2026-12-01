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
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffc58a, size: .012, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(dust);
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
   v8 短片「微缩景观 · 全局」（11-17）
   傍晚办公室广角 → 推近笔记本屏幕（屏幕里是一整片微缩小镇）→ 切进小镇：
   一个缓慢漂移的全局俯视镜头，不再逐区飞行。中央工作台派活 → 5 个包裹同时飞向 5 个区
   → 5 个区同时开工（头顶进度牌各自涨）→ 做完的成果沿路回传、过自查门（PRD 打回一次）
   → 测试区卡在「等我回」，左下工作台里点推荐 → 全部交付 → 本周进展、窗灯亮起
   → 拉出屏幕回办公室广角落版。约 30 秒，数据全部示意。renderAt(t) 只依赖 t。
   ===================================================================== */
// v9（11-17）：推到电脑屏幕 → 她在屏幕上敲字派活（逐条写清 5 件事）→ 一键发送 → 钻进屏幕：小镇 5 个区同时开工
// （头顶牌显示正在做哪一步，不用进度条）→ 各区自查 → 成果送回工作台 → 回到电脑屏幕：交付清单，点确认 → 拉回办公室
const DUR = 34.7, GAP = 1.2;
const T_IN = 11.4, T_OUT = 25.0;             // 电脑屏幕 → 小镇 / 小镇 → 电脑屏幕
const O_IN = 3.6, O_OUT = 24.6;              // 小镇内部沿用 v8 的时间轴
const O0 = 6.3, O1 = 19.4;   // 11-19 同步后小镇段缩到 v8 时间 6.3–19.4                   // 小镇这 14 秒 = v8 的 6.3–23.0 秒
const CAM_IN = [0.4, 3.0], CAM_OUT = [29.0, 31.6];
const TY = [3.2, 9.2], SEND = 10.0, ZOOM_IN = [10.55, T_IN], ZOOM_OUT = [T_OUT, T_OUT + .8], CONF = 28.4, F0 = 31.8;
const MIX_IN = [10.3, 10.7], MIX_OUT = [T_OUT + .55, T_OUT + .95];   // 11-17 电脑屏幕淡入 / 淡出小镇画面，镜头推进屏幕（不再用金色闪光）
const COVER = Q.has('cover');
const CH = [[0, T_IN, '派活'], [T_IN, 17, '同时开工'], [17, 22, '自查'], [22, T_OUT, '交付'], [T_OUT, DUR, '确认']];
const SUBS_OFF = [
  [4.0, 6.8, '派活', '在工作台交代一句，任务自动分到各区'],
  [7.3, 12.2, '同时开工', '5 个区同时干活，进度一眼看全'],
  [12.6, 16.8, '自查', '过了规则和评审才放行，不过线打回重写'],
  [17.2, 20.8, '拍板', '只在要我定的时候找我'],
  [21.4, 24.3, '本周进度', '本周所有事项，一屏看完'],
];

const SUBS = [];   // 11-17 去掉顶部黄色字幕
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const p = (t, a, b) => clamp((t - a) / (b - a));
const eOut = (x) => 1 - Math.pow(1 - x, 3);
const eInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eBack = (x) => { const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const lerp = (a, b, u) => a + (b - a) * u;
const bell = (t, a, b) => Math.sin(p(t, a, b) * Math.PI);
const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UIF = '"PingFang SC","Hiragino Sans GB","Geist Variable",-apple-system,system-ui,sans-serif';
const INK = '#1d1b19', INK2 = 'rgba(29,27,25,.55)', INK3 = 'rgba(29,27,25,.32)', YE = '#ffcf1f', OK = '#3fae6a', BAD = '#d4553a', RUN = '#5b5bd6', WAIT = '#c98a00';
function rr(x, X, Y, W, H, r) { x.beginPath(); x.roundRect(X, Y, W, H, r); }
const TX = (x, s, X, Y, size, w = 500, col = INK, al = 'left') => { x.font = `${w} ${size}px ${UIF}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(s, X, Y); return x.measureText(s).width; };
function tick(x, cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = r * .3; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(cx - r * .45, cy); x.lineTo(cx - r * .1, cy + r * .38); x.lineTo(cx + r * .5, cy - r * .38); x.stroke(); }
function cursorIcon(x, cx, cy, s, press) {
  x.save(); x.translate(cx, cy); x.scale(s * (1 - press * .15), s * (1 - press * .15));
  x.fillStyle = '#fff'; x.strokeStyle = INK; x.lineWidth = 1.6; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(0, 0); x.lineTo(16, 9); x.lineTo(9, 11); x.lineTo(5, 18); x.closePath(); x.fill(); x.stroke(); x.restore();
}
// 可复现的随机数
let seed = 20261117;
const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let r = Math.imul(seed ^ (seed >>> 15), 1 | seed); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };

/* ---------------- 办公室静态屏幕：电视、手机 ---------------- */
{
  const x = tc, w = tvC.width, h = tvC.height;
  x.fillStyle = '#06142b'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#bff3ff'; x.font = `600 56px ${UIF}`; x.textBaseline = 'middle'; x.fillText('本周', 70, 84);
  x.fillStyle = 'rgba(191,243,255,.45)'; x.font = `500 30px ${UIF}`; x.fillText('Grok Bot · 收件箱', 210, 88);
  [['竞品分析', .8], ['首屏改版 PRD', .6], ['比价转化分析', .7], ['Agent 评测', .5], ['新版本真机验收', .4]].forEach(([str, k], i) => {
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

/* ---------------- 小镇离屏渲染：笔记本屏幕 + 全屏共用 ---------------- */
const HAZE = new THREE.Color(0xe6e1d2), HAZE2 = new THREE.Color(0xd2b896);
const mini = new THREE.Scene();
mini.background = HAZE.clone();
mini.fog = new THREE.Fog(HAZE.clone(), 13, 30);
const mcam = new THREE.PerspectiveCamera(32, W() / H(), .05, 90);
const mcomp = new EffectComposer(gl);
mcomp.renderToScreen = false;
mcomp.addPass(new RenderPass(mini, mcam));
// 移轴：上下边缘虚化，中间一条清晰带 → 微缩模型的观感
const tilt = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(W(), H()) }, fy: { value: .5 }, band: { value: .17 }, amt: { value: 7 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float fy, band, amt; varying vec2 vUv;
    void main(){
      float r = smoothstep(band, band + .3, abs(vUv.y - fy)) * amt;
      vec4 acc = texture2D(tDiffuse, vUv); float n = 1.;
      if (r > .3) { for (int i = 0; i < 20; i++) { float fi = float(i); float a = fi * 2.39996; float k = sqrt((fi + .5) / 20.); acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * k * r / res); n += 1.; } }
      gl_FragColor = acc / n; }`,
});
mcomp.addPass(tilt);
const mbloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), .2, .4, 1.0);
mcomp.addPass(mbloom);
const qcomp = new EffectComposer(gl);
const copyPass = new ShaderPass({
  uniforms: { tSrc: { value: null }, amt: { value: .12 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tSrc; uniform float amt; varying vec2 vUv; void main(){ vec4 c = texture2D(tSrc, vUv); vec2 d = vUv - .5; c.rgb *= mix(1. - amt, 1., smoothstep(.85, .2, length(d))); gl_FragColor = c; }',
});
qcomp.addPass(copyPass);
qcomp.addPass(new OutputPass());
const sizeMini = () => { mcam.aspect = W() / H(); mcam.updateProjectionMatrix(); mcomp.setSize(W(), H()); qcomp.setSize(W(), H()); tilt.uniforms.res.value.set(W(), H()); tilt.uniforms.amt.value = 7 * H() / 1000; };
sizeMini(); addEventListener('resize', sizeMini);
screenMesh.material.map = null;
screenMesh.material.color.setScalar(.92);
screenGlow.color.set(0xffe7c2);
function screenCrop(tex) {
  const asp = W() / H(), S0 = SCR_W / SCR_H;
  tex.repeat.set(1, 1); tex.offset.set(0, 0);
  if (asp > S0) { tex.repeat.x = S0 / asp; tex.offset.x = (1 - tex.repeat.x) / 2; }
  else { tex.repeat.y = asp / S0; tex.offset.y = (1 - tex.repeat.y) / 2; }
}

/* ---------------- 小镇：材质与工具 ---------------- */
const MM = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .82, metalness: 0, ...o });
function mm(geo, m, pos, parent = mini, cast = true) { const o = new THREE.Mesh(geo, m); o.position.set(...pos); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; }
const RBox = (w, h, d, r = .03) => new RoundedBoxGeometry(w, h, d, 3, r);
function grp(pos, rotY = 0, parent = mini) { const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = rotY; parent.add(g); return g; }
class Tex {
  constructor(w, h) { this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.x = this.c.getContext('2d'); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 8; this.key = ''; }
  draw(key, fn) { if (key === this.key) return; this.key = key; this.x.clearRect(0, 0, this.c.width, this.c.height); fn(this.x, this.c.width, this.c.height); this.t.needsUpdate = true; }
}
function screenPlane(w, h, px, parent, pos, rotY = 0) {
  const T = new Tex(px, Math.round(px * h / w));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: T.t, color: 0xd0d0d0 }));
  m.position.set(...pos); m.rotation.y = rotY; parent.add(m); T.mesh = m; return T;
}
const wins = [];   // 傍晚会亮的窗户 / 路灯
const winM = () => { const m = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffb84a, emissiveIntensity: 0, roughness: .4 }); wins.push(m); return m; };

/* ---------------- 地形：草地铺满画面 + 河 + 远山 ---------------- */
const HUB = V(0, 0, 1.1);
const ZR = [3.2, 2.7];
const ZA = [162, 126, 90, 54, 18].map((d) => d * Math.PI / 180);
const ZC = ZA.map((a) => V(Math.cos(a) * ZR[0], 0, HUB.z - Math.sin(a) * ZR[1]));
const riverZ = (x) => -4.9 + Math.sin(x * .3) * .55 + Math.sin(x * .77 + 1) * .2;
const nz = (x, z) => Math.sin(x * .55 + Math.cos(z * .4) * 1.7) * .5 + Math.sin(z * .63 + x * .21) * .35 + Math.sin((x + z) * 1.3) * .15;
function groundH(x, z) {
  const back = clamp((-z - 7.2) / 6), side = clamp((Math.abs(x) - 9) / 6);
  return Math.max(back, side) * (1.3 + nz(x, z) * .9);
}
{
  const geo = new THREE.PlaneGeometry(90, 90, 180, 180); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const g1 = new THREE.Color(0xa7bb72), g2 = new THREE.Color(0x86a259), g3 = new THREE.Color(0xc2c98a), sand = new THREE.Color(0xddcfa6), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundH(x, z));
    const n = nz(x * 1.7, z * 1.7) * .5 + .5;
    c.copy(g1).lerp(g2, n * .7);
    const town = 1 - clamp((Math.hypot(x / 4.6, (z - .2) / 3.6) - .8) / .5);
    c.lerp(g3, town * .45);
    const rd = Math.abs(z - riverZ(x)); if (rd < .85) c.lerp(sand, clamp((.85 - rd) / .3));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const gm = mm(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), [0, 0, 0], mini, false);
  // 河：一条带子
  const pts = []; for (let x = -24; x <= 24; x += .4) pts.push(x);
  const rv = new Float32Array(pts.length * 2 * 3), idx = [];
  pts.forEach((x, k) => { const z = riverZ(x), w = .5 + Math.sin(x * .5) * .06; rv.set([x, .02, z - w, x, .02, z + w], k * 6); if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rv, 3)); rg.setIndex(idx); rg.computeVertexNormals();
  if (rg.attributes.normal.getY(0) < 0) rg.index.array.reverse();
  rg.computeVertexNormals();
  mm(rg, new THREE.MeshStandardMaterial({ color: 0x7fb2c6, roughness: .12, metalness: .1, side: THREE.DoubleSide }), [0, 0, 0], mini, false).receiveShadow = true;
  // 小木桥
  const bx = -1.2, bz = riverZ(bx);
  const br = grp([bx, .02, bz], 0); mm(RBox(.34, .05, 1.3, .015), MM(0xa77b55), [0, .06, 0], br);
  for (const s of [-1, 1]) mm(RBox(.03, .1, 1.3, .01), MM(0x8a6242), [s * .16, .13, 0], br);
}

/* ---------------- 灯光 ---------------- */
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x6b7a4a, .95); mini.add(hemi);
const msun = new THREE.DirectionalLight(0xffe6c0, 2.2); msun.position.set(5.5, 8.5, 4.5); msun.target.position.set(0, 0, -.5);
msun.castShadow = true; msun.shadow.mapSize.set(2048, 2048);
Object.assign(msun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
msun.shadow.bias = -.0005; msun.shadow.normalBias = .02; msun.shadow.radius = 4; mini.add(msun, msun.target);
const mfill = new THREE.DirectionalLight(0xc8d4ff, .3); mfill.position.set(-5, 4, -3); mini.add(mfill);
const menv = new THREE.PMREMGenerator(gl); mini.environment = menv.fromScene(new RoomEnvironment(), .04).texture; mini.environmentIntensity = .22;

/* ---------------- 5 个区 + 路 + 自查门 ---------------- */
const ZONES = [
  { k: '方案区', task: '首屏改版 PRD', tile: 0xeadcc0, acc: 0xc98a3c },
  { k: '数据区', task: '比价转化漏斗', tile: 0xcfdae4, acc: 0x4f7fb8 },
  { k: '评测区', task: 'Agent 线上评测', tile: 0xead0c6, acc: 0xc4614a },
  { k: '测试区', task: '新版本真机验收', tile: 0xcfe0cd, acc: 0x4d9a62 },
  { k: '竞品区', task: 'AI 购物助手对比', tile: 0xddd3e8, acc: 0x7d63ad },
];
const ZS = .82;
ZONES.forEach((z, i) => {
  z.c = ZC[[1, 2, 3, 4, 0][i]];   // 槽位从左到右：竞品 / 方案 / 数据 / 评测 / 测试（11-17 反馈区改成评测区，放数据后面）
  z.g = grp([z.c.x, .02, z.c.z]); z.g.scale.setScalar(ZS);
  mm(new THREE.CylinderGeometry(.98, 1.02, .07, 64), MM(z.tile), [0, .035, 0], z.g, false);
  mm(new THREE.TorusGeometry(1.0, .022, 8, 96), MM(z.acc, { roughness: .5 }), [0, .07, 0], z.g, false).rotation.x = Math.PI / 2;
  // 路：工作台边 → 区边
  const d = z.c.clone().sub(HUB); d.y = 0; const dist = d.length(); d.normalize();
  const a = Math.atan2(d.z, d.x), len = dist - .88 - 1.0 * ZS;
  const mid = HUB.clone().addScaledVector(d, .88 + len / 2);
  mm(new THREE.BoxGeometry(.3, .02, len + .2), MM(0xe9dfcd), [mid.x, .03, mid.z], mini, false).rotation.y = Math.PI / 2 - a;
  z.r0 = HUB.clone().addScaledVector(d, .9).setY(.1); z.r1 = z.c.clone().addScaledVector(d, -.86).setY(.1); z.d = d;
  z.gateP = z.r0.clone().lerp(z.r1, .5);
  z.gate = grp([z.gateP.x, .04, z.gateP.z], -a - Math.PI / 2);
  const gm = MM(0xf6f1e8);
  mm(RBox(.045, .38, .045, .015), gm, [-.21, .19, 0], z.gate); mm(RBox(.045, .38, .045, .015), gm, [.21, .19, 0], z.gate);
  mm(RBox(.5, .055, .065, .02), gm, [0, .4, 0], z.gate);
  z.gateL = new THREE.MeshStandardMaterial({ color: 0x8c8c8c, emissive: 0x000000, roughness: .4 });
  mm(new THREE.SphereGeometry(.04, 16, 12), z.gateL, [0, .47, 0], z.gate, false);
  // 路灯
  const side = V(-d.z, 0, d.x), lp = HUB.clone().addScaledVector(d, .88 + len * .82).addScaledVector(side, .26);
  const lamp = grp([lp.x, 0, lp.z]); mm(new THREE.CylinderGeometry(.012, .016, .42, 8), MM(0x3a3f4a), [0, .21, 0], lamp);
  mm(new THREE.SphereGeometry(.035, 12, 10), winM(), [0, .44, 0], lamp, false);
});
// AI 小人：白身体 + 品牌黄头带
function bot(parent, pos, col = 0xf6f2ea) {
  const g = grp(pos, 0, parent);
  mm(new THREE.CapsuleGeometry(.055, .09, 4, 12), MM(col, { roughness: .6 }), [0, .1, 0], g);
  mm(new THREE.SphereGeometry(.06, 20, 16), MM(col, { roughness: .6 }), [0, .24, 0], g);
  mm(new THREE.TorusGeometry(.06, .012, 8, 24), MM(0xffcf1f, { roughness: .5 }), [0, .25, 0], g, false).rotation.x = Math.PI / 2;
  const eyes = new THREE.MeshBasicMaterial({ color: 0x1d1b19 });
  mm(new THREE.SphereGeometry(.009, 8, 8), eyes, [-.02, .25, .055], g, false); mm(new THREE.SphereGeometry(.009, 8, 8), eyes, [.02, .25, .055], g, false);
  return g;
}
// ---- 0 方案区：小屋 + 书桌打字机 + 文档叠起来 + PRD 稿
{
  const g = ZONES[0].g;
  const house = grp([-.4, .07, -.2], 0, g);
  mm(RBox(.62, .46, .5, .04), MM(0xf6eddc), [0, .23, 0], house);
  const roof = mm(new THREE.CylinderGeometry(.01, .44, .3, 4, 1), MM(0xc98a3c), [0, .6, 0], house); roof.rotation.y = Math.PI / 4; roof.scale.set(1.05, 1, .85);
  mm(RBox(.14, .22, .02, .02), MM(0x7a5a40), [0, .11, .26], house);
  for (const sx of [-.19, .19]) mm(RBox(.12, .1, .02, .02), winM(), [sx, .3, .26], house, false);
  const desk = grp([.32, .07, .1], 0, g);
  mm(RBox(.5, .04, .3, .01), MM(0x9b7656), [0, .26, 0], desk);
  for (const [dx, dz] of [[-.21, -.11], [.21, -.11], [-.21, .11], [.21, .11]]) mm(new THREE.CylinderGeometry(.012, .012, .25, 8), MM(0x6e5440), [dx, .125, dz], desk);
  mm(RBox(.2, .07, .14, .02), MM(0x3a3f4a), [-.05, .31, .02], desk);
  ZONES[0].stack = [];
  for (let k = 0; k < 7; k++) ZONES[0].stack.push(mm(RBox(.13, .012, .17, .004), MM(0xffffff), [.16, .29 + k * .014, 0], desk));
  ZONES[0].sheet = screenPlane(.34, .44, 360, g, [.36, .86, -.1]);
  ZONES[0].bots = [bot(g, [.3, .07, .42])];
}
// ---- 1 数据区：塔楼 + 正面大屏（柱状图长起来）+ 纸飞机早报
{
  const g = ZONES[1].g;
  mm(RBox(.5, 1.1, .45, .05), MM(0xeef1f5), [-.1, .6, -.15], g);
  mm(RBox(.56, .05, .5, .02), MM(0x4f7fb8), [-.1, 1.17, -.15], g);
  for (const wy of [.95, .3]) for (const wx of [-.25, .05]) mm(RBox(.1, .08, .02, .01), winM(), [wx, wy, .08], g, false);
  ZONES[1].scr = screenPlane(.66, .44, 560, g, [-.1, .62, .1]);
  mm(RBox(.7, .48, .03, .02), MM(0x2a2f38), [-.1, .62, .082], g, false);
  ZONES[1].plane = new THREE.Mesh(new THREE.ConeGeometry(.05, .16, 3), MM(0xffffff)); ZONES[1].plane.castShadow = true; mini.add(ZONES[1].plane);
  ZONES[1].bots = [bot(g, [.4, .07, .3]), bot(g, [-.45, .07, .4])];
}
// ---- 2 反馈区：邮筒 + 信封不断飞进来 + 问题榜
{
  const g = ZONES[2].g;
  const box = grp([-.42, .07, .1], 0, g);
  mm(RBox(.2, .34, .2, .03), MM(0xc4614a), [0, .17, 0], box);
  mm(new THREE.CylinderGeometry(.1, .1, .2, 24, 1, false, 0, Math.PI), MM(0xc4614a), [0, .34, 0], box).rotation.z = Math.PI / 2;
  ZONES[2].mbox = box;
  ZONES[2].board = screenPlane(.66, .52, 560, g, [.22, .6, -.1]);
  mm(RBox(.7, .56, .03, .02), MM(0xf6efe6), [.22, .6, -.118], g);
  mm(new THREE.CylinderGeometry(.015, .015, .34, 8), MM(0x8a7360), [.22, .17, -.13], g);
  ZONES[2].env = [];
  for (let k = 0; k < 8; k++) { const e = mm(RBox(.11, .008, .075, .003), MM([0xffffff, 0xfff4d6, 0xe8f0ff][k % 3]), [0, 0, 0], mini); e.visible = false; ZONES[2].env.push(e); }
  ZONES[2].bots = [bot(g, [-.05, .07, .42])];
}
// ---- 3 测试区：桌上两台手机自己跑用例
{
  const g = ZONES[3].g;
  mm(RBox(.8, .05, .42, .015), MM(0xf1ede6), [0, .3, -.05], g);
  for (const [dx, dz] of [[-.35, -.22], [.35, -.22], [-.35, .12], [.35, .12]]) mm(new THREE.CylinderGeometry(.014, .014, .28, 8), MM(0x8a7360), [dx, .15, dz], g);
  ZONES[3].ph = [-.17, .17].map((dx, k) => {
    const ph = grp([dx, .33, -.07], 0, g); ph.rotation.x = -.3;
    mm(RBox(.17, .34, .018, .02), MM(0x1f2026, { roughness: .3 }), [0, .17, 0], ph);
    const s = screenPlane(.15, .31, 300, ph, [0, .17, .0105]);
    s.k = k; return s;
  });
  ZONES[3].ask = screenPlane(.36, .2, 320, g, [0, 1.02, 0]);
  ZONES[3].bots = [bot(g, [.45, .07, .32]), bot(g, [-.45, .07, .3])];
}
// ---- 4 竞品区：三家小店 + 放大镜逐家看 + 对比表
{
  const g = ZONES[4].g;
  ZONES[4].shops = [[-.42, -.3], [0, -.42], [.42, -.3]].map(([dx, dz], k) => {
    const s = grp([dx, .07, dz], 0, g);
    mm(RBox(.28, .26, .24, .03), MM(0xf6efe6), [0, .13, 0], s);
    mm(RBox(.1, .08, .02, .01), winM(), [0, .12, .121], s, false);
    const aw = mm(RBox(.32, .03, .12, .01), MM([0xd9534f, 0x3a7bd5, 0x4d9a62][k]), [0, .27, .1], s); aw.rotation.x = .35;
    return s;
  });
  const mg = grp([0, .7, .1], 0, mini); ZONES[4].mag = mg;
  mm(new THREE.TorusGeometry(.09, .016, 10, 32), MM(0x3a3f4a, { metalness: .4, roughness: .4 }), [0, 0, 0], mg);
  mm(new THREE.CircleGeometry(.085, 32), new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: .35, roughness: .1 }), [0, 0, 0], mg, false);
  mm(new THREE.CylinderGeometry(.015, .018, .14, 10), MM(0x7a5a40), [.09, -.09, 0], mg).rotation.z = Math.PI / 4;
  ZONES[4].tab = screenPlane(.62, .4, 600, g, [0, .55, .22]);
  ZONES[4].bots = [bot(g, [-.28, .07, .5]), bot(g, [.3, .07, .5])];
}

/* ---------------- 中央工作台：她坐在小桌前，背对镜头面朝小镇 ---------------- */
const hub = grp([HUB.x, .02, HUB.z]);
mm(new THREE.CylinderGeometry(.84, .88, .1, 64), MM(0xf6f1e9), [0, .05, 0], hub, false);
mm(new THREE.TorusGeometry(.86, .016, 8, 96), MM(0xffcf1f, { roughness: .4 }), [0, .1, 0], hub, false).rotation.x = Math.PI / 2;
const hdesk = grp([0, .1, -.05], 0, hub);
mm(RBox(.5, .03, .24, .01), MM(0x3a3029), [0, .2, 0], hdesk);
for (const [dx, dz] of [[-.22, -.09], [.22, -.09], [-.22, .09], [.22, .09]]) mm(new THREE.CylinderGeometry(.01, .01, .19, 8), MM(0x2a221d), [dx, .1, dz], hdesk);
const hlap = grp([0, .215, -.02], Math.PI, hdesk);    // 屏幕朝向她（+z 一侧）
mm(RBox(.18, .008, .12, .004), MM(0xc4c8cf, { metalness: .6, roughness: .3 }), [0, .004, 0], hlap);
const hlid = grp([0, .008, -.06], 0, hlap); hlid.rotation.x = -.25;
mm(RBox(.18, .11, .006, .004), MM(0xc4c8cf, { metalness: .6, roughness: .3 }), [0, .055, -.003], hlid);
mm(new THREE.PlaneGeometry(.165, .095), new THREE.MeshBasicMaterial({ color: 0xfff1d6, toneMapped: false }), [0, .055, .0005], hlid, false);
const me = bot(hdesk, [0, -.02, .22], 0x2f3a4f); me.rotation.y = Math.PI; me.scale.setScalar(1.15); me.visible = false;
// 小转椅
mm(new THREE.CylinderGeometry(.08, .08, .03, 20), MM(0x3a3e46), [0, .1, .24], hdesk);
const pulse = mm(new THREE.TorusGeometry(.9, .03, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffcf1f, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }), [HUB.x, .12, HUB.z], mini, false);
pulse.rotation.x = Math.PI / 2;
// 包裹（派活）与文档（回传）
const parcels = ZONES.map(() => { const m = mm(RBox(.12, .1, .12, .02), MM(0xffcf1f, { roughness: .5 }), [0, 0, 0]); m.visible = false; return m; });
const docs = ZONES.map((z) => { const g = grp([0, 0, 0]); mm(RBox(.16, .12, .16, .02), MM(0xfffaf0, { roughness: .5 }), [0, 0, 0], g); mm(RBox(.165, .03, .165, .01), MM(0x3fae6a, { roughness: .5 }), [0, 0, 0], g); g.visible = false; return g; });
// 回传的成果包裹堆在工作台旁 + 头顶「已收到 n / 5」
const pile = ZONES.map((z, i) => { const g = grp([HUB.x - .42 + i * .21, .17, HUB.z + .42]); mm(RBox(.15, .11, .15, .02), MM(0xfffaf0, { roughness: .5 }), [0, 0, 0], g); mm(RBox(.155, .028, .155, .01), MM(0x3fae6a, { roughness: .5 }), [0, 0, 0], g); g.visible = false; return g; });
const gpulse = mm(new THREE.TorusGeometry(.9, .03, 8, 96), new THREE.MeshBasicMaterial({ color: 0x3fae6a, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }), [HUB.x, .12, HUB.z], mini, false);
gpulse.rotation.x = Math.PI / 2;
const hubT = new Tex(460, 130);
const hubLab = new THREE.Sprite(new THREE.SpriteMaterial({ map: hubT.t, toneMapped: false, fog: false, depthWrite: false, depthTest: false, transparent: true }));
hubLab.scale.set(.95, .95 * 130 / 460, 1); hubLab.position.set(HUB.x, 1.05, HUB.z); hubLab.renderOrder = 8; hubLab.visible = false; mini.add(hubLab);
const docTag = ZONES.map(() => { const T = new Tex(256, 120); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.t, toneMapped: false, depthWrite: false, depthTest: false, transparent: true, fog: false })); s.scale.set(.42, .2, 1); s.visible = false; s.renderOrder = 7; mini.add(s); s.T = T; return s; });

/* ---------------- 周边：小房子、树（铺满画面，镜头里看不到边） ---------------- */
const keepOut = [];   // [x, z, r]
keepOut.push([HUB.x, HUB.z, 1.25]); ZC.forEach((c) => keepOut.push([c.x, c.z, 1.12]));
const segD = (px, pz, a, b) => { const abx = b.x - a.x, abz = b.z - a.z, u = clamp(((px - a.x) * abx + (pz - a.z) * abz) / (abx * abx + abz * abz)); return Math.hypot(px - a.x - abx * u, pz - a.z - abz * u); };
{
  const roofs = [0xc4614a, 0x4f7fb8, 0xc98a3c, 0x6c8f5a, 0x8a6aa8, 0xd9a03a];
  [[-5.4, -1.4], [-6.3, 1.7], [5.5, -1.7], [6.4, 1.5], [-4.6, 3.5], [4.8, 3.6], [-3.1, -3.4], [3.0, -3.5], [-7.8, -2.9], [7.9, -2.6], [-2.6, 5.4], [3.0, 5.6], [-6.8, 4.6], [6.9, 4.4], [-9.2, .6], [9.3, .2], [-1.5, -7.3], [1.9, -7.0], [5.2, -6.6], [-5.6, -6.4]].forEach(([x, z], k) => {
    const y = groundH(x, z), s = .7 + rnd() * .5, r = rnd() * Math.PI;
    const h = grp([x, y, z], r); h.scale.setScalar(s);
    mm(RBox(.5, .36, .42, .03), MM([0xf6eddc, 0xf1e6d6, 0xece4d8][k % 3]), [0, .18, 0], h);
    const rf = mm(new THREE.CylinderGeometry(.01, .38, .26, 4, 1), MM(roofs[k % roofs.length]), [0, .49, 0], h); rf.rotation.y = Math.PI / 4; rf.scale.set(1.0, 1, .85);
    for (const sx of [-.13, .13]) mm(RBox(.09, .08, .02, .01), winM(), [sx, .22, .215], h, false);
    keepOut.push([x, z, .55 * s + .15]);
  });
}
{
  const N = 760, pine = [], round = [];
  for (let k = 0; k < N * 3 && pine.length + round.length < N; k++) {
    const x = (rnd() * 2 - 1) * 15, z = -13 + rnd() * 22;
    if (keepOut.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) continue;
    if (ZONES.some((zn) => segD(x, z, zn.r0, zn.r1) < .38)) continue;
    if (Math.abs(z - riverZ(x)) < .78) continue;
    const town = Math.hypot(x / 4.4, (z - .1) / 3.4);
    if (town < 1 && rnd() > .18) continue;
    (rnd() < .45 ? pine : round).push([x, groundH(x, z), z, .7 + rnd() * .7]);
  }
  const dummy = new THREE.Object3D(), c = new THREE.Color();
  const mk = (list, geo, colors, yOff, sy) => {
    const im = new THREE.InstancedMesh(geo, MM(0xffffff, { roughness: .85 }), list.length);
    im.castShadow = true; im.receiveShadow = true;
    list.forEach(([x, y, z, s], i) => { dummy.position.set(x, y + yOff * s, z); dummy.scale.set(s, s * sy, s); dummy.rotation.set(0, rnd() * 6, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, c.setHex(colors[Math.floor(rnd() * colors.length)])); });
    mini.add(im); return im;
  };
  const all = pine.concat(round);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.025, .03, .16, 6), MM(0x7a5a40), all.length);
  all.forEach(([x, y, z, s], i) => { dummy.position.set(x, y + .08 * s, z); dummy.scale.setScalar(s); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix); });
  trunk.castShadow = true; mini.add(trunk);
  mk(pine, new THREE.ConeGeometry(.15, .42, 7), [0x5d8a4e, 0x4f7d47, 0x6b9656, 0x557f4a], .36, 1);
  mk(round, new THREE.IcosahedronGeometry(.17, 1), [0x8fb15e, 0x7ea657, 0x9dbb68, 0xa9c06c, 0x86a85a], .3, .95);
}

/* ---------------- 时间线：每个区的状态（示意数据） ---------------- */
const TYPE = '本周：写 PRD、数据分析、用户反馈调研、真机验收、竞品分析';
const TASKS = ZONES.map((z) => z.task);
const T_SEND = 6.7, ZW = 8.5;                 // 派出 / 开工
const TRIP = [16.6, 16.6, 16.6, 16.6, 16.6];  // 11-19 一起出发回传
const DONE_AT = TRIP.map((t) => t + 1.6);     // 到工作台 = 已交付
// 11-17 五个区统一自查循环：做 → 机检 → 评审（不过线就 修改 → 机检 → 评审）→ 过线后打包回传
// 11-19 五个区进度同步：同时做 → 机检 → 打分（都没过线）→ 修改 → 机检 → 打分（都过线）→ 一起打包回传
const LOOP_ALL = [[ZW, 11.0, 0, 1], [11.0, 11.8, 1, 1], [11.8, 12.9, 2, 1], [12.9, 14.3, 3, 2], [14.3, 15.0, 1, 2], [15.0, 16.1, 2, 2]];
const LOOPS = ZONES.map(() => LOOP_ALL);
const SCORE = [[78, 92], [81, 93], [84, 90], [80, 95], [83, 91]];
const FIRST = ['起草', '取数', '跑评测', '跑用例', '体验'];
const stepName = (i, k) => (k === 0 ? FIRST[i] : ['', '机检', '打分', '修改'][k]);
const WAIT3 = [99, 99];
function loopAt(i, t) {
  const LS = LOOPS[i], end = LS[LS.length - 1];
  if (t < ZW) return null;
  const L = LS.find(([a, b]) => t >= a && t < b) || end;
  const nR = SCORE[i].length, u = t >= end[1] ? 1 : p(t, L[0], L[1]);
  const judged = L[2] === 2 && u >= .55;
  return { st: L[2], round: L[3], u, fail: judged && L[3] < nR, pass: judged && L[3] === nR, score: SCORE[i][L[3] - 1] };
}
function prog(i, t) {
  if (t < ZW) return 0;
  return .8 * p(t, ZW, 11.0) + .2 * p(t, 12.9, 14.3);
}
function zstate(i, t) {
  const q = prog(i, t);
  if (t < ZW) return { s: t < T_SEND ? '待派活' : '收到任务', col: INK3, q: 0, bar: RUN };
  if (t >= DONE_AT[i]) return { s: '已交付 ✓', col: OK, q: 1, bar: OK };
  if (t >= TRIP[i]) return { s: '回传中', col: OK, q: 1, bar: OK };
  const L = loopAt(i, t);
  if (L.pass) return { s: L.score + ' 分 ✓', col: OK, q, bar: OK };
  if (L.fail) return { s: L.score + ' 分 打回', col: BAD, q, bar: BAD };
  return { s: stepName(i, L.st) + '中', col: L.round === 2 ? BAD : RUN, q, bar: RUN };
}

/* ---------------- 各区头顶进度牌 ---------------- */
ZONES.forEach((z, i) => {
  z.T = new Tex(700, 300);
  z.lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: z.T.t, color: 0xffffff, toneMapped: false, fog: false, depthWrite: false, depthTest: false, transparent: true }));
  z.lab.scale.set(1.45, 1.45 * 300 / 700, 1); z.lab.position.set(z.c.x * .8, 1.5, z.c.z); z.lab.renderOrder = 6; mini.add(z.lab);   // 两侧的牌子往里收，免得出画
  z.accCss = '#' + new THREE.Color(z.acc).getHexString();
});
function drawLoopLabel(x, W, H, z, st, L, i) {
  x.fillStyle = 'rgba(40,30,20,.16)'; rr(x, 12, 18, W - 24, H - 30, 34); x.fill();
  x.fillStyle = '#fffdf8'; rr(x, 12, 8, W - 24, H - 30, 34); x.fill();
  if (L && L.fail) { x.strokeStyle = BAD; x.lineWidth = 6; rr(x, 15, 11, W - 30, H - 36, 31); x.stroke(); }
  x.fillStyle = z.accCss; x.beginPath(); x.arc(54, 60, 14, 0, 7); x.fill();
  TX(x, z.k, 80, 61, 48, 800);
  TX(x, z.task, 40, 122, 34, 600, 'rgba(29,27,25,.78)');
  TX(x, L ? '自查 · 第 ' + L.round + ' 轮' : '自查', 40, 180, 28, 600, INK2);
  TX(x, st.s, 40, 232, 44, 800, st.col);
  // 右：做 → 机检 → 评审 → 修改 围成一圈，亮点沿圈跑
  const cx = W - 150, cy = 146, R0 = 74, ang = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
  const okAll = st.col === OK && (!L || L.pass || !L.fail) && (st.s.includes('✓') || st.s === '回传中');
  x.strokeStyle = okAll ? 'rgba(63,174,106,.55)' : 'rgba(29,27,25,.14)'; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, R0, 0, 7); x.stroke();
  if (L && !okAll) {
    const a0 = ang[L.st], aa = a0 + Math.PI / 2 * L.u, col = L.fail ? BAD : RUN;
    x.strokeStyle = col; x.lineWidth = 8; x.lineCap = 'round'; x.beginPath(); x.arc(cx, cy, R0, a0, aa); x.stroke();
    x.fillStyle = col; x.beginPath(); x.arc(cx + Math.cos(aa) * R0, cy + Math.sin(aa) * R0, 11, 0, 7); x.fill();
  }
  for (let k = 0; k < 4; k++) { const am = ang[k] + Math.PI / 4, px = cx + Math.cos(am) * R0, py = cy + Math.sin(am) * R0; x.save(); x.translate(px, py); x.rotate(am + Math.PI / 2); x.fillStyle = 'rgba(29,27,25,.28)'; x.beginPath(); x.moveTo(7, 0); x.lineTo(-5, -6); x.lineTo(-5, 6); x.fill(); x.restore(); }
  for (let k = 0; k < 4; k++) {
    const px = cx + Math.cos(ang[k]) * R0, py = cy + Math.sin(ang[k]) * R0, on = L && !okAll && L.st === k;
    const col = on ? (L.fail && k === 2 ? BAD : RUN) : okAll && k !== 3 ? OK : '#fff';
    const n = stepName(i, k), w = n.length * 25 + 30;
    x.fillStyle = col; rr(x, px - w / 2, py - 19, w, 38, 19); x.fill();
    x.strokeStyle = on || (okAll && k !== 3) ? col : 'rgba(29,27,25,.18)'; x.lineWidth = 2.5; x.stroke();
    TX(x, n, px, py + 1, 24, 700, on || (okAll && k !== 3) ? '#fff' : INK2, 'center');
  }
}
function drawLabel(x, W, H, z, st, i, dots) {
  x.fillStyle = 'rgba(40,30,20,.16)'; rr(x, 12, 18, W - 24, H - 30, 34); x.fill();
  x.fillStyle = '#fffdf8'; rr(x, 12, 8, W - 24, H - 30, 34); x.fill();
  if (st.s === '等我回' || st.s === '打回重写') { x.strokeStyle = st.col; x.lineWidth = 6; rr(x, 15, 11, W - 30, H - 36, 31); x.stroke(); }
  x.fillStyle = z.accCss; x.beginPath(); x.arc(52, 54, 13, 0, 7); x.fill();
  TX(x, z.k, 76, 55, 42, 700);
  TX(x, st.s, W - 40, 55, 36, 700, st.col, 'right');
  TX(x, z.task, 40, 106, 32, 600, 'rgba(29,27,25,.72)');
  // 步骤条：做什么 → 做什么 → 自查（不用进度条）
  const names = [...ZSTEP[i], '自查'], cur = st.k ?? (st.col === OK ? 3 : -1);
  let X = 40;
  names.forEach((n, k) => {
    const done = k < cur, on = k === cur, w = n.length * 30 + (done ? 84 : 52);
    x.fillStyle = on ? RUN : done ? 'rgba(63,174,106,.13)' : 'rgba(29,27,25,.05)'; rr(x, X, 138, w, 46, 23); x.fill();
    if (done) tick(x, X + 32, 161, 15, OK);
    TX(x, n, X + (done ? 54 : 26), 162, 28, 700, on ? '#fff' : done ? OK : INK3);
    X += w;
    if (k < 2) { x.fillStyle = k < cur ? OK : 'rgba(29,27,25,.25)'; x.beginPath(); x.moveTo(X + 13, 152); x.lineTo(X + 23, 161); x.lineTo(X + 13, 170); x.fill(); X += 36; }
  });
  if (cur >= 0 && cur < 3) for (let d = 0; d < 3; d++) { x.fillStyle = d <= dots ? RUN : 'rgba(91,91,214,.25)'; x.beginPath(); x.arc(X + 20 + d * 18, 161, 5, 0, 7); x.fill(); }
}

/* ---------------- 各屏内容（示意数据） ---------------- */
function drawSheet(x, W, H, t, title, lines = 7, red = 0) {
  x.fillStyle = '#fff'; rr(x, 6, 6, W - 12, H - 12, 18); x.fill();
  TX(x, title, 32, 52, 34, 700);
  for (let k = 0; k < lines; k++) { x.fillStyle = k % 3 === 2 ? 'rgba(29,27,25,.1)' : 'rgba(29,27,25,.18)'; rr(x, 32, 100 + k * 34, Math.max(0.01, (W - 64) * (k % 3 === 2 ? .6 : .9) * clamp(t * lines - k)), 12, 6); x.fill(); }
  if (red) { x.strokeStyle = BAD; x.lineWidth = 6; x.beginPath(); x.moveTo(W - 120, 50); x.lineTo(W - 40, 130); x.moveTo(W - 40, 50); x.lineTo(W - 120, 130); x.stroke(); }
}
function drawData(x, W, H, t) {
  x.fillStyle = '#10151d'; x.fillRect(0, 0, W, H);
  TX(x, '业务看板', 28, 40, 28, 700, '#fff'); TX(x, '每日 08:00 自动刷新', W - 28, 40, 18, 500, 'rgba(255,255,255,.5)', 'right');
  const g = eOut(t), hs = [.42, .55, .5, .68, .62, .78, .86];
  hs.forEach((h, k) => { const bh = (H - 130) * h * clamp(g * 1.6 - k * .08); x.fillStyle = k === hs.length - 1 ? YE : 'rgba(120,170,230,.85)'; rr(x, 40 + k * 70, H - 40 - bh, 44, Math.max(.01, bh), 6); x.fill(); });
  x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 4; x.beginPath();
  hs.forEach((h, k) => { const X = 62 + k * 70, Y = H - 60 - (H - 150) * (h * .9 + .05); if (k <= g * 7) k ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.stroke();
}
function drawFeedback(x, W, H, n) {
  x.fillStyle = '#fbf7f1'; x.fillRect(0, 0, W, H);
  TX(x, '问题榜', 28, 42, 30, 700); TX(x, '多渠道汇总', W - 28, 42, 18, 500, INK3, 'right');
  [['推荐不准', .9], ['价格对不上', .7], ['找不到入口', .5], ['加载慢', .35]].forEach(([s, v], k) => {
    const y = 96 + k * 82, on = clamp(n - k);
    TX(x, s, 28, y + 14, 22, 600, on ? INK : INK3);
    x.fillStyle = 'rgba(29,27,25,.07)'; rr(x, 190, y, W - 230, 26, 13); x.fill();
    if (on > 0) { x.fillStyle = '#c4614a'; rr(x, 190, y, Math.max(26, (W - 230) * v * eOut(on)), 26, 13); x.fill(); }
  });
}
function drawPhone(x, W, H, t, k, wait) {
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  TX(x, k ? 'iOS' : '安卓', 20, 36, 22, 700); TX(x, '用例', W - 20, 36, 18, 500, INK3, 'right');
  for (let i = 0; i < 7; i++) {
    const y = 80 + i * 72, done = t * 7.5 - i - k * .4;
    x.fillStyle = 'rgba(29,27,25,.06)'; rr(x, 16, y, W - 32, 56, 10); x.fill();
    x.fillStyle = 'rgba(29,27,25,.2)'; rr(x, 30, y + 22, (W - 120) * (.5 + (i % 3) * .15), 12, 6); x.fill();
    if (done > 1) { const bad = k === 1 && i === 4; x.fillStyle = bad ? BAD : OK; x.beginPath(); x.arc(W - 44, y + 28, 15, 0, 7); x.fill(); if (bad) { x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(W - 50, y + 22); x.lineTo(W - 38, y + 34); x.moveTo(W - 38, y + 22); x.lineTo(W - 50, y + 34); x.stroke(); } else tick(x, W - 44, y + 28, 15, '#fff'); }
    else if (done > 0 && !wait) { x.strokeStyle = RUN; x.lineWidth = 4; x.beginPath(); x.arc(W - 44, y + 28, 12, t * 60, t * 60 + 2); x.stroke(); }
  }
}
function drawAsk(x, W, H, ans) {
  x.fillStyle = ans ? OK : YE; rr(x, 6, 6, W - 12, H - 30, 26); x.fill();
  x.beginPath(); x.moveTo(W / 2 - 18, H - 26); x.lineTo(W / 2, H - 4); x.lineTo(W / 2 + 18, H - 26); x.fill();
  TX(x, ans ? '已拍板：两台够 ✓' : '要你定：2 台机型够吗？', W / 2, (H - 24) / 2 + 3, 26, 700, ans ? '#fff' : INK, 'center');
}
function drawCompare(x, W, H, t) {
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  TX(x, '对比表', 26, 38, 28, 700);
  const cols = ['我们', 'A 家', 'B 家', 'C 家'], rows = ['比价', '历史价', '推荐', '提醒'];
  const cw = (W - 150) / 4;
  cols.forEach((c, i) => TX(x, c, 150 + cw * i + cw / 2, 84, 20, 600, INK2, 'center'));
  rows.forEach((r, j) => {
    const y = 128 + j * 66; TX(x, r, 26, y, 21, 600);
    cols.forEach((c, i) => { const on = clamp(t * 16 - (i * 4 + j)); if (!on) return; const v = (i * 7 + j * 3) % 4; x.globalAlpha = on;
      if (i === 0 || v > 1) { x.fillStyle = i === 0 ? OK : 'rgba(63,174,106,.55)'; x.beginPath(); x.arc(150 + cw * i + cw / 2, y, 14, 0, 7); x.fill(); tick(x, 150 + cw * i + cw / 2, y, 14, '#fff'); }
      else { x.fillStyle = 'rgba(29,27,25,.15)'; rr(x, 150 + cw * i + cw / 2 - 16, y - 3, 32, 6, 3); x.fill(); }
      x.globalAlpha = 1; });
  });
}
function drawTag(x, W, H, ok, txt) {
  x.fillStyle = ok ? OK : BAD; rr(x, 8, 14, W - 16, H - 28, (H - 28) / 2); x.fill();
  TX(x, txt, W / 2, H / 2 + 1, 40, 700, '#fff', 'center');
}

/* ---------------- 左下角：PM 工作台（画中画，和小镇同步） ---------------- */
// 11-17 去掉左下角工作台画中画
let wbKey = '';
function wbCard(x, X, Y, W, title, sub, state, a, t, subCol = INK2) {
  x.save(); x.globalAlpha = a;
  x.fillStyle = '#fff'; rr(x, X, Y, W, 56, 12); x.fill();
  x.strokeStyle = state === 'wait' ? YE : 'rgba(29,27,25,.08)'; x.lineWidth = state === 'wait' ? 3 : 1.5; x.stroke();
  TX(x, title, X + 14, Y + 20, 19, 600);
  TX(x, sub, X + 14, Y + 41, 15, 500, subCol);
  const cx = X + W - 22, cy = Y + 28;
  if (state === 'ok') { x.fillStyle = OK; x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fill(); tick(x, cx, cy, 11, '#fff'); }
  if (state === 'run') { x.strokeStyle = 'rgba(29,27,25,.12)'; x.lineWidth = 3.5; x.beginPath(); x.arc(cx, cy, 9, 0, 7); x.stroke(); x.strokeStyle = RUN; x.beginPath(); x.arc(cx, cy, 9, t * 5, t * 5 + 2); x.stroke(); }
  x.restore();
}
function drawWB(x, W, H, t) {
  x.clearRect(0, 0, W, H);
  x.fillStyle = '#f6f4f0'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#4b44d6'; rr(x, 22, 20, 40, 40, 10); x.fill(); TX(x, 'P', 42, 41, 23, 800, '#fff', 'center');
  TX(x, 'PM 工作台', 74, 41, 23, 700);
  const view2 = t >= 21.9;
  const L = 22, R = W - 22;
  if (!view2) {
    TX(x, 'Claude 的活', R, 41, 18, 600, INK2, 'right');
    // 派活输入框
    const ib = 74;
    x.fillStyle = '#fff'; rr(x, L, ib, R - L, 50, 12); x.fill(); x.strokeStyle = 'rgba(75,68,214,.35)'; x.lineWidth = 2; x.stroke();
    const n = Math.floor(TYPE.length * p(t, 4.1, 6.1)), sent = t >= T_SEND;
    if (!sent) { const s = n ? TYPE.slice(0, n) : '让 Claude 做什么？回车派出'; const tw = TX(x, s, L + 16, ib + 25, 17, 500, n ? INK : INK3); if (n && n < TYPE.length && Math.floor(t * 3) % 2) { x.fillStyle = INK; x.fillRect(L + 16 + tw + 3, ib + 13, 2, 24); } }
    else TX(x, '让 Claude 做什么？回车派出', L + 16, ib + 25, 17, 500, INK3);
    const press = bell(t, T_SEND - .25, T_SEND + .15);
    x.fillStyle = `rgb(${75 - press * 25},${68 - press * 25},${214 - press * 40})`; rr(x, R - 86, ib + 8, 78, 34, 9); x.fill(); TX(x, '派出 ↵', R - 47, ib + 25, 16, 600, '#fff', 'center');
    // 三栏
    const top = 140, cw = (R - L - 24) / 3;
    const cols = [['等我回', WAIT], ['在做', RUN], ['已交付', OK]];
    const st = TASKS.map((_, i) => {
      const inT = T_SEND + .2 + i * .14;
      if (t < inT) return null;
      if (i === 3 && t >= WAIT3[0] && t < WAIT3[1]) return { c: 0, a: eOut(p(t, WAIT3[0], WAIT3[0] + .4)) };
      if (t >= DONE_AT[i]) return { c: 2, a: eOut(p(t, DONE_AT[i], DONE_AT[i] + .4)) };
      return { c: 1, a: eOut(p(t, inT, inT + .35)) };
    });
    cols.forEach(([k, col], c) => {
      const X = L + c * (cw + 12);
      x.fillStyle = 'rgba(29,27,25,.04)'; rr(x, X, top, cw, H - top - 16, 14); x.fill();
      x.fillStyle = col; x.beginPath(); x.arc(X + 20, top + 24, 6, 0, 7); x.fill();
      const cnt = st.filter((s) => s && s.c === c).length;
      const kw = TX(x, k, X + 34, top + 24, 18, 700); TX(x, String(cnt), X + 34 + kw + 10, top + 25, 16, 600, INK3);
      let y = top + 46;
      st.forEach((s, i) => {
        if (!s || s.c !== c) return;
        let sub = '已交付 · 1 份产出', state = 'ok', sc = INK2;
        if (c === 0) { sub = '要你定：2 台机型够吗？'; state = 'wait'; sc = WAIT; }
        if (c === 1) {
          state = 'run'; const zs = zstate(i, t);
          sub = zs.s === '打回重写' || zs.s.startsWith('重写') ? '打回重写 · 第 2 轮' : zs.s === '自查中' ? '自查中' : zs.s === '自查通过' ? '自查通过 · 回传中' : zs.s === '收到任务' ? '开工卡 → 执行' : '执行中 ' + zs.s;
          if (sub.startsWith('打回')) sc = BAD;
        }
        wbCard(x, X + 8, y - (1 - s.a) * 18, cw - 16, TASKS[i], sub, state, s.a, t, sc);
        y += 62;
      });
    });
    // 等我回：选项 + 光标点推荐
    if (t >= 17.2 && t < 19.2) {
      const X = L + 8, y0 = top + 46 + 64, w = cw - 16, a = eOut(p(t, 17.2, 17.5)) * (1 - p(t, 18.95, 19.2));
      x.save(); x.globalAlpha = a;
      ['A 两台够（推荐）', 'B 再加一台'].forEach((s, k) => { const on = k === 0 && t >= 18.75; x.fillStyle = on ? YE : '#fff'; rr(x, X, y0 + k * 46, w, 38, 10); x.fill(); x.strokeStyle = 'rgba(29,27,25,.14)'; x.lineWidth = 1.5; x.stroke(); TX(x, s, X + 14, y0 + k * 46 + 20, 16, k === 0 ? 650 : 500); });
      const cu = eInOut(p(t, 17.6, 18.55));
      cursorIcon(x, lerp(X + w + 120, X + w * .62, cu), lerp(y0 + 150, y0 + 22, cu), 1.6, bell(t, 18.55, 18.85));
      x.restore();
    }
  } else {
    const a = eOut(p(t, 21.9, 22.4));
    x.save(); x.globalAlpha = a;
    TX(x, '本周工作进展', R, 41, 18, 600, INK2, 'right');
    const top = 80, cw = (R - L - 24) / 3;
    const done = Math.round(lerp(12, 17, eInOut(p(t, 22.5, 23.9))));
    [['我在推', INK, 2], ['等别人', '#d08a2a', 3], ['本周已完成', OK, done]].forEach(([k, col, n], c) => {
      const X = L + c * (cw + 12);
      x.fillStyle = 'rgba(29,27,25,.04)'; rr(x, X, top, cw, H - top - 16, 14); x.fill();
      x.fillStyle = col; x.beginPath(); x.arc(X + 20, top + 24, 6, 0, 7); x.fill();
      const kw = TX(x, k, X + 34, top + 24, 18, 700); TX(x, String(n), X + 34 + kw + 10, top + 25, c === 2 ? 20 : 16, c === 2 ? 800 : 600, c === 2 ? OK : INK3);
      const items = [
        [['首页改版方案', '方案 · 本周出初稿'], ['会员权益梳理', '方案 · 和运营对齐']],
        [['比价展示优化', '等开发'], ['埋点补齐', '等开发'], ['新版文案', '等设计']],
        TASKS.map((s) => [s, '已交付']),
      ][c];
      items.forEach(([tt, ss], k2) => wbCard(x, X + 8, top + 46 + k2 * 62, cw - 16, tt, ss, c === 2 ? 'ok' : '', c === 2 ? 1 - .1 * k2 : 1, t));
    });
    x.restore();
  }
}

/* ---------------- 小镇镜头：一个全局机位，只做很慢的推拉和漂移 ---------------- */
const MK = [
  [O_IN, V(.35, 2.6, 4.7), V(0, .35, .7), 34],
  [6.6, V(.25, 2.45, 4.45), V(0, .35, .7), 34],
  [9.6, V(.25, 5.5, 6.9), V(0, 0, -1.45), 33],
  [O_OUT, V(-.12, 5.4, 6.8), V(-.04, 0, -1.45), 33],
];
function miniCam(t) {
  let i = 0; while (i < MK.length - 1 && t >= MK[i + 1][0]) i++;
  const a = MK[i], b = MK[Math.min(i + 1, MK.length - 1)];
  const u = b === a ? 0 : (i === MK.length - 2 ? p(t, a[0], b[0]) : eInOut(p(t, a[0], b[0])));
  mcam.position.copy(a[1]).lerp(b[1], u);
  mcam.lookAt(a[2].clone().lerp(b[2], u));
  const f = lerp(a[3], b[3], u); if (mcam.fov !== f) { mcam.fov = f; mcam.updateProjectionMatrix(); }
  // 移轴焦点：近景时对准工作台，全景时对准小镇中部
  tilt.uniforms.fy.value = lerp(.46, .54, eInOut(p(t, 6.6, 9.6)));
  tilt.uniforms.band.value = lerp(.13, .26, eInOut(p(t, 6.6, 9.6)));
}

/* ---------------- 小镇每帧 ---------------- */
const tmp = new THREE.Vector3();
function arc(a, b, q, h) { return tmp.copy(a).lerp(b, q).setY(lerp(a.y, b.y, q) + Math.sin(q * Math.PI) * h); }
function updateMini(t) {
  const tc = lerp(O0, O1, p(t, T_IN, T_OUT));   // 新时间 → v8 小镇时间
  miniCam(tc);
  // 她在打字 / 派出时的光环
  me.position.y = -.02 + Math.abs(Math.sin(tc * 14)) * .008 * (tc > 4 && tc < 6.3 ? 1 : 0);
  const pq = p(tc, T_SEND, T_SEND + 1.3); pulse.scale.setScalar(1 + eOut(pq) * 3.2); pulse.material.opacity = pq > 0 && pq < 1 ? (1 - pq) * .8 : 0;
  ZONES.forEach((z, i) => {
    // 派活：包裹同时飞出
    const q = p(tc, T_SEND + .15 + i * .08, ZW - .2 + i * .04);
    const pc = parcels[i]; pc.visible = q > 0 && q < 1;
    if (pc.visible) { pc.position.copy(arc(HUB.clone().setY(.3), z.c.clone().setY(.3), eInOut(q), 1.0)); pc.rotation.y = q * 5; }
    // 小人：干活时快速点头，等我回 / 交付后放慢
    const st = zstate(i, tc), busy = tc >= ZW && st.col === RUN ? 1 : st.s === '打回重写' || st.s.startsWith('重写') ? 1 : .25;
    z.bots.forEach((b, k) => { b.position.y = .07 + Math.abs(Math.sin(tc * (5 + busy * 6) + k * 1.3 + i)) * .035 * busy; b.rotation.y = Math.sin(tc * 1.1 + i * 2 + k) * .7; });
    { const L = loopAt(i, tc); z.T.draw(st.s + (L ? L.st + '|' + L.round + '|' + Math.round(L.u * 40) + L.fail + L.pass : ''), (x, W2, H2) => drawLoopLabel(x, W2, H2, z, st, L, i)); }
    const pop = 1;
    z.lab.material.opacity = pop;
  });
  // 0 方案区
  { const z = ZONES[0], q = prog(0, tc), red = tc >= 12.4 && tc < 12.9;
    z.stack.forEach((s, k) => (s.visible = k < 1 + Math.floor(q * 6.99)));
    z.sheet.draw('s' + Math.round(q * 30) + red, (x, W2, H2) => drawSheet(x, W2, H2, q, 'PRD', 7, red)); }
  // 1 数据区
  { const z = ZONES[1], q = prog(1, tc);
    z.scr.draw('d' + Math.round(q * 40), (x, W2, H2) => drawData(x, W2, H2, q));
    const fq = p(tc, TRIP[1] - .3, TRIP[1] + 1.4); z.plane.visible = fq > 0 && fq < 1;
    if (z.plane.visible) { const st = z.c.clone().add(V(0, 1.1, 0)), en = HUB.clone().add(V(0, .5, 0)); z.plane.position.copy(arc(st, en, eInOut(fq), .5)); z.plane.lookAt(en); z.plane.rotateX(Math.PI / 2); } }
  // 2 反馈区：干活期间信封源源不断飞进邮筒
  { const z = ZONES[2], base = z.mbox.localToWorld(V(0, .3, 0)), working = tc >= ZW && tc < TRIP[2];
    z.env.forEach((e, k) => { const ph = ((tc - ZW) * .8 + k / z.env.length) % 1; e.visible = working && ph > .02 && ph < .98;
      if (e.visible) { const ang = k * 2.4 + 1, st = base.clone().add(V(Math.cos(ang) * 1.2, .9 + (k % 3) * .25, Math.sin(ang) * .9 - .3)); e.position.copy(st).lerp(base, eInOut(ph)); e.position.y += Math.sin(ph * Math.PI) * .3; e.rotation.set(ph * 3, k, ph * 2); } });
    const n = prog(2, tc) * 4.2;
    z.board.draw('f' + Math.round(n * 12), (x, W2, H2) => drawFeedback(x, W2, H2, n)); }
  // 3 测试区
  { const z = ZONES[3], q = prog(3, tc) * .95, wait = tc >= WAIT3[0] && tc < WAIT3[1];
    z.ph.forEach((s) => s.draw('p' + Math.round(q * 50) + wait + (wait ? '' : Math.round(tc * 8)), (x, W2, H2) => drawPhone(x, W2, H2, q, s.k, wait)));
    const aq = eBack(p(tc, WAIT3[0], WAIT3[0] + .5)) * (1 - p(tc, WAIT3[1] + .9, WAIT3[1] + 1.2));
    z.ask.mesh.visible = aq > .01; z.ask.mesh.scale.setScalar(Math.max(.01, aq)); z.ask.mesh.position.y = 1.02 + Math.sin(tc * 3) * .02;
    const ans = tc >= WAIT3[1]; z.ask.draw('a' + ans, (x, W2, H2) => drawAsk(x, W2, H2, ans)); }
  // 4 竞品区：放大镜逐家来回看，表格随进度填满
  { const z = ZONES[4], q = prog(4, tc), working = tc >= ZW && tc < TRIP[4];
    const cyc = working ? ((tc - ZW) / 1.5) % 3 : 1, k = Math.floor(cyc), f = cyc % 1;
    const a = z.shops[k].getWorldPosition(new THREE.Vector3()), b = z.shops[(k + 1) % 3].getWorldPosition(new THREE.Vector3());
    z.mag.position.copy(a.lerp(b, eInOut(clamp((f - .6) / .4)))).add(V(0, .5 + Math.sin(tc * 3) * .03, .1));
    z.mag.visible = tc >= ZW; z.mag.lookAt(mcam.position);
    z.tab.draw('c' + Math.round(q * 40), (x, W2, H2) => drawCompare(x, W2, H2, q)); }
  // 回传：自查过线后，一个小包裹沿弧线飞回她的工作台（门灯变绿 = 已自查）。11-17 去掉计数牌 / 绿圈 / 堆叠，保持轻
  ZONES.forEach((z, i) => {
    const d = docs[i], T0 = TRIP[i], q = p(tc, T0, DONE_AT[i]);
    d.visible = q > 0 && q < 1;
    if (d.visible) { d.position.copy(arc(z.c.clone().setY(.3), HUB.clone().add(V(0, .32, -.05)), eInOut(q), .7)); d.rotation.y = q * 3; d.scale.setScalar(.75 * (1 - p(q, .85, 1) * .6)); }
    const light = tc >= T0 - .3 && tc < T0 + 4;
    z.gateL.color.setHex(light ? 0x3fae6a : 0x8c8c8c); z.gateL.emissive.setHex(light ? 0x2a8a4a : 0x000000); z.gateL.emissiveIntensity = light ? 1.8 : 0;
  });
  // 收尾：傍晚，窗灯路灯亮起
  const dusk = eInOut(p(tc, 17.6, 19.4)) * .35;
  wins.forEach((m) => (m.emissiveIntensity = dusk * 2.2));
  msun.intensity = lerp(2.2, 1.15, dusk); msun.color.setHex(0xffe6c0).lerp(new THREE.Color(0xffa860), dusk);
  hemi.intensity = lerp(.95, .5, dusk);
  mini.background.copy(HAZE).lerp(HAZE2, dusk); mini.fog.color.copy(mini.background);
  mbloom.strength = .2 + dusk * .25;
  // 工作台画中画
  if (miniTyping) miniTyping.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(tmpQ.setFromEuler(new THREE.Euler(Math.max(0, Math.sin(tc * 9 + i * 2.1)) * (tc > 3.9 && tc < 6.6 ? .09 : .03), 0, 0))));
}

/* ---------------- 办公室镜头（复用 v6） ---------------- */
scene.updateMatrixWorld(true);
const scrP = screenMesh.getWorldPosition(new THREE.Vector3());
const scrN = new THREE.Vector3(0, 0, 1).applyQuaternion(screenMesh.getWorldQuaternion(new THREE.Quaternion()));
const WIDE = { p: new THREE.Vector3(7.4, 6.6, 7.4), l: new THREE.Vector3(-.05, 1.0, -.05), f: 26.5 };   // 11-17 和封面同一个正的等距视角
const CLOSE_FOV = 34;
function closeShot() {
  const th = Math.tan(THREE.MathUtils.degToRad(CLOSE_FOV / 2)), asp = innerWidth / innerHeight;
  const d = Math.max(SCR_H / (2 * th * .9), SCR_W / (2 * th * asp * .9));
  return { p: scrP.clone().addScaledVector(scrN, d), l: scrP.clone(), f: CLOSE_FOV, d };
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

/* ---------------- 每帧 ---------------- */
const tmpQ = new THREE.Quaternion();
let miniTyping = null;
const MS = .29;                       // 小镇里的人 = 办公室人物 × 0.29（按桌面高度换算）
async function loadMiniPerson() {
  const g = (await loader.loadAsync('./models/Casual.glb')).scene;
  const P = .9 * MS; g.scale.setScalar(P);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const mn = o.material?.name;
    if (mn === 'White') o.material = MM(0xf2d27a, { roughness: .9 }); else if (mn?.startsWith('Hair')) o.material = MM(0x15110e, { roughness: .55 }); else if (mn === 'Orange') o.material = MM(0x2f3a4f, { roughness: .85 }); } });
  const root = new THREE.Group(); root.add(g); root.rotation.y = Math.PI; mini.add(root);
  const B = {}; g.traverse(o => { if (o.isBone) B[o.name] = o; });
  const floor = .12, deskZ = HUB.z - .05;
  root.position.set(HUB.x, floor + (.5 - .9) * MS, deskZ + .8 * MS + .02 * MS); root.updateMatrixWorld(true);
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
  miniTyping = ['HandL', 'HandR'].map(n => ({ b: B[n], q: B[n].quaternion.clone() }));
  // 小椅子
  const ch = grp([HUB.x, floor, deskZ + .8 * MS + .03]);
  mm(RBox(.13, .018, .12, .006), MM(0x3a3e46, { roughness: .9 }), [0, .5 * MS - .02, 0], ch);
  mm(new THREE.CylinderGeometry(.008, .008, .5 * MS - .03, 8), MM(0x2a2d33), [0, (.5 * MS - .03) / 2, 0], ch);
  mm(RBox(.12, .1, .016, .006), MM(0x3a3e46, { roughness: .9 }), [0, .5 * MS + .05, .065], ch);
}
/* ---------------- 电脑屏幕：派活 / 交付确认（画在 1920×1200 的屏幕贴图上） ---------------- */
screenMesh.material.map = scrTex; screenMesh.material.color.setScalar(.9); screenMesh.material.needsUpdate = true;
const miniScr = mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false, depthWrite: false }), [0, .114, .001], lid, false);
miniScr.visible = false;
const COVER_CAM = { p: V(7.4, 6.6, 7.4), l: V(-.05, 1.0, -.05), f: 26.5 };   // 封面：等距视角，墙角居中、竖线垂直
const TYPE_L = [
  '帮我做下面 5 件事：',
  '1. 竞品分析：对比主流 AI 购物助手的比价能力',
  '2. 首屏改版 PRD：写出初稿，按 PRD 规范自查',
  '3. 比价转化：拆点击到下单的漏斗，找最大漏损',
  '4. Agent 评测：回放线上对话跑评测集，归类 badcase',
  '5. 真机验收：新版本 iOS、安卓按用例跑一遍',
  '做完先自查，结论发我确认。',
];
const TYPE_N = TYPE_L.reduce((a, l) => a + l.length, 0);
const LINE_Z = [null, 4, 0, 1, 2, 3, null];   // 第几行 → 派到哪个区（ZONES 下标）
const DELIV = [
  [4, '竞品都没做跨平台中立比价，可作差异点', '已完成 ✓'],
  [0, '首屏改版 PRD 初稿完成，第 2 轮自查过线', '已完成 ✓'],
  [1, '最大漏损：比价后回原店下单，约占 25%', '已完成 ✓'],
  [2, '新增 badcase 已归类，价格类问题最多', '已完成 ✓'],
  [3, '用例全部跑完，2 个问题已截图建单', '已完成 ✓'],
];
let uiKey = '';
function uiBtn(x, X, Y, W, H, label, done, press) {
  x.save(); x.translate(X + W / 2, Y + H / 2); x.scale(1 - press * .05, 1 - press * .05);
  x.fillStyle = done ? OK : YE; rr(x, -W / 2, -H / 2, W, H, H / 2); x.fill();
  TX(x, label, 0, 2, 44, 800, done ? '#fff' : INK, 'center'); x.restore();
}
function uiHead(x, title, sub, subCol) {
  x.fillStyle = YE; x.beginPath(); x.arc(160, 178, 40, 0, 7); x.fill();
  TX(x, 'AI', 160, 180, 34, 800, INK, 'center');
  if (!sub) return TX(x, title, 228, 180, 50, 800);
  TX(x, title, 228, 160, 50, 800);
  x.fillStyle = subCol; x.beginPath(); x.arc(238, 214, 8, 0, 7); x.fill();
  TX(x, sub, 256, 214, 28, 600, INK2);
}
function drawUI(t) {
  const deliver = t >= T_OUT;
  const nRaw = deliver ? 0 : Math.floor(p(t, TY[0], TY[1]) * TYPE_N);
  const n = nRaw >= TYPE_N ? TYPE_N : Math.floor(nRaw / 5) * 5;          // 语音识别：一小段一小段出字
  const nGrey = Math.min(TYPE_N, nRaw >= TYPE_N ? TYPE_N : n + 5);       // 正在识别的那几个字先灰着
  const listen = !deliver && t >= TY[0] - .4 && t < TY[1] + .3;
  const wave = listen ? Math.floor(t * 14) : -1;
  const curA = deliver ? p(t, CONF - .75, CONF - .1) : p(t, SEND - .75, SEND - .1);
  const press = deliver ? bell(t, CONF - .1, CONF + .15) : bell(t, SEND - .1, SEND + .15);
  const done = deliver ? t >= CONF : t >= SEND;
  const rows = deliver ? DELIV.map((_, k) => eOut(p(t, T_OUT + 1.0 + k * .25, T_OUT + 1.4 + k * .25))) : [];
  const blink = Math.floor(t * 2.4) % 2;
  const key = [deliver, n, nGrey, wave, Math.round(curA * 30), Math.round(press * 10), done, rows.map((r) => Math.round(r * 20)).join(), blink].join('|');
  if (key === uiKey) return; uiKey = key;
  const x = sx, W = SW, H = SH;
  x.fillStyle = '#f5f2ec'; x.fillRect(0, 0, W, H);
  // 窗口顶栏
  x.fillStyle = '#ebe6dd'; x.fillRect(0, 0, W, 84);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.arc(48 + k * 38, 42, 12, 0, 7); x.fill(); });
  TX(x, 'PM 工作台', W / 2, 44, 30, 600, INK2, 'center');
  if (!deliver) {
    uiHead(x, '给 Claude 派活', done ? '5 项已派出，各区开工中' : '', OK);
    x.fillStyle = 'rgba(40,30,20,.06)'; rr(x, 120, 276, W - 240, 700, 40); x.fill();
    x.fillStyle = '#fff'; rr(x, 120, 266, W - 240, 700, 40); x.fill();
    let left = n, leftG = nGrey;
    TYPE_L.forEach((l, k) => {
      const y = 350 + k * 88, sh = l.slice(0, Math.max(0, left)), shG = l.slice(0, Math.max(0, leftG)); left -= l.length; leftG -= l.length;
      if (!shG) return;
      const w = sh ? TX(x, sh, 180, y, 46, k === 0 ? 800 : 500, k === 6 ? INK2 : INK) : 0;
      if (shG.length > sh.length) TX(x, shG.slice(sh.length), 180 + w, y, 46, k === 0 ? 800 : 500, 'rgba(29,27,25,.3)');
      const zi = LINE_Z[k];
      if (zi != null && sh.length === l.length) {
        const z = ZONES[zi], tw = 184, tx = W - 180 - tw;
        x.fillStyle = 'rgba(29,27,25,.05)'; rr(x, tx, y - 28, tw, 56, 28); x.fill();
        x.fillStyle = z.accCss; x.beginPath(); x.arc(tx + 34, y, 10, 0, 7); x.fill();
        TX(x, '→ ' + z.k, tx + 56, y + 1, 30, 700, INK2);
      }
    });
    // 语音输入条：麦克风 + 声波（说完变成「已识别」）
    if (listen) {
      x.fillStyle = 'rgba(212,85,58,.1)'; rr(x, 120, 1012, 560, 100, 50); x.fill();
      const pr = .5 + .5 * Math.sin(t * 6);
      x.fillStyle = `rgba(212,85,58,${.18 + pr * .2})`; x.beginPath(); x.arc(172, 1062, 34 + pr * 6, 0, 7); x.fill();
      x.fillStyle = BAD; x.beginPath(); x.arc(172, 1062, 28, 0, 7); x.fill();
      x.fillStyle = '#fff'; rr(x, 164, 1042, 16, 28, 8); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 3.5; x.lineCap = 'round'; x.beginPath(); x.arc(172, 1060, 14, .15, Math.PI - .15); x.stroke();
      x.beginPath(); x.moveTo(172, 1074); x.lineTo(172, 1082); x.stroke();
      TX(x, '语音输入中', 222, 1063, 34, 700, BAD);
      for (let b = 0; b < 16; b++) { const h = 12 + Math.abs(Math.sin(wave * .9 + b * 1.7) * Math.sin(wave * .37 + b * .6)) * 52; x.fillStyle = BAD; rr(x, 420 + b * 15, 1062 - h / 2, 8, h, 4); x.fill(); }
    } else TX(x, done ? '' : '已识别 5 项任务，会自动分到 5 个工作区', 150, 1060, 30, 500, INK3);
    uiBtn(x, 1400, 1010, 400, 104, done ? '已派出 5 项 ✓' : '一键发送  ➤', done, press);
    if (curA > 0 && !done || press > .01) cursorIcon(x, lerp(1260, 1640, eInOut(curA)), lerp(820, 1072, eInOut(curA)), 4, press);
  } else {
    uiHead(x, '任务完成，等你确认', done ? '已确认，结论已归档' : '5 项都已自查通过', OK);
    DELIV.forEach(([zi, txt, badge], k) => {
      const a = rows[k]; if (a <= 0) return;
      const z = ZONES[zi], y = 268 + k * 136;
      x.save(); x.globalAlpha = a; x.translate(0, (1 - a) * 30);
      x.fillStyle = '#fff'; rr(x, 120, y, W - 240, 116, 30); x.fill();
      x.fillStyle = z.accCss; x.beginPath(); x.arc(178, y + 58, 12, 0, 7); x.fill();
      TX(x, z.k, 206, y + 59, 40, 800);
      TX(x, txt, 420, y + 59, 38, 500, 'rgba(29,27,25,.8)');
      x.fillStyle = 'rgba(63,174,106,.13)'; rr(x, W - 380, y + 30, 200, 56, 28); x.fill();
      TX(x, badge, W - 280, y + 59, 30, 700, OK, 'center');
      x.restore();
    });
    TX(x, '每项都附自查记录，有问题可以单独打回', 150, 1060, 30, 500, INK3);
    uiBtn(x, 1400, 1010, 400, 104, done ? '已确认 ✓' : '全部确认', done, press);
    if (curA > 0 && !done || press > .01) cursorIcon(x, lerp(1180, 1640, eInOut(curA)), lerp(760, 1072, eInOut(curA)), 4, press);
  }
  scrTex.needsUpdate = true;
}
function renderAt(t) {
  t = clamp(t, 0, DUR);
  const inMini = t >= T_IN && t < T_OUT;
  const dip = Math.max(p(t, T_IN - .3, T_IN) * (1 - p(t, T_IN, T_IN + .45)), p(t, T_OUT - .3, T_OUT) * (1 - p(t, T_OUT, T_OUT + .45)));
  $('flash').style.opacity = (dip * .35).toFixed(3);
  if (inMini) {
    updateMini(t);
    gl.toneMapping = THREE.NeutralToneMapping;   // 11-17 小镇用保白色的色调映射，白牌子不再发灰
    mcomp.render();
    copyPass.uniforms.tSrc.value = mcomp.readBuffer.texture;
    qcomp.render();
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    return renderOverlay(t);
  }
  drawUI(COVER ? 7.6 : t);
  const mix = COVER ? 0 : t < T_IN ? eInOut(p(t, MIX_IN[0], MIX_IN[1])) : 1 - eInOut(p(t, MIX_OUT[0], MIX_OUT[1]));
  miniScr.visible = mix > .001;
  if (miniScr.visible) {
    updateMini(t);
    gl.toneMapping = THREE.NeutralToneMapping; mcomp.render(); gl.toneMapping = THREE.ACESFilmicToneMapping;
    const mt = mcomp.readBuffer.texture; screenCrop(mt);
    if (miniScr.material.map !== mt) { miniScr.material.map = mt; miniScr.material.needsUpdate = true; }
    miniScr.material.opacity = mix;
  }
  let u, k = 1;
  if (t < T_IN) { u = t <= CAM_IN[0] ? 0 : eInOut(p(t, CAM_IN[0], CAM_IN[1])); k = lerp(1, .97, p(t, CAM_IN[1], ZOOM_IN[0])) * lerp(1, .8, eInOut(p(t, ZOOM_IN[0], ZOOM_IN[1]))); }
  else { u = 1 - eInOut(p(t, CAM_OUT[0], CAM_OUT[1])); k = lerp(.8, 1, eInOut(p(t, ZOOM_OUT[0], ZOOM_OUT[1]))); }
  const c3 = cam3(u);
  if (u > .999) c3.pos = scrP.clone().addScaledVector(scrN, path.C.d * k);
  if (COVER) { c3.pos = COVER_CAM.p; c3.look = COVER_CAM.l; c3.fov = COVER_CAM.f; u = 0; }
  camera.position.copy(c3.pos); camera.lookAt(c3.look);
  if (camera.fov !== c3.fov) { camera.fov = c3.fov; camera.updateProjectionMatrix(); }
  if (person) person.visible = u < .55;
  bloom.strength = .55 * (1 - u); vignette.uniforms.amt.value = .5 * (1 - u) + .25 * u;
  if (typing) typing.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(tmpQ.setFromEuler(new THREE.Euler(Math.max(0, Math.sin(t * 9 + i * 2.1)) * .06, 0, 0))));
  minH.rotation.z = -t * 1.2; hourH.rotation.z = -t * .1;
  steam.forEach((s, i) => { const k = (t * .35 + i / 3) % 1; s.position.y = DESK_Y + .12 + k * .12; s.position.x = DESK_X + .46 + Math.sin(k * 6 + i) * .01; s.material.opacity = .22 * Math.sin(k * Math.PI); s.scale.setScalar(.6 + k); });
  phones.forEach((ph, i) => ph.material.color.setHSL(.55, .5, .35 + Math.max(0, Math.sin(t * 2 + i * 1.7)) * .25));
  updateDust(t); dust.visible = u < .85 && !COVER;
  composer.render();
  renderOverlay(t);
}

function renderOverlay(t) {
  const f = eOut(p(t, F0, F0 + .8));
  $('final').style.opacity = f;
  $('final').style.transform = `translateY(${(1 - f) * 20}px)`;
  $('final').style.setProperty('--hl', eOut(p(t, F0 + .7, F0 + 1.4)) * 100 + '%');
  [...$('final').querySelectorAll('.rules span')].forEach((r, k) => { const q = eBack(p(t, F0 + 1.0 + k * .15, F0 + 1.4 + k * .15)); r.style.opacity = p(t, F0 + 1.0 + k * .15, F0 + 1.15 + k * .15); r.style.transform = `scale(${.7 + .3 * q})`; });
  $('final').querySelector('p').style.opacity = p(t, F0 + 1.5, F0 + 2.0);
  const R = SUBS.find(([a, b]) => t >= a - .3 && t < b + .3);
  if (R) { $('ruleN').textContent = R[2]; $('ruleS').textContent = R[3]; }
  const ro = R ? p(t, R[0] - .3, R[0]) * (1 - p(t, R[1], R[1] + .3)) : 0, rq = R ? eBack(p(t, R[0] - .3, R[0] + .1)) : 0;
  $('rule').style.opacity = ro;
  $('rule').style.transform = `translateX(-50%) translateY(${(1 - rq) * -14}px) scale(${.9 + .1 * rq})`;
  let k = CH.findIndex(([a, b]) => t >= a && t < b); if (k < 0) k = CH.length - 1;
  $('capN').textContent = '0' + (k + 1);
  $('capT').textContent = CH[k][2];
  const io = p(t, T_IN, T_IN + .4) * (1 - p(t, T_OUT - .4, T_OUT));
  $('cap').style.opacity = io.toFixed(3);
}

/* ---------------- 播放控制 ---------------- */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let TT = Q.has('t') ? +Q.get('t') : 0;
let playing = !Q.has('t') && !reduced, visible = true, last = performance.now();
if (reduced && !Q.has('t')) TT = 16;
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
renderAt(Math.min(TT, DUR));
await loadModels();
await loadMiniPerson();
scene.traverse((o) => { if (o.isBone && o.name === 'Head') head = o.getWorldPosition(new THREE.Vector3()); });
buildPath();
renderAt(Math.min(TT, DUR));
document.title = 'ready';
requestAnimationFrame(loop);
