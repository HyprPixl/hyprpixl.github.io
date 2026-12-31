import * as THREE from 'three';
import { Body, collide, overlaps, flick, reach, COM, HEIGHT, R_BASE, R_TOP, R_LID } from './physics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const $ = id => document.getElementById(id);

// ---------- renderer, camera, lights ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcbb89c);
scene.fog = new THREE.Fog(0xcbb89c, 30, 70);
const camera = new THREE.PerspectiveCamera(38, 1, .1, 200);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a7358, 1.5));
const sun = new THREE.DirectionalLight(0xffe4bd, 2.2);
sun.position.set(6, 11, -2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
sun.shadow.bias = -.0005;
sun.shadow.normalBias = .03;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xffffff, .8);
fill.position.set(-3, 5, 9);
scene.add(fill);

// ---------- table ----------
function woodTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#cfc0a8'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = Math.random() < .5 ? `rgba(120,88,55,${Math.random() * .13})` : `rgba(255,244,225,${Math.random() * .2})`;
    const x = Math.random() * 1024, y = Math.random() * 1024, w = 20 + Math.random() * 200;
    g.fillRect(x, y, w, 1 + Math.random() * 2);
    g.fillRect(x - 1024, y, w, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const table = new THREE.Mesh(new THREE.PlaneGeometry(160, 160),
  new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: .55 }));
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(table);

// ---------- butter cup ----------
// the Sapooto label, drawn from scratch
function labelTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  const disc = (r, color) => { g.fillStyle = color; g.beginPath(); g.arc(512, 512, r, 0, 7); g.fill(); };
  const arc = (text, radius, top) => {
    const widths = [...text].map(ch => g.measureText(ch).width + 4);
    let a = -widths.reduce((s, w) => s + w, 0) / radius / 2;
    [...text].forEach((ch, i) => {
      a += widths[i] / radius / 2;
      g.save(); g.translate(512, 512); g.rotate(top ? a : -a);
      g.fillText(ch, 0, top ? -radius : radius); g.restore();
      a += widths[i] / radius / 2;
    });
  };
  g.fillStyle = '#1f4e8c'; g.fillRect(0, 0, 1024, 1024);
  disc(372, '#fff6dc');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#1f4e8c'; g.font = '900 62px system-ui, sans-serif';
  arc('BEURRE FOUETTÉ', 306, true);
  arc('WHIPPED BUTTER', 306, false);
  g.fillStyle = '#ffd23f'; g.strokeStyle = '#1f4e8c'; g.lineWidth = 12;
  g.beginPath(); g.roundRect(242, 422, 540, 180, 40); g.fill(); g.stroke();
  g.fillStyle = '#1f4e8c'; g.font = '900 118px "Arial Rounded MT Bold", system-ui, sans-serif';
  g.fillText('Sapooto', 512, 517, 490);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const lidMap = labelTexture();

function lidGeometry() {
  const shape = new THREE.Shape();
  const tabs = [31, 207];
  for (let deg = 0; deg <= 360; deg++) {
    const near = tabs.some(t => Math.abs(((deg - t + 540) % 360) - 180) < 13);
    const r = near ? R_LID + .24 : R_LID, a = deg * Math.PI / 180;
    shape[deg ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ShapeGeometry(shape);
  const half = R_LID + .24;             // world half-width covered by the label
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + p.getX(i) / half / 2, .5 + p.getY(i) / half / 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function makeCup() {
  const cup = new THREE.Group(), inner = new THREE.Group();
  inner.position.y = -COM;
  cup.add(inner);
  const profile = [[0, .02], [R_BASE - .05, 0], [R_BASE, .06], [R_TOP - .05, HEIGHT - .2],
    [R_TOP + .03, HEIGHT - .17], [R_TOP + .03, HEIGHT - .08], [R_LID - .06, HEIGHT - .05], [R_LID - .06, HEIGHT - .01], [0, HEIGHT - .01]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 56),
    new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: .35, side: THREE.DoubleSide }));
  const lid = new THREE.Mesh(lidGeometry(),
    new THREE.MeshStandardMaterial({ map: lidMap, roughness: .7, side: THREE.DoubleSide }));
  lid.position.y = HEIGHT + .005;
  body.castShadow = lid.castShadow = true;
  body.receiveShadow = true;
  inner.add(body, lid);
  return cup;
}
const cup = makeCup(); scene.add(cup);

// juice glass in the corner
const juice = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.3, 2.2, 40),
  new THREE.MeshStandardMaterial({ color: 0xc98a1f, roughness: .2 }));
juice.position.set(-7.5, 1.2, -8);
const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.42, 4, 40, 1, true),
  new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .25, roughness: .05, side: THREE.DoubleSide, depthWrite: false }));
glass.position.set(-7.5, 2, -8);
juice.castShadow = true;
scene.add(juice, glass);

// ---------- hand (local origin = fingertip, arm runs toward +x) ----------
const skin = new THREE.MeshStandardMaterial({ color: 0xc98a72, roughness: .65 });
const hand = new THREE.Group();
function bone(a, b, ra, rb) {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, d.length(), 20, 1, true), skin);
  m.position.copy(a).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  const s1 = new THREE.Mesh(new THREE.SphereGeometry(ra, 20, 14), skin); s1.position.copy(a);
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(rb, 20, 14), skin); s2.position.copy(b);
  for (const x of [m, s1, s2]) { x.castShadow = true; hand.add(x); }
}
function chain(points, radii) {
  for (let i = 1; i < points.length; i++) bone(V(...points[i - 1]), V(...points[i]), radii[i - 1], radii[i]);
}
chain([[.1, 0, 0], [1.05, .2, 0], [2.1, .55, .05], [3.3, .6, .1]], [.27, .34, .42, .52]);     // index
chain([[3.3, .6, .1], [5.2, .5, .1], [9, 1.2, .3]], [.52, .9, 1]);                             // palm and wrist
chain([[3.5, .4, -.55], [2.7, .05, -.75], [3.3, -.45, -.8]], [.48, .4, .3]);                   // curled fingers
chain([[4.1, .2, -1.1], [3.5, -.15, -1.45], [4, -.55, -1.4]], [.46, .38, .3]);
chain([[4.8, .2, .7], [3.4, -.35, 1.1], [2.35, -.4, .9]], [.62, .45, .32]);                    // thumb
const nail = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14),
  new THREE.MeshStandardMaterial({ color: 0xd9a293, roughness: .25 }));
nail.scale.set(.36, .08, .2); nail.position.set(.3, .27, 0); nail.rotation.z = .2;
hand.add(nail);
scene.add(hand);

// ---------- sound ----------
let audio;
function noise(freq, dur, vol) {
  if (!audio) return;
  const n = audio.sampleRate * dur, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f).connect(g).connect(audio.destination); src.start();
}
function chime(streak) {
  if (!audio) return;
  [0, 4, 7, 12].forEach((s, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .07;
    o.type = 'triangle';
    o.frequency.value = 440 * 2 ** ((s + Math.min(streak - 1, 12)) / 12);
    g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .35);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .4);
  });
}

// ---------- confetti ----------
const confetti = [];
const bit = new THREE.PlaneGeometry(.16, .24);
const bitMats = [0x1f4e8c, 0xffd23f, 0xffffff].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
function burst(at, count) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(bit, bitMats[i % 3]);
    m.position.copy(at);
    scene.add(m);
    confetti.push({ m, v: V((Math.random() - .5) * 7, 4 + Math.random() * 6, (Math.random() - .5) * 7), life: 1.6 });
  }
}

// ---------- tower and launch stand ----------
const STEP = HEIGHT;               // each stacked cup raises the tower this much
const template = makeCup();
const tower = [];                  // { mesh, x, body } from the bottom up
const fallen = [];                 // { mesh, body } while collapsing
const post = { fixed: true, pos: V(0, 0, 0), quat: new THREE.Quaternion(), shape: { y0: 0, y1: 0, r0: 1.3, r1: 1.3 } };

const coaster = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, .02, 48),
  new THREE.MeshStandardMaterial({ color: 0x1f4e8c, roughness: .8 }));
coaster.position.y = 0;
coaster.receiveShadow = true;
const stand = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1, 48),
  new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: .6 }));
stand.castShadow = stand.receiveShadow = true;
scene.add(coaster, stand);

// ---------- game ----------
const body = new Body();           // the cup in play; y is measured from the table
let state = 'ready', clock = 0, time = 0, charge = 0, power = 0, best = 0;
let ideal = .4, startX = reach(ideal), standY = 0, angle = 0;
try { best = +localStorage.getItem('sapooto-tower') || 0; } catch {}
$('best').textContent = best;

const topY = () => tower.length * STEP;
const lean = () => tower.length ? tower[tower.length - 1].x : 0;
// tall or sloppy towers sway, so the release has to be timed too
function sway(level) {
  const n = tower.length;
  if (n < 4) return 0;
  const size = Math.min(.12 * (n - 3) + .2 * Math.abs(lean()), 1.3);
  return Math.sin(time * 2.3) * size * (level / n) ** 2;
}
const targetX = () => lean() + sway(tower.length);

function stack(x) {
  const mesh = template.clone(); scene.add(mesh);
  const b = new Body();
  b.pos.set(x, topY() + COM, 0);
  mesh.position.copy(b.pos);
  tower.push({ mesh, x, body: b });
}

function placeCup() {
  // a new distance every time, so the right charge keeps changing
  let next;
  do next = .12 + Math.random() * .76; while (Math.abs(next - ideal) < .18);
  ideal = next;
  // the finger shows up a little off line, on one side or the other
  angle = (Math.random() < .5 ? -1 : 1) * (.12 + Math.random() * .28);
  startX = lean() + reach(ideal);
  body.reset();
  body.pos.set(startX, topY() + COM, 0);
  $('last').hidden = true;
}

function say(text) {
  $('msg').textContent = text;
  $('msg').classList.toggle('on', !!text);
}
function go(next) { state = next; clock = 0; }

function press() {
  if (!audio) try { audio = new AudioContext(); } catch {}
  audio?.resume?.();
  if (state !== 'ready') return;
  charge = 0; say(''); go('charging');
}
// drag while charging to slide the finger round the lip
const ray = new THREE.Raycaster(), lipPlane = new THREE.Plane(V(0, 1, 0), 0);
const pointer = new THREE.Vector2(), was = V(), now = V();
let grab = null;                   // last pointer position while held
function onLip(x, y, out) {
  ray.setFromCamera(pointer.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
  return ray.ray.intersectPlane(lipPlane, out);
}
const nudge = d => angle = THREE.MathUtils.clamp(angle + d, -.7, .7);
function drag(e) {
  if (state !== 'charging' || !grab) return;
  lipPlane.constant = -(standY + HEIGHT);
  if (onLip(grab.x, grab.y, was) && onLip(e.clientX, e.clientY, now))
    nudge(((now.z - was.z) * Math.cos(angle) - (now.x - was.x) * Math.sin(angle)) * .15);
  grab = { x: e.clientX, y: e.clientY };
}

function release() {
  if (state !== 'charging') return;
  go('striking');
  $('last').style.left = power * 100 + '%';
  $('last').hidden = false;
  from.copy(hand.position); fromTilt = hand.rotation.z;
}
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button) return;
  renderer.domElement.setPointerCapture(e.pointerId);
  grab = { x: e.clientX, y: e.clientY };
  press();
});
renderer.domElement.addEventListener('pointermove', drag);
addEventListener('pointerup', release);
addEventListener('pointercancel', () => { if (state === 'charging') { go('ready'); $('fill').style.width = 0; } });
addEventListener('keydown', e => {
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); press(); }
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); nudge(e.code === 'ArrowUp' ? -.04 : .04); }
});
addEventListener('keyup', e => { if (e.code === 'Space') release(); });
addEventListener('contextmenu', e => e.preventDefault());

const REST = V(R_LID + .25, HEIGHT + .75, 0);
const HIT = V(R_LID + .12, HEIGHT + .2, 0);
const from = V(), target = V(), base = V();
const UP = V(0, 1, 0);
hand.rotation.order = 'YXZ';
// a hand position given for a finger at angle 0, swung round to the current angle
const aimed = p => target.copy(p).applyAxisAngle(UP, -angle).add(base);
// short dashes showing which way the cup will go
const guide = new THREE.Group();
const dash = new THREE.PlaneGeometry(.34, .12).rotateX(-Math.PI / 2);
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(dash, new THREE.MeshBasicMaterial({ color: 0x1f4e8c, transparent: true, opacity: .8 - i * .22 }));
  m.position.x = -(R_LID + .5 + i * .6);
  guide.add(m);
}
scene.add(guide);
let fromTilt = 0;

// keep the tower if the page is reloaded by a new published version
const hot = window.claude?.hot;
function restore(data) {
  for (const x of data?.tower ?? []) {
    stack(x);
  }
  $('streak').textContent = tower.length;
  placeCup();
  standY = topY();
  base.set(startX, standY, 0);
  hand.position.copy(aimed(REST));
  hand.rotation.y = -angle;
}
hot?.snapshot?.(() => ({ tower: tower.map(c => c.x) }));
if (hot?.ready) hot.ready(restore); else restore(hot?.data);

const landing = { x: 0, z: 0, offset: 0, quat: new THREE.Quaternion() };

function land(off, dx) {
  landing.x = body.pos.x;
  landing.z = body.pos.z;
  landing.quat.copy(body.quat);
  landing.offset = dx * .5;        // off-centre landings make the tower lean
  const perfect = off < .22;
  const n = tower.length + 1;
  say(n === 4 ? 'It starts to sway…' : perfect ? 'PERFECT!' : 'STACKED!');
  chime(n);
  noise(900, .1, .5);
  burst(body.pos, perfect ? 70 : 30);
  if (n > best) {
    best = n; $('best').textContent = best;
    try { localStorage.setItem('sapooto-tower', best); } catch {}
  }
  $('streak').textContent = n;
  go('landing');
}

// the run is over: every cup, including the one in the air, is now loose
function collapse(why, hitTower) {
  say(why);
  noise(400, .5, .9);
  const n = tower.length;
  const way = Math.random() * Math.PI * 2;
  tower.forEach(({ mesh, body: b }, i) => {
    // knocked along the throw if hit; otherwise the table gets a shake
    const k = (i + 1) / n;
    const push = hitTower ? V(-2.5 * k, 0, (Math.random() - .5) * 2 * k)
      : V(Math.cos(way) * 3 * k, 0, Math.sin(way) * 3 * k);
    b.launch(push, V(push.z * .5, 0, -push.x * .5));
    fallen.push({ mesh, body: b });
  });
  tower.length = 0;
  post.pos.set(startX, 0, 0);
  post.shape.y1 = standY;
  $('streak').textContent = 0;
  go('crashing');
}

// has the falling cup reached the top of the tower?
const corner = new THREE.Vector3();
function touching() {
  // on the coaster the table may already have stopped the fall this step
  if (body.vel.y >= 0 && !(body.impact > 0 && clock > .2)) return false;
  let low = Infinity;
  for (const y of [-COM, HEIGHT - COM])
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, r = y < 0 ? R_BASE : R_LID;
      corner.set(Math.cos(a) * r, y, Math.sin(a) * r).applyQuaternion(body.quat);
      low = Math.min(low, corner.y);
    }
  return body.pos.y + low <= topY() + .002;
}

function update(dt) {
  clock += dt; time += dt;
  let tilt = -.12;
  const waiting = state === 'ready' || state === 'charging' || state === 'striking';
  if (state === 'ready' || state === 'charging') {
    standY += (topY() - standY) * (1 - Math.exp(-10 * dt));
    body.pos.y = standY + COM;
  }
  base.set(startX, standY, 0);
  aimed(REST);
  hand.rotation.y = -angle;
  guide.visible = waiting;
  guide.position.set(startX, standY + .08, 0);
  guide.rotation.y = -angle;

  if (state === 'charging') {
    // the meter bounces back and forth, and gets quicker as the tower grows
    charge += dt * Math.min(.75 + .03 * tower.length, 1.3);
    power = 1 - Math.abs((charge % 2) - 1);
    $('fill').style.width = power * 100 + '%';
    const shake = power * .04;
    target.x += .9 * power * Math.cos(angle) + (Math.random() - .5) * shake;
    target.z += .9 * power * Math.sin(angle);
    target.y += 2 * power + (Math.random() - .5) * shake;
    tilt = -.12 - .55 * power;
    hand.position.lerp(target, 1 - Math.exp(-20 * dt));
    hand.rotation.z += (tilt - hand.rotation.z) * (1 - Math.exp(-20 * dt));
  } else if (state === 'striking') {
    const k = Math.min(clock / .09, 1);
    hand.position.lerpVectors(from, aimed(HIT), k * k);
    hand.rotation.z = fromTilt + (.12 - fromTilt) * k * k;
    if (k === 1) {
      const f = flick(power, ideal, angle);
      body.launch(f.vel, f.omega);
      noise(2600, .09, .5 + power * .5);
      navigator.vibrate?.(30);
      go('flying');
    }
  } else {
    if (state === 'flying' && clock < .12) { aimed(HIT).y -= .4; tilt = .25; }
    else if (!waiting) { target.set(startX + 5, standY + 2.6, 1.5); tilt = -.1; }
    hand.position.lerp(target, 1 - Math.exp(-(clock < .12 ? 30 : 7) * dt));
    hand.rotation.z += (tilt - hand.rotation.z) * (1 - Math.exp(-12 * dt));
  }

  if (state === 'flying') {
    post.pos.set(startX, 0, 0);
    post.shape.y1 = standY;
    for (let i = 0; i < 8 && state === 'flying'; i++) {
      body.step(dt / 8);
      const dx = body.pos.x - targetX();
      const dz = body.pos.z, off = Math.hypot(dx, dz);
      const why = off < .75 ? 'Bad angle!' : Math.abs(dz) > Math.abs(dx) ? 'Off to the side!' : dx > 0 ? 'Too short!' : 'Too far!';
      if (off < .75 && body.up().y > .75 && touching()) land(off, dx);
      else if (tower.some(c => overlaps(body, c.body))) collapse(why, true);
      // missed everything: the table, or back down on the stand
      else if ((body.impact > 0 && clock > .2) || (body.vel.y < 0 && standY > .05 && overlaps(body, post))) collapse(why, false);
    }
  }

  if (state === 'landing') {
    const k = Math.min(clock / .25, 1);
    const rest = lean() + landing.offset;
    body.pos.set(THREE.MathUtils.lerp(landing.x, rest + sway(tower.length), k),
      topY() + COM + Math.sin(Math.PI * k) * .25, landing.z * (1 - k));
    body.quat.slerpQuaternions(landing.quat, new THREE.Quaternion(), k);
    if (clock > .7) {
      stack(rest);
      placeCup(); say(''); $('fill').style.width = 0; go('ready');
    }
  }

  if (state === 'crashing') {
    const loose = [body, ...fallen.map(f => f.body)];
    let hardest = 0;
    for (let i = 0; i < 8; i++) {
      for (const b of loose) { b.step(dt / 8); hardest = Math.max(hardest, b.impact); }
      for (let a = 0; a < loose.length; a++) {
        for (let b = a + 1; b < loose.length; b++) collide(loose[a], loose[b]);
        if (post.shape.y1 > .05) collide(loose[a], post);
      }
    }
    if (hardest > 3) noise(700, .08, Math.min(hardest / 14, .6));
    for (const f of fallen) { f.mesh.position.copy(f.body.pos); f.mesh.quaternion.copy(f.body.quat); }
    if (clock > 3) {
      for (const f of fallen) scene.remove(f.mesh);
      fallen.length = 0;
      placeCup(); standY = 0; say(''); $('fill').style.width = 0; go('ready');
    }
  }

  cup.position.copy(body.pos);
  cup.quaternion.copy(body.quat);
  tower.forEach((c, i) => {
    c.body.pos.set(c.x + sway(i + 1), i * STEP + COM, 0);
    c.mesh.position.copy(c.body.pos);
  });
  stand.visible = standY > .05;
  stand.scale.y = Math.max(standY, .01);
  stand.position.set(startX, standY / 2, 0);

  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.v.y -= 14 * dt; c.v.multiplyScalar(1 - dt);
    c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += dt * 9; c.m.rotation.y += dt * 7;
    if ((c.life -= dt) < 0) { scene.remove(c.m); confetti.splice(i, 1); }
  }
}

// Frame the tower and the launch stand together. Tall screens look along the
// throw at an angle so both still fit.
const look = V(reach(.4) / 2, .8, 0);
let dist = 16;
function follow(dt) {
  const gap = startX - lean(), yaw = camera.aspect < 1 ? 1.0 : 0;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const want = Math.max(13, (gap * Math.cos(yaw) + 7) / (2 * tan * camera.aspect));
  const k = 1 - Math.exp(-4 * dt);
  dist += (want - dist) * k;
  look.x += ((startX + lean()) / 2 + .9 - look.x) * k;
  look.y += (topY() + .9 - look.y) * k;
  camera.position.set(look.x + Math.sin(yaw) * dist * .86, look.y + dist * .5, Math.cos(yaw) * dist * .86);
  camera.lookAt(look);
  sun.position.set(look.x + 6, look.y + 11, -2);
  sun.target.position.copy(look);
}

let last = performance.now(), acc = 0;
renderer.setAnimationLoop(now => {
  acc += Math.min((now - last) / 1000, .1);
  last = now;
  // fixed timestep, so the same charge gives the same flip on every screen
  while (acc >= 1 / 60) { update(1 / 60); follow(1 / 60); acc -= 1 / 60; }
  renderer.render(scene, camera);
});
