import type * as THREE from 'three';
import { fbm, mix } from '../../ascii/helpers';
import type { SceneSetup } from '../../three/stage';
import {
  CLOUD_COUNT,
  CRANE_COUNT,
  GOLD_INDEX,
  goldPresence,
  ribbonHalfWidth,
  ribbonStrength,
  TRAIL_CRANES,
  TRAIL_POINTS,
  craneWorld,
  duskAt,
  shadeColours,
  FLECK_COUNT,
  cloudAt,
  cranePose,
  craneParts,
  fleckAt,
  flattenTriangles,
  flockAt,
  scatterAt,
  skyAt,
} from './cranes';

const GOLD = 0xf2c260;
const PAPER = [
  0xfff6ea, 0xf6a9b8, 0xffcfa3, 0xb9d4ee, 0xc9e3c8, 0xd9c4ea,
] as const;

function glowTexture(three: typeof THREE): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.3, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 128, 128);
  }
  return new three.CanvasTexture(canvas);
}

/** A loose flock of folded paper cranes gliding across a soft sky. */
export const setupCranes: SceneSetup = ({ three, scene, camera, renderer }) => {
  camera.position.set(0, 0.4, 6.4);
  camera.lookAt(0, 0.2, -1);
  const glow = glowTexture(three);
  const disposables: { dispose(): void }[] = [glow];

  // Sky.
  const skyGeometry = new three.SphereGeometry(40, 20, 14);
  skyGeometry.setAttribute(
    'color',
    new three.BufferAttribute(
      new Float32Array(skyGeometry.getAttribute('position').count * 3),
      3,
    ),
  );
  const sky = new three.Mesh(
    skyGeometry,
    new three.MeshBasicMaterial({
      vertexColors: true,
      side: three.BackSide,
      depthWrite: false,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  const sun = new three.Sprite(
    new three.SpriteMaterial({
      map: glow,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  sun.scale.setScalar(6.5);
  sun.position.set(3.5, 3.2, -16);
  scene.add(sun);

  // Hills: three soft ridges that fade into the haze.
  const hills = [0, 1, 2].map((layer) => {
    const width = 60;
    const geometry = new three.PlaneGeometry(width, 7, 80, 1);
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) {
        const x = p.getX(i);
        p.setY(
          i,
          1 + (fbm(x * 0.12 + layer * 9, layer * 3, 3, 4 + layer) - 0.4) * 5,
        );
      }
    }
    geometry.computeVertexNormals();
    const material = new three.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new three.Mesh(geometry, material);
    mesh.position.set(0, -6.2 + layer * 0.9, -22 + layer * 5);
    scene.add(mesh);
    disposables.push(geometry, material);
    return { material, layer };
  });

  // Clouds: flattened clumps of white blobs.
  const cloudMaterial = new three.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.8,
  });
  disposables.push(cloudMaterial);
  const clouds = Array.from({ length: CLOUD_COUNT }, (_, i) => {
    const group = new three.Group();
    for (let k = 0; k < 5; k++) {
      const geometry = new three.SphereGeometry(
        0.7 + 0.25 * ((i + k) % 3),
        10,
        8,
      );
      disposables.push(geometry);
      const blob = new three.Mesh(geometry, cloudMaterial);
      blob.position.set((k - 2) * 0.9, 0.15 * Math.sin(k * 2 + i), 0);
      blob.scale.y = 0.55;
      group.add(blob);
    }
    group.scale.setScalar(1.1 + 0.2 * (i % 3));
    scene.add(group);
    return group;
  });

  // Lights.
  const hemi = new three.HemisphereLight(0xffffff, 0xd9b7a8, 1.5);
  const key = new three.DirectionalLight(0xfff0dc, 2.2);
  key.position.set(-3, 5, 4);
  scene.add(hemi, key);

  // Cranes.
  const parts = craneParts();
  const bodyPositions = flattenTriangles(parts.body);
  const wingPositions = flattenTriangles(parts.wing);
  const makeGeometry = (
    positions: Float32Array,
    group: 'body' | 'wing',
    triangles: number,
  ) => {
    const geometry = new three.BufferGeometry();
    geometry.setAttribute('position', new three.BufferAttribute(positions, 3));
    const shade = shadeColours(group, triangles);
    const rgb = new Float32Array(shade.length * 3);
    shade.forEach((v, n) => rgb.fill(v, n * 3, n * 3 + 3));
    geometry.setAttribute('color', new three.BufferAttribute(rgb, 3));
    geometry.computeVertexNormals();
    disposables.push(geometry);
    return geometry;
  };
  const bodyGeometry = makeGeometry(bodyPositions, 'body', parts.body.length);
  const wingGeometry = makeGeometry(wingPositions, 'wing', parts.wing.length);

  const cranes = Array.from({ length: CRANE_COUNT }, (_, i) => {
    const colour =
      i === GOLD_INDEX ? GOLD : (PAPER[i % PAPER.length] ?? 0xffffff);
    const bodyMaterial = new three.MeshStandardMaterial({
      color: colour,
      flatShading: true,
      vertexColors: true,
      roughness: 0.9,
      emissive: colour,
      emissiveIntensity: i === GOLD_INDEX ? 0.55 : 0.3,
      side: three.DoubleSide,
    });
    const wingMaterial = bodyMaterial.clone();
    disposables.push(bodyMaterial, wingMaterial);
    const group = new three.Group();
    group.add(new three.Mesh(bodyGeometry, bodyMaterial));
    const right = new three.Group();
    right.position.set(0.02, 0.04, 0);
    right.add(new three.Mesh(wingGeometry, wingMaterial));
    const left = new three.Group();
    left.position.set(-0.02, 0.04, 0);
    const leftMesh = new three.Mesh(wingGeometry, wingMaterial);
    leftMesh.scale.x = -1;
    left.add(leftMesh);
    group.add(right, left);
    group.scale.setScalar(1.7);
    scene.add(group);
    return { group, left, right };
  });

  // A still mirror of water far below: it carries a soft shadow for every crane.
  const lakeMaterial = new three.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const lakeGeometry = new three.PlaneGeometry(60, 40);
  disposables.push(lakeMaterial, lakeGeometry);
  const lake = new three.Mesh(lakeGeometry, lakeMaterial);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(0, -1.9, -14);
  scene.add(lake);
  const shadowMaterial = new three.MeshBasicMaterial({
    map: glow,
    color: 0x6a5a8a,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  disposables.push(shadowMaterial);
  const shadowGeometry = new three.PlaneGeometry(1, 1);
  disposables.push(shadowGeometry);
  const shadows = cranes.map(() => {
    const m = new three.Mesh(shadowGeometry, shadowMaterial);
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    return m;
  });

  // Ribbons of colour that trail some of the cranes, fading into the sky toward the tail.
  const ribbonIndex: number[] = [];
  for (let k = 0; k < TRAIL_POINTS - 1; k++) {
    const a = k * 2;
    ribbonIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const trails = TRAIL_CRANES.map((craneIndex) => {
    const positions = new Float32Array(TRAIL_POINTS * 6);
    const colours = new Float32Array(TRAIL_POINTS * 6);
    const geometry = new three.BufferGeometry();
    geometry.setAttribute('position', new three.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new three.BufferAttribute(colours, 3));
    geometry.setIndex(ribbonIndex);
    const material = new three.MeshBasicMaterial({
      vertexColors: true,
      side: three.DoubleSide,
      depthWrite: false,
    });
    disposables.push(geometry, material);
    const mesh = new three.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const base = new three.Color(
      craneIndex === GOLD_INDEX
        ? GOLD
        : (PAPER[craneIndex % PAPER.length] ?? 0xffffff),
    ).lerp(new three.Color(0xe58a9b), craneIndex === GOLD_INDEX ? 0 : 0.5);
    return { positions, colours, geometry, mesh, base };
  });

  // A soft golden glow that rides with the gold crane.
  const goldGlow = new three.Sprite(
    new three.SpriteMaterial({
      map: glow,
      color: GOLD,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  scene.add(goldGlow);

  // Paper dust.
  const fleckPositions = new Float32Array(FLECK_COUNT * 3);
  const fleckColors = new Float32Array(FLECK_COUNT * 3);
  const fleckGeometry = new three.BufferGeometry();
  fleckGeometry.setAttribute(
    'position',
    new three.BufferAttribute(fleckPositions, 3),
  );
  fleckGeometry.setAttribute(
    'color',
    new three.BufferAttribute(fleckColors, 3),
  );
  const fleckMaterial = new three.PointsMaterial({
    size: 3,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: three.AdditiveBlending,
  });
  disposables.push(fleckGeometry, fleckMaterial);
  const flecks = new three.Points(fleckGeometry, fleckMaterial);
  flecks.frustumCulled = false;
  scene.add(flecks);

  // A tap flushes the flock apart; it drifts back together afterwards.
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  let tapTimer = 0;
  let tapK = 0;
  const onDown = () => {
    tapTimer = 1.4;
  };
  canvas.addEventListener('pointerdown', onDown);

  const top3 = new three.Color();
  const bottom3 = new three.Color();
  const colour = new three.Color();
  const haze = new three.Color();

  function update(t: number, dt: number) {
    // Pull the camera back on narrow screens so the whole circuit stays in view.
    camera.position.z = 6.4 + Math.max(0, 1.3 - camera.aspect) * 7;
    tapTimer = Math.max(0, tapTimer - dt);
    const target = tapTimer > 0 ? 1 : 0;
    tapK += (target - tapK) * (1 - Math.exp(-dt * (target ? 3 : 0.9)));
    const scatter = Math.max(scatterAt(t), tapK);

    const state = skyAt(t);
    top3.setRGB(...state.top);
    bottom3.setRGB(...state.bottom);
    const sg = skyGeometry.getAttribute('position');
    const sc = skyGeometry.getAttribute('color');
    for (let i = 0; i < sg.count; i++) {
      const h = Math.min(1, Math.max(0, (sg.getY(i) / 40 + 0.1) / 0.7));
      colour.copy(bottom3).lerp(top3, h);
      sc.setXYZ(i, colour.r, colour.g, colour.b);
    }
    sc.needsUpdate = true;
    (sun.material as THREE.SpriteMaterial).color.setRGB(...state.sun);
    hemi.color.setRGB(...state.top).lerp(colour.set(0xffffff), 0.55);
    key.color.setRGB(...state.sun);
    haze.copy(bottom3);
    for (const { material, layer } of hills) {
      material.color
        .copy(haze)
        .lerp(colour.set(0x9aa6c8), 0.25 + layer * 0.22)
        .lerp(top3, 0.1);
    }
    const dusk = duskAt(t);
    sun.scale.setScalar(6.5 + 2.5 * dusk);
    key.color.lerp(colour.set(0xff9f8a), 0.5 * dusk);
    key.intensity = 2.2 - 0.5 * dusk;
    lakeMaterial.color.copy(haze).lerp(colour.set(0xffffff), 0.25);
    lakeMaterial.color.lerp(colour.set(0xf08a96), 0.35 * dusk);
    cloudMaterial.color.setRGB(...state.bottom).lerp(colour.set(0xffffff), 0.6);

    clouds.forEach((cloud, i) => {
      const c = cloudAt(i, t);
      cloud.position.set(c.x, c.y, c.z);
    });

    const flock = flockAt(t);
    const sin = Math.sin(flock.heading);
    const cos = Math.cos(flock.heading);
    cranes.forEach((crane, i) => {
      const pose = cranePose(i, t, scatter);
      crane.group.position.set(
        flock.x + pose.x * cos + pose.z * sin,
        0.3 + pose.y,
        flock.z - pose.x * sin + pose.z * cos,
      );
      crane.group.rotation.set(0, flock.heading + pose.yaw, 0, 'YXZ');
      crane.group.rotateZ(flock.bank + pose.bank);
      crane.right.rotation.z = pose.flap;
      crane.left.rotation.z = -pose.flap;
      if (i === GOLD_INDEX) {
        const here = goldPresence(t);
        crane.group.visible = here > 0.02;
        crane.group.scale.setScalar(1.7 * Math.min(1, here * 3));
        goldGlow.visible = crane.group.visible;
        goldGlow.position.copy(crane.group.position);
        goldGlow.scale.setScalar(1.6 * Math.min(1, here * 3));
      }
    });

    // Shadows on the water, smaller and fainter the higher the crane.
    cranes.forEach((crane, i) => {
      const p = crane.group.position;
      const shadow = shadows[i];
      if (!shadow) return;
      shadow.visible = crane.group.visible;
      const height = Math.max(0, p.y - lake.position.y);
      shadow.position.set(p.x, lake.position.y + 0.01, p.z);
      const size = Math.max(0.5, 1.7 - height * 0.18);
      shadow.scale.set(size * 1.6, size, 1);
    });
    shadowMaterial.opacity = 0.34 - 0.1 * dusk;

    // Ribbons: where the crane was a moment ago, fading into the sky toward the tail.
    TRAIL_CRANES.forEach((craneIndex, n) => {
      const trail = trails[n];
      if (!trail) return;
      const shown = craneIndex !== GOLD_INDEX || goldPresence(t) > 0.02;
      trail.mesh.visible = shown;
      if (!shown) return;
      for (let k = 0; k < TRAIL_POINTS; k++) {
        const w = craneWorld(craneIndex, t - k * 0.11, scatter);
        const half = ribbonHalfWidth(k);
        const a = ribbonStrength(k) * 0.85;
        for (let side = 0; side < 2; side++) {
          const v = (k * 2 + side) * 3;
          trail.positions[v] = w.x;
          trail.positions[v + 1] = w.y - 0.05 + (side ? half : -half);
          trail.positions[v + 2] = w.z;
          trail.colours[v] = mix(haze.r, trail.base.r, a);
          trail.colours[v + 1] = mix(haze.g, trail.base.g, a);
          trail.colours[v + 2] = mix(haze.b, trail.base.b, a);
        }
      }
      trail.geometry.getAttribute('position').needsUpdate = true;
      trail.geometry.getAttribute('color').needsUpdate = true;
    });

    for (let i = 0; i < FLECK_COUNT; i++) {
      const f = fleckAt(i, t);
      fleckPositions[i * 3] = f.x;
      fleckPositions[i * 3 + 1] = f.y;
      fleckPositions[i * 3 + 2] = f.z;
      const a = f.alpha;
      fleckColors[i * 3] = a;
      fleckColors[i * 3 + 1] = mix(0.7, 0.95, a) * a;
      fleckColors[i * 3 + 2] = 0.8 * a;
    }
    fleckGeometry.getAttribute('position').needsUpdate = true;
    fleckGeometry.getAttribute('color').needsUpdate = true;
  }

  return {
    update,
    dispose() {
      canvas.removeEventListener('pointerdown', onDown);
      for (const item of disposables) item.dispose();
    },
  };
};
