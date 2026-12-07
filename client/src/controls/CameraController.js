import * as THREE from 'three';
import { SEAT_LAYOUTS } from '@shared/boardLayout.js';

/**
 * Unified Mouse + Multi-Touch Tabletop Camera Controller for Machi Koro 2 3D.
 * - Mouse: Left-drag pans, Right-drag or Shift+drag orbits, Scroll wheel zooms.
 * - Touch: 1-finger drag pans, 2-finger pinch zooms & twist rotates!
 */
export class CameraController {
  constructor(camera, domElement, { onTap } = {}) {
    this.camera = camera;
    this.domElement = domElement;
    this.onTap = onTap || null;

    this.target = new THREE.Vector3(0, 0, 2);
    this.desiredTarget = new THREE.Vector3(0, 0, 2);

    this.theta = 0;
    this.desiredTheta = 0;

    this.phi = 0.86;
    this.desiredPhi = 0.86;

    this.distance = 58;
    this.desiredDistance = 58;

    this.minDist = 18;
    this.maxDist = 86;
    this.bounds = 28;

    this.pointers = new Map();
    this.dragMoved = false;
    this.downPos = { x: 0, y: 0 };
    this.lastSingle = null;
    this.lastPinchDist = null;
    this.lastPinchAngle = null;
    this.lastPinchCenter = null;

    this.bindEvents();
    this.applyCameraImmediate();
  }

  bindEvents() {
    const el = this.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey });
      if (this.pointers.size === 1) {
        this.dragMoved = false;
        this.downPos = { x: e.clientX, y: e.clientY };
        this.lastSingle = { x: e.clientX, y: e.clientY };
      } else if (this.pointers.size === 2) {
        this.dragMoved = true;
        this.initTwoFingerState();
      }
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this.pointers.get(e.pointerId);
      p.x = e.clientX;
      p.y = e.clientY;
      p.shift = e.shiftKey;

      if (this.pointers.size === 1 && this.lastSingle) {
        const dx = e.clientX - this.lastSingle.x;
        const dy = e.clientY - this.lastSingle.y;
        this.lastSingle = { x: e.clientX, y: e.clientY };

        if (Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 8) {
          this.dragMoved = true;
        }
        if (!this.dragMoved) return;

        const isOrbit = p.button === 2 || p.button === 1 || p.shift;
        if (isOrbit) {
          this.desiredTheta -= dx * 0.0065;
          this.desiredPhi = THREE.MathUtils.clamp(this.desiredPhi - dy * 0.0055, 0.34, 1.24);
        } else {
          this.panByPixels(dx, dy);
        }
      } else if (this.pointers.size === 2) {
        this.handleTwoFingerMove();
      }
    });

    const endPointer = (e) => {
      const wasTap = this.pointers.size === 1 && !this.dragMoved && (e.button === 0 || e.pointerType !== 'mouse');
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 1) {
        const rem = Array.from(this.pointers.values())[0];
        this.lastSingle = { x: rem.x, y: rem.y };
      } else {
        this.lastSingle = null;
        this.lastPinchDist = null;
        this.lastPinchAngle = null;
        this.lastPinchCenter = null;
      }
      if (wasTap && this.onTap) {
        this.onTap(e.clientX, e.clientY);
      }
    };

    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.1 : 0.91;
        this.desiredDistance = THREE.MathUtils.clamp(this.desiredDistance * factor, this.minDist, this.maxDist);
      },
      { passive: false }
    );
  }

  initTwoFingerState() {
    const [a, b] = Array.from(this.pointers.values());
    this.lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
    this.lastPinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
    this.lastPinchCenter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  handleTwoFingerMove() {
    const [a, b] = Array.from(this.pointers.values());
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    if (this.lastPinchDist && dist > 10) {
      this.desiredDistance = THREE.MathUtils.clamp(
        this.desiredDistance * (this.lastPinchDist / dist),
        this.minDist,
        this.maxDist
      );
    }
    if (this.lastPinchAngle !== null) {
      let dAngle = angle - this.lastPinchAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      this.desiredTheta -= dAngle * 0.95;
    }
    if (this.lastPinchCenter) {
      const dy = center.y - this.lastPinchCenter.y;
      this.desiredPhi = THREE.MathUtils.clamp(this.desiredPhi - dy * 0.0032, 0.34, 1.24);
    }

    this.lastPinchDist = dist;
    this.lastPinchAngle = angle;
    this.lastPinchCenter = center;
  }

  panByPixels(dx, dy) {
    const scale = this.distance * 0.0014;
    const forward = new THREE.Vector3(-Math.sin(this.theta), 0, -Math.cos(this.theta));
    const right = new THREE.Vector3(Math.cos(this.theta), 0, -Math.sin(this.theta));
    this.desiredTarget.addScaledVector(right, -dx * scale);
    this.desiredTarget.addScaledVector(forward, dy * scale);
    this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -this.bounds, this.bounds);
    this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -this.bounds, this.bounds);
  }

  focusTable(seatIndex = 0) {
    const seat = SEAT_LAYOUTS[seatIndex] || SEAT_LAYOUTS[0];
    this.desiredTarget.set(0, 0, 0);
    this.desiredTheta = seat.rotY;
    this.desiredDistance = 58;
    this.desiredPhi = 0.84;
  }

  focusSeat(seatIndex) {
    const seat = SEAT_LAYOUTS[seatIndex] || SEAT_LAYOUTS[0];
    this.desiredTarget.set(seat.x * 0.82, 0.8, seat.z * 0.82);
    this.desiredTheta = seat.rotY;
    this.desiredDistance = 28;
    this.desiredPhi = 0.96;
  }

  focusDice() {
    this.desiredTarget.set(0, 0.5, 0);
    this.desiredDistance = 23;
    this.desiredPhi = 0.72;
  }

  rotateStep(deg = 45) {
    this.desiredTheta += (deg * Math.PI) / 180;
  }

  zoomStep(mult) {
    this.desiredDistance = THREE.MathUtils.clamp(this.desiredDistance * mult, this.minDist, this.maxDist);
  }

  applyCameraImmediate() {
    const sinPhi = Math.sin(this.phi);
    const x = this.target.x + this.distance * sinPhi * Math.sin(this.theta);
    const y = this.target.y + this.distance * Math.cos(this.phi);
    const z = this.target.z + this.distance * sinPhi * Math.cos(this.theta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
  }

  update(dt, autoOrbit = false) {
    if (autoOrbit) {
      this.desiredTheta += dt * 0.1;
    }
    const damp = Math.min(1, dt * 8.0);
    this.target.lerp(this.desiredTarget, damp);
    this.theta = THREE.MathUtils.lerp(this.theta, this.desiredTheta, damp);
    this.phi = THREE.MathUtils.lerp(this.phi, this.desiredPhi, damp);
    this.distance = THREE.MathUtils.lerp(this.distance, this.desiredDistance, damp);
    this.applyCameraImmediate();
  }
}
