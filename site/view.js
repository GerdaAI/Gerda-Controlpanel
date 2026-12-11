// Draws the still picture and the clips from Gerda-Server. One unit is one metre.
// Most of it is the same drawing code as in her own 3D view (Gerda-Server, web/gerda.js).
import * as THREE from "./vendor/three.min.js";
import { home as newHome, POND, YARD } from "./home.js";
import { sky, screen } from "./look.js";

const COLOURS = {
  skin: 0xd9a583, hair: 0x3b2418, cloth: 0xb3a99a, wrap: 0x9d9384,
  eye: 0x2a1c18, lip: 0xa8625a, ground: 0x768052, tuft: 0x6a7a45,
};

// ---------- materials ----------

function speckled(colour, amount, repeat, weave = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#" + colour.toString(16).padStart(6, "0");
  pen.fillRect(0, 0, 64, 64);
  let seed = colour;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    pen.fillStyle = `rgba(${chance() < 0.5 ? "0,0,0" : "255,255,255"},${chance() * amount})`;
    const x = chance() * 64, y = chance() * 64;
    if (weave) pen.fillRect(x, y, i % 2 ? 9 : 1.5, i % 2 ? 1.5 : 9);
    else pen.fillRect(x, y, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  return new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
}

const plain = colour => new THREE.MeshLambertMaterial({ color: colour });
const skin = plain(COLOURS.skin);
const cloth = speckled(COLOURS.cloth, 0.35, [5, 4], true);
const wrap = speckled(COLOURS.wrap, 0.35, [2, 1], true);
const hair = speckled(COLOURS.hair, 0.5, [6, 4]);

// ---------- shapes ----------

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const made = new THREE.Mesh(geometry, material);
  made.position.set(x, y, z);
  made.castShadow = true;
  parent.add(made);
  return made;
}

function ball(radius, material, parent, x, y, z, sx = 1, sy = 1, sz = 1) {
  const made = mesh(new THREE.SphereGeometry(radius, 28, 20), material, parent, x, y, z);
  made.scale.set(sx, sy, sz);
  return made;
}

// A limb from one point to another, round at both ends.
function limb(from, to, r1, r2, material, parent) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const along = b.clone().sub(a);
  const made = mesh(new THREE.CylinderGeometry(r2, r1, along.length(), 24, 1, true), material, parent);
  made.position.copy(a).add(b).multiplyScalar(0.5);
  made.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
  ball(r1, material, parent, ...from);
  ball(r2, material, parent, ...to);
}

// A body shape from rings of [height, half width, half depth], low to high.
// `top` may cut it off at a different height in each direction.
function rings(list, material, parent, top = () => Infinity) {
  const around = 64, levels = 60;
  const low = list[0][0], high = list[list.length - 1][0];
  const size = y => {
    let i = 1;
    while (i < list.length - 1 && list[i][0] < y) i++;
    const [y0, w0, d0] = list[i - 1], [y1, w1, d1] = list[i];
    const part = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
    return [w0 + (w1 - w0) * part, d0 + (d1 - d0) * part];
  };
  const points = [], uvs = [], faces = [];
  for (let level = 0; level <= levels; level++) {
    for (let step = 0; step <= around; step++) {
      const angle = step / around * Math.PI * 2;
      const y = Math.min(low + (high - low) * level / levels, top(angle));
      const [width, depth] = size(y);
      points.push(Math.cos(angle) * width, y, Math.sin(angle) * depth);
      uvs.push(step / around, y);
    }
  }
  for (let level = 0; level < levels; level++) {
    for (let step = 0; step < around; step++) {
      const a = level * (around + 1) + step, b = a + around + 1;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return mesh(geometry, material, parent);
}

// ---------- Gerda, about 2 metres ----------

function gerda() {
  const she = new THREE.Group();

  rings([[0.92, 0.15, 0.10], [1.04, 0.19, 0.125], [1.20, 0.135, 0.095], [1.38, 0.165, 0.115],
         [1.50, 0.19, 0.12], [1.60, 0.20, 0.095], [1.66, 0.07, 0.06]], skin, she);

  // the cloth: over one shoulder, down to the thighs
  rings([[0.70, 0.235, 0.15], [0.95, 0.21, 0.15], [1.05, 0.208, 0.143], [1.20, 0.152, 0.112],
         [1.38, 0.182, 0.138], [1.50, 0.207, 0.143], [1.60, 0.217, 0.115], [1.67, 0.13, 0.085]],
        cloth, she, angle => 1.52 + 0.14 * Math.cos(angle));

  // a part that turns around a joint, built with the places it has when standing
  const joint = (parent, at, parentAt = [0, 0, 0]) => {
    const turning = new THREE.Group(), built = new THREE.Group();
    turning.position.set(at[0] - parentAt[0], at[1] - parentAt[1], at[2] - parentAt[2]);
    built.position.set(-at[0], -at[1], -at[2]);
    turning.add(built);
    parent.add(turning);
    return { turning, built };
  };
  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    const hip = [side * 0.095, 0.98, 0], knee = [side * 0.11, 0.53, 0.005];
    const thigh = joint(she, hip);
    const shin = joint(thigh.built, knee);
    limb(hip, knee, 0.093, 0.058, skin, thigh.built);
    limb(knee, [side * 0.118, 0.10, -0.01], 0.062, 0.038, skin, shin.built);
    legs.push({ hip: thigh.turning, knee: shin.turning, side });

    const arm = joint(she, [side * 0.215, 1.57, 0]);
    limb([side * 0.215, 1.57, 0], [side * 0.285, 1.23, -0.015], 0.058, 0.040, skin, arm.built);
    limb([side * 0.285, 1.23, -0.015], [side * 0.325, 0.92, 0.03], 0.040, 0.027, skin, arm.built);
    ball(0.045, skin, arm.built, side * 0.332, 0.855, 0.037, 0.62, 1.35, 0.85);
    ball(0.016, skin, arm.built, side * 0.315, 0.875, 0.07, 1, 1.9, 1);
    arms.push({ shoulder: arm.turning, side });

    // cloth wound around the feet
    const foot = shin.built;
    limb([side * 0.118, 0.055, -0.035], [side * 0.128, 0.047, 0.13], 0.054, 0.046, wrap, foot);
    limb([side * 0.118, 0.07, -0.012], [side * 0.116, 0.24, -0.008], 0.050, 0.047, wrap, foot);
    for (const [height, radius] of [[0.12, 0.051], [0.17, 0.050], [0.22, 0.049]]) {
      const band = mesh(new THREE.TorusGeometry(radius, 0.008, 8, 28), cloth, foot, side * 0.117, height, -0.009);
      band.rotation.x = Math.PI / 2 + side * 0.18;
    }
  }

  // neck and head
  limb([0, 1.62, -0.005], [0, 1.77, 0], 0.056, 0.050, skin, she);
  const head = new THREE.Group();
  head.position.set(0, 1.85, 0.005);
  she.add(head);
  ball(0.12, skin, head, 0, 0, 0, 0.93, 1.16, 1.0);
  // tilted before it is stretched: high over the forehead, low at the neck
  const cap = new THREE.SphereGeometry(0.125, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.46);
  mesh(cap, hair, head).scale.set(0.94, 1.17, 1.01);
  const eye = plain(COLOURS.eye);
  for (const side of [-1, 1]) {
    ball(0.012, eye, head, side * 0.039, 0.008, 0.114, 1.15, 0.8, 0.6);
    const brow = mesh(new THREE.BoxGeometry(0.042, 0.007, 0.008), hair, head, side * 0.041, 0.038, 0.115);
    brow.rotation.z = side * -0.08;
    ball(0.026, skin, head, side * 0.112, -0.005, -0.005, 0.45, 1.1, 0.8);
  }
  ball(0.017, skin, head, 0, -0.028, 0.118, 0.85, 1.4, 1.0);
  ball(0.022, plain(COLOURS.lip), head, 0, -0.068, 0.103, 1.25, 0.34, 0.5);

  return { she, head, legs, arms };
}

// ---------- the place ----------

const scene = new THREE.Scene();

const heavens = sky();
heavens.set(1);
scene.background = heavens.texture;
scene.fog = new THREE.Fog(0xc2cdd0, 9, 30);

const around = new THREE.HemisphereLight(0xdbe8fa, 0x8a7a52, 2.4);
scene.add(around);
const sun = new THREE.DirectionalLight(0xffe2b4, 2.4);
sun.position.set(2.5, 4, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1 });
scene.add(sun);

// under the land, for what has not been drawn yet
const ground = mesh(new THREE.CircleGeometry(150, 64), speckled(COLOURS.ground, 0.25, [225, 225]), scene);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.04;
ground.castShadow = false;
ground.receiveShadow = true;

let seed = 7;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const blade = new THREE.ConeGeometry(0.012, 0.16, 5);
const grass = plain(COLOURS.tuft);
const tufts = [];
for (let tuft = 0; tuft < 220; tuft++) {
  const angle = chance() * Math.PI * 2, away = 0.6 + chance() * 11;
  const clump = new THREE.Group();
  clump.userData = { x: Math.cos(angle) * away, z: Math.sin(angle) * away };
  clump.position.set(clump.userData.x, 0, clump.userData.z);
  for (let i = 0; i < 4; i++) {
    const one = mesh(blade, grass, clump, chance() * 0.12, 0.06, chance() * 0.12);
    one.rotation.set(chance() * 0.6 - 0.3, 0, chance() * 0.6 - 0.3);
    one.castShadow = false;
  }
  tufts.push(clump);
  scene.add(clump);
}

// ---------- her earth cave ----------

const WIDE = 3.2, HIGH = 2.9;   // the dome she lives under
const DOOR = 0.5;               // half the width of the opening, in radians

function rough(angle, up) {
  return 1 + 0.045 * Math.sin(angle * 7 + up * 5) + 0.03 * Math.sin(angle * 13 - up * 11) +
         0.02 * Math.sin(angle * 29 + up * 23);
}

// A point of the wall: angle around (0 is the way out, behind her), up 0..1.
function wall(angle, up) {
  const lift = up * Math.PI / 2, r = rough(angle, up);
  return [Math.sin(angle) * Math.cos(lift) * WIDE * r, Math.sin(lift) * HIGH * r,
          -Math.cos(angle) * Math.cos(lift) * WIDE * r];
}

function cave() {
  const group = new THREE.Group();
  const around = 160, levels = 60;
  const points = [], uvs = [], faces = [];
  for (let level = 0; level <= levels; level++) {
    for (let step = 0; step <= around; step++) {
      const angle = step / around * Math.PI * 2 - Math.PI;
      points.push(...wall(angle, level / levels));
      uvs.push(step / around, level / levels);
    }
  }
  for (let level = 0; level < levels; level++) {
    for (let step = 0; step < around; step++) {
      const angle = (step + 0.5) / around * Math.PI * 2 - Math.PI;
      const up = (level + 0.5) / levels;
      if ((angle / DOOR) ** 2 + (up / 0.52) ** 2 < 1) continue;  // the opening
      const a = level * (around + 1) + step, b = a + around + 1;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const earth = speckled(0x8a6448, 0.45, [14, 6]);
  mesh(geometry, earth, group).castShadow = false;

  const floor = mesh(new THREE.CircleGeometry(WIDE * 1.04, 64), speckled(0x7a5b43, 0.4, [8, 8]), group, 0, 0.006, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.castShadow = false;

  let seed = 11;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stone = plain(0x8b8178), root = plain(0x5a3f2c);
  const rock = new THREE.DodecahedronGeometry(1);
  const put = (angle, up, size, inward = 0.96) => {
    const [x, y, z] = wall(angle, up);
    const one = mesh(rock, stone, group, x * inward, Math.max(size * 0.4, y * inward), z * inward);
    one.scale.set(size, size * (0.6 + chance() * 0.4), size * (0.7 + chance() * 0.5));
    one.rotation.set(chance() * 3, chance() * 3, chance() * 3);
  };
  for (let i = 0; i < 28; i++) {  // along the foot of the wall
    const angle = chance() * Math.PI * 2 - Math.PI;
    if (Math.abs(angle) > DOOR) put(angle, 0, 0.07 + chance() * 0.17);
  }
  for (let i = 0; i <= 16; i++) {  // around the opening
    const turnAt = Math.PI * i / 16;
    put(-Math.cos(turnAt) * DOOR * 1.04, Math.sin(turnAt) * 0.54, 0.09 + chance() * 0.1, 0.99);
  }
  for (let i = 0; i < 26; i++) {  // roots from the roof
    const [x, y, z] = wall(chance() * Math.PI * 2, 0.55 + chance() * 0.4);
    const drop = 0.2 + chance() * 0.45;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(x * 0.94 + chance() * 0.1, y - drop * 0.5, z * 0.94),
      new THREE.Vector3(x * 0.93, y - drop, z * 0.93 + chance() * 0.1),
    ]);
    mesh(new THREE.TubeGeometry(path, 10, 0.006 + chance() * 0.012, 5), root, group);
  }
  return group;
}

// ---------- the basket she starts with ----------

function basket() {
  const group = new THREE.Group();
  const straw = speckled(0xa8803f, 0.5, [8, 2], true);
  mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.28, 32, 1, true), straw, group, 0, 0.14, 0);
  mesh(new THREE.CircleGeometry(0.22, 32), straw, group, 0, 0.02, 0).rotation.x = -Math.PI / 2;
  for (const [radius, height] of [[0.3, 0.28], [0.262, 0.15]]) {
    mesh(new THREE.TorusGeometry(radius, 0.018, 8, 32), straw, group, 0, height, 0).rotation.x = Math.PI / 2;
  }
  mesh(new THREE.TorusGeometry(0.29, 0.016, 8, 24, Math.PI), straw, group, 0, 0.28, 0);
  const food = new THREE.Group();
  const kinds = [plain(0xc9a24b), plain(0x7a9a45), plain(0x8a5a30), plain(0xd8cdb0)];
  let seed = 5;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    const angle = chance() * Math.PI * 2, away = Math.sqrt(chance()) * 0.22;
    ball(0.045, kinds[i % 4], food, Math.cos(angle) * away, 0.2 + chance() * 0.06, Math.sin(angle) * away);
  }
  group.add(food);
  return { group, food };
}

const den = cave();
const world = new THREE.Group();  // everything that stays put while she moves
scene.add(world);
world.add(den);
const { group: hamper, food } = basket();
hamper.position.set(1.55, 0, -0.95);
world.add(hamper);
const doorway = new THREE.PointLight(0xffffff, 0, 8, 1.2);  // what comes in from outside
doorway.position.set(0, 1.4, -2.7);
world.add(doorway);
let inCave = true;

const { she, head, legs, arms } = gerda();
scene.add(she);

const renderer = new THREE.WebGLRenderer();
renderer.shadowMap.enabled = true;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
const picture = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
const glass = screen(picture.texture);
const sheet = new THREE.Scene();
sheet.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glass));
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const hue = colour => new THREE.Color(colour);
const NIGHT = { above: hue(0x9fbcea), below: hue(0x6a5a38), sun: hue(0xffcb85), fog: hue(0x9fb0b6) };
const DAY = { above: hue(0xdbe8fa), below: hue(0x8a7a52), sun: hue(0xffe2b4), fog: hue(0xc2cdd0) };
const DOOR_OUT = { east: 0, north: -3.8 };  // just outside the opening, to the south
const gap = (a, b) => Math.hypot(a.east - b.east, a.north - b.north);
const home = at => Math.hypot(at.east, at.north);

function ways(from, to) {
  const inside = home(from) < WIDE, ending = home(to) < WIDE;
  if (inside && ending) return [to];
  const side = x => ({ east: (x < 0 ? -1 : 1) * (WIDE + 1.2), north: DOOR_OUT.north });
  const behind = at => at.north > DOOR_OUT.north && Math.abs(at.east) < 8;
  const way = [];
  if (inside) {
    way.push(DOOR_OUT);
    if (behind(to)) way.push(side(to.east), { east: side(to.east).east, north: WIDE + 1 });
  } else if (ending) {
    if (behind(from)) way.push({ east: side(from.east).east, north: WIDE + 1 }, side(from.east));
    way.push(DOOR_OUT);
  }
  return [...way, to];
}


let land = null, over = 2;
let wanted = 1, daylight = 1, asleep = false;
let shown = null, goal = { east: 0, north: 0 }, route = [], pace = 1.6;
let walked = false, stride = 0, step = 0, heading = 0, swing = null, before = 0, faced = 0;
let turn = 0.45, tilt = 0.12, away = 4.4;

const place = (east, north, y = 0) => new THREE.Vector3(-east, y, north);

function wetAt(east, north) {
  if (!land) return false;
  const i = Math.round((east - land.at[0] + land.half) / land.step);
  const j = Math.round((north - land.at[1] + land.half) / land.step);
  const across = 2 * land.half / land.step + 1;
  if (i < 0 || j < 0 || i >= across || j >= across) return false;
  return /vatten/i.test(land.names[land.ground[j * across + i]]);
}

function groundColour(name) {
  name = name.toLowerCase();
  if (name.includes("vatten")) return 0x5c7fa6;
  if (name.includes("torv") || name.includes("gyttja")) return 0x5f6340;
  if (name.includes("sand") || name.includes("grus") || name.includes("isälv")) return 0xa89c68;
  if (["lera", "silt", "morän"].some(word => name.includes(word))) return 0x748048;
  return 0x768052;
}

const speckle = speckled(0xffffff, 0.25, [1, 1]).map;
const earth = new THREE.MeshLambertMaterial({ map: speckle, vertexColors: true });

// Where her pond is, the ground is left out, so that it can mirror.
const pond = { near: { value: 0 }, inverse: { value: new THREE.Matrix4() } };
function holed(material) {
  material.onBeforeCompile = shader => {
    shader.uniforms.pondNear = pond.near;
    shader.uniforms.pondInverse = pond.inverse;
    shader.vertexShader = "varying vec3 onLand;\n" + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\nonLand = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = `varying vec3 onLand; uniform float pondNear; uniform mat4 pondInverse;\n` +
      shader.fragmentShader.replace("void main() {", `void main() {
        if (pondNear > 0.5) {
          vec3 q = (pondInverse * vec4(onLand, 1.0)).xyz;
          vec2 u = (q.xz - vec2(${POND.x.toFixed(2)}, ${POND.z.toFixed(2)})) / vec2(${POND.rx.toFixed(2)}, ${POND.rz.toFixed(2)});
          float a = atan(u.y, u.x);
          if (length(u) < 1.0 + 0.12 * sin(3.0 * a + 1.0) + 0.07 * sin(5.0 * a)) discard;
        }`);
  };
  return material;
}
holed(earth);
holed(ground.material);

// Her house, where the land says it stands.
let house = null, houseMonth = 0, houseAt = null, atHouse = false;
function build(data) {
  houseAt = data.house || null;
  if (house && (!houseAt || houseMonth !== data.month)) { world.remove(house.group); house = null; }
  if (!houseAt) return;
  if (!house) {
    const across = 2 * data.half / data.step + 1;
    const near = value => Math.max(0, Math.min(across - 1, Math.round((value + data.half) / data.step)));
    const under = data.ground[near(houseAt[1] - data.at[1]) * across + near(houseAt[0] - data.at[0])];
    house = newHome(data.month, groundColour(data.names[under]), speckle);
    houseMonth = data.month;
    world.add(house.group);
  }
  house.group.position.copy(place(...houseAt));
}

// Near the house the sun's shadows reach further, and the pond is open.
function nearHouse() {
  const near = !!house && !!shown && Math.hypot(shown.east - houseAt[0], shown.north - houseAt[1]) < 90;
  if (house) house.group.visible = near;
  pond.near.value = near ? 1 : 0;
  if (near) {
    house.group.updateWorldMatrix(true, false);
    pond.inverse.value.copy(house.group.matrixWorld).invert();
  }
  if (near === atHouse) return;
  atHouse = near;
  Object.assign(sun.shadow.camera, near ? { left: -18, right: 18, top: 20, bottom: -12.6 }
                                        : { left: -2.5, right: 2.5, top: 3, bottom: -1 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(2.5, 4, 3).multiplyScalar(near ? 7 : 1);
}

function groundMesh(data) {
  const across = 2 * data.half / data.step + 1;
  const points = [], normals = [], colours = [], uvs = [], faces = [];
  const colour = new THREE.Color();
  for (let j = 0; j < across; j++) {
    for (let i = 0; i < across; i++) {
      const east = data.at[0] - data.half + i * data.step, north = data.at[1] - data.half + j * data.step;
      points.push(-east, 0, north);
      normals.push(0, 1, 0);
      colour.set(groundColour(data.names[data.ground[j * across + i]]));
      colours.push(colour.r, colour.g, colour.b);
      uvs.push(east / 1.33, north / 1.33);
      if (i < across - 1 && j < across - 1) {
        const a = j * across + i, b = a + 1, c = a + across;
        faces.push(a, b, c, b, c + 1, c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  const made = new THREE.Mesh(geometry, earth);
  made.receiveShadow = true;
  return made;
}

// Many small shapes put together as one, each with its own colour.
function joined(parts) {
  const points = [], normals = [], colours = [], faces = [];
  const colour = new THREE.Color();
  for (const [geometry, shade] of parts) {
    const from = points.length / 3;
    const at = geometry.attributes.position, up = geometry.attributes.normal;
    colour.set(shade);
    for (let i = 0; i < at.count; i++) {
      points.push(at.getX(i), at.getY(i), at.getZ(i));
      normals.push(up.getX(i), up.getY(i), up.getZ(i));
      colours.push(colour.r, colour.g, colour.b);
    }
    const index = geometry.index ? geometry.index.array : [...Array(at.count).keys()];
    for (const i of index) faces.push(from + i);
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  made.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  made.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  made.setIndex(faces);
  return made;
}

function stick(from, to, r1, r2) {
  const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a);
  const made = new THREE.CylinderGeometry(r2, r1, along.length(), 6);
  made.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
  made.translate(a.x + along.x / 2, a.y + along.y / 2, a.z + along.z / 2);
  return made;
}

function clod(x, y, z, r, flat = 0.8) {
  return new THREE.IcosahedronGeometry(r, 0).scale(1, flat, 1).translate(x, y, z);
}

const TREES = {  // height, thickness, bark, leaves
  oak: [9, 0.34, 0x5d4a38, 0x5b7a3a], beech: [11, 0.26, 0x8b8a82, 0x5f8a3d],
  birch: [9, 0.16, 0xd9d6cc, 0x7ea34a], alder: [8, 0.18, 0x4a3f36, 0x4f7040],
  ash: [10, 0.22, 0x77705f, 0x6d9148], lime: [10, 0.28, 0x64544a, 0x6a9445],
};
const FRUIT = { apple: 0x6a9445, pear: 0x5f8a3d, cherry: 0x58823c, bullace: 0x567a40 };
const BUSHES = {  // leaves, what hangs on it in winter
  hazel: [0x6f8f3e, 0xb89a4a], rosehip: [0x527a3a, 0xb3261e], sloe: [0x45683a, 0x2f3566],
  hawthorn: [0x4c7438, 0x7d1f1f], gooseberry: [0x628c3f, null],
};

function prototype(name, month) {
  let seed = [...name].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 2147483646 + 1;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const leaves = month >= 4 && month <= 10, parts = [];
  if (name in TREES || name in FRUIT) {
    const [high, thick, bark, green] = TREES[name] || [3.5, 0.13, 0x5d4a38, FRUIT[name]];
    parts.push([stick([0, 0, 0], [0, high * 0.55, 0], thick, thick * 0.6), bark]);
    parts.push([stick([0, high * 0.5, 0], [0, high * 0.85, 0], thick * 0.6, thick * 0.15), bark]);
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4 + chance(), low = high * (0.35 + 0.045 * i), reach = high * (0.34 - 0.018 * i);
      const end = [Math.cos(angle) * reach, low + high * 0.17, Math.sin(angle) * reach];
      parts.push([stick([0, low, 0], end, thick * 0.3, thick * 0.06), bark]);
      for (let j = 0; j < 3; j++) {
        const part = 0.4 + 0.2 * j, from = [end[0] * part, low + (end[1] - low) * part, end[2] * part];
        const tip = [from[0] + (chance() - 0.5) * reach * 0.7, from[1] + chance() * reach * 0.5,
                     from[2] + (chance() - 0.5) * reach * 0.7];
        parts.push([stick(from, tip, thick * 0.07, thick * 0.02), bark]);
      }
      if (leaves) parts.push([clod(end[0], end[1], end[2], high * 0.14), green]);
    }
    if (leaves) parts.push([clod(0, high * 0.86, 0, high * 0.17), green]);
  } else if (name in BUSHES) {
    const [green, berry] = BUSHES[name];
    for (let i = 0; i < 11; i++) {
      const angle = i * 2.4, reach = 0.25 + chance() * 0.7, high = 0.8 + chance() * 1.2;
      const end = [Math.cos(angle) * reach, high, Math.sin(angle) * reach];
      parts.push([stick([0, 0, 0], end, 0.035, 0.008), 0x5a4634]);
      parts.push([stick([end[0] * 0.6, high * 0.6, end[2] * 0.6], [end[0] * 1.1, high * 0.75, end[2] * 0.4], 0.012, 0.004), 0x5a4634]);
      if (leaves) parts.push([clod(end[0] * 0.85, high * 0.8, end[2] * 0.85, 0.38), green]);
      else if (berry) parts.push([clod(end[0], high - 0.04, end[2], 0.045, 1), berry]);
    }
  } else if (name === "roots") {
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.9;
      parts.push([stick([0, 0, 0], [Math.cos(angle) * 0.22, 0.07, Math.sin(angle) * 0.22], 0.025, 0.004), 0x6b7b45]);
    }
  } else {  // grain, vegetables and herbs, dry in winter
    const grain = ["barley", "rye", "wheat", "oats"].includes(name);
    const shade = !leaves ? 0xa89060 : grain ? 0xc8b45a : 0x678a45;
    for (let i = 0; i < 12; i++) {
      const x = (chance() - 0.5) * 0.5, z = (chance() - 0.5) * 0.5;
      const high = (grain ? 0.7 : 0.35) * (0.6 + chance() * 0.6);
      parts.push([stick([x, 0, z], [x + (chance() - 0.5) * 0.15, high, z + (chance() - 0.5) * 0.15], 0.012, 0.004), shade]);
      if (grain) parts.push([clod(x, high, z, 0.025, 2.2), shade]);
    }
  }
  return joined(parts);
}

const ANIMALS = {  // body length, height, colour, and what sets it apart
  "red deer": [2.0, 1.2, 0x8a5a38, "antlers"], "roe deer": [1.1, 0.72, 0x9a6a42, "antlers"],
  "fallow deer": [1.5, 0.9, 0xa8764a, "antlers"], elk: [2.6, 1.8, 0x4a3b30, "antlers"],
  "wild boar": [1.5, 0.75, 0x3d332c, "tusks"], fox: [0.8, 0.38, 0xb5622a, "tail"],
  badger: [0.75, 0.28, 0x55524e, ""], "pine marten": [0.5, 0.2, 0x6a4028, "tail"],
  otter: [0.8, 0.2, 0x4f3a2a, "tail"], stoat: [0.3, 0.12, 0xa87a50, "tail"],
  squirrel: [0.24, 0.13, 0xb0561f, "tail"], beaver: [0.9, 0.3, 0x5a3d28, "tail"],
  hare: [0.55, 0.32, 0x9a7c58, "ears"],
};
const BIRDS = {  // body length, leg length, colour
  "wild goose": [0.7, 0.3, 0x8a8278], duck: [0.45, 0.1, 0x6a5a48], swan: [1.1, 0.25, 0xf2efe8],
  crane: [1.0, 0.8, 0x9aa0a6], partridge: [0.3, 0.07, 0x9c7a52], "black grouse": [0.5, 0.12, 0x20202a],
  capercaillie: [0.8, 0.18, 0x2c2a2e], "white-tailed eagle": [0.8, 0.15, 0x6a5238],
  "golden eagle": [0.8, 0.15, 0x4a3622], goshawk: [0.55, 0.12, 0x6f7278],
};

function creature(name) {
  const parts = [], dark = 0x2a211c;
  if (name in BIRDS) {
    const [long, leg, colour] = BIRDS[name];
    parts.push([clod(0, leg + long * 0.22, 0, long * 0.34, 0.75).scale(0.8, 1, 1.25), colour]);
    const neck = [0, leg + long * (0.55 + (leg > 0.5 || name === "swan" ? 0.35 : 0)), long * 0.45];
    parts.push([stick([0, leg + long * 0.3, long * 0.25], neck, long * 0.09, long * 0.06), colour]);
    parts.push([clod(neck[0], neck[1], neck[2], long * 0.11, 1), colour]);
    parts.push([stick(neck, [0, neck[1] - long * 0.03, neck[2] + long * 0.22], long * 0.04, 0.004), 0xc98a2a]);
    for (const side of [-1, 1]) {
      parts.push([stick([side * long * 0.12, leg + 0.03, 0], [side * long * 0.12, 0, 0], 0.012, 0.01), dark]);
    }
  } else {
    const [long, high, colour, mark] = ANIMALS[name] || [0.8, 0.4, 0x7a6a58, ""];
    const body = high * 0.72;
    parts.push([clod(0, body, 0, long * 0.36, 1).scale(high / long * 0.8, (high / long) * 1.05, 1.1)
      .translate(0, body * (1 - high / long * 1.05), 0), colour]);
    const head = [0, body + high * (mark === "antlers" ? 0.55 : 0.12), long * 0.52];
    parts.push([stick([0, body, long * 0.28], head, high * 0.16, high * 0.11), colour]);
    parts.push([clod(head[0], head[1], head[2] + long * 0.04, high * 0.17, 0.9), colour]);
    for (const side of [-1, 1]) {
      for (const along of [-1, 1]) {
        parts.push([stick([side * high * 0.17, body, along * long * 0.27],
          [side * high * 0.19, 0, along * long * 0.29], high * 0.08, high * 0.04), colour]);
      }
      const ear = mark === "ears" ? 0.6 : 0.2;
      parts.push([stick([side * high * 0.1, head[1] + high * 0.1, head[2]],
        [side * high * 0.17, head[1] + high * (0.1 + ear), head[2] - high * 0.08], high * 0.05, 0.005), colour]);
      if (mark === "antlers") {
        const base = [side * high * 0.1, head[1] + high * 0.14, head[2]];
        const top = [side * high * 0.42, head[1] + high * 0.62, head[2] - high * 0.12];
        parts.push([stick(base, top, 0.022, 0.008), 0xd8c8a8]);
        parts.push([stick([side * high * 0.26, head[1] + high * 0.38, head[2] - high * 0.06],
          [side * high * 0.28, head[1] + high * 0.55, head[2] + high * 0.14], 0.014, 0.006), 0xd8c8a8]);
      }
      if (mark === "tusks") {
        parts.push([stick([side * high * 0.09, head[1] - high * 0.08, head[2] + high * 0.12],
          [side * high * 0.15, head[1] + high * 0.02, head[2] + high * 0.2], 0.018, 0.003), 0xeee6d0]);
      }
    }
    if (mark === "tusks") parts.push([stick(head, [0, head[1] - high * 0.08, head[2] + high * 0.28], high * 0.12, high * 0.08), colour]);
    if (mark === "tail") {
      parts.push([stick([0, body, -long * 0.34], [0, body + high * 0.25, -long * 0.75], high * 0.14, high * 0.05), colour]);
    }
  }
  const made = new THREE.Mesh(joined(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  made.castShadow = true;
  return made;
}

const green = new THREE.MeshLambertMaterial({ vertexColors: true });
const shapes = new Map();  // name and month: one shape, drawn many times
const drawn = new THREE.Group();
world.add(drawn);
let tall = [];  // trees and bushes, hidden when they stand in the way

function draw(data) {
  for (const old of drawn.children) {
    if (old.userData.own) old.geometry.dispose();
    if (old.isInstancedMesh) old.dispose();
  }
  drawn.clear();
  tall = [];
  const mesh = groundMesh(data);
  mesh.userData.own = true;
  drawn.add(mesh);
  const kinds = new Map();
  for (const [east, north, name] of data.plants) {
    if (!kinds.has(name)) kinds.set(name, []);
    kinds.get(name).push([east, north]);
  }
  for (const [name, spots] of kinds) {
    const key = `${name} ${data.month}`;
    if (!shapes.has(key)) shapes.set(key, prototype(name, data.month));
    const many = new THREE.InstancedMesh(shapes.get(key), green, spots.length);
    many.frustumCulled = false;
    spots.forEach(([east, north], number) => {
      const odd = Math.abs(Math.sin(east * 12.9898 + north * 78.233) * 43758.5453) % 1;
      const matrix = new THREE.Matrix4().makeRotationY(odd * Math.PI * 2);
      matrix.scale(new THREE.Vector3(1, 1, 1).multiplyScalar(0.75 + odd * 0.5));
      matrix.setPosition(place(east, north));
      many.setMatrixAt(number, matrix);
      if (name in TREES || name in FRUIT || name in BUSHES) {
        tall.push({ many, number, east, north, matrix, hidden: false, round: name in TREES ? 2.5 : 1.4 });
      }
    });
    drawn.add(many);
  }
}

// The animals move: each is drawn gliding toward where the server last saw it.
const herd = new THREE.Group();
world.add(herd);
const beasts = new Map();  // which one: its shape and where it is going

function animalsHeard(list) {
  const seen = new Set();
  for (const [which, east, north, name] of list) {
    seen.add(which);
    let one = beasts.get(which);
    if (!one) {
      const shape = creature(name);
      shape.position.copy(place(east, north));
      shape.rotation.y = Math.abs(Math.sin(east * 3.1 + north * 7.7)) * Math.PI * 2;
      herd.add(shape);
      one = { shape, goal: shape.position.clone(), speed: 0 };
      beasts.set(which, one);
    }
    const goal = place(east, north);
    const far = goal.distanceTo(one.shape.position);
    if (far > 0.05) {
      one.goal.copy(goal);
      one.speed = far / over;  // there by the next frame
      one.shape.rotation.y = Math.atan2(goal.x - one.shape.position.x, goal.z - one.shape.position.z);
    }
  }
  for (const [which, one] of beasts) {
    if (seen.has(which)) continue;
    herd.remove(one.shape);
    one.shape.geometry.dispose();
    one.shape.material.dispose();
    beasts.delete(which);
  }
}

function animalsMove(seconds) {
  for (const { shape, goal, speed } of beasts.values()) {
    const left = shape.position.distanceTo(goal);
    if (left > 0.01) shape.position.lerp(goal, Math.min(1, speed * seconds / left));
  }
}

// Nothing may stand between her and the one who looks.
const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
function clearView() {
  const to = camera.position;
  const long = Math.max(0.01, to.x * to.x + to.z * to.z);
  for (const one of tall) {
    const x = -one.east + world.position.x, z = one.north + world.position.z;
    const part = Math.min(1.2, Math.max(0.15, (x * to.x + z * to.z) / long));
    const hidden = Math.hypot(x - to.x * part, z - to.z * part) < one.round;
    if (hidden !== one.hidden) {
      one.hidden = hidden;
      one.many.setMatrixAt(one.number, hidden ? nothing : one.matrix);
      one.many.instanceMatrix.needsUpdate = true;
    }
  }
}

function sunAndSky(time) {
  daylight += (wanted - daylight) * 0.03;
  const night = 1 - daylight;
  heavens.set(daylight);
  around.color.copy(NIGHT.above).lerp(DAY.above, daylight);
  around.groundColor.copy(NIGHT.below).lerp(DAY.below, daylight);
  around.intensity = 1.55 + 0.85 * daylight;
  sun.color.copy(NIGHT.sun).lerp(DAY.sun, daylight);
  sun.intensity = 2.2 + 0.2 * daylight;
  scene.fog.color.copy(NIGHT.fog).lerp(DAY.fog, daylight);
  scene.fog.near = inCave ? 9 : 30;
  scene.fog.far = inCave ? 30 : 130;
  doorway.intensity = inCave ? 1.2 + 9 * daylight : 0;
  doorway.color.setHex(0x8f9be0).lerp(new THREE.Color(0xfff0d8), daylight);
  if (inCave) {  // dimmer under the earth, but she can still be seen at night
    around.intensity = 0.6 + 0.7 * daylight;
    sun.intensity = 0.25 + 0.55 * daylight;
  }
  glass.uniforms.night.value = night;
  nearHouse();
  if (atHouse) house.burn(night, time);
}

function pose() {
  she.rotation.x = asleep ? -Math.PI / 2 : 0;
  she.rotation.y = asleep ? 0 : heading;
  const bob = Math.abs(Math.cos(step)) * 0.025 * stride;
  she.position.set(0, asleep ? 0.15 : bob, asleep ? 1.0 : 0);
}


// ---------- moving between two frames ----------

function walk(time) {
  const seconds = Math.min(0.1, Math.max(0, (time - before) / 1000));
  before = time;
  animalsMove(seconds);
  if (!shown) return;
  let left = pace * seconds, went = null;
  while (route.length && left > 0) {
    const far = gap(shown, route[0]);
    if (far < 0.02) { route.shift(); continue; }
    const part = Math.min(1, left / far);
    went = { east: route[0].east - shown.east, north: route[0].north - shown.north };
    shown = { east: shown.east + went.east * part, north: shown.north + went.north * part };
    left -= far * part;
  }
  const walking = went !== null;
  if (walking) {
    heading = Math.atan2(-went.east, went.north);
    // look at her from in front, a little to the side
    if (!walked || Math.abs(Math.atan2(Math.sin(heading - faced), Math.cos(heading - faced))) > 0.6) {
      swing = heading + 0.2;
      faced = heading;
    }
  } else if (home(shown) < 0.5) {
    heading = 0;
    if (walked) swing = 0.45;
  }
  walked = walking;
  if (swing !== null) {
    const turning = Math.atan2(Math.sin(swing - turn), Math.cos(swing - turn));
    turn += turning * 0.05;
    if (Math.abs(turning) < 0.02) swing = null;
  }

  stride += ((walking ? 1 : 0) - stride) * Math.min(1, seconds * 6);
  step += seconds * Math.PI * 2 * Math.max(0.6, pace / 1.6);
  for (const { hip, knee, side } of legs) {
    const at = step + (side > 0 ? Math.PI : 0);
    hip.rotation.x = -0.3 * Math.sin(at) * stride;
    knee.rotation.x = 0.7 * Math.max(0, Math.cos(at)) * stride;
  }
  for (const { shoulder, side } of arms) {
    shoulder.rotation.x = 0.3 * Math.sin(step + (side > 0 ? Math.PI : 0)) * stride;
  }

  world.position.set(shown.east, 0, -shown.north);
  inCave = home(shown) < WIDE;
  den.visible = hamper.visible = home(shown) < 90;
  const wrapped = v => ((v + 12) % 24 + 24) % 24 - 12;
  for (const clump of tufts) {
    const x = wrapped(clump.userData.x + shown.east), z = wrapped(clump.userData.z - shown.north);
    clump.position.set(x, 0, z);
    const east = shown.east - x, north = shown.north + z;  // where it grows
    clump.visible = Math.hypot(east, north) > WIDE + 0.4 && !wetAt(east, north) &&
      !(houseAt && Math.hypot(east - houseAt[0], north - houseAt[1]) < YARD);
  }
  clearView();
}

// ---------- the picture on the page ----------

food.visible = false;  // what is in her basket is not sent
const canvas = renderer.domElement;
let box = null, timer = null, watch = null;

function resize() {
  const wide = box.clientWidth, high = box.clientHeight;
  if (!wide || !high) return;  // on a tab that is not shown
  const ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(wide, high, false);
  picture.setSize(wide * ratio, high * ratio);
  glass.uniforms.size.value.set(wide * ratio, high * ratio);
  glass.uniforms.ratio.value = ratio;
  camera.aspect = wide / high;
  camera.updateProjectionMatrix();
}

let finger = null;
canvas.addEventListener("pointerdown", e => {
  swing = null;  // the one who looks decides
  canvas.setPointerCapture(e.pointerId);
  finger = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("pointermove", e => {
  if (!finger) return;
  turn -= (e.clientX - finger.x) * 0.008;
  tilt = Math.min(1.2, Math.max(-0.05, tilt + (e.clientY - finger.y) * 0.005));
  finger = { x: e.clientX, y: e.clientY };
});
for (const gone of ["pointerup", "pointercancel"]) canvas.addEventListener(gone, () => { finger = null; });

function render(time) {
  if (!box.offsetParent) { before = time; return; }
  walk(time);
  pose();
  sunAndSky(time);
  const middle = asleep ? 0.25 : 1.05;
  const lean = inCave ? Math.min(tilt, 0.55) : tilt;
  let far = inCave ? Math.min(away, 2.9) : away;
  const look = () => camera.position.set(Math.sin(turn) * Math.cos(lean) * far,
    Math.max(0.15, middle + Math.sin(lean) * far), Math.cos(turn) * Math.cos(lean) * far);
  look();
  while (inCave && shown && home(shown) < 0.05 && !walked && Math.hypot(camera.position.x / 2.85, camera.position.z / 2.85, camera.position.y / 2.55) > 1) {
    far *= 0.97;  // never through the wall
    look();
  }
  const view = camera.aspect < 1 ? (inCave ? 64 : 54) : (inCave ? 55 : 38);
  if (camera.fov !== view) {
    camera.fov = view;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(0, middle, 0);
  renderer.setRenderTarget(picture);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(sheet, flat);
}

// One canvas, moved to the box that is looked at.
export function attach(element) {
  if (!watch) {
    watch = new ResizeObserver(resize);
    renderer.setAnimationLoop(render);
  }
  if (box) watch.unobserve(box);
  box = element;
  box.replaceChildren(canvas);
  watch.observe(box);
  resize();
}

const asleepIn = doing => doing === "sleep" || doing === "lie";

// The ground changes only between pictures, never inside a clip.
function lay(ground, month) {
  land = ground;
  if (ground) {
    draw({ ...ground, month });
    build({ ...ground, month });
  } else {
    drawn.clear();
    tall = [];
    build({});
  }
}

function cut(frame) {
  animalsHeard([]);
  shown = { east: frame.at[0], north: frame.at[1] };
  goal = { ...shown };
  route = [];
  walked = false;
  stride = 0;
  heading = 0;
  swing = null;
  turn = 0.45;
  asleep = asleepIn(frame.doing);
  wanted = daylight = frame.daylight;
  animalsHeard(frame.animals);
}

export function still(snapshot) {
  clearInterval(timer);
  lay(snapshot.land, snapshot.month);
  cut(snapshot);
}

export function play(clip, told) {
  clearInterval(timer);
  over = clip.step;
  lay(clip.land, clip.month);
  cut(clip.frames[0]);
  told(clip.frames[0]);
  let number = 1;
  timer = setInterval(() => {
    const frame = clip.frames[number++];
    if (!frame) { clearInterval(timer); return; }
    const next = { east: frame.at[0], north: frame.at[1] };
    asleep = asleepIn(frame.doing);
    wanted = frame.daylight;
    animalsHeard(frame.animals);
    if (gap(goal, next) > 40) {
      shown = { ...next };
      route = [];
    } else if (gap(goal, next) > 0.05) {
      route = ways(shown, next);
      let long = 0, from = shown;
      for (const to of route) { long += gap(from, to); from = to; }
      pace = long / clip.step;
    }
    goal = next;
    told(frame);
  }, clip.step * 1000);
}
