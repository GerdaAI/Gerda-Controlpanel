'use strict';
// A simple drawn citizen, put together from their choices.
const HAIR_COLOURS = { black: '#1d1a18', 'dark brown': '#3f2a1d', 'light brown': '#8a6240', blond: '#d9b871', red: '#9c4a24', grey: '#9b9893' };
const CLOTH_COLOURS = { undyed: '#bfb096', brown: '#7a5536', yellow: '#c79a2b', green: '#4f6b3a', blue: '#2f5683', red: '#9b2f2f', purple: '#5d2f6e' };
const SKIN = '#d9a885';
const DARK = '#3b2f28';
const TRIM = '#e0b000';
const BUILD_SHAPE = { short: [1, 0.88], tall: [1, 1.06], slim: [0.84, 1], sturdy: [1.22, 1] };

function drawFigure(look) {
  const part = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  const wears = (type) => look.worn.some((thing) => thing.type === type);
  const cloth = CLOTH_COLOURS[look.colour];
  const hair = HAIR_COLOURS[look.hair];
  const [wide, high] = BUILD_SHAPE[look.build];
  const svg = part('svg', { viewBox: '0 0 120 200', class: 'figure', role: 'img',
    'aria-label': [look.clothes, `${look.length} ${look.hair} hair`, ...look.worn.map((w) => w.name)].join(', ') });
  // Scaled around the middle of the feet.
  const body = part('g', { transform: `translate(60 190) scale(${wide} ${high}) translate(-60 -190)` });
  const path = (d, fill, extra = {}) => body.append(part('path', { d, fill, ...extra }));
  const line = (d, stroke, width) => path(d, 'none', { stroke, 'stroke-width': width, 'stroke-linecap': 'round' });
  const n = look.outfit;
  const hem = [140, 142, 146, 180, 180, 150, 184][n];

  if (wears('cloak')) path('M42 62L30 168h60L78 62z', '#4a3b52');
  if (look.length === 'long') path('M45 34q0-18 15-18t15 18l4 52H41z', hair);
  if (look.length === 'shoulder length') path('M45 34q0-18 15-18t15 18l3 28H42z', hair);
  line('M52 130v56M68 130v56', SKIN, 9);
  if (n > 0) path('M46 183h12v8H44zM62 183h12l2 8H62z', DARK);
  else path('M47 185h11v5H46zM62 185h11l1 5H62z', SKIN);
  line('M44 68l-10 52M76 68l10 52', SKIN, 8);
  // The garment, with short sleeves.
  path(`M46 60h28l12 22-8 4-3-9 ${n === 0 ? `4 ${hem - 77}-8-5-6 7-7-6-7 6-8-4` : `7 ${hem - 77}H38l7-${hem - 77}`}l-3 9-8-4z`, cloth);
  if (n === 0) line('M45 104h30', '#8d7a55', 3);
  if (n === 2) { path('M44 104h32v6H44z', DARK); path('M46 60q14 18 28 0l6 8q-20 22-40 0z', cloth, { stroke: DARK, 'stroke-width': 1.5 }); }
  if (n === 3 || n === 4) line('M40 177h40', TRIM, 4);
  if (n === 4 || n === 6) path('M43 60h34l8 30q-25 12-50 0z', cloth, { stroke: TRIM, 'stroke-width': 2 });
  if (n === 5) { path('M50 66h20v76H50z', '#efe6d2'); path('M53 78h14v12q-7 10-7 10t-7-10z', '#1f5a93', { stroke: TRIM, 'stroke-width': 2 }); }
  if (n === 6) line('M60 82v18M54 88h12', TRIM, 3);
  if (wears('apron')) path('M49 100h22l4 46H45z', '#ece3d0', { stroke: DARK, 'stroke-width': 1 });
  if (wears('bag')) { line('M47 62l28 58', DARK, 3); path('M68 116h18v18q-9 6-18 0z', '#8a5a33', { stroke: DARK, 'stroke-width': 1.5 }); }
  body.append(part('circle', { cx: 60, cy: 40, r: 15, fill: SKIN }));
  body.append(part('circle', { cx: 54, cy: 40, r: 1.6, fill: DARK }), part('circle', { cx: 66, cy: 40, r: 1.6, fill: DARK }));
  line('M55 48q5 3 10 0', DARK, 1.2);
  if (look.length === 'shaved') path('M46 36q2-12 14-12t14 12q-14-6-28 0z', hair, { opacity: 0.45 });
  else path('M44 40q-1-18 16-18t16 18q-4-10-9-11-8 6-23 11z', hair);
  if (look.length === 'braid') { line('M74 40q10 16 6 44', hair, 7); line('M76 52l7 5M75 62l8 5M75 72l7 5', DARK, 1.2); }
  if (wears('hat')) { path('M36 29h48v5H36z', '#6b4a2f'); path('M46 30q1-18 14-18t14 18z', '#6b4a2f'); }
  if (wears('cane')) line('M88 108l4 80M88 108q-1-9 8-6', '#5a3d22', 4);
  svg.append(body);
  return svg;
}
