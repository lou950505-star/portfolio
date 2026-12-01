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



/* ---------------- 办公室静态屏幕：电视、手机、笔记本 ---------------- */

/* =====================================================================
   v7 短片「微缩景观」（11-16）
   傍晚办公室广角 → 推近笔记本屏幕（屏幕里就是微缩小镇）→ 切进小镇：
   中央控制台（工作台）派活 → 包裹沿路送到 5 个区（方案 / 数据 / 反馈 / 测试 / 竞品）→ 各区开工
   → 成果沿路送回、过自查门（PRD 打回一次）→ 工作台卡片进「已交付」、等我回拍板 → 本周进展
   → 拉出屏幕回办公室广角落版。数据全部示意。renderAt(t) 只依赖 t。
   ===================================================================== */
const DUR = 61.5, GAP = 1.2;
const T_IN = 4.0, T_OUT = 55.4;            // 办公室 → 小镇 / 小镇 → 办公室
const CAM_IN = [0.4, 3.75], CAM_OUT = [55.4, 58.6];
const ZT = [13.0, 18.2, 23.4, 28.6, 33.8];  // 5 个区各自的镜头开始时间（每区 5.2s）
const CH = [[0, 10.5, '派活'], [10.5, 39.0, '执行'], [39.0, 44.5, '自查'], [44.5, 50.5, '回传'], [50.5, DUR, '本周进度']];
const SUBS = [
  [5.6, 10.3, '派活', '在工作台交代一句，任务自动分到各区'],
  [ZT[0] + .3, ZT[1] - .2, '方案区', '口述需求，按我的写法出 PRD 和原型'],
  [ZT[1] + .3, ZT[2] - .2, '数据区', '看板每天自动刷新，早报推到手机'],
  [ZT[2] + .3, ZT[3] - .2, '反馈区', '各渠道的用户反馈，汇成一张问题榜'],
  [ZT[3] + .3, ZT[4] - .2, '测试区', 'Agent 操控真机跑用例，出带截图的问题文档'],
  [ZT[4] + .3, 38.8, '竞品区', '逐家实测，自动填好对比表'],
  [39.4, 44.3, '自查', '过了规则和评审才放行，不过线打回重写'],
  [44.8, 50.3, '回传', '进展都回到工作台，只在要拍板时找我'],
  [50.8, 54.8, '本周进度', '本周所有事项，一屏看完'],
];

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
const INK = '#1d1b19', INK2 = 'rgba(29,27,25,.55)', INK3 = 'rgba(29,27,25,.32)', YE = '#ffcf1f', OK = '#3fae6a', BAD = '#d4553a';
function rr(x, X, Y, W, H, r) { x.beginPath(); x.roundRect(X, Y, W, H, r); }
const TX = (x, s, X, Y, size, w = 500, col = INK, al = 'left') => { x.font = `${w} ${size}px ${UIF}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(s, X, Y); return x.measureText(s).width; };
function tick(x, cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = r * .3; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(cx - r * .45, cy); x.lineTo(cx - r * .1, cy + r * .38); x.lineTo(cx + r * .5, cy - r * .38); x.stroke(); }
function cursorIcon(x, cx, cy, s, press) {
  x.save(); x.translate(cx, cy); x.scale(s * (1 - press * .15), s * (1 - press * .15));
  x.fillStyle = '#fff'; x.strokeStyle = INK; x.lineWidth = 1.6; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(0, 0); x.lineTo(16, 9); x.lineTo(9, 11); x.lineTo(5, 18); x.closePath(); x.fill(); x.stroke(); x.restore();
}

/* ---------------- 办公室静态屏幕：电视、手机 ---------------- */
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

/* ---------------- 办公室笔记本屏幕：显示小镇画面（离屏渲染） ---------------- */
const mini = new THREE.Scene();
mini.background = new THREE.Color(0x221d19);
mini.fog = new THREE.Fog(0x221d19, 16, 30);
const mcam = new THREE.PerspectiveCamera(32, W() / H(), .05, 80);
const mcomp = new EffectComposer(gl);
mcomp.renderToScreen = false;
mcomp.addPass(new RenderPass(mini, mcam));
const mgtao = new GTAOPass(mini, mcam, W(), H());
mgtao.updateGtaoMaterial({ radius: .25, distanceExponent: 1.3, thickness: 1, scale: 1.1, samples: 12 });
mgtao.blendIntensity = .8;
// 小镇不用 AO：GTAO 会把招牌 sprite 当成实心方块压暗
const mbloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), .25, .4, 1.0);
mcomp.addPass(mbloom);
// 全屏显示：把小镇离屏结果拷到屏幕（tone mapping + sRGB 交给 OutputPass，和笔记本屏幕里那份一致）
const qcomp = new EffectComposer(gl);
const copyPass = new ShaderPass({
  uniforms: { tSrc: { value: null }, amt: { value: .35 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tSrc; uniform float amt; varying vec2 vUv; void main(){ vec4 c = texture2D(tSrc, vUv); vec2 d = vUv - .5; c.rgb *= mix(1. - amt, 1., smoothstep(.85, .2, length(d))); gl_FragColor = c; }',
});
qcomp.addPass(copyPass);
qcomp.addPass(new OutputPass());
addEventListener('resize', () => { mcam.aspect = W() / H(); mcam.updateProjectionMatrix(); mcomp.setSize(W(), H()); qcomp.setSize(W(), H()); });
screenMesh.material.map = null;
screenMesh.material.color.setScalar(.92);
screenGlow.color.set(0xffd9a8);
function screenCrop(tex) {
  // 笔记本屏幕 1.6:1，离屏画面按窗口比例 → 居中裁成 1.6:1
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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: T.t, color: 0xc8c8c8 }));
  m.position.set(...pos); m.rotation.y = rotY; parent.add(m); T.mesh = m; return T;
}
function label(text, pos, col = '#ffffff') {
  const T = new Tex(512, 160);
  T.draw('l', (x, w, h) => {
    x.font = `600 64px ${UIF}`; const tw = x.measureText(text).width + 90;
    x.fillStyle = 'rgba(0,0,0,.18)'; rr(x, (w - tw) / 2, 30, tw, 108, 54); x.fill();
    x.fillStyle = col; rr(x, (w - tw) / 2, 22, tw, 108, 54); x.fill();
    TX(x, text, w / 2, 77, 64, 600, INK, 'center');
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.t, color: 0xdddddd, fog: false, depthWrite: false, transparent: true }));
  s.scale.set(.84, .2625, 1); s.position.copy(pos); s.renderOrder = 5; mini.add(s); return s;
}

/* ---------------- 底座 + 灯光 ---------------- */
const BASE_R = 3.5;
mm(new THREE.CylinderGeometry(BASE_R + .12, BASE_R + .2, .34, 96), MM(0x6e5440, { roughness: .7 }), [0, -.2, 0], mini, false);
mm(new THREE.CylinderGeometry(BASE_R, BASE_R + .02, .08, 96), MM(0xebe2d3), [0, -.0, 0], mini, false);
// 桌面（小镇放在一张深色桌上）
mm(new THREE.PlaneGeometry(40, 40), MM(0x2c241e, { roughness: .9 }), [0, -.37, 0], mini, false).rotation.x = -Math.PI / 2;
mini.add(new THREE.HemisphereLight(0xfff1dc, 0x5a4636, .9));
const msun = new THREE.DirectionalLight(0xffe2b8, 2.1); msun.position.set(4.5, 7, 3.5); msun.target.position.set(0, 0, 0);
msun.castShadow = true; msun.shadow.mapSize.set(2048, 2048); msun.shadow.camera.left = msun.shadow.camera.bottom = -5; msun.shadow.camera.right = msun.shadow.camera.top = 5;
msun.shadow.bias = -.0004; msun.shadow.radius = 5; mini.add(msun, msun.target);
const mfill = new THREE.DirectionalLight(0xc8d4ff, .35); mfill.position.set(-5, 4, -3); mini.add(mfill);
const menv = new THREE.PMREMGenerator(gl); mini.environment = menv.fromScene(new RoomEnvironment(), .04).texture; mini.environmentIntensity = .25;

/* ---------------- 5 个区 ---------------- */
const ZR = 2.25;
const ZONES = [
  { k: '方案区', tile: 0xe3cfae, acc: 0xc98a3c },
  { k: '数据区', tile: 0xbfcddc, acc: 0x4f7fb8 },
  { k: '反馈区', tile: 0xe0c0b6, acc: 0xc4614a },
  { k: '测试区', tile: 0xbfd5c0, acc: 0x4d9a62 },
  { k: '竞品区', tile: 0xd3c6e0, acc: 0x7d63ad },
];
ZONES.forEach((z, i) => {
  const a = -Math.PI / 2 + (i / 5) * Math.PI * 2 - Math.PI / 5 * .0;
  z.a = a; z.c = V(Math.cos(a) * ZR, 0, Math.sin(a) * ZR);
  z.g = grp([z.c.x, .04, z.c.z], -a - Math.PI / 2);     // 局部 -z 指向圆心
  mm(new THREE.CylinderGeometry(.98, 1.0, .06, 64), MM(z.tile), [0, .03, 0], z.g, false);
  z.lab = label(z.k, V(z.c.x, 1.55, z.c.z));
  // 路：从中心台到区
  const len = ZR - .95 - .98, mid = (ZR + .95 - .98) / 2 + .0;
  const road = mm(new THREE.BoxGeometry(.34, .02, len + .1), MM(0xd8ccb8), [Math.cos(a) * (ZR - .98 - len / 2), .045, Math.sin(a) * (ZR - .98 - len / 2)], mini, false);
  road.rotation.y = -a + Math.PI / 2;
  z.r0 = V(Math.cos(a) * .95, .1, Math.sin(a) * .95); z.r1 = V(Math.cos(a) * (ZR - .7), .1, Math.sin(a) * (ZR - .7));
  // 自查门（路中段）
  z.gate = grp([Math.cos(a) * 1.25, .05, Math.sin(a) * 1.25], -a + Math.PI / 2);
  const gm = MM(0xf3ede3);
  mm(RBox(.05, .42, .05, .015), gm, [-.24, .21, 0], z.gate); mm(RBox(.05, .42, .05, .015), gm, [.24, .21, 0], z.gate);
  mm(RBox(.56, .06, .07, .02), gm, [0, .44, 0], z.gate);
  z.gateL = new THREE.MeshStandardMaterial({ color: 0x8c8c8c, emissive: 0x000000, roughness: .4 });
  mm(new THREE.SphereGeometry(.035, 16, 12), z.gateL, [0, .5, 0], z.gate, false);
});
// AI 小人：白身体 + 品牌黄头带，每区 1–2 个
function bot(parent, pos, col = 0xf6f2ea) {
  const g = grp(pos, 0, parent);
  mm(new THREE.CapsuleGeometry(.055, .09, 4, 12), MM(col, { roughness: .6 }), [0, .1, 0], g);
  mm(new THREE.SphereGeometry(.06, 20, 16), MM(col, { roughness: .6 }), [0, .24, 0], g);
  mm(new THREE.TorusGeometry(.06, .012, 8, 24), MM(0xffcf1f, { roughness: .5 }), [0, .25, 0], g, false).rotation.x = Math.PI / 2;
  const eyes = new THREE.MeshBasicMaterial({ color: 0x1d1b19 });
  mm(new THREE.SphereGeometry(.009, 8, 8), eyes, [-.02, .25, .055], g, false); mm(new THREE.SphereGeometry(.009, 8, 8), eyes, [.02, .25, .055], g, false);
  return g;
}

// ---- 0 方案区：小屋 + 书桌打字机 + 文档一张张叠起来
{
  const g = ZONES[0].g;
  const house = grp([-.38, .06, .22], 0, g);
  mm(RBox(.62, .46, .5, .04), MM(0xf4ead9), [0, .23, 0], house);
  const roof = mm(new THREE.CylinderGeometry(.01, .44, .3, 4, 1), MM(0xc98a3c), [0, .6, 0], house); roof.rotation.y = Math.PI / 4; roof.scale.set(1.05, 1, .85);
  mm(RBox(.14, .22, .02, .02), MM(0x7a5a40), [0, .11, .26], house);
  for (const sx of [-.19, .19]) mm(RBox(.12, .1, .02, .02), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb84a, emissiveIntensity: .0 }), [sx, .3, .26], house, false);
  ZONES[0].win = house.children.filter((o) => o.material?.emissive && o.material.color.getHex() === 0xffe2a8).map((o) => o.material);
  const desk = grp([.32, .06, -.05], 0, g);
  mm(RBox(.5, .04, .3, .01), MM(0x9b7656), [0, .26, 0], desk);
  for (const [dx, dz] of [[-.21, -.11], [.21, -.11], [-.21, .11], [.21, .11]]) mm(new THREE.CylinderGeometry(.012, .012, .25, 8), MM(0x6e5440), [dx, .125, dz], desk);
  mm(RBox(.2, .07, .14, .02), MM(0x3a3f4a), [-.05, .31, .02], desk);           // 打字机
  ZONES[0].stack = [];
  for (let k = 0; k < 6; k++) ZONES[0].stack.push(mm(RBox(.13, .012, .17, .004), MM(0xffffff), [.16, .29 + k * .014, 0], desk));
  ZONES[0].sheet = screenPlane(.3, .4, 360, g, [.3, .9, .05]);
  ZONES[0].bots = [bot(g, [.3, .06, .3])];
}
// ---- 1 数据区：塔楼 + 正面大屏（柱状图长起来）+ 纸飞机早报
{
  const g = ZONES[1].g;
  mm(RBox(.5, 1.1, .45, .05), MM(0xeef1f5), [-.1, .6, .1], g);
  mm(RBox(.56, .05, .5, .02), MM(0x4f7fb8), [-.1, 1.17, .1], g);
  ZONES[1].scr = screenPlane(.62, .42, 560, g, [-.1, .72, .345]);
  mm(RBox(.66, .46, .03, .02), MM(0x2a2f38), [-.1, .72, .325], g, false);
  ZONES[1].plane = new THREE.Mesh(new THREE.ConeGeometry(.05, .16, 3), MM(0xffffff)); ZONES[1].plane.castShadow = true; mini.add(ZONES[1].plane);
  ZONES[1].bots = [bot(g, [.38, .06, .25])];
}
// ---- 2 反馈区：邮筒 + 信封飞进来 + 问题榜
{
  const g = ZONES[2].g;
  const box = grp([-.38, .06, .15], 0, g);
  mm(RBox(.2, .34, .2, .03), MM(0xc4614a), [0, .17, 0], box);
  mm(new THREE.CylinderGeometry(.1, .1, .2, 24, 1, false, 0, Math.PI), MM(0xc4614a), [0, .34, 0], box).rotation.z = Math.PI / 2;
  ZONES[2].board = screenPlane(.62, .5, 560, g, [.22, .58, .05]);
  mm(RBox(.66, .54, .03, .02), MM(0xf6efe6), [.22, .58, .03], g);
  mm(new THREE.CylinderGeometry(.015, .015, .34, 8), MM(0x8a7360), [.22, .17, .0], g);
  ZONES[2].env = [];
  for (let k = 0; k < 7; k++) { const e = mm(RBox(.11, .008, .075, .003), MM([0xffffff, 0xfff4d6, 0xe8f0ff][k % 3]), [0, 0, 0], mini); e.visible = false; ZONES[2].env.push(e); }
  ZONES[2].bots = [bot(g, [-.05, .06, .38])];
}
// ---- 3 测试区：桌上两台手机自己跑用例
{
  const g = ZONES[3].g;
  mm(RBox(.8, .05, .42, .015), MM(0xf1ede6), [0, .3, 0], g);
  for (const [dx, dz] of [[-.35, -.17], [.35, -.17], [-.35, .17], [.35, .17]]) mm(new THREE.CylinderGeometry(.014, .014, .28, 8), MM(0x8a7360), [dx, .15, dz], g);
  ZONES[3].ph = [-.17, .17].map((dx, k) => {
    const ph = grp([dx, .33, -.02], 0, g); ph.rotation.x = -.35;
    mm(RBox(.17, .34, .018, .02), MM(0x1f2026, { roughness: .3 }), [0, .17, 0], ph);
    const s = screenPlane(.15, .31, 300, ph, [0, .17, .0105]);
    s.k = k; return s;
  });
  ZONES[3].doc = screenPlane(.3, .38, 360, g, [0, 1.0, .1]);
  ZONES[3].bots = [bot(g, [.42, .06, .32])];
}
// ---- 4 竞品区：三家小店 + 放大镜逐家看 + 对比表
{
  const g = ZONES[4].g;
  ZONES[4].shops = [[-.42, -.05], [0, -.22], [.42, -.05]].map(([dx, dz], k) => {
    const s = grp([dx, .06, dz], 0, g);
    mm(RBox(.28, .26, .24, .03), MM(0xf6efe6), [0, .13, 0], s);
    const aw = mm(RBox(.32, .03, .12, .01), MM([0xd9534f, 0x3a7bd5, 0x4d9a62][k]), [0, .27, .1], s); aw.rotation.x = .35;
    return s;
  });
  const mg = grp([0, .7, .1], 0, mini); ZONES[4].mag = mg;
  mm(new THREE.TorusGeometry(.09, .016, 10, 32), MM(0x3a3f4a, { metalness: .4, roughness: .4 }), [0, 0, 0], mg);
  mm(new THREE.CircleGeometry(.085, 32), new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: .35, roughness: .1 }), [0, 0, 0], mg, false);
  mm(new THREE.CylinderGeometry(.015, .018, .14, 10), MM(0x7a5a40), [.09, -.09, 0], mg).rotation.z = Math.PI / 4;
  ZONES[4].tab = screenPlane(.66, .42, 600, g, [0, .62, .38]);
  ZONES[4].bots = [bot(g, [-.2, .06, .4]), bot(g, [.22, .06, .42])];
}

/* ---------------- 中央控制台（工作台） ---------------- */
const hub = grp([0, .04, 0]);
mm(new THREE.CylinderGeometry(.92, .96, .1, 64), MM(0xf6f1e9), [0, .05, 0], hub, false);
mm(new THREE.TorusGeometry(.93, .015, 8, 96), MM(0xffcf1f, { roughness: .4 }), [0, .1, 0], hub, false).rotation.x = Math.PI / 2;
// 小桌 + 小电脑 + 坐着的小人（她）
const hdesk = grp([0, .1, .38], 0, hub);
mm(RBox(.44, .03, .22, .01), MM(0x3a3029), [0, .2, 0], hdesk);
for (const [dx, dz] of [[-.19, -.08], [.19, -.08], [-.19, .08], [.19, .08]]) mm(new THREE.CylinderGeometry(.01, .01, .19, 8), MM(0x2a221d), [dx, .1, dz], hdesk);
const hlap = grp([0, .215, -.02], 0, hdesk);
mm(RBox(.16, .008, .11, .004), MM(0xc4c8cf, { metalness: .6, roughness: .3 }), [0, .004, 0], hlap);
const hlid = grp([0, .008, -.055], 0, hlap); hlid.rotation.x = -.25;
mm(RBox(.16, .1, .006, .004), MM(0xc4c8cf, { metalness: .6, roughness: .3 }), [0, .05, -.003], hlid);
mm(new THREE.PlaneGeometry(.145, .088), new THREE.MeshBasicMaterial({ color: 0xffe8c2, toneMapped: false }), [0, .05, .0005], hlid, false);
const me = bot(hdesk, [0, -.02, .2], 0x2f3a4f); me.rotation.y = Math.PI; me.scale.setScalar(1.1);
// 工作台大屏（立在控制台后方，面向镜头）
const wbFrame = mm(RBox(1.3, .82, .05, .03), MM(0x2a2f38), [0, .7, -.22], hub);
mm(new THREE.CylinderGeometry(.02, .03, .3, 10), MM(0x2a2f38), [0, .2, -.24], hub);
const WB = screenPlane(1.22, .74, 1500, hub, [0, .7, -.19]);
// 包裹（派活）与文档（回传）
const parcels = ZONES.map((z) => { const m = mm(RBox(.12, .1, .12, .02), MM(0xffcf1f, { roughness: .5 }), [0, 0, 0]); m.visible = false; return m; });
const docs = ZONES.map((z) => { const m = mm(RBox(.13, .015, .17, .005), MM(0xffffff), [0, 0, 0]); m.visible = false; return m; });
const docTag = ZONES.map(() => { const T = new Tex(256, 120); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.t, toneMapped: false, depthWrite: false, transparent: true })); s.scale.set(.36, .17, 1); s.visible = false; s.renderOrder = 6; mini.add(s); s.T = T; return s; });

/* ---------------- 各屏内容（示意数据） ---------------- */
const TASKS = ['写新人引导 PRD', '转化数据分析', '用户反馈周报', '新版本真机验收', '竞品功能对比'];
const TYPE = '本周：写 PRD、数据分析、用户反馈调研、真机验收、竞品分析';
function wbCard(x, X, Y, W, title, sub, state, a = 1) {
  x.save(); x.globalAlpha = a;
  x.fillStyle = '#fff'; rr(x, X, Y, W, 92, 16); x.fill();
  x.strokeStyle = 'rgba(29,27,25,.08)'; x.lineWidth = 2; x.stroke();
  TX(x, title, X + 22, Y + 34, 27, 600);
  if (sub) TX(x, sub, X + 22, Y + 68, 20, 500, INK2);
  if (state === 'ok') { x.fillStyle = OK; x.beginPath(); x.arc(X + W - 34, Y + 46, 15, 0, 7); x.fill(); tick(x, X + W - 34, Y + 46, 15, '#fff'); }
  if (state === 'run') { x.strokeStyle = 'rgba(29,27,25,.12)'; x.lineWidth = 5; x.beginPath(); x.arc(X + W - 34, Y + 46, 13, 0, 7); x.stroke(); x.strokeStyle = '#5b5bd6'; x.beginPath(); x.arc(X + W - 34, Y + 46, 13, sub.length, sub.length + 2); x.stroke(); }
  x.restore();
}
function drawWB(x, W, H, t) {
  x.fillStyle = '#f4f2ee'; x.fillRect(0, 0, W, H);
  // 侧栏
  x.fillStyle = '#fff'; x.fillRect(0, 0, 220, H);
  x.fillStyle = '#4b44d6'; rr(x, 26, 28, 44, 44, 11); x.fill(); TX(x, 'P', 48, 51, 26, 800, '#fff', 'center');
  TX(x, 'PM 工作台', 82, 51, 24, 700);
  const view2 = t >= 50.6;
  ['本周', '调研库', '工作汇报', '数据看板'].forEach((s, i) => { if (i === 0) { x.fillStyle = '#ecebfb'; rr(x, 16, 100 + i * 56, 188, 46, 10); x.fill(); } TX(x, s, 40, 123 + i * 56, 21, i === 0 ? 600 : 500, i === 0 ? '#3e37c0' : INK2); });
  const L = 250, R = W - 30;
  if (!view2) {
    // 「Claude 的活」+ 派活输入框
    TX(x, 'Claude 的活', L, 62, 32, 700);
    const ib = L + 210;
    x.fillStyle = '#fff'; rr(x, ib, 28, R - ib, 68, 14); x.fill(); x.strokeStyle = 'rgba(75,68,214,.35)'; x.lineWidth = 2; x.stroke();
    const n = Math.floor(TYPE.length * p(t, 6.1, 8.5));
    const sent = t >= 9.0;
    if (!sent) { const s = n ? TYPE.slice(0, n) : '让 Claude 做什么？回车派出'; TX(x, s, ib + 24, 62, 22, 500, n ? INK : INK3); if (n && n < TYPE.length && Math.floor(t * 3) % 2) { x.fillStyle = INK; x.fillRect(ib + 24 + x.measureText(s).width + 3, 48, 2, 28); } }
    else TX(x, '让 Claude 做什么？回车派出', ib + 24, 62, 22, 500, INK3);
    const press = bell(t, 8.75, 9.15);
    x.fillStyle = `rgb(${75 - press * 20},${68 - press * 20},${214 - press * 30})`; rr(x, R - 128, 38, 112, 48, 11); x.fill(); TX(x, '派出 ↵', R - 72, 62, 21, 600, '#fff', 'center');
    // 三栏
    const cw = (R - L - 40) / 3, top = 124;
    const cols = [['等我回', BAD], ['在做', '#5b5bd6'], ['已交付', OK]];
    // 每张卡的状态：进「在做」→ 交付；第 4 张（真机验收）中途进「等我回」
    const st = TASKS.map((_, i) => {
      const inT = 9.2 + i * .18; const done = [45.2, 45.8, 46.4, 49.6, 47.0][i];
      if (t < inT) return null;
      if (i === 3 && t >= 46.6 && t < 48.6) return { c: 0, a: eOut(p(t, 46.6, 47.0)) };
      if (t >= done) return { c: 2, a: eOut(p(t, done, done + .4)) };
      return { c: 1, a: eOut(p(t, inT, inT + .35)) };
    });
    cols.forEach(([k, col], c) => {
      const X = L + c * (cw + 20);
      x.fillStyle = 'rgba(29,27,25,.035)'; rr(x, X, top, cw, H - top - 24, 18); x.fill();
      x.fillStyle = col; x.beginPath(); x.arc(X + 26, top + 36, 7, 0, 7); x.fill();
      const cnt = st.filter((s) => s && s.c === c).length + (c === 2 ? 6 : 0);
      TX(x, k, X + 44, top + 36, 24, 700); TX(x, String(cnt), X + 44 + x.measureText(k).width + 14, top + 37, 20, 600, INK3);
      let y = top + 70;
      if (c === 2) { /* 已交付的旧卡，压在下面 */ }
      st.forEach((s, i) => {
        if (!s || s.c !== c) return;
        const sub = c === 1 ? ['开工卡 → 执行', '执行中', '执行中', '执行中', '自查中'][i] : c === 2 ? '已交付 · 1 份产出' : '要你定：2 台机型够吗？';
        wbCard(x, X + 14, y - (1 - s.a) * 26, cw - 28, TASKS[i], sub, c === 2 ? 'ok' : c === 1 ? 'run' : '', s.a);
        y += 104;
      });
      if (c === 2) for (let k2 = 0; k2 < 2; k2++) { wbCard(x, X + 14, y, cw - 28, ['上周竞品报告', '上周数据周报'][k2], '已交付', 'ok', .45); y += 104; }
    });
    // 等我回：选项 + 光标点推荐
    if (t >= 46.9 && t < 48.7) {
      const X = L + 14, y0 = top + 70 + 100, w = cw - 28, a = eOut(p(t, 46.9, 47.3)) * (1 - p(t, 48.4, 48.7));
      x.save(); x.globalAlpha = a;
      ['A 两台够（推荐）', 'B 再加一台'].forEach((s, k) => { const on = k === 0 && t >= 48.15; x.fillStyle = on ? YE : '#fff'; rr(x, X, y0 + k * 58, w, 48, 12); x.fill(); x.strokeStyle = 'rgba(29,27,25,.12)'; x.lineWidth = 2; x.stroke(); TX(x, s, X + 18, y0 + k * 58 + 25, 20, k === 0 ? 600 : 500); });
      const cu = eInOut(p(t, 47.3, 48.0));
      cursorIcon(x, lerp(X + w + 90, X + w * .6, cu), lerp(y0 + 160, y0 + 28, cu), 2.2, bell(t, 48.0, 48.3));
      x.restore();
    }
  } else {
    // 本周工作进展
    const a = eOut(p(t, 50.6, 51.1));
    x.save(); x.globalAlpha = a;
    TX(x, '本周工作进展', L, 62, 32, 700);
    const cw = (R - L - 40) / 3, top = 110;
    const done = Math.round(lerp(12, 17, eInOut(p(t, 51.4, 53.4))));
    [['我在推', INK, 2], ['等别人', '#d08a2a', 3], ['本周已完成', OK, done]].forEach(([k, col, n], c) => {
      const X = L + c * (cw + 20);
      x.fillStyle = 'rgba(29,27,25,.035)'; rr(x, X, top, cw, H - top - 24, 18); x.fill();
      x.fillStyle = col; x.beginPath(); x.arc(X + 26, top + 36, 7, 0, 7); x.fill();
      TX(x, k, X + 44, top + 36, 24, 700); TX(x, String(n), X + 44 + x.measureText(k).width + 14, top + 37, 20, 600, INK3);
      const items = [['首页改版方案', '方案 · 本周出初稿'], ['会员权益梳理', '方案 · 和运营对齐']][0] && [
        [['首页改版方案', '方案 · 本周出初稿'], ['会员权益梳理', '方案 · 和运营对齐']],
        [['比价展示优化', '等开发'], ['埋点补齐', '等开发'], ['新版文案', '等设计']],
        [['写新人引导 PRD', '已交付'], ['转化数据分析', '已交付'], ['用户反馈周报', '已交付'], ['新版本真机验收', '已交付']],
      ][c];
      items.forEach(([tt, ss], k2) => wbCard(x, X + 14, top + 70 + k2 * 104, cw - 28, tt, ss, c === 2 ? 'ok' : '', c === 2 ? 1 - .12 * k2 : 1));
    });
    x.restore();
  }
}
function drawSheet(x, W, H, t, title, lines = 7, red = 0) {
  x.fillStyle = '#fff'; rr(x, 6, 6, W - 12, H - 12, 18); x.fill();
  TX(x, title, 32, 52, 34, 700);
  for (let k = 0; k < lines; k++) { x.fillStyle = k % 3 === 2 ? 'rgba(29,27,25,.1)' : 'rgba(29,27,25,.18)'; rr(x, 32, 100 + k * 34, (W - 64) * (k % 3 === 2 ? .6 : .9) * clamp(t * lines - k), 12, 6); x.fill(); }
  if (red) { x.fillStyle = YE; rr(x, W - 150, 30, 118, 44, 22); x.fill(); TX(x, '原型', W - 91, 53, 22, 700, INK, 'center'); }
}
function drawData(x, W, H, t) {
  x.fillStyle = '#10151d'; x.fillRect(0, 0, W, H);
  TX(x, '业务看板', 28, 40, 28, 700, '#fff'); TX(x, '每日 08:00 自动刷新', W - 28, 40, 18, 500, 'rgba(255,255,255,.5)', 'right');
  const g = eOut(t), hs = [.42, .55, .5, .68, .62, .78, .86];
  hs.forEach((h, k) => { const bh = (H - 130) * h * clamp(g * 1.6 - k * .08); x.fillStyle = k === hs.length - 1 ? YE : 'rgba(120,170,230,.85)'; rr(x, 40 + k * 70, H - 40 - bh, 44, bh, 6); x.fill(); });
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
    x.fillStyle = '#c4614a'; rr(x, 190, y, (W - 230) * v * eOut(on), 26, 13); x.fill();
  });
}
function drawPhone(x, W, H, t, k) {
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  TX(x, k ? 'iOS' : '安卓', 20, 36, 22, 700); TX(x, '用例', W - 20, 36, 18, 500, INK3, 'right');
  for (let i = 0; i < 7; i++) {
    const y = 80 + i * 72, done = t * 7.5 - i - k * .4;
    x.fillStyle = 'rgba(29,27,25,.06)'; rr(x, 16, y, W - 32, 56, 10); x.fill();
    x.fillStyle = 'rgba(29,27,25,.2)'; rr(x, 30, y + 22, (W - 120) * (.5 + (i % 3) * .15), 12, 6); x.fill();
    if (done > 1) { const bad = k === 1 && i === 4; x.fillStyle = bad ? BAD : OK; x.beginPath(); x.arc(W - 44, y + 28, 15, 0, 7); x.fill(); if (bad) { x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(W - 50, y + 22); x.lineTo(W - 38, y + 34); x.moveTo(W - 38, y + 22); x.lineTo(W - 50, y + 34); x.stroke(); } else tick(x, W - 44, y + 28, 15, '#fff'); }
    else if (done > 0) { x.strokeStyle = '#5b5bd6'; x.lineWidth = 4; x.beginPath(); x.arc(W - 44, y + 28, 12, t * 20, t * 20 + 2); x.stroke(); }
  }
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

/* ---------------- 小镇镜头 ---------------- */
const zoneShot = (i, d = 1.8, h = 1.75, side = .3) => {
  // 站在中心台边上、朝外看向该区（各区的屏和招牌都朝向中心）
  const z = ZONES[i], out = V(Math.cos(z.a), 0, Math.sin(z.a)), tan = V(-Math.sin(z.a), 0, Math.cos(z.a));
  const pos = z.c.clone().addScaledVector(out, -d).addScaledVector(tan, side).add(V(0, h, 0));
  return [pos, z.c.clone().add(V(0, .5, 0))];
};
const OV = [V(0, 7.2, 8.4), V(0, 0, -.2), 34];
const HUBC = [V(0, .95, 1.55), V(0, .72, -.2), 34];
function zk(i) { const [a, b] = zoneShot(i); return [a, b, 44]; }
const MK = [
  [4.0, V(0, 7.8, 9.0), V(0, 0, -.2), 32],
  [5.4, OV[0], OV[1], 34],
  [6.4, HUBC[0], HUBC[1], 34],
  [10.2, V(0, .92, 1.45), HUBC[1], 34],
  [11.2, V(1.2, 6.2, 7.0), V(0, 0, 0), 36],
  [12.6, V(.6, 6.0, 7.0), V(0, 0, 0), 36],
];
ZT.forEach((t0, i) => { const [a, b, f] = zk(i); const z = ZONES[i], tan = V(-Math.sin(z.a), 0, Math.cos(z.a)); MK.push([t0 + .9, a, b, f], [t0 + 4.6, a.clone().addScaledVector(tan, -.5).add(V(0, -.08, 0)), b, f]); });
MK.push([39.6, V(-2.6, 3.4, 4.6), V(0, .2, 0), 38], [44.2, V(2.6, 3.4, 4.6), V(0, .2, 0), 38],
  [45.2, HUBC[0], HUBC[1], 34], [50.2, V(0, .92, 1.45), HUBC[1], 34], [52.6, V(0, 1.0, 1.6), HUBC[1], 34],
  [54.6, V(0, 7.6, 8.8), V(0, 0, -.2), 32], [55.4, V(0, 7.8, 9.0), V(0, 0, -.2), 32]);
MK.sort((a, b) => a[0] - b[0]);
function miniCam(t) {
  let i = 0; while (i < MK.length - 1 && t >= MK[i + 1][0]) i++;
  const a = MK[i], b = MK[Math.min(i + 1, MK.length - 1)];
  const u = b === a ? 0 : eInOut(p(t, a[0], b[0]));
  mcam.position.copy(a[1]).lerp(b[1], u);
  mcam.lookAt(a[2].clone().lerp(b[2], u));
  const f = lerp(a[3], b[3], u); if (mcam.fov !== f) { mcam.fov = f; mcam.updateProjectionMatrix(); }
}

/* ---------------- 小镇每帧 ---------------- */
const tmp = new THREE.Vector3();
function updateMini(t) {
  const tc = t < T_IN ? T_IN : t > T_OUT ? T_OUT : t;      // 办公室段：屏幕里停在全景
  miniCam(tc);
  // 工作台
  const wbKey = Math.round(tc * 15);
  WB.draw(wbKey, (x, W2, H2) => drawWB(x, W2, H2, tc));
  // 派活：包裹从中心飞到各区
  ZONES.forEach((z, i) => {
    const q = p(tc, 10.8 + i * .22, 12.4 + i * .22);
    const pc = parcels[i]; pc.visible = q > 0 && q < 1;
    if (pc.visible) { const e = eInOut(q); pc.position.copy(z.r0).lerp(z.r1, e); pc.position.y = .12 + Math.sin(q * Math.PI) * .5; pc.rotation.y = q * 4; }
    // 小人上下晃（开工时更快）
    const busy = tc >= ZT[i] && tc < ZT[i] + 5.2 ? 1 : tc > 12.6 ? .4 : .15;
    z.bots.forEach((b, k) => { b.position.y = .06 + Math.abs(Math.sin(tc * (4 + busy * 6) + k + i)) * .03 * busy; b.rotation.y = Math.sin(tc * 1.3 + i + k) * .6; });
    // 镜头贴近工作台时把招牌藏起来，免得飘在画面顶上
    z.lab.material.opacity = 1 - Math.max(bell(tc, 6.0, 10.6) > 0 ? clamp(p(tc, 6.0, 6.5) * (1 - p(tc, 10.1, 10.6))) : 0, clamp(p(tc, 44.8, 45.3) * (1 - p(tc, 53.0, 53.6))));
  });
  // 0 方案区
  { const z = ZONES[0], q = p(tc, ZT[0] + .6, ZT[0] + 3.8);
    z.stack.forEach((s, k) => (s.visible = k < 2 + Math.floor(q * 4.99)));
    const sa = eBack(p(tc, ZT[0] + 1.0, ZT[0] + 1.6)) * (1 - p(tc, 39.0, 39.4));
    z.sheet.mesh.visible = sa > .01; z.sheet.mesh.scale.setScalar(Math.max(.01, sa));
    z.sheet.mesh.rotation.set(0, 0, 0); z.sheet.mesh.quaternion.copy(z.g.quaternion).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(mcam.position.x - z.c.x, mcam.position.z - z.c.z), 0)));
    z.sheet.draw('s' + Math.round(q * 30), (x, W2, H2) => drawSheet(x, W2, H2, q, 'PRD', 7, q > .7)); }
  // 1 数据区
  { const z = ZONES[1], q = p(tc, ZT[1] + .6, ZT[1] + 3.2);
    z.scr.draw('d' + Math.round(q * 40), (x, W2, H2) => drawData(x, W2, H2, q));
    const fq = p(tc, ZT[1] + 3.3, ZT[1] + 4.9); z.plane.visible = fq > 0 && fq < 1;
    if (z.plane.visible) { const st = z.c.clone().add(V(0, 1.2, 0)), en = V(0, .9, .3); z.plane.position.copy(st).lerp(en, eInOut(fq)); z.plane.position.y += Math.sin(fq * Math.PI) * .6; z.plane.lookAt(en); z.plane.rotateX(Math.PI / 2); } }
  // 2 反馈区：信封从四周飞进邮筒
  { const z = ZONES[2], base = z.g.localToWorld(V(-.38, .45, .15));
    z.env.forEach((e, k) => { const q = p(tc, ZT[2] + .5 + k * .32, ZT[2] + 1.3 + k * .32); e.visible = q > 0 && q < 1;
      if (e.visible) { const ang = k * 2.1, st = base.clone().add(V(Math.cos(ang) * 1.3, .9 + (k % 2) * .3, Math.sin(ang) * 1.3)); e.position.copy(st).lerp(base, eInOut(q)); e.position.y += Math.sin(q * Math.PI) * .3; e.rotation.set(q * 3, k, q * 2); } });
    const n = p(tc, ZT[2] + 2.4, ZT[2] + 4.4) * 4;
    z.board.draw('f' + Math.round(n * 12), (x, W2, H2) => drawFeedback(x, W2, H2, n)); }
  // 3 测试区
  { const z = ZONES[3], q = p(tc, ZT[3] + .5, ZT[3] + 3.6);
    z.ph.forEach((s) => s.draw('p' + Math.round(q * 50), (x, W2, H2) => drawPhone(x, W2, H2, q, s.k)));
    const dq = eBack(p(tc, ZT[3] + 3.6, ZT[3] + 4.2)) * (1 - p(tc, 39.0, 39.4)); z.doc.mesh.visible = dq > .01; z.doc.mesh.scale.setScalar(Math.max(.01, dq));
    z.doc.draw('doc', (x, W2, H2) => drawSheet(x, W2, H2, 1, '问题文档', 6)); }
  // 4 竞品区：放大镜逐家看，然后表格填满
  { const z = ZONES[4], q = p(tc, ZT[4] + .4, ZT[4] + 3.0);
    const k = Math.min(2, Math.floor(q * 3)), f = (q * 3) % 1, sh = z.shops[Math.min(2, k + (f > .7 ? 1 : 0))];
    const a = z.shops[k].getWorldPosition(new THREE.Vector3()), b = sh.getWorldPosition(new THREE.Vector3());
    z.mag.position.copy(a.lerp(b, eInOut(clamp((f - .7) / .3)))).add(V(0, .55 + Math.sin(tc * 3) * .03, .12));
    z.mag.lookAt(mcam.position);
    const tq = p(tc, ZT[4] + 2.6, ZT[4] + 4.6);
    z.tab.draw('c' + Math.round(tq * 40), (x, W2, H2) => drawCompare(x, W2, H2, tq)); }
  // 自查：文档沿路送回中心，过门亮灯；方案区第一次亮红被打回
  ZONES.forEach((z, i) => {
    const t0 = 39.4 + i * .35, fail = i === 0;
    const d = docs[i], tg = docTag[i];
    let pos = null, light = 0, tagOk = true, tagA = 0;
    if (!fail) {
      const q = p(tc, t0, t0 + 2.2);
      if (q > 0 && q < 1) pos = z.r1.clone().lerp(z.r0, eInOut(q));
      light = tc >= t0 + 1.0 ? 1 : 0; tagA = bell(tc, t0 + .9, t0 + 2.4);
    } else {
      // 走到门口 → 红灯打回 → 回区重写 → 再过门绿灯
      const q1 = p(tc, t0, t0 + 1.1), q2 = p(tc, t0 + 1.4, t0 + 2.2), q3 = p(tc, t0 + 2.6, t0 + 4.4);
      const gateP = z.r1.clone().lerp(z.r0, .52);
      if (q1 > 0 && q1 < 1) pos = z.r1.clone().lerp(gateP, eInOut(q1));
      else if (tc >= t0 + 1.1 && tc < t0 + 1.4) pos = gateP.clone();
      else if (q2 > 0 && q2 < 1) pos = gateP.clone().lerp(z.r1, eInOut(q2));
      else if (q3 > 0 && q3 < 1) pos = z.r1.clone().lerp(z.r0, eInOut(q3));
      light = tc >= t0 + 1.0 && tc < t0 + 2.4 ? -1 : tc >= t0 + 3.6 ? 1 : 0;
      tagOk = tc >= t0 + 2.4; tagA = tagOk ? bell(tc, t0 + 3.5, t0 + 5.0) : bell(tc, t0 + .9, t0 + 2.3);
    }
    d.visible = !!pos; if (pos) { d.position.copy(pos); d.position.y = .16 + Math.sin(tc * 6 + i) * .015; d.rotation.y = -z.a; }
    z.gateL.color.setHex(light > 0 ? 0x3fae6a : light < 0 ? 0xd4553a : 0x8c8c8c);
    z.gateL.emissive.setHex(light > 0 ? 0x2a8a4a : light < 0 ? 0xb03a20 : 0x000000);
    z.gateL.emissiveIntensity = light ? 1.6 : 0;
    tg.visible = tagA > .02 && !!pos;
    if (tg.visible) { tg.position.copy(d.position).add(V(0, .3, 0)); tg.material.opacity = tagA; tg.T.draw(tagOk ? 'ok' : 'bad', (x, W2, H2) => drawTag(x, W2, H2, tagOk, tagOk ? '92 分 ✓' : '打回重写')); }
  });
  // 收尾：各区窗灯亮
  const lit = p(tc, 52.6, 54.4);
  ZONES[0].win.forEach((m) => (m.emissiveIntensity = lit * 1.4));
  mbloom.strength = .25 + lit * .2;
}

/* ---------------- 办公室镜头（复用 v6） ---------------- */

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

/* ---------------- 每帧 ---------------- */
const tmpQ = new THREE.Quaternion();
function renderAt(t) {
  t = clamp(t, 0, DUR);
  const inMini = t >= T_IN && t < T_OUT;
  updateMini(t);
  mcomp.render();
  const mtex = mcomp.readBuffer.texture;
  // 切换时一次很短的暖光过渡
  const dip = Math.max(p(t, T_IN - .3, T_IN) * (1 - p(t, T_IN, T_IN + .45)), p(t, T_OUT - .3, T_OUT) * (1 - p(t, T_OUT, T_OUT + .45)));
  $('flash').style.opacity = (dip * .55).toFixed(3);
  if (inMini) {
    copyPass.uniforms.tSrc.value = mtex;
    qcomp.render();
    return renderOverlay(t);
  }
  // ---- 办公室 ----
  screenMesh.material.map = mtex; screenCrop(mtex); screenMesh.material.needsUpdate = screenMesh.material._m !== mtex; screenMesh.material._m = mtex;
  let u;
  if (t < T_IN) u = t <= CAM_IN[0] ? 0 : eInOut(p(t, CAM_IN[0], CAM_IN[1]));
  else u = 1 - eInOut(p(t, CAM_OUT[0], CAM_OUT[1]));
  const c3 = cam3(u);
  camera.position.copy(c3.pos); camera.lookAt(c3.look);
  if (camera.fov !== c3.fov) { camera.fov = c3.fov; camera.updateProjectionMatrix(); }
  if (person) person.visible = u < .55;
  vignette.uniforms.amt.value = .5 * (1 - u);
  bloom.strength = .55 * (1 - u * .4);
  if (typing) typing.forEach((h, i) => h.b.quaternion.copy(h.q).multiply(tmpQ.setFromEuler(new THREE.Euler(Math.max(0, Math.sin(t * 9 + i * 2.1)) * .06, 0, 0))));
  minH.rotation.z = -t * 1.2; hourH.rotation.z = -t * .1;
  steam.forEach((s, i) => { const k = (t * .35 + i / 3) % 1; s.position.y = DESK_Y + .12 + k * .12; s.position.x = DESK_X + .46 + Math.sin(k * 6 + i) * .01; s.material.opacity = .22 * Math.sin(k * Math.PI); s.scale.setScalar(.6 + k); });
  phones.forEach((ph, i) => ph.material.color.setHSL(.55, .5, .35 + Math.max(0, Math.sin(t * 2 + i * 1.7)) * .25));
  updateDust(t);
  composer.render();
  renderOverlay(t);
}

function renderOverlay(t) {
  const f = eOut(p(t, 58.4, 59.2));
  $('final').style.opacity = f;
  $('final').style.transform = `translateY(${(1 - f) * 20}px)`;
  $('final').style.setProperty('--hl', eOut(p(t, 59.1, 59.8)) * 100 + '%');
  [...$('final').querySelectorAll('.rules span')].forEach((r, k) => { const q = eBack(p(t, 59.4 + k * .15, 59.8 + k * .15)); r.style.opacity = p(t, 59.4 + k * .15, 59.55 + k * .15); r.style.transform = `scale(${.7 + .3 * q})`; });
  $('final').querySelector('p').style.opacity = p(t, 59.9, 60.4);
  const R = SUBS.find(([a, b]) => t >= a - .3 && t < b + .3);
  if (R) { $('ruleN').textContent = R[2]; $('ruleS').textContent = R[3]; }
  const ro = R ? p(t, R[0] - .3, R[0]) * (1 - p(t, R[1], R[1] + .3)) : 0, rq = R ? eBack(p(t, R[0] - .3, R[0] + .1)) : 0;
  $('rule').style.opacity = ro;
  $('rule').style.transform = `translateX(-50%) translateY(${(1 - rq) * -14}px) scale(${.9 + .1 * rq})`;
  let k = CH.findIndex(([a, b]) => t >= a && t < b); if (k < 0) k = CH.length - 1;
  $('capN').textContent = '0' + (k + 1);
  $('capT').textContent = CH[k][2];
  $('cap').style.opacity = (p(t, T_IN, T_IN + .4) * (1 - p(t, T_OUT - .4, T_OUT))).toFixed(3);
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
renderAt(Math.min(TT, DUR));
await loadModels();
scene.traverse((o) => { if (o.isBone && o.name === 'Head') head = o.getWorldPosition(new THREE.Vector3()); });
buildPath();
renderAt(Math.min(TT, DUR));
document.title = 'ready';
requestAnimationFrame(loop);
