// A tiny rigid body: a convex set of points colliding with the table (y = 0).
import { Vector3, Quaternion, Matrix3 } from 'three';

export const R_BASE = 0.82, R_TOP = 1.0, R_LID = 1.18, HEIGHT = 0.85;
export const COM = 0.4;            // centre of mass height above the base
const GRAVITY = 22;

const points = [];
for (const [r, y, n] of [[R_BASE, 0, 32], [R_TOP, HEIGHT - .12, 24], [R_LID, HEIGHT, 32]])
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    points.push(new Vector3(Math.cos(a) * r, y - COM, Math.sin(a) * r));
  }

const INV_I = new Vector3(1 / 0.36, 1 / 0.52, 1 / 0.36); // per unit mass

export class Body {
  pos = new Vector3(0, COM, 0);
  quat = new Quaternion();
  vel = new Vector3();
  omega = new Vector3();
  asleep = true;
  still = 0;
  impact = 0;                      // hardest hit during the last step

  reset() {
    this.pos.set(0, COM, 0); this.quat.identity();
    this.vel.set(0, 0, 0); this.omega.set(0, 0, 0);
    this.asleep = true;
  }
  launch(vel, omega) {
    this.vel.copy(vel); this.omega.copy(omega);
    this.asleep = false; this.still = 0;
  }
  up() { return new Vector3(0, 1, 0).applyQuaternion(this.quat); }

  invInertia(v) {
    const q = this.quat.clone().invert();
    return v.clone().applyQuaternion(q).multiply(INV_I).applyQuaternion(this.quat);
  }

  step(dt) {
    this.impact = 0;
    if (this.asleep) return;
    this.vel.y -= GRAVITY * dt;
    this.pos.addScaledVector(this.vel, dt);
    const w = this.omega.length();
    if (w > 1e-6)
      this.quat.premultiply(new Quaternion().setFromAxisAngle(this.omega.clone().divideScalar(w), w * dt)).normalize();

    const contacts = [];
    let deepest = 0;
    for (const p of points) {
      const r = p.clone().applyQuaternion(this.quat);
      const y = this.pos.y + r.y;
      if (y < 0.002) { contacts.push({ r, jn: 0 }); deepest = Math.min(deepest, y); }
    }
    this.pos.y -= deepest;
    if (!contacts.length) return;

    for (let iter = 0; iter < 8; iter++) {
      for (const c of contacts) {
        const vp = this.omega.clone().cross(c.r).add(this.vel);
        if (iter === 0) this.impact = Math.max(this.impact, -vp.y);
        // normal impulse (a little bounce on hard hits only)
        const bounce = iter === 0 && vp.y < -2 ? -vp.y * 0.12 : 0;
        const dj = this.effective(c.r, new Vector3(0, 1, 0)) * (bounce - vp.y);
        const jn = Math.max(c.jn + dj, 0);
        this.apply(c.r, new Vector3(0, jn - c.jn, 0));
        c.jn = jn;
        // friction
        const vt = this.omega.clone().cross(c.r).add(this.vel).setY(0);
        const speed = vt.length();
        if (speed < 1e-5) continue;
        const t = vt.divideScalar(speed);
        const jt = Math.min(speed * this.effective(c.r, t), 0.8 * c.jn);
        this.apply(c.r, t.multiplyScalar(-jt));
      }
    }
    // rolling resistance so it settles
    this.omega.multiplyScalar(1 - 1.6 * dt);
    this.vel.x *= 1 - 1.5 * dt; this.vel.z *= 1 - 1.5 * dt;

    if (this.vel.length() < 0.25 && this.omega.length() < 0.35) this.still += dt;
    else this.still = 0;
    if (this.still > 0.3) { this.asleep = true; this.vel.set(0, 0, 0); this.omega.set(0, 0, 0); }
  }
  effective(r, n) {
    const rn = r.clone().cross(n);
    return 1 / (1 + rn.dot(this.invInertia(rn)));
  }
  apply(r, j) {
    this.vel.add(j);
    this.omega.add(this.invInertia(r.clone().cross(j)));
  }
}

// How far a charge of 0..1 throws the cup (both ends at the same height).
export const reach = power => 2 + 10 * power;

// A flick toward -x. The struck side (+x) goes down. `ideal` is the charge that
// reaches the tower; at that charge the cup makes exactly one turn.
export function flick(power, ideal) {
  const up = 7.5 + 4.5 * power, air = 2 * up / GRAVITY;
  return {
    vel: new Vector3(-reach(power) / air, up, 0),
    omega: new Vector3(0, 0, -2 * Math.PI / air * (1 + (power - ideal))),
  };
}
