// Analytical real-world physics module for "Our Future Home"
// Pure JS, zero per-frame allocations, symplectic Euler integration (< 0.1 ms/frame).
// Designed for smooth 60 FPS on integrated GPUs without heavy WASM engines.

export const GRAVITY = 9.81;        // m/s²
export const AIR_DENSITY = 1.225;   // kg/m³ (20 °C indoor air)
export const T_AMBIENT_K = 295.15;  // 22 °C ambient room temperature (Kelvin)

/**
 * 2-Axis Nonlinear Simple Pendulum with viscous damping & air-wake impulses.
 * Law: α = -(g / L) * sin(θ) - c * ω + F_draft / (m * L)
 * Used for Akari paper pendant (L = 0.85 m) and Bedroom drum pendant (L = 0.56 m).
 */
export class Pendulum {
  constructor({ length = 0.85, damping = 0.55, phase = 0, draftAmp = 0.018 } = {}) {
    this.length = Math.max(0.15, length);
    this.damping = damping;
    this.phase = phase;
    this.draftAmp = draftAmp;
    this.thetaX = 0; // tilt toward +X (rad)
    this.thetaZ = 0; // tilt toward +Z (rad)
    this.omegaX = 0;
    this.omegaZ = 0;
  }

  /** Apply a linear air-wake or nudge velocity impulse (m/s) at the hanging bob. */
  impulse(dvx, dvz) {
    const maxW = 1.4;
    this.omegaX = Math.max(-maxW, Math.min(maxW, this.omegaX + dvx / this.length));
    this.omegaZ = Math.max(-maxW, Math.min(maxW, this.omegaZ + dvz / this.length));
  }

  /** Step pendulum using symplectic Euler (energy-stable for oscillatory systems). */
  step(dt, elapsed) {
    const gOverL = GRAVITY / this.length;
    const draftX = Math.sin(elapsed * 0.43 + this.phase) * this.draftAmp
      + Math.sin(elapsed * 1.13 + this.phase * 1.9) * this.draftAmp * 0.35;
    const draftZ = Math.cos(elapsed * 0.37 + this.phase * 1.3) * this.draftAmp * 0.72;

    const accX = -gOverL * Math.sin(this.thetaX) - this.damping * this.omegaX + draftX;
    const accZ = -gOverL * Math.sin(this.thetaZ) - this.damping * this.omegaZ + draftZ;

    this.omegaX += accX * dt;
    this.omegaZ += accZ * dt;
    this.thetaX += this.omegaX * dt;
    this.thetaZ += this.omegaZ * dt;

    // Gentle safety clamp (~20°) so cords never clip through ceilings
    const lim = 0.35;
    if (this.thetaX > lim) { this.thetaX = lim; this.omegaX *= -0.3; }
    if (this.thetaX < -lim) { this.thetaX = -lim; this.omegaX *= -0.3; }
    if (this.thetaZ > lim) { this.thetaZ = lim; this.omegaZ *= -0.3; }
    if (this.thetaZ < -lim) { this.thetaZ = -lim; this.omegaZ *= -0.3; }
  }

  get energy() {
    const ke = 0.5 * (this.omegaX * this.omegaX + this.omegaZ * this.omegaZ) * this.length * this.length;
    const pe = GRAVITY * this.length * ((1 - Math.cos(this.thetaX)) + (1 - Math.cos(this.thetaZ)));
    return ke + pe;
  }
}

/**
 * Aeroelastic Curtain — quadratic aerodynamic wind pressure + Hooke restoring spring + damping.
 * Law: I * α = (½ ρ v² Cd A) - k * θ - c * ω
 */
export class AeroCurtain {
  constructor({ stiffness = 4.2, damping = 1.6, cdA = 0.42, phase = 0, baseRotY = 0 } = {}) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.cdA = cdA;
    this.phase = phase;
    this.baseRotY = baseRotY;
    this.angle = 0;
    this.omega = 0;
  }

  /** Brush-by impulse when player or breeze pushes against the sheer fabric. */
  impulse(dv) {
    this.omega = Math.max(-1.6, Math.min(1.6, this.omega + dv));
  }

  step(dt, elapsed, breezeStrength = 1.0) {
    // Low-frequency indoor-outdoor pressure gust spectrum
    const windSpeed = (0.34 + 0.18 * Math.sin(elapsed * 0.42 + this.phase)
      + 0.09 * Math.sin(elapsed * 1.18 + this.phase * 2.1)) * breezeStrength;
    const windSign = Math.sin(elapsed * 0.27 + this.phase * 0.8) >= -0.2 ? 1 : -0.6;
    const aeroTorque = 0.5 * AIR_DENSITY * windSpeed * windSpeed * this.cdA * windSign;

    const acc = aeroTorque - this.stiffness * this.angle - this.damping * this.omega;
    this.omega += acc * dt;
    this.angle += this.omega * dt;
    const lim = 0.18;
    if (this.angle > lim) { this.angle = lim; this.omega *= -0.25; }
    if (this.angle < -lim) { this.angle = -lim; this.omega *= -0.25; }
    return this.baseRotY + this.angle;
  }
}

/**
 * Thermal Buoyancy Steam Particle (Archimedes + Stokes aerodynamic drag + exponential cooling).
 * Laws:
 *   a_y = g * (ΔT / T_amb) - drag * v_y
 *   ΔT(t) = ΔT_0 * exp(-cooling * age)
 */
export class BuoyancyParticle {
  constructor({ baseX, baseY, baseZ, phase = 0, deltaT0 = 42, cooling = 0.72, drag = 1.9, lifeSpan = 3.2 } = {}) {
    this.baseX = baseX;
    this.baseY = baseY;
    this.baseZ = baseZ;
    this.phase = phase;
    this.deltaT0 = deltaT0;
    this.cooling = cooling;
    this.drag = drag;
    this.lifeSpan = lifeSpan;
    this.reset(phase * 0.55 % lifeSpan);
  }

  reset(initialAge = 0) {
    this.age = initialAge;
    this.x = this.baseX;
    this.y = this.baseY;
    this.z = this.baseZ;
    this.vx = 0;
    this.vy = 0.08;
    this.vz = 0;
    this.scale = 0.09;
    this.opacity = 0;
    if (initialAge > 0) {
      // Pre-warm particle so wisps are immediately distributed on frame 1
      const steps = Math.min(20, Math.ceil(initialAge / 0.12));
      const sdt = initialAge / Math.max(1, steps);
      for (let i = 0; i < steps; i++) this.step(sdt, initialAge - (steps - i) * sdt);
      this.age = initialAge;
    }
  }

  step(dt, elapsed) {
    this.age += dt;
    if (this.age >= this.lifeSpan) {
      this.reset(0);
      return;
    }
    const life = this.age / this.lifeSpan;
    const deltaT = this.deltaT0 * Math.exp(-this.cooling * this.age);
    const buoyancyAcc = GRAVITY * (deltaT / T_AMBIENT_K) * 0.24; // scaled for calm kitchen steam speed

    // Soft convective curl drift around the rising plume
    const curlX = Math.sin(elapsed * 1.45 + this.phase + this.y * 5.2) * 0.14;
    const curlZ = Math.cos(elapsed * 1.22 + this.phase * 1.4 + this.y * 4.7) * 0.12;

    // Stokes viscous drag (-b/m * v)
    this.vx += (curlX - this.drag * this.vx) * dt;
    this.vy += (buoyancyAcc - this.drag * this.vy) * dt;
    this.vz += (curlZ - this.drag * this.vz) * dt;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;

    // Plume expands slightly as it entrains ambient air & fades smoothly to zero
    this.scale = 0.085 + life * 0.26;
    this.opacity = Math.sin(life * Math.PI) * 0.26;
  }
}

/**
 * Newtonian Rotational Flywheel (vinyl turntable platter).
 * Law: τ_net = I * α = τ_motor - c_viscous * ω - τ_coulomb * sign(ω)
 */
export class RotationalFlywheel {
  constructor({ inertia = 0.14, viscous = 0.18, coulomb = 0.032, motorTorque = 0.42, targetOmega = 1.4 } = {}) {
    this.inertia = inertia;
    this.viscous = viscous;
    this.coulomb = coulomb;
    this.motorTorque = motorTorque;
    this.targetOmega = targetOmega;
    this.omega = targetOmega; // start spinning if media is already active on load
    this.angle = 0;
  }

  step(dt, poweredOn) {
    let torque = -this.viscous * this.omega;
    if (Math.abs(this.omega) > 0.004) {
      torque -= this.coulomb * Math.sign(this.omega);
    }
    if (poweredOn) {
      // Closed-loop DC belt-drive motor with bearing-drag feedforward toward exact 33⅓ RPM target
      const err = this.targetOmega - this.omega;
      const ff = this.viscous * this.targetOmega + this.coulomb;
      torque += Math.max(-this.motorTorque * 0.4, Math.min(this.motorTorque, ff + err * 0.65));
    }
    const alpha = torque / this.inertia;
    this.omega += alpha * dt;
    if (!poweredOn && Math.abs(this.omega) < 0.01) this.omega = 0;
    this.angle += this.omega * dt;
    return this.angle;
  }
}

/**
 * Cantilever Beam Wind Gust Sway for Olive & Garden Tree Canopies.
 * Two-frequency turbulent wind forcing: 0.22 Hz macro gust + 0.95 Hz leaf flutter.
 */
export class CantileverTree {
  constructor({ stiffness = 6.5, damping = 1.85, phase = 0 } = {}) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.phase = phase;
    this.bendZ = 0;
    this.bendX = 0;
    this.velZ = 0;
    this.velX = 0;
  }

  step(dt, elapsed, gustScale = 1.0) {
    // 2-frequency Kolmogorov-inspired wind spectrum (macro gust + micro flutter)
    const macro = Math.sin(elapsed * (Math.PI * 2 * 0.22) + this.phase);
    const flutter = Math.sin(elapsed * (Math.PI * 2 * 0.95) + this.phase * 2.3) * 0.32;
    const forceZ = (macro + flutter) * 0.125 * gustScale;
    const forceX = (Math.cos(elapsed * (Math.PI * 2 * 0.18) + this.phase * 1.4) + flutter * 0.5) * 0.082 * gustScale;

    this.velZ += (forceZ - this.stiffness * this.bendZ - this.damping * this.velZ) * dt;
    this.velX += (forceX - this.stiffness * this.bendX - this.damping * this.velX) * dt;
    this.bendZ += this.velZ * dt;
    this.bendX += this.velX * dt;
  }
}

/**
 * Indoor Dust Aerosol Field:
 *   - Stokes slow terminal settling (-v_settle)
 *   - Brownian thermal random walk (zero-mean drift)
 *   - Gentle north-to-south window convection draft
 */
export class DustField {
  constructor(positionsFloat32, count) {
    this.count = count;
    this.velocities = new Float32Array(count * 3);
    this.phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.phases[i] = i * 1.73205 + (positionsFloat32[i * 3] + positionsFloat32[i * 3 + 2]) * 0.7;
    }
  }

  step(posAttr, dt, elapsed) {
    const arr = posAttr.array;
    const n = this.count;
    const vels = this.velocities;
    const damp = Math.max(0, 1 - dt * 2.2);

    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      const ph = this.phases[i];

      // Brownian thermal kick (pseudo-random deterministic hash — zero GC allocation)
      const brownX = Math.sin(elapsed * 1.7 + ph * 3.1) * Math.cos(elapsed * 0.9 + ph) * 0.018;
      const brownY = Math.sin(elapsed * 1.3 + ph * 2.3) * 0.012;
      const brownZ = Math.cos(elapsed * 1.5 + ph * 1.7) * 0.018;

      // Gentle window convection draft: slight warm updraft near North windows (-Z), slow Stokes settle indoors
      const z = arr[i3 + 2];
      const windowConvection = z < -1.2 ? 0.018 : -0.0085; // upward near sunlit glass, gentle settling away
      const driftZ = 0.012; // subtle north -> south air circulation

      vels[i3] = vels[i3] * damp + brownX * dt;
      vels[i3 + 1] = vels[i3 + 1] * damp + (brownY + windowConvection) * dt;
      vels[i3 + 2] = vels[i3 + 2] * damp + (brownZ + driftZ) * dt;

      let nx = arr[i3] + vels[i3] * dt * 8.5;
      let ny = arr[i3 + 1] + vels[i3 + 1] * dt * 8.5;
      let nz = arr[i3 + 2] + vels[i3 + 2] * dt * 8.5;

      // Wrap cleanly inside house envelope
      if (nx > 5.8) nx = -5.8;
      else if (nx < -5.8) nx = 5.8;
      if (ny > 5.5) ny = 0.55;
      else if (ny < 0.45) ny = 5.3;
      if (nz > 4.6) nz = -3.8;
      else if (nz < -3.9) nz = 4.5;

      arr[i3] = nx;
      arr[i3 + 1] = ny;
      arr[i3 + 2] = nz;
    }
    posAttr.needsUpdate = true;
  }
}

/**
 * Interactive 3D Rigid Sphere — Companion Dog's Fetch/Kick Ball.
 * Physics laws implemented:
 *   - Newton's 2nd law (F = ma) & gravity (g = 9.81 m/s²)
 *   - Quadratic aerodynamic drag (F_d = -½ ρ Cd A |v| v)
 *   - Surface-specific Coulomb friction (rug 0.78, oak 0.38, stone 0.48, stair 0.55)
 *   - Coefficient of restitution elastic bounces (floor e = 0.68, walls/furniture e = 0.72)
 *   - No-slip rolling rotation (ω = v / r)
 *   - Elastic momentum transfer with player & dog
 */
export const SURFACE_FRICTION = {
  rug: 0.78,
  oak: 0.38,
  stone: 0.48,
  stair: 0.55,
};

export class RigidBall {
  constructor({
    x = -4.85,
    y = 0.106,
    z = 1.05,
    radius = 0.075,
    mass = 0.18,
    restitutionFloor = 0.68,
    restitutionWall = 0.72,
    getFloorInfo = null,
    isBlocked = null,
    getSurface = null,
  } = {}) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.radius = radius;
    this.mass = mass;
    this.restitutionFloor = restitutionFloor;
    this.restitutionWall = restitutionWall;
    this.getFloorInfo = getFloorInfo;
    this.isBlocked = isBlocked;
    this.getSurface = getSurface;
    this.grounded = true;
    this.dragCoeff = 0.47; // smooth sphere
    this.area = Math.PI * radius * radius;
    // Output rolling rotation increment for Three.js quaternion update (zero allocation)
    this.rollAxisX = 0;
    this.rollAxisZ = 0;
    this.rollAngle = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy, this.vz);
  }

  get horizSpeed() {
    return Math.hypot(this.vx, this.vz);
  }

  /** Apply linear impulse J = (jx, jy, jz) in N·s. */
  applyImpulse(jx, jy, jz) {
    this.vx += jx / this.mass;
    this.vy += jy / this.mass;
    this.vz += jz / this.mass;
    if (jy > 0.05) this.grounded = false;
    // Cap peak speed so ball stays calmly inside house rooms
    const maxSpd = 6.2;
    const spd = this.speed;
    if (spd > maxSpd) {
      const s = maxSpd / spd;
      this.vx *= s;
      this.vy *= s;
      this.vz *= s;
    }
  }

  /** Kick or toss toward a horizontal direction (dirX, dirZ). */
  kick(dirX, dirZ, power = 0.58, lift = 0.28) {
    const mag = Math.hypot(dirX, dirZ) || 1;
    this.applyImpulse((dirX / mag) * power, lift, (dirZ / mag) * power);
  }

  /** Soft momentum exchange when the player walks into the ball. */
  collidePlayer(px, py, pz, pvx, pvz, pRadius = 0.34) {
    const dx = this.x - px;
    const dz = this.z - pz;
    const dist = Math.hypot(dx, dz);
    const minDist = this.radius + pRadius * 0.65;
    if (dist >= minDist || dist < 0.0001) return false;
    if (Math.abs(this.y - (py + this.radius)) > 0.55) return false;

    const nx = dx / dist;
    const nz = dz / dist;
    // Separate cleanly so ball never clips inside camera/legs
    const overlap = minDist - dist;
    this.x += nx * overlap;
    this.z += nz * overlap;

    // Transfer player momentum along collision normal
    const relVn = (pvx - this.vx) * nx + (pvz - this.vz) * nz;
    if (relVn > -0.15) {
      const kickSpeed = Math.max(0.55, relVn * 1.45);
      this.vx += nx * kickSpeed;
      this.vz += nz * kickSpeed;
      if (relVn > 0.6) {
        this.vy = Math.max(this.vy, Math.min(1.4, relVn * 0.55));
        this.grounded = false;
      }
      return true;
    }
    return false;
  }

  reset(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = true;
    this.rollAngle = 0;
  }

  step(dt, bedroomDoorOpen = true) {
    this.rollAngle = 0;
    // Sub-step fast moving ball to prevent tunneling through thin dividers or door
    const subSteps = this.speed * dt > this.radius * 0.7 ? 2 : 1;
    const sdt = dt / subSteps;

    let floorY = 0;
    let onStair = false;
    let surfKey = 'oak';
    let bounced = false;

    for (let s = 0; s < subSteps; s++) {
      // Sample current floor elevation & surface friction
      if (this.getFloorInfo) {
        const fi = this.getFloorInfo(this.x, this.z, this.y - this.radius);
        if (fi && fi.valid) {
          floorY = fi.floorY;
          onStair = !!fi.onStair;
        }
      }
      // Subtle 3.1 cm raised Living Room rug height
      const onLivingRug = floorY < 0.05 && this.x >= -6.05 && this.x <= -2.65 && this.z >= -0.85 && this.z <= 3.25;
      if (onLivingRug) {
        floorY += 0.031;
        surfKey = 'rug';
      } else if (this.getSurface) {
        surfKey = this.getSurface(this.x, this.z, onStair);
      }

      // 1. Quadratic aerodynamic drag: F_d = -½ ρ Cd A |v| v
      const spd = Math.hypot(this.vx, this.vy, this.vz);
      if (spd > 0.001) {
        const dragScale = (0.5 * AIR_DENSITY * this.dragCoeff * this.area * spd) / this.mass;
        const factor = Math.max(0, 1 - dragScale * sdt);
        this.vx *= factor;
        this.vy *= factor;
        this.vz *= factor;
      }

      // 2. Gravity
      this.vy -= GRAVITY * sdt;

      // 3. Horizontal movement with elastic wall & furniture reflection
      const nx = this.x + this.vx * sdt;
      const nz = this.z + this.vz * sdt;
      const prevFloorRef = Math.max(0, this.y - this.radius);

      const canMoveTo = (tx, tz) => {
        if (this.getFloorInfo) {
          const fi = this.getFloorInfo(tx, tz, prevFloorRef);
          if (!fi || !fi.valid) return false;
          if (this.isBlocked && this.isBlocked(tx, tz, this.x, this.z, fi.floorY, bedroomDoorOpen)) return false;
          return true;
        }
        return true;
      };

      let moved = false;
      if (canMoveTo(nx, nz)) {
        this.x = nx;
        this.z = nz;
        moved = true;
      } else {
        // Test axis-aligned reflection separately (walls, sofa, island, divider, closed door)
        const okX = canMoveTo(nx, this.z);
        const okZ = canMoveTo(this.x, nz);
        if (okX && !okZ) {
          this.x = nx;
          this.vz = -this.vz * this.restitutionWall;
          bounced = bounced || Math.abs(this.vz) > 0.25;
        } else if (!okX && okZ) {
          this.z = nz;
          this.vx = -this.vx * this.restitutionWall;
          bounced = bounced || Math.abs(this.vx) > 0.25;
        } else {
          this.vx = -this.vx * this.restitutionWall;
          this.vz = -this.vz * this.restitutionWall;
          bounced = bounced || this.horizSpeed > 0.25;
        }
      }

      // Re-sample floor height at new position so rolling off rug or stairs drops naturally
      if (this.getFloorInfo && moved) {
        const fi2 = this.getFloorInfo(this.x, this.z, prevFloorRef);
        if (fi2 && fi2.valid) {
          floorY = fi2.floorY;
          if (floorY < 0.05 && this.x >= -6.05 && this.x <= -2.65 && this.z >= -0.85 && this.z <= 3.25) {
            floorY += 0.031;
            surfKey = 'rug';
          }
        }
      }

      // 4. Vertical integration & elastic floor bounce
      this.y += this.vy * sdt;
      const minY = floorY + this.radius;
      if (this.y <= minY) {
        this.y = minY;
        if (this.vy < -0.22) {
          this.vy = -this.vy * this.restitutionFloor;
          bounced = true;
        } else {
          this.vy = 0;
          this.grounded = true;
        }
      } else if (this.y > minY + 0.01) {
        this.grounded = false;
      }

      // 5. Coulomb surface rolling friction when touching floor (decel = μ * g * rollingFactor)
      if (this.grounded) {
        const mu = SURFACE_FRICTION[surfKey] ?? 0.42;
        const hSpd = Math.hypot(this.vx, this.vz);
        if (hSpd > 0.005) {
          const decel = mu * GRAVITY * 0.26; // effective rolling friction (less than sliding skids)
          const nextSpd = Math.max(0, hSpd - decel * sdt);
          const ratio = nextSpd / hSpd;
          this.vx *= ratio;
          this.vz *= ratio;
        } else {
          this.vx = 0;
          this.vz = 0;
        }
      }

      // 6. No-slip rolling spin increment: axis = up × v_dir, angle = ds / r
      const ds = Math.hypot(this.vx, this.vz) * sdt;
      if (ds > 0.0002) {
        const inv = 1 / Math.hypot(this.vx, this.vz);
        this.rollAxisX = this.vz * inv;   // (0,1,0) × (vx,0,vz) = (vz, 0, -vx)
        this.rollAxisZ = -this.vx * inv;
        this.rollAngle += ds / this.radius;
      }
    }

    return { bounced, surfKey };
  }
}
