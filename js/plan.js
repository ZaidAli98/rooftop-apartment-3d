import { SITE, WALL, WALLS, OPENINGS, ROOMS, FURN, ENV_POLY, area, gross, roomAt } from './data.js';

// SVG units = cm. The long plan is drawn landscape: screen x = plan Y (back -> front, left -> right),
// screen y = plan X (west/stair side at the top, east at the bottom). A pure rotation, so swings keep their sense.
const P = v => Math.round(v * 100);
const f2 = v => v.toFixed(2);

export function wallAxis(w) { return (w.x1 - w.x0) >= (w.y1 - w.y0) ? 'x' : 'y'; }

// Split a wall into solid pieces and opening pieces along its axis.
export function wallPieces(w) {
  const ax = wallAxis(w);
  const lo = ax === 'x' ? w.x0 : w.y0, hi = ax === 'x' ? w.x1 : w.y1;
  const ops = OPENINGS.filter(o => o.wall === w.id).sort((a, b) => a.a0 - b.a0);
  const out = []; let p = lo;
  for (const o of ops) { if (o.a0 > p) out.push({ a0: p, a1: o.a0 }); out.push({ a0: o.a0, a1: o.a1, op: o }); p = o.a1; }
  if (p < hi) out.push({ a0: p, a1: hi });
  return { ax, pieces: out };
}

// +1 if the room side of a wall is its + side (along the wall's normal), else -1
export function insideSign(w) {
  const ax = wallAxis(w);
  const mx = (w.x0 + w.x1) / 2, my = (w.y0 + w.y1) / 2;
  const t = ax === 'x' ? (w.y1 - w.y0) / 2 + 0.3 : (w.x1 - w.x0) / 2 + 0.3;
  const probe = ax === 'x' ? [[mx, my + t], [mx, my - t]] : [[mx + t, my], [mx - t, my]];
  // sample several points along the wall, openings may sit opposite a gap
  const lo = ax === 'x' ? w.x0 : w.y0, hi = ax === 'x' ? w.x1 : w.y1;
  let plus = 0, minus = 0;
  for (let k = 1; k < 10; k++) {
    const a = lo + (hi - lo) * k / 10;
    const [p, m] = ax === 'x' ? [[a, probe[0][1]], [a, probe[1][1]]] : [[probe[0][0], a], [probe[1][0], a]];
    if (roomAt(...p)) plus++; if (roomAt(...m)) minus++;
  }
  return plus >= minus ? 1 : -1;
}

// screen mapping helpers (plan coords in metres)
const sx = (x, y) => P(y), sy = (x, y) => P(x);
function rect(x0, y0, x1, y1, attrs) {
  return `<rect x="${P(Math.min(y0, y1))}" y="${P(Math.min(x0, x1))}" width="${P(Math.abs(y1 - y0))}" height="${P(Math.abs(x1 - x0))}" ${attrs}/>`;
}
const line = (x0, y0, x1, y1, a) => `<line x1="${sx(x0, y0)}" y1="${sy(x0, y0)}" x2="${sx(x1, y1)}" y2="${sy(x1, y1)}" ${a}/>`;
const text = (x, y, s, a = '', dy = 0) => `<text x="${sx(x, y)}" y="${sy(x, y) + dy}" ${a}>${s}</text>`;
const circ = (x, y, r, a) => `<circle cx="${sx(x, y)}" cy="${sy(x, y)}" r="${r}" ${a}/>`;
function arc(H, A, B, r) { // quarter arc around H from A to B (plan points)
  const h = [sx(...H), sy(...H)], a = [sx(...A), sy(...A)], b = [sx(...B), sy(...B)];
  const cr = (a[0] - h[0]) * (b[1] - h[1]) - (a[1] - h[1]) * (b[0] - h[0]);
  return `<path d="M${a[0]} ${a[1]} A${P(r)} ${P(r)} 0 0 ${cr > 0 ? 1 : 0} ${b[0]} ${b[1]}" class="swing"/>`;
}

const FLOORFILL = { oak: 'var(--fl-oak)', stone: 'var(--fl-stone)', bathtile: 'var(--fl-bath)' };

function walls() {
  let s = '';
  for (const w of WALLS) {
    const { ax, pieces } = wallPieces(w);
    for (const pc of pieces) {
      const [x0, y0, x1, y1] = ax === 'x' ? [pc.a0, w.y0, pc.a1, w.y1] : [w.x0, pc.a0, w.x1, pc.a1];
      if (!pc.op) { s += rect(x0, y0, x1, y1, `class="${w.ext ? 'wx' : 'wi'}"`); continue; }
      const o = pc.op;
      if (o.type === 'window') {
        s += rect(x0, y0, x1, y1, 'class="win"');
        if (ax === 'x') { const m = (w.y0 + w.y1) / 2; s += line(x0, m - 0.03, x1, m - 0.03, 'class="glass"') + line(x0, m + 0.03, x1, m + 0.03, 'class="glass"'); }
        else { const m = (w.x0 + w.x1) / 2; s += line(m - 0.03, y0, m - 0.03, y1, 'class="glass"') + line(m + 0.03, y0, m + 0.03, y1, 'class="glass"'); }
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sg = insideSign(w), off = 0.42;
        const [lx, ly] = ax === 'x' ? [cx, cy + sg * off] : [cx + sg * off, cy];
        s += `<g class="tag">${text(lx, ly, o.id, 'text-anchor="middle" dominant-baseline="central"')}</g>`;
      } else {
        const width = o.a1 - o.a0;
        if (ax === 'y') {
          const hy = o.hinge === 'a0' ? o.a0 : o.a1, fy = o.hinge === 'a0' ? o.a1 : o.a0;
          const face = o.into > 0 ? w.x1 : w.x0, lx = face + o.into * width;
          s += line(face, hy, lx, hy, 'class="leaf"') + arc([face, hy], [lx, hy], [face, fy], width);
          s += `<g class="tag">${text(face - o.into * 0.42, (o.a0 + o.a1) / 2, o.id, 'text-anchor="middle" dominant-baseline="central"')}</g>`;
        } else {
          const hx = o.hinge === 'a0' ? o.a0 : o.a1, fx = o.hinge === 'a0' ? o.a1 : o.a0;
          const face = o.into > 0 ? w.y1 : w.y0, ly = face + o.into * width;
          s += line(hx, face, hx, ly, 'class="leaf"') + arc([hx, face], [hx, ly], [fx, face], width);
          s += `<g class="tag">${text((o.a0 + o.a1) / 2, face - o.into * 0.36, o.id, 'text-anchor="middle" dominant-baseline="central"')}</g>`;
        }
      }
    }
  }
  return s;
}

function furn() {
  let s = '';
  for (const f of FURN) {
    const { x, y, w, d } = f, x1 = x + w, y1 = y + d, cx = x + w / 2, cy = y + d / 2;
    const R = (a, b, c, e, cl = 'fu') => rect(a, b, c, e, `class="${cl}"`);
    const lab = t => text(cx, cy, t, 'class="fs" text-anchor="middle" dominant-baseline="central"');
    switch (f.t) {
      case 'bed':
        s += R(x, y, x1, y1);
        if (f.head === '-y') s += R(x, y, x1, y + 0.08, 'fd') + R(x + 0.1, y + 0.14, cx - 0.04, y + 0.5) + R(cx + 0.04, y + 0.14, x1 - 0.1, y + 0.5) + line(x, y + 0.75, x1, y + 0.75, 'class="fl"');
        else if (d > 1.3) s += R(x, y, x + 0.08, y1, 'fd') + R(x + 0.14, y + 0.1, x + 0.5, cy - 0.04) + R(x + 0.14, cy + 0.04, x + 0.5, y1 - 0.1) + line(x + 0.75, y, x + 0.75, y1, 'class="fl"');
        else s += R(x, y, x + 0.08, y1, 'fd') + R(x + 0.14, y + 0.12, x + 0.5, y1 - 0.12) + line(x + 0.75, y, x + 0.75, y1, 'class="fl"');
        break;
      case 'wardrobe': case 'closet': case 'shoecab': case 'tall': case 'fridge':
        s += R(x, y, x1, y1) + line(x, y, x1, y1, 'class="fl"');
        if (f.label) s += lab(f.label);
        if (f.t === 'fridge') s += lab('ثلاجة');
        if (f.t === 'tall') s += lab('فرن');
        break;
      case 'counter':
        s += R(x, y, x1, y1);
        if (f.sink) s += (f.face === '+x' || f.face === '-x') ? rect(x + 0.1, cy - 0.38, x1 - 0.1, cy + 0.38, 'class="fl" rx="6"') : rect(cx - 0.4, y + 0.1, cx + 0.4, y1 - 0.1, 'class="fl" rx="6"');
        if (f.cooktop) for (const [a, b] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) s += circ(cx + a, cy + b, 9, 'class="fl"');
        break;
      case 'table': case 'coffee': case 'desk': case 'nightstand':
        s += rect(x, y, x1, y1, `class="fu" rx="${f.t === 'coffee' ? 22 : 3}"`); break;
      case 'chair': s += rect(x, y, x1, y1, 'class="fu" rx="6"'); break;
      case 'sofa':
        s += R(x, y, x1, y1);
        if (f.back === '+x') s += R(x1 - 0.22, y, x1, y1, 'fd') + R(x, y, x1, y + 0.18, 'fd') + R(x, y1 - 0.18, x1, y1, 'fd') + line(x, y + d / 3, x1 - 0.22, y + d / 3, 'class="fl"') + line(x, y + 2 * d / 3, x1 - 0.22, y + 2 * d / 3, 'class="fl"');
        else if (f.back === '-x') s += R(x, y, x + 0.22, y1, 'fd') + R(x, y, x1, y + 0.18, 'fd') + R(x, y1 - 0.18, x1, y1, 'fd') + line(x + 0.22, y + d / 3, x1, y + d / 3, 'class="fl"') + line(x + 0.22, y + 2 * d / 3, x1, y + 2 * d / 3, 'class="fl"');
        else s += R(x, y1 - 0.22, x1, y1, 'fd') + R(x, y, x + 0.18, y1, 'fd') + R(x1 - 0.18, y, x1, y1, 'fd');
        break;
      case 'armchair': s += rect(x, y, x1, y1, 'class="fu" rx="8"') + (f.back === '+x' ? R(x1 - 0.18, y, x1, y1, 'fd') : R(x, y, x + 0.18, y1, 'fd')); break;
      case 'tvwall': s += R(x, y, x1, y1) + (f.face === '-x' ? R(x1 - 0.1, y + 0.5, x1 - 0.03, y1 - 0.5, 'fd') : f.face === '+x' ? R(x + 0.03, y + 0.5, x + 0.1, y1 - 0.5, 'fd') : R(x + 0.6, y + 0.02, x1 - 0.6, y + 0.08, 'fd')); break;
      case 'rug': s += rect(x, y, x1, y1, 'class="rug"'); break;
      case 'plant': s += circ(cx, cy, P(w / 2), 'class="pl"'); break;
      case 'lamp': s += circ(cx, cy, P(w / 2), 'class="fu"'); break;
      case 'vanity': s += R(x, y, x1, y1) + `<ellipse cx="${sx(cx, cy - 0.02)}" cy="${sy(cx, cy)}" rx="15" ry="26" class="fl"/>`; break;
      case 'wc': s += R(x, y1 - 0.18, x1, y1) + `<ellipse cx="${sx(cx, y + 0.27)}" cy="${sy(cx, y + 0.27)}" rx="26" ry="18" class="fu"/>`; break;
      case 'shower':
        s += rect(x, y, x1, y1, 'class="sh"') + (f.glass === 'x0' ? line(x, y, x, y + 1.1, 'class="glassi"') + line(x1 - 0.15, y + 0.25, x1 - 0.15, y1 - 0.25, 'class="fl"') : line(x1 - 1.1, y1, x1, y1, 'class="glassi"') + line(x + 0.25, y + 0.15, x1 - 0.25, y + 0.15, 'class="fl"')) + lab('دوش');
        break;
    }
  }
  return s;
}

const LABEL_AT = { master: [15.2, 3.75], guest: [12.95, 3.2], hall: [11.75, 5.68], bath: [15.85, 6.95], living: [12.6, 7.2], salon: [12.5, 9.75], kitchen: [15.4, 9.6] };
function rooms(labels = true) {
  let s = '';
  for (const r of ROOMS) for (const [a, b, c, d] of r.rects) s += rect(a, b, c, d, `fill="${FLOORFILL[r.floor]}" stroke="none"`);
  if (!labels) return s;
  for (const r of ROOMS) {
    const p = LABEL_AT[r.id]; if (!p) continue;
    const [a, b, c, d] = r.rects[0];
    const dims = r.rects.length === 1 && !r.zone && !r.nodims ? `${f2(c - a)} × ${f2(d - b)}` : '';
    s += `<g class="rl">${text(p[0], p[1], r.short || r.name, 'text-anchor="middle" class="rn"')}${text(p[0], p[1], `${area(r).toFixed(1)} م²`, 'text-anchor="middle" class="ra"', 26)}${dims ? text(p[0], p[1], dims, 'text-anchor="middle" class="ra" direction="ltr" unicode-bidi="embed"', 48) : ''}</g>`;
  }
  return s;
}

// dimension chains. chainX: points along plan X at plan Y = y. chainY: points along plan Y at plan X = x.
function chainX(pts, y, after) {
  let s = line(pts[0], y, pts[pts.length - 1], y, 'class="dim"');
  pts.forEach((a, i) => {
    s += line(a - 0.07, y - 0.07, a + 0.07, y + 0.07, 'class="dimt"') + line(a, y - 0.12, a, y + 0.12, 'class="dim"');
    if (i && pts[i] - pts[i - 1] > 0.11) {
      const m = (a + pts[i - 1]) / 2, tx = P(y) + (after ? 26 : -9), ty = P(m);
      s += `<text x="${tx}" y="${ty}" text-anchor="middle" class="dt" transform="rotate(-90 ${tx} ${ty})">${f2(a - pts[i - 1])}</text>`;
    }
  });
  return s;
}
function chainY(pts, x, below) {
  let s = line(x, pts[0], x, pts[pts.length - 1], 'class="dim"');
  pts.forEach((a, i) => {
    s += line(x - 0.07, a - 0.07, x + 0.07, a + 0.07, 'class="dimt"') + line(x - 0.12, a, x + 0.12, a, 'class="dim"');
    if (i && pts[i] - pts[i - 1] > 0.11) s += text(x, (a + pts[i - 1]) / 2, f2(a - pts[i - 1]), 'text-anchor="middle" class="dt"', below ? 24 : -9);
  });
  return s;
}

export const SECTION_X = 16.5;

export function planSVG({ furniture = true, dims = true, labels = true } = {}) {
  const st = SITE.stair, L = SITE.landing;
  let s = `<svg viewBox="-165 625 1530 1345" class="plan" role="img" aria-label="المخطط المعماري للشقة مع الأبعاد بالمتر، الخلف يسار والأمام يمين"><title>المخطط المعماري</title>`;
  s += `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker><pattern id="hp" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="14" class="hatch"/></pattern></defs>`;
  // context: stair room, landing, closed pocket behind it, roof edges
  s += rect(...L, 'class="land"') + text(8.0, 7.5, 'بسطة مشتركة', 'text-anchor="middle" class="fs" dominant-baseline="central"');
  s += rect(st.x0, st.y0, st.x1, st.y1, 'class="stairp"') + text(8.8, 2.5, 'بيت الدرج', 'text-anchor="middle" class="rn"') + text(8.8, 2.5, 'مسكّر من ورا', 'text-anchor="middle" class="ra"', 26);
  s += rect(st.door[0], st.y1 - 0.08, st.door[1], st.y1 + 0.02, 'class="door"');
  s += line(6.9, 0, st.x0, 0, 'class="edge"') + line(6.9, SITE.roofD, 9.0, SITE.roofD, 'class="edge"') + line(9.0, st.y1, 9.0, 8.57, 'class="half-line"');
  s += rooms(labels);
  if (furniture) s += `<g>${furn()}</g>`;
  s += walls();
  if (dims) {
    const D = SITE.roofD;
    s += chainX([10.5, 11.35, 12.55, 15.25, 16.95, 18.0], -0.42, false) + chainX([7.5, 10.5, 18.0], -0.9, false);
    s += chainX([9.0, 10.45, 12.95, 15.6, 16.8, 18.0], D + 0.42, true) + chainX([9.0, 18.0], D + 0.9, true);
    s += chainY([0, 1.3, 3.1, 5.6, 6.6, 9.2, 10.4, D], 18.42, true) + chainY([0, D], 18.9, true);
    s += chainY([0, 5.0, 7.35, 8.3, D], 7.1, false) + chainY([0, D], 6.65, false) + chainY([8.57, D], 8.7, false);
    s += line(SECTION_X, -1.2, SECTION_X, D + 1.2, 'class="sec"');
    s += text(SECTION_X, -1.32, 'A', 'text-anchor="end" dominant-baseline="central" class="secl"') + text(SECTION_X, D + 1.32, 'A', 'text-anchor="start" dominant-baseline="central" class="secl"');
    s += `<path d="M${sx(9.4, 5.12)} ${sy(9.4, 5.12)} L${sx(9.4, 7.82)} ${sy(9.4, 7.82)} L${sx(10.42, 7.82)} ${sy(10.42, 7.82)}" class="arrow" fill="none" marker-end="url(#ah)"/>`;
  }
  return s + '</svg>';
}

// Roof / site plan, front up (as you see it when you step out of the stair door)
export function siteSVG() {
  const X = x => P(x), Y = y => P(SITE.roofD - y);
  const R = (x0, y0, x1, y1, a) => `<rect x="${X(x0)}" y="${Y(y1)}" width="${P(x1 - x0)}" height="${P(y1 - y0)}" ${a}/>`;
  const T = (x, y, t, a = '') => `<text x="${X(x)}" y="${Y(y)}" ${a}>${t}</text>`;
  const st = SITE.stair, L = SITE.landing;
  let s = `<svg viewBox="-230 -230 2240 1640" class="site" role="img" aria-label="مخطط السطح: عرضه 18 متر وعمقه 12، بيت الدرج على خط النص ولازق بالحافة الخلفية، والشقة على النصف اليمين بشكل L"><title>مخطط الموقع على السطح</title>`;
  s += `<defs><pattern id="hs" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="22" class="hatch"/></pattern>`;
  s += `<marker id="wa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker><marker id="wb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker></defs>`;
  s += R(0, 0, SITE.roofW, SITE.roofD, 'class="roof"');
  s += R(0, 0, SITE.roofW / 2, SITE.roofD, 'class="half"');
  s += `<path d="M${ENV_POLY.map(([x, y]) => `${X(x)} ${Y(y)}`).join(' L')} Z" class="apt"/>`;
  s += R(...L, 'class="land"');
  s += R(st.x0, st.y0, st.x1, st.y1, 'class="stair"');
  s += R(st.door[0], st.y1 - 0.1, st.door[1], st.y1 + 0.04, 'class="door"');
  s += R(10.44, 7.35, 10.58, 8.3, 'class="door"');
  s += `<line x1="${X(9)}" y1="${Y(8.57)}" x2="${X(9)}" y2="${Y(5)}" class="half-line"/>`;
  s += T(14.25, 6.6, 'الشقة الجديدة', 'text-anchor="middle" class="sl"') + T(14.25, 5.8, `${gross().toFixed(1)} م² إجمالي`, 'text-anchor="middle" class="ss"');
  s += T(3.75, 6.6, 'النصف الثاني', 'text-anchor="middle" class="sl"') + T(3.75, 5.8, 'مش ضمن المشروع', 'text-anchor="middle" class="ss"');
  s += T(9.0, 2.6, 'بيت الدرج', 'text-anchor="middle" class="sl" style="fill:var(--paper)"');
  s += T(9.0, SITE.roofD + 1.35, '▲ قدام (الشارع)', 'text-anchor="middle" class="sl"') + T(9.0, -1.4, 'ورا (مسكّر)', 'text-anchor="middle" class="ss"');
  s += `<path d="M${X(9.4)} ${Y(5.1)} L${X(9.4)} ${Y(7.82)} L${X(10.38)} ${Y(7.82)}" class="walk" marker-end="url(#wa)"/>`;
  s += `<path d="M${X(8.7)} ${Y(5.1)} L${X(8.7)} ${Y(6.4)} L${X(6.6)} ${Y(6.4)}" class="walk2" marker-end="url(#wb)"/>`;
  const dimH = (x0, x1, yy, lab) => `<line x1="${X(x0)}" y1="${yy}" x2="${X(x1)}" y2="${yy}" class="dim"/><line x1="${X(x0)}" y1="${yy - 14}" x2="${X(x0)}" y2="${yy + 14}" class="dim"/><line x1="${X(x1)}" y1="${yy - 14}" x2="${X(x1)}" y2="${yy + 14}" class="dim"/><text x="${X((x0 + x1) / 2)}" y="${yy - 16}" text-anchor="middle" class="dt">${lab}</text>`;
  const dimV = (y0, y1, xx, lab) => `<line x1="${xx}" y1="${Y(y0)}" x2="${xx}" y2="${Y(y1)}" class="dim"/><line x1="${xx - 14}" y1="${Y(y0)}" x2="${xx + 14}" y2="${Y(y0)}" class="dim"/><line x1="${xx - 14}" y1="${Y(y1)}" x2="${xx + 14}" y2="${Y(y1)}" class="dim"/><text x="${xx - 18}" y="${(Y(y0) + Y(y1)) / 2}" text-anchor="middle" class="dt" transform="rotate(-90 ${xx - 18} ${(Y(y0) + Y(y1)) / 2})">${lab}</text>`;
  const W = SITE.roofW, D = SITE.roofD, yb = P(D) + 90;
  s += dimH(0, W / 2, -70, f2(W / 2)) + dimH(W / 2, W, -70, f2(W / 2));
  s += dimH(0, st.x0, yb, f2(st.x0)) + dimH(st.x0, st.x1, yb, f2(st.x1 - st.x0)) + dimH(st.x1, W, yb, f2(W - st.x1));
  s += (st.y0 > 0 ? dimV(0, st.y0, -70, f2(st.y0)) : '') + dimV(st.y0, st.y1, -70, f2(st.y1 - st.y0)) + dimV(st.y1, D, -70, f2(D - st.y1));
  s += dimV(0, D, P(W) + 110, f2(D));
  return s + '</svg>';
}

// Section A-A at X = SECTION_X, looking west. Horizontal axis = plan Y (back left -> front right).
export function sectionSVG() {
  const H = WALL.h, S = WALL.slab, cx = SECTION_X, D = SITE.roofD;
  const X = y => P(y) + 60, Z = z => P(3.9 - z);
  const R = (y0, z0, y1, z1, a) => `<rect x="${X(y0)}" y="${Z(z1)}" width="${X(y1) - X(y0)}" height="${Z(z0) - Z(z1)}" ${a}/>`;
  const T = (y, z, t, a = '') => `<text x="${X(y)}" y="${Z(z)}" ${a}>${t}</text>`;
  let s = `<svg viewBox="-20 -70 1380 560" class="section" role="img" aria-label="مقطع رأسي طولي يوضح ارتفاعات السقف والسقف المستعار وطبقات العزل"><title>المقطع A-A</title>`;
  s += R(-0.6, -0.55, D + 0.6, -0.25, 'class="exist"') + T(D + 0.45, -0.46, 'بلاطة سطح الدار القائمة', 'text-anchor="end" class="ss"');
  s += R(0, -0.25, D, 0, 'class="build"');
  s += R(0, H, D, H + S, 'class="slab"') + R(0, H + S, D, H + S + 0.14, 'class="ins"');
  s += R(0, H + S, 0.2, H + S + 0.6, 'class="wx"') + R(D - 0.2, H + S, D, H + S + 0.6, 'class="wx"');
  for (const w of WALLS) {
    if (wallAxis(w) !== 'x' || cx < w.x0 || cx > w.x1) continue;
    const op = OPENINGS.find(o => o.wall === w.id && o.type === 'window' && cx >= o.a0 && cx <= o.a1);
    const cl = w.ext ? 'wx' : 'wi';
    if (!op) { s += R(w.y0, 0, w.y1, H, `class="${cl}"`); continue; }
    s += R(w.y0, 0, w.y1, op.sill, `class="${cl}"`) + R(w.y0, op.head, w.y1, H, `class="${cl}"`) + R((w.y0 + w.y1) / 2 - 0.04, op.sill, (w.y0 + w.y1) / 2 + 0.04, op.head, 'class="glz"');
  }
  const dimV = (y, z0, z1, lab) => `<line x1="${X(y)}" y1="${Z(z0)}" x2="${X(y)}" y2="${Z(z1)}" class="dim"/><line x1="${X(y) - 8}" y1="${Z(z0)}" x2="${X(y) + 8}" y2="${Z(z0)}" class="dim"/><line x1="${X(y) - 8}" y1="${Z(z1)}" x2="${X(y) + 8}" y2="${Z(z1)}" class="dim"/><text x="${X(y) + 12}" y="${Z((z0 + z1) / 2) + 8}" class="dt">${lab}</text>`;
  for (const r of ROOMS) for (const [a, b, c, d] of r.rects) {
    if (cx < a || cx > c) continue;
    if (r.ceil < H) s += R(b, r.ceil, d, r.ceil + 0.03, 'class="fc"');
    s += T((b + d) / 2, 1.25, r.short || r.name, 'text-anchor="middle" class="sl"');
  }
  s += dimV(0.7, 0, H, '2.80') + dimV(5.5, 0, WALL.low, '2.45') + dimV(8.8, 0, H, '2.80');
  s += T(D / 2, 2.95, 'سقف الشقة: إنشاء خفيف يحدده المهندس الإنشائي', 'text-anchor="middle" class="ssl"');
  s += T(D / 2, H + S + 0.3, 'عزل حراري + عزل مائي + ميول 1.5٪ لمصارف المطر', 'text-anchor="middle" class="ss"');
  s += T(D / 2, -0.17, 'طبقة أرضية جديدة + عزل مائي فوق البلاطة القائمة', 'text-anchor="middle" class="ssl"');
  s += T(0.1, 3.75, 'ورا', 'text-anchor="middle" class="ss"') + T(D - 0.1, 3.75, 'قدام', 'text-anchor="middle" class="ss"');
  return s + '</svg>';
}

// Schematic alternatives (same L envelope). Blocks [x0,y0,x1,y1,label,kind]
const BACK = [[13.72, 0.25, 17.75, 5.0, 'نوم رئيسية', 'p'], [10.75, 0.25, 13.6, 5.0, 'نوم 2', 'p'], [14.42, 6.24, 15.42, 8.27, '', 'c'], [15.54, 5.12, 17.75, 8.27, 'حمام', 'w'], [14.42, 8.39, 17.75, 11.75, 'مطبخ', 's']];
const SMALL = [[10.75, 5.12, 15.42, 6.24, 'ممر', 'c'], [10.75, 6.36, 14.3, 8.7, 'صالون', 's'], [9.25, 8.82, 14.3, 11.75, 'غرفة ضيوف', 's']];
const OPTS = {
  A: [...BACK, ...SMALL],
  B: [...BACK, [10.75, 5.12, 15.42, 6.92, 'ممر', 'c'], [10.75, 7.04, 14.3, 8.2, '', 's'], [11.37, 8.2, 14.3, 11.75, 'صالون', 's'], [7.0, 8.45, 11.25, 11.75, 'غرفة ضيوف', 's']],
  C: [[13.72, 0.25, 17.75, 3.1, 'نوم رئيسية', 'p'], [13.72, 3.1, 15.65, 5.0, '', 'p'], ...BACK.slice(1), ...SMALL, [15.77, 3.22, 17.75, 5.0, 'ماستر', 'w']]
};
const OPT_POLY = { B: [[10.5, 0], [18, 0], [18, 12], [6.75, 12], [6.75, 8.2], [10.5, 8.2]] };
export function optionSVG(k) {
  let s = `<svg viewBox="-20 655 1240 1165" class="opt" role="img" aria-label="بديل ${k}">`;
  s += rect(SITE.stair.x0, SITE.stair.y0, SITE.stair.x1, SITE.stair.y1, 'class="stairhint"');
  s += `<path d="M${(OPT_POLY[k] || ENV_POLY).map(([x, y]) => `${sx(x, y)} ${sy(x, y)}`).join(' L')} Z" class="wx"/>`;
  for (const [a, b, c, d, l, kind] of OPTS[k]) {
    s += rect(a, b, c, d, `class="o${kind}"`);
    s += text((a + c) / 2, (b + d) / 2, l, 'text-anchor="middle" dominant-baseline="central" class="ol"');
  }
  s += text(9.0, 2.5, 'درج', 'text-anchor="middle" dominant-baseline="central" class="ol" style="fill:var(--muted)!important"');
  s += line(9.0, 5.0, 9.0, 12.1, 'class="half-line"');
  return s + '</svg>';
}
