// Her new house and its yard: pond, path, privy and the lights. Coordinates
// are the house's own; its entrance is towards -z.
import * as THREE from "./vendor/three.min.js";
import { dekanhuset } from "./house.js";

export const TURN = 2.25;  // the entrance towards the way she comes
export const YARD = 22;    // metres around the house with grass of its own
export const POND = { x: -9.5, z: 10.5, rx: 6.2, rz: 4.2 };
const PRIVY = { x: -8.6, z: -9.2 };
const PATH = [[0, -6.1], [0.6, -8.2], [4.5, -8.8], [8, -6], [8.6, 0], [6.5, 6.5], [2.5, 11], [1, 17], [-1, 23]];

let seed = 7;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + (b - a) * chance();
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const unlit = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

const edge = a => 1 + 0.12 * Math.sin(3 * a + 1) + 0.07 * Math.sin(5 * a);
function inPond(x, z, pad = 1) {
  const u = (x - POND.x) / POND.rx, v = (z - POND.z) / POND.rz;
  return Math.hypot(u, v) < edge(Math.atan2(v, u)) * pad;
}
const walkway = new THREE.CatmullRomCurve3(PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)));
const trodden = walkway.getPoints(200);
const free = (x, z) =>
  !(x > -9.5 && x < 6 && z > -5 && z < 5.5) && !(Math.abs(x) < 1.7 && z > -6.2 && z < 0) &&
  !inPond(x, z, 1.1) && Math.hypot(x - PRIVY.x, z - PRIVY.z) > 1.4 &&
  !trodden.some(p => Math.hypot(p.x - x, p.z - z) < 1);

function many(geometry, material, count, put) {
  const made = new THREE.InstancedMesh(geometry, material, count);
  const one = new THREE.Object3D(), colour = new THREE.Color();
  for (let i = 0; i < count; i++) {
    put(one, colour, i);
    one.updateMatrix();
    made.setMatrixAt(i, one.matrix);
    made.setColorAt(i, colour);
  }
  made.receiveShadow = true;
  return made;
}
function spots(count, reach) {
  const found = [];
  while (found.length < count) {
    const x = between(-reach, reach), z = between(-reach, reach);
    if (free(x, z) && Math.hypot(x, z) < YARD) found.push([x, z]);
  }
  return found;
}

// ---------- the yard ----------

const leaf = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -1);
  s.quadraticCurveTo(0.75, 0, 0, 1);
  s.quadraticCurveTo(-0.75, 0, 0, -1);
  return new THREE.ShapeGeometry(s, 3);
})();
function foliage(x, y, z, rx, ry, count, size, hue) {
  const made = many(leaf, lam(0xffffff, { side: THREE.DoubleSide }), count, (one, colour) => {
    let a, b, d;
    do { a = between(-1, 1); b = between(-1, 1); d = between(-1, 1); } while (a * a + b * b + d * d > 1);
    one.position.set(x + a * rx, y + b * ry, z + d * rx);
    one.rotation.set(between(-1.2, 1.2), between(0, 6.3), between(-1.2, 1.2));
    one.scale.setScalar(size * between(0.7, 1.3));
    colour.setHSL(hue + between(-0.025, 0.025), between(0.35, 0.5), 0.2 + 0.13 * (b + 1) + between(-0.03, 0.03));
  });
  made.castShadow = true;
  return made;
}
function branch(from, to, r1, r2, colour) {
  const along = to.clone().sub(from);
  const made = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, along.length(), 7), lam(colour));
  made.position.copy(from).addScaledVector(along, 0.5);
  made.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
  made.castShadow = true;
  return made;
}
function tree(x, z, high, wide, hue, leaves) {
  const group = new THREE.Group(), V = (a, b, c) => new THREE.Vector3(a, b, c), bark = 0x5b4635;
  group.add(branch(V(x, 0, z), V(x, high * 0.62, z), wide * 0.13, wide * 0.07, bark));
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + between(0, 0.5), k = between(0.5, 0.75);
    const end = V(x + Math.cos(a) * wide * k, high * between(0.62, 0.85), z + Math.sin(a) * wide * k);
    group.add(branch(V(x, high * between(0.38, 0.6), z), end, wide * 0.055, 0.03, bark));
    if (leaves) group.add(foliage(end.x, end.y, end.z, wide * 0.55, wide * 0.45, 300, 0.2, hue));
  }
  if (leaves) group.add(foliage(x, high * 0.86, z, wide * 0.7, wide * 0.6, 450, 0.2, hue));
  return group;
}

function yard(month, soil, grain) {
  seed = 7;
  const group = new THREE.Group();
  const leaves = month >= 4 && month <= 10, flowers = month >= 5 && month <= 9;

  const shape = new THREE.Shape();
  shape.absarc(0, 0, YARD, 0, Math.PI * 2);
  const hole = new THREE.Path(), rim = [];
  for (let i = 0; i <= 64; i++) {
    const a = i / 64 * Math.PI * 2, k = edge(a);
    rim.push([POND.x + Math.cos(a) * POND.rx * k, POND.z + Math.sin(a) * POND.rz * k]);
  }
  rim.forEach(([x, z], i) => i ? hole.lineTo(x, -z) : hole.moveTo(x, -z));
  shape.holes.push(hole);
  // the same ground as around it, so no edge shows
  const flat = new THREE.ShapeGeometry(shape, 64);
  const uv = flat.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.33, uv.getY(i) / 1.33);
  const ground = new THREE.Mesh(flat, lam(soil, { map: grain }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.012;
  ground.receiveShadow = true;
  group.add(ground);

  const water = new THREE.Mesh(
    new THREE.ShapeGeometry(new THREE.Shape(rim.map(([x, z]) => new THREE.Vector2(x, -z))), 4),
    new THREE.ShaderMaterial({
      transparent: true,
      vertexShader: `varying vec2 p; void main() { p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 p; void main() {
        float w = sin(p.x * 2.3 + sin(p.y * 1.7) * 2.0) * sin(p.y * 5.1 + sin(p.x * 1.3) * 2.5);
        vec3 c = mix(vec3(0.025, 0.07, 0.075), vec3(0.07, 0.16, 0.2), 0.5 + 0.5 * w);
        c += vec3(0.35, 0.45, 0.55) * smoothstep(0.82, 0.99, w);
        gl_FragColor = vec4(c, 0.52 + 0.12 * w); }`,
    }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.005;
  group.add(water);

  const stone = new THREE.DodecahedronGeometry(1, 0);
  group.add(many(stone, lam(0xffffff), 110, (one, colour, i) => {
    const [x, z] = rim[i % 64];
    one.position.set(x + between(-0.25, 0.25), between(-0.03, 0.08), z + between(-0.25, 0.25));
    one.rotation.set(between(0, 3), between(0, 3), 0);
    one.scale.set(between(0.15, 0.42), between(0.1, 0.22), between(0.15, 0.42));
    colour.setHSL(0.09, 0.08, between(0.38, 0.62));
  }));
  const reed = new THREE.ConeGeometry(0.035, 1, 3);
  reed.translate(0, 0.5, 0);
  group.add(many(reed, lam(0xffffff), 220, (one, colour, i) => {
    const [x, z] = rim[[6, 22, 41, 47, 55][i % 5]];
    one.position.set(x + between(-0.55, 0.55), 0, z + between(-0.45, 0.45));
    one.rotation.set(between(-0.18, 0.18), 0, between(-0.18, 0.18));
    one.scale.set(1, between(0.6, 1.5), 1);
    colour.setHSL(leaves ? between(0.19, 0.27) : between(0.11, 0.14), 0.4, between(0.28, 0.45));
  }));
  if (leaves) {
    const lily = new THREE.CircleGeometry(1, 14, 0.4, Math.PI * 2 - 0.5);
    lily.rotateX(-Math.PI / 2);
    group.add(many(lily, lam(0xffffff), 22, (one, colour) => {
      let x, z;
      do { x = POND.x + between(-5, 5); z = POND.z + between(-3, 3); } while (!inPond(x, z, 0.8));
      one.position.set(x, 0.02, z);
      one.rotation.set(0, between(0, 6.3), 0);
      one.scale.setScalar(between(0.18, 0.34));
      colour.setHSL(0.27, 0.45, between(0.25, 0.4));
    }));
  }

  const blade = new THREE.ConeGeometry(0.045, 0.3, 3);
  blade.translate(0, 0.15, 0);
  const at = spots(7000, YARD);
  group.add(many(blade, lam(0xffffff), at.length, (one, colour, i) => {
    one.position.set(at[i][0], 0, at[i][1]);
    one.rotation.set(between(-0.35, 0.35), between(0, 6.3), between(-0.35, 0.35));
    one.scale.set(1, between(0.5, 1.4) * (leaves ? 1 : 0.55), 1);
    colour.setHSL(leaves ? between(0.2, 0.27) : between(0.15, 0.2), between(0.3, 0.45), leaves ? between(0.28, 0.44) : between(0.22, 0.32));
  }));
  if (flowers) {
    const patches = spots(26, 16), tints = [[0, 0, 0.93], [0.13, 0.85, 0.58], [0.93, 0.5, 0.7], [0.72, 0.35, 0.62]];
    group.add(many(new THREE.IcosahedronGeometry(0.075, 0), lam(0xffffff), 520, (one, colour, i) => {
      const [x, z] = patches[i % 26];
      let a, b;
      do { a = x + between(-0.8, 0.8); b = z + between(-0.8, 0.8); } while (!free(a, b));
      one.position.set(a, between(0.17, 0.34), b);
      one.scale.set(1, 0.6, 1);
      colour.setHSL(...tints[i % 26 % 4]);
    }));
  }
  group.add(many(stone, lam(0xffffff), 2000, (one, colour, i) => {
    const p = walkway.getPoint(i / 2000);
    one.position.set(p.x + between(-0.7, 0.7), 0.01, p.z + between(-0.25, 0.25));
    one.rotation.set(0, between(0, 6.3), 0);
    one.scale.set(between(0.06, 0.15), 0.04, between(0.06, 0.15));
    colour.setHSL(0.09, 0.14, between(0.34, 0.5));
  }));

  for (const [x, z, s] of [[5.2, 4.3, 0.8], [-8.6, 4.2, 0.9], [-9.8, -2.6, 1.1], [6.4, -3.2, 1], [-17, 1.5, 1.1]]) {
    const hue = between(0.24, 0.3);
    if (leaves) group.add(foliage(x, s * 0.65, z, s, s * 0.72, 380, 0.16, hue));
    else for (let i = 0; i < 9; i++) {
      const a = i * 2.4, end = new THREE.Vector3(x + Math.cos(a) * s * between(0.3, 0.9), s * between(0.8, 1.5),
                                                  z + Math.sin(a) * s * between(0.3, 0.9));
      group.add(branch(new THREE.Vector3(x, 0, z), end, 0.04, 0.008, 0x5a4634));
    }
  }
  group.add(tree(13.5, -4, 10.5, 3.6, 0.25, leaves), tree(-19, 5, 7, 2.2, 0.2, leaves),
            tree(10, -19, 11, 4, 0.29, leaves), tree(15, 11, 8, 2.7, 0.22, leaves));
  return group;
}

// ---------- the privy ----------

function planks(heart) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 192;
  const g = c.getContext("2d");
  for (let x = 0; x < 128; x += 16) {
    const v = Math.round(62 + chance() * 34);
    g.fillStyle = `rgb(${v + 28},${v + 4},${v - 18})`;
    g.fillRect(x, 0, 16, 192);
    g.fillStyle = "#2a1d14";
    g.fillRect(x, 0, 1.5, 192);
    for (let i = 0; i < 5; i++) g.fillRect(x + 3 + chance() * 10, chance() * 180, 1, 8 + chance() * 20);
  }
  if (heart) {
    g.fillStyle = "#14100e";
    g.beginPath();
    g.moveTo(64, 62);
    g.bezierCurveTo(40, 44, 46, 22, 64, 36);
    g.bezierCurveTo(82, 22, 88, 44, 64, 62);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function privy() {
  seed = 9;
  const group = new THREE.Group(), wood = lam(0xffffff, { map: planks(false) }), dark = lam(0x2c2019);
  const box = (w, h, d, m, x, y, z) => {
    const made = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    made.position.set(x, y, z);
    made.castShadow = made.receiveShadow = true;
    group.add(made);
    return made;
  };
  box(1.8, 0.18, 1.8, lam(0x8b867d), 0, 0.09, 0);
  box(1.5, 2.2, 1.5, wood, 0, 1.28, 0);
  box(0.92, 1.85, 0.06, lam(0xffffff, { map: planks(true) }), 0, 1.12, 0.77);
  for (const y of [0.55, 1.75]) box(0.8, 0.07, 0.03, dark, -0.04, y, 0.81);
  box(0.07, 0.16, 0.06, dark, 0.3, 1.15, 0.82);
  for (const x of [-0.76, 0.76]) for (const z of [-0.76, 0.76]) box(0.12, 2.2, 0.12, dark, x, 1.28, z);
  for (const side of [-1, 1]) box(1.18, 0.1, 2.05, dark, side * 0.47, 2.68, 0).rotation.z = -side * 0.62;
  const tri = new THREE.Shape([new THREE.Vector2(-0.75, 0), new THREE.Vector2(0.75, 0), new THREE.Vector2(0, 0.55)]);
  for (const z of [0.74, -0.74]) {
    const end = new THREE.Mesh(new THREE.ShapeGeometry(tri), lam(0x5a3f2a, { side: THREE.DoubleSide }));
    end.position.set(0, 2.38, z);
    group.add(end);
  }
  group.position.set(PRIVY.x, 0, PRIVY.z);
  group.rotation.y = 4.0;
  return group;
}

// ---------- lit windows, lanterns and the fire ----------

function glow(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner);
  r.addColorStop(1, outer);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function sprite(map, x, y, z, w, h, opacity, additive = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity, depthWrite: false,
    fog: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.position.set(x, y, z);
  s.scale.set(w, h, 1);
  return s;
}
function pane() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 96;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 70, 4, 32, 60, 62);
  r.addColorStop(0, "#ffe9a6");
  r.addColorStop(0.55, "#ffab3c");
  r.addColorStop(1, "#8a3a0c");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 96);
  g.fillStyle = "#2a1a10";
  g.fillRect(30, 0, 4, 96);
  g.fillRect(0, 44, 64, 4);
  g.fillRect(0, 68, 64, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fire() {
  const group = new THREE.Group();
  const halo = glow("rgba(255,170,70,.75)", "rgba(255,120,30,0)");
  const halos = [], lights = [], flames = [];
  const window_ = unlit(0xffffff, { map: pane(), fog: false }), lamp = unlit(0xffd27a, { fog: false });
  const shine = (x, y, z, w, h, opacity) => {
    const s = sprite(halo, x, y, z, w, h, opacity);
    halos.push([s.material, opacity]);
    group.add(s);
  };
  const light = (x, y, z, power, reach) => {  // few of them, each costs
    const made = new THREE.PointLight(0xff9a3c, power, reach, 1.6);
    made.position.set(x, y, z);
    group.add(made);
    lights.push([made, power]);
  };
  // windows: middle x, sill y, z, width, height, turned towards the wing end
  for (const [x, y, z, w, h, end] of [[1, 6.5, 3.43, 0.6, 1.4], [0.55, 2.9, 3.43, 0.34, 1.6],
    [1.25, 2.9, 3.43, 0.34, 1.6], [-5.8, 1.9, 3.43, 0.55, 1.6], [-5.58, 5.25, 3.61, 0.66, 0.58],
    [-7.81, 5.2, 1.32, 1.05, 0.92, true], [-4.03, 9.1, 1.7, 0.52, 0.86, true]]) {
    const made = new THREE.Mesh(new THREE.PlaneGeometry(w, h), window_);
    made.position.set(x, y + h / 2, z);
    if (end) made.rotation.y = -Math.PI / 2;
    group.add(made);
    shine(end ? x - 0.35 : x, y + h / 2, end ? z : z + 0.35, w + 1.3, h + 1.1, 0.5);
  }
  light(0.9, 4.8, 4.6, 14, 11);
  light(-6.2, 3.5, 4.4, 9, 9);
  light(-8.8, 5.7, 1.3, 7, 8);

  const iron = lam(0x1c1a1a);
  for (const [x, z] of [[6.6, 9.2], [-2.4, -4.9], [-6.8, 4.6]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.2, 8), iron);
    post.position.set(x, 1.1, z);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.26), lamp);
    glass.position.set(x, 2.38, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.22, 4), iron);
    cap.position.set(x, 2.68, z);
    cap.rotation.y = Math.PI / 4;
    group.add(post, glass, cap);
    shine(x, 2.38, z, 2.4, 2.4, 0.8);
  }
  light(-2.4, 2.4, -5.3, 13, 11);  // by the door

  const [fx, fz] = [-1.8, 9.2];
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.35, 10, 1, true),
                              lam(0x1c1a1a, { side: THREE.DoubleSide }));
  bowl.position.set(fx, 0.65, fz);
  group.add(bowl);
  for (const a of [0, 2.1, 4.2]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6), iron);
    leg.position.set(fx + Math.cos(a) * 0.24, 0.32, fz + Math.sin(a) * 0.24);
    leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    group.add(leg);
  }
  const flame = glow("rgba(255,244,190,1)", "rgba(255,90,10,0)");
  for (const [dx, dy, w, h] of [[0, 1.05, 0.8, 1.25], [-0.17, 0.93, 0.5, 0.8], [0.18, 0.98, 0.45, 0.9]]) {
    const s = sprite(flame, fx + dx, dy, fz, w, h, 0.95);
    flames.push([s, w, h]);
    group.add(s);
  }
  shine(fx, 1, fz, 4, 3.4, 0.7);
  light(fx, 1.5, fz, 20, 12);

  const dayGlass = new THREE.Color(0x8a7a6c), dayLamp = new THREE.Color(0x75664c);
  return {
    group,
    // night 0 in the day, 1 in the night; time in milliseconds
    burn(night, time) {
      for (const [material, full] of halos) material.opacity = full * (0.18 + 0.82 * night);
      for (const [made, full] of lights) made.intensity = full * (0.15 + 0.85 * night);
      window_.color.copy(dayGlass).lerp(new THREE.Color(0xffffff), night);
      lamp.color.copy(dayLamp).lerp(new THREE.Color(0xffd27a), night);
      flames.forEach(([s, w, h], i) => {
        const k = 1 + 0.09 * Math.sin(time / 90 + i * 2) + 0.05 * Math.sin(time / 37 + i);
        s.scale.set(w, h * k, 1);
      });
    },
  };
}

function mist() {
  seed = 11;
  const soft = glow("rgba(176,186,190,.55)", "rgba(176,186,190,0)"), group = new THREE.Group();
  for (let i = 0; i < 40; i++) {
    const x = between(-22, 22), z = between(-22, 22);
    group.add(sprite(soft, x, between(0.25, 0.9), z, between(6, 14), between(1.2, 2.8), 0.17, false));
  }
  return group;
}

// All of it. `month` decides what is green, `soil` and `grain` are the ground's.
export function home(month, soil, grain) {
  const group = new THREE.Group();
  const house = dekanhuset(), land = yard(month, soil, grain), hut = privy(), lit = fire();
  group.add(house, land, hut, lit.group, mist());
  // what the pond mirrors: the same things upside down under the ground
  const under = new THREE.Group();
  under.add(house.clone(), lit.group.clone(), ...land.children.filter(c => c.isGroup).map(c => c.clone()));
  under.scale.y = -1;
  under.position.y = -0.08;
  const spare = [];
  under.traverse(o => { if (o.isLight) spare.push(o); });
  spare.forEach(o => o.removeFromParent());
  group.add(under);
  group.rotation.y = TURN;
  return { group, solid: [house, hut], burn: lit.burn };
}
