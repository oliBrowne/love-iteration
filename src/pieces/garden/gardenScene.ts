import type * as THREE from 'three';
import { hash2, mix } from '../../ascii/helpers';
import type { SceneSetup } from '../../three/stage';
import {
  BUTTERFLY_COUNT,
  CLOUD_COUNT,
  FIREFLY_COUNT,
  PETAL_COUNT,
  bobAt,
  butterflyAt,
  cloudAt,
  fireflyAt,
  gustAt,
  lanternGlowAt,
  makeFlowers,
  moonAt,
  openAt,
  petalAt,
  skyAt,
  sunAt,
  swayAt,
  turnAt,
} from './garden';

type Three = typeof THREE;

const FLOWER_COLOURS = [0xf48fb1, 0xfff0c2, 0xffb27a] as const;

function glowTexture(three: Three): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 128, 128);
  }
  return new three.CanvasTexture(canvas);
}

/** A tiny floating island: a tree, flowers, a pond and a lantern, turning slowly in the sky. */
export const setupGarden: SceneSetup = ({ three, scene, camera, renderer }) => {
  const glow = glowTexture(three);
  const flat = (
    color: number,
    extra: THREE.MeshStandardMaterialParameters = {},
  ) =>
    new three.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: 1,
      metalness: 0,
      ...extra,
    });
  /** Nudges each vertex a little so low-poly shapes look hand-cut rather than perfect. */
  const rough = <G extends THREE.BufferGeometry>(
    geometry: G,
    amount: number,
    seed: number,
  ) => {
    const p = geometry.getAttribute('position');
    const seen = new Map<string, [number, number, number]>();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      let jitter = seen.get(key);
      if (!jitter) {
        const n = seen.size;
        jitter = [
          (hash2(n, 1, seed) - 0.5) * amount,
          (hash2(n, 2, seed) - 0.5) * amount * 0.6,
          (hash2(n, 3, seed) - 0.5) * amount,
        ];
        seen.set(key, jitter);
      }
      p.setXYZ(
        i,
        p.getX(i) + jitter[0],
        p.getY(i) + jitter[1],
        p.getZ(i) + jitter[2],
      );
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    new three.Mesh(geometry, material);

  camera.position.set(0, 1.7, 6.2);
  camera.lookAt(0, 0.15, 0);

  // Sky: a big inside-out sphere with a vertical gradient, stars, a sun and a moon.
  const skyGeometry = new three.SphereGeometry(40, 20, 14);
  skyGeometry.setAttribute(
    'color',
    new three.BufferAttribute(
      new Float32Array(skyGeometry.getAttribute('position').count * 3),
      3,
    ),
  );
  const sky = mesh(
    skyGeometry,
    new three.MeshBasicMaterial({
      vertexColors: true,
      side: three.BackSide,
      depthWrite: false,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  const starCount = 160;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = hash2(i, 41) * Math.PI * 2;
    const h = 0.15 + hash2(i, 42) * 0.85;
    const r = Math.sqrt(1 - h * h);
    starPositions[i * 3] = Math.cos(a) * r * 36;
    starPositions[i * 3 + 1] = h * 36;
    starPositions[i * 3 + 2] = Math.sin(a) * r * 36;
  }
  const starGeometry = new three.BufferGeometry();
  starGeometry.setAttribute(
    'position',
    new three.BufferAttribute(starPositions, 3),
  );
  const starMaterial = new three.PointsMaterial({
    size: 2,
    sizeAttenuation: false,
    color: 0xfff4dd,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const stars = new three.Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  scene.add(stars);

  const glowSprite = (color: number, scale: number) => {
    const s = new three.Sprite(
      new three.SpriteMaterial({
        map: glow,
        color,
        transparent: true,
        depthWrite: false,
        blending: three.AdditiveBlending,
      }),
    );
    s.scale.setScalar(scale);
    return s;
  };
  const sun = glowSprite(0xffe2a6, 4.5);
  const moon = glowSprite(0xdfe8ff, 3);
  scene.add(sun, moon);

  // Lights.
  const hemi = new three.HemisphereLight(0xffffff, 0x8a6a5a, 1.1);
  const key = new three.DirectionalLight(0xffffff, 2);
  key.position.set(-4, 5, 3);
  scene.add(hemi, key);

  // Clouds: a few flattened clumps of white blobs.
  const cloudMaterial = flat(0xffffff, {
    emissive: 0xffffff,
    emissiveIntensity: 0.35,
  });
  const clouds = Array.from({ length: CLOUD_COUNT }, (_, i) => {
    const group = new three.Group();
    for (let k = 0; k < 4; k++) {
      const blob = mesh(
        new three.IcosahedronGeometry(0.28 + 0.1 * hash2(i, k + 50), 0),
        cloudMaterial,
      );
      blob.position.set((k - 1.5) * 0.3, 0.06 * Math.sin(k * 2 + i), 0);
      blob.scale.y = 0.65;
      group.add(blob);
    }
    group.scale.setScalar(0.8 + 0.3 * hash2(i, 60));
    scene.add(group);
    return group;
  });

  // The island, all of it in one group so it turns and bobs together.
  const world = new three.Group();
  scene.add(world);
  const island = new three.Group();
  world.add(island);

  const grassMaterial = flat(0x8cc27a);
  const top = mesh(
    rough(new three.CylinderGeometry(1.5, 1.55, 0.22, 10, 1), 0.12, 7),
    grassMaterial,
  );
  top.position.y = 0;
  island.add(top);
  const soilMaterial = flat(0x9a6b4f);
  const soil = mesh(
    rough(new three.ConeGeometry(1.55, 1.7, 10, 3), 0.2, 11),
    soilMaterial,
  );
  soil.rotation.x = Math.PI;
  soil.position.y = -0.95;
  island.add(soil);
  const rockMaterial = flat(0xb59a8a);
  for (let i = 0; i < 4; i++) {
    const rock = mesh(
      new three.DodecahedronGeometry(0.16 + 0.1 * hash2(i, 70), 0),
      rockMaterial,
    );
    const a = i * 1.7 + 0.4;
    rock.position.set(
      Math.cos(a) * 0.45,
      -1.45 - 0.2 * hash2(i, 71),
      Math.sin(a) * 0.45,
    );
    island.add(rock);
  }
  // A few hanging roots under the island.
  const rootMaterial = flat(0x6f4b3a);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.3;
    const root = mesh(
      new three.CylinderGeometry(0.015, 0.03, 0.5 + 0.2 * hash2(i, 72), 5),
      rootMaterial,
    );
    root.position.set(
      Math.cos(a) * 0.9,
      -0.75 - 0.2 * hash2(i, 73),
      Math.sin(a) * 0.9,
    );
    island.add(root);
  }

  // Pond: a flat disc that picks up the sky colour.
  const pondMaterial = new three.MeshStandardMaterial({
    color: 0x9cc8e8,
    roughness: 0.25,
    flatShading: true,
  });
  const pond = mesh(
    new three.CylinderGeometry(0.36, 0.36, 0.02, 12),
    pondMaterial,
  );
  pond.position.set(0.5, 0.115, 0.55);
  island.add(pond);
  const pondRim = mesh(
    new three.TorusGeometry(0.36, 0.035, 5, 12),
    flat(0xc8b6a2),
  );
  pondRim.rotation.x = Math.PI / 2;
  pondRim.position.set(0.5, 0.115, 0.55);
  island.add(pondRim);

  // Grass tufts.
  const tuftMaterial = flat(0x6fae62);
  const tufts = Array.from({ length: 28 }, (_, i) => {
    const tuft = mesh(
      new three.ConeGeometry(0.03, 0.2 + 0.1 * hash2(i, 80), 4),
      tuftMaterial,
    );
    const a = i * 2.17;
    const r = 0.25 + 1.15 * hash2(i, 81);
    tuft.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r);
    tuft.userData.phase = hash2(i, 82) * Math.PI * 2;
    island.add(tuft);
    return tuft;
  });

  // The tree: a trunk and clumps of rose blossom, leaning in the wind about its foot.
  const tree = new three.Group();
  tree.position.set(-0.55, 0.1, -0.15);
  island.add(tree);
  const trunk = mesh(
    new three.CylinderGeometry(0.07, 0.13, 1.0, 6),
    flat(0x7a5440),
  );
  trunk.position.y = 0.5;
  tree.add(trunk);
  const branch = mesh(
    new three.CylinderGeometry(0.03, 0.05, 0.45, 5),
    flat(0x7a5440),
  );
  branch.position.set(0.14, 0.82, 0);
  branch.rotation.z = -0.9;
  tree.add(branch);
  const crown = new three.Group();
  crown.position.y = 1.0;
  tree.add(crown);
  const blossomMaterial = flat(0xf6a6c0, {
    emissive: 0x7a2f4a,
    emissiveIntensity: 0.12,
  });
  const leafMaterial = flat(0x86c277);
  [
    [0, 0.2, 0, 0.5, blossomMaterial],
    [0.32, 0.05, 0.1, 0.34, blossomMaterial],
    [-0.3, 0.02, -0.08, 0.36, leafMaterial],
    [0.05, 0.45, -0.1, 0.32, blossomMaterial],
    [0.02, 0.0, 0.3, 0.3, leafMaterial],
  ].forEach(([x, y, z, size, material]) => {
    const clump = mesh(
      rough(new three.IcosahedronGeometry(size as number, 1), 0.08, 13),
      material as THREE.Material,
    );
    clump.position.set(x as number, y as number, z as number);
    crown.add(clump);
  });

  // Flowers: stem, centre, and petals that tilt open.
  const flowers = makeFlowers().map((flower) => {
    const root = new three.Group();
    root.position.set(flower.x, 0.11, flower.z);
    const stem = mesh(
      new three.CylinderGeometry(0.012, 0.018, flower.height, 4),
      flat(0x5c9c55),
    );
    stem.position.y = flower.height / 2;
    root.add(stem);
    const leaf = mesh(new three.ConeGeometry(0.035, 0.12, 4), flat(0x5c9c55));
    leaf.position.set(0.04, flower.height * 0.35, 0);
    leaf.rotation.z = -1;
    root.add(leaf);
    const head = new three.Group();
    head.position.y = flower.height;
    root.add(head);
    const petalMaterial = flat(FLOWER_COLOURS[flower.hue], {
      emissive: FLOWER_COLOURS[flower.hue],
      emissiveIntensity: 0.12,
    });
    const centre = mesh(new three.SphereGeometry(0.035, 6, 4), flat(0xf3c24f));
    head.add(centre);
    const tilts: THREE.Group[] = [];
    for (let k = 0; k < 6; k++) {
      const yaw = new three.Group();
      yaw.rotation.y = (k / 6) * Math.PI * 2;
      const tilt = new three.Group();
      const petal = mesh(new three.SphereGeometry(0.05, 5, 4), petalMaterial);
      petal.scale.set(1.5, 0.35, 0.9);
      petal.position.x = 0.065;
      tilt.add(petal);
      yaw.add(tilt);
      head.add(yaw);
      tilts.push(tilt);
    }
    island.add(root);
    return { flower, root, head, tilts };
  });

  // A tiny lantern post that glows after dark.
  const post = new three.Group();
  post.position.set(0.9, 0.11, -0.55);
  island.add(post);
  const pole = mesh(
    new three.CylinderGeometry(0.02, 0.025, 0.5, 5),
    flat(0x5b4639),
  );
  pole.position.y = 0.25;
  post.add(pole);
  const lampMaterial = flat(0xfff0c0, {
    emissive: 0xffc86a,
    emissiveIntensity: 0,
  });
  const lamp = mesh(new three.BoxGeometry(0.1, 0.12, 0.1), lampMaterial);
  lamp.position.y = 0.56;
  post.add(lamp);
  const lampGlow = glowSprite(0xffc46a, 0.9);
  lampGlow.position.y = 0.56;
  post.add(lampGlow);
  const lampLight = new three.PointLight(0xffc46a, 0, 3);
  lampLight.position.y = 0.56;
  post.add(lampLight);

  // Two mushrooms.
  for (const [x, z, s] of [
    [-1.0, 0.5, 1],
    [-0.88, 0.62, 0.65],
  ] as const) {
    const m = new three.Group();
    m.position.set(x, 0.11, z);
    const cap = mesh(
      new three.SphereGeometry(0.09 * s, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      flat(0xe56b6f),
    );
    cap.position.y = 0.1 * s;
    const stalk = mesh(
      new three.CylinderGeometry(0.03 * s, 0.04 * s, 0.1 * s, 5),
      flat(0xf6ead8),
    );
    stalk.position.y = 0.05 * s;
    m.add(cap, stalk);
    island.add(m);
  }

  // Petals, butterflies and fireflies share the island's space but are not part of its turn.
  const petalMaterial = new three.MeshBasicMaterial({
    color: 0xffc4d6,
    side: three.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const petals = Array.from({ length: PETAL_COUNT }, () => {
    const p = mesh(new three.CircleGeometry(0.045, 5), petalMaterial.clone());
    p.visible = false;
    island.add(p);
    return p;
  });

  const wingShape = new three.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.14, 0.12, 0.16, 0.02);
  wingShape.quadraticCurveTo(0.12, -0.1, 0, 0);
  const butterflies = Array.from({ length: BUTTERFLY_COUNT }, (_, i) => {
    const group = new three.Group();
    const colour = i === 0 ? 0xffd27a : 0xa8c8ff;
    const material = new three.MeshBasicMaterial({
      color: colour,
      side: three.DoubleSide,
      transparent: true,
    });
    const wingGeometry = new three.ShapeGeometry(wingShape);
    const left = new three.Group();
    const leftWing = mesh(wingGeometry, material);
    left.add(leftWing);
    const right = new three.Group();
    const rightWing = mesh(wingGeometry, material);
    rightWing.scale.x = -1;
    right.add(rightWing);
    group.add(left, right);
    group.scale.setScalar(0.9);
    island.add(group);
    return { group, left, right, material };
  });

  const fireflyMaterial = new three.PointsMaterial({
    size: 5,
    sizeAttenuation: false,
    color: 0xfff1a8,
    map: glow,
    transparent: true,
    blending: three.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
  });
  const fireflyPositions = new Float32Array(FIREFLY_COUNT * 3);
  const fireflyColors = new Float32Array(FIREFLY_COUNT * 3);
  const fireflyGeometry = new three.BufferGeometry();
  fireflyGeometry.setAttribute(
    'position',
    new three.BufferAttribute(fireflyPositions, 3),
  );
  fireflyGeometry.setAttribute(
    'color',
    new three.BufferAttribute(fireflyColors, 3),
  );
  const fireflies = new three.Points(fireflyGeometry, fireflyMaterial);
  fireflies.frustumCulled = false;
  island.add(fireflies);

  // Touch or pointer: lean the view toward your finger, and a tap raises a little gust.
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  let aimX = 0;
  let aimY = 0;
  let lean = { x: 0, y: 0 };
  let tap = 0;
  const onMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    aimX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    aimY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  };
  const onDown = (event: PointerEvent) => {
    onMove(event);
    tap = 1;
  };
  const onLeave = () => {
    aimX = 0;
    aimY = 0;
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('pointerup', onLeave);

  const colour = new three.Color();
  const top3 = new three.Color();
  const bottom3 = new three.Color();

  function update(t: number, dt: number) {
    tap = Math.max(0, tap - dt * 0.6);
    const ease = 1 - Math.exp(-dt * 3);
    lean = {
      x: lean.x + (aimX - lean.x) * ease,
      y: lean.y + (aimY - lean.y) * ease,
    };

    // Sky and light.
    const state = skyAt(t);
    top3.setRGB(...state.top);
    bottom3.setRGB(...state.bottom);
    const sg = skyGeometry.getAttribute('position');
    const sc = skyGeometry.getAttribute('color');
    for (let i = 0; i < sg.count; i++) {
      const h = Math.min(1, Math.max(0, (sg.getY(i) / 40 + 0.15) / 0.8));
      colour.copy(bottom3).lerp(top3, h);
      sc.setXYZ(i, colour.r, colour.g, colour.b);
    }
    sc.needsUpdate = true;
    starMaterial.opacity = Math.max(0, (state.night - 0.4) / 0.6);
    const s = sunAt(t);
    sun.position.set(s.x, s.y, -14);
    (sun.material as THREE.SpriteMaterial).opacity = Math.max(
      0,
      1 - state.night * 1.4,
    );
    const m = moonAt(t);
    moon.position.set(m.x, m.y, -14);
    (moon.material as THREE.SpriteMaterial).opacity = Math.min(
      1,
      state.night * 1.2,
    );
    hemi.color.setRGB(...state.top).lerp(colour.set(0xffffff), 0.5);
    hemi.groundColor.setRGB(...state.bottom).multiplyScalar(0.6);
    hemi.intensity = mix(1.15, 0.5, state.night);
    key.color.setRGB(...state.light);
    key.intensity = mix(2, 0.6, state.night);
    pondMaterial.color.setRGB(...state.top).lerp(colour.set(0xbfe0f5), 0.45);

    // Island: turns, bobs, and leans toward the pointer. Scaled to fit narrow screens.
    const fit = Math.min(1.08, Math.max(0.5, camera.aspect * 1.7));
    world.scale.setScalar(fit);
    world.position.y = bobAt(t) - 0.15;
    world.rotation.x = lean.y * 0.18;
    world.rotation.z = -lean.x * 0.08;
    island.rotation.y = turnAt(t) + lean.x * 0.35;

    // Clouds drift round the island.
    clouds.forEach((cloud, i) => {
      const p = cloudAt(i, t);
      cloud.position.set(p.x * fit, p.y + 0.3, p.z);
    });
    cloudMaterial.emissiveIntensity = mix(0.4, 0.05, state.night);
    cloudMaterial.color.setRGB(...state.bottom).lerp(colour.set(0xffffff), 0.6);

    // Wind: tree, flowers and grass sway; the gust bends everything one way.
    const gust = gustAt(t);
    tree.rotation.z = -swayAt(t, 0, tap) * 0.8;
    crown.rotation.z = -swayAt(t, 1.2, tap) * 0.5;
    crown.scale.setScalar(1 + 0.02 * Math.sin(t * 1.5) + 0.04 * gust);
    flowers.forEach(({ flower, head, root, tilts }) => {
      const open = openAt(flower, t);
      root.rotation.z = -swayAt(t, flower.phase, tap) * 1.3;
      head.scale.setScalar(0.45 + 0.55 * open);
      const tilt = mix(1.35, 0.12, (open - 0.2) / 0.8);
      tilts.forEach((g) => (g.rotation.z = tilt));
    });
    tufts.forEach((tuft) => {
      tuft.rotation.z = -swayAt(t, tuft.userData.phase as number, tap) * 1.5;
    });
    const night = lanternGlowAt(t);
    lampMaterial.emissiveIntensity = 0.1 + 1.6 * night;
    (lampGlow.material as THREE.SpriteMaterial).opacity = 0.9 * night;
    lampLight.intensity = 1.6 * night;

    // Blossom petals let go at the breeze.
    petals.forEach((petal, i) => {
      const p = petalAt(i, t);
      petal.visible = p.alpha > 0.01;
      if (!petal.visible) return;
      petal.position.set(p.x, p.y, p.z);
      petal.rotation.set(p.spin, p.spin * 0.7, p.spin * 0.4);
      (petal.material as THREE.MeshBasicMaterial).opacity = p.alpha;
    });

    // Butterflies by day.
    butterflies.forEach((b, i) => {
      const p = butterflyAt(i, t);
      b.group.visible = p.alpha > 0.02;
      b.group.position.set(p.x, p.y, p.z);
      b.group.rotation.y = p.heading;
      b.material.opacity = p.alpha;
      b.left.rotation.z = p.flap;
      b.right.rotation.z = -p.flap;
    });

    // Fireflies by night.
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const f = fireflyAt(i, t);
      fireflyPositions[i * 3] = f.x;
      fireflyPositions[i * 3 + 1] = f.y;
      fireflyPositions[i * 3 + 2] = f.z;
      fireflyColors[i * 3] = f.glow;
      fireflyColors[i * 3 + 1] = f.glow * 0.95;
      fireflyColors[i * 3 + 2] = f.glow * 0.6;
    }
    fireflyGeometry.getAttribute('position').needsUpdate = true;
    fireflyGeometry.getAttribute('color').needsUpdate = true;
  }

  return {
    update,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerup', onLeave);
      glow.dispose();
      for (const material of [
        cloudMaterial,
        grassMaterial,
        soilMaterial,
        rockMaterial,
        rootMaterial,
        pondMaterial,
        tuftMaterial,
        blossomMaterial,
        leafMaterial,
        lampMaterial,
        petalMaterial,
        fireflyMaterial,
        starMaterial,
      ]) {
        material.dispose();
      }
    },
  };
};
