import type * as THREE from 'three';
import { mix } from '../../ascii/helpers';
import type { SceneSetup } from '../../three/stage';
import {
  SKY,
  SPARK_COUNT,
  TRAIL_SAMPLES,
  centreAt,
  closenessAt,
  flareAt,
  makeMotes,
  motePosition,
  ringAt,
  skyWarmthAt,
  sparkAt,
  starGlowAt,
  starPosition,
  trailPoint,
} from './orbit';

type Three = typeof THREE;

const FOV_TAN = Math.tan((50 / 2) * (Math.PI / 180));
const CAMERA_Z = 5;
const halfHeightAt = (z: number) => (CAMERA_Z - z) * FOV_TAN;

/** Draws a small texture on a canvas so nothing has to be downloaded. */
function canvasTexture(
  three: Three,
  size: number,
  draw: (g: CanvasRenderingContext2D, size: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) draw(g, size);
  return new three.CanvasTexture(canvas);
}

const glowTexture = (three: Three) =>
  canvasTexture(three, 128, (g, s) => {
    const gradient = g.createRadialGradient(
      s / 2,
      s / 2,
      0,
      s / 2,
      s / 2,
      s / 2,
    );
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, s, s);
  });

/** A four-point star flare: two thin soft spikes crossed. */
const spikeTexture = (three: Three) =>
  canvasTexture(three, 128, (g, s) => {
    const c = s / 2;
    for (const [w, h] of [
      [s, s * 0.05],
      [s * 0.05, s],
    ] as const) {
      const gradient = g.createRadialGradient(c, c, 0, c, c, s / 2);
      gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      g.save();
      g.translate(c, c);
      g.scale(w / s, h / s);
      g.translate(-c, -c);
      g.fillStyle = gradient;
      g.fillRect(0, 0, s, s);
      g.restore();
    }
  });

const ringTexture = (three: Three) =>
  canvasTexture(three, 128, (g, s) => {
    const gradient = g.createRadialGradient(
      s / 2,
      s / 2,
      s * 0.36,
      s / 2,
      s / 2,
      s / 2,
    );
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, s, s);
  });

/** Two small stars circling each other, with trails, dust, a flare and a gentle camera. */
export const setupOrbit: SceneSetup = ({ three, scene, camera, renderer }) => {
  const glow = glowTexture(three);
  const spike = spikeTexture(three);
  const ring = ringTexture(three);
  const tmp = new three.Color();
  const topA = new three.Color(SKY.top);
  const topB = new three.Color(SKY.flareTop);
  const botA = new three.Color(SKY.bottom);
  const botB = new three.Color(SKY.flareBottom);

  const sprite = (
    map: THREE.Texture,
    color: number,
    opacity = 1,
  ): THREE.Sprite =>
    new three.Sprite(
      new three.SpriteMaterial({
        map,
        color,
        opacity,
        transparent: true,
        blending: three.AdditiveBlending,
        depthWrite: false,
      }),
    );

  // Backdrop: a gradient plane, far stars, and two slow nebula clouds.
  const skyGeometry = new three.PlaneGeometry(2, 2);
  skyGeometry.setAttribute(
    'color',
    new three.BufferAttribute(new Float32Array(12), 3),
  );
  const sky = new three.Mesh(
    skyGeometry,
    new three.MeshBasicMaterial({ vertexColors: true, depthWrite: false }),
  );
  sky.position.z = -22;
  scene.add(sky);

  const clouds = [
    { color: 0x7a3d8f, x: -0.5, y: 0.35, size: 1.5, drift: 0.8 },
    { color: 0x2f5fa3, x: 0.55, y: -0.3, size: 1.7, drift: -0.6 },
    { color: 0xb2587a, x: 0.1, y: 0.7, size: 1.1, drift: 0.5 },
  ].map((cloud) => {
    const s = sprite(glow, cloud.color, 0.2);
    s.position.z = -18;
    scene.add(s);
    return { ...cloud, sprite: s };
  });

  const farCount = 150;
  const farPositions = new Float32Array(farCount * 3);
  const farColors = new Float32Array(farCount * 3);
  for (let i = 0; i < farCount; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const b = Math.sin(i * 78.233) * 12345.678;
    farPositions[i * 3] = (a - Math.floor(a)) * 2 - 1;
    farPositions[i * 3 + 1] = (b - Math.floor(b)) * 2 - 1;
    farPositions[i * 3 + 2] = -20;
  }
  const farGeometry = new three.BufferGeometry();
  farGeometry.setAttribute(
    'position',
    new three.BufferAttribute(farPositions.slice(), 3),
  );
  farGeometry.setAttribute('color', new three.BufferAttribute(farColors, 3));
  const farStars = new three.Points(
    farGeometry,
    new three.PointsMaterial({
      size: 2,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      blending: three.AdditiveBlending,
      depthWrite: false,
    }),
  );
  farStars.frustumCulled = false;
  scene.add(farStars);

  // Everything that belongs to the pair lives in one group that is scaled to fit the screen.
  const world = new three.Group();
  scene.add(world);

  const pointsOf = (count: number, size: number) => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const geometry = new three.BufferGeometry();
    geometry.setAttribute('position', new three.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new three.BufferAttribute(colors, 3));
    const points = new three.Points(
      geometry,
      new three.PointsMaterial({
        size,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        blending: three.AdditiveBlending,
        depthWrite: false,
      }),
    );
    points.frustumCulled = false;
    world.add(points);
    return { positions, colors, geometry };
  };

  const motes = makeMotes();
  const dust = pointsOf(motes.length, 2.2);
  const sparks = pointsOf(SPARK_COUNT, 3);
  const trailA = pointsOf(TRAIL_SAMPLES, 4);
  const trailB = pointsOf(TRAIL_SAMPLES, 3.4);

  const makeStar = (core: number, halo: number) => {
    const group = new three.Group();
    const haloSprite = sprite(glow, halo, 0.9);
    const spikes = sprite(spike, core, 0.8);
    const body = sprite(glow, 0xffffff, 1);
    group.add(haloSprite, spikes, body);
    world.add(group);
    return { group, haloSprite, spikes, body };
  };
  const starA = makeStar(0xffe3a8, 0xffa657);
  const starB = makeStar(0xcfe6ff, 0x6aa8ff);

  const shock = sprite(ring, 0xffd6e8, 0);
  world.add(shock);
  const bloom = sprite(glow, 0xffe9d6, 0);
  world.add(bloom);

  // Touch or pointer: the view leans a little toward your finger.
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  let aimX = 0;
  let aimY = 0;
  let lean = { x: 0, y: 0 };
  const onMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    aimX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    aimY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  };
  const onLeave = () => {
    aimX = 0;
    aimY = 0;
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('pointerup', onLeave);

  const setColor = (
    colors: Float32Array,
    i: number,
    r: number,
    g: number,
    b: number,
    level: number,
  ) => {
    colors[i * 3] = r * level;
    colors[i * 3 + 1] = g * level;
    colors[i * 3 + 2] = b * level;
  };

  function update(t: number, dt: number) {
    const aspect = Math.max(camera.aspect, 0.2);
    const close = closenessAt(t);
    const flare = flareAt(t);

    // Camera: pushes in as they close, leans toward the pointer, and breathes.
    const ease = 1 - Math.exp(-Math.min(dt, 0.1) * 3);
    lean = {
      x: lean.x + (aimX - lean.x) * ease,
      y: lean.y + (aimY - lean.y) * ease,
    };
    camera.position.set(
      lean.x * 0.35 + Math.sin(t * 0.21) * 0.08,
      -lean.y * 0.25 + Math.sin(t * 0.17) * 0.06,
      mix(5, 4.1, close) + 0.1 * Math.sin(t * 0.13),
    );
    camera.lookAt(0, 0, 0);

    // Fit the orbit to the screen width.
    const fit = Math.min(1.15, (halfHeightAt(0) * aspect) / 1.85);
    world.scale.setScalar(fit);

    // Sky.
    const warm = skyWarmthAt(t);
    const color = skyGeometry.getAttribute('color');
    tmp.copy(topA).lerp(topB, warm);
    for (const i of [0, 1]) color.setXYZ(i, tmp.r, tmp.g, tmp.b);
    tmp.copy(botA).lerp(botB, warm);
    for (const i of [2, 3]) color.setXYZ(i, tmp.r, tmp.g, tmp.b);
    color.needsUpdate = true;
    sky.scale.set(halfHeightAt(-22) * aspect * 1.4, halfHeightAt(-22) * 1.4, 1);
    sky.position.set(camera.position.x, camera.position.y, -22);

    clouds.forEach((cloud, i) => {
      const sx = halfHeightAt(-18) * aspect;
      const sy = halfHeightAt(-18);
      cloud.sprite.position.set(
        sx * (cloud.x + 0.06 * Math.sin(t * 0.05 * cloud.drift + i)),
        sy * (cloud.y + 0.05 * Math.cos(t * 0.04 * cloud.drift + i)),
        -18,
      );
      cloud.sprite.scale.setScalar(sy * 2.4 * cloud.size);
      (cloud.sprite.material as THREE.SpriteMaterial).opacity =
        0.16 + 0.1 * warm + 0.04 * Math.sin(t * 0.3 + i * 2);
    });

    // Far stars: twinkle, and a few get brighter in the flare.
    const farColor = farGeometry.getAttribute('color');
    const farPosition = farGeometry.getAttribute('position');
    for (let i = 0; i < farCount; i++) {
      const twinkle =
        0.45 + 0.55 * Math.sin(t * (0.6 + (i % 9) * 0.3) + i * 1.7);
      const level =
        (0.35 + (0.4 * ((i * 7) % 5)) / 4) *
        (0.6 + 0.4 * twinkle) *
        (1 + 0.5 * flare);
      farColor.setXYZ(i, level, level * 0.95, level * 0.9);
      farPosition.setXY(
        i,
        (farPositions[i * 3] ?? 0) * halfHeightAt(-20) * aspect * 1.3 +
          camera.position.x,
        (farPositions[i * 3 + 1] ?? 0) * halfHeightAt(-20) * 1.3 +
          camera.position.y,
      );
    }
    farColor.needsUpdate = true;
    farPosition.needsUpdate = true;

    // Dust: tiny motes circling the pair, warmed by the nearest star.
    const a = starPosition('a', t);
    const b = starPosition('b', t);
    motes.forEach((mote, i) => {
      const p = motePosition(mote, t);
      dust.positions[i * 3] = p.x;
      dust.positions[i * 3 + 1] = p.y;
      dust.positions[i * 3 + 2] = p.z;
      const twinkle = 0.55 + 0.45 * Math.sin(t * 1.3 + i * 2.1);
      const level = 0.5 * mote.size * twinkle * (1 + 0.8 * flare);
      setColor(
        dust.colors,
        i,
        mix(0.7, 1, mote.warmth),
        mix(0.75, 0.85, mote.warmth),
        mix(1, 0.8, mote.warmth),
        level,
      );
    });
    dust.geometry.getAttribute('position').needsUpdate = true;
    dust.geometry.getAttribute('color').needsUpdate = true;

    // Trails: a ribbon of past positions, fading toward the tail.
    const fillTrail = (
      trail: typeof trailA,
      which: 'a' | 'b',
      rgb: [number, number, number],
    ) => {
      for (let i = 0; i < TRAIL_SAMPLES; i++) {
        const p = trailPoint(which, t, i);
        trail.positions[i * 3] = p.x;
        trail.positions[i * 3 + 1] = p.y;
        trail.positions[i * 3 + 2] = p.z;
        setColor(
          trail.colors,
          i,
          rgb[0],
          rgb[1],
          rgb[2],
          p.fade * (0.55 + 0.35 * flare),
        );
      }
      trail.geometry.getAttribute('position').needsUpdate = true;
      trail.geometry.getAttribute('color').needsUpdate = true;
    };
    fillTrail(trailA, 'a', [1, 0.72, 0.42]);
    fillTrail(trailB, 'b', [0.5, 0.74, 1]);

    // The stars: a soft halo, crossed spikes, and a white core, bigger when nearer.
    const place = (
      star: typeof starA,
      p: { x: number; y: number; z: number },
      which: 'a' | 'b',
      base: number,
    ) => {
      const g = starGlowAt(which, t);
      const near = 1 + p.z * 0.35;
      star.group.position.set(p.x, p.y, p.z);
      star.haloSprite.scale.setScalar(base * 1.9 * g * near);
      (star.haloSprite.material as THREE.SpriteMaterial).opacity =
        0.5 + 0.3 * flare;
      star.spikes.scale.setScalar(base * (1.5 + 1.8 * flare) * near);
      (star.spikes.material as THREE.SpriteMaterial).opacity =
        0.45 + 0.5 * flare;
      star.spikes.material.rotation = t * 0.12 + (which === 'a' ? 0 : 0.7);
      star.body.scale.setScalar(base * 0.42 * (0.9 + 0.5 * flare) * near);
    };
    place(starA, a, 'a', 0.62);
    place(starB, b, 'b', 0.46);

    // The shock ring and the bloom at the flare's peak.
    const r = ringAt(t);
    const c = centreAt(t);
    shock.position.set(c.x, c.y, 0);
    shock.scale.setScalar(Math.max(0.001, r.radius * 2));
    (shock.material as THREE.SpriteMaterial).opacity = r.alpha;
    bloom.position.set(c.x, c.y, 0.2);
    bloom.scale.setScalar(2.4 + 2 * flare);
    (bloom.material as THREE.SpriteMaterial).opacity = 0.22 * flare;

    // Sparks thrown out by the flare.
    for (let i = 0; i < SPARK_COUNT; i++) {
      const s = sparkAt(i, t);
      sparks.positions[i * 3] = s.x;
      sparks.positions[i * 3 + 1] = s.y;
      sparks.positions[i * 3 + 2] = s.z;
      setColor(
        sparks.colors,
        i,
        1,
        mix(0.7, 0.9, (i % 5) / 4),
        mix(0.5, 0.8, (i % 3) / 2),
        s.alpha,
      );
    }
    sparks.geometry.getAttribute('position').needsUpdate = true;
    sparks.geometry.getAttribute('color').needsUpdate = true;
  }

  return {
    update,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerup', onLeave);
      glow.dispose();
      spike.dispose();
      ring.dispose();
    },
  };
};
