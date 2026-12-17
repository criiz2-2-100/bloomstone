/**
 * BLOOMSTONE — voxelPlayerController
 * First-person movement with swept AABB collision, one-block step-up,
 * jump buffering, coyote time, bob, sprint FOV and a voxel DDA pick.
 */

import * as THREE from 'three';
import { BLOCK } from '../world/blockCatalog.js';

const PLAYER_RADIUS = 0.31;
const PLAYER_HEIGHT = 1.78;
const EYE_HEIGHT = 1.62;
const WALK_SPEED = 4.7;
const SPRINT_SPEED = 7.1;
const GRAVITY = 25;
const JUMP_SPEED = 8.7;
const MOUSE_SENSITIVITY = 0.00215;

const SIGNIFICANT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export class VoxelPlayerController {
  constructor(camera, world, { onFootstep, onJump, onLand } = {}) {
    this.camera = camera;
    this.world = world;
    this.onFootstep = onFootstep;
    this.onJump = onJump;
    this.onLand = onLand;

    this.position = new THREE.Vector3(64.5, 30, 64.5);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.08;
    this.enabled = false;
    this.grounded = false;
    this.wasGrounded = false;
    this.keys = new Set();
    this.jumpBuffer = 0;
    this.coyoteTimer = 0;
    this.walkPhase = 0;
    this.stepDistance = 0;
    this.stepOffset = 0;
    this.landingDip = 0;
    this.roll = 0;
    this.currentFov = 72;
    this.sprinting = false;
    this.speed = 0;
    this.touchForward = 0;
    this.touchStrafe = 0;
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.tempDirection = new THREE.Vector3();

    this.handleKeyDown = (event) => {
      if (!this.enabled) return;
      if (SIGNIFICANT_KEYS.has(event.code)) {
        if (event.code === 'Space') event.preventDefault();
        this.keys.add(event.code);
        if (event.code === 'Space' && !event.repeat) {
          this.jumpBuffer = 0.14;
        }
      }
    };
    this.handleKeyUp = (event) => {
      this.keys.delete(event.code);
    };
    this.handleBlur = () => this.keys.clear();

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.syncCamera(0, true);
  }

  setWorld(world) {
    this.world = world;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.jumpBuffer = 0;
      this.touchForward = 0;
      this.touchStrafe = 0;
    }
  }

  respawn(spawn) {
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.velocity.set(0, 0, 0);
    this.yaw = spawn.yaw ?? 0;
    this.pitch = spawn.pitch ?? -0.04;
    this.grounded = true;
    this.wasGrounded = true;
    this.stepOffset = 0;
    this.landingDip = 0;
    this.walkPhase = 0;
    this.stepDistance = 0;
    this.touchForward = 0;
    this.touchStrafe = 0;
    this.syncCamera(0, true);
  }

  look(deltaX, deltaY) {
    if (!this.enabled) return;
    const dx = THREE.MathUtils.clamp(deltaX, -180, 180);
    const dy = THREE.MathUtils.clamp(deltaY, -180, 180);
    this.yaw -= dx * MOUSE_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * MOUSE_SENSITIVITY, -1.46, 1.46);
  }

  setTouchMove(strafe, forward) {
    this.touchStrafe = THREE.MathUtils.clamp(Number(strafe) || 0, -1, 1);
    this.touchForward = THREE.MathUtils.clamp(Number(forward) || 0, -1, 1);
  }

  requestJump() {
    if (!this.enabled) return;
    this.jumpBuffer = 0.14;
  }

  isBodyBlocked(x, y, z) {
    if (!this.world) return false;
    const minX = Math.floor(x - PLAYER_RADIUS + 0.0001);
    const maxX = Math.floor(x + PLAYER_RADIUS - 0.0001);
    const minY = Math.floor(y + 0.02);
    const maxY = Math.floor(y + PLAYER_HEIGHT - 0.02);
    const minZ = Math.floor(z - PLAYER_RADIUS + 0.0001);
    const maxZ = Math.floor(z + PLAYER_RADIUS - 0.0001);
    for (let bx = minX; bx <= maxX; bx += 1) {
      for (let by = minY; by <= maxY; by += 1) {
        for (let bz = minZ; bz <= maxZ; bz += 1) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  checkGrounded() {
    if (!this.world) return false;
    const y = Math.floor(this.position.y - 0.07);
    const minX = Math.floor(this.position.x - PLAYER_RADIUS + 0.0001);
    const maxX = Math.floor(this.position.x + PLAYER_RADIUS - 0.0001);
    const minZ = Math.floor(this.position.z - PLAYER_RADIUS + 0.0001);
    const maxZ = Math.floor(this.position.z + PLAYER_RADIUS - 0.0001);
    for (let bx = minX; bx <= maxX; bx += 1) {
      for (let bz = minZ; bz <= maxZ; bz += 1) {
        if (this.world.isSolid(bx, y, bz)) return true;
      }
    }
    return false;
  }

  update(dt) {
    const step = Math.min(dt, 0.05);
    if (!this.enabled) {
      this.syncCamera(step, false);
      return;
    }

    const keyForward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const keyStrafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const forwardInput = THREE.MathUtils.clamp(keyForward + this.touchForward, -1, 1);
    const strafeInput = THREE.MathUtils.clamp(keyStrafe + this.touchStrafe, -1, 1);
    this.sprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && forwardInput > 0;

    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const desired = new THREE.Vector3()
      .addScaledVector(this.forward, forwardInput)
      .addScaledVector(this.right, strafeInput);
    if (desired.lengthSq() > 0) desired.normalize();
    const targetSpeed = this.sprinting ? SPRINT_SPEED : WALK_SPEED;
    desired.multiplyScalar(targetSpeed);

    const acceleration = this.grounded ? 16 : 4.2;
    this.velocity.x += (desired.x - this.velocity.x) * Math.min(1, step * acceleration);
    this.velocity.z += (desired.z - this.velocity.z) * Math.min(1, step * acceleration);

    this.jumpBuffer = Math.max(0, this.jumpBuffer - step);
    this.coyoteTimer = this.grounded ? 0.12 : Math.max(0, this.coyoteTimer - step);
    if (this.jumpBuffer > 0 && (this.grounded || this.coyoteTimer > 0)) {
      this.velocity.y = JUMP_SPEED;
      this.jumpBuffer = 0;
      this.coyoteTimer = 0;
      this.grounded = false;
      this.onJump?.();
    }

    this.velocity.y = Math.max(-42, this.velocity.y - GRAVITY * step);
    if (this.grounded && this.velocity.y < 0) this.velocity.y = 0;

    this.moveHorizontally(this.velocity.x * step, this.velocity.z * step);
    this.moveVertically(this.velocity.y * step);

    this.wasGrounded = this.grounded;
    this.grounded = this.checkGrounded();
    if (this.grounded && !this.wasGrounded) {
      const impact = Math.abs(this.velocity.y);
      this.landingDip = Math.min(0.22, 0.045 + impact * 0.008);
      if (impact > 4) this.onLand?.(impact);
      this.velocity.y = 0;
    }

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.speed = horizontalSpeed;
    if (this.grounded && horizontalSpeed > 0.6) {
      this.stepDistance += horizontalSpeed * step;
      this.walkPhase += step * (1.8 + horizontalSpeed * 1.35);
      if (this.stepDistance > 1.45) {
        this.stepDistance = 0;
        const footBlock = this.world.getBlock(
          Math.floor(this.position.x),
          Math.floor(this.position.y - 0.4),
          Math.floor(this.position.z),
        );
        this.onFootstep?.(footBlock);
      }
    } else if (this.grounded) {
      this.walkPhase += step * 0.8;
    }

    this.stepOffset += (0 - this.stepOffset) * Math.min(1, step * 9);
    this.landingDip += (0 - this.landingDip) * Math.min(1, step * 7);
    this.syncCamera(step, false, horizontalSpeed);
  }

  moveHorizontally(deltaX, deltaZ) {
    if (deltaX === 0 && deltaZ === 0) return;
    const p = this.position;
    if (!this.isBodyBlocked(p.x + deltaX, p.y, p.z + deltaZ)) {
      p.x += deltaX;
      p.z += deltaZ;
      return;
    }
    // Attempt a single-block step-up so coastlines and terraces feel walkable.
    if (this.grounded && !this.isBodyBlocked(p.x + deltaX, p.y + 1.02, p.z + deltaZ)) {
      p.y += 1.02;
      p.x += deltaX;
      p.z += deltaZ;
      this.stepOffset -= 1.0;
      return;
    }
    if (!this.isBodyBlocked(p.x + deltaX, p.y, p.z)) {
      p.x += deltaX;
    } else {
      this.velocity.x = 0;
    }
    if (!this.isBodyBlocked(p.x, p.y, p.z + deltaZ)) {
      p.z += deltaZ;
    } else {
      this.velocity.z = 0;
    }
  }

  moveVertically(deltaY) {
    if (deltaY === 0) return;
    const p = this.position;
    const targetY = p.y + deltaY;
    if (!this.isBodyBlocked(p.x, targetY, p.z)) {
      p.y = targetY;
      return;
    }
    if (deltaY < 0) {
      let landingY = Math.ceil(targetY);
      let guard = 0;
      while (this.isBodyBlocked(p.x, landingY, p.z) && guard < 6) {
        landingY += 1;
        guard += 1;
      }
      p.y = landingY;
      this.velocity.y = 0;
    } else {
      let ceilingY = Math.floor(targetY + PLAYER_HEIGHT) - PLAYER_HEIGHT - 0.001;
      let guard = 0;
      while (this.isBodyBlocked(p.x, ceilingY, p.z) && guard < 6) {
        ceilingY -= 1;
        guard += 1;
      }
      p.y = ceilingY;
      this.velocity.y = 0;
    }
  }

  syncCamera(dt, snap = false, speed = 0) {
    const bob = this.grounded ? Math.sin(this.walkPhase * Math.PI * 2) * 0.032 * Math.min(1, speed / 4) : 0;
    const sway = Math.cos(this.walkPhase * Math.PI) * 0.012 * Math.min(1, speed / 4);
    const eyeY = this.position.y + EYE_HEIGHT + bob + this.stepOffset - this.landingDip;
    this.camera.position.set(this.position.x, eyeY, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, this.roll);
    const strafe = this.velocity.x * this.right.x + this.velocity.z * this.right.z;
    const targetRoll = THREE.MathUtils.clamp(-strafe * 0.0035, -0.035, 0.035) + sway * 0.15;
    this.roll += (targetRoll - this.roll) * (snap ? 1 : Math.min(1, dt * 8));
    const targetFov = this.sprinting && speed > 4 ? 80 : 72;
    this.currentFov += (targetFov - this.currentFov) * (snap ? 1 : Math.min(1, dt * 6));
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  getTargetedVoxel(maxDistance = 6.2) {
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    return raycastVoxel(this.world, this.camera.position, direction, maxDistance);
  }

  getHorizontalForward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  getEyePosition() {
    return this.camera.position.clone();
  }

  getBlockUnderfoot() {
    if (!this.world) return BLOCK.AIR;
    return this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y - 0.3),
      Math.floor(this.position.z),
    );
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}

/**
 * Amanatides–Woo voxel traversal. Returns the first solid voxel and the
 * normal of the face the ray entered through.
 */
export function raycastVoxel(world, origin, direction, maxDistance = 6.2) {
  if (!world || direction.lengthSq() === 0) return null;
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = direction.x > 0 ? 1 : direction.x < 0 ? -1 : 0;
  const stepY = direction.y > 0 ? 1 : direction.y < 0 ? -1 : 0;
  const stepZ = direction.z > 0 ? 1 : direction.z < 0 ? -1 : 0;
  const deltaX = stepX !== 0 ? Math.abs(1 / direction.x) : Infinity;
  const deltaY = stepY !== 0 ? Math.abs(1 / direction.y) : Infinity;
  const deltaZ = stepZ !== 0 ? Math.abs(1 / direction.z) : Infinity;
  let maxX = stepX !== 0 ? (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX : Infinity;
  let maxY = stepY !== 0 ? (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY : Infinity;
  let maxZ = stepZ !== 0 ? (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ : Infinity;
  let normal = [0, 0, 0];
  let distance = 0;
  let guard = 0;

  if (world.isSolid(x, y, z)) {
    const blockId = world.getBlock(x, y, z);
    return { x, y, z, blockId, normal, distance: 0, point: origin.clone() };
  }

  while (distance <= maxDistance && guard < 160) {
    guard += 1;
    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      distance = maxX;
      maxX += deltaX;
      normal = [-stepX, 0, 0];
    } else if (maxY < maxZ) {
      y += stepY;
      distance = maxY;
      maxY += deltaY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      distance = maxZ;
      maxZ += deltaZ;
      normal = [0, 0, -stepZ];
    }
    if (distance > maxDistance) break;
    if (world.isSolid(x, y, z)) {
      return {
        x,
        y,
        z,
        blockId: world.getBlock(x, y, z),
        normal,
        distance,
        point: new THREE.Vector3(
          origin.x + direction.x * distance,
          origin.y + direction.y * distance,
          origin.z + direction.z * distance,
        ),
      };
    }
  }
  return null;
}
