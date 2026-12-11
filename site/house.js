// Dekanhuset, the outside. Measurements are judged by eye from photographs, not measured.
// x runs along the house (+x is the stepped gable), z across it (+z is the street side), y is up.
// Metres. Nothing uses it yet: dekanhuset() returns a group to put in the world.
import * as THREE from "./vendor/three.min.js";

const L = 4, D = 3.4;            // half the length and half the depth of the tower
const EAVE = 9, RIDGE = 13.6;    // where the tower's roof starts and ends
const A = -7.6;                  // outer end of the lower wing (it joins the tower at -L)
const FLOOR = 4.4, LOW = 6.7, HIGH = 8.7;  // wing: brick up to FLOOR, timber up to LOW..HIGH

let seed = 3;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = list => list[Math.floor(chance() * list.length)];
const PX = 64;                   // texture dots per metre

function canvasOf(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * PX);
  c.height = Math.ceil(h * PX);
  return [c, c.getContext("2d")];
}
function material(c) {
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
}
const plain = color => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
const wood = plain(0x4a3a2e), pale = plain(0x8a7058), beam = plain(0x2a2422), stone = plain(0x9b958c);

function bricks(g, w, h) {
  g.fillStyle = "#b9a999";
  g.fillRect(0, 0, w * PX, h * PX);
  const bw = 0.28, bh = 0.095;
  for (let row = 0; row * bh < h; row++) {
    for (let x = -(row % 2) * bw / 2; x < w; x += bw) {
      g.fillStyle = pick(["#9c4a35", "#a8553b", "#8d4231", "#b0634a", "#7c3a30", "#a05a45"]);
      g.fillRect(x * PX + 1, row * bh * PX + 1, bw * PX - 2, bh * PX - 1.5);
    }
  }
}
// patches of field stone, each [x, y-from-ground, radius-x, radius-y] in metres
function stones(g, h, patches) {
  for (const [cx, cy, rx, ry] of patches) {
    for (let i = 0; i < rx * ry * 22; i++) {
      const a = chance() * 6.283, r = Math.sqrt(chance());
      const x = (cx + Math.cos(a) * r * rx) * PX, y = (h - cy - Math.sin(a) * r * ry) * PX;
      const size = (0.09 + chance() * 0.13) * PX;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const t = k / 7 * 6.283, s = size * (0.75 + chance() * 0.4);
        g.lineTo(x + Math.cos(t) * s * 1.2, y + Math.sin(t) * s * 0.85);
      }
      g.closePath();
      g.fillStyle = pick(["#8f8a82", "#a8a198", "#b5a68c", "#7d7872", "#9a8871", "#a69a8c"]);
      g.fill();
      g.strokeStyle = "#c4b8a8";
      g.lineWidth = 2;
      g.stroke();
    }
  }
}
// a round-headed opening: x is its middle, y its sill, both in metres from the lower left
function opening(g, h, x, y, w, tall, fill = "#1c1a1c", ring = true) {
  const r = w / 2 * PX, cx = x * PX, base = (h - y) * PX, spring = (h - y - tall + w / 2) * PX;
  const shape = extra => {
    g.beginPath();
    g.moveTo(cx - r - extra, base);
    g.lineTo(cx - r - extra, spring);
    g.arc(cx, spring, r + extra, Math.PI, 0);
    g.lineTo(cx + r + extra, base);
    g.closePath();
  };
  if (ring) { shape(0.17 * PX); g.fillStyle = "#8a3d2e"; g.fill(); g.strokeStyle = "#cbbcaa"; g.lineWidth = 2; g.stroke(); }
  shape(0);
  g.fillStyle = fill;
  g.fill();
}
function square(g, h, x, y, w, tall) {
  g.fillStyle = "#1c1a1c";
  g.fillRect((x - w / 2) * PX, (h - y - tall) * PX, w * PX, tall * PX);
}
function leaded(g, h, x, y, w, tall) {
  square(g, h, x, y, w, tall);
  g.strokeStyle = "#8d8a86";
  g.lineWidth = 2;
  g.strokeRect((x - w / 2) * PX, (h - y - tall) * PX, w * PX, tall * PX);
  for (let i = 1; i < 4; i++) {
    g.beginPath();
    g.moveTo((x - w / 2 + w * i / 4) * PX, (h - y - tall) * PX);
    g.lineTo((x - w / 2 + w * i / 4) * PX, (h - y) * PX);
    g.stroke();
  }
}

// A flat wall from its outline [[u, v]...]; origin and the direction of u place it in the world.
function wall(group, outline, origin, along, paint) {
  const w = Math.max(...outline.map(p => p[0])), h = Math.max(...outline.map(p => p[1]));
  const [c, g] = canvasOf(w, h);
  paint(g, w, h);
  const shape = new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v)));
  const geometry = new THREE.ShapeGeometry(shape);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w, uv.getY(i) / h);
  const made = new THREE.Mesh(geometry, material(c));
  made.position.set(...origin);
  made.rotation.y = Math.atan2(-along[1], along[0]);  // along = [x, z]
  made.castShadow = made.receiveShadow = true;
  group.add(made);
}

function box(group, w, h, d, mat, x, y, z) {
  const made = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  made.position.set(x, y, z);
  made.castShadow = made.receiveShadow = true;
  group.add(made);
  return made;
}
function bar(group, from, to, thick, mat) {
  const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a);
  const made = box(group, thick, along.length(), thick, mat, 0, 0, 0);
  made.position.copy(a).addScaledVector(along, 0.5);
  made.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
}

function tiles(w, h) {
  const [c, g] = canvasOf(w, h);
  g.fillStyle = "#6e2f22";
  g.fillRect(0, 0, c.width, c.height);
  for (let row = 0; row * 0.22 < h; row++) {
    for (let x = 0; x < w; x += 0.19) {
      g.fillStyle = pick(["#a84a2e", "#97402a", "#b35636", "#8a3b29", "#9d5033"]);
      g.beginPath();
      g.roundRect(x * PX + 1, row * 0.22 * PX, 0.19 * PX - 2, 0.22 * PX - 2, [0, 0, 5, 5]);
      g.fill();
    }
  }
  return material(c);
}
// a roof plane from four corners: low left, low right, high right, high left
function slope(group, corners) {
  const [a, b, c, d] = corners.map(p => new THREE.Vector3(...p));
  const mat = tiles(a.distanceTo(b), a.distanceTo(d));
  const geometry = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geometry.computeVertexNormals();
  const made = new THREE.Mesh(geometry, mat);
  made.castShadow = made.receiveShadow = true;
  group.add(made);
}

// Timber framing painted on brick: posts, rails, and herringbone in the panels.
function framing(g, w, h, from, top, rails, step = 0.9) {
  const Y = v => (h - v) * PX;
  g.strokeStyle = "#d3a58c";
  g.lineWidth = 2;
  let flip = 0;
  for (let r = 0; r + 1 < rails.length; r++) {
    for (let x = 0; x < w; x += step) {
      const lean = (flip++ % 2 ? 1 : -1) * 0.45;
      g.save();
      g.beginPath();
      g.rect(x * PX, Y(rails[r + 1]), step * PX, (rails[r + 1] - rails[r]) * PX);
      g.clip();
      for (let k = -1; k < 2; k += 0.17) {
        g.beginPath();
        g.moveTo((x + k) * PX, Y(rails[r]));
        g.lineTo((x + k + lean) * PX, Y(rails[r + 1]));
        g.stroke();
      }
      g.restore();
    }
  }
  g.fillStyle = "#262020";
  for (const v of rails) g.fillRect(0, Y(v) - 0.09 * PX, w * PX, 0.18 * PX);
  for (let x = 0; x < w + 0.01; x += step) g.fillRect(x * PX - 0.08 * PX, Y(top), 0.16 * PX, (top - from) * PX);
}

export function dekanhuset() {
  seed = 3;
  const house = new THREE.Group();
  const long = 2 * L, deep = 2 * D, wing = -L - A;
  const gable = [[0, 0], [deep, 0], [deep, EAVE], [D, RIDGE], [0, EAVE]];

  // ---- tower, street side ----
  wall(house, [[0, 0], [long, 0], [long, EAVE], [0, EAVE]], [-L, 0, D], [1, 0], (g, w, h) => {
    bricks(g, w, h);
    stones(g, h, [[5.4, 5.6, 1.7, 2], [6.8, 2.5, 1.4, 2.6], [4.2, 3.4, 1.6, 0.8], [6.2, 0.7, 2, 0.7], [1.2, 0.4, 1.4, 0.4]]);
    opening(g, h, 5, 6.5, 0.7, 1.5);
    opening(g, h, 4.55, 2.9, 0.36, 1.7);
    opening(g, h, 5.25, 2.9, 0.36, 1.7);
    g.fillStyle = "#8c8a86";
    g.fillRect(1 * PX, (h - 4.75) * PX, 1.9 * PX, 0.5 * PX);
    square(g, h, 2.2, 8.2, 0.28, 0.3);
    square(g, h, 6.4, 8.2, 0.28, 0.3);
  });
  // ---- tower, stepped gable (+x) ----
  wall(house, gable, [L, 0, D], [0, -1], (g, w, h) => {
    bricks(g, w, h);
    stones(g, h, [[2, 5, 1.7, 3], [3.6, 2, 2.4, 1.8], [5, 6.5, 1, 1.4], [1, 1, 1, 1]]);
    opening(g, h, 3.4, 7.2, 0.6, 1.5);
    opening(g, h, 3.05, 3.2, 0.34, 1.7);
    opening(g, h, 3.75, 3.2, 0.34, 1.7);
    square(g, h, 2.2, 10, 0.25, 0.3);
    square(g, h, 4.6, 10, 0.25, 0.3);
    square(g, h, 3.4, 11.4, 0.25, 0.4);
  });
  const STEPS = 7;
  for (const side of [-1, 1]) {
    for (let i = 0; i < STEPS; i++) {
      const z = side * D * (1 - (i + 0.5) / STEPS), top = EAVE + (RIDGE - EAVE) * (i + 1) / STEPS + 0.25;
      const high = (RIDGE - EAVE) / STEPS + 0.35;
      const [c, g] = canvasOf(D / STEPS, high);
      bricks(g, D / STEPS, high);
      box(house, 0.45, high, D / STEPS, material(c), L - 0.18, top - high / 2, z);
      box(house, 0.58, 0.14, D / STEPS + 0.08, plain(0x7a3a2c), L - 0.18, top + 0.07, z);
    }
  }
  // ---- tower, back side with the entrance ----
  wall(house, [[0, 0], [long, 0], [long, EAVE], [0, EAVE]], [L, 0, -D], [-1, 0], (g, w, h) => {
    bricks(g, w, h);
    stones(g, h, [[0.8, 3, 1, 3], [1.3, 6, 1, 1.6], [7, 1.5, 1.2, 1.6]]);
    leaded(g, h, 1.1, 5.9, 0.6, 1.4);
    square(g, h, 2.2, 8.3, 0.32, 0.35);
    square(g, h, 5.6, 8.3, 0.32, 0.35);
  });
  // ---- tower, towards the wing (+ timbered gable above) ----
  wall(house, gable, [-L, 0, -D], [0, 1], (g, w, h) => {
    bricks(g, w, h);
    g.save();
    g.beginPath();
    g.moveTo(0, (h - 7) * PX);
    g.lineTo(0, (h - EAVE) * PX);
    g.lineTo(D * PX, 0);
    g.lineTo(w * PX, (h - EAVE) * PX);
    g.lineTo(w * PX, (h - 7) * PX);
    g.clip();
    framing(g, w, h, 7, h, [8.9, 10.3, 11.7, 12.8], 0.85);
    g.restore();
    leaded(g, h, 5.1, 9.1, 0.55, 0.9);
  });
  for (const side of [-1, 1]) bar(house, [-L - 0.12, EAVE, side * (D + 0.1)], [-L - 0.12, RIDGE + 0.08, 0], 0.22, beam);

  // ---- tower roof ----
  const out = 0.25, low = EAVE - 0.3;
  slope(house, [[-L - 0.2, low, D + out], [L - 0.35, low, D + out], [L - 0.35, RIDGE, 0], [-L - 0.2, RIDGE, 0]]);
  slope(house, [[L - 0.35, low, -D - out], [-L - 0.2, low, -D - out], [-L - 0.2, RIDGE, 0], [L - 0.35, RIDGE, 0]]);
  bar(house, [-L - 0.2, RIDGE + 0.03, 0], [L - 0.35, RIDGE + 0.03, 0], 0.18, plain(0x7a3022));

  // ---- the wing: brick below, timber above, one sloping roof ----
  const arch = (x, y) => (g, w, h) => { bricks(g, w, h); stones(g, h, [[x, y, 0.9, 0.6]]); };
  wall(house, [[0, 0], [wing, 0], [wing, FLOOR], [0, FLOOR]], [A, 0, D], [1, 0], (g, w, h) => {
    arch(2.8, 0.7)(g, w, h);
    opening(g, h, 1.8, 1.9, 0.6, 1.8);
    opening(g, h, 3.1, 0.1, 0.9, 1);
  });
  wall(house, [[0, 0], [deep, 0], [deep, FLOOR], [0, FLOOR]], [A, 0, -D], [0, 1], arch(1.5, 1));
  wall(house, [[0, 0], [wing, 0], [wing, FLOOR], [0, FLOOR]], [-L, 0, -D], [-1, 0], (g, w, h) => {
    arch(2.5, 0.5)(g, w, h);
    opening(g, h, 1.6, 1.7, 0.9, 1.9, "#9a4b39");
    square(g, h, 2.6, 0.7, 0.12, 0.45);
  });
  const J = 0.18;  // the timbered storey juts out over the brick
  const timber = (windows, top) => (g, w, h) => {
    bricks(g, w, h);
    framing(g, w, h, 0, h, [0.09, 1.15, top - 0.1], 0.9);
    for (const [x, y, ww, hh] of windows) leaded(g, h, x, y, ww, hh);
  };
  const rise = HIGH - LOW, tall = LOW - FLOOR;
  wall(house, [[0, 0], [wing + J, 0], [wing + J, tall + rise], [0, tall]], [A - J, FLOOR, D + J], [1, 0],
       timber([[2.2, 0.85, 0.7, 0.6]], tall));
  wall(house, [[0, 0], [wing + J, 0], [wing + J, tall], [0, tall + rise]], [-L, FLOOR, -D - J], [-1, 0], (g, w, h) => {
    bricks(g, w, h);
    square(g, h, 1.8, 0.35, 0.9, 1.85);
  });
  wall(house, [[0, 0], [deep + 2 * J, 0], [deep + 2 * J, tall], [0, tall]], [A - J, FLOOR, -D - J], [0, 1],
       timber([[4.9, 0.8, 1.1, 0.95]], tall));
  box(house, wing + J, 0.18, deep + 2 * J, beam, (A - J - L) / 2, FLOOR, 0);
  for (let z = -D + 0.3; z < D; z += 0.9) box(house, 0.55, 0.2, 0.2, wood, A - 0.05, FLOOR - 0.18, z);
  for (let x = A + 0.3; x < -L; x += 0.9) box(house, 0.2, 0.2, 0.55, wood, x, FLOOR - 0.18, D);
  const e = A - 0.55;
  slope(house, [[e, LOW - 0.15, -D - 0.45], [e, LOW - 0.15, D + 0.45], [-L, HIGH + 0.12, D + 0.45], [-L, HIGH + 0.12, -D - 0.45]]);
  for (const z of [D + 0.46, -D - 0.46]) bar(house, [e, LOW - 0.2, z], [-L, HIGH + 0.08, z], 0.2, beam);

  // ---- the entrance porch ----
  const px0 = -1.5, px1 = 1.5, pz = -D - 1.1, ph = 7.1, pr = 7.9;
  wall(house, [[0, 0], [3, 0], [3, ph], [0, ph]], [px1, 0, pz], [-1, 0], (g, w, h) => {
    bricks(g, w, h);
    opening(g, h, 1.5, 2.75, 1.9, 0.01, "#8a3d2e");
    opening(g, h, 1.5, 0.95, 1.25, 2.5);
    for (const [x, y, r] of [[1.5, 5.85, 0.3], [2.45, 5.9, 0.18]]) {
      g.beginPath(); g.arc(x * PX, (h - y) * PX, (r + 0.17) * PX, 0, 6.283); g.fillStyle = "#c07a62"; g.fill();
      g.beginPath(); g.arc(x * PX, (h - y) * PX, r * PX, 0, 6.283); g.fillStyle = r > 0.2 ? "#1c1a1c" : "#9c4a35"; g.fill();
    }
  });
  for (const [x, along, from] of [[px0, [0, 1], pz], [px1, [0, -1], -D]]) {
    wall(house, [[0, 0], [1.1, 0], [1.1, along[1] > 0 ? pr : ph], [0, along[1] > 0 ? ph : pr]], [x, 0, from], along, bricks);
  }
  slope(house, [[px1 + 0.15, ph - 0.1, pz - 0.25], [px0 - 0.15, ph - 0.1, pz - 0.25], [px0 - 0.15, pr + 0.05, -D], [px1 + 0.15, pr + 0.05, -D]]);
  for (let i = 0; i < 5; i++) box(house, 1.5, 0.19, (5 - i) * 0.3, stone, 0, 0.095 + i * 0.19, pz - (5 - i) * 0.15);
  box(house, 1.1, 0.28, 0.45, stone, 2.2, 4.35, -D - 0.22);      // the stone ledge beside the porch
  box(house, 0.55, 0.55, 0.35, stone, 2.2, 3.95, -D - 0.17);

  // ---- gallery along the back of the wing and round its end, and the stair ----
  const deck = FLOOR, gz = -D - 1.25, gx = A - 1.25;
  box(house, -1.5 - gx, 0.16, 1.25, wood, (gx - 1.5) / 2, deck, -D - 0.62);
  box(house, 1.25, 0.16, 1.7, wood, A - 0.62, deck, -D + 0.85);
  function rail(from, to) {
    const [x0, y0, z0] = from, [x1, y1, z1] = to;
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.65));
    const at = (i, up) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n + up, z0 + (z1 - z0) * i / n];
    for (let i = 0; i <= n; i++) bar(house, at(i, 0), at(i, 1.1), 0.12, wood);
    for (let i = 0; i < n; i++) {
      bar(house, at(i, 0.15), at(i + 0.5, 0.95), 0.07, pale);
      bar(house, at(i + 0.5, 0.95), at(i + 1, 0.15), 0.07, pale);
    }
    bar(house, at(0, 1.1), at(n, 1.1), 0.13, wood);
    bar(house, at(0, 0.12), at(n, 0.12), 0.11, wood);
  }
  rail([-1.5, deck, gz], [gx, deck, gz]);
  rail([gx, deck, gz], [gx, deck, -D + 0.3]);
  for (let x = -1.9; x > A; x -= 1.1) {
    box(house, 0.18, 0.2, 1.3, wood, x, deck - 0.18, -D - 0.62);
    bar(house, [x, deck - 1.2, -D], [x, deck - 0.2, -D - 0.95], 0.14, wood);
  }
  for (const x of [-4.4, -6.6, A - 1.15]) bar(house, [x, deck, gz + 0.08], [x, LOW - 0.35, gz + 0.08], 0.16, wood);
  const top = -D + 1.7, bottom = D + 0.3, treads = 20;
  for (let i = 0; i < treads; i++) {
    const t = (i + 0.5) / treads;
    box(house, 1.15, 0.09, 0.34, wood, A - 0.65, deck * (1 - t), top + (bottom - top) * t);
  }
  for (const x of [A - 0.08, gx + 0.05]) bar(house, [x, deck - 0.2, top], [x, 0.05, bottom], 0.22, wood);
  rail([gx + 0.05, deck, top], [gx + 0.05, 0.1, bottom]);
  return house;
}
