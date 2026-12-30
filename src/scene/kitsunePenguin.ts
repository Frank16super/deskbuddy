import * as THREE from 'three';
import type { KitsuneAnimation, MoodState } from '../types';

export interface MoodVisuals {
  hex: number;
  emissive: number;
  label: string;
  tailSpeed: number;
  wispSpeed: number;
}

export const MOOD_VISUALS: Record<MoodState, MoodVisuals> = {
  cool: {
    hex: 0x7fd4e6,
    emissive: 0x2d8ca3,
    label: 'Cool',
    tailSpeed: 1.0,
    wispSpeed: 0.65,
  },
  warm: {
    hex: 0xf4c152,
    emissive: 0xc27d1a,
    label: 'Warm',
    tailSpeed: 1.65,
    wispSpeed: 1.2,
  },
  hot: {
    hex: 0xf05f55,
    emissive: 0xb8271e,
    label: 'Hot',
    tailSpeed: 2.6,
    wispSpeed: 2.0,
  },
};

export interface KitsuneRig {
  root: THREE.Group;
  pedestalRingMat: THREE.MeshStandardMaterial;
  tailGlowMat: THREE.MeshStandardMaterial;
  wispMat: THREE.MeshStandardMaterial;
  update: (
    delta: number,
    elapsed: number,
    anim: KitsuneAnimation,
    mood: MoodState,
    burstAmount: number
  ) => void;
  dispose: () => void;
}

// Reusable scratch objects to prevent per-frame GC spikes
const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();
const _targetEmissive = new THREE.Color();

/** Procedural sRGB fur texture for the fox face with kitsune crimson markings. */
function createFoxFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base warm fox ginger-copper
  ctx.fillStyle = '#e56a2c';
  ctx.fillRect(0, 0, 512, 512);

  // Soft cream lower muzzle & cheeks gradient (centered near UV front u=0.5, v=0.5)
  const cheekGrad = ctx.createRadialGradient(256, 315, 25, 256, 330, 175);
  cheekGrad.addColorStop(0, '#fff7eb');
  cheekGrad.addColorStop(0.58, '#f8e9d6');
  cheekGrad.addColorStop(0.86, 'rgba(235, 130, 68, 0.35)');
  cheekGrad.addColorStop(1, 'rgba(229, 106, 44, 0)');
  ctx.fillStyle = cheekGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Extra fluffy cheek flares
  const leftCheek = ctx.createRadialGradient(178, 290, 10, 178, 290, 74);
  leftCheek.addColorStop(0, '#fff8ee');
  leftCheek.addColorStop(1, 'rgba(255, 248, 238, 0)');
  ctx.fillStyle = leftCheek;
  ctx.fillRect(90, 210, 170, 170);

  const rightCheek = ctx.createRadialGradient(334, 290, 10, 334, 290, 74);
  rightCheek.addColorStop(0, '#fff8ee');
  rightCheek.addColorStop(1, 'rgba(255, 248, 238, 0)');
  ctx.fillStyle = rightCheek;
  ctx.fillRect(252, 210, 170, 170);

  // Traditional crimson kitsune markings on forehead & cheeks
  ctx.strokeStyle = '#c83434';
  ctx.fillStyle = '#c83434';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';

  // Forehead flame diamond
  ctx.beginPath();
  ctx.moveTo(256, 152);
  ctx.quadraticCurveTo(270, 178, 256, 198);
  ctx.quadraticCurveTo(242, 178, 256, 152);
  ctx.fill();

  // Cheek streaks
  ctx.beginPath();
  ctx.moveTo(156, 266);
  ctx.quadraticCurveTo(176, 275, 192, 282);
  ctx.moveTo(164, 286);
  ctx.quadraticCurveTo(181, 292, 194, 295);
  ctx.moveTo(356, 266);
  ctx.quadraticCurveTo(336, 275, 320, 282);
  ctx.moveTo(348, 286);
  ctx.quadraticCurveTo(331, 292, 318, 295);
  ctx.stroke();

  // Delicate plush fur strokes
  ctx.strokeStyle = 'rgba(255, 244, 224, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 180; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 5) - 2) * 3, y + 12);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural sRGB gradient for the 9 plush kitsune tails (copper -> orange -> cream tip). */
function createTailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#b94418');
  grad.addColorStop(0.28, '#e86f2c');
  grad.addColorStop(0.62, '#f59c4d');
  grad.addColorStop(0.76, '#fff5e4');
  grad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical fur streaks along tail length
  ctx.fillStyle = 'rgba(255, 248, 232, 0.18)';
  for (let i = 0; i < 48; i++) {
    const y = (i * 19) % 256;
    const x = 140 + ((i * 29) % 60);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 28, y + 4);
    ctx.lineTo(x + 8, y + 8);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial contact shadow plane texture. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a curved, fluffy, tapered kitsune tail BufferGeometry
 * with UV.x running 0 (root) -> 1 (tip) so our gradient texture wraps smoothly.
 */
function createFluffyTailGeometry(length: number, maxRadius: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, length * 0.28, -length * 0.22),
    new THREE.Vector3(0, length * 0.64, -length * 0.34),
    new THREE.Vector3(0, length * 0.94, -length * 0.14),
    new THREE.Vector3(0, length * 1.06, -length * 0.04),
  ]);

  const tubularSegments = 22;
  const radialSegments = 12;
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Fluffy fox-tail thickness profile: narrow base -> plump upper-mid -> pointed tip
    const r =
      maxRadius *
      Math.max(
        0.008,
        Math.sin(Math.pow(t, 0.72) * Math.PI) * (0.85 + 0.35 * Math.sin(t * Math.PI))
      );

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const px = center.x + r * (cosT * N.x + sinT * B.x);
      const py = center.y + r * (cosT * N.y + sinT * B.y);
      const pz = center.z + r * (cosT * N.z + sinT * B.z);
      positions.push(px, py, pz);
      uvs.push(t, v);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildKitsunePenguin(maxAnisotropy = 4): KitsuneRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // ---------------- PROCEDURAL TEXTURES ----------------
  const faceTex = track(createFoxFaceTexture());
  faceTex.anisotropy = maxAnisotropy;
  const tailTex = track(createTailTexture());
  tailTex.anisotropy = maxAnisotropy;
  const shadowTex = track(createContactShadowTexture());

  // ---------------- PBR MATERIALS ----------------
  const suitDarkMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b2130,
      roughness: 0.78,
      metalness: 0.04,
      sheen: 0.45,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0x4b5c82),
    })
  );

  const suitBellyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f6fb,
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color(0xffffff),
    })
  );

  const beakOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf28f24,
      roughness: 0.42,
      metalness: 0.05,
    })
  );

  const foxFaceMat = track(
    new THREE.MeshPhysicalMaterial({
      map: faceTex,
      roughness: 0.74,
      metalness: 0.0,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xffcfa0),
    })
  );

  const foxFurMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe56a2c,
      roughness: 0.76,
      metalness: 0.0,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffb578),
    })
  );

  const earTipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x201a1e,
      roughness: 0.7,
      metalness: 0.05,
    })
  );

  const creamFurMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e6,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const tailMat = track(
    new THREE.MeshPhysicalMaterial({
      map: tailTex,
      roughness: 0.74,
      metalness: 0.0,
      sheen: 0.5,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xfff1dc),
    })
  );

  const tailGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: MOOD_VISUALS.cool.hex,
      emissive: MOOD_VISUALS.cool.emissive,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.1,
    })
  );

  const noseMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x15151a,
      roughness: 0.15,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    })
  );

  const eyeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x12151f,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    })
  );

  const eyeCatchMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    })
  );

  const ribbonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9353a,
      roughness: 0.52,
      metalness: 0.05,
    })
  );

  const goldBellMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4c450,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.6,
    })
  );

  // ---------------- STUDIO PEDESTAL ----------------
  const pedestalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x222733,
      roughness: 0.42,
      metalness: 0.55,
    })
  );
  const pedestalRingMat = track(
    new THREE.MeshStandardMaterial({
      color: MOOD_VISUALS.cool.hex,
      emissive: MOOD_VISUALS.cool.emissive,
      emissiveIntensity: 1.3,
      roughness: 0.25,
      metalness: 0.3,
    })
  );

  const baseGeo = track(new THREE.CylinderGeometry(1.42, 1.54, 0.18, 48));
  const baseMesh = new THREE.Mesh(baseGeo, pedestalMat);
  baseMesh.position.y = -0.09;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  const ringGeo = track(new THREE.TorusGeometry(1.41, 0.022, 16, 64));
  const ringMesh = new THREE.Mesh(ringGeo, pedestalRingMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = -0.005;
  root.add(ringMesh);

  const shadowGeo = track(new THREE.PlaneGeometry(2.6, 2.6));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.004;
  root.add(shadowPlane);

  // ---------------- CHARACTER RIG ROOT ----------------
  const character = new THREE.Group();
  root.add(character);

  // ---------------- PENGUIN FEET (GROUNDED AT Y=0) ----------------
  const footShapeGeo = track(new THREE.SphereGeometry(0.18, 18, 14));
  const toeGeo = track(new THREE.SphereGeometry(0.085, 12, 10));

  const buildFoot = (side: -1 | 1): THREE.Group => {
    const f = new THREE.Group();
    const main = new THREE.Mesh(footShapeGeo, beakOrangeMat);
    main.scale.set(1.05, 0.45, 1.45);
    main.position.set(0, 0.08, 0.07);
    main.castShadow = true;
    f.add(main);

    for (const off of [-0.11, 0, 0.11]) {
      const toe = new THREE.Mesh(toeGeo, beakOrangeMat);
      toe.scale.set(0.85, 0.58, 1.25);
      toe.position.set(off, 0.055, off === 0 ? 0.30 : 0.27);
      toe.castShadow = true;
      f.add(toe);
    }

    f.position.set(side * 0.3, 0, 0.06);
    f.rotation.y = side * 0.18;
    return f;
  };

  const leftFoot = buildFoot(-1);
  const rightFoot = buildFoot(1);
  character.add(leftFoot, rightFoot);

  // ---------------- BODY GROUP (BOUNCE & BREATHE) ----------------
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.12;
  character.add(bodyGroup);

  // Plump pear-shaped penguin onesie torso via LatheGeometry
  const torsoPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.46, 0.03),
    new THREE.Vector2(0.68, 0.26),
    new THREE.Vector2(0.74, 0.56),
    new THREE.Vector2(0.68, 0.88),
    new THREE.Vector2(0.52, 1.18),
    new THREE.Vector2(0.36, 1.32),
    new THREE.Vector2(0.01, 1.36),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoPts, 36));
  const torso = new THREE.Mesh(torsoGeo, suitDarkMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Rounded cream-white penguin belly bib
  const bellyGeo = track(new THREE.SphereGeometry(0.56, 32, 24));
  const belly = new THREE.Mesh(bellyGeo, suitBellyMat);
  belly.scale.set(0.86, 1.05, 0.44);
  belly.position.set(0, 0.58, 0.48);
  belly.receiveShadow = true;
  bodyGroup.add(belly);

  // Cute decorative belly seam zipper tab
  const zipGeo = track(new THREE.CapsuleGeometry(0.018, 0.06, 6, 10));
  const zip = new THREE.Mesh(zipGeo, goldBellMat);
  zip.position.set(0, 1.04, 0.62);
  bodyGroup.add(zip);

  // Penguin flipper arms (articulated shoulder pivots)
  const flipperGeo = track(new THREE.SphereGeometry(0.24, 20, 16));
  const flipperTrimGeo = track(new THREE.SphereGeometry(0.18, 16, 12));

  const buildFlipper = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.64, 1.04, 0.04);

    const outer = new THREE.Mesh(flipperGeo, suitDarkMat);
    outer.scale.set(0.45, 1.72, 0.82);
    outer.position.set(side * 0.08, -0.32, 0.02);
    outer.rotation.z = side * 0.12;
    outer.castShadow = true;
    pivot.add(outer);

    const inner = new THREE.Mesh(flipperTrimGeo, suitBellyMat);
    inner.scale.set(0.24, 1.5, 0.66);
    inner.position.set(side * 0.02, -0.33, 0.05);
    inner.rotation.z = side * 0.12;
    pivot.add(inner);

    return pivot;
  };

  const leftArm = buildFlipper(-1);
  const rightArm = buildFlipper(1);
  bodyGroup.add(leftArm, rightArm);

  // Crimson collar ribbon + gleaming gold kitsune shrine bell
  const collarGeo = track(new THREE.TorusGeometry(0.42, 0.062, 16, 40));
  const collar = new THREE.Mesh(collarGeo, ribbonMat);
  collar.rotation.x = Math.PI / 2 + 0.08;
  collar.position.set(0, 1.24, 0.04);
  collar.castShadow = true;
  bodyGroup.add(collar);

  const bellGroup = new THREE.Group();
  bellGroup.position.set(0, 1.13, 0.48);
  const bellGeo = track(new THREE.SphereGeometry(0.105, 22, 18));
  const bell = new THREE.Mesh(bellGeo, goldBellMat);
  bell.castShadow = true;
  bellGroup.add(bell);
  const bellRimGeo = track(new THREE.TorusGeometry(0.102, 0.014, 10, 24));
  const bellRim = new THREE.Mesh(bellRimGeo, goldBellMat);
  bellRim.rotation.x = Math.PI / 2;
  bellGroup.add(bellRim);
  const bellSlitGeo = track(new THREE.SphereGeometry(0.032, 10, 8));
  const bellSlit = new THREE.Mesh(bellSlitGeo, noseMat);
  bellSlit.position.set(0, -0.04, 0.095);
  bellGroup.add(bellSlit);
  bodyGroup.add(bellGroup);

  // ---------------- HEAD GROUP (PENGUIN HOOD + KITSUNE FOX FACE) ----------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0.06);
  bodyGroup.add(headGroup);

  // Snug dark penguin hood wrapping the back, sides, and crown
  const hoodGeo = track(new THREE.SphereGeometry(0.62, 34, 26));
  const hood = new THREE.Mesh(hoodGeo, suitDarkMat);
  hood.scale.set(1.06, 0.96, 1.02);
  hood.position.set(0, 0.04, -0.06);
  hood.castShadow = true;
  hood.receiveShadow = true;
  headGroup.add(hood);

  // Soft white penguin hood trim ring framing the fox face
  const hoodTrimGeo = track(new THREE.TorusGeometry(0.46, 0.055, 16, 40));
  const hoodTrim = new THREE.Mesh(hoodTrimGeo, suitBellyMat);
  hoodTrim.position.set(0, 0.0, 0.34);
  hoodTrim.scale.set(1.06, 0.94, 0.9);
  headGroup.add(hoodTrim);

  // Cute sculpted penguin beak visor perched on the hood forehead
  const beakGeo = track(new THREE.ConeGeometry(0.18, 0.34, 20));
  const beak = new THREE.Mesh(beakGeo, beakOrangeMat);
  beak.rotation.x = Math.PI * 0.56;
  beak.scale.set(1.25, 0.65, 1.0);
  beak.position.set(0, 0.44, 0.52);
  beak.castShadow = true;
  headGroup.add(beak);

  // Penguin hood eyes (cute white button eyes on top of the hood)
  const hoodEyeWhiteGeo = track(new THREE.SphereGeometry(0.058, 12, 10));
  const hoodEyePupilGeo = track(new THREE.SphereGeometry(0.032, 10, 8));
  for (const side of [-1, 1] as const) {
    const hw = new THREE.Mesh(hoodEyeWhiteGeo, suitBellyMat);
    hw.position.set(side * 0.24, 0.45, 0.43);
    headGroup.add(hw);
    const hp = new THREE.Mesh(hoodEyePupilGeo, noseMat);
    hp.position.set(side * 0.245, 0.455, 0.478);
    headGroup.add(hp);
  }

  // Kitsune Fox Face (textured copper-to-cream sphere oriented forward)
  const faceGeo = track(new THREE.SphereGeometry(0.45, 32, 24));
  const face = new THREE.Mesh(faceGeo, foxFaceMat);
  face.scale.set(1.08, 0.93, 0.88);
  face.position.set(0, -0.02, 0.23);
  face.rotation.y = -Math.PI / 2; // Align texture center (u=0.5) to +Z
  face.castShadow = true;
  headGroup.add(face);

  // Sculpted fox snout & glossy obsidian button nose
  const snoutGeo = track(new THREE.SphereGeometry(0.16, 20, 16));
  const snout = new THREE.Mesh(snoutGeo, creamFurMat);
  snout.scale.set(1.15, 0.72, 1.25);
  snout.position.set(0, -0.1, 0.59);
  headGroup.add(snout);

  const noseGeo = track(new THREE.SphereGeometry(0.058, 16, 12));
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.scale.set(1.18, 0.84, 0.9);
  nose.position.set(0, -0.05, 0.76);
  headGroup.add(nose);

  // Cute curved mouth hints (left & right smile whiskers)
  const mouthGeo = track(new THREE.TorusGeometry(0.048, 0.011, 8, 16, Math.PI));
  for (const side of [-1, 1] as const) {
    const m = new THREE.Mesh(mouthGeo, noseMat);
    m.position.set(side * 0.046, -0.12, 0.735);
    m.rotation.z = Math.PI;
    headGroup.add(m);
  }

  // Expressive Blinking Kitsune Eyes
  const eyeGeo = track(new THREE.SphereGeometry(0.088, 18, 16));
  const catchLargeGeo = track(new THREE.SphereGeometry(0.028, 10, 8));
  const catchSmallGeo = track(new THREE.SphereGeometry(0.014, 8, 6));
  const irisGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: MOOD_VISUALS.cool.hex,
    })
  );
  const irisArcGeo = track(new THREE.TorusGeometry(0.054, 0.011, 8, 20, Math.PI * 0.8));

  const eyeGroups: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const eg = new THREE.Group();
    eg.position.set(side * 0.2, 0.05, 0.56);
    eg.rotation.y = side * 0.26;

    const eyeball = new THREE.Mesh(eyeGeo, eyeMat);
    eyeball.scale.set(0.88, 1.15, 0.55);
    eg.add(eyeball);

    const glowArc = new THREE.Mesh(irisArcGeo, irisGlowMat);
    glowArc.position.set(0, -0.025, 0.044);
    glowArc.rotation.z = Math.PI * 1.1;
    eg.add(glowArc);

    const catch1 = new THREE.Mesh(catchLargeGeo, eyeCatchMat);
    catch1.position.set(-0.025, 0.036, 0.048);
    eg.add(catch1);

    const catch2 = new THREE.Mesh(catchSmallGeo, eyeCatchMat);
    catch2.position.set(0.028, -0.015, 0.047);
    eg.add(catch2);

    headGroup.add(eg);
    eyeGroups.push(eg);
  }

  // Tall, expressive Kitsune Ears poking cleanly through the penguin hood
  const earOuterGeo = track(new THREE.ConeGeometry(0.2, 0.68, 18));
  const earInnerGeo = track(new THREE.ConeGeometry(0.115, 0.46, 14));
  const earTipGeo = track(new THREE.ConeGeometry(0.075, 0.22, 12));

  const buildEar = (side: -1 | 1): THREE.Group => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.36, 0.44, -0.02);
    eg.rotation.z = -side * 0.34;
    eg.rotation.x = 0.08;

    const outer = new THREE.Mesh(earOuterGeo, foxFurMat);
    outer.position.y = 0.3;
    outer.scale.set(0.95, 1.0, 0.56);
    outer.castShadow = true;
    eg.add(outer);

    const inner = new THREE.Mesh(earInnerGeo, creamFurMat);
    inner.position.set(0, 0.25, 0.055);
    inner.scale.set(0.9, 1.0, 0.42);
    eg.add(inner);

    const tip = new THREE.Mesh(earTipGeo, earTipMat);
    tip.position.set(0, 0.54, 0.0);
    tip.scale.set(0.95, 1.0, 0.56);
    eg.add(tip);

    return eg;
  };

  const leftEar = buildEar(-1);
  const rightEar = buildEar(1);
  headGroup.add(leftEar, rightEar);

  // ---------------- NINE ARTICULATED KITSUNE TAILS ----------------
  const tailFanRoot = new THREE.Group();
  tailFanRoot.position.set(0, 0.44, -0.44);
  bodyGroup.add(tailFanRoot);

  const tailPivots: Array<{
    pivot: THREE.Group;
    baseRotZ: number;
    baseRotX: number;
    baseRotY: number;
    phase: number;
    spreadIdx: number;
  }> = [];

  const tailBaseGeo = track(createFluffyTailGeometry(1.55, 0.25));
  const tailTipGlowGeo = track(new THREE.SphereGeometry(0.085, 12, 10));

  const TAIL_COUNT = 9;
  for (let i = 0; i < TAIL_COUNT; i++) {
    // Spread from -1 .. +1 across all 9 tails in an iconic radial peacock fan
    const spread = (i / (TAIL_COUNT - 1)) * 2 - 1;
    const pivot = new THREE.Group();

    const mesh = new THREE.Mesh(tailBaseGeo, tailMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);

    // Subtle luminous fox-fire gem resting softly at the tip of every tail
    const tipGlow = new THREE.Mesh(tailTipGlowGeo, tailGlowMat);
    tipGlow.position.set(0, 1.62, -0.05);
    tipGlow.scale.set(0.85, 1.25, 0.85);
    pivot.add(tipGlow);

    // Fan silhouette with center tail standing tallest & outer tails framing wide
    const baseRotZ = -spread * 1.18;
    const baseRotX = -0.32 - Math.abs(spread) * 0.14;
    const baseRotY = -spread * 0.28;
    const scaleY = 1.08 - Math.abs(spread) * 0.16;
    const scaleXZ = 1.0 - Math.abs(spread) * 0.12;

    pivot.scale.set(scaleXZ, scaleY, scaleXZ);
    pivot.position.set(spread * 0.14, (1 - Math.abs(spread)) * 0.08, -Math.abs(spread) * 0.08);
    pivot.rotation.set(baseRotX, baseRotY, baseRotZ);

    tailFanRoot.add(pivot);
    tailPivots.push({
      pivot,
      baseRotZ,
      baseRotX,
      baseRotY,
      phase: i * 0.72,
      spreadIdx: spread,
    });
  }

  // ---------------- ORBITING FOX-FIRE WISPS (INSTANCEDMESH) ----------------
  const WISP_COUNT = 18;
  const wispGeo = track(new THREE.SphereGeometry(0.055, 10, 8));
  const wispMat = track(
    new THREE.MeshStandardMaterial({
      color: MOOD_VISUALS.cool.hex,
      emissive: MOOD_VISUALS.cool.emissive,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.0,
      transparent: true,
      opacity: 0.85,
    })
  );
  const wisps = new THREE.InstancedMesh(wispGeo, wispMat, WISP_COUNT);
  wisps.frustumCulled = false;
  root.add(wisps);

  const wispSeeds = Array.from({ length: WISP_COUNT }, (_, i) => ({
    angle: (i / WISP_COUNT) * Math.PI * 2,
    radius: 1.35 + (i % 4) * 0.22,
    height: 0.45 + ((i * 37) % 100) / 55,
    speed: 0.42 + (i % 5) * 0.11,
    bobPhase: i * 1.13,
  }));

  // Blinking timer state
  let blinkTimer = 2.6;
  let blinkPhase = 0;

  // ---------------- PER-FRAME ANIMATION UPDATE ----------------
  const update = (
    delta: number,
    elapsed: number,
    anim: KitsuneAnimation,
    mood: MoodState,
    burstAmount: number
  ) => {
    const moodCfg = MOOD_VISUALS[mood];
    const dt = Math.min(delta, 0.05);

    // Smooth color transitions synced to thermal mood
    _targetColor.setHex(moodCfg.hex);
    _targetEmissive.setHex(moodCfg.emissive);
    pedestalRingMat.color.lerp(_targetColor, Math.min(1, dt * 4));
    pedestalRingMat.emissive.lerp(_targetEmissive, Math.min(1, dt * 4));
    tailGlowMat.color.lerp(_targetColor, Math.min(1, dt * 4));
    tailGlowMat.emissive.lerp(_targetEmissive, Math.min(1, dt * 4));
    wispMat.color.lerp(_targetColor, Math.min(1, dt * 4));
    wispMat.emissive.lerp(_targetEmissive, Math.min(1, dt * 4));
    irisGlowMat.color.lerp(_targetColor, Math.min(1, dt * 4));

    // Natural eye blinking
    blinkTimer -= dt;
    if (blinkTimer <= 0 && blinkPhase <= 0) {
      blinkPhase = 0.18;
      blinkTimer = 2.2 + ((Math.sin(elapsed * 3.1) + 1) * 1.4);
    }
    let eyeScaleY = 1.0;
    if (blinkPhase > 0) {
      blinkPhase = Math.max(0, blinkPhase - dt);
      const p = blinkPhase / 0.18;
      eyeScaleY = 0.12 + Math.abs(p - 0.5) * 1.76;
    }
    for (const eg of eyeGroups) {
      eg.scale.y = THREE.MathUtils.damp(eg.scale.y, eyeScaleY, 22, dt);
    }

    // Target pose transforms depending on selected animation
    let targetBodyY = 0.12 + Math.sin(elapsed * 2.4) * 0.035;
    let targetBodyRotY = Math.sin(elapsed * 0.7) * 0.08;
    let targetBodyRotZ = 0;
    let targetHeadRotX = Math.sin(elapsed * 1.6) * 0.04;
    let targetHeadRotY = Math.sin(elapsed * 0.9) * 0.12;
    let targetHeadRotZ = Math.sin(elapsed * 1.2) * 0.05;
    let targetLeftArmZ = -0.18 + Math.sin(elapsed * 2.4) * 0.06;
    let targetRightArmZ = 0.18 - Math.sin(elapsed * 2.4) * 0.06;
    let targetLeftArmX = 0;
    let targetRightArmX = 0;
    let targetLeftFootRotX = 0;
    let targetRightFootRotX = 0;
    let tailAmp = 0.11;
    let charRotYTarget = 0;

    if (anim === 'wave') {
      targetBodyY = 0.13 + Math.sin(elapsed * 3.8) * 0.045;
      targetBodyRotZ = -0.05 + Math.sin(elapsed * 3.8) * 0.03;
      targetHeadRotZ = 0.12 + Math.sin(elapsed * 3.8) * 0.04;
      targetHeadRotY = 0.12;
      targetRightArmZ = 2.15 + Math.sin(elapsed * 10.5) * 0.38;
      targetRightArmX = -0.25;
      targetLeftArmZ = -0.35 + Math.sin(elapsed * 3.8) * 0.12;
      tailAmp = 0.17;
    } else if (anim === 'dance') {
      const hop = Math.abs(Math.sin(elapsed * 6.4));
      targetBodyY = 0.12 + hop * 0.24;
      targetBodyRotZ = Math.sin(elapsed * 3.2) * 0.12;
      targetBodyRotY = Math.sin(elapsed * 3.2) * 0.28;
      targetHeadRotZ = -Math.sin(elapsed * 3.2) * 0.14;
      targetHeadRotX = Math.sin(elapsed * 6.4) * 0.08;
      targetLeftArmZ = -0.65 - hop * 0.85;
      targetRightArmZ = 0.65 + hop * 0.85;
      targetLeftFootRotX = Math.sin(elapsed * 6.4) * 0.28;
      targetRightFootRotX = -Math.sin(elapsed * 6.4) * 0.28;
      tailAmp = 0.24;
    } else if (anim === 'spin') {
      targetBodyY = 0.18 + Math.sin(elapsed * 5.2) * 0.07;
      targetLeftArmZ = -1.15;
      targetRightArmZ = 1.15;
      targetHeadRotX = -0.06;
      charRotYTarget = elapsed * 2.4;
      tailAmp = 0.22;
    }

    // Playful interactive tap bounce burst
    if (burstAmount > 0.01) {
      targetBodyY += burstAmount * 0.28;
      targetLeftArmZ -= burstAmount * 0.9;
      targetRightArmZ += burstAmount * 0.9;
      tailAmp += burstAmount * 0.25;
    }

    // Smoothly damp character & body rig
    if (anim === 'spin') {
      character.rotation.y = charRotYTarget;
    } else {
      // Smoothly return facing front from spin
      const modY = ((character.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      character.rotation.y = THREE.MathUtils.damp(modY, 0, 5.5, dt);
    }

    bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, targetBodyY, 10, dt);
    bodyGroup.rotation.y = THREE.MathUtils.damp(bodyGroup.rotation.y, targetBodyRotY, 8, dt);
    bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, targetBodyRotZ, 8, dt);

    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadRotX, 8, dt);
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadRotY, 8, dt);
    headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, targetHeadRotZ, 8, dt);

    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 12, dt);
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, 12, dt);
    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, 10, dt);
    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, 10, dt);

    leftFoot.rotation.x = THREE.MathUtils.damp(leftFoot.rotation.x, targetLeftFootRotX, 10, dt);
    rightFoot.rotation.x = THREE.MathUtils.damp(rightFoot.rotation.x, targetRightFootRotX, 10, dt);

    // Subtle ear twitching
    const twitch = Math.pow(Math.max(0, Math.sin(elapsed * 2.2)), 14) * 0.12;
    leftEar.rotation.z = 0.34 + twitch;
    rightEar.rotation.z = -0.34 - Math.sin(elapsed * 2.4) * 0.04;

    // Gentle bell chime sway
    bellGroup.rotation.z = Math.sin(elapsed * 4.5 * moodCfg.tailSpeed) * (0.08 + burstAmount * 0.45);

    // Independent sinuous wave animation for all 9 kitsune tails!
    const tSpeed = 2.1 * moodCfg.tailSpeed;
    for (const tp of tailPivots) {
      const waveZ = Math.sin(elapsed * tSpeed + tp.phase) * tailAmp;
      const waveX = Math.cos(elapsed * (tSpeed * 0.8) + tp.phase * 1.15) * (tailAmp * 0.7);
      const waveY = Math.sin(elapsed * (tSpeed * 0.65) + tp.phase * 0.7) * (tailAmp * 0.45);

      tp.pivot.rotation.set(
        tp.baseRotX + waveX,
        tp.baseRotY + waveY,
        tp.baseRotZ + waveZ
      );
    }

    // Contact shadow subtly shrinks & softens when hopping
    const heightScale = Math.max(0.75, 1 - (bodyGroup.position.y - 0.12) * 0.7);
    shadowPlane.scale.setScalar(heightScale);
    shadowMat.opacity = 0.56 * heightScale;

    // Orbiting fox-fire spirit wisps
    for (let i = 0; i < WISP_COUNT; i++) {
      const seed = wispSeeds[i];
      const ang = seed.angle + elapsed * seed.speed * moodCfg.wispSpeed;
      const r = seed.radius + Math.sin(elapsed * 1.4 + seed.bobPhase) * 0.14;
      const y = seed.height + Math.sin(elapsed * 2.2 + seed.bobPhase) * 0.18;
      const s = 0.7 + 0.45 * Math.sin(elapsed * 3.1 + seed.bobPhase);

      _dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r - 0.25);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      wisps.setMatrixAt(i, _dummy.matrix);
    }
    wisps.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    root,
    pedestalRingMat,
    tailGlowMat,
    wispMat,
    update,
    dispose,
  };
}
