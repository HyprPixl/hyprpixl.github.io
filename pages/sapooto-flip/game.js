import * as THREE from 'three';
import { Body, flick, COM, HEIGHT, R_BASE, R_TOP, R_LID } from './physics.js';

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
let distance = 11;
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  distance = Math.max(11, 8 / camera.aspect);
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
const spare = makeCup(); spare.position.set(6, COM, -9); spare.rotation.y = 1.2; scene.add(spare);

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

// ---------- game ----------
const body = new Body();
let state = 'ready', clock = 0, charge = 0, power = 0, spin = 0, streak = 0, best = 0;
try { best = +localStorage.getItem('sapooto-best') || 0; } catch {}
$('best').textContent = best;
// keep the streak if the page is reloaded by a new published version
const hot = window.claude?.hot;
const restore = data => { streak = data?.streak | 0; $('streak').textContent = streak; };
hot?.snapshot?.(() => ({ streak }));
if (hot?.ready) hot.ready(restore); else restore(hot?.data);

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
  press();
});
addEventListener('pointerup', release);
addEventListener('pointercancel', () => { if (state === 'charging') { go('ready'); $('fill').style.width = 0; } });
addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); press(); } });
addEventListener('keyup', e => { if (e.code === 'Space') release(); });
addEventListener('contextmenu', e => e.preventDefault());

const REST = V(R_LID + .25, HEIGHT + .75, 0);
const HIT = V(R_LID + .12, HEIGHT + .2, 0);
const from = V(), target = V();
let fromTilt = 0;
hand.position.copy(REST);
const home = { pos: V(0, 0, 0), quat: new THREE.Quaternion() };

function judge() {
  const turns = Math.round(Math.abs(spin) / (Math.PI * 2));
  const upright = body.up().y > .9;
  if (upright && turns >= 1) {
    streak++;
    say(`${turns > 1 ? (turns === 2 ? 'DOUBLE FLIP!' : turns + '× FLIP!') : 'LANDED IT!'}${streak > 1 ? ' ×' + streak : ''}`);
    chime(streak);
    burst(body.pos, 30 + turns * 30);
    if (streak > best) {
      best = streak; $('best').textContent = best;
      try { localStorage.setItem('sapooto-best', best); } catch {}
    }
  } else {
    say(upright ? 'No flip! More power' : body.up().y < -.9 ? 'Butter side down' : 'So close');
    streak = 0;
  }
  $('streak').textContent = streak;
  go('result');
}

function update(dt) {
  clock += dt;
  let tilt = -.12;
  target.copy(REST);

  if (state === 'charging') {
    // the meter bounces back and forth, and gets quicker as the streak grows
    charge += dt * (.75 + .06 * Math.min(streak, 10));
    power = 1 - Math.abs((charge % 2) - 1);
    $('fill').style.width = power * 100 + '%';
    const shake = power * .04;
    target.set(REST.x + .9 * power + (Math.random() - .5) * shake, REST.y + 2 * power + (Math.random() - .5) * shake, 0);
    tilt = -.12 - .55 * power;
    hand.position.lerp(target, 1 - Math.exp(-20 * dt));
    hand.rotation.z += (tilt - hand.rotation.z) * (1 - Math.exp(-20 * dt));
  } else if (state === 'striking') {
    const k = Math.min(clock / .09, 1);
    hand.position.lerpVectors(from, HIT, k * k);
    hand.rotation.z = fromTilt + (.12 - fromTilt) * k * k;
    if (k === 1) {
      const f = flick(power);
      body.launch(f.vel, f.omega);
      spin = 0;
      noise(2600, .09, .5 + power * .5);
      navigator.vibrate?.(30);
      go('flying');
    }
  } else {
    if (state === 'flying') {
      // follow through, then get out of the way
      if (clock < .12) target.set(HIT.x, HIT.y - .4, 0);
      else target.set(5, 2.6, 1.5);
      tilt = clock < .12 ? .25 : -.1;
    } else if (state === 'result') target.set(5, 2.6, 1.5);
    hand.position.lerp(target, 1 - Math.exp(-(clock < .12 ? 30 : 7) * dt));
    hand.rotation.z += (tilt - hand.rotation.z) * (1 - Math.exp(-12 * dt));
  }

  if (state === 'flying') {
    for (let i = 0; i < 4; i++) {
      body.step(dt / 4);
      spin += body.omega.z * dt / 4;
      if (body.impact > 2) noise(700, .08, Math.min(body.impact / 12, .7));
    }
    if (body.asleep || clock > 7) judge();
  }

  if (state === 'result' && clock > 1.1) {
    home.pos.copy(body.pos); home.quat.copy(body.quat);
    go('returning');
  }
  if (state === 'returning') {
    const k = Math.min(clock / .6, 1), e = k * k * (3 - 2 * k);
    body.pos.lerpVectors(home.pos, V(0, COM, 0), e);
    body.pos.y += Math.sin(Math.PI * e) * 1.4;
    body.quat.slerpQuaternions(home.quat, new THREE.Quaternion(), e);
    if (k === 1) { body.reset(); say(''); $('fill').style.width = 0; go('ready'); }
  }

  cup.position.copy(body.pos);
  cup.quaternion.copy(body.quat);

  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.v.y -= 14 * dt; c.v.multiplyScalar(1 - dt);
    c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += dt * 9; c.m.rotation.y += dt * 7;
    if ((c.life -= dt) < 0) { scene.remove(c.m); confetti.splice(i, 1); }
  }
}

const look = V(.6, .8, 0);
function follow(dt) {
  const x = body.pos.x * .75 + .6 * Math.max(0, 1 - Math.abs(body.pos.x));
  look.x += (x - look.x) * (1 - Math.exp(-5 * dt));
  look.y += (.8 + Math.max(0, body.pos.y - 1) * .6 - look.y) * (1 - Math.exp(-6 * dt));
  camera.position.set(look.x, look.y + distance * .55, distance * .835);
  camera.lookAt(look);
}

let last = performance.now(), acc = 0;
renderer.setAnimationLoop(now => {
  acc += Math.min((now - last) / 1000, .1);
  last = now;
  // fixed timestep, so the same charge gives the same flip on every screen
  while (acc >= 1 / 60) { update(1 / 60); follow(1 / 60); acc -= 1 / 60; }
  renderer.render(scene, camera);
});
