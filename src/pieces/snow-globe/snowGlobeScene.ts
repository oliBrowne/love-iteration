import type * as THREE from 'three';
import { fbm, hash2, mix } from '../../ascii/helpers';
import type { SceneSetup } from '../../three/stage';
import {
  FLAKE_COUNT,
  FLOOR_Y,
  GLINTS,
  GLOBE_RADIUS,
  SMOKE_PUFFS,
  autoAgitation,
  autoTilt,
  decayAgitation,
  groundHeight,
  kickAgitation,
  glint,
  makeFlakes,
  settledFraction,
  smokePuff,
  starGlow,
  stepFlake,
  windowGlow,
} from './snowGlobe';

function dotTexture(three: typeof THREE, soft: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(soft ? 0.25 : 0.55, 'rgba(255,255,255,0.8)');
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
    gradient.addColorStop(0, '#2b2f5e');
    gradient.addColorStop(0.55, '#5b4a82');
    gradient.addColorStop(1, '#d9899a');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 8, 256);
  }
  return new three.CanvasTexture(canvas);
}

/** A glass snow globe with a lit cottage, shaken by drag or tap. */
export const setupSnowGlobe: SceneSetup = ({
  three,
  scene,
  camera,
  renderer,
}) => {
  camera.position.set(0, 0.35, 6.2);
  camera.lookAt(0, -0.1, 0);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  scene.background = track(backdrop(three));

  const soft = track(dotTexture(three, true));
  const dot = track(dotTexture(three, false));

  // Far stars, twinkling softly.
  const starCount = 60;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (hash2(i, 1, 5) - 0.5) * 16;
    starPositions[i * 3 + 1] = 0.8 + hash2(i, 2, 5) * 5;
    starPositions[i * 3 + 2] = -6 - hash2(i, 3, 5) * 4;
  }
  const starGeometry = track(new three.BufferGeometry());
  starGeometry.setAttribute(
    'position',
    new three.BufferAttribute(starPositions, 3),
  );
  const starMaterial = track(
    new three.PointsMaterial({
      size: 0.12,
      map: soft,
      color: 0xfff1d6,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  scene.add(new three.Points(starGeometry, starMaterial));

  // Everything of the globe sits in one group so it can rock and follow a drag.
  const globe = new three.Group();
  scene.add(globe);
  const inner = new three.Group();
  globe.add(inner);

  // Lights.
  const hemi = new three.HemisphereLight(0xbfc9f2, 0x8a6a7a, 1.6);
  const key = new three.DirectionalLight(0xffd9c8, 1.6);
  key.position.set(-3, 4, 4);
  const lamp = new three.PointLight(0xffb36b, 1, 3.2, 1.6);
  lamp.position.set(-0.05, FLOOR_Y + 0.55, 0.45);
  scene.add(hemi, key);
  inner.add(lamp);

  // Base: a wooden plinth with a rose rim.
  const wood = track(new three.MeshLambertMaterial({ color: 0x7b4a3b }));
  const baseGeometry = track(new three.CylinderGeometry(1.32, 1.62, 0.62, 48));
  const base = new three.Mesh(baseGeometry, wood);
  base.position.y = FLOOR_Y - 0.31 - 0.02;
  globe.add(base);
  const rimMaterial = track(new three.MeshLambertMaterial({ color: 0xe8909f }));
  const rimGeometry = track(new three.TorusGeometry(1.28, 0.07, 10, 64));
  const rim = new three.Mesh(rimGeometry, rimMaterial);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = FLOOR_Y - 0.01;
  globe.add(rim);

  // Shadow on the table.
  const shadowMaterial = track(
    new three.MeshBasicMaterial({
      map: soft,
      color: 0x1a1230,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  const shadowGeometry = track(new three.PlaneGeometry(5, 5));
  const shadow = new three.Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = FLOOR_Y - 0.64;
  scene.add(shadow);

  // The snowy hill.
  const hillGeometry = track(new three.RingGeometry(0.0001, 1.16, 56, 14));
  hillGeometry.rotateX(-Math.PI / 2);
  const hp = hillGeometry.getAttribute('position');
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i);
    const z = hp.getZ(i);
    hp.setY(i, groundHeight(x, z) + (fbm(x * 3, z * 3, 3, 8) - 0.5) * 0.03);
  }
  hillGeometry.computeVertexNormals();
  const snowMaterial = track(
    new three.MeshLambertMaterial({ color: 0xf4f6ff }),
  );
  inner.add(new three.Mesh(hillGeometry, snowMaterial));

  // A drift of fresh snow that thickens as the flakes settle and lifts when shaken.
  const driftMaterial = track(
    new three.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const drift = new three.Mesh(hillGeometry, driftMaterial);
  inner.add(drift);

  // Cottage.
  const wall = track(new three.MeshLambertMaterial({ color: 0xf3d6c0 }));
  const roofMaterial = track(
    new three.MeshLambertMaterial({ color: 0xc8566b }),
  );
  const windowMaterial = track(
    new three.MeshBasicMaterial({ color: 0xffc27a }),
  );
  const pineMaterial = track(
    new three.MeshLambertMaterial({ color: 0x3f6f5e }),
  );
  const capMaterial = track(new three.MeshLambertMaterial({ color: 0xf8faff }));

  const cx = -0.1;
  const cz = 0;
  const cy = groundHeight(cx, cz);
  const house = new three.Group();
  house.position.set(cx, cy, cz);
  const bodyGeometry = track(new three.BoxGeometry(0.62, 0.38, 0.46));
  const body = new three.Mesh(bodyGeometry, wall);
  body.position.y = 0.17;
  const roofGeometry = track(new three.ConeGeometry(0.5, 0.34, 4));
  const roof = new three.Mesh(roofGeometry, roofMaterial);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.05, 1, 0.78);
  roof.position.y = 0.55;
  const roofSnowGeometry = track(new three.ConeGeometry(0.46, 0.12, 4));
  const roofSnow = new three.Mesh(roofSnowGeometry, capMaterial);
  roofSnow.rotation.y = Math.PI / 4;
  roofSnow.scale.set(1.05, 1, 0.78);
  roofSnow.position.y = 0.68;
  const chimneyGeometry = track(new three.BoxGeometry(0.08, 0.2, 0.08));
  const chimney = new three.Mesh(chimneyGeometry, wood);
  chimney.position.set(0.18, 0.62, -0.05);
  const windowGeometry = track(new three.PlaneGeometry(0.15, 0.15));
  const windowPane = new three.Mesh(windowGeometry, windowMaterial);
  windowPane.position.set(-0.12, 0.2, 0.235);
  const doorGeometry = track(new three.PlaneGeometry(0.12, 0.22));
  const door = new three.Mesh(
    doorGeometry,
    track(new three.MeshBasicMaterial({ color: 0x7b4a3b })),
  );
  door.position.set(0.16, 0.11, 0.236);
  // Window bars, a warm doorstep light and a little rose wreath on the door.
  const barMaterial = track(new three.MeshBasicMaterial({ color: 0x7b4a3b }));
  const barH = new three.Mesh(
    track(new three.PlaneGeometry(0.16, 0.014)),
    barMaterial,
  );
  barH.position.set(-0.12, 0.2, 0.2365);
  const barV = new three.Mesh(
    track(new three.PlaneGeometry(0.014, 0.16)),
    barMaterial,
  );
  barV.position.set(-0.12, 0.2, 0.2365);
  const wreath = new three.Mesh(
    track(new three.TorusGeometry(0.03, 0.009, 6, 16)),
    track(new three.MeshBasicMaterial({ color: 0xe8909f })),
  );
  wreath.position.set(0.16, 0.16, 0.24);
  const doorstep = new three.Mesh(
    track(new three.BoxGeometry(0.2, 0.02, 0.07)),
    capMaterial,
  );
  doorstep.position.set(0.16, 0.0, 0.26);
  const chimneyCap = new three.Mesh(
    track(new three.BoxGeometry(0.1, 0.025, 0.1)),
    capMaterial,
  );
  chimneyCap.position.set(0.18, 0.735, -0.05);
  house.add(
    body,
    roof,
    roofSnow,
    chimney,
    chimneyCap,
    windowPane,
    barH,
    barV,
    door,
    wreath,
    doorstep,
  );
  inner.add(house);

  // Window glow on the snow in front.
  const spillMaterial = track(
    new three.MeshBasicMaterial({
      map: soft,
      color: 0xffb36b,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const spillGeometry = track(new three.PlaneGeometry(0.9, 0.9));
  const spill = new three.Mesh(spillGeometry, spillMaterial);
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(cx - 0.12, cy + 0.015, cz + 0.55);
  inner.add(spill);

  // Pines.
  const addPine = (x: number, z: number, size: number) => {
    const g = new three.Group();
    g.position.set(x, groundHeight(x, z), z);
    for (let k = 0; k < 3; k++) {
      const geo = track(new three.ConeGeometry(0.26 - k * 0.055, 0.34, 9));
      const cone = new three.Mesh(geo, pineMaterial);
      cone.position.y = 0.2 + k * 0.2;
      const capGeo = track(new three.ConeGeometry(0.2 - k * 0.045, 0.13, 9));
      const cap = new three.Mesh(capGeo, capMaterial);
      cap.position.y = 0.26 + k * 0.2;
      g.add(cone, cap);
    }
    g.scale.setScalar(size);
    inner.add(g);
    return g;
  };
  addPine(0.58, 0.1, 1.15);
  addPine(0.82, -0.28, 0.85);
  addPine(-0.72, 0.28, 0.8);
  const topPine = addPine(0.58, 0.1, 1.15);
  topPine.visible = false;

  // Chimney smoke: a few soft puffs that rise, curl and fade.
  const smokeSprites: THREE.Sprite[] = [];
  for (let i = 0; i < SMOKE_PUFFS; i++) {
    const puff = new three.Sprite(
      track(
        new three.SpriteMaterial({
          map: soft,
          color: 0xe9e4f2,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      ),
    );
    inner.add(puff);
    smokeSprites.push(puff);
  }

  // A small snowman beside the cottage, with a rose scarf.
  const snowman = new three.Group();
  snowman.position.set(-0.55, groundHeight(-0.55, 0.42), 0.42);
  const bottom = new three.Mesh(
    track(new three.SphereGeometry(0.085, 14, 10)),
    capMaterial,
  );
  bottom.position.y = 0.07;
  const head = new three.Mesh(
    track(new three.SphereGeometry(0.055, 14, 10)),
    capMaterial,
  );
  head.position.y = 0.19;
  const scarf = new three.Mesh(
    track(new three.TorusGeometry(0.05, 0.013, 6, 14)),
    rimMaterial,
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.145;
  const nose = new three.Mesh(
    track(new three.ConeGeometry(0.012, 0.05, 6)),
    track(new three.MeshBasicMaterial({ color: 0xf08a3c })),
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.195, 0.065);
  snowman.add(bottom, head, scarf, nose);
  snowman.rotation.y = 0.5;
  inner.add(snowman);

  // Glints on the snow that twinkle once it has settled.
  const glintPositions = new Float32Array(GLINTS * 3);
  const glintColors = new Float32Array(GLINTS * 3);
  const glintGeometry = track(new three.BufferGeometry());
  glintGeometry.setAttribute(
    'position',
    new three.BufferAttribute(glintPositions, 3),
  );
  glintGeometry.setAttribute(
    'color',
    new three.BufferAttribute(glintColors, 3),
  );
  const glintMaterial = track(
    new three.PointsMaterial({
      size: 0.17,
      map: soft,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: three.AdditiveBlending,
    }),
  );
  const glints = new three.Points(glintGeometry, glintMaterial);
  glints.frustumCulled = false;
  inner.add(glints);

  // The little star over the pines.
  const starSprite = new three.Sprite(
    track(
      new three.SpriteMaterial({
        map: soft,
        color: 0xffe9a8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: three.AdditiveBlending,
      }),
    ),
  );
  starSprite.position.set(0.58, 0.95, 0.1);
  inner.add(starSprite);

  // Snow.
  const flakes = makeFlakes();
  const flakePositions = new Float32Array(FLAKE_COUNT * 3);
  const flakeGeometry = track(new three.BufferGeometry());
  flakeGeometry.setAttribute(
    'position',
    new three.BufferAttribute(flakePositions, 3),
  );
  const flakeMaterial = track(
    new three.PointsMaterial({
      size: 0.11,
      map: dot,
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  );
  const flakePoints = new three.Points(flakeGeometry, flakeMaterial);
  flakePoints.frustumCulled = false;
  inner.add(flakePoints);

  // The glass: a clear shell with a soft bright rim, plus a highlight.
  const glassMaterial = track(
    new three.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {},
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
          vec3 c = mix(vec3(0.75,0.85,1.0), vec3(1.0,0.85,0.9), f);
          gl_FragColor = vec4(c, 0.05 + f * 0.55); }`,
    }),
  );
  const glassGeometry = track(new three.SphereGeometry(GLOBE_RADIUS, 48, 32));
  const glass = new three.Mesh(glassGeometry, glassMaterial);
  glass.renderOrder = 5;
  globe.add(glass);

  const shine = new three.Sprite(
    track(
      new three.SpriteMaterial({
        map: soft,
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: three.AdditiveBlending,
      }),
    ),
  );
  shine.scale.set(0.9, 0.5, 1);
  shine.position.set(-0.75, 0.85, 1.2);
  shine.material.rotation = 0.6;
  globe.add(shine);

  // Drag or tap shakes the globe.
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  let user = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let lastMove = 0;
  let offsetX = 0;
  let offsetY = 0;
  let velX = 0;
  let velY = 0;
  let userTouched = -100;
  let clock = 0;
  const onDown = (event: PointerEvent) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    lastMove = performance.now();
    user = kickAgitation(user, 0.7);
    userTouched = clock;
    velY += 0.8;
    canvas.setPointerCapture?.(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (!dragging) return;
    const now = performance.now();
    const dtMs = Math.max(8, now - lastMove);
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    const speed = Math.hypot(dx, dy) / dtMs; // px per ms
    lastX = event.clientX;
    lastY = event.clientY;
    lastMove = now;
    offsetX = Math.max(-0.5, Math.min(0.5, offsetX + dx * 0.004));
    offsetY = Math.max(-0.3, Math.min(0.3, offsetY - dy * 0.004));
    velX += dx * 0.01;
    user = kickAgitation(user, speed * 0.12);
    userTouched = clock;
  };
  const onUp = () => {
    dragging = false;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  let tiltZ = 0;
  let tiltVel = 0;

  function update(t: number, dt: number) {
    clock = t;
    camera.position.z = 6.2 + Math.max(0, 1.1 - camera.aspect) * 5;

    user = decayAgitation(user, dt);
    // The self-shake steps aside while someone is playing.
    const auto = t - userTouched > 6 ? autoAgitation(t) : 0;
    const agitation = Math.max(user, auto);

    // The globe follows a drag with a spring, and rocks during a shake.
    offsetX *= Math.exp(-dt * 3);
    offsetY *= Math.exp(-dt * 3);
    tiltVel += (-tiltZ * 40 - tiltVel * 4 + velX * 6) * dt;
    velX *= Math.exp(-dt * 6);
    tiltZ += tiltVel * dt;
    const rock = t - userTouched > 6 ? autoTilt(t) : 0;
    globe.rotation.z = -tiltZ * 0.5 + rock;
    globe.position.x = offsetX;
    globe.position.y = offsetY + Math.min(0.2, velY * 0.05);
    velY *= Math.exp(-dt * 5);
    shadow.position.x = offsetX * 0.9;

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      if (!f) continue;
      stepFlake(f, dt, agitation, t);
      flakePositions[i * 3] = f.x;
      flakePositions[i * 3 + 1] = f.y;
      flakePositions[i * 3 + 2] = f.z;
    }
    flakeGeometry.getAttribute('position').needsUpdate = true;

    const settled = settledFraction(flakes);
    driftMaterial.opacity = Math.min(1, settled * 1.2);
    drift.position.y = 0.045 * settled;

    const glow = windowGlow(t);
    for (let i = 0; i < smokeSprites.length; i++) {
      const sprite = smokeSprites[i];
      if (!sprite) continue;
      const p = smokePuff(i, t, glow);
      sprite.position.set(cx + 0.18 + p.x, cy + 0.76 + p.y, cz - 0.05 + p.z);
      sprite.scale.setScalar(p.scale);
      sprite.material.opacity = p.opacity;
    }
    for (let i = 0; i < GLINTS; i++) {
      const g = glint(i, t, settled);
      glintPositions[i * 3] = g.x;
      glintPositions[i * 3 + 1] = groundHeight(g.x, g.z) + 0.05;
      glintPositions[i * 3 + 2] = g.z;
      glintColors[i * 3] =
        glintColors[i * 3 + 1] =
        glintColors[i * 3 + 2] =
          g.twinkle;
    }
    glintGeometry.getAttribute('position').needsUpdate = true;
    glintGeometry.getAttribute('color').needsUpdate = true;

    windowMaterial.color.setRGB(1, mix(0.62, 0.8, glow), mix(0.34, 0.5, glow));
    lamp.intensity = mix(0.7, 1.6, glow);
    spillMaterial.opacity = mix(0.18, 0.4, glow);
    const star = starGlow(t);
    starSprite.material.opacity = star;
    starSprite.scale.setScalar(0.25 + star * 0.35 + Math.sin(t * 3) * 0.02);
    starMaterial.opacity = 0.65 + 0.2 * Math.sin(t * 1.3);
  }

  return {
    update,
    dispose() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      for (const item of disposables) item.dispose();
    },
  };
};
