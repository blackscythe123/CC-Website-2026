'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import type { ArDancePreset, ArStudioMove } from '@coding-club/content-schema/sections';

export type ArModeState = 'studio' | 'camera-ar' | 'webxr-ar';

export interface UploadedModelInfo {
  name: string;
  sizeBytes: number;
  clips: string[];
  meshCount: number;
}

export interface ArStudioSceneHandle {
  loadGlbFile: (file: File) => Promise<void>;
  resetToDancer: () => void;
  resetCamera: () => void;
  enterAr: () => Promise<void>;
  exitAr: () => Promise<void>;
  exportUsdzUrl: () => Promise<string>;
  captureSnapshot: () => void;
}

interface DancerRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftAntenna: THREE.Group;
  rightAntenna: THREE.Group;
  core: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
}

interface SolidSphere {
  center: THREE.Vector3;
  radius: number;
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m)) {
          const val = (m as unknown as Record<string, unknown>)[key];
          if (val && typeof val === 'object' && 'isTexture' in val) {
            (val as THREE.Texture).dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function buildDancerRig(): DancerRig {
  const root = new THREE.Group();
  root.name = 'AXL03_Dancer';

  const matArmor = new THREE.MeshStandardMaterial({ color: 0x1a2b34, roughness: 0.42, metalness: 0.25 });
  const matCream = new THREE.MeshStandardMaterial({ color: 0xf6ead7, roughness: 0.6, metalness: 0.05 });
  const matMint = new THREE.MeshStandardMaterial({ color: 0x9ccdc1, roughness: 0.48, metalness: 0.15 });
  const matPink = new THREE.MeshStandardMaterial({
    color: 0xdf4085,
    emissive: 0xdf4085,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xe6b555, roughness: 0.35, metalness: 0.65 });
  const matVisor = new THREE.MeshStandardMaterial({ color: 0x0b141a, roughness: 0.18, metalness: 0.5 });
  const matEye = new THREE.MeshStandardMaterial({
    color: 0x9ccdc1,
    emissive: 0x9ccdc1,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.86, 0);
  root.add(pelvis);
  addMesh(pelvis, new THREE.BoxGeometry(0.38, 0.15, 0.24), matMint, 0, 0, 0);
  addMesh(pelvis, new THREE.CylinderGeometry(0.08, 0.08, 0.42, 16), matBrass, 0, 0, 0).rotation.z = Math.PI / 2;

  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  pelvis.add(torso);
  addMesh(torso, new THREE.BoxGeometry(0.46, 0.48, 0.28), matArmor, 0, 0.27, 0);
  addMesh(torso, new THREE.BoxGeometry(0.34, 0.32, 0.04), matCream, 0, 0.29, 0.14);
  const core = addMesh(torso, new THREE.CylinderGeometry(0.075, 0.075, 0.05, 24), matPink, 0, 0.31, 0.16);
  core.rotation.x = Math.PI / 2;
  addMesh(torso, new THREE.BoxGeometry(0.3, 0.34, 0.14), matMint, 0, 0.28, -0.18);
  addMesh(torso, new THREE.CylinderGeometry(0.05, 0.06, 0.12, 12), matBrass, -0.08, 0.14, -0.2);
  addMesh(torso, new THREE.CylinderGeometry(0.05, 0.06, 0.12, 12), matBrass, 0.08, 0.14, -0.2);

  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);
  addMesh(head, new THREE.CylinderGeometry(0.06, 0.07, 0.1, 14), matBrass, 0, 0.03, 0);
  addMesh(head, new THREE.BoxGeometry(0.42, 0.32, 0.34), matCream, 0, 0.22, 0);
  addMesh(head, new THREE.BoxGeometry(0.34, 0.18, 0.04), matVisor, 0, 0.23, 0.165);
  const leftEye = addMesh(head, new THREE.SphereGeometry(0.034, 14, 14), matEye, -0.08, 0.23, 0.185);
  const rightEye = addMesh(head, new THREE.SphereGeometry(0.034, 14, 14), matEye, 0.08, 0.23, 0.185);
  addMesh(head, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16), matPink, -0.23, 0.22, 0).rotation.z = Math.PI / 2;
  addMesh(head, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16), matPink, 0.23, 0.22, 0).rotation.z = Math.PI / 2;

  const makeAntenna = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.13, 0.38, 0);
    head.add(g);
    addMesh(g, new THREE.CylinderGeometry(0.012, 0.016, 0.15, 10), matBrass, 0, 0.075, 0);
    addMesh(g, new THREE.SphereGeometry(0.035, 12, 12), matPink, 0, 0.16, 0);
    return g;
  };
  const leftAntenna = makeAntenna(-1);
  const rightAntenna = makeAntenna(1);

  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.32, 0.45, 0);
    torso.add(shoulder);
    addMesh(shoulder, new THREE.SphereGeometry(0.068, 14, 14), matBrass, 0, 0, 0);
    addMesh(shoulder, new THREE.CylinderGeometry(0.052, 0.046, 0.26, 14), matArmor, 0, -0.14, 0);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);
    addMesh(elbow, new THREE.SphereGeometry(0.052, 12, 12), matMint, 0, 0, 0);
    addMesh(elbow, new THREE.CylinderGeometry(0.044, 0.038, 0.24, 14), matCream, 0, -0.13, 0);
    addMesh(elbow, new THREE.SphereGeometry(0.062, 14, 14), matPink, 0, -0.27, 0);
    return { shoulder, elbow };
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.135, -0.05, 0);
    pelvis.add(hip);
    addMesh(hip, new THREE.SphereGeometry(0.065, 12, 12), matBrass, 0, 0, 0);
    addMesh(hip, new THREE.CylinderGeometry(0.065, 0.055, 0.34, 14), matArmor, 0, -0.19, 0);

    const knee = new THREE.Group();
    knee.position.set(0, -0.37, 0);
    hip.add(knee);
    addMesh(knee, new THREE.SphereGeometry(0.058, 12, 12), matMint, 0, 0, 0);
    addMesh(knee, new THREE.CylinderGeometry(0.052, 0.045, 0.33, 14), matCream, 0, -0.18, 0);
    addMesh(knee, new THREE.BoxGeometry(0.13, 0.09, 0.23), matArmor, 0, -0.39, 0.045);
    addMesh(knee, new THREE.BoxGeometry(0.136, 0.03, 0.236), matPink, 0, -0.425, 0.045);
    return { hip, knee };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return {
    root,
    pelvis,
    torso,
    head,
    leftEye,
    rightEye,
    leftAntenna,
    rightAntenna,
    core,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
  };
}

function stepWave(phase: number): number {
  const step = Math.floor(phase);
  const frac = phase - step;
  const snappy = 1 - Math.pow(1 - Math.min(1, frac * 2.4), 3);
  return step + snappy;
}

// Note: On leftShoulder (-X side), negative rotation.z abducts outward (-X);
// on rightShoulder (+X side), positive rotation.z abducts outward (+X).
function applyDancePose(rig: DancerRig, move: ArDancePreset, t: number, reduced: boolean) {
  if (reduced) {
    rig.pelvis.position.set(0, 0.86, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.torso.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, 0, 0);
    rig.leftShoulder.rotation.set(0, 0, -0.22);
    rig.rightShoulder.rotation.set(0, 0, 0.22);
    rig.leftElbow.rotation.set(-0.35, 0, -0.05);
    rig.rightElbow.rotation.set(-0.35, 0, 0.05);
    rig.leftHip.rotation.set(0, 0, -0.04);
    rig.rightHip.rotation.set(0, 0, 0.04);
    rig.leftKnee.rotation.set(0, 0, 0);
    rig.rightKnee.rotation.set(0, 0, 0);
    return;
  }

  const blink = Math.sin(t * 1.1) > 0.96 ? 0.18 : 1;
  rig.leftEye.scale.y = blink;
  rig.rightEye.scale.y = blink;

  if (move === 'bounce') {
    const b = t * Math.PI * 1.8;
    const dip = Math.abs(Math.sin(b)) * 0.08;
    rig.pelvis.position.set(Math.sin(b * 0.5) * 0.08, 0.86 - dip, 0);
    rig.pelvis.rotation.set(0, Math.sin(b * 0.5) * 0.18, Math.sin(b * 0.5) * 0.06);
    rig.torso.rotation.set(0.06 + Math.sin(b) * 0.07, Math.sin(b * 0.5) * 0.12, -Math.sin(b * 0.5) * 0.07);
    rig.head.rotation.set(Math.sin(b) * 0.11, Math.sin(b * 0.5) * 0.14, Math.cos(b * 0.5) * 0.12);
    rig.leftAntenna.rotation.z = 0.1 + Math.sin(b) * 0.18;
    rig.rightAntenna.rotation.z = -0.1 - Math.sin(b) * 0.18;

    rig.leftShoulder.rotation.set(-0.55 + Math.sin(b) * 0.42, 0, -0.34 - Math.abs(Math.cos(b * 0.5)) * 0.18);
    rig.leftElbow.rotation.set(-1.05 + Math.cos(b) * 0.35, 0, -0.15);
    rig.rightShoulder.rotation.set(-0.55 - Math.sin(b) * 0.42, 0, 0.34 + Math.abs(Math.cos(b * 0.5)) * 0.18);
    rig.rightElbow.rotation.set(-1.05 - Math.cos(b) * 0.35, 0, 0.15);

    const legBend = Math.abs(Math.sin(b)) * 0.38;
    rig.leftHip.rotation.set(-legBend * 0.55, 0, -0.06);
    rig.leftKnee.rotation.set(legBend, 0, 0);
    rig.rightHip.rotation.set(-legBend * 0.55, 0, 0.06);
    rig.rightKnee.rotation.set(legBend, 0, 0);
    rig.core.scale.setScalar(1 + Math.abs(Math.sin(b)) * 0.14);
    return;
  }

  if (move === 'robot') {
    const q = stepWave(t * 2.0) * (Math.PI / 2);
    const beatIndex = Math.floor(t * 2.0) % 4;
    rig.pelvis.position.set(0, 0.85 + Math.sin(q * 2) * 0.025, 0);
    rig.pelvis.rotation.set(0, Math.sin(q) * 0.28, 0);
    rig.torso.rotation.set(0, Math.cos(q) * 0.32, Math.sin(q * 0.5) * 0.08);
    rig.head.rotation.set(beatIndex === 2 ? -0.16 : 0.05, Math.sin(q) * 0.42, (beatIndex % 2 ? 1 : -1) * 0.14);
    rig.leftAntenna.rotation.set(Math.sin(q) * 0.25, 0, 0.08);
    rig.rightAntenna.rotation.set(-Math.sin(q) * 0.25, 0, -0.08);

    rig.leftShoulder.rotation.set((-Math.PI / 2) * Math.abs(Math.sin(q)), 0, -0.28 - Math.max(0, Math.cos(q)) * 0.85);
    rig.leftElbow.rotation.set(-Math.PI / 2, 0, -Math.abs(Math.sin(q)) * 0.45);
    rig.rightShoulder.rotation.set((-Math.PI / 2) * Math.abs(Math.cos(q)), 0, 0.28 + Math.max(0, Math.sin(q)) * 0.85);
    rig.rightElbow.rotation.set(-Math.PI / 2, 0, Math.abs(Math.cos(q)) * 0.45);

    const stepL = Math.max(0, Math.sin(q));
    const stepR = Math.max(0, -Math.sin(q));
    rig.leftHip.rotation.set(-stepL * 0.42, 0, -0.05);
    rig.leftKnee.rotation.set(stepL * 0.65, 0, 0);
    rig.rightHip.rotation.set(-stepR * 0.42, 0, 0.05);
    rig.rightKnee.rotation.set(stepR * 0.65, 0, 0);
    rig.core.scale.setScalar(beatIndex % 2 === 0 ? 1.15 : 0.95);
    return;
  }

  if (move === 'wave') {
    const w = t * 3.1;
    rig.pelvis.position.set(Math.sin(w * 0.5) * 0.16, 0.84 + Math.sin(w) * 0.045, 0);
    rig.pelvis.rotation.set(0, Math.sin(w * 0.5) * 0.22, Math.sin(w) * 0.1);
    rig.torso.rotation.set(Math.sin(w - 0.5) * 0.14, Math.sin(w * 0.5) * 0.18, Math.cos(w - 0.4) * 0.12);
    rig.head.rotation.set(Math.sin(w - 0.9) * 0.15, Math.sin(w * 0.5) * 0.15, Math.sin(w - 1.1) * 0.16);
    rig.leftAntenna.rotation.z = Math.sin(w - 1.4) * 0.28;
    rig.rightAntenna.rotation.z = Math.sin(w - 1.8) * 0.28;

    rig.leftShoulder.rotation.set(-0.25 + Math.sin(w - 0.3) * 0.35, 0, -1.15 - Math.sin(w) * 0.4);
    rig.leftElbow.rotation.set(-0.35 + Math.sin(w + 0.7) * 0.45, 0, -0.2 + Math.sin(w + 0.9) * 0.35);
    rig.rightShoulder.rotation.set(-0.25 + Math.sin(w - 1.5) * 0.35, 0, 1.15 - Math.sin(w - 1.2) * 0.4);
    rig.rightElbow.rotation.set(-0.35 + Math.sin(w - 2.1) * 0.45, 0, 0.2 + Math.sin(w - 2.3) * 0.35);

    const swayL = Math.max(0, Math.sin(w * 0.5));
    const swayR = Math.max(0, -Math.sin(w * 0.5));
    rig.leftHip.rotation.set(-swayL * 0.28, 0, -0.08 - swayL * 0.12);
    rig.leftKnee.rotation.set(swayL * 0.42, 0, 0);
    rig.rightHip.rotation.set(-swayR * 0.28, 0, 0.08 + swayR * 0.12);
    rig.rightKnee.rotation.set(swayR * 0.42, 0, 0);
    rig.core.scale.setScalar(1.06 + Math.sin(w) * 0.08);
    return;
  }

  // 'spin' (Turbo Spin)
  const s = t * 2.15;
  const hop = Math.max(0, Math.sin(s * 2)) * 0.18;
  rig.pelvis.position.set(0, 0.86 + hop, 0);
  rig.pelvis.rotation.set(0, s * Math.PI * 1.15, Math.sin(s * 2) * 0.08);
  rig.torso.rotation.set(0.08, Math.sin(s * 2) * 0.22, Math.cos(s * 2) * 0.08);
  rig.head.rotation.set(-0.06, Math.sin(s * 2) * 0.18, 0);
  rig.leftAntenna.rotation.z = 0.24 + Math.sin(s * 4) * 0.15;
  rig.rightAntenna.rotation.z = -0.24 - Math.sin(s * 4) * 0.15;

  rig.leftShoulder.rotation.set(-1.15 + Math.sin(s * 2) * 0.42, 0, -0.78 - Math.abs(Math.cos(s * 2)) * 0.28);
  rig.leftElbow.rotation.set(-0.55 + Math.sin(s * 2) * 0.35, 0, -0.22);
  rig.rightShoulder.rotation.set(-1.15 + Math.sin(s * 2) * 0.42, 0, 0.78 + Math.abs(Math.cos(s * 2)) * 0.28);
  rig.rightElbow.rotation.set(-0.55 + Math.sin(s * 2) * 0.35, 0, 0.22);

  const tuck = Math.max(0, Math.sin(s * 2)) * 0.65;
  rig.leftHip.rotation.set(-tuck * 0.65, 0, -0.1);
  rig.leftKnee.rotation.set(tuck * 1.1, 0, 0);
  rig.rightHip.rotation.set(-tuck * 0.45, 0, 0.1);
  rig.rightKnee.rotation.set(tuck * 0.8, 0, 0);
  rig.core.scale.setScalar(1.12 + Math.abs(Math.sin(s * 2)) * 0.15);
}

// Reusable scratch math objects for solid-body collision solver (zero per-frame GC churn)
const _invRoot = new THREE.Matrix4();
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _jPos = new THREE.Vector3();
const _vCur = new THREE.Vector3();
const _vDes = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _qWorld = new THREE.Quaternion();
const _qParent = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();

function pointInSpace(obj: THREE.Object3D, lx: number, ly: number, lz: number, invSpace: THREE.Matrix4, out: THREE.Vector3) {
  out.set(lx, ly, lz).applyMatrix4(obj.matrixWorld).applyMatrix4(invSpace);
  return out;
}

/**
 * Rotates `joint` around its socket inside `space` so the attached point `pointObj(lx,ly,lz)`
 * moves outward by `disp` (in `space` coordinates), keeping every solid part connected.
 */
function rotateJointOutward(
  joint: THREE.Object3D,
  pointObj: THREE.Object3D,
  lx: number,
  ly: number,
  lz: number,
  disp: THREE.Vector3,
  space: THREE.Object3D,
  invSpace: THREE.Matrix4,
  fallbackSide: number
) {
  pointInSpace(joint, 0, 0, 0, invSpace, _jPos);
  pointInSpace(pointObj, lx, ly, lz, invSpace, _pA);
  _vCur.subVectors(_pA, _jPos);
  if (_vCur.lengthSq() < 1e-6) return;
  _vDes.copy(_vCur).add(disp);
  if (_vDes.lengthSq() < 1e-6) {
    _vDes.set(fallbackSide * 0.25, 0.15, 0.2);
  }
  _vCur.normalize();
  _vDes.normalize();

  _qWorld.setFromUnitVectors(_vCur, _vDes);
  const spaceQuat = new THREE.Quaternion();
  space.getWorldQuaternion(spaceQuat);
  // Convert delta rotation from `space` coordinates to world coordinates
  const qDeltaWorld = spaceQuat.clone().multiply(_qWorld).multiply(spaceQuat.clone().invert());

  if (joint.parent) {
    joint.parent.getWorldQuaternion(_qParent);
    _qParentInv.copy(_qParent).invert();
    _qLocalDelta.copy(_qParentInv).multiply(qDeltaWorld).multiply(_qParent);
    joint.quaternion.premultiply(_qLocalDelta).normalize();
  }
}

function pushSphereOut(
  joint: THREE.Object3D,
  pointObj: THREE.Object3D,
  lx: number,
  ly: number,
  lz: number,
  rLimb: number,
  obstacleCenter: THREE.Vector3,
  rObstacle: number,
  space: THREE.Object3D,
  invSpace: THREE.Matrix4,
  fallbackSide: number
) {
  pointInSpace(pointObj, lx, ly, lz, invSpace, _pA);
  _delta.subVectors(_pA, obstacleCenter);
  const minDist = rLimb + rObstacle;
  const distSq = _delta.lengthSq();
  if (distSq >= minDist * minDist) return false;
  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    _delta.multiplyScalar((minDist - dist) / dist);
  } else {
    _delta.set(fallbackSide, 0.2, 0.35).normalize().multiplyScalar(minDist);
  }
  rotateJointOutward(joint, pointObj, lx, ly, lz, _delta, space, invSpace, fallbackSide);
  space.updateMatrixWorld(true);
  return true;
}

/**
 * Iterative solid-body collision solver for the dancer rig + any external solid model colliders.
 * Prevents hands, forearms, arms, legs, and feet from clipping through the body, head, other limbs,
 * the stage floor (y = 0), or external solid models.
 */
function resolveRigCollisions(rig: DancerRig, externalColliders: SolidSphere[] = []) {
  const space = rig.root.parent || rig.root;
  const bodyTargets: { obj: THREE.Object3D; x: number; y: number; z: number; r: number }[] = [
    { obj: rig.pelvis, x: 0, y: 0, z: 0, r: 0.22 },
    { obj: rig.torso, x: 0, y: 0.16, z: 0, r: 0.24 },
    { obj: rig.torso, x: 0, y: 0.35, z: 0.02, r: 0.25 },
    { obj: rig.torso, x: 0, y: 0.28, z: -0.17, r: 0.18 },
    { obj: rig.head, x: 0, y: 0.22, z: 0, r: 0.25 },
  ];

  const cTarget = new THREE.Vector3();
  const cOther = new THREE.Vector3();

  // Keep the dancer's core body outside any solid external GLB model
  if (externalColliders.length > 0) {
    space.updateMatrixWorld(true);
    _invRoot.copy(space.matrixWorld).invert();
    pointInSpace(rig.torso, 0, 0.25, 0, _invRoot, _pA);
    for (const ext of externalColliders) {
      _delta.subVectors(_pA, ext.center);
      _delta.y = 0;
      const minD = 0.28 + ext.radius;
      const d = _delta.length();
      if (d < minD) {
        if (d > 1e-4) _delta.multiplyScalar((minD - d) / d);
        else _delta.set(-minD, 0, 0);
        rig.root.position.x += _delta.x;
        rig.root.position.z += _delta.z;
        _pA.x += _delta.x;
        _pA.z += _delta.z;
      }
    }
  }

  for (let iter = 0; iter < 4; iter++) {
    space.updateMatrixWorld(true);
    _invRoot.copy(space.matrixWorld).invert();

    // 1. Resolve arms (upper arm, elbow, forearm mid, hand) against torso/head/pelvis + external solid colliders
    const arms: {
      shoulder: THREE.Group;
      elbow: THREE.Group;
      side: number;
    }[] = [
      { shoulder: rig.leftShoulder, elbow: rig.leftElbow, side: -1 },
      { shoulder: rig.rightShoulder, elbow: rig.rightElbow, side: 1 },
    ];

    for (const arm of arms) {
      for (const b of bodyTargets) {
        pointInSpace(b.obj, b.x, b.y, b.z, _invRoot, cTarget);
        pushSphereOut(arm.shoulder, arm.shoulder, 0, -0.14, 0, 0.07, cTarget, b.r, space, _invRoot, arm.side);
        pushSphereOut(arm.shoulder, arm.elbow, 0, 0, 0, 0.078, cTarget, b.r, space, _invRoot, arm.side);
        pushSphereOut(arm.elbow, arm.elbow, 0, -0.14, 0, 0.072, cTarget, b.r, space, _invRoot, arm.side);
        pushSphereOut(arm.shoulder, arm.elbow, 0, -0.27, 0, 0.088, cTarget, b.r, space, _invRoot, arm.side);
        pushSphereOut(arm.elbow, arm.elbow, 0, -0.27, 0, 0.088, cTarget, b.r, space, _invRoot, arm.side);
      }

      // Arms against thighs, knees, and sneakers so hands never clip through legs/feet
      const legsForArm: { obj: THREE.Object3D; y: number; z: number; r: number }[] = [
        { obj: rig.leftHip, y: -0.18, z: 0, r: 0.095 },
        { obj: rig.leftKnee, y: -0.18, z: 0, r: 0.09 },
        { obj: rig.leftKnee, y: -0.37, z: 0.04, r: 0.11 },
        { obj: rig.rightHip, y: -0.18, z: 0, r: 0.095 },
        { obj: rig.rightKnee, y: -0.18, z: 0, r: 0.09 },
        { obj: rig.rightKnee, y: -0.37, z: 0.04, r: 0.11 },
      ];
      for (const legPart of legsForArm) {
        pointInSpace(legPart.obj, 0, legPart.y, legPart.z, _invRoot, cTarget);
        pushSphereOut(arm.shoulder, arm.elbow, 0, -0.27, 0, 0.088, cTarget, legPart.r, space, _invRoot, arm.side);
      }

      // Arms against external uploaded GLB solid colliders
      for (const ext of externalColliders) {
        pushSphereOut(arm.shoulder, arm.elbow, 0, 0, 0, 0.078, ext.center, ext.radius, space, _invRoot, arm.side);
        pushSphereOut(arm.shoulder, arm.elbow, 0, -0.27, 0, 0.088, ext.center, ext.radius, space, _invRoot, arm.side);
        pushSphereOut(arm.elbow, arm.elbow, 0, -0.27, 0, 0.088, ext.center, ext.radius, space, _invRoot, arm.side);
      }
    }

    // 2. Resolve left hand <-> right hand and hand <-> opposite elbow
    pointInSpace(rig.rightElbow, 0, -0.27, 0, _invRoot, cOther);
    pushSphereOut(rig.leftShoulder, rig.leftElbow, 0, -0.27, 0, 0.085, cOther, 0.085, space, _invRoot, -1);
    pointInSpace(rig.rightElbow, 0, 0, 0, _invRoot, cOther);
    pushSphereOut(rig.leftShoulder, rig.leftElbow, 0, -0.27, 0, 0.085, cOther, 0.07, space, _invRoot, -1);

    pointInSpace(rig.leftElbow, 0, -0.27, 0, _invRoot, cOther);
    pushSphereOut(rig.rightShoulder, rig.rightElbow, 0, -0.27, 0, 0.085, cOther, 0.085, space, _invRoot, 1);
    pointInSpace(rig.leftElbow, 0, 0, 0, _invRoot, cOther);
    pushSphereOut(rig.rightShoulder, rig.rightElbow, 0, -0.27, 0, 0.085, cOther, 0.07, space, _invRoot, 1);

    // 3. Resolve legs against each other + external solid colliders
    pointInSpace(rig.rightKnee, 0, -0.35, 0.04, _invRoot, cOther);
    pushSphereOut(rig.leftHip, rig.leftKnee, 0, -0.35, 0.04, 0.105, cOther, 0.105, space, _invRoot, -1);
    pointInSpace(rig.leftKnee, 0, -0.35, 0.04, _invRoot, cOther);
    pushSphereOut(rig.rightHip, rig.rightKnee, 0, -0.35, 0.04, 0.105, cOther, 0.105, space, _invRoot, 1);

    for (const ext of externalColliders) {
      pushSphereOut(rig.leftHip, rig.leftKnee, 0, -0.35, 0.04, 0.105, ext.center, ext.radius, space, _invRoot, -1);
      pushSphereOut(rig.rightHip, rig.rightKnee, 0, -0.35, 0.04, 0.105, ext.center, ext.radius, space, _invRoot, 1);
    }

    // 4. Floor collision (y >= 0.08 for hands)
    for (const arm of arms) {
      pointInSpace(arm.elbow, 0, -0.27, 0, _invRoot, _pB);
      if (_pB.y < 0.08) {
        rotateJointOutward(
          arm.shoulder,
          arm.elbow,
          0,
          -0.27,
          0,
          new THREE.Vector3(0, 0.08 - _pB.y, 0),
          space,
          _invRoot,
          arm.side
        );
        space.updateMatrixWorld(true);
      }
    }
  }

  // Final ground contact clamp on sneakers so feet rest cleanly on or above the stage floor
  space.updateMatrixWorld(true);
  _invRoot.copy(space.matrixWorld).invert();
  const minFootY = Math.min(
    pointInSpace(rig.leftKnee, 0, -0.44, 0.045, _invRoot, _pA).y,
    pointInSpace(rig.rightKnee, 0, -0.44, 0.045, _invRoot, _pB).y
  );
  if (minFootY < 0) {
    rig.pelvis.position.y -= minFootY;
    space.updateMatrixWorld(true);
  }
}

/** Extracts tight solid bounding spheres per mesh from a model for solid-body & camera collision. */
function extractSolidColliders(root: THREE.Object3D, space: THREE.Object3D): SolidSphere[] {
  space.updateMatrixWorld(true);
  const invSpace = new THREE.Matrix4().copy(space.matrixWorld).invert();
  const colliders: SolidSphere[] = [];
  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    box.setFromObject(obj);
    if (box.isEmpty()) return;
    box.getCenter(center);
    box.getSize(size);
    center.applyMatrix4(invSpace);
    // Approximate mesh volume with a conservative solid radius
    const radius = Math.min(0.95, Math.max(0.08, size.length() * 0.34));
    colliders.push({ center: center.clone(), radius });
  });

  // Cap collider count for real-time speed on dense meshes by merging into overall bbox fallback if huge
  if (colliders.length > 24) {
    box.setFromObject(root);
    box.getCenter(center);
    box.getSize(size);
    center.applyMatrix4(invSpace);
    return [{ center: center.clone(), radius: Math.max(0.2, size.length() * 0.38) }];
  }
  return colliders;
}

/** Keeps an animated GLB above the stage floor (y >= 0). */
function enforceFloorContact(model: THREE.Object3D, space: THREE.Object3D) {
  space.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) return;
  const invSpace = new THREE.Matrix4().copy(space.matrixWorld).invert();
  const minLocal = box.min.clone().applyMatrix4(invSpace);
  if (minLocal.y < 0) {
    model.position.y -= minLocal.y;
  }
}

const MAX_GLB_BYTES = 50 * 1024 * 1024;

export interface ArStudioSceneProps {
  sceneRef: RefObject<ArStudioSceneHandle | null>;
  moves: ArStudioMove[];
  activeMove: ArDancePreset;
  onSelectMove: (move: ArDancePreset) => void;
  playing: boolean;
  onTogglePlay: () => void;
  scale: number;
  onChangeScale: (delta: number) => void;
  uploadedModel: UploadedModelInfo | null;
  danceBesideModel: boolean;
  activeClipIndex: number;
  onModeChange: (mode: ArModeState) => void;
  onCapabilities: (caps: { webxr: boolean; camera: boolean; ios: boolean }) => void;
  onModelLoaded: (info: UploadedModelInfo | null) => void;
  onStatus: (msg: string | null, isError?: boolean) => void;
  onWebglError: () => void;
}

export default function ArStudioScene({
  sceneRef,
  moves,
  activeMove,
  onSelectMove,
  playing,
  onTogglePlay,
  scale,
  onChangeScale,
  uploadedModel,
  danceBesideModel,
  activeClipIndex,
  onModeChange,
  onCapabilities,
  onModelLoaded,
  onStatus,
  onWebglError,
}: ArStudioSceneProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const moveRef = useRef(activeMove);
  moveRef.current = activeMove;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const besideRef = useRef(danceBesideModel);
  besideRef.current = danceBesideModel;

  const [arMode, setArMode] = useState<ArModeState>('studio');
  const arModeRef = useRef<ArModeState>('studio');

  const refs = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    stageGroup: THREE.Group;
    modelAnchor: THREE.Group;
    dancer: DancerRig;
    floorRing: THREE.Mesh;
    reticle: THREE.Mesh;
    customRoot: THREE.Group | null;
    customColliders: SolidSphere[];
    mixer: THREE.AnimationMixer | null;
    clips: THREE.AnimationClip[];
    activeAction: THREE.AnimationAction | null;
    xrSession: XRSession | null;
    hitTestSource: XRHitTestSource | null;
    mediaStream: MediaStream | null;
  } | null>(null);

  useEffect(() => {
    const ctx = refs.current;
    if (!ctx) return;
    if (!ctx.customRoot) {
      ctx.dancer.root.visible = true;
      ctx.dancer.root.position.set(0, 0, 0);
      return;
    }
    if (danceBesideModel) {
      ctx.dancer.root.visible = true;
      ctx.dancer.root.position.set(-0.56, 0, 0);
      ctx.customRoot.position.set(0.56, 0, 0);
    } else {
      ctx.dancer.root.visible = false;
      ctx.dancer.root.position.set(0, 0, 0);
      ctx.customRoot.position.set(0, 0, 0);
    }
    ctx.customColliders = extractSolidColliders(ctx.customRoot, ctx.modelAnchor);
  }, [danceBesideModel, uploadedModel]);

  useEffect(() => {
    const ctx = refs.current;
    if (!ctx || !ctx.mixer || !ctx.clips.length) return;
    const clip = ctx.clips[activeClipIndex] || ctx.clips[0];
    if (!clip) return;
    ctx.activeAction?.stop();
    const action = ctx.mixer.clipAction(clip);
    action.reset().play();
    ctx.activeAction = action;
  }, [activeClipIndex]);

  const updateMode = useCallback(
    (next: ArModeState) => {
      arModeRef.current = next;
      setArMode(next);
      onModeChange(next);
    },
    [onModeChange]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      let webxr = false;
      try {
        const nav = navigator as Navigator & { xr?: XRSystem };
        if (nav.xr && typeof nav.xr.isSessionSupported === 'function') {
          webxr = await nav.xr.isSessionSupported('immersive-ar');
        }
      } catch {
        webxr = false;
      }
      const camera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (active) onCapabilities({ webxr, camera, ios });
    })();
    return () => {
      active = false;
    };
  }, [onCapabilities]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    } catch {
      onWebglError();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
    camera.position.set(0.35, 1.55, 3.45);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0.92, 0);
    controls.minDistance = 1.1;
    controls.maxDistance = 8;
    controls.maxPolarAngle = Math.PI * 0.49;

    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x3b5249, 1.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.5);
    keyLight.position.set(2.8, 4.6, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 15;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -1;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdf4085, 1.35);
    rimLight.position.set(-2.6, 2.5, -2.5);
    scene.add(rimLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.45, 0.08, 48),
      new THREE.MeshStandardMaterial({ color: 0x162630, roughness: 0.72, metalness: 0.18 })
    );
    disc.position.y = -0.04;
    disc.receiveShadow = true;
    stageGroup.add(disc);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.018, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x9ccdc1, emissive: 0x9ccdc1, emissiveIntensity: 0.35 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.004;
    stageGroup.add(rim);

    const grid = new THREE.GridHelper(6, 16, 0x3c5963, 0x223640);
    grid.position.y = -0.08;
    stageGroup.add(grid);

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.5, 48),
      new THREE.MeshBasicMaterial({ color: 0xdf4085, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.006;
    scene.add(floorRing);

    const reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x9ccdc1 })
    );
    reticle.matrixAutoUpdate = false;
    reticle.visible = false;
    scene.add(reticle);

    const modelAnchor = new THREE.Group();
    scene.add(modelAnchor);

    const dancer = buildDancerRig();
    modelAnchor.add(dancer.root);

    refs.current = {
      renderer,
      scene,
      camera,
      controls,
      stageGroup,
      modelAnchor,
      dancer,
      floorRing,
      reticle,
      customRoot: null,
      customColliders: [],
      mixer: null,
      clips: [],
      activeAction: null,
      xrSession: null,
      hitTestSource: null,
      mediaStream: null,
    };

    const resize = () => {
      if (renderer.xr.isPresenting) return;
      const w = Math.max(1, viewport.clientWidth);
      const h = Math.max(1, viewport.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(viewport);

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(viewport);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clock = new THREE.Clock();
    let elapsed = 0;
    const camPush = new THREE.Vector3();

    const renderLoop = (_time: number, frame?: XRFrame) => {
      const ctx = refs.current;
      if (!ctx) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      if (!renderer.xr.isPresenting && (document.hidden || !visible)) return;

      if (playingRef.current) elapsed += dt;

      const targetScale = scaleRef.current;
      modelAnchor.scale.setScalar(targetScale);
      floorRing.scale.setScalar(targetScale);

      if (ctx.customRoot) {
        if (ctx.mixer && playingRef.current) {
          ctx.mixer.update(dt);
          enforceFloorContact(ctx.customRoot, ctx.modelAnchor);
          ctx.customColliders = extractSolidColliders(ctx.customRoot, ctx.modelAnchor);
        } else if (!ctx.clips.length && playingRef.current && !reduced) {
          ctx.customRoot.rotation.y += dt * 0.45;
          enforceFloorContact(ctx.customRoot, ctx.modelAnchor);
          ctx.customColliders = extractSolidColliders(ctx.customRoot, ctx.modelAnchor);
        }
      }

      if (ctx.dancer.root.visible) {
        applyDancePose(ctx.dancer, moveRef.current, elapsed, reduced);
        resolveRigCollisions(ctx.dancer, ctx.customRoot && besideRef.current ? ctx.customColliders : []);
      }

      if (frame && ctx.hitTestSource && renderer.xr.isPresenting) {
        const refSpace = renderer.xr.getReferenceSpace();
        if (refSpace) {
          const hits = frame.getHitTestResults(ctx.hitTestSource);
          if (hits.length > 0) {
            const pose = hits[0].getPose(refSpace);
            if (pose) {
              ctx.reticle.visible = true;
              ctx.reticle.matrix.fromArray(pose.transform.matrix);
            }
          } else {
            ctx.reticle.visible = false;
          }
        }
      }

      if (!renderer.xr.isPresenting) {
        controls.update();
        // Solid camera collision against stage floor & every solid model collider
        if (camera.position.y < 0.14) camera.position.y = 0.14;
        const camColliders: SolidSphere[] = [];
        if (ctx.customRoot) {
          for (const c of ctx.customColliders) {
            camColliders.push({
              center: c.center.clone().multiplyScalar(targetScale).add(ctx.modelAnchor.position),
              radius: c.radius * targetScale + 0.25,
            });
          }
        }
        if (ctx.dancer.root.visible) {
          camColliders.push({
            center: ctx.dancer.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)).multiplyScalar(targetScale).add(ctx.modelAnchor.position),
            radius: 0.75 * targetScale + 0.25,
          });
        }
        for (const col of camColliders) {
          camPush.subVectors(camera.position, col.center);
          const d = camPush.length();
          if (d < col.radius) {
            if (d > 1e-4) camPush.multiplyScalar(col.radius / d);
            else camPush.set(0, 0.4, col.radius);
            camera.position.copy(col.center).add(camPush);
          }
        }
      }
      renderer.render(scene, camera);
    };

    renderer.setAnimationLoop(renderLoop);

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      const ctx = refs.current;
      if (ctx?.xrSession) {
        void ctx.xrSession.end().catch(() => {});
      }
      if (ctx?.mediaStream) {
        ctx.mediaStream.getTracks().forEach((t) => t.stop());
      }
      if (ctx?.customRoot) disposeObject3D(ctx.customRoot);
      disposeObject3D(dancer.root);
      disposeObject3D(stageGroup);
      floorRing.geometry.dispose();
      (floorRing.material as THREE.Material).dispose();
      reticle.geometry.dispose();
      (reticle.material as THREE.Material).dispose();
      renderer.dispose();
      refs.current = null;
    };
  }, [onWebglError]);

  const stopCameraStream = useCallback(() => {
    const ctx = refs.current;
    if (ctx?.mediaStream) {
      ctx.mediaStream.getTracks().forEach((t) => t.stop());
      ctx.mediaStream = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const restoreStudioStage = useCallback(() => {
    const ctx = refs.current;
    if (!ctx) return;
    ctx.stageGroup.visible = true;
    ctx.reticle.visible = false;
    ctx.modelAnchor.position.set(0, 0, 0);
    ctx.floorRing.position.set(0, 0.006, 0);
    ctx.controls.enabled = true;
    ctx.camera.position.set(0.35, 1.55, 3.45);
    ctx.controls.target.set(0, 0.92, 0);
    ctx.controls.update();
    updateMode('studio');
  }, [updateMode]);

  const exitAr = useCallback(async () => {
    const ctx = refs.current;
    if (!ctx) return;
    if (ctx.xrSession) {
      await ctx.xrSession.end().catch(() => {});
      ctx.xrSession = null;
      ctx.renderer.xr.enabled = false;
    }
    stopCameraStream();
    restoreStudioStage();
  }, [restoreStudioStage, stopCameraStream]);

  const captureSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const c2d = out.getContext('2d');
    if (!c2d) return;
    if (arModeRef.current === 'camera-ar' && video && video.readyState >= 2) {
      const vw = video.videoWidth || out.width;
      const vh = video.videoHeight || out.height;
      const scaleCover = Math.max(out.width / vw, out.height / vh);
      const dw = vw * scaleCover;
      const dh = vh * scaleCover;
      c2d.drawImage(video, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
    } else {
      c2d.fillStyle = '#14232c';
      c2d.fillRect(0, 0, out.width, out.height);
    }
    c2d.drawImage(canvas, 0, 0, out.width, out.height);
    const link = document.createElement('a');
    link.download = `cc-ar-studio-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  }, []);

  useImperativeHandle(
    sceneRef,
    () => ({
      async loadGlbFile(file: File) {
        const ctx = refs.current;
        if (!ctx) return;
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
          onStatus('Please pick a .glb or .gltf 3D model file.', true);
          return;
        }
        if (file.size > MAX_GLB_BYTES) {
          onStatus('That model is larger than 50 MB. Please choose a smaller .glb file.', true);
          return;
        }
        onStatus('Loading 3D model...', false);
        try {
          const buffer = await file.arrayBuffer();
          const loader = new GLTFLoader();
          const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
            loader.parse(buffer, '', (result) => resolve(result), (err) => reject(err));
          });

          const wrapper = new THREE.Group();
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const normScale = 1.65 / maxDim;
          model.scale.setScalar(normScale);
          model.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);

          let meshCount = 0;
          model.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              meshCount++;
              node.castShadow = true;
              node.receiveShadow = true;
            }
          });
          wrapper.add(model);

          if (ctx.customRoot) {
            ctx.modelAnchor.remove(ctx.customRoot);
            disposeObject3D(ctx.customRoot);
          }
          ctx.mixer?.stopAllAction();
          ctx.dancer.root.visible = besideRef.current;
          ctx.dancer.root.position.set(besideRef.current ? -0.56 : 0, 0, 0);
          wrapper.position.set(besideRef.current ? 0.56 : 0, 0, 0);
          ctx.customRoot = wrapper;
          ctx.modelAnchor.add(wrapper);
          ctx.customColliders = extractSolidColliders(wrapper, ctx.modelAnchor);

          const clips = gltf.animations || [];
          ctx.clips = clips;
          if (clips.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            const action = mixer.clipAction(clips[0]);
            action.play();
            ctx.mixer = mixer;
            ctx.activeAction = action;
          } else {
            ctx.mixer = null;
            ctx.activeAction = null;
          }

          onModelLoaded({
            name: file.name,
            sizeBytes: file.size,
            clips: clips.map((c, idx) => c.name || `Animation ${idx + 1}`),
            meshCount,
          });
          onStatus(null);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Could not parse that GLB file.';
          onStatus(
            message.includes('DRACO')
              ? 'This GLB uses Draco compression; export an uncompressed .glb (or standard glTF) to preview it here.'
              : `Could not load model: ${message}`,
            true
          );
        }
      },

      resetToDancer() {
        const ctx = refs.current;
        if (!ctx) return;
        ctx.mixer?.stopAllAction();
        ctx.mixer = null;
        ctx.activeAction = null;
        ctx.clips = [];
        ctx.customColliders = [];
        if (ctx.customRoot) {
          ctx.modelAnchor.remove(ctx.customRoot);
          disposeObject3D(ctx.customRoot);
          ctx.customRoot = null;
        }
        ctx.dancer.root.visible = true;
        ctx.dancer.root.position.set(0, 0, 0);
        onModelLoaded(null);
        onStatus(null);
      },

      resetCamera() {
        const ctx = refs.current;
        if (!ctx) return;
        ctx.camera.position.set(0.35, 1.55, 3.45);
        ctx.controls.target.set(0, 0.92, 0);
        ctx.controls.update();
      },

      async enterAr() {
        const ctx = refs.current;
        if (!ctx) return;
        onStatus(null);

        const nav = navigator as Navigator & { xr?: XRSystem };
        let xrSupported = false;
        try {
          if (nav.xr && typeof nav.xr.isSessionSupported === 'function') {
            xrSupported = await nav.xr.isSessionSupported('immersive-ar');
          }
        } catch {
          xrSupported = false;
        }

        if (xrSupported && nav.xr) {
          try {
            const sessionInit: XRSessionInit = {
              requiredFeatures: ['local'],
              optionalFeatures: ['hit-test', 'dom-overlay'],
              ...(overlayRef.current ? { domOverlay: { root: overlayRef.current } } : {}),
            };
            const session = await nav.xr.requestSession('immersive-ar', sessionInit);
            ctx.xrSession = session;
            ctx.stageGroup.visible = false;
            ctx.controls.enabled = false;
            ctx.modelAnchor.position.set(0, -0.5, -1.6);
            ctx.floorRing.position.set(0, -0.494, -1.6);

            ctx.renderer.xr.enabled = true;
            ctx.renderer.xr.setReferenceSpaceType('local');
            await ctx.renderer.xr.setSession(session);

            try {
              const viewerSpace = await session.requestReferenceSpace('viewer');
              if (session.requestHitTestSource) {
                ctx.hitTestSource = (await session.requestHitTestSource({ space: viewerSpace })) ?? null;
              }
            } catch {
              ctx.hitTestSource = null;
            }

            const onSelect = () => {
              if (!ctx.reticle.visible) return;
              const pos = new THREE.Vector3().setFromMatrixPosition(ctx.reticle.matrix);
              ctx.modelAnchor.position.copy(pos);
              ctx.floorRing.position.set(pos.x, pos.y + 0.006, pos.z);
            };
            session.addEventListener('select', onSelect);
            session.addEventListener(
              'end',
              () => {
                session.removeEventListener('select', onSelect);
                ctx.hitTestSource = null;
                ctx.xrSession = null;
                ctx.renderer.xr.enabled = false;
                restoreStudioStage();
              },
              { once: true }
            );
            updateMode('webxr-ar');
            return;
          } catch {
            // Fall through to Camera AR passthrough
          }
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          onStatus('Neither WebXR nor camera access is available in this browser.', true);
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
          ctx.mediaStream = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play().catch(() => {});
          }
          ctx.stageGroup.visible = false;
          updateMode('camera-ar');
        } catch {
          onStatus('Camera permission was declined or no camera was found. You can still inspect the 3D stage here.', true);
        }
      },

      exitAr,

      async exportUsdzUrl(): Promise<string> {
        const ctx = refs.current;
        if (!ctx) throw new Error('Scene not ready');
        const target = ctx.customRoot && !besideRef.current ? ctx.customRoot : ctx.modelAnchor;
        const exporter = new USDZExporter();
        const arraybuffer = await exporter.parseAsync(target);
        const blob = new Blob([arraybuffer], { type: 'model/vnd.usdz+zip' });
        return URL.createObjectURL(blob);
      },

      captureSnapshot,
    }),
    [captureSnapshot, exitAr, onModelLoaded, onStatus, restoreStudioStage, updateMode]
  );

  const inAr = arMode !== 'studio';

  return (
    <div
      ref={viewportRef}
      className={`ar-studio__viewport ${inAr ? 'ar-studio__viewport--ar' : ''} ${
        arMode === 'camera-ar' ? 'ar-studio__viewport--fullscreen' : ''
      }`}
    >
      <video
        ref={videoRef}
        className="ar-studio__video"
        playsInline
        muted
        autoPlay
        style={{ display: arMode === 'camera-ar' ? 'block' : 'none' }}
      />
      <canvas ref={canvasRef} className="ar-studio__canvas" aria-label="Interactive 3D and AR viewport" />
      <div ref={overlayRef} className="ar-studio__overlay">
        <div className="ar-studio__overlay-top">
          <span className={`ar-studio__badge ${inAr ? 'ar-studio__badge--ar' : ''}`}>
            {arMode === 'webxr-ar'
              ? 'WEBXR SPATIAL AR'
              : arMode === 'camera-ar'
                ? 'CAMERA AR PASSTHROUGH'
                : '3D STUDIO STAGE'}
          </span>
          {inAr && (
            <div className="ar-studio__hud-group">
              <button type="button" className="ar-studio__hud-pill" onClick={onTogglePlay}>
                {playing ? 'Pause' : 'Play'}
              </button>
              <button type="button" className="ar-studio__hud-pill" onClick={() => onChangeScale(-0.15)}>
                Scale −
              </button>
              <button type="button" className="ar-studio__hud-pill" onClick={() => onChangeScale(0.15)}>
                Scale +
              </button>
              {arMode === 'camera-ar' && (
                <button type="button" className="ar-studio__hud-pill" onClick={captureSnapshot}>
                  Snapshot
                </button>
              )}
              <button
                type="button"
                className="ar-studio__hud-pill ar-studio__hud-pill--active"
                onClick={() => void exitAr()}
              >
                Exit AR
              </button>
            </div>
          )}
        </div>
        {inAr && (
          <div className="ar-studio__overlay-bottom">
            {(!uploadedModel || danceBesideModel) ? (
              <div className="ar-studio__hud-group">
                {moves.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`ar-studio__hud-pill ${activeMove === m.id ? 'ar-studio__hud-pill--active' : ''}`}
                    onClick={() => onSelectMove(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="ar-studio__hud-pill" style={{ cursor: 'default' }}>
                {uploadedModel.name} · {Math.round(scale * 100)}%
              </span>
            )}
            <span className="ar-studio__hud-pill" style={{ cursor: 'default' }}>
              {arMode === 'webxr-ar'
                ? 'Tap a surface to place'
                : 'Drag to orbit · scroll/pinch to zoom'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
