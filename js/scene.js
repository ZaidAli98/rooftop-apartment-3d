import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SITE, WALL, WALLS, OPENINGS, ROOMS, FURN, LIGHTS, VIEWS, ENV, roomAt } from './data.js';
import { wallPieces, insideSign } from './plan.js';

const H = WALL.h, S = WALL.slab, LOW = WALL.low;
let V2 = false;                       // version 2 style (evening luxury, as in the photoreal video)

/* ---------- procedural textures ---------- */
function cnv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function shade(hex, k) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); }

const TEX = {};
const DOORS = {};      // id -> { setOpen(angle) } for the walkthrough
const STAIR_LIGHT = [];
function makeTextures() {
  TEX.oak = cnv(1024, 1024, (g, w, h) => { // 8 planks across, 1 m square at repeat 1
    const n = 6, pw = w / n;
    for (let i = 0; i < n; i++) {
      const off = rnd() * h; const base = shade('#b48a5f', (rnd() - 0.5) * 0.08);
      for (const o of [off - h, off]) {
        g.fillStyle = base; g.fillRect(i * pw, o, pw, h);
        for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(80,50,25,${0.05 + rnd() * 0.08})`; g.lineWidth = 0.6 + rnd() * 1.6; g.beginPath(); const x = i * pw + rnd() * pw; g.moveTo(x, o); g.bezierCurveTo(x + (rnd() - .5) * 18, o + h * .3, x + (rnd() - .5) * 18, o + h * .7, x + (rnd() - .5) * 10, o + h); g.stroke(); }
        g.fillStyle = 'rgba(60,35,15,.55)'; g.fillRect(i * pw, o, pw, 2);
      }
      g.fillStyle = 'rgba(60,35,15,.5)'; g.fillRect(i * pw, 0, 1.5, h);
    }
  });
  TEX.oakFine = cnv(512, 512, (g, w, h) => { g.fillStyle = '#b8916a'; g.fillRect(0, 0, w, h); for (let k = 0; k < 120; k++) { g.strokeStyle = `rgba(90,55,25,${0.04 + rnd() * 0.07})`; g.lineWidth = 0.5 + rnd() * 1.5; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (rnd() - .5) * 14, w * .6, y + (rnd() - .5) * 14, w, y + (rnd() - .5) * 8); g.stroke(); } });
  const stone = (base, tilesX, tilesY, vein) => cnv(1024, 1024, (g, w, h) => {
    const tw = w / tilesX, th = h / tilesY;
    for (let i = 0; i < tilesX; i++) for (let j = 0; j < tilesY; j++) {
      g.fillStyle = shade(base, (rnd() - 0.5) * 0.035); g.fillRect(i * tw, j * th, tw, th);
      for (let k = 0; k < 25; k++) { g.fillStyle = `rgba(120,100,80,${rnd() * 0.05})`; g.fillRect(i * tw + rnd() * tw, j * th + rnd() * th, 2 + rnd() * 30, 1 + rnd() * 3); }
      if (vein) for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(110,100,90,${0.08 + rnd() * .1})`; g.lineWidth = 0.6 + rnd(); g.beginPath(); g.moveTo(i * tw + rnd() * tw, j * th); g.bezierCurveTo(i * tw + rnd() * tw, j * th + th * .4, i * tw + rnd() * tw, j * th + th * .6, i * tw + rnd() * tw, j * th + th); g.stroke(); }
    }
    g.strokeStyle = 'rgba(140,130,118,.9)'; g.lineWidth = 2;
    for (let i = 0; i <= tilesX; i++) { g.beginPath(); g.moveTo(i * tw, 0); g.lineTo(i * tw, h); g.stroke(); }
    for (let j = 0; j <= tilesY; j++) { g.beginPath(); g.moveTo(0, j * th); g.lineTo(w, j * th); g.stroke(); }
  });
  TEX.stone = stone('#ddd4c6', 1, 2, false);     // 0.6 x 1.2 tiles, repeat per 1.2 m
  TEX.bathFloor = stone('#9a948b', 2, 2, true);  // 0.6 x 0.6
  TEX.bathWall = stone('#cdbfa9', 1, 2, true);   // 0.6 x 1.2 vertical
  TEX.clad = cnv(1024, 1024, (g, w, h) => {      // Jordanian stone ashlar, 2 m square
    g.fillStyle = '#cbbd9f'; g.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) { let x = -rnd() * 200; while (x < w) { const bw = 140 + rnd() * 220; g.fillStyle = shade('#e2d5ba', (rnd() - .5) * .07); g.fillRect(x + 3, r * rh + 3, bw - 6, rh - 6); for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(150,125,90,${rnd() * .12})`; g.fillRect(x + rnd() * bw, r * rh + rnd() * rh, 2 + rnd() * 4, 2 + rnd() * 4); } x += bw; } }
  });
  TEX.fabric = cnv(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * .07})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); } });
  TEX.flute = cnv(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { const gr = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0); gr.addColorStop(0, '#7c5a3b'); gr.addColorStop(.25, '#b48d64'); gr.addColorStop(.6, '#c39d74'); gr.addColorStop(1, '#6e4f33'); g.fillStyle = gr; g.fillRect(i * 32, 0, 32, h); } });
  if (V2) makeTexturesV2();
  TEX.roof = cnv(512, 512, (g, w, h) => { g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, w, h); for (let k = 0; k < 4000; k++) { g.fillStyle = `rgba(80,70,60,${rnd() * .08})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } g.strokeStyle = 'rgba(90,85,78,.35)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); } });
}
function rep(tex, rx, ry) { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return t; }

/* ---------- materials ---------- */
const M = {};
const std2 = o => new THREE.MeshStandardMaterial(o);
function makeMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  Object.assign(M, {
    paint: std({ color: 0xefebe4, roughness: 0.92 }),
    paintSage: std({ color: 0x9aa48d, roughness: 0.9 }),
    paintSand: std({ color: 0xd8c8ae, roughness: 0.9 }),
    ceiling: std({ color: 0xf7f5f1, roughness: 0.95 }),
    plasterExt: std({ color: 0xe9e1d2, roughness: 0.95 }),
    oakSolid: std({ map: rep(TEX.oakFine, 0.8, 0.8), roughness: 0.55 }),
    oakDark: std({ color: 0x6f5038, roughness: 0.5 }),
    olive: std({ color: 0x48523e, roughness: 0.55 }),
    quartz: std({ color: 0xeeebe5, roughness: 0.25 }),
    travertine: std({ color: 0xd9cdb6, roughness: 0.6 }),
    black: std({ color: 0x1d1d1c, roughness: 0.45, metalness: 0.3 }),
    brass: std({ color: 0xb8925a, roughness: 0.32, metalness: 1 }),
    steel: std({ color: 0xc9c9c4, roughness: 0.3, metalness: 0.9 }),
    alu: std({ color: 0x2f2f2d, roughness: 0.5, metalness: 0.5 }),
    winFrame: std({ color: 0x1c1c1b, roughness: 0.38, metalness: 0.55 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdfeef0, roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
    frost: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    mirror: std({ color: 0xc9d1d0, roughness: 0.06, metalness: 0.85, envMapIntensity: 5, emissive: 0x8d948f, emissiveIntensity: 0.32 }),
    ceramic: std({ color: 0xfbfbf8, roughness: 0.15 }),
    ceramicDark: std({ color: 0x5b4636, roughness: 0.35 }),
    tv: std({ color: 0x0b0b0c, roughness: 0.15, metalness: 0.4 }),
    sofa: std({ map: TEX.fabric, color: 0xe4ddd0, roughness: 1 }),
    linen: std({ map: TEX.fabric, color: 0xf2eee6, roughness: 1 }),
    duvetM: std({ map: TEX.fabric, color: 0xe7dfd1, roughness: 1 }),
    duvetG: std({ map: TEX.fabric, color: 0xe9e2d6, roughness: 1 }),
    throwT: std({ map: TEX.fabric, color: 0xa9673f, roughness: 1 }),
    throwO: std({ map: TEX.fabric, color: 0x6f7a5c, roughness: 1 }),
    headboard: std({ map: TEX.fabric, color: 0x8b715a, roughness: 1 }),
    chairFab: std({ map: TEX.fabric, color: 0xc9b79a, roughness: 1 }),
    arm: std({ map: TEX.fabric, color: 0x6e7a5e, roughness: 1 }),
    curtain: std({ map: TEX.fabric, color: 0xf3efe7, roughness: 1, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    leaf: std({ color: 0x55693f, roughness: 0.8, flatShading: true }),
    pot: std({ color: 0xb9a58a, roughness: 0.9 }),
    clad: std({ map: rep(TEX.clad, 1 / 2.3, 1 / 2.4), roughness: 0.9 }),
    roof: std({ map: rep(TEX.roof, 0.5, 0.5), roughness: 0.95 }),
    flute: std({ map: rep(TEX.flute, 1 / 0.32, 1 / 2.8), roughness: 0.6 }),
    tank: std({ color: 0xe8e6e0, roughness: 0.5 }),
    ground: std({ color: 0xc9c0ad, roughness: 1 }),
    nbr: std({ color: 0xded3bf, roughness: 0.95 }),
    winDark: std({ color: 0x5d6a70, roughness: 0.15, metalness: 0.4 }),
    lightW: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 3 }),
    lightLine: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b0, emissiveIntensity: 2.2 })
  });
  M.bathWall = new THREE.MeshStandardMaterial({ map: rep(TEX.bathWall, 1 / 0.6, 1 / 2.4), roughness: 0.35 });
  if (V2) makeMaterialsV2();
}
const floorMat = (kind, w, d) => {
  if (V2) return floorMatV2(kind, w, d);
  if (kind === 'oak') return new THREE.MeshStandardMaterial({ map: rep(TEX.oak, w / 1.1, d / 1.1), roughness: 0.55 });
  if (kind === 'bathtile') return new THREE.MeshStandardMaterial({ map: rep(TEX.bathFloor, w / 1.2, d / 1.2), roughness: 0.4 });
  return new THREE.MeshStandardMaterial({ map: rep(TEX.stone, w / 0.6, d / 1.2), roughness: 0.28 });
};

/* ---------- helpers ---------- */
function mesh(geo, mat, x, y, z, parent, cast = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; }
function worldUV(geo, ox, oy, oz) {
  const uv = geo.attributes.uv, pos = geo.attributes.position, nrm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i) + ox, py = pos.getY(i) + oy, pz = pos.getZ(i) + oz;
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) uv.setXY(i, px, pz); else uv.setXY(i, nx > 0.5 ? pz : px, py);
  }
  return geo;
}
function box(w, h, d, mat, x, y, z, parent, cast) { return mesh(worldUV(new THREE.BoxGeometry(w, h, d), x, y, z), mat, x, y, z, parent, cast); }
function rbox(w, h, d, r, mat, x, y, z, parent) { r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001); return mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z, parent); }
function cyl(rt, rb, h, mat, x, y, z, parent, seg = 32) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, parent); }
// box from plan rect and height range
function pbox(x0, y0, x1, y1, z0, z1, mat, parent, cast = true) { return box(x1 - x0, z1 - z0, y1 - y0, mat, (x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2, parent, cast); }

function wallFaceMat(x, y) {
  const r = roomAt(x, y);
  if (!r) return M.clad;                       // outside the apartment
  if (r.id === 'bath' || r.id === 'ensuite') return M.bathWall;
  if (V2) return M.paint;
  if (r.id === 'master' && y < 0.35) return M.paintSage; // wall behind the master bed
  if (r.id === 'guest' && x < 10.85) return M.paintSand;             // wall behind bed 2
  return M.paint;
}
// wall piece box with per-face materials
function wallBox(x0, y0, x1, y1, z0, z1, parent) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, e = 0.06;
  const mats = [
    wallFaceMat(x1 + e, cy), wallFaceMat(x0 - e, cy), M.paint, M.paint,
    wallFaceMat(cx, y1 + e), wallFaceMat(cx, y0 - e)
  ];
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0), mats);
  // world-scaled UVs for textured faces
  worldUV(m.geometry, cx, (z0 + z1) / 2, cy);
  m.position.set(cx, (z0 + z1) / 2, cy); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

/* ---------- builders ---------- */
function buildWalls(G, U) {
  for (const w of WALLS) {
    const { ax, pieces } = wallPieces(w);
    const top = w.ext ? H : H;
    for (const pc of pieces) {
      const r = ax === 'x' ? [pc.a0, w.y0, pc.a1, w.y1] : [w.x0, pc.a0, w.x1, pc.a1];
      if (!pc.op) {
        const brk = [...new Set(ROOMS.flatMap(rm => rm.rects.flatMap(([a, b, c, d]) => ax === 'x' ? [a, c] : [b, d])))].filter(b => b > pc.a0 + 1e-6 && b < pc.a1 - 1e-6).sort((a, b) => a - b);
        const cuts = [pc.a0, ...brk, pc.a1];
        for (let i = 1; i < cuts.length; i++) wallBox(...(ax === 'x' ? [cuts[i - 1], w.y0, cuts[i], w.y1] : [w.x0, cuts[i - 1], w.x1, cuts[i]]), 0, top, G);
        continue;
      }
      const o = pc.op;
      if (o.type === 'window') { wallBox(...r, 0, o.sill, G); windowUnit(w, ax, o, G); }
      if (o.head < top) wallBox(...r, o.head, top, G);
      if (o.type === 'door') doorUnit(w, ax, o, G);
    }
    if (w.ext) { // band above ceiling: slab edge + parapet
      const r = [w.x0, w.y0, w.x1, w.y1];
      wallBox(...r, H, H + S + 0.15, U);
      wallBox(...r, H + S + 0.15, H + S + 0.6, U);
      pbox(w.x0 - 0.02, w.y0 - 0.02, w.x1 + 0.02, w.y1 + 0.02, H + S + 0.6, H + S + 0.64, M.travertine, U);
    }
  }
}

function windowUnit(w, ax, o, G) {
  // Modern window family: slim matte-black aluminium, sashes by style (slide / tilt / fixed),
  // quartz inner ledge, stone outer sill, ripple-fold curtains hung from a recessed ceiling track.
  const t = w.ext ? 0.25 : 0.12;
  const mid = ax === 'x' ? (w.y0 + w.y1) / 2 : (w.x0 + w.x1) / 2;
  const inside = insideSign(w);
  const len = o.a1 - o.a0, hgt = o.head - o.sill, zc = (o.sill + o.head) / 2;
  // P(a, z, l, h, depthOffset, depth, mat): a box centred at a (along wall) / z (height), offset across the wall
  const P = (a, z, l, h, off = 0, d = 0.08, mat = M.winFrame, cast = true) => ax === 'x'
    ? box(l, h, d, mat, a, z, mid + off, G, cast) : box(d, h, l, mat, mid + off, z, a, G, cast);
  const fw = 0.05;                                   // outer frame face width
  P((o.a0 + o.a1) / 2, o.sill + fw / 2, len, fw); P((o.a0 + o.a1) / 2, o.head - fw / 2, len, fw);
  P(o.a0 + fw / 2, zc, fw, hgt); P(o.a1 - fw / 2, zc, fw, hgt);
  const gm = o.frost ? M.frost : M.glass;
  const sash = (s0, s1, off) => {                    // a framed glass leaf between s0..s1 along the wall
    const sf = 0.04, l = s1 - s0, c = (s0 + s1) / 2, z0 = o.sill + fw, z1 = o.head - fw, h = z1 - z0;
    P(c, z0 + sf / 2, l, sf, off, 0.035); P(c, z1 - sf / 2, l, sf, off, 0.035);
    P(s0 + sf / 2, (z0 + z1) / 2, sf, h, off, 0.035); P(s1 - sf / 2, (z0 + z1) / 2, sf, h, off, 0.035);
    const g = P(c, (z0 + z1) / 2, l - 2 * sf, h - 2 * sf, off, 0.008, gm, false); g.receiveShadow = false;
  };
  const in0 = o.a0 + fw, in1 = o.a1 - fw;
  if (o.style === 'slide') {
    const m = (in0 + in1) / 2;
    sash(in0, m + 0.03, -0.02 * inside); sash(m - 0.03, in1, 0.02 * inside);
    P(m + 0.02, zc, 0.012, 0.16, 0.045 * inside, 0.02, M.brass);               // slim pull
  } else if (o.style === 'tilt') {
    const m = in0 + (in1 - in0) * 0.42;
    sash(in0, m, 0.01 * inside); sash(m, in1, 0);
    P(m - 0.06, zc - 0.1, 0.012, 0.14, 0.04 * inside, 0.02, M.brass);
  } else sash(in0, in1, 0);
  // inner quartz ledge and outer stone sill
  const edgeIn = ax === 'x' ? (inside > 0 ? w.y1 : w.y0) : (inside > 0 ? w.x1 : w.x0);
  const edgeOut = ax === 'x' ? (inside > 0 ? w.y0 : w.y1) : (inside > 0 ? w.x0 : w.x1);
  const ledge = (e, dir, depthIn, depthOut, z0, z1, mat) => {
    const a0 = o.a0 - 0.04, a1 = o.a1 + 0.04, v0 = Math.min(e - dir * depthIn, e + dir * depthOut), v1 = Math.max(e - dir * depthIn, e + dir * depthOut);
    if (ax === 'x') pbox(a0, v0, a1, v1, z0, z1, mat, G); else pbox(v0, a0, v1, a1, z0, z1, mat, G);
  };
  if (o.sill > 0.3) ledge(edgeIn, inside, t / 2 - 0.04, 0.03, o.sill - 0.025, o.sill, M.quartz);
  if (w.ext) ledge(edgeOut, -inside, t / 2 - 0.04, 0.05, o.sill - 0.05, o.sill, M.travertine);
  // ripple-fold curtains: floor to ceiling, 0.25 m past each side, drawn open to the edges
  if (o.curtain) {
    const room = roomAt(...(ax === 'x' ? [(o.a0 + o.a1) / 2, edgeIn + inside * 0.3] : [edgeIn + inside * 0.3, (o.a0 + o.a1) / 2]));
    const ch = (room ? room.ceil : H) - 0.02, base = edgeIn + inside * 0.1;
    const fold = (from, to) => {                     // a stack of soft folds between from..to along the wall
      const n = Math.max(4, Math.round(Math.abs(to - from) / 0.07)), step = (to - from) / n;
      for (let i = 0; i < n; i++) {
        const a = from + step * (i + 0.5), off = (i % 2 ? 0.035 : -0.005) * inside;
        if (ax === 'x') box(Math.abs(step) * 1.25, ch - 0.015, 0.018, M.curtain, a, ch / 2 + 0.008, base + off, G, false);
        else box(0.018, ch - 0.015, Math.abs(step) * 1.25, M.curtain, base + off, ch / 2 + 0.008, a, G, false);
      }
    };
    const cw = Math.min(0.42, 0.18 + len * 0.1);
    fold(o.a0 - 0.25, o.a0 - 0.25 + cw); fold(o.a1 + 0.25 - cw, o.a1 + 0.25);
    // recessed track: a thin shadow-gap slot in the ceiling
    if (ax === 'x') box(len + 0.6, 0.02, 0.09, M.black, (o.a0 + o.a1) / 2, ch + 0.01, base + inside * 0.015, G, false);
    else box(0.09, 0.02, len + 0.6, M.black, base + inside * 0.015, ch + 0.01, (o.a0 + o.a1) / 2, G, false);
  }
}

function doorUnit(w, ax, o, G) {
  const width = o.a1 - o.a0, hh = o.head - 0.01;
  const hingeA = o.hinge === 'a0' ? o.a0 : o.a1, freeA = o.hinge === 'a0' ? o.a1 : o.a0;
  const face = ax === 'x' ? (o.into > 0 ? w.y1 : w.y0) : (o.into > 0 ? w.x1 : w.x0);
  const hinge = ax === 'x' ? [hingeA, face] : [face, hingeA];
  const u = ax === 'x' ? [Math.sign(freeA - hingeA), 0] : [0, Math.sign(freeA - hingeA)];
  const n = ax === 'x' ? [0, o.into] : [o.into, 0];
  const L = width - 0.02;
  const leaf = box(L, hh, 0.045, o.id === 'D1' ? M.oakDark : o.glass ? M.frost : (V2 ? M.walnut : M.oakSolid), 0, hh / 2, 0, G);
  const h1 = box(0.02, 0.02, 0.16, M.brass, 0, 1.02, 0, G), h2 = box(0.02, 0.02, 0.16, M.brass, 0, 1.02, 0, G);
  const setOpen = ang => {                       // 0 = closed, ~1.5 = fully open
    const d = [u[0] * Math.cos(ang) + n[0] * Math.sin(ang), u[1] * Math.cos(ang) + n[1] * Math.sin(ang)];
    const nn = [-d[1], d[0]];                    // leaf normal, for the handle on each face
    leaf.position.set(hinge[0] + d[0] * L / 2, hh / 2, hinge[1] + d[1] * L / 2); leaf.rotation.y = -Math.atan2(d[1], d[0]);
    for (const [hm, sg] of [[h1, 1], [h2, -1]]) {
      hm.position.set(hinge[0] + d[0] * (L - 0.07) + nn[0] * 0.05 * sg, 1.02, hinge[1] + d[1] * (L - 0.07) + nn[1] * 0.05 * sg); hm.rotation.y = leaf.rotation.y;
    }
  };
  setOpen(o.open ?? 1.35);
  DOORS[o.id] = { setOpen, closed: o.open ?? 1.35 };
  // casing (frame) on both faces
  const t = w.ext ? 0.25 : 0.12, mid = ax === 'x' ? (w.y0 + w.y1) / 2 : (w.x0 + w.x1) / 2;
  const fm = o.id === 'D1' ? M.alu : (V2 ? M.black : M.oakSolid);
  if (ax === 'x') { box(0.04, o.head, t + 0.02, fm, o.a0 + 0.02, o.head / 2, mid, G); box(0.04, o.head, t + 0.02, fm, o.a1 - 0.02, o.head / 2, mid, G); box(width, 0.04, t + 0.02, fm, (o.a0 + o.a1) / 2, o.head - 0.02, mid, G); }
  else { box(t + 0.02, o.head, 0.04, fm, mid, o.head / 2, o.a0 + 0.02, G); box(t + 0.02, o.head, 0.04, fm, mid, o.head / 2, o.a1 - 0.02, G); box(t + 0.02, 0.04, width, fm, mid, o.head - 0.02, (o.a0 + o.a1) / 2, G); }
}

function buildFloorsCeilings(G, U) {
  for (const r of ROOMS) for (const [a, b, c, d] of r.rects) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c - a, d - b), floorMat(r.floor, c - a, d - b));
    m.rotation.x = -Math.PI / 2; m.position.set((a + c) / 2, 0.001, (b + d) / 2); m.receiveShadow = true; G.add(m);
    if (r.ceil < H) pbox(a, b, c, d, r.ceil, H, M.ceiling, U);
  }
  // floor under walls / thresholds
  for (const [a, b, c, d] of ENV) {
    pbox(a, b, c, d, -0.12, 0, M.travertine, G);
    pbox(a, b, c, d, H, H + S, M.ceiling, U);          // structural roof slab
    pbox(a, b, c, d, H + S, H + S + 0.15, M.roof, U);  // insulation + finish
  }
  // cove light line along the TV wall
  for (const tv of FURN.filter(f => f.t === 'tvwall')) {
    const cx = tv.x + tv.w / 2, cy = tv.face === '+y' ? tv.y + 0.07 : tv.y + tv.d - 0.07;
    const c = roomAt(cx, tv.face === '+y' ? tv.y + tv.d + 0.05 : tv.y - 0.05)?.ceil ?? H;
    box(tv.w - 0.1, 0.02, 0.03, M.lightLine, cx, c - 0.02, cy, U, false);
  }
}

function buildLights(G, U, list) {
  for (const L of LIGHTS) {
    const r = roomAt(L.x, L.y); let c = r ? r.ceil : H;
    if (V2) { if (L.k === 'pendant') { pendantV2(L, c, U, list); continue; } c = trayCeilAt(L.x, L.y, c); }
    if (L.k === 'pendant') {
      cyl(0.005, 0.005, c - 1.55, M.black, L.x, (c + 1.55) / 2, L.y, U, 6);
      const sh = cyl(0.12, 0.28, 0.24, M.brass, L.x, 1.55, L.y, U); sh.material = M.brass;
      cyl(0.25, 0.25, 0.01, M.lightW, L.x, 1.43, L.y, U).castShadow = false;
      const pl = new THREE.PointLight(0xffd9a6, 3.2, 0, 2); pl.position.set(L.x, 1.3, L.y); U.add(pl); list.push(pl);
    } else {
      cyl(0.045, 0.045, 0.01, M.lightW, L.x, c - 0.006, L.y, U, 20).castShadow = false;
      const pl = new THREE.SpotLight(0xffe2bc, 7, 0, 1.15, 0.9, 2); pl.position.set(L.x, c - 0.03, L.y); pl.target.position.set(L.x, 0, L.y); U.add(pl, pl.target); list.push(pl);
    }
  }
}

/* ---------- furniture ---------- */
function F_bed(f, G) {
  const g = new THREE.Group(); G.add(g);
  const alongY = f.head === '-y';
  const L = alongY ? f.d : f.w, Wd = alongY ? f.w : f.d;
  const master = f.room === 'master';
  rbox(L, 0.28, Wd, 0.02, master ? M.oakSolid : M.headboard, L / 2, 0.14, 0, g);
  rbox(L - 0.06, 0.24, Wd - 0.06, 0.06, M.linen, L / 2, 0.4, 0, g);
  rbox(L * 0.66, 0.08, Wd + 0.04, 0.04, master ? M.duvetM : M.duvetG, L * 0.66, 0.5, 0, g);
  rbox(0.4, 0.06, Wd + 0.06, 0.03, master ? M.throwO : M.throwT, L * 0.85, 0.55, 0, g);
  const np = Wd > 1.5 ? 2 : 1;
  for (let i = 0; i < np; i++) rbox(0.38, 0.14, Wd / np - 0.12, 0.06, M.linen, 0.3, 0.6, -Wd / 2 + Wd / np * (i + 0.5), g);
  rbox(0.08, master ? 1.15 : 1.0, Wd + (master ? 0.5 : 0.2), 0.03, M.headboard, -0.04 + 0.04, master ? 0.58 : 0.5, 0, g);
  if (alongY) { g.rotation.y = -Math.PI / 2; g.position.set(f.x + f.w / 2, 0, f.y); }
  else g.position.set(f.x, 0, f.y + f.d / 2);
}
function F_wardrobe(f, G, h = 2.4) {
  pbox(f.x, f.y, f.x + f.w, f.y + f.d, 0, h, M.oakSolid, G);
  const alongY = f.d > f.w; const len = alongY ? f.d : f.w; const n = Math.max(2, Math.round(len / 0.6));
  const fx = f.face === '+x' ? f.x + f.w + 0.003 : f.face === '-x' ? f.x - 0.003 : null;
  const fy = f.face === '+y' ? f.y + f.d + 0.003 : f.face === '-y' ? f.y - 0.003 : null;
  for (let i = 1; i < n; i++) {
    const a = (alongY ? f.y : f.x) + len * i / n;
    if (fx !== null) box(0.006, h - 0.02, 0.006, M.oakDark, fx, h / 2, a, G, false); else box(0.006, h - 0.02, 0.006, M.oakDark, a, h / 2, fy, G, false);
  }
  for (let i = 0; i < n; i++) {
    const a = (alongY ? f.y : f.x) + len * (i + 0.5) / n + ((i % 2) ? -1 : 1) * (len / n * 0.38);
    if (fx !== null) box(0.02, 0.5, 0.02, M.brass, fx + Math.sign(fx - f.x - f.w / 2) * 0.015, 1.05, a, G); else box(0.02, 0.5, 0.02, M.brass, a, 1.05, fy + Math.sign(fy - f.y - f.d / 2) * 0.015, G);
  }
}
function F_sofa(f, G) {
  const g = new THREE.Group(); G.add(g);
  const side = f.back === '-x' || f.back === '+x';
  const L = side ? f.d : f.w, D = side ? f.w : f.d;
  rbox(L, 0.22, D, 0.04, M.sofa, 0, 0.17, 0, g);
  rbox(L, 0.04, D - 0.02, 0.01, M.black, 0, 0.03, 0, g);
  const n = 3, cw = (L - 0.36) / n;
  for (let i = 0; i < n; i++) rbox(cw - 0.02, 0.16, D - 0.28, 0.07, M.sofa, -L / 2 + 0.18 + cw * (i + 0.5), 0.36, -0.1, g);
  for (let i = 0; i < n; i++) rbox(cw - 0.03, 0.42, 0.2, 0.09, M.sofa, -L / 2 + 0.18 + cw * (i + 0.5), 0.58, D / 2 - 0.2, g);
  rbox(0.18, 0.62, D, 0.07, M.sofa, -L / 2 + 0.09, 0.36, 0, g); rbox(0.18, 0.62, D, 0.07, M.sofa, L / 2 - 0.09, 0.36, 0, g);
  rbox(0.42, 0.4, 0.14, 0.07, M.throwT, -L / 2 + 0.45, 0.6, D / 2 - 0.36, g).rotation.z = 0.12;
  rbox(0.42, 0.4, 0.14, 0.07, M.throwO, L / 2 - 0.45, 0.6, D / 2 - 0.36, g).rotation.z = -0.12;
  rbox(0.38, 0.36, 0.13, 0.06, M.linen, L / 2 - 0.85, 0.58, D / 2 - 0.36, g);
  g.position.set(f.x + f.w / 2, 0, f.y + f.d / 2);
  g.rotation.y = f.back === '-y' ? Math.PI : f.back === '-x' ? -Math.PI / 2 : f.back === '+x' ? Math.PI / 2 : 0;
}
function F_armchair(f, G) {
  const g = new THREE.Group(); G.add(g); const s = Math.min(f.w, f.d);
  rbox(s, 0.4, s, 0.08, M.arm, 0, 0.22, 0, g);
  rbox(0.16, 0.42, s, 0.07, M.arm, -s / 2 + 0.08, 0.56, 0, g);
  rbox(s, 0.2, 0.14, 0.06, M.arm, 0, 0.5, -s / 2 + 0.07, g); rbox(s, 0.2, 0.14, 0.06, M.arm, 0, 0.5, s / 2 - 0.07, g);
  g.position.set(f.x + f.w / 2, 0, f.y + f.d / 2);
  g.rotation.y = f.back === '+x' ? Math.PI : 0;
}
function F_chair(f, G) {
  const g = new THREE.Group(); G.add(g);
  rbox(0.44, 0.07, 0.42, 0.03, M.chairFab, 0, 0.46, 0, g);
  rbox(0.42, 0.36, 0.06, 0.03, M.chairFab, 0, 0.7, -0.19, g);
  for (const [a, b] of [[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]]) cyl(0.014, 0.012, 0.44, M.oakDark, a, 0.22, b, g, 8);
  g.position.set(f.x + f.w / 2, 0, f.y + f.d / 2);
  g.rotation.y = f.face === '-y' ? Math.PI : f.face === '+x' ? Math.PI / 2 : f.face === '-x' ? -Math.PI / 2 : 0;
}
function F_table(f, G, h = 0.75, mat = M.oakSolid) {
  rbox(f.w, 0.04, f.d, 0.015, mat, f.x + f.w / 2, h - 0.02, f.y + f.d / 2, G);
  for (const [a, b] of [[0.1, 0.1], [f.w - 0.1, 0.1], [0.1, f.d - 0.1], [f.w - 0.1, f.d - 0.1]]) box(0.04, h - 0.04, 0.04, M.black, f.x + a, (h - 0.04) / 2, f.y + b, G);
}
function frame(f) {
  const alongX = f.face === '+y' || f.face === '-y';
  const L = alongX ? f.w : f.d, D = alongX ? f.d : f.w;
  const sg = f.face === '+x' || f.face === '+y' ? 1 : -1;
  const wall = f.face === '+x' ? f.x : f.face === '-x' ? f.x + f.w : f.face === '+y' ? f.y : f.y + f.d;
  const u0 = alongX ? f.x : f.y;
  const P = (a0, a1, v0, v1, z0, z1, mat, cast = true) => {
    const w0 = wall + sg * v0, w1 = wall + sg * v1;
    return alongX ? pbox(u0 + a0, Math.min(w0, w1), u0 + a1, Math.max(w0, w1), z0, z1, mat, G_cur, cast)
                  : pbox(Math.min(w0, w1), u0 + a0, Math.max(w0, w1), u0 + a1, z0, z1, mat, G_cur, cast);
  };
  const pt = (a, v) => alongX ? [u0 + a, wall + sg * v] : [wall + sg * v, u0 + a];
  return { L, D, P, pt, alongX };
}
let G_cur = null;
function F_counter(f, G) {
  G_cur = G; const { L, D, P, pt } = frame(f);
  P(0.03, L - 0.03, 0.03, D - 0.03, 0, 0.1, M.black);
  P(0, L, 0, D, 0.1, 0.88, M.olive);
  P(0, L, 0, D, 0.88, 0.92, M.quartz);
  const n = Math.max(1, Math.round(L / 0.6));
  for (let i = 0; i <= n; i++) P(L * i / n - 0.002, L * i / n + 0.002, D, D + 0.004, 0.1, 0.88, M.black, false);
  for (let i = 0; i < n; i++) P(L * (i + 0.5) / n - 0.15, L * (i + 0.5) / n + 0.15, D, D + 0.015, 0.79, 0.805, M.brass);
  P(0, L, 0, 0.02, 0.92, f.sink ? 1.04 : 1.5, M.travertine);
  const c = L / 2;
  if (f.cooktop) { // hob, hood and wall units against the wall
    P(c - 0.3, c + 0.3, 0.06, 0.56, 0.921, 0.928, M.tv);
    P(c - 0.45, c + 0.45, 0, 0.5, 1.62, 1.72, M.black);
    P(c - 0.15, c + 0.15, 0, 0.28, 1.72, H, M.black);
    if (c - 0.47 > 0.05) P(0, c - 0.47, 0, 0.36, 1.55, 2.35, M.oakSolid);
    if (L - c - 0.47 > 0.05) P(c + 0.47, L, 0, 0.36, 1.55, 2.35, M.oakSolid);
  }
  if (f.sink) { // sink under the window
    P(c - 0.37, c + 0.37, 0.1, D - 0.12, 0.905, 0.925, M.black);
    P(c - 0.012, c + 0.012, 0.06, 0.09, 0.92, 1.24, M.black);
    P(c - 0.012, c + 0.012, 0.08, 0.28, 1.22, 1.24, M.black);
  }
}
function F_tall(f, G, fridge) { // front at the face side
  G_cur = G; const { L, D, P } = frame(f);
  if (fridge) { P(0, L, 0, D - 0.02, 0, 2.05, M.steel); P(L - 0.1, L - 0.08, D - 0.02, D, 0.95, 1.45, M.black); P(0, L, 0, D, 2.05, 2.35, M.oakSolid); return; }
  P(0, L, 0, D, 0, 2.35, M.oakSolid);
  P(0.03, L - 0.03, D, D + 0.005, 0.85, 1.45, M.tv);
  P(L / 2 - 0.22, L / 2 + 0.22, D, D + 0.02, 1.47, 1.49, M.brass);
}
function F_closet(f, G) {
  F_wardrobe(f, G, LOW - 0.04);
  if (!f.louvre) return;
  const fx = f.face === '+x' ? f.x + f.w + 0.004 : f.x - 0.004;
  for (let i = 0; i < 8; i++) box(0.008, 0.01, f.d * 0.8, M.oakDark, fx, 1.6 + i * 0.07, f.y + f.d / 2, G, false);
}
function F_vanity(f, G) { // wall at y1 (face -y) or at y0 (face +y)
  const x1 = f.x + f.w, y1 = f.y + f.d, cx = f.x + f.w / 2, up = f.face === '+y';
  const wy = up ? f.y : y1, s = up ? 1 : -1;
  pbox(f.x, f.y, x1, y1, 0.42, 0.82, M.oakSolid, G);
  pbox(f.x - 0.02, Math.min(f.y, f.y - (up ? 0 : 0.02)), x1 + 0.02, Math.max(y1, y1 + (up ? 0.02 : 0)), 0.82, 0.85, M.travertine, G);
  cyl(0.2, 0.17, 0.13, M.ceramic, cx, 0.915, (f.y + y1) / 2 + s * 0.02, G);
  cyl(0.012, 0.012, 0.32, M.black, cx, 1.0, wy + s * 0.05, G, 12); box(0.02, 0.02, 0.15, M.black, cx, 1.15, wy + s * 0.12, G);
  pbox(f.x + 0.1, Math.min(wy, wy + s * 0.02), x1 - 0.1, Math.max(wy, wy + s * 0.02), 1.1, 1.95, M.mirror, G);
  box(f.w - 0.2, 0.02, 0.02, M.lightLine, cx, 1.97, wy + s * 0.03, G, false);
}
function F_wc(f, G) {
  const y1 = f.y + f.d;
  pbox(f.x - 0.1, y1 - 0.2, f.x + f.w + 0.1, y1, 0, 1.1, M.bathWall, G);
  pbox(f.x + 0.11, y1 - 0.205, f.x + f.w - 0.11, y1 - 0.2, 0.92, 1.05, M.black, G);
  rbox(0.38, 0.34, 0.54, 0.14, M.ceramic, f.x + f.w / 2, 0.4, y1 - 0.47, G);
  rbox(0.38, 0.03, 0.52, 0.012, M.ceramic, f.x + f.w / 2, 0.585, y1 - 0.47, G);
}
function F_shower(f, G) {
  const x1 = f.x + f.w, y1 = f.y + f.d, cx = f.x + f.w / 2;
  if (f.glass === 'x0') { // fixed glass on the west side, open at the front end
    box(0.012, 2.0, 1.1, M.glass, f.x, 1.0, f.y + 0.55, G, false); box(0.02, 0.02, 1.1, M.black, f.x, 2.0, f.y + 0.55, G);
    cyl(0.15, 0.15, 0.015, M.black, cx, LOW - 0.03, f.y + 0.75, G); cyl(0.01, 0.01, 0.1, M.black, cx, LOW - 0.08, f.y + 0.75, G, 8);
    pbox(x1 - 0.2, f.y + 0.25, x1 - 0.12, y1 - 0.25, 0.002, 0.006, M.black, G, false);
    pbox(x1 - 0.08, f.y + 0.6, x1, f.y + 1.2, 1.0, 1.35, M.travertine, G);
    return;
  }
  box(1.1, 2.0, 0.012, M.glass, x1 - 0.55, 1.0, y1, G, false);
  box(1.1, 0.02, 0.02, M.black, x1 - 0.55, 2.0, y1, G);
  cyl(0.15, 0.15, 0.015, M.black, cx, LOW - 0.03, f.y + 0.45, G); cyl(0.01, 0.01, 0.1, M.black, cx, LOW - 0.08, f.y + 0.45, G, 8);
  pbox(f.x + 0.25, f.y + 0.12, x1 - 0.25, f.y + 0.2, 0.002, 0.006, M.black, G, false);
  pbox(f.x + 0.25, f.y, f.x + 0.85, f.y + 0.08, 1.0, 1.35, M.travertine, G);
}
function F_tvwall(f, G) { // slatted oak wall with floating console and screen
  G_cur = G; const { L, D, P } = frame(f);
  P(0, L, 0, 0.04, 0, H, M.flute);
  P(0.35, L - 0.35, 0.04, D, 0.25, 0.6, M.olive);
  P(0.35, L - 0.35, 0.04, D, 0.6, 0.62, M.travertine);
  const tv = f.tv || 0.73; P(L / 2 - tv, L / 2 + tv, 0.04, 0.08, 0.95, 0.95 + tv * 1.137, M.tv);
  P(0.4, L - 0.4, D - 0.01, D, 0.235, 0.247, M.lightLine, false);
  P(0.62, 0.78, 0.12, 0.28, 0.62, 0.94, M.pot);
  P(L - 0.82, L - 0.57, 0.12, 0.3, 0.62, 0.68, M.oakDark);
}
function F_plant(f, G) {
  const cx = f.x + f.w / 2, cy = f.y + f.d / 2, r = f.w / 2;
  cyl(r * 0.85, r * 0.7, 0.42, M.pot, cx, 0.21, cy, G);
  const n = 22; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 6, rr = r * (0.2 + rnd() * 0.9); const m = mesh(new THREE.IcosahedronGeometry(r * (0.22 + rnd() * 0.2), 1), M.leaf, cx + Math.cos(a) * rr, 0.75 + rnd() * 0.9, cy + Math.sin(a) * rr, G); m.rotation.set(rnd() * 3, rnd() * 3, 0); }
  cyl(0.015, 0.02, 1.1, M.oakDark, cx, 0.9, cy, G, 6);
}
function F_lamp(f, G, list) {
  const cx = f.x + f.w / 2, cy = f.y + f.d / 2;
  cyl(0.14, 0.14, 0.02, M.black, cx, 0.01, cy, G); cyl(0.01, 0.01, 1.45, M.black, cx, 0.74, cy, G, 8);
  const s = cyl(0.17, 0.2, 0.26, M.linen, cx, 1.5, cy, G); s.castShadow = false;
  const pl = new THREE.PointLight(0xffcf96, 1.6, 0, 2); pl.position.set(cx, 1.42, cy); G.add(pl); list.push(pl);
}
function artTex(k) {                            // modern abstract canvas: arches and organic forms in the house palette
  const pals = [['#e9e0d2', '#b5693f', '#6f7a5c', '#d6c3a3', '#2f2b27'], ['#efe8dd', '#8b715a', '#c9a27a', '#9aa48d', '#3b3631'], ['#e6ddd0', '#a65f3c', '#d9c7a8', '#4c5444', '#f4efe8']];
  const P = pals[k % pals.length];
  return cnv(512, 640, (g, w, h) => {
    g.fillStyle = P[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(90,70,50,${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.fillStyle = P[3]; g.beginPath(); g.ellipse(w * 0.62, h * 0.34, w * 0.26, w * 0.26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = P[1]; g.beginPath(); g.moveTo(w * 0.18, h * 0.9); g.lineTo(w * 0.18, h * 0.5); g.arc(w * 0.38, h * 0.5, w * 0.2, Math.PI, 0); g.lineTo(w * 0.58, h * 0.9); g.fill();
    g.fillStyle = P[2]; g.beginPath(); g.moveTo(w * 0.5, h * 0.9); g.bezierCurveTo(w * 0.55, h * 0.6, w * 0.85, h * 0.62, w * 0.86, h * 0.9); g.fill();
    g.strokeStyle = P[4]; g.lineWidth = 5; g.beginPath(); g.arc(w * 0.3, h * 0.24, w * 0.09, 0.2, Math.PI * 1.6); g.stroke();
  });
}
function F_art(f, G) {                           // framed canvas on a wall; f.face = direction it looks
  G_cur = G; const { L, P } = frame(f); const z0 = f.z0 ?? 1.3, z1 = f.z1 ?? 2.1;
  P(0, L, 0, 0.035, z0, z1, M.oakDark);
  const m = std2({ map: artTex(f.k || 0), roughness: 0.9 });
  const [x, z] = frame(f).pt(L / 2, 0.037);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.06, z1 - z0 - 0.06), m);
  pl.position.set(x, (z0 + z1) / 2, z); pl.rotation.y = { '+x': Math.PI / 2, '-x': -Math.PI / 2, '+y': 0, '-y': Math.PI }[f.face]; pl.receiveShadow = true; G.add(pl);
}
function F_roundcoffee(f, G) {                   // round travertine drum table
  const cx = f.x + f.w / 2, cy = f.y + f.d / 2, r = f.w / 2;
  cyl(r, r, 0.05, M.travertine, cx, 0.385, cy, G, 64); cyl(r * 0.62, r * 0.66, 0.36, M.travertine, cx, 0.18, cy, G, 48);
  cyl(0.06, 0.05, 0.16, M.ceramicDark, cx - 0.1, 0.49, cy, G, 24); cyl(0.11, 0.11, 0.03, M.oakDark, cx + 0.12, 0.425, cy + 0.05, G, 32);
  rbox(0.24, 0.04, 0.17, 0.005, M.throwO, cx + 0.12, 0.465, cy + 0.05, G);
}
function F_simple(f, G, h, mat) { rbox(f.w, h, f.d, 0.015, mat, f.x + f.w / 2, h / 2, f.y + f.d / 2, G); }

function buildFurniture(G, list) {
  if (V2) return buildFurnitureV2(G, list);
  for (const f of FURN) {
    switch (f.t) {
      case 'bed': F_bed(f, G); break;
      case 'wardrobe': F_wardrobe(f, G); break;
      case 'closet': F_closet(f, G); break;
      case 'sofa': F_sofa(f, G); break;
      case 'armchair': F_armchair(f, G); break;
      case 'chair': F_chair(f, G); break;
      case 'table': F_table(f, G); break;
      case 'desk': F_table(f, G, 0.75, M.oakSolid); break;
      case 'coffee': rbox(f.w, 0.06, f.d, 0.03, M.travertine, f.x + f.w / 2, 0.38, f.y + f.d / 2, G); rbox(f.w - 0.4, 0.35, f.d - 0.3, 0.02, M.travertine, f.x + f.w / 2, 0.175, f.y + f.d / 2, G); break;
      case 'nightstand': F_simple(f, G, 0.5, M.oakSolid); cyl(0.07, 0.09, 0.05, M.brass, f.x + f.w / 2, 0.53, f.y + f.d / 2, G); { const sh = cyl(0.09, 0.12, 0.16, M.linen, f.x + f.w / 2, 0.82, f.y + f.d / 2, G); sh.castShadow = false; cyl(0.008, 0.008, 0.26, M.brass, f.x + f.w / 2, 0.66, f.y + f.d / 2, G, 6); const pl = new THREE.PointLight(0xffcf96, 0.5, 0, 2); pl.position.set(f.x + f.w / 2, 0.78, f.y + f.d / 2); G.add(pl); list.push(pl); } break;
      case 'shoecab': { G_cur = G; const fr = frame(f); fr.P(0, fr.L, 0, fr.D, 0.225, 0.975, M.oakSolid);
          const [mx, mz] = fr.pt(fr.L / 2, 0.008); const m = cyl(0.3, 0.3, 0.01, M.mirror, mx, 1.6, mz, G, 48), [bx, bz] = fr.pt(fr.L / 2, 0.004), b = cyl(0.32, 0.32, 0.008, M.brass, bx, 1.6, bz, G, 48);
          if (fr.alongX) { m.rotation.x = Math.PI / 2; b.rotation.x = Math.PI / 2; } else { m.rotation.z = Math.PI / 2; b.rotation.z = Math.PI / 2; } } break;
      case 'fridge': F_tall(f, G, true); break;
      case 'tall': F_tall(f, G, false); break;
      case 'counter': F_counter(f, G); break;
      case 'vanity': F_vanity(f, G); break;
      case 'wc': F_wc(f, G); break;
      case 'shower': F_shower(f, G); break;
      case 'tvwall': F_tvwall(f, G); break;
      case 'rug': { const m = rbox(f.w, 0.012, f.d, 0.005, new THREE.MeshStandardMaterial({ map: TEX.fabric, color: f.color, roughness: 1 }), f.x + f.w / 2, 0.006, f.y + f.d / 2, G); m.castShadow = false; break; }
      case 'plant': F_plant(f, G); break;
      case 'art': F_art(f, G); break;
      case 'roundcoffee': F_roundcoffee(f, G); break;
      case 'lamp': F_lamp(f, G, list); break;
    }
  }
}

/* ---------- context: roof, stair room, building ---------- */
function buildContext(C, U) {
  const yTop = -0.12, RW = SITE.roofW, RD = SITE.roofD;
  const bH = SITE.floorsBelow * SITE.floorH, gy = yTop - 0.3 - bH;
  pbox(0, 0, RW, RD, yTop - 0.3, yTop, M.roof, C);
  // the house below (one storey) on a plinth
  pbox(-0.05, -0.05, RW + 0.05, RD + 0.05, gy + 0.45, yTop - 0.3, M.clad, C);
  pbox(-0.15, -0.15, RW + 0.15, RD + 0.15, gy, gy + 0.45, M.travertine, C);
  pbox(-0.12, -0.12, RW + 0.12, RD + 0.12, yTop - 0.42, yTop - 0.27, M.travertine, C);
  const z0 = gy + 1.35;
  for (const x of [1.2, 4.6, 11.6, 15.0]) pbox(x, RD + 0.04, x + 1.8, RD + 0.1, z0, z0 + 1.55, M.winDark, C);
  for (const y of [1.4, 5.2, 8.9]) { pbox(RW + 0.04, y, RW + 0.1, y + 1.6, z0, z0 + 1.5, M.winDark, C); pbox(-0.1, y, -0.04, y + 1.6, z0, z0 + 1.5, M.winDark, C); }
  const hx = RW / 2;
  pbox(hx - 0.7, RD + 0.04, hx + 0.7, RD + 0.1, gy + 0.45, gy + 2.85, M.oakDark, C);   // front door of the house
  pbox(hx - 1.1, RD, hx + 1.1, RD + 1.4, gy + 2.95, gy + 3.05, M.travertine, C);       // canopy
  for (let i = 0; i < 3; i++) pbox(hx - 1.0, RD + 1.4 + i * 0.35, hx + 1.0, RD + 1.75 + i * 0.35, gy, gy + 0.45 - i * 0.15, M.travertine, C);
  // parapet on the free roof edges (left half)
  const ph = SITE.parapetH, pt = SITE.parapetT;
  pbox(0, 0, pt, RD, yTop, yTop + ph, M.clad, C);
  pbox(0, 0, RW / 2, pt, yTop, yTop + ph, M.clad, C);
  pbox(0, RD - pt, RW / 2, RD, yTop, yTop + ph, M.clad, C);
  for (const [a, b, c, d] of [[0, 0, pt, RD], [0, 0, RW / 2, pt], [0, RD - pt, RW / 2, RD]]) pbox(a - 0.02, b - 0.02, c + 0.02, d + 0.02, yTop + ph, yTop + ph + 0.05, M.travertine, C);
  // stair room
  const st = SITE.stair, sH = 2.75;
  {
    const t = 0.2, z1 = yTop + sH, dz = yTop + 2.15;
    pbox(st.x0, st.y0, st.x0 + t, st.y1, yTop, z1, M.clad, C); pbox(st.x1 - t, st.y0, st.x1, st.y1, yTop, z1, M.clad, C);
    pbox(st.x0, st.y0, st.x1, st.y0 + t, yTop, z1, M.clad, C);
    pbox(st.x0, st.y1 - t, st.door[0], st.y1, yTop, z1, M.clad, C); pbox(st.door[1], st.y1 - t, st.x1, st.y1, yTop, z1, M.clad, C);
    pbox(st.door[0], st.y1 - t, st.door[1], st.y1, dz, z1, M.clad, C);
    pbox(st.x0 + t, st.y0 + t, st.x1 - t, st.y1 - t, z1 - 0.12, z1, M.ceiling, C);           // ceiling inside
    pbox(st.x0 - 0.05, st.y0 - 0.05, st.x1 + 0.02, st.y1 + 0.05, z1, z1 + 0.15, M.travertine, C);
    // inner plaster faces
    pbox(st.x0 + t, st.y0 + t, st.x0 + t + 0.01, st.y1 - t, yTop, z1 - 0.12, M.paint, C); pbox(st.x1 - t - 0.01, st.y0 + t, st.x1 - t, st.y1 - t, yTop, z1 - 0.12, M.paint, C);
    pbox(st.x0 + t, st.y0 + t, st.x1 - t, st.y0 + t + 0.01, yTop, z1 - 0.12, M.paint, C);
    pbox(st.x0 + t, st.y1 - t - 0.01, st.door[0] - 0.05, st.y1 - t, yTop, z1 - 0.12, M.paint, C); pbox(st.door[1] + 0.05, st.y1 - t - 0.01, st.x1 - t, st.y1 - t, yTop, z1 - 0.12, M.paint, C);
    pbox(st.door[0] - 0.05, st.y1 - t - 0.01, st.door[1] + 0.05, st.y1 - t, dz + 0.05, z1 - 0.12, M.paint, C);
    // landing at the top, then a flight going down towards the back (only the top steps are seen)
    const lx0 = st.x0 + t, lx1 = st.x1 - t;
    pbox(lx0, st.y1 - 1.6, lx1, st.y1 - t, yTop - 0.02, yTop, M.travertine, C);
    for (let i = 0; i < 9; i++) { const y1 = st.y1 - 1.6 - i * 0.28; pbox(lx0 + 1.3, y1 - 0.28, lx1, y1, yTop - 0.17 * (i + 1) - 0.02, yTop - 0.17 * (i + 1), M.travertine, C); }
    pbox(lx0, st.y0 + t, lx0 + 1.25, st.y1 - 1.6, yTop - 0.02, yTop, M.travertine, C);      // landing beside the flight
    pbox(lx0 + 1.25, st.y0 + t, lx0 + 1.3, st.y1 - 1.6, yTop, yTop + 0.95, M.glass, C, false); // glass balustrade
    pbox(lx0 + 1.24, st.y0 + t, lx0 + 1.31, st.y1 - 1.6, yTop + 0.95, yTop + 0.99, M.brass, C);
    cyl(0.16, 0.16, 0.02, M.lightW, (st.x0 + st.x1) / 2, z1 - 0.13, st.y1 - 1.0, C, 24).castShadow = false;
    const sl = new THREE.PointLight(0xffd9a6, 2.2, 0, 2); sl.position.set((st.x0 + st.x1) / 2, z1 - 0.4, st.y1 - 1.0); C.add(sl); STAIR_LIGHT.push(sl);
    // the door: hinge on the west jamb, opens out onto the landing
    pbox(st.door[0] - 0.05, st.y1 - t - 0.01, st.door[0], st.y1 + 0.01, yTop, dz + 0.05, M.alu, C); pbox(st.door[1], st.y1 - t - 0.01, st.door[1] + 0.05, st.y1 + 0.01, yTop, dz + 0.05, M.alu, C);
    pbox(st.door[0] - 0.05, st.y1 - t - 0.01, st.door[1] + 0.05, st.y1 + 0.01, dz, dz + 0.05, M.alu, C);
    const L = st.door[1] - st.door[0] - 0.01, hh = dz - yTop - 0.01;
    const leaf = box(L, hh, 0.05, M.alu, 0, 0, 0, C), hd = box(0.02, 0.02, 0.18, M.steel, 0, 0, 0, C);
    const hx = st.door[0], hy = st.y1;
    const setOpen = a => {                     // opens outwards (+y)
      const d = [Math.cos(a), Math.sin(a)];
      leaf.position.set(hx + d[0] * L / 2, yTop + hh / 2, hy + d[1] * L / 2 - 0.03 * Math.cos(a)); leaf.rotation.y = -a;
      hd.position.set(hx + d[0] * (L - 0.08) - d[1] * 0.06, yTop + 1.05, hy + d[1] * (L - 0.08) + d[0] * 0.06 - 0.03 * Math.cos(a)); hd.rotation.y = -a;
    };
    setOpen(0); DOORS.S1 = { setOpen, closed: 0 };
  }
  // water tanks + solar heater of the house (left half, back)
  for (const x of [0.9, 2.2]) { cyl(0.55, 0.55, 1.3, M.tank, x, yTop + 0.75, 1.2, C); pbox(x - 0.5, 0.7, x + 0.5, 1.7, yTop, yTop + 0.1, M.travertine, C); }
  { const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 1.9), M.winDark); p.position.set(1.4, yTop + 0.8, 4.3); p.rotation.x = 0.6; p.castShadow = true; C.add(p); }
  // apartment entrance on its side wall, beside the stair door (not facing it)
  pbox(9.7, 7.05, 10.5, 8.5, 2.62, 2.7, M.alu, C);
  box(0.02, 0.01, 1.1, M.lightLine, 9.77, 2.61, 7.8, C, false);
  pbox(10.46, 7.1, 10.5, 7.25, 1.75, 2.1, M.lightW, C, false);
  pbox(9.9, 5.35, 10.45, 6.25, yTop, 0.5, M.pot, C);
  for (let i = 0; i < 5; i++) mesh(new THREE.IcosahedronGeometry(0.22, 0), M.leaf, 10.17 + (rnd() - .5) * .2, 0.7 + rnd() * .3, 5.5 + i * 0.16, C);
  // apartment roof equipment
  for (let i = 0; i < 2; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 1.9), M.winDark); p.position.set(15.15 + i * 1.15, H + S + 0.8, 1.85); p.rotation.x = 0.7; p.castShadow = true; U.add(p); }
  cyl(0.25, 0.25, 1.9, M.tank, 15.75, H + S + 1.5, 0.85, U).rotation.z = Math.PI / 2;
  for (const x of [11.45, 12.6]) pbox(x, 0.55, x + 0.85, 0.85, H + S + 0.15, H + S + 0.8, M.tank, U);
  // garden, boundary wall, gate, street, trees, neighbours
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M.ground); gr.rotation.x = -Math.PI / 2; gr.position.y = gy; gr.receiveShadow = true; C.add(gr);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(RW + 7.4, RD + 11.4), new THREE.MeshStandardMaterial({ color: 0xa3b27f, roughness: 1 })); grass.rotation.x = -Math.PI / 2; grass.position.set(RW / 2, gy + 0.01, RD / 2 + 0.5); grass.receiveShadow = true; C.add(grass);
  const FY = RD + 6.3, EX = RW + 3.8;
  pbox(hx - 1.3, RD + 0.2, hx + 1.3, FY + 0.3, gy, gy + 0.03, M.travertine, C);
  for (const [a, b, c, d] of [[-3.8, -5.3, EX, -5.0], [-3.8, -5.3, -3.5, FY + 0.3], [EX - 0.3, -5.3, EX, FY + 0.3], [-3.8, FY, hx - 1.7, FY + 0.3], [hx + 1.7, FY, EX, FY + 0.3]]) pbox(a, b, c, d, gy, gy + 1.8, M.clad, C);
  pbox(hx - 1.7, FY + 0.12, hx + 1.7, FY + 0.18, gy, gy + 1.9, M.alu, C);
  pbox(-60, FY + 0.9, 60, FY + 8.7, gy, gy + 0.02, M.black, C);
  for (const [x, z, r] of [[-2.2, RD + 3.5, 1.5], [RW + 1.8, RD + 3.0, 1.7], [RW + 2.0, -3.0, 1.4], [-2.4, 2.0, 1.2], [RW + 2.2, 7.0, 1.3]]) { cyl(0.12, 0.16, 2.2, M.oakDark, x, gy + 1.1, z, C, 8); mesh(new THREE.IcosahedronGeometry(r, 1), M.leaf, x, gy + 2.2 + r * 0.8, z, C); }
  for (const [x, z, w, d, h] of [[-24, -2, 14, 18, 7], [RW + 8, 0, 12, 16, 4], [-22, RD + 20, 16, 14, 8], [RW + 6, RD + 20, 14, 12, 4]]) pbox(x, z, x + w, z + d, gy, gy + h, M.nbr, C);
}

/* ---------- labels (iso view) ---------- */
function labelSprite(txt, sub) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 200; const g = c.getContext('2d');
  g.direction = 'rtl'; g.textAlign = 'center';
  g.fillStyle = 'rgba(28,26,22,.86)'; const r = 40; g.beginPath(); g.roundRect(20, 30, 600, 140, r); g.fill();
  g.fillStyle = '#fff'; g.font = '600 56px "IBM Plex Sans Arabic", sans-serif'; g.fillText(txt, 320, 100);
  g.fillStyle = '#e0c48f'; g.font = '500 40px "IBM Plex Sans Arabic", sans-serif'; g.fillText(sub, 320, 150);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(2.3, 0.72, 1); s.renderOrder = 10; return s;
}

/* ---------- viewer ---------- */
export function createViewer(container, { still = false, ao = true, style = 'v1' } = {}) {
  V2 = style === 'v2'; seed = 7; makeTextures(); makeMaterials();
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcad6dc);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
  M.mirror.envMap = scene.environment; M.mirror.envMapIntensity = 1.6; M.mirror.needsUpdate = true;

  const G = new THREE.Group(), U = new THREE.Group(), C = new THREE.Group(), Lb = new THREE.Group();
  scene.add(G, U, C, Lb);
  const lights = [];
  buildFloorsCeilings(G, U); buildWalls(G, U); buildFurniture(G, lights); buildLights(G, U, lights); buildContext(C, U);
  if (V2) buildArchV2(G, U, lights);
  const names = { master: 'غرفة النوم الرئيسية', guest: 'غرفة النوم 2', bath: 'الحمام', living: 'الصالون', salon: 'غرفة الضيوف', kitchen: 'المطبخ', hall: 'الممر' };
  const lpos = { master: [15.9, 1.2, 3.5], guest: [12.2, 1.2, 3.9], bath: [16.6, 1.4, 6.9], living: [12.4, 1.3, 7.3], salon: [11.8, 1.2, 10.1], kitchen: [16.1, 1.3, 9.7], hall: [12.6, 1.4, 5.65] };
  for (const r of ROOMS) if (names[r.id]) { const s = labelSprite(names[r.id], r.rects.reduce((a, [x0, y0, x1, y1]) => a + (x1 - x0) * (y1 - y0), 0).toFixed(1) + ' م²'); s.position.set(...lpos[r.id]); Lb.add(s); }

  const hemi = new THREE.HemisphereLight(0xdfe9f2, 0xb9a98e, 0.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
  sun.position.set(11 + 14, 22, 6 + 16); sun.target.position.set(11, 0, 6); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = !still;

  let composer = null, gtao = null;
  function setupComposer(w, h) {
    if (!ao) return;
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, w, h); gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1, thickness: 1, scale: 1 }); gtao.blendIntensity = 0.85;
    composer.addPass(gtao); composer.addPass(new OutputPass());
  }

  let mode = 'iso';
  function setView(name) {
    const v = VIEWS[name]; mode = name;
    camera.fov = v.fov; camera.position.set(...v.pos); controls.target.set(...v.target); camera.updateProjectionMatrix(); controls.update();
    U.visible = v.ceiling; C.visible = v.roof !== false || !!v.roof; Lb.visible = name === 'iso' && showLabels;
    C.visible = !!v.roof || name === 'iso';
    const interior = v.ceiling && !v.roof;
    hemi.intensity = interior ? 0.9 : 0.8; hemi.color.set(interior ? 0xfff6ec : 0xdfe9f2); hemi.groundColor.set(interior ? 0xd8cbb8 : 0xb9a98e); sun.intensity = interior ? 4.2 : 3.2;
    scene.environmentIntensity = interior ? 0.22 : 0.45;
    renderer.toneMappingExposure = interior ? 0.95 : 1.0;
    if (interior) sun.position.set(11 + 12, 8.5, 6 + 10); else sun.position.set(11 + 14, 22, 6 + 16);
    for (const l of lights) l.visible = interior || name === 'entry';
    if (V2 && interior) { sun.intensity = 0.5; hemi.intensity = 0.6; hemi.color.set(0xffe6c8); hemi.groundColor.set(0x6b5a48); scene.environmentIntensity = 0.3; renderer.toneMappingExposure = 1.05; scene.background.set(0x1d2536); }
    else if (V2) scene.background.set(0x8a98ad);
    controls.minDistance = interior ? 0.1 : 2;
    if (gtao) gtao.updateGtaoMaterial({ radius: interior ? 0.35 : 0.6 });
  }
  let showLabels = true;
  function setLabels(on) { showLabels = on; Lb.visible = on && mode === 'iso'; }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight || w * 0.6;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!composer) setupComposer(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); else composer.setSize(w, h);
  }
  function render() { controls.update(); if (composer) composer.render(); else renderer.render(scene, camera); }
  resize(); setView('iso');
  // walkthrough: k = 0 outside (afternoon sun), 1 inside (warm interior balance); everything visible
  function setAmbience(k) {
    U.visible = true; C.visible = true; Lb.visible = false;
    const mix = (a, b) => a + (b - a) * k;
    hemi.intensity = mix(0.8, 0.9); hemi.color.set(0xdfe9f2).lerp(new THREE.Color(0xfff6ec), k); hemi.groundColor.set(0xb9a98e).lerp(new THREE.Color(0xd8cbb8), k);
    sun.intensity = mix(3.2, 4.2); scene.environmentIntensity = mix(0.45, 0.24); renderer.toneMappingExposure = mix(1.0, 0.97);
    sun.position.set(11 + 13, mix(22, 9.5), 6 + 13); for (const l of lights) l.visible = true;
    if (gtao) gtao.updateGtaoMaterial({ radius: mix(0.6, 0.35) });
  }
  return { renderer, scene, camera, controls, setView, setLabels, resize, render, VIEWS, DOORS, setAmbience, composer: () => composer };
}

/* =====================================================================================================================
   Version 2 style (style 'v2'): the evening-luxury look of the photoreal v2 video. Same house, same walls and openings:
   greige walls, polished cream marble floors, gypsum tray ceilings with hidden LED, backlit marble and fluted panels,
   upholstered beds with layered bedding, cream boucle bubble sofa, white gloss + black quartz + walnut kitchen, and the
   salon furnished as in the reference video (media wall, channel-tufted L sofa, kidney glass table on travertine
   spheres, tub chair, arc lamp, flowering tree, candles, arched mirror, wavy rug).
   ===================================================================================================================== */
const BAND = 0.48, DROP = 0.24, TRAY_IDS = ['master', 'guest', 'salon', 'kitchen'];
function trayRects() { return TRAY_IDS.map(id => { const r = ROOMS.find(q => q.id === id); return r ? { r: r.rects[0], c: r.ceil } : null; }).filter(Boolean); }
function trayCeilAt(x, y, c) {
  for (const { r: [a, b, cc, d], c: ce } of trayRects()) {
    const inside = x >= a && x <= cc && y >= b && y <= d, inner = x > a + BAND && x < cc - BAND && y > b + BAND && y < d - BAND;
    if (inside && !inner) return ce - DROP;
  }
  return c;
}
function marbleTex(base, vein, tilesX, tilesY, n = 7) {
  return cnv(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(150,130,105,${rnd() * 0.03})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 4 + rnd() * 30, 0, 7); g.fill(); }
    for (let k = 0; k < n; k++) {                      // soft gold-grey veins
      const x = rnd() * w, y = -20; g.strokeStyle = vein; g.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        g.globalAlpha = pass ? 0.55 : 0.18; g.lineWidth = pass ? 1.2 + rnd() * 1.5 : 6 + rnd() * 8; g.beginPath(); g.moveTo(x, y);
        let xx = x, yy = y; while (yy < h + 20) { xx += (rnd() - 0.45) * 60; yy += 30 + rnd() * 50; g.lineTo(xx, yy); } g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (tilesX) { g.strokeStyle = 'rgba(170,155,135,.6)'; g.lineWidth = 1.5;
      for (let i = 0; i <= tilesX; i++) { g.beginPath(); g.moveTo(i * w / tilesX, 0); g.lineTo(i * w / tilesX, h); g.stroke(); }
      for (let j = 0; j <= tilesY; j++) { g.beginPath(); g.moveTo(0, j * h / tilesY); g.lineTo(w, j * h / tilesY); g.stroke(); } }
  });
}
function makeTexturesV2() {
  TEX.marbleFloor = marbleTex('#efe9e0', '#a8916f', 2, 2);             // 1.2 x 0.6 tiles, repeat per 2.4 x 1.2 m
  TEX.marbleWall = marbleTex('#eae2d6', '#a98f70', 1, 2, 9);
  TEX.marbleSlab = marbleTex('#efe7da', '#b08a5c', 0, 0, 10);
  TEX.blackQuartz = marbleTex('#1c1b1a', '#9b938a', 0, 0, 8);
  const flute = (c0, c1, c2, c3) => cnv(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { const gr = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0); gr.addColorStop(0, c0); gr.addColorStop(.3, c1); gr.addColorStop(.6, c2); gr.addColorStop(1, c3); g.fillStyle = gr; g.fillRect(i * 32, 0, 32, h); } });
  TEX.fluteLight = flute('#9c8466', '#d3bea0', '#dcc8ab', '#93795b');
  TEX.fluteWalnut = flute('#4a2f1e', '#8e5e3e', '#9a6a48', '#45291a');
  TEX.knit = cnv(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x + 4, y + 5, 3, 5, (x / 8) % 2 ? .5 : -.5, 0, 7); g.fill(); } });
  TEX.hound = cnv(256, 256, (g, w, h) => { g.fillStyle = '#e9e3d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2926'; for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 16) if (((x + y) / 16) % 2 === 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y); g.lineTo(x + 8, y + 16); g.fill(); } });
  TEX.tvScreen = cnv(512, 288, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4e5c8c'); gr.addColorStop(1, '#8b9ac0'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#191b23';
    const br = (x, y, a, l, wd, d) => { if (!d) return; const x2 = x + l * Math.cos(a), y2 = y + l * Math.sin(a); g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); br(x2, y2, a + (rnd() - .5) * 1.3, l * .72, wd * .7, d - 1); br(x2, y2, a + (rnd() - .5) * 1.3, l * .7, wd * .7, d - 1); };
    for (const x of [80, 260, 420]) br(x, -5, Math.PI / 2 + (rnd() - .5) * .5, 60, 4, 7);
    for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(255,236,200,.8)'; g.beginPath(); g.arc(rnd() * w, h * .3 + rnd() * h * .7, 1 + rnd() * 2, 0, 7); g.fill(); }
  });
}
function makeMaterialsV2() {
  const std = o => new THREE.MeshStandardMaterial(o);
  Object.assign(M, {
    paint: std({ color: 0xe3dcd1, roughness: 0.92 }), ceiling: std({ color: 0xf4f1ec, roughness: 0.95, emissive: 0xf1e4d2, emissiveIntensity: 0.28 }),
    walnut: std({ map: rep(TEX.oakFine, 0.8, 0.8), color: 0x6e5444, roughness: 0.45 }),
    gloss: std({ color: 0xf3f1ec, roughness: 0.12 }), blackQuartz: std({ map: rep(TEX.blackQuartz, 0.6, 0.6), roughness: 0.15 }),
    boucle: std({ map: TEX.fabric, color: 0xefe9de, roughness: 1 }), velvet: std({ map: TEX.fabric, color: 0xcdbca5, roughness: 0.85 }),
    linenSand: std({ map: TEX.fabric, color: 0xd9c9b1, roughness: 1 }), sheet: std({ map: TEX.fabric, color: 0xf6f3ee, roughness: 1 }),
    knit: std({ map: rep(TEX.knit, 3, 3), color: 0x8a6e58, roughness: 1 }), knitCream: std({ map: rep(TEX.knit, 3, 3), color: 0xe7dccb, roughness: 1 }),
    hound: std({ map: rep(TEX.hound, 4, 4), roughness: 1 }), terra: std({ map: TEX.fabric, color: 0xb57650, roughness: 1 }),
    taupe: std({ color: 0xa39686, roughness: 0.85 }), taupeDark: std({ color: 0x7f7366, roughness: 0.85 }), niche: std({ color: 0xdcd3c6, roughness: 0.9 }),
    whiteMatte: std({ color: 0xeeeae4, roughness: 0.55 }), ceramicW: std({ color: 0xf3f0ea, roughness: 0.3 }),
    travSph: std({ map: TEX.fabric, color: 0xd6c8b4, roughness: 0.75 }), fluteL: std({ map: rep(TEX.fluteLight, 1 / 0.32, 1 / 2.8), roughness: 0.6 }),
    fluteW: std({ map: rep(TEX.fluteWalnut, 1 / 0.32, 1 / 2.8), roughness: 0.5 }), slab: std({ map: rep(TEX.marbleSlab, 0.7, 0.5), roughness: 0.15 }),
    clearGlass: new THREE.MeshPhysicalMaterial({ color: 0xeef6f4, roughness: 0.02, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    led: std({ color: 0xffffff, emissive: 0xffd6a6, emissiveIntensity: 3.2 }), ledSoft: std({ color: 0xffffff, emissive: 0xffe0b8, emissiveIntensity: 1.6 }),
    flame: std({ color: 0xffffff, emissive: 0xffb36b, emissiveIntensity: 4 }), wax: std({ color: 0xe58c9b, roughness: 0.6 }), waxW: std({ color: 0xf3eee4, roughness: 0.6 }),
    leafV2: std({ color: 0x30482a, roughness: 0.7, flatShading: true }), red: std({ color: 0x9b1630, roughness: 0.6 }), hyd: std({ color: 0xb5417a, roughness: 0.7 }), lily: std({ color: 0xf7f6f2, roughness: 0.5 }),
    screen: std({ color: 0x050505, emissive: 0xffffff, emissiveMap: TEX.tvScreen, emissiveIntensity: 1.1, roughness: 0.1 }), fire: std({ color: 0x1a0e08, emissive: 0xff7a2e, emissiveIntensity: 1.5 })
  });
  M.oakSolid = std({ map: rep(TEX.oakFine, 0.8, 0.8), color: 0xf0e6da, roughness: 0.5 });
  M.bathWall = std({ map: rep(TEX.marbleWall, 1 / 1.2, 1 / 2.4), roughness: 0.18 });
  M.brass = std({ color: 0xd2ac6a, roughness: 0.28, metalness: 1 });
}
function floorMatV2(kind, w, d) {
  if (kind === 'oak') return new THREE.MeshStandardMaterial({ map: rep(TEX.oak, w / 1.1, d / 1.1), color: 0xf0e4d4, roughness: 0.5 });
  if (kind === 'bathtile') return new THREE.MeshStandardMaterial({ map: rep(TEX.marbleWall, w / 1.2, d / 1.2), roughness: 0.15 });
  return new THREE.MeshStandardMaterial({ map: rep(TEX.marbleFloor, w / 2.4, d / 1.2), roughness: 0.1, envMapIntensity: 1.4 });
}
const sph = (r, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1, seg = 24) => { const m = mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2)), mat, x, y, z, parent); m.scale.set(sx, sy, sz); return m; };
function pointL(x, y, z, I, parent, list, color = 0xffd2a0, dist = 0) { const pl = new THREE.PointLight(color, I, dist, 2); pl.position.set(x, y, z); parent.add(pl); list.push(pl); return pl; }
function pendantV2(L, c, U, list) {
  if (roomAt(L.x, L.y)?.id === 'kitchen') {             // linear black bar pendant over the dining table
    cyl(0.004, 0.004, c - 1.62, M.black, L.x - 0.45, (c + 1.62) / 2, L.y, U, 6); cyl(0.004, 0.004, c - 1.62, M.black, L.x + 0.45, (c + 1.62) / 2, L.y, U, 6);
    box(1.1, 0.04, 0.06, M.black, L.x, 1.62, L.y, U); box(1.06, 0.006, 0.03, M.led, L.x, 1.598, L.y, U, false);
    pointL(L.x, 1.5, L.y, 3, U, list); return;
  }
  cyl(0.004, 0.004, c - 1.55, M.black, L.x, (c + 1.55) / 2, L.y, U, 6); sph(0.12, M.ledSoft, L.x, 1.5, L.y, U); pointL(L.x, 1.45, L.y, 2, U, list);
}
/* ---- furniture ---- */
function bedV2(f, G) {
  const g = new THREE.Group(); G.add(g); const alongY = f.head === '-y'; const L = alongY ? f.d : f.w, W = alongY ? f.w : f.d; const master = f.room === 'master';
  const fm = master ? M.velvet : M.linenSand;
  rbox(L - 0.3, 0.07, W - 0.3, 0.01, M.black, L / 2 + 0.05, 0.035, 0, g); box(L - 0.32, 0.004, W - 0.32, M.led, L / 2 + 0.05, 0.072, 0, g, false);
  rbox(L - 0.02, 0.3, W + 0.12, 0.07, fm, L / 2 + 0.06, 0.22, 0, g);
  if (master) for (const s of [-1, 1]) rbox(0.13, 1.0, W / 2 + 0.05, 0.06, fm, 0.02, 0.8, s * (W / 4 + 0.03), g);
  else rbox(0.13, 0.8, W + 0.14, 0.06, fm, 0.02, 0.7, 0, g);
  rbox(L - 0.08, 0.2, W, 0.06, M.sheet, L / 2 + 0.04, 0.46, 0, g);
  rbox(L * 0.62, 0.1, W + 0.1, 0.05, M.linen, L - L * 0.31 + 0.04, 0.58, 0, g);
  rbox(0.26, 0.12, W + 0.1, 0.06, M.linen, L * 0.38 + 0.04, 0.6, 0, g);
  rbox(0.6, 0.035, W + 0.18, 0.017, master ? M.knit : M.knitCream, L - 0.3, 0.645, 0, g);
  const pr = (w, h, t, mat, x, y, z, tilt = 0.28) => { const m = rbox(t, h, w, Math.min(t, h) * 0.45, mat, x, y, z, g); m.rotation.z = tilt; return m; };
  for (const s of [-1, 1]) { pr(W / 2 - 0.06, 0.55, 0.16, master ? M.linenSand : M.linen, 0.17, 0.82, s * W / 4); pr(W / 2 - 0.1, 0.38, 0.15, M.sheet, 0.33, 0.72, s * W / 4); }
  pr(0.4, 0.36, 0.13, master ? M.velvet : M.terra, 0.47, 0.7, -0.2); pr(0.4, 0.36, 0.13, master ? M.knit : M.linenSand, 0.47, 0.7, 0.2); pr(0.52, 0.24, 0.12, master ? M.hound : M.velvet, 0.58, 0.66, 0);
  if (master) { rbox(0.38, 0.4, 1.1, 0.04, M.hound, L + 0.33, 0.26, 0, g); for (const z of [-0.5, 0.5]) for (const x of [L + 0.18, L + 0.48]) cyl(0.015, 0.015, 0.06, M.brass, x, 0.03, z, g, 8); }
  if (alongY) { g.rotation.y = -Math.PI / 2; g.position.set(f.x + f.w / 2, 0, f.y); } else g.position.set(f.x, 0, f.y + f.d / 2);
}
function bubbleSofa(f, G) {
  const g = new THREE.Group(); G.add(g); const side = f.back === '-x' || f.back === '+x'; const L = side ? f.d : f.w, D = side ? f.w : f.d; const n = L > 2 ? 3 : 2, w = L / n;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + w * (i + 0.5);
    rbox(w - 0.01, 0.3, D, 0.14, M.boucle, x, 0.15, 0, g); rbox(w - 0.02, 0.17, D - 0.26, 0.08, M.boucle, x, 0.38, -0.1, g);
    rbox(w - 0.02, 0.52, 0.32, 0.15, M.boucle, x, 0.54, D / 2 - 0.16, g);
  }
  sph(0.15, M.boucle, -w * 0.7, 0.62, D / 2 - 0.42, g); rbox(0.46, 0.42, 0.15, 0.07, M.linenSand, L / 2 - w * 0.7, 0.66, D / 2 - 0.38, g).rotation.x = -0.25;
  rbox(0.44, 0.4, 0.15, 0.07, M.knitCream, 0.1, 0.65, D / 2 - 0.38, g).rotation.x = -0.25;
  g.position.set(f.x + f.w / 2, 0, f.y + f.d / 2); g.rotation.y = f.back === '-y' ? Math.PI : f.back === '-x' ? -Math.PI / 2 : f.back === '+x' ? Math.PI / 2 : 0;
}
function diningChairV2(f, G) {
  const g = new THREE.Group(); G.add(g); const seat = f.y > 9 ? M.boucle : M.linenSand;
  for (const [a, b] of [[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]]) cyl(0.016, 0.012, 0.43, M.walnut, a, 0.215, b, g, 10);
  rbox(0.46, 0.1, 0.44, 0.045, seat, 0, 0.47, 0, g); const bk = rbox(0.44, 0.3, 0.08, 0.04, seat, 0, 0.75, -0.2, g); bk.rotation.x = -0.12;
  rbox(0.46, 0.04, 0.04, 0.015, M.walnut, 0, 0.91, -0.22, g);
  g.position.set(f.x + f.w / 2, 0, f.y + f.d / 2); g.rotation.y = f.face === '-y' ? Math.PI : f.face === '+x' ? Math.PI / 2 : f.face === '-x' ? -Math.PI / 2 : 0;
}
function tubChair(cx, cz, rotY, G) {                    // boucle tub armchair; opening faces local +z
  const g = new THREE.Group(); G.add(g); const r = 0.34;
  for (const a of [0.8, 2.4, 3.9, 5.5]) cyl(0.012, 0.012, 0.22, M.black, Math.cos(a) * 0.24, 0.11, Math.sin(a) * 0.24, g, 8);
  cyl(r, r, 0.24, M.boucle, 0, 0.32, 0, g, 40);
  mesh(new THREE.CylinderGeometry(r, r, 0.5, 40, 1, true, Math.PI * 0.75, Math.PI * 1.5), new THREE.MeshStandardMaterial({ map: TEX.fabric, color: 0xefe9de, roughness: 1, side: THREE.DoubleSide }), 0, 0.68, 0, g);
  const lip = mesh(new THREE.TorusGeometry(r, 0.06, 12, 40, Math.PI * 1.5), M.boucle, 0, 0.93, 0, g); lip.rotation.x = Math.PI / 2; lip.rotation.z = Math.PI * 0.75;
  rbox(0.52, 0.12, 0.5, 0.06, M.boucle, 0, 0.5, 0.04, g); rbox(0.38, 0.3, 0.12, 0.06, M.linenSand, 0, 0.72, -0.18, g).rotation.x = -0.2;
  g.position.set(cx, 0, cz); g.rotation.y = rotY;
}
function candle(x, z, y, h, G) { cyl(0.035, 0.035, 0.006, M.clearGlass, x, y + 0.003, z, G, 20); cyl(0.005, 0.005, h, M.clearGlass, x, y + h / 2, z, G, 8); cyl(0.04, 0.036, 0.075, M.clearGlass, x, y + h + 0.037, z, G, 20); cyl(0.028, 0.028, 0.045, M.wax, x, y + h + 0.03, z, G, 16); sph(0.007, M.flame, x, y + h + 0.066, z, G, 1, 2.2, 1, 8); }
function bouquet(x, z, y, kind, G) {
  const h = kind === 'hyd' ? 0.24 : 0.3; cyl(0.055, 0.055, h, M.clearGlass, x, y + h / 2, z, G, 24);
  const heads = kind === 'hyd' ? [[-0.09, 0.02, 0.24], [0.08, -0.03, 0.3]] : [[-0.07, 0, 0.3], [0.05, 0.05, 0.36], [0.07, -0.06, 0.26], [-0.02, -0.05, 0.4]];
  for (const [dx, dz, dy] of heads) {
    const p0 = new THREE.Vector3(x, y + 0.02, z), p2 = new THREE.Vector3(x + dx, y + h + dy - 0.04, z + dz);
    mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, new THREE.Vector3(x + dx * 0.5, y + h, z + dz * 0.5), p2), 8, 0.004, 5), M.olive, 0, 0, 0, G);
    if (kind === 'hyd') {
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.017, 6, 4), M.hyd, 160); const o = new THREE.Object3D();
      for (let i = 0; i < 160; i++) { const u = rnd() * 6.28, v = rnd() * 1.25, r = 0.085; o.position.set(x + dx + r * Math.sin(v) * Math.cos(u), y + h + dy - 0.03 + r * Math.cos(v), z + dz + r * Math.sin(v) * Math.sin(u)); o.scale.set(1, 0.6, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
      G.add(im); sph(0.05, M.leafV2, x + dx, y + h + dy - 0.09, z + dz + 0.07, G, 1.6, 0.15, 0.7, 10);
    } else for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const pt = sph(0.05, M.lily, x + dx + 0.05 * Math.cos(a), y + h + dy + 0.015, z + dz + 0.05 * Math.sin(a), G, 1.6, 0.12, 0.5, 10); pt.rotation.y = -a; pt.rotation.z = 0.5; }
  }
}
function organicShape(cx, cy, a, b, coef, n = 120, rot = 0) {
  const sh = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const t = 2 * Math.PI * i / n; const r = 1 + coef.reduce((s, [k, f, p]) => s + k * Math.sin(f * t + p), 0);
    const px = a * r * Math.cos(t), py = b * r * Math.sin(t); const X = cx + px * Math.cos(rot) - py * Math.sin(rot), Y = cy + px * Math.sin(rot) + py * Math.cos(rot);
    if (i) sh.lineTo(X, -Y); else sh.moveTo(X, -Y);
  }
  return sh;
}
function slabFrom(shape, y, th, mat, G) { const m = mesh(new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 4 }), mat, 0, y, 0, G); m.rotation.x = -Math.PI / 2; return m; }
function channelSofa(x0, y0, x1, y1, back, G) {          // cream boucle channel-tufted modular sofa, plan rect, back side
  const alongX = back === '+y' || back === '-y'; const L = alongX ? x1 - x0 : y1 - y0, D = alongX ? y1 - y0 : x1 - x0;
  const g = new THREE.Group(); G.add(g); rbox(L, 0.24, D, 0.1, M.boucle, 0, 0.12, 0, g);
  const nx = Math.max(1, Math.round(L / 0.3)), w = L / nx;
  for (let i = 0; i < nx; i++) {
    const x = -L / 2 + w * (i + 0.5);
    rbox(w - 0.008, 0.16, D - 0.3, 0.05, M.boucle, x, 0.31, -0.15, g);                       // one seat channel
    const bk = rbox(w - 0.008, 0.5, 0.24, 0.07, M.boucle, x, 0.5, D / 2 - 0.13, g); bk.rotation.x = -0.08;   // one back channel
  }
  g.position.set((x0 + x1) / 2, 0, (y0 + y1) / 2); g.rotation.y = back === '-y' ? Math.PI : back === '-x' ? -Math.PI / 2 : back === '+x' ? Math.PI / 2 : 0;
}
// media wall, built facing +x on the plane x = X0: fluted panel, lit shelf niches, TV bay with white fireplace box and floating ledge
function mediaWall(G, list, X0, X1, ZT, SEG) {
  for (const [kind, y0, y1] of SEG) {
    if (kind === 'flute') { pbox(X0, y0 + 0.01, X0 + 0.04, y1 - 0.01, 0, ZT, M.fluteL, G); continue; }
    pbox(X0, y0, X1, y1, 0, 0.42, M.taupe, G); pbox(X0, y0, X1, y1, ZT - 0.08, ZT, M.taupe, G);
    const cy = (y0 + y1) / 2;
    if (kind === 'shelf') {
      pbox(X0, y0, X0 + 0.02, y1, 0.42, ZT, M.niche, G); pbox(X0, y0, X1, y0 + 0.05, 0.42, ZT, M.taupe, G); pbox(X0, y1 - 0.05, X1, y1, 0.42, ZT, M.taupe, G);
      for (const z of [1.12, 1.82]) pbox(X0 + 0.02, y0 + 0.05, X1 - 0.01, y1 - 0.05, z - 0.035, z, M.niche, G);
      for (const z of [1.085, 1.785, ZT - 0.08]) cyl(0.022, 0.022, 0.004, M.led, X0 + 0.2, z - 0.002, cy, G, 12);
      pointL(X0 + 0.25, 1.6, cy, 0.9, G, list, 0xffd2a0, 2.2);
      cyl(0.03, 0.045, 0.24, M.ceramicW, X0 + 0.17, 0.54, cy - 0.07, G); cyl(0.06, 0.05, 0.18, M.ceramicW, X0 + 0.19, 0.51, cy + 0.08, G);
      sph(0.07, M.ceramicW, X0 + 0.18, 1.17, cy - 0.06, G, 1, 0.75, 1.3); const kn = mesh(new THREE.TorusGeometry(0.07, 0.022, 10, 24), M.ceramicW, X0 + 0.18, 1.21, cy + 0.1, G); kn.rotation.y = Math.PI / 2;
      cyl(0.045, 0.06, 0.12, M.ceramicW, X0 + 0.18, 1.88, cy - 0.05, G); cyl(0.02, 0.035, 0.22, M.ceramicW, X0 + 0.19, 1.93, cy + 0.1, G);
    } else {
      pbox(X0, y0, X0 + 0.04, y1, 0.42, ZT, M.taupeDark, G); pbox(X0, y0, X1, y1, 1.98, ZT, M.taupe, G);
      pbox(X0, y0 + 0.1, X1 - 0.03, y1 - 0.1, 0.42, 0.74, M.whiteMatte, G); pbox(X1 - 0.031, y0 + 0.3, X1 - 0.026, y1 - 0.3, 0.5, 0.66, M.fire, G);
      pbox(X0, y0 + 0.02, X1 - 0.04, y1 - 0.02, 0.84, 0.9, M.whiteMatte, G); pbox(X0 + 0.05, y0 + 0.05, X1 - 0.06, y1 - 0.05, 0.836, 0.84, M.ledSoft, G, false);
      pbox(X0 + 0.04, cy - 0.615, X0 + 0.075, cy + 0.615, 1.06, 1.76, M.black, G);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.67), M.screen); sc.position.set(X0 + 0.077, 1.41, cy); sc.rotation.y = Math.PI / 2; G.add(sc);
      pbox(X0 + 0.04, y0 + 0.05, X0 + 0.06, y1 - 0.05, 1.955, 1.965, M.led, G, false); pointL(X0 + 0.4, 0.6, cy, 0.6, G, list, 0xff8a40, 2);
    }
  }
}
// kidney glass table on three travertine spheres, hydrangea vase and candle glasses
function glassTable(TX, TY, G, list) {
  for (const [dx, dy, r] of [[-0.32, 0.06, 0.185], [0.3, -0.05, 0.175], [0.05, 0.12, 0.15]]) sph(r, M.travSph, TX + dx, r, TY + dy, G, 1, 1, 1, 32);
  slabFrom(organicShape(TX, TY, 0.66, 0.36, [[0.16, 2, 0.4], [0.07, 3, 1.3], [0.04, 5, 0.2]], 120, 0.08), 0.37, 0.012, M.clearGlass, G);
  bouquet(TX - 0.05, TY + 0.02, 0.382, 'hyd', G);
  for (const [dx, dy, h] of [[-0.45, -0.08, 0.15], [-0.36, 0.1, 0.11], [0.38, 0.06, 0.16], [0.48, -0.1, 0.12]]) candle(TX + dx, TY + dy, 0.382, h, G);
  pointL(TX, 0.7, TY, 0.8, G, list, 0xffa060, 2.5);
}
// living room (now called the salon): the same media wall and glass table as the guest room. The wall is built in the
// guest-room frame, then turned onto the bedroom wall (plan y = 5.12, faces +y): x' = 22.04 - y, y' = x - 4.13.
function livingSetV2(G, list) {
  const g = new THREE.Group(), cz = roomAt(12.0, 5.3)?.ceil ?? H;
  mediaWall(g, list, 9.25, 9.62, cz - 0.005, [['shelf', 8.82, 9.35], ['tv', 9.35, 10.73], ['shelf', 10.73, 11.26]]);
  g.rotation.y = -Math.PI / 2; g.position.set(22.04, 0, -4.13); G.add(g);
  glassTable(12.9, 7.02, G, list);
}
function salonV2(G, list) {
  mediaWall(G, list, 9.25, 9.62, 2.56, [['flute', 11.43, 11.75], ['shelf', 10.82, 11.43], ['tv', 9.43, 10.82], ['shelf', 8.82, 9.43]]);
  // seating, tables, decor
  channelSofa(13.30, 9.50, 14.28, 11.73, '+x', G); channelSofa(10.98, 10.80, 13.30, 11.73, '+y', G);
  sph(0.13, M.boucle, 11.55, 0.6, 11.28, G); const kn = mesh(new THREE.TorusGeometry(0.11, 0.05, 12, 28), M.boucle, 12.45, 0.5, 11.1, G); kn.rotation.set(1.3, 0.2, 0.6); sph(0.12, M.boucle, 13.75, 0.6, 9.85, G);
  tubChair(10.02, 9.38, Math.PI / 2, G);
  glassTable(12.1, 10.02, G, list);
  cyl(0.19, 0.19, 0.52, M.travSph, 10.3, 0.26, 10.55, G, 40); bouquet(10.3, 10.55, 0.52, 'lily', G);
  const rugM = new THREE.MeshStandardMaterial({ map: TEX.fabric, color: 0xe6ddcf, roughness: 1 });
  slabFrom(organicShape(11.95, 10.1, 1.45, 0.95, [[0.06, 5, 0.3], [0.05, 7, 1.1], [0.03, 9, 2]]), 0.002, 0.016, rugM, G).castShadow = false;
  // arc floor lamp
  cyl(0.13, 0.13, 0.3, M.oakSolid, 10.72, 0.15, 11.5, G, 32);
  const arc = new THREE.QuadraticBezierCurve3(new THREE.Vector3(10.72, 0.3, 11.5), new THREE.Vector3(10.67, 2.45, 11.55), new THREE.Vector3(11.4, 1.95, 10.85));
  mesh(new THREE.TubeGeometry(arc, 40, 0.007, 6), M.brass, 0, 0, 0, G); cyl(0.03, 0.17, 0.09, M.whiteMatte, 11.4, 1.87, 10.85, G, 32); sph(0.03, M.ledSoft, 11.4, 1.81, 10.85, G);
  pointL(11.4, 1.7, 10.85, 1.6, G, list, 0xffd2a0, 4);
  // flowering tree in a white egg planter, candle stands, arched floor mirror
  sph(0.23, M.ceramicW, 9.86, 0.2, 11.33, G, 1, 0.95, 1, 32); cyl(0.018, 0.018, 0.8, M.oakDark, 9.86, 0.75, 11.33, G, 8);
  const lv = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.03, 0), M.leafV2, 700), bl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.022, 0), M.red, 260), o = new THREE.Object3D();
  for (let i = 0; i < 700; i++) { const u = rnd() * 6.28, v = Math.acos(rnd() * 2 - 1), r = 0.34 * Math.pow(rnd(), 0.35); o.position.set(9.86 + r * Math.sin(v) * Math.cos(u), 1.28 + 1.2 * r * Math.cos(v), 11.33 + r * Math.sin(v) * Math.sin(u)); o.scale.set(1, 0.3, 0.6); o.rotation.set(rnd() * 3, rnd() * 3, 0); o.updateMatrix(); lv.setMatrixAt(i, o.matrix); }
  for (let i = 0; i < 260; i++) { const u = rnd() * 6.28, v = Math.acos(rnd() * 1.6 - 0.6); o.position.set(9.86 + 0.34 * Math.sin(v) * Math.cos(u) + (rnd() - .5) * .04, 1.28 + 0.4 * Math.cos(v), 11.33 + 0.34 * Math.sin(v) * Math.sin(u) + (rnd() - .5) * .04); o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.updateMatrix(); bl.setMatrixAt(i, o.matrix); }
  G.add(lv, bl);
  for (const [x, z, h] of [[10.2, 11.58, 0.78], [10.36, 11.48, 0.98]]) { cyl(0.1, 0.1, 0.012, M.whiteMatte, x, 0.006, z, G); cyl(0.008, 0.008, h, M.whiteMatte, x, h / 2, z, G, 8); cyl(0.038, 0.038, 0.17, M.waxW, x, h + 0.095, z, G, 16); sph(0.007, M.flame, x, h + 0.19, z, G, 1, 2.2, 1, 8); }
  const arch = (w, ht) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, ht - w); s.absarc(0, ht - w, w, Math.PI, 0, true); s.lineTo(w, 0); s.lineTo(-w, 0); return s; };
  const fr = mesh(new THREE.ExtrudeGeometry(arch(0.35, 1.85), { depth: 0.04, bevelEnabled: false }), M.whiteMatte, 9.77, 0, 8.89, G); fr.rotation.x = 0.02;
  const mi = mesh(new THREE.ShapeGeometry(arch(0.3, 1.8)), M.mirror, 9.77, 0.05, 8.935, G); mi.rotation.x = 0.02;
}
function buildFurnitureV2(G, list) {
  const inSalon = f => f.x >= 9.2 && f.x <= 14.35 && f.y >= 8.7 && f.y <= 11.8;
  for (const f of FURN) {
    if (inSalon(f)) continue;
    switch (f.t) {
      case 'bed': bedV2(f, G); break;
      case 'wardrobe': F_wardrobe(f, G); break;
      case 'closet': F_closet(f, G); break;
      case 'sofa': bubbleSofa(f, G); break;
      case 'armchair': tubChair(f.x + f.w / 2, f.y + f.d / 2, f.back === '+x' ? -Math.PI / 2 : f.back === '-x' ? Math.PI / 2 : f.back === '-y' ? 0 : Math.PI, G); break;
      case 'chair': diningChairV2(f, G); break;
      case 'table': F_table(f, G, 0.75, M.walnut); break;
      case 'desk': F_table(f, G, 0.75, M.oakSolid); break;
      case 'nightstand': {
        const w = f.x > 14.3; F_simple(f, G, 0.5, w ? M.walnut : M.oakSolid); const cx = f.x + f.w / 2, cz = f.y + f.d / 2;
        if (w) { cyl(0.004, 0.004, 1.5, M.black, cx, 2.05, cz, G, 6); sph(0.1, M.ledSoft, cx, 1.1, cz, G); pointL(cx, 1.05, cz, 0.9, G, list); }
        else { cyl(0.07, 0.05, 0.26, M.ceramicW, cx, 0.63, cz, G); cyl(0.16, 0.13, 0.22, M.linen, cx, 0.87, cz, G).castShadow = false; pointL(cx, 0.85, cz, 0.6, G, list); }
      } break;
      case 'shoecab': {
        G_cur = G; const fr = frame({ ...f, y: f.y + 0.42 });   // moved north so the living media wall fits (as in the Blender scene) fr.P(0, fr.L, 0, fr.D, 0.225, 0.975, M.walnut);
        const [mx, mz] = fr.pt(fr.L / 2, 0.012), [gx, gz] = fr.pt(fr.L / 2, 0.004);
        const pill = (r, h, mat, x, z, d) => rbox(fr.alongX ? 2 * r : d, h, fr.alongX ? d : 2 * r, Math.min(r, d / 2) - 0.0005, mat, x, 1.62, z, G);
        pill(0.33, 1.11, M.led, gx, gz, 0.008); pill(0.3, 1.05, M.mirror, mx, mz, 0.012);
      } break;
      case 'fridge': F_tall(f, G, true); break;
      case 'tall': { G_cur = G; const { L, D, P } = frame(f); P(0, L, 0, D, 0, 2.35, M.walnut); P(0.03, L - 0.03, D, D + 0.005, 0.85, 1.45, M.tv); } break;
      case 'counter': counterV2(f, G); break;
      case 'vanity': F_vanity(f, G); break;
      case 'wc': F_wc(f, G); break;
      case 'shower': F_shower(f, G); break;
      case 'tvwall': break;                           // living TV wall: replaced by the media wall (livingSetV2)
      case 'rug': { const cols = [0xc9bfb2, 0xe2d9cb, 0xa79a8a]; const m = rbox(f.w, 0.012, f.d, 0.005, new THREE.MeshStandardMaterial({ map: TEX.fabric, color: cols[Math.floor(f.x * 10) % 3], roughness: 1 }), f.x + f.w / 2, 0.006, f.y + f.d / 2, G); m.castShadow = false; break; }
      case 'plant': F_plant(f, G); break;
      case 'art': if (Math.abs(f.x - 10.75) < 0.01) F_art({ ...f, x: 10.79, z0: 1.3, z1: 2.05 }, G); else F_art(f, G); break;
      case 'roundcoffee': break;                      // living coffee table: replaced by the glass table (livingSetV2)
      case 'roundcoffee_old': {
        const cx = f.x + f.w / 2, cy = f.y + f.d / 2;
        for (const [dx, dy] of [[-0.2, -0.12], [0.18, -0.15], [0.02, 0.22]]) sph(0.17, M.boucle, cx + dx, 0.17, cy + dy, G);
        const top = cyl(0.48, 0.48, 0.02, M.clearGlass, cx, 0.35, cy, G, 64); top.scale.z = 0.72;
        for (const [dx, dy, h] of [[0.25, 0.1, 0.12], [0.32, 0, 0.09]]) { cyl(0.03, 0.03, h, M.ceramicW, cx + dx, 0.36 + h / 2, cy + dy, G, 16); sph(0.008, M.flame, cx + dx, 0.37 + h, cy + dy, G, 1, 2, 1, 8); }
        pointL(cx, 0.6, cy, 0.5, G, list, 0xffa060, 2);
      } break;
      case 'lamp': F_lamp(f, G, list); break;
    }
  }
  salonV2(G, list); livingSetV2(G, list);
}
function counterV2(f, G) {
  G_cur = G; const { L, D, P } = frame(f);
  P(0.03, L - 0.03, 0.03, D - 0.03, 0, 0.1, M.black); P(0, L, 0, D, 0.1, 0.88, M.gloss); P(0, L, 0, D, 0.88, 0.92, M.blackQuartz);
  const n = Math.max(1, Math.round(L / 0.6)); for (let i = 0; i <= n; i++) P(L * i / n - 0.002, L * i / n + 0.002, D, D + 0.004, 0.1, 0.88, M.black, false);
  P(0, L, D - 0.02, D + 0.002, 0.83, 0.86, M.black, false);
  P(0, L, 0, 0.02, 0.92, f.sink ? 1.04 : 1.5, M.blackQuartz); const c = L / 2;
  if (f.cooktop) {
    P(c - 0.3, c + 0.3, 0.06, 0.56, 0.921, 0.928, M.tv); P(c - 0.45, c + 0.45, 0, 0.5, 1.62, 1.72, M.black); P(c - 0.15, c + 0.15, 0, 0.28, 1.72, H, M.black);
    if (c - 0.47 > 0.05) P(0, c - 0.47, 0, 0.36, 1.55, 2.35, M.gloss);
    if (L - c - 0.47 > 0.05) P(c + 0.47, L, 0, 0.36, 1.55, 2.35, M.gloss);
    P(0.05, L - 0.05, 0.3, 0.33, 1.548, 1.552, M.led, false);
  }
  if (f.sink) { P(c - 0.37, c + 0.37, 0.1, D - 0.12, 0.905, 0.925, M.black); P(c - 0.012, c + 0.012, 0.06, 0.09, 0.92, 1.24, M.brass); P(c - 0.012, c + 0.012, 0.08, 0.28, 1.22, 1.24, M.brass); }
}
function tvwallV2(f, G, list) {
  G_cur = G; const { L, P, pt } = frame(f); const cz = roomAt(...pt(0.1, 0.4))?.ceil ?? H;
  P(0, 0.32, 0, 0.03, 0, cz, M.fluteL); P(L - 0.27, L, 0, 0.03, 0, cz, M.fluteL);
  P(0.36, L - 0.31, 0, 0.03, 0, cz - 0.02, M.slab);
  P(0.345, 0.36, 0, 0.035, 0, cz - 0.02, M.led, false); P(L - 0.31, L - 0.295, 0, 0.035, 0, cz - 0.02, M.led, false);
  P(0.38, L - 0.33, 0.035, 0.06, 0.95, 1.73, M.tv);
  P(0.1, L - 0.05, 0.03, 0.4, 0.22, 0.48, M.walnut); P(0.08, L - 0.03, 0.03, 0.42, 0.48, 0.5, M.blackQuartz); P(0.12, L - 0.07, 0.05, 0.38, 0.215, 0.22, M.led, false);
  const [x, z] = pt(L / 2, 0.5); pointL(x, 0.3, z, 0.5, G, list, 0xffc890, 2);
}
/* ---- architecture: tray ceilings with LED coves, feature walls, hall tracks ---- */
function buildArchV2(G, U, list) {
  for (const { r: [x0, y0, x1, y1], c } of trayRects()) {
    const zb = c - DROP;
    for (const [a, b, cc, d] of [[x0, y0, x1, y0 + BAND], [x0, y1 - BAND, x1, y1], [x0, y0 + BAND, x0 + BAND, y1 - BAND], [x1 - BAND, y0 + BAND, x1, y1 - BAND]]) pbox(a, b, cc, d, zb, c, M.ceiling, U);
    const ix0 = x0 + BAND, iy0 = y0 + BAND, ix1 = x1 - BAND, iy1 = y1 - BAND;
    for (const [a, b, cc, d] of [[ix0, iy0 - 0.03, ix1, iy0], [ix0, iy1, ix1, iy1 + 0.03], [ix0 - 0.03, iy0, ix0, iy1], [ix1, iy0, ix1 + 0.03, iy1]]) pbox(a, b, cc, d, zb + 0.005, zb + 0.03, M.led, U, false);
    const s = 0.32, a0 = ix0 + s, b0 = iy0 + s, a1 = ix1 - s, b1 = iy1 - s, w = 0.012;
    if (a1 - a0 > 0.4 && b1 - b0 > 0.4) for (const [a, b, cc, d] of [[a0, b0 - w, a1, b0 + w], [a0, b1 - w, a1, b1 + w], [a0 - w, b0, a0 + w, b1], [a1 - w, b0, a1 + w, b1]]) pbox(a, b, cc, d, c - 0.004, c - 0.001, M.led, U, false);
    pointL((x0 + x1) / 2, c - 0.1, (y0 + y1) / 2, 2.2, U, list, 0xffd2a0, Math.max(x1 - x0, y1 - y0) * 1.2);   // warm wash standing in for the hidden LED
    for (const t of [0.25, 0.5, 0.75]) for (const yy of [y0 + BAND / 2, y1 - BAND / 2]) cyl(0.04, 0.04, 0.006, M.ledSoft, x0 + (x1 - x0) * t, zb - 0.003, yy, U, 16).castShadow = false;
  }
  // master: fluted half-wall with a backlit marble slab behind the bed, walnut ledge with up-light, linear sconces
  pbox(14.31, 0.25, 17.75, 0.28, 0, 1.86, M.fluteL, G); pbox(15.4, 0.28, 16.66, 0.31, 0.25, 1.7, M.slab, G);
  pbox(15.388, 0.28, 15.4, 0.312, 0.25, 1.712, M.led, G, false); pbox(16.66, 0.28, 16.672, 0.312, 0.25, 1.712, M.led, G, false); pbox(15.388, 0.28, 16.672, 0.312, 1.7, 1.712, M.led, G, false);
  pbox(14.31, 0.25, 17.75, 0.36, 1.86, 1.9, M.walnut, G); pbox(14.31, 0.34, 17.75, 0.36, 1.9, 1.905, M.led, G, false);
  for (const x of [15.1, 17.0]) { pbox(x - 0.025, 0.31, x + 0.025, 0.35, 0.95, 1.55, M.black, G); pbox(x - 0.015, 0.35, x + 0.015, 0.352, 0.98, 1.52, M.led, G, false); pointL(x, 1.25, 0.5, 0.5, G, list, 0xffd2a0, 2); }
  // bedroom 2: fluted walnut headboard wall with LED reveals
  pbox(10.75, 1.7, 10.78, 4.6, 0, 2.3, M.fluteW, G); for (const y of [1.68, 4.62]) pbox(10.75, y - 0.006, 10.79, y + 0.006, 0, 2.3, M.led, G, false);
  pbox(10.75, 1.66, 10.83, 4.64, 2.3, 2.34, M.walnut, G);
  // hall: black magnetic tracks with LED segments
  for (const y of [5.45, 5.9]) { pbox(10.9, y - 0.02, 15.3, y + 0.02, LOW - 0.03, LOW, M.black, U); for (let x = 11.1; x < 15.2; x += 0.6) pbox(x, y - 0.008, x + 0.4, y + 0.008, LOW - 0.032, LOW - 0.03, M.led, U, false); }
}
