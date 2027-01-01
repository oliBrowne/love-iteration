import type * as THREE from 'three';
import { hash2, mix } from '../../ascii/helpers';
import type { SceneSetup } from '../../three/stage';
import {
  DRIFTS,
  FOOTPRINTS,
  FENCE_POSTS,
  FLAKE_COUNT,
  SMOKE_PUFFS,
  driftBlocksDoor,
  driftMound,
  footprint,
  moonAmount,
  fencePost,
  flakePosition,
  lanternGlow,
  nightAmount,
  pinePosition,
  shootingStar,
  smokePuff,
  snowBuild,
  starAlpha,
  wind,
  windowGlow,
} from './cottage';

const STARS = 50;
const PINES = 8;

function dotTexture(three: typeof THREE): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
  }
  return new three.CanvasTexture(canvas);
}

const lerpColor = (a: number[], b: number[], t: number) =>
  `rgb(${a.map((v, i) => Math.round(mix(v, b[i] ?? v, t))).join(',')})`;

/** A small snow-roofed cottage at dusk: falling snow, chimney smoke, one warm window. */
export const setupCottage: SceneSetup = ({ three, scene, camera }) => {
  camera.position.set(0, 1.25, 6.4);
  camera.lookAt(0, 1.0, 0);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const soft = track(dotTexture(three));

  // Sky: a tiny gradient texture, repainted each frame as the night deepens.
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const skyContext = skyCanvas.getContext('2d');
  const sky = track(new three.CanvasTexture(skyCanvas));
  scene.background = sky;
  function paintSky(night: number) {
    if (!skyContext) return;
    const gradient = skyContext.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, lerpColor([58, 66, 120], [14, 20, 52], night));
    gradient.addColorStop(0.6, lerpColor([140, 110, 150], [38, 46, 96], night));
    gradient.addColorStop(1, lerpColor([236, 160, 150], [90, 80, 130], night));
    skyContext.fillStyle = gradient;
    skyContext.fillRect(0, 0, 4, 128);
    sky.needsUpdate = true;
  }

  // Stars.
  const starPositions = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    starPositions[i * 3] = (hash2(i, 1, 5) - 0.5) * 18;
    starPositions[i * 3 + 1] = 2.2 + hash2(i, 2, 5) * 5.5;
    starPositions[i * 3 + 2] = -8;
  }
  const starGeometry = track(new three.BufferGeometry());
  starGeometry.setAttribute(
    'position',
    new three.BufferAttribute(starPositions, 3),
  );
  const starMaterial = track(
    new three.PointsMaterial({
      size: 0.14,
      map: soft,
      color: 0xfff1d6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  scene.add(new three.Points(starGeometry, starMaterial));

  // Lights.
  const hemi = new three.HemisphereLight(0xaab6e8, 0x7a6a86, 1.5);
  const moon = new three.DirectionalLight(0xdfe6ff, 1.1);
  moon.position.set(-3, 5, 3);
  const lamp = new three.PointLight(0xffb454, 2, 5, 1.5);
  lamp.position.set(-0.45, 0.85, 1.0);
  scene.add(hemi, moon, lamp);

  // Snowy ground: a wide gentle mound.
  const snowMaterial = track(
    new three.MeshLambertMaterial({ color: 0xeef1ff }),
  );
  const groundGeometry = track(new three.CircleGeometry(12, 48));
  const ground = new three.Mesh(groundGeometry, snowMaterial);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // The cottage.
  const wallMaterial = track(
    new three.MeshLambertMaterial({ color: 0xc9967a }),
  );
  const roofMaterial = track(
    new three.MeshLambertMaterial({ color: 0x6b4a5a }),
  );
  const doorMaterial = track(
    new three.MeshLambertMaterial({ color: 0x7a3f4a }),
  );
  const stoneMaterial = track(
    new three.MeshLambertMaterial({ color: 0x8c7b86 }),
  );
  const capMaterial = track(new three.MeshLambertMaterial({ color: 0xffffff }));

  const walls = new three.Mesh(
    track(new three.BoxGeometry(2.2, 1.3, 1.6)),
    wallMaterial,
  );
  walls.position.y = 0.65;
  scene.add(walls);

  // Roof: two sloped slabs with a thicker snow slab on top of each.
  const slope = 0.62;
  for (const side of [-1, 1]) {
    const roof = new three.Mesh(
      track(new three.BoxGeometry(1.5, 0.12, 1.9)),
      roofMaterial,
    );
    roof.position.set(side * 0.62, 1.62, 0);
    roof.rotation.z = -side * slope;
    scene.add(roof);
    const cap = new three.Mesh(
      track(new three.BoxGeometry(1.5, 0.14, 1.98)),
      capMaterial,
    );
    cap.position.set(side * 0.62, 1.72, 0);
    cap.rotation.z = -side * slope;
    scene.add(cap);
  }
  // Gable fill so the end wall reaches the roof.
  const gable = new three.Mesh(
    track(new three.ConeGeometry(1.25, 0.9, 4)),
    wallMaterial,
  );
  gable.rotation.y = Math.PI / 4;
  gable.scale.set(0.9, 1, 0.64);
  gable.position.y = 1.72;
  scene.add(gable);

  // Chimney with a snow cap.
  const chimney = new three.Mesh(
    track(new three.BoxGeometry(0.3, 0.7, 0.3)),
    stoneMaterial,
  );
  chimney.position.set(0.62, 1.7, 0);
  scene.add(chimney);
  const chimneyCap = new three.Mesh(
    track(new three.BoxGeometry(0.36, 0.08, 0.36)),
    capMaterial,
  );
  chimneyCap.position.set(0.62, 2.07, 0);
  scene.add(chimneyCap);

  // Door and a lit window on the front wall.
  const door = new three.Mesh(
    track(new three.BoxGeometry(0.4, 0.78, 0.06)),
    doorMaterial,
  );
  door.position.set(0.5, 0.39, 0.82);
  scene.add(door);
  const windowMaterial = track(
    new three.MeshBasicMaterial({ color: 0xffc468 }),
  );
  const windowPane = new three.Mesh(
    track(new three.PlaneGeometry(0.62, 0.52)),
    windowMaterial,
  );
  windowPane.position.set(-0.55, 0.78, 0.805);
  scene.add(windowPane);
  const frameMaterial = track(
    new three.MeshLambertMaterial({ color: 0xfff1e0 }),
  );
  for (const [w, h, x, y] of [
    [0.74, 0.06, 0, 0.3],
    [0.74, 0.06, 0, -0.3],
    [0.06, 0.6, -0.34, 0],
    [0.06, 0.6, 0.34, 0],
    [0.04, 0.52, 0, 0],
    [0.62, 0.04, 0, 0],
  ] as const) {
    const bar = new three.Mesh(
      track(new three.BoxGeometry(w, h, 0.05)),
      frameMaterial,
    );
    bar.position.set(-0.55 + x, 0.78 + y, 0.83);
    scene.add(bar);
  }
  // Warm glow on the snow in front of the window.
  const glowMaterial = track(
    new three.MeshBasicMaterial({
      map: soft,
      color: 0xffb454,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const glow = new three.Mesh(
    track(new three.PlaneGeometry(3.4, 2.4)),
    glowMaterial,
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(-0.7, 0.02, 1.9);
  scene.add(glow);
  const haloMaterial = track(
    new three.SpriteMaterial({
      map: soft,
      color: 0xffb454,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const halo = new three.Sprite(haloMaterial);
  halo.scale.set(2, 1.7, 1);
  halo.position.set(-0.55, 0.78, 0.9);
  scene.add(halo);

  // Shingle rows: thin darker bands across each roof slope.
  const shingleMaterial = track(
    new three.MeshLambertMaterial({ color: 0x57394a }),
  );
  const shingleGeometry = track(new three.BoxGeometry(0.05, 0.03, 1.94));
  for (const side of [-1, 1]) {
    const slab = new three.Group();
    slab.position.set(side * 0.62, 1.62, 0);
    slab.rotation.z = -side * slope;
    for (let r = 0; r < 4; r++) {
      const row = new three.Mesh(shingleGeometry, shingleMaterial);
      row.position.set(-0.55 + r * 0.36, 0.07, 0);
      slab.add(row);
    }
    scene.add(slab);
  }
  // Warm clapboard bands on the front wall.
  const plankMaterial = track(
    new three.MeshLambertMaterial({ color: 0xb07f66 }),
  );
  const plankGeometry = track(new three.BoxGeometry(2.2, 0.025, 0.02));
  for (let r = 0; r < 5; r++) {
    const plank = new three.Mesh(plankGeometry, plankMaterial);
    plank.position.set(0, 0.12 + r * 0.25, 0.81);
    scene.add(plank);
  }
  // Snow drifts banked along the foot of the front wall.
  const driftGeometry = track(new three.SphereGeometry(1, 14, 8));
  const mounds: { mound: THREE.Mesh; r: number }[] = [];
  for (let i = 0; i < DRIFTS; i++) {
    if (driftBlocksDoor(i)) continue;
    const d = driftMound(i);
    const mound = new three.Mesh(driftGeometry, capMaterial);
    mound.position.set(d.x, 0.02, d.z);
    mounds.push({ mound, r: d.r });
    scene.add(mound);
  }
  // Footprints leading from the gate to the door.
  const printMaterial = track(
    new three.MeshBasicMaterial({
      color: 0x9fa8cc,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  const printGeometry = track(new three.CircleGeometry(0.07, 10));
  for (let i = 0; i < FOOTPRINTS; i++) {
    const f = footprint(i);
    const print = new three.Mesh(printGeometry, printMaterial);
    print.rotation.x = -Math.PI / 2;
    print.rotation.z = f.angle;
    print.scale.set(0.8, 1.6, 1);
    print.position.set(f.x, 0.03, f.z);
    scene.add(print);
  }
  // The moon: a pale disc with a soft halo, behind the roofline.
  const moonMaterial = track(
    new three.SpriteMaterial({
      map: soft,
      color: 0xf4f1e2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const moonDisc = new three.Sprite(moonMaterial);
  moonDisc.scale.set(1.1, 1.1, 1);
  moonDisc.position.set(-3.4, 4.6, -7.6);
  scene.add(moonDisc);
  const moonHaloMaterial = track(
    new three.SpriteMaterial({
      map: soft,
      color: 0xbcc8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const moonHalo = new three.Sprite(moonHaloMaterial);
  moonHalo.scale.set(4.2, 4.2, 1);
  moonHalo.position.set(-3.4, 4.6, -7.7);
  scene.add(moonHalo);
  // A low fence with snow caps.
  const postMaterial = track(
    new three.MeshLambertMaterial({ color: 0xd2b9ae }),
  );
  const postGeometry = track(new three.BoxGeometry(0.08, 1, 0.08));
  const postCapGeometry = track(new three.BoxGeometry(0.12, 0.05, 0.12));
  for (let i = 0; i < FENCE_POSTS; i++) {
    const f = fencePost(i);
    const post = new three.Mesh(postGeometry, postMaterial);
    post.scale.y = f.h;
    post.position.set(f.x, f.h / 2, f.z);
    scene.add(post);
    const top = new three.Mesh(postCapGeometry, capMaterial);
    top.position.set(f.x, f.h + 0.025, f.z);
    scene.add(top);
  }
  // Two rails join the posts on each side of the gate.
  const railGeometry = track(new three.BoxGeometry(1, 0.04, 0.04));
  for (let i = 2; i < FENCE_POSTS; i++) {
    const a = fencePost(i - 2);
    const b = fencePost(i);
    for (const height of [0.6, 0.85]) {
      const rail = new three.Mesh(railGeometry, postMaterial);
      rail.scale.x = Math.hypot(b.x - a.x, b.z - a.z);
      rail.position.set(
        (a.x + b.x) / 2,
        Math.min(a.h, b.h) * height,
        (a.z + b.z) / 2,
      );
      rail.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      scene.add(rail);
    }
  }
  // Porch lantern beside the door, with its own small glow.
  const lanternMaterial = track(
    new three.MeshBasicMaterial({ color: 0xffd58a }),
  );
  const lantern = new three.Mesh(
    track(new three.BoxGeometry(0.1, 0.16, 0.1)),
    lanternMaterial,
  );
  lantern.position.set(0.88, 0.82, 0.88);
  scene.add(lantern);
  const lanternHaloMaterial = track(
    new three.SpriteMaterial({
      map: soft,
      color: 0xffc064,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const lanternHalo = new three.Sprite(lanternHaloMaterial);
  lanternHalo.scale.set(0.9, 0.9, 1);
  lanternHalo.position.copy(lantern.position);
  scene.add(lanternHalo);
  const porch = new three.PointLight(0xffc064, 1, 2.5, 1.6);
  porch.position.set(0.88, 0.82, 1.05);
  scene.add(porch);

  // Shooting star: a bright head with a short fading tail of sprites.
  const tailMaterials: THREE.SpriteMaterial[] = [];
  const tail: THREE.Sprite[] = [];
  for (let i = 0; i < 7; i++) {
    const material = track(
      new three.SpriteMaterial({
        map: soft,
        color: 0xfff6dc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: three.AdditiveBlending,
      }),
    );
    const sprite = new three.Sprite(material);
    tailMaterials.push(material);
    tail.push(sprite);
    scene.add(sprite);
  }

  // Pines.
  const pineMaterial = track(
    new three.MeshLambertMaterial({ color: 0x2f5a58 }),
  );
  const trunkMaterial = track(
    new three.MeshLambertMaterial({ color: 0x5a3f3a }),
  );
  const coneGeometry = track(new three.ConeGeometry(0.5, 1, 8));
  const trunkGeometry = track(new three.CylinderGeometry(0.07, 0.09, 0.4, 6));
  const pineSnowGeometry = track(new three.ConeGeometry(0.34, 0.5, 8));
  for (let i = 0; i < PINES; i++) {
    const p = pinePosition(i);
    const tree = new three.Group();
    tree.position.set(p.x, 0, p.z);
    const trunk = new three.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 0.2;
    tree.add(trunk);
    for (let k = 0; k < 3; k++) {
      const tier = new three.Mesh(coneGeometry, pineMaterial);
      const s = 1 - k * 0.25;
      tier.scale.set(s * 1.1, p.h * 0.5 * s + 0.3, s * 1.1);
      tier.position.y = 0.55 + k * p.h * 0.28;
      tree.add(tier);
      const snow = new three.Mesh(pineSnowGeometry, capMaterial);
      snow.scale.set(s * 1.2, p.h * 0.28 * s + 0.2, s * 1.2);
      snow.position.y = 0.72 + k * p.h * 0.28;
      tree.add(snow);
    }
    scene.add(tree);
  }

  // Falling snow.
  const flakePositions = new Float32Array(FLAKE_COUNT * 3);
  const flakeGeometry = track(new three.BufferGeometry());
  const flakeAttribute = new three.BufferAttribute(flakePositions, 3);
  flakeGeometry.setAttribute('position', flakeAttribute);
  const flakeMaterial = track(
    new three.PointsMaterial({
      size: 0.1,
      map: soft,
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  const flakes = new three.Points(flakeGeometry, flakeMaterial);
  flakes.frustumCulled = false;
  scene.add(flakes);

  // Chimney smoke.
  const smokeMaterials: THREE.SpriteMaterial[] = [];
  const smoke: THREE.Sprite[] = [];
  for (let i = 0; i < SMOKE_PUFFS; i++) {
    const material = track(
      new three.SpriteMaterial({
        map: soft,
        color: 0xe8e4f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const sprite = new three.Sprite(material);
    smokeMaterials.push(material);
    smoke.push(sprite);
    scene.add(sprite);
  }

  function update(t: number) {
    // Back the camera off on narrow screens so the whole cottage fits.
    camera.position.z =
      camera.aspect < 1 ? 6.4 + (1 - camera.aspect) * 5.5 : 6.4;

    const night = nightAmount(t);
    paintSky(night);
    starMaterial.opacity = 0.25 + 0.75 * night;
    // Stars blink in one by one by dimming the whole set only gently here;
    // per-star alpha picks the moment the first ones appear.
    let lit = 0;
    for (let i = 0; i < STARS; i++) lit += starAlpha(i, t) > 0.05 ? 1 : 0;
    starMaterial.opacity = Math.min(1, lit / 20) * (0.6 + 0.4 * night);
    hemi.intensity = mix(1.7, 0.8, night);
    moon.intensity = mix(0.7, 1.2, night);

    const glowAmount = windowGlow(t);
    windowMaterial.color.setRGB(
      1,
      0.62 + 0.15 * glowAmount,
      0.3 + 0.2 * glowAmount,
    );
    lamp.intensity = 0.8 + 1.4 * glowAmount;
    const lanternAmount = lanternGlow(t);
    lanternMaterial.color.setRGB(1, 0.75 + 0.1 * lanternAmount, 0.4);
    lanternHaloMaterial.opacity = 0.15 + 0.4 * lanternAmount;
    porch.intensity = 0.4 + 1.2 * lanternAmount;

    const moonLevel = moonAmount(t);
    moonMaterial.opacity = moonLevel;
    moonHaloMaterial.opacity = 0.55 * moonLevel;
    const build = snowBuild(t);
    for (const { mound, r } of mounds)
      mound.scale.set(r * 1.5, r * 0.5 * build, r);

    const star = shootingStar(t);
    for (let i = 0; i < tail.length; i++) {
      const sprite = tail[i];
      const material = tailMaterials[i];
      if (!sprite || !material) continue;
      const f = i / tail.length;
      sprite.position.set(star.x - f * 0.9, star.y + f * 0.5, -7.5);
      const size = 0.38 * (1 - f * 0.7);
      sprite.scale.set(size, size, 1);
      material.opacity = star.alpha * (1 - f) * 0.9;
    }
    glowMaterial.opacity = 0.12 + 0.4 * glowAmount;
    haloMaterial.opacity = 0.05 + 0.2 * glowAmount;

    const w = wind(t);
    for (let i = 0; i < FLAKE_COUNT; i++) {
      const p = flakePosition(i, t);
      flakePositions[i * 3] = p.x + w * 0.2;
      flakePositions[i * 3 + 1] = p.y;
      flakePositions[i * 3 + 2] = p.z;
    }
    flakeAttribute.needsUpdate = true;

    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const p = smokePuff(i, t);
      smoke[i]?.position.set(p.x, p.y, p.z);
      smoke[i]?.scale.set(p.scale, p.scale, 1);
      const material = smokeMaterials[i];
      if (material) material.opacity = p.opacity;
    }
  }

  update(0);
  return {
    update,
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
};
