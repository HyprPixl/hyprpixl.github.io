import * as THREE from 'three';
import { Body, collide, flick, COM, HEIGHT, R_BASE, R_TOP, R_LID } from './physics.js';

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

// ---------- placed cups and the launch pad ----------
const template = makeCup();
const cups = [];                   // every cup that landed; they never move again
const SHAPE = { y0: -COM, y1: HEIGHT - COM, r0: R_BASE, r1: R_LID };

const pad = new THREE.Group();     // a saucer on a pole, level with the top of the best stack
const wood = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: .6 });
const saucer = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .24, 48), wood);
saucer.position.y = -.121;
const pole = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, 1, 20), wood);
saucer.castShadow = pole.castShadow = true;
saucer.receiveShadow = true;
pad.add(saucer);
scene.add(pad, pole);
const padShape = { pos: V(0, 0, 0), quat: new THREE.Quaternion(), shape: { y0: -.24, y1: 0, r0: 1.3, r1: 1.3 } };

// ---------- game ----------
const body = new Body();           // the cup in play
let state = 'ready', clock = 0, charge = 0, power = 0, best = 0, angle = 0, loft = 0;
let startX = 7, startZ = 0, standY = 0;
try { best = +localStorage.getItem('sapooto-high') || 0; } catch {}
$('best').textContent = best;

// the highest cup (the newest, on a tie)
const top = () => cups.reduce((a, c) => !a || c.level >= a.level ? c : a, null);
const height = () => cups.length ? top().level + 1 : 0;

function addCup(x, level, z, yaw) {
  const mesh = template.clone(); scene.add(mesh);
  const c = { mesh, level, shape: SHAPE, pos: V(x, level * HEIGHT + COM, z),
    quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw) };
  mesh.position.copy(c.pos); mesh.quaternion.copy(c.quat);
  cups.push(c);
  $('streak').textContent = height();
}

function placeCup() {
  const t = top(), y = height() * HEIGHT;
  startZ = t ? t.pos.z : 0;
  // a slightly different run-up every time, clear of anything as tall as the pad
  for (let i = 0; i < 20; i++) {
    startX = (t ? t.pos.x : 0) + 4.5 + Math.random() * 5 + (i > 10 ? i - 10 : 0);
    if (!cups.some(c => c.pos.y + SHAPE.y1 > y - .3 && Math.hypot(c.pos.x - startX, c.pos.z - startZ) < 2.6)) break;
  }
  // the finger shows up a little off line, on one side or the other
  angle = (Math.random() < .5 ? -1 : 1) * (.12 + Math.random() * .28);
  body.reset();
  body.pos.set(startX, y + COM, startZ);
  cup.visible = true;
  cup.scale.setScalar(1);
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
// drag while charging: round the lip to aim, in and out to shape the arc
const ray = new THREE.Raycaster(), lipPlane = new THREE.Plane(V(0, 1, 0), 0);
const pointer = new THREE.Vector2(), was = V(), now = V();
let grab = null;                   // last pointer position while held
function onLip(x, y, out) {
  ray.setFromCamera(pointer.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
  return ray.ray.intersectPlane(lipPlane, out);
}
const nudge = d => angle = THREE.MathUtils.clamp(angle + d, -.7, .7);
const lift = d => loft = THREE.MathUtils.clamp(loft + d, -1, 1);
function drag(e) {
  if (state !== 'charging' || !grab) return;
  lipPlane.constant = -(standY + HEIGHT);
  if (onLip(grab.x, grab.y, was) && onLip(e.clientX, e.clientY, now)) {
    const dx = now.x - was.x, dz = now.z - was.z;
    nudge((dz * Math.cos(angle) - dx * Math.sin(angle)) * .15);
    lift(-(dx * Math.cos(angle) + dz * Math.sin(angle)) * .4);   // toward the cup = steeper
  }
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
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); lift(e.code === 'ArrowLeft' ? .1 : -.1); }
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
// dots along the very start of the arc: they show its direction and steepness,
// not where the cup will end up
const dot = new THREE.SphereGeometry(.09, 12, 8);
const guide = new THREE.Group();
for (let i = 0; i < 5; i++)
  guide.add(new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: 0x1f4e8c, transparent: true, opacity: .85 - i * .14 })));
scene.add(guide);
function drawGuide() {
  const { vel } = flick(state === 'charging' ? power : .5, angle, loft);
  guide.children.forEach((m, i) => {
    const t = .08 + i * .035;
    m.position.set(startX + vel.x * t, standY + HEIGHT + vel.y * t - 11 * t * t, startZ + vel.z * t);
  });
}
// the finger reaches further onto the lid for a steeper flick
const reachIn = p => aimed(p).addScaledVector(V(Math.cos(angle), 0, Math.sin(angle)), -.4 * loft);
let fromTilt = 0;


// keep the cups if the page is reloaded by a new published version
const hot = window.claude?.hot;
function restore(data) {
  for (const c of data?.cups ?? []) addCup(...c);
  placeCup();
  standY = height() * HEIGHT;
  base.set(startX, standY, startZ);
  hand.position.copy(aimed(REST));
  hand.rotation.y = -angle;
}
hot?.snapshot?.(() => ({ cups: cups.map(c => [c.pos.x, c.level, c.pos.z, 2 * Math.atan2(c.quat.y, c.quat.w)]) }));
if (hot?.ready) hot.ready(restore); else restore(hot?.data);

function newTable() {
  for (const c of cups) scene.remove(c.mesh);
  cups.length = 0;
  $('streak').textContent = 0;
  placeCup(); say(''); $('fill').style.width = 0; go('ready');
}
$('reset').addEventListener('click', e => { e.currentTarget.blur(); newTable(); });

const kept = { pos: V(), quat: new THREE.Quaternion(), from: V(), turn: new THREE.Quaternion(), level: 0, yaw: 0 };

// the cup came to rest the right way up: it stays
function keep() {
  kept.level = Math.max(0, Math.round((body.pos.y - COM) / HEIGHT));
  kept.from.copy(body.pos);
  kept.turn.copy(body.quat);
  kept.yaw = 2 * Math.atan2(body.quat.y, body.quat.w);
  kept.quat.setFromAxisAngle(UP, kept.yaw);
  kept.pos.set(body.pos.x, kept.level * HEIGHT + COM, body.pos.z);
  const n = kept.level + 1, record = n > best;
  say(record && n > 1 ? `New best: ${n} high!` : n > 1 ? `${n} high!` : 'Landed!');
  chime(n);
  burst(kept.pos, record ? 70 : 25);
  if (record) {
    best = n; $('best').textContent = best;
    try { localStorage.setItem('sapooto-high', best); } catch {}
  }
  go('keeping');
}

function miss() {
  say(body.up().y < -.8 ? 'Butter side down' : 'Not quite');
  go('missed');
}

function update(dt) {
  clock += dt;
  let tilt = -.12;
  const waiting = state === 'ready' || state === 'charging' || state === 'striking';
  if (state === 'ready' || state === 'charging') {
    standY += (height() * HEIGHT - standY) * (1 - Math.exp(-10 * dt));
    body.pos.y = standY + COM;
  }
  base.set(startX, standY, startZ);
  reachIn(REST);
  hand.rotation.y = -angle;
  guide.visible = waiting;
  drawGuide();

  if (state === 'charging') {
    // the meter bounces back and forth, and gets quicker as the stack grows
    charge += dt * Math.min(.75 + .02 * height(), 1.2);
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
    hand.position.lerpVectors(from, reachIn(HIT), k * k);
    hand.rotation.z = fromTilt + (.12 - fromTilt) * k * k;
    if (k === 1) {
      const f = flick(power, angle, loft);
      body.launch(f.vel, f.omega);
      noise(2600, .09, .5 + power * .5);
      navigator.vibrate?.(30);
      go('flying');
    }
  } else {
    if (state === 'flying' && clock < .12) { reachIn(HIT).y -= .4; tilt = .25; }
    else if (!waiting) { target.set(startX + 5, standY + 2.6, startZ + 1.5); tilt = -.1; }
    hand.position.lerp(target, 1 - Math.exp(-(clock < .12 ? 30 : 7) * dt));
    hand.rotation.z += (tilt - hand.rotation.z) * (1 - Math.exp(-12 * dt));
  }

  if (state === 'flying') {
    padShape.pos.set(startX, standY, startZ);
    let hardest = 0;
    for (let i = 0; i < 8; i++) {
      body.step(dt / 8);
      let supported = body.grounded;
      for (const c of cups) if (collide(body, c)) supported = true;
      // it can fall back onto the pad, which doesn't count
      if (standY > .05 && clock > .25 && collide(body, padShape)) supported = true;
      hardest = Math.max(hardest, body.impact);
      body.rest(dt / 8, supported);
    }
    if (hardest > 2) noise(700, .08, Math.min(hardest / 12, .7));
    if (body.asleep || clock > 6) {
      const onPad = standY > .05 && Math.abs(body.pos.y - COM - standY) < .3
        && Math.hypot(body.pos.x - startX, body.pos.z - startZ) < 2;
      if (body.up().y > .97 && !onPad && body.vel.length() < 1) keep(); else miss();
    }
  }

  if (state === 'keeping') {
    const k = Math.min(clock / .15, 1);
    body.pos.lerpVectors(kept.from, kept.pos, k);
    body.quat.slerpQuaternions(kept.turn, kept.quat, k);
    if (clock > .7) {
      addCup(kept.pos.x, kept.level, kept.pos.z, kept.yaw);
      placeCup(); say(''); $('fill').style.width = 0; go('ready');
    }
  }

  if (state === 'missed') {
    cup.scale.setScalar(Math.max(.01, 1 - Math.max(0, clock - .6) / .25));
    if (clock > .85) {
      placeCup(); say(''); $('fill').style.width = 0; go('ready');
    }
  }

  cup.position.copy(body.pos);
  cup.quaternion.copy(body.quat);
  pad.visible = pole.visible = standY > .05;
  pad.position.set(startX, standY, startZ);
  pole.scale.y = Math.max(standY - .12, .01);
  pole.position.set(startX, pole.scale.y / 2, startZ);

  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.v.y -= 14 * dt; c.v.multiplyScalar(1 - dt);
    c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += dt * 9; c.m.rotation.y += dt * 7;
    if ((c.life -= dt) < 0) { scene.remove(c.m); confetti.splice(i, 1); }
  }
}

// Frame the best stack and the launch pad together. Tall screens look along the
// throw at an angle so both still fit.
const look = V(3.5, .8, 0);
let dist = 16;
function follow(dt) {
  const t = top(), tx = t ? t.pos.x : startX - 7;
  const gap = startX - tx, yaw = camera.aspect < 1 ? .7 : 0;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const want = Math.max(13, (gap * Math.cos(yaw) + 7) / (2 * tan * camera.aspect));
  const k = 1 - Math.exp(-4 * dt);
  dist += (want - dist) * k;
  look.x += ((startX + tx) / 2 + .9 - look.x) * k;
  look.y += (standY + .9 - look.y) * k;
  look.z += (startZ - look.z) * k;
  camera.position.set(look.x + Math.sin(yaw) * dist * .86, look.y + dist * .5, look.z + Math.cos(yaw) * dist * .86);
  camera.lookAt(look);
  sun.position.set(look.x + 6, look.y + 11, look.z - 2);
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
