import * as THREE from 'three';
import { CITY_PLOTS } from '@shared/cityLayout.js';

/**
 * Unified Mouse + Multi-Touch Isometric/Perspective Orbit Camera Controller.
 * Designed from day 1 for desktop mice AND mobile/tablet touchscreens:
 * - Mouse: Left-drag pans (or taps if movement < 8px), Right-drag or Shift+drag orbits, Wheel zooms.
 * - Touch: 1-finger tap selects/builds, 1-finger drag pans, 2-finger pinch zooms & twist rotates!
 */
export class CameraController {
  constructor(camera, domElement, { onTap, onHover } = {}) {
    this.camera = camera;
    this.domElement = domElement;
    this.onTap = onTap || (() => {});
    this.onHover = onHover || (() => {});

    // Target & spherical orbit parameters
    this.target = new THREE.Vector3(0, 0, 0);
    this.desiredTarget = new THREE.Vector3(0, 0, 0);

    this.theta = Math.PI * 0.25; // horizontal orbit angle
    this.desiredTheta = this.theta;

    this.phi = 0.88; // vertical tilt angle (0.42 = high top-down, 1.25 = cinematic low angle)
    this.desiredPhi = this.phi;

    this.distance = 104;
    this.desiredDistance = this.distance;

    this.minDist = 20;
    this.maxDist = 165;
    this.bounds = 72;

    // Active pointer tracking (supports mouse + multi-touch cleanly)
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
      if (!this.pointers.has(e.pointerId)) {
        // Mouse hover (for build ghost preview)
        if (e.pointerType === 'mouse') {
          this.onHover(e.clientX, e.clientY);
        }
        return;
      }

      const prev = this.pointers.get(e.pointerId);
      prev.x = e.clientX;
      prev.y = e.clientY;
      prev.shift = e.shiftKey;

      if (this.pointers.size === 1 && this.lastSingle) {
        const dx = e.clientX - this.lastSingle.x;
        const dy = e.clientY - this.lastSingle.y;
        this.lastSingle = { x: e.clientX, y: e.clientY };

        const totalDist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
        if (totalDist > 8) this.dragMoved = true;

        if (this.dragMoved) {
          const isOrbit = prev.button === 2 || prev.button === 1 || prev.shift;
          if (isOrbit) {
            this.desiredTheta -= dx * 0.0065;
            this.desiredPhi = THREE.MathUtils.clamp(this.desiredPhi - dy * 0.0055, 0.36, 1.24);
          } else {
            this.panByPixels(dx, dy);
          }
        }
      } else if (this.pointers.size === 2) {
        this.handleTwoFingerMove();
      }
    });

    const endPointer = (e) => {
      const wasSingleTap = this.pointers.size === 1 && !this.dragMoved && (e.button === 0 || e.pointerType !== 'mouse');
      this.pointers.delete(e.pointerId);

      if (this.pointers.size === 1) {
        const remaining = Array.from(this.pointers.values())[0];
        this.lastSingle = { x: remaining.x, y: remaining.y };
      } else {
        this.lastSingle = null;
        this.lastPinchDist = null;
        this.lastPinchAngle = null;
        this.lastPinchCenter = null;
      }

      if (wasSingleTap) {
        this.onTap(e.clientX, e.clientY);
      }
    };

    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.11 : 0.9;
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
      const ratio = this.lastPinchDist / dist;
      this.desiredDistance = THREE.MathUtils.clamp(this.desiredDistance * ratio, this.minDist, this.maxDist);
    }

    if (this.lastPinchAngle !== null) {
      let dAngle = angle - this.lastPinchAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      this.desiredTheta -= dAngle * 0.95;
    }

    if (this.lastPinchCenter) {
      const dy = center.y - this.lastPinchCenter.y;
      this.desiredPhi = THREE.MathUtils.clamp(this.desiredPhi - dy * 0.0032, 0.36, 1.24);
    }

    this.lastPinchDist = dist;
    this.lastPinchAngle = angle;
    this.lastPinchCenter = center;
  }

  panByPixels(dx, dy) {
    // Project camera forward/right vectors onto XZ ground plane
    const scale = this.distance * 0.00145;
    const forward = new THREE.Vector3(-Math.sin(this.theta), 0, -Math.cos(this.theta));
    const right = new THREE.Vector3(Math.cos(this.theta), 0, -Math.sin(this.theta));

    this.desiredTarget.addScaledVector(right, -dx * scale);
    this.desiredTarget.addScaledVector(forward, dy * scale);
    this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -this.bounds, this.bounds);
    this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -this.bounds, this.bounds);
  }

  focusPlot(slotIndex) {
    const plot = CITY_PLOTS[slotIndex];
    if (!plot) return;
    this.desiredTarget.set(plot.centerX, 0, plot.centerZ);
    this.desiredDistance = 56;
    this.desiredPhi = 0.86;
  }

  focusCity() {
    this.desiredTarget.set(0, 0, 0);
    this.desiredDistance = 118;
    this.desiredPhi = 0.82;
  }

  rotateStep(deg = 45) {
    this.desiredTheta += (deg * Math.PI) / 180;
  }

  zoomStep(multiplier) {
    this.desiredDistance = THREE.MathUtils.clamp(this.desiredDistance * multiplier, this.minDist, this.maxDist);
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
      this.desiredTheta += dt * 0.09;
    }
    const damp = Math.min(1, dt * 8.5);
    this.target.lerp(this.desiredTarget, damp);
    this.theta = THREE.MathUtils.lerp(this.theta, this.desiredTheta, damp);
    this.phi = THREE.MathUtils.lerp(this.phi, this.desiredPhi, damp);
    this.distance = THREE.MathUtils.lerp(this.distance, this.desiredDistance, damp);
    this.applyCameraImmediate();
  }
}
