// How it all looks: the sky of day and night, and the glass it is seen through.
import * as THREE from "./vendor/three.min.js";

function paintSky(top, middle, bottom, dark, pale) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext("2d");
  const shade = pen.createLinearGradient(0, 0, 0, 300);
  shade.addColorStop(0, top);
  shade.addColorStop(0.6, middle);
  shade.addColorStop(1, bottom);
  pen.fillStyle = shade;
  pen.fillRect(0, 0, 512, 512);
  let seed = 5;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 22; j++) {
    const cx = chance() * 512, cy = chance() * 170, wide = 40 + chance() * 90;
    const tint = chance() < 0.62 ? dark : pale;
    for (let i = 0; i < 45; i++) {
      const x = cx + (chance() - 0.5) * wide * 1.8, y = cy + (chance() - 0.5) * wide * 0.35;
      const radius = 8 + chance() * wide * 0.22;
      const soft = pen.createRadialGradient(x, y, 0, x, y, radius);
      soft.addColorStop(0, `rgba(${tint},.2)`);
      soft.addColorStop(1, `rgba(${tint},0)`);
      pen.fillStyle = soft;
      pen.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
  return canvas;
}

export function sky() {
  const day = paintSky("#5a7ca6", "#a9c2d6", "#e2ddc8", "104,114,136", "246,238,222");
  const night = paintSky("#243a5c", "#6f93b4", "#c9c3ae", "52,58,76", "236,214,184");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  let shown = -1;
  return {
    texture,
    set(daylight) {
      if (Math.abs(daylight - shown) < 0.02) return;
      shown = daylight;
      pen.globalAlpha = 1;
      pen.drawImage(night, 0, 0);
      pen.globalAlpha = Math.min(1, Math.max(0, daylight));
      pen.drawImage(day, 0, 0);
      texture.needsUpdate = true;
    },
  };
}

// Muted but warm colours and soft light, behind an old curved screen.
export function screen(picture) {
  return new THREE.ShaderMaterial({
    uniforms: { picture: { value: picture }, size: { value: new THREE.Vector2(1, 1) },
                ratio: { value: 1 }, night: { value: 0 } },
    vertexShader: `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 size;
      uniform float ratio;
      uniform float night;
      varying vec2 at;
      vec3 srgb(vec3 l) { return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l)); }
      vec3 get(vec2 p) { return srgb(texture2D(picture, p).rgb); }
      vec2 bent(vec2 p, float s) {  // the curve of the glass
        vec2 c = p * 2.0 - 1.0;
        c = vec2(c.x * (1.0 + 0.022 * c.y * c.y), c.y * (1.0 + 0.028 * c.x * c.x)) * s;
        return c * 0.5 + 0.5;
      }
      void main() {
        vec2 p = bent(at, 1.0);
        if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 colour = vec3(get(bent(at, 0.998)).r, get(p).g, get(bent(at, 1.002)).b);
        float grey = dot(colour, vec3(0.3, 0.59, 0.11));
        float warm = smoothstep(0.05, 0.3, colour.r - colour.b);
        colour = mix(vec3(grey), colour, mix(1.0, 1.18, warm));
        colour += vec3(-0.012, 0.008, 0.028) * (1.0 - smoothstep(0.0, 0.55, grey));
        colour = mix(colour, colour * colour * (3.0 - 2.0 * colour), mix(0.12, 0.3, night));
        vec3 shine = vec3(0.0);
        for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
          vec3 near = get(p + vec2(x, y) * 6.0 * ratio / size);
          shine += max(near - 0.58, 0.0) * vec3(1.0, 0.75, 0.45);
        }
        colour += shine / 25.0 * mix(0.45, 0.9, night);
        float row = 0.5 - 0.5 * cos(gl_FragCoord.y * 6.28318 / max(3.0, 2.0 * ratio));
        colour *= 1.0 - 0.2 * row;
        float stripe = mod(floor(gl_FragCoord.x), 3.0);
        colour *= vec3(0.9) + 0.18 * vec3(stripe == 2.0, stripe == 1.0, stripe == 0.0);
        vec2 c = at * 2.0 - 1.0;
        colour *= 1.0 - mix(0.2, 0.3, night) * pow(clamp(dot(c, c) / 2.0, 0.0, 1.0), 1.5);
        gl_FragColor = vec4(colour * 1.13, 1.0);
      }`,
  });
}
