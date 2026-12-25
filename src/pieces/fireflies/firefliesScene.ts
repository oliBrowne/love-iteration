import type * as THREE from 'three';
import { hash2, mix } from '../../ascii/helpers';
import type { SceneSetup } from '../../three/stage';
import {
  FAR_COUNT,
  FIREFLY_COUNT,
  JAR_BOTTOM,
  JAR_RADIUS,
  brightness,
  dragonflyPosition,
  farFirefly,
  fireflyPosition,
  flare,
  jarGlow,
  jarWobble,
  lidLift,
  mothPosition,
} from './fireflies';

function dotTexture(three: typeof THREE): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
  }
  return new three.CanvasTexture(canvas);
}

function backdrop(three: typeof THREE): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  if (g) {
    const gradient = g.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#14183a');
    gradient.addColorStop(0.5, '#2c2d5c');
    gradient.addColorStop(0.8, '#5a4778');
    gradient.addColorStop(1, '#8a5a7c');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 8, 256);
  }
  return new three.CanvasTexture(canvas);
}

/** A jar of fireflies on a stump at dusk; tapping makes them flare. */
export const setupFireflies: SceneSetup = ({
  three,
  scene,
  camera,
  renderer,
}) => {
  camera.position.set(0, 0.25, 6);
  camera.lookAt(0, 0, 0);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  scene.background = track(backdrop(three));
  const soft = track(dotTexture(three));

  // Stars.
  const starPositions = new Float32Array(50 * 3);
  for (let i = 0; i < 50; i++) {
    starPositions[i * 3] = (hash2(i, 1, 5) - 0.5) * 18;
    starPositions[i * 3 + 1] = 1.6 + hash2(i, 2, 5) * 5;
    starPositions[i * 3 + 2] = -9;
  }
  const starGeometry = track(new three.BufferGeometry());
  starGeometry.setAttribute(
    'position',
    new three.BufferAttribute(starPositions, 3),
  );
  const starMaterial = track(
    new three.PointsMaterial({
      size: 0.1,
      map: soft,
      color: 0xfff1d6,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  scene.add(new three.Points(starGeometry, starMaterial));

  const key = new three.DirectionalLight(0xffd0c0, 0.7);
  key.position.set(-3, 3, 4);
  scene.add(new three.HemisphereLight(0x8d94d8, 0x3a2a44, 1.1), key);
  const lamp = new three.PointLight(0xffd36b, 1, 5, 1.5);
  lamp.position.set(0, -0.1, 0.2);
  scene.add(lamp);

  // Distant hills and meadow ground.
  const hillMaterial = track(new three.MeshBasicMaterial({ color: 0x1f2547 }));
  for (const [x, s, h] of [
    [-3.2, 3.6, 0.9],
    [2.8, 4.2, 1.1],
  ] as const) {
    const hill = new three.Mesh(
      track(new three.SphereGeometry(1, 32, 16)),
      hillMaterial,
    );
    hill.scale.set(s, h, 1);
    hill.position.set(x, -1.9, -7);
    scene.add(hill);
  }
  // The ground fades from meadow blue into the horizon mist at its far edge.
  const groundGeometry = track(new three.PlaneGeometry(30, 14, 1, 14));
  const groundColors: number[] = [];
  const nearColor = new three.Color(0x27395a);
  const farColor = new three.Color(0xa6849f);
  const groundPositions = groundGeometry.getAttribute('position');
  for (let i = 0; i < groundPositions.count; i++) {
    // Local y is +7 at the far edge and -7 at the near edge.
    const far = Math.min(1, Math.max(0, (groundPositions.getY(i) + 1) / 8));
    const c = nearColor.clone().lerp(farColor, Math.pow(far, 1.5));
    groundColors.push(c.r, c.g, c.b);
  }
  groundGeometry.setAttribute(
    'color',
    new three.Float32BufferAttribute(groundColors, 3),
  );
  const ground = new three.Mesh(
    groundGeometry,
    track(new three.MeshLambertMaterial({ vertexColors: true })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.95;
  scene.add(ground);

  // Grass blades along the front and back.
  const bladeMaterial = track(
    new three.MeshLambertMaterial({ color: 0x35604f, side: three.DoubleSide }),
  );
  const bladeGeometry = track(new three.ConeGeometry(0.05, 0.7, 4));
  bladeGeometry.translate(0, 0.35, 0);
  const blades: THREE.Mesh[] = [];
  for (let i = 0; i < 90; i++) {
    const blade = new three.Mesh(bladeGeometry, bladeMaterial);
    const front = i % 3 !== 0;
    const x = (hash2(i, 1, 51) - 0.5) * 9;
    if (!front && Math.abs(x) < 1.4) continue;
    blade.position.set(
      x,
      -1.95,
      front ? 1.2 + hash2(i, 2, 51) * 2 : -2.5 - hash2(i, 2, 51) * 3,
    );
    blade.scale.set(1, 0.5 + hash2(i, 3, 51) * 1.1, 1);
    blade.rotation.z = (hash2(i, 4, 51) - 0.5) * 0.4;
    scene.add(blade);
    blades.push(blade);
  }

  // The stump.
  const bark = track(new three.MeshLambertMaterial({ color: 0x6b4538 }));
  const stump = new three.Mesh(
    track(new three.CylinderGeometry(1.15, 1.35, 1.0, 28)),
    bark,
  );
  stump.position.y = JAR_BOTTOM - 0.5 - 0.0;
  scene.add(stump);
  const top = new three.Mesh(
    track(new three.CircleGeometry(1.15, 28)),
    track(new three.MeshLambertMaterial({ color: 0xc89a78 })),
  );
  top.rotation.x = -Math.PI / 2;
  top.position.y = JAR_BOTTOM + 0.002;
  scene.add(top);
  const moss = new three.Mesh(
    track(new three.SphereGeometry(0.4, 14, 8)),
    track(new three.MeshLambertMaterial({ color: 0x4e7a55 })),
  );
  moss.scale.set(1, 0.4, 0.8);
  moss.position.set(0.85, JAR_BOTTOM + 0.04, 0.45);
  scene.add(moss);

  // The jar group sits on the stump.
  const jar = new three.Group();
  scene.add(jar);

  // Warm halo behind the jar and light spilled on the stump.
  const haloMaterial = track(
    new three.SpriteMaterial({
      map: soft,
      color: 0xffc766,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const halo = new three.Sprite(haloMaterial);
  halo.scale.set(4.6, 4.6, 1);
  halo.position.set(0, -0.05, -0.4);
  jar.add(halo);
  const spillMaterial = track(
    new three.MeshBasicMaterial({
      map: soft,
      color: 0xffc766,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const spill = new three.Mesh(
    track(new three.PlaneGeometry(2.6, 2.6)),
    spillMaterial,
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.y = JAR_BOTTOM + 0.01;
  jar.add(spill);

  // Glass: a clear cylinder with a bright rim, a rounded shoulder and a neck.
  const glassUniforms = { uGlow: { value: 0 } };
  const glassMaterial = track(
    new three.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: three.DoubleSide,
      uniforms: glassUniforms,
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; uniform float uGlow;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          vec3 c = mix(vec3(0.8,0.9,1.0), vec3(1.0,0.88,0.7), f);
          gl_FragColor = vec4(mix(c, vec3(1.0,0.82,0.5), uGlow * 0.5), 0.03 + f * 0.5 + uGlow * 0.07); }`,
    }),
  );
  const profile = [
    new three.Vector2(0.0, JAR_BOTTOM),
    new three.Vector2(JAR_RADIUS - 0.12, JAR_BOTTOM),
    new three.Vector2(JAR_RADIUS, JAR_BOTTOM + 0.14),
    new three.Vector2(JAR_RADIUS, 0.65),
    new three.Vector2(JAR_RADIUS - 0.2, 1.0),
    new three.Vector2(0.52, 1.1),
    new three.Vector2(0.52, 1.28),
  ];
  const glass = new three.Mesh(
    track(new three.LatheGeometry(profile, 40)),
    glassMaterial,
  );
  glass.renderOrder = 5;
  jar.add(glass);
  const shine = new three.Mesh(
    track(new three.PlaneGeometry(0.1, 1.2)),
    track(
      new three.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    ),
  );
  shine.position.set(-0.62, 0.0, 0.7);
  shine.rotation.y = -0.6;
  shine.renderOrder = 6;
  jar.add(shine);

  // Cork lid with a rose ribbon.
  const lid = new three.Group();
  lid.position.y = 1.28;
  const cork = new three.Mesh(
    track(new three.CylinderGeometry(0.62, 0.52, 0.26, 24)),
    track(new three.MeshLambertMaterial({ color: 0xb98a5e })),
  );
  cork.position.y = 0.13;
  const ribbon = new three.Mesh(
    track(new three.TorusGeometry(0.54, 0.035, 6, 28)),
    track(new three.MeshLambertMaterial({ color: 0xe8909f })),
  );
  ribbon.rotation.x = Math.PI / 2;
  ribbon.position.y = -0.04;
  const bowMaterial = track(new three.MeshLambertMaterial({ color: 0xe8909f }));
  for (const side of [-1, 1]) {
    const loop = new three.Mesh(
      track(new three.SphereGeometry(0.09, 10, 8)),
      bowMaterial,
    );
    loop.scale.set(1.6, 0.8, 0.6);
    loop.position.set(side * 0.1, -0.04, 0.56);
    loop.rotation.z = side * 0.4;
    lid.add(loop);
  }
  lid.add(cork, ribbon);
  jar.add(lid);

  // Fireflies: a glowing sprite each, plus a tiny dark body.
  const bodyMaterial = track(new three.MeshBasicMaterial({ color: 0x2a2236 }));
  const bodyGeometry = track(new three.SphereGeometry(0.018, 8, 6));
  const flies: { sprite: THREE.Sprite; body: THREE.Mesh }[] = [];
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const sprite = new three.Sprite(
      track(
        new three.SpriteMaterial({
          map: soft,
          color: 0xffe27a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: three.AdditiveBlending,
        }),
      ),
    );
    const body = new three.Mesh(bodyGeometry, bodyMaterial);
    body.scale.set(1.5, 1, 1);
    jar.add(sprite, body);
    flies.push({ sprite, body });
  }

  // Far fireflies in the meadow.
  const farPositions = new Float32Array(FAR_COUNT * 3);
  const farColors = new Float32Array(FAR_COUNT * 3);
  const farGeometry = track(new three.BufferGeometry());
  farGeometry.setAttribute(
    'position',
    new three.BufferAttribute(farPositions, 3),
  );
  farGeometry.setAttribute('color', new three.BufferAttribute(farColors, 3));
  const far = new three.Points(
    farGeometry,
    track(
      new three.PointsMaterial({
        size: 0.22,
        map: soft,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: three.AdditiveBlending,
      }),
    ),
  );
  far.frustumCulled = false;
  scene.add(far);

  // Low mist that softens the horizon.
  const mistMaterial = track(
    new three.SpriteMaterial({
      map: soft,
      color: 0xb69ac4,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const mists: THREE.Sprite[] = [];
  for (let i = 0; i < 7; i++) {
    const mist = new three.Sprite(mistMaterial);
    mist.scale.set(7, 1.3, 1);
    mist.position.set((i - 3) * 2.6, -1.35 + hash2(i, 1, 61) * 0.3, -5);
    scene.add(mist);
    mists.push(mist);
  }

  // A moth drawn to the light: two wings that flap and a dark body.
  const mothMaterial = track(
    new three.MeshBasicMaterial({
      color: 0xe9dcc8,
      side: three.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const wingGeometry = track(new three.CircleGeometry(0.07, 8));
  const moth = new three.Group();
  const wings = [-1, 1].map((side) => {
    const wing = new three.Mesh(wingGeometry, mothMaterial);
    wing.scale.set(1, 0.6, 1);
    wing.position.x = side * 0.06;
    moth.add(wing);
    return { wing, side };
  });
  const mothBody = new three.Mesh(
    track(new three.SphereGeometry(0.02, 6, 5)),
    bodyMaterial,
  );
  mothBody.scale.set(0.8, 1.6, 0.8);
  moth.add(mothBody);
  scene.add(moth);

  // A dragonfly crosses the dusk behind the jar once a loop.
  const dragonflyMaterial = track(
    new three.MeshBasicMaterial({
      color: 0x9fd6d0,
      side: three.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const dragonfly = new three.Group();
  const dragonflyWings = [-1, 1].flatMap((side) =>
    [0.04, -0.04].map((dz) => {
      const wing = new three.Mesh(
        track(new three.PlaneGeometry(0.2, 0.05)),
        dragonflyMaterial,
      );
      wing.position.set(side * 0.11, 0, dz);
      dragonfly.add(wing);
      return { wing, side };
    }),
  );
  const dragonflyBody = new three.Mesh(
    track(new three.CylinderGeometry(0.012, 0.008, 0.24, 6)),
    track(new three.MeshBasicMaterial({ color: 0x4fa8a0, transparent: true })),
  );
  dragonflyBody.rotation.z = Math.PI / 2;
  dragonfly.add(dragonflyBody);
  scene.add(dragonfly);

  // A second, fainter glass streak low on the jar.
  const shine2 = new three.Mesh(
    track(new three.PlaneGeometry(0.05, 0.5)),
    track(
      new three.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    ),
  );
  shine2.position.set(-0.7, -0.45, 0.55);
  shine2.rotation.y = -0.8;
  shine2.renderOrder = 6;
  jar.add(shine2);

  // Tap flares the fireflies.
  const canvas = renderer.domElement;
  let tappedAt = -100;
  let clock = 0;
  const onDown = () => {
    tappedAt = clock;
  };
  canvas.addEventListener('pointerdown', onDown);

  function update(t: number) {
    clock = t;
    camera.position.z = 6 + Math.max(0, 1.0 - camera.aspect) * 5;
    const pop = flare(t - tappedAt);
    const glow = jarGlow(t, pop);

    for (let i = 0; i < flies.length; i++) {
      const fly = flies[i];
      if (!fly) continue;
      const p = fireflyPosition(i, t);
      const b = Math.min(1, brightness(i, t) + pop * 0.6);
      fly.sprite.position.set(p.x, p.y, p.z);
      fly.body.position.set(p.x, p.y, p.z);
      fly.sprite.scale.setScalar(0.1 + 0.3 * b);
      fly.sprite.material.opacity = 0.15 + 0.7 * b;
    }
    for (let i = 0; i < FAR_COUNT; i++) {
      const f = farFirefly(i, t);
      farPositions[i * 3] = f.x;
      farPositions[i * 3 + 1] = f.y;
      farPositions[i * 3 + 2] = f.z;
      farColors[i * 3] = f.glow;
      farColors[i * 3 + 1] = f.glow * 0.9;
      farColors[i * 3 + 2] = f.glow * 0.45;
    }
    farGeometry.getAttribute('position').needsUpdate = true;
    farGeometry.getAttribute('color').needsUpdate = true;

    jar.rotation.z = jarWobble(t - tappedAt);
    const m = mothPosition(t);
    moth.position.set(m.x, m.y, m.z);
    moth.lookAt(camera.position);
    for (const { wing, side } of wings) {
      wing.rotation.y = side * (0.2 + 1.0 * m.flap);
    }
    const d = dragonflyPosition(t);
    dragonfly.position.set(d.x, d.y, d.z);
    dragonfly.visible = d.fade > 0;
    dragonflyMaterial.opacity = 0.55 * d.fade;
    dragonflyBody.material.opacity = d.fade;
    for (const { wing, side } of dragonflyWings) {
      wing.rotation.z = side * (0.15 + 0.5 * d.flap);
    }
    glassUniforms.uGlow.value = glow;
    for (let i = 0; i < mists.length; i++) {
      const mist = mists[i];
      if (mist) mist.position.x = (i - 3) * 2.6 + Math.sin(t * 0.15 + i) * 0.5;
    }
    haloMaterial.opacity = mix(0.12, 0.6, glow);
    spillMaterial.opacity = mix(0.12, 0.55, glow);
    lamp.intensity = mix(0.4, 2.2, glow);
    lid.position.y = 1.28 + 0.1 * lidLift(t);
    lid.rotation.z = 0.12 * lidLift(t);
    for (let i = 0; i < blades.length; i++) {
      const blade = blades[i];
      if (blade) blade.rotation.x = Math.sin(t * 0.8 + i) * 0.05;
    }
    starMaterial.opacity = 0.65 + 0.15 * Math.sin(t * 1.1);
  }

  return {
    update,
    dispose() {
      canvas.removeEventListener('pointerdown', onDown);
      for (const item of disposables) item.dispose();
    },
  };
};
