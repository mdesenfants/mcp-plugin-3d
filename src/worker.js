const SERVICE_INFO = { name: "mcp-plugin-3d", version: "1.1.0" };
const UI_RESOURCE_URI = "ui://mcp-plugin-3d/viewer";
const EPS = 1e-5, MAX_NODES = 40, MAX_POLYGONS = 6000;

class Vec3 {
  constructor(x, y, z) { this.x = x; this.y = y; this.z = z; }
  clone() { return new Vec3(this.x, this.y, this.z); }
  negated() { return new Vec3(-this.x, -this.y, -this.z); }
  plus(a) { return new Vec3(this.x + a.x, this.y + a.y, this.z + a.z); }
  minus(a) { return new Vec3(this.x - a.x, this.y - a.y, this.z - a.z); }
  times(a) { return new Vec3(this.x * a, this.y * a, this.z * a); }
  dividedBy(a) { return new Vec3(this.x / a, this.y / a, this.z / a); }
  dot(a) { return this.x * a.x + this.y * a.y + this.z * a.z; }
  lerp(a, t) { return this.plus(a.minus(this).times(t)); }
  length() { return Math.sqrt(this.dot(this)); }
  unit() { const l = this.length(); return l > 0 ? this.dividedBy(l) : new Vec3(0, 0, 0); }
  cross(a) { return new Vec3(this.y * a.z - this.z * a.y, this.z * a.x - this.x * a.z, this.x * a.y - this.y * a.x); }
}
class Plane {
  constructor(normal, w) { this.normal = normal; this.w = w; }
  clone() { return new Plane(this.normal.clone(), this.w); }
  flip() { this.normal = this.normal.negated(); this.w = -this.w; }
  static fromPoints(a, b, c) { const n = b.minus(a).cross(c.minus(a)).unit(); return new Plane(n, n.dot(a)); }
  splitPolygon(polygon, coplanarFront, coplanarBack, front, back) {
    const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;
    let polygonType = 0; const types = [];
    for (let i = 0; i < polygon.vertices.length; i++) {
      const t = this.normal.dot(polygon.vertices[i]) - this.w;
      const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
      polygonType |= type; types.push(type);
    }
    switch (polygonType) {
      case COPLANAR: (this.normal.dot(polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon); break;
      case FRONT: front.push(polygon); break;
      case BACK: back.push(polygon); break;
      case SPANNING: {
        const f = [], b = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i], tj = types[j], vi = polygon.vertices[i], vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const t = (this.w - this.normal.dot(vi)) / this.normal.dot(vj.minus(vi));
            const v = vi.lerp(vj, t); f.push(v); b.push(v.clone());
          }
        }
        if (f.length >= 3) front.push(new Polygon(f));
        if (b.length >= 3) back.push(new Polygon(b));
        break;
      }
    }
  }
}
class Polygon {
  constructor(vertices) { this.vertices = vertices; this.plane = Plane.fromPoints(vertices[0], vertices[1], vertices[2]); }
  clone() { return new Polygon(this.vertices.map((v) => v.clone())); }
  flip() { this.vertices.reverse(); this.plane.flip(); }
}
class Node {
  constructor(polygons) { this.plane = null; this.front = null; this.back = null; this.polygons = []; if (polygons && polygons.length) this.build(polygons); }
  clone() { const n = new Node(); n.plane = this.plane && this.plane.clone(); n.front = this.front && this.front.clone(); n.back = this.back && this.back.clone(); n.polygons = this.polygons.map((p) => p.clone()); return n; }
  invert() { for (let i = 0; i < this.polygons.length; i++) this.polygons[i].flip(); if (this.plane) this.plane.flip(); if (this.front) this.front.invert(); if (this.back) this.back.invert(); const tmp = this.front; this.front = this.back; this.back = tmp; }
  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    let front = [], back = [];
    for (let i = 0; i < polygons.length; i++) this.plane.splitPolygon(polygons[i], front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    if (this.back) back = this.back.clipPolygons(back); else back = [];
    return front.concat(back);
  }
  clipTo(bsp) { this.polygons = bsp.clipPolygons(this.polygons); if (this.front) this.front.clipTo(bsp); if (this.back) this.back.clipTo(bsp); }
  allPolygons() { let polys = this.polygons.slice(); if (this.front) polys = polys.concat(this.front.allPolygons()); if (this.back) polys = polys.concat(this.back.allPolygons()); return polys; }
  build(polygons) {
    if (!polygons.length) return;
    if (!this.plane) this.plane = polygons[0].plane.clone();
    const front = [], back = [];
    for (let i = 0; i < polygons.length; i++) this.plane.splitPolygon(polygons[i], this.polygons, this.polygons, front, back);
    if (front.length) { if (!this.front) this.front = new Node(); this.front.build(front); }
    if (back.length) { if (!this.back) this.back = new Node(); this.back.build(back); }
  }
}
class CSG {
  constructor(polygons = []) { this.polygons = polygons; }
  clone() { return new CSG(this.polygons.map((p) => p.clone())); }
  union(other) { const a = new Node(this.clone().polygons), b = new Node(other.clone().polygons); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.allPolygons()); return new CSG(a.allPolygons()); }
  subtract(other) { const a = new Node(this.clone().polygons), b = new Node(other.clone().polygons); a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.allPolygons()); a.invert(); return new CSG(a.allPolygons()); }
  intersect(other) { const a = new Node(this.clone().polygons), b = new Node(other.clone().polygons); a.invert(); b.clipTo(a); b.invert(); a.clipTo(b); b.clipTo(a); a.build(b.allPolygons()); a.invert(); return new CSG(a.allPolygons()); }
  mapVertices(fn, flipWinding = false) { return new CSG(this.polygons.map((p) => { const verts = p.vertices.map(fn); if (flipWinding) verts.reverse(); return new Polygon(verts); })); }
}

function makeBox(size = [20, 20, 20], center = true) {
  const [sx, sy, sz] = Array.isArray(size) ? size.map(Number) : [Number(size), Number(size), Number(size)];
  if (!(sx > 0 && sy > 0 && sz > 0)) throw new Error("box size must be positive.");
  const x0 = center ? -sx / 2 : 0, x1 = center ? sx / 2 : sx, y0 = center ? -sy / 2 : 0, y1 = center ? sy / 2 : sy, z0 = center ? -sz / 2 : 0, z1 = center ? sz / 2 : sz;
  const v = [new Vec3(x0,y0,z0), new Vec3(x1,y0,z0), new Vec3(x1,y1,z0), new Vec3(x0,y1,z0), new Vec3(x0,y0,z1), new Vec3(x1,y0,z1), new Vec3(x1,y1,z1), new Vec3(x0,y1,z1)];
  return new CSG([[0,3,2,1],[4,5,6,7],[0,1,5,4],[2,3,7,6],[0,4,7,3],[1,2,6,5]].map((f) => new Polygon(f.map((i) => v[i].clone()))));
}
function makeSphere(radius = 10, segments = 16) {
  const r = Number(radius); if (!(r > 0)) throw new Error("sphere radius must be positive.");
  const slices = Math.min(24, Math.max(8, Math.round(Number(segments) || 16))), stacks = Math.max(6, Math.round(slices * 0.65)), polys = [];
  const pt = (t, p) => new Vec3(Math.cos(t)*Math.sin(p)*r, Math.sin(t)*Math.sin(p)*r, Math.cos(p)*r);
  for (let i = 0; i < slices; i++) for (let j = 0; j < stacks; j++) {
    const t0 = (i/slices)*Math.PI*2, t1 = ((i+1)/slices)*Math.PI*2, p0 = (j/stacks)*Math.PI, p1 = ((j+1)/stacks)*Math.PI;
    const verts = [pt(t0,p0)];
    if (j > 0) verts.push(pt(t0,p1));
    if (j < stacks - 1) verts.push(pt(t1,p1));
    if (j > 0) verts.push(pt(t1,p0)); else { verts.push(pt(t0,p1)); verts.push(pt(t1,p1)); }
    if (verts.length >= 3) polys.push(new Polygon(verts));
  }
  return new CSG(polys);
}
function makeCylinder(rBottom = 10, rTop = 10, height = 20, segments = 24, center = true) {
  const rb = Number(rBottom), rt = Number(rTop), h = Number(height);
  if (!(h > 0) || rb < 0 || rt < 0 || (rb === 0 && rt === 0)) throw new Error("cylinder requires height > 0 and positive radius.");
  const segs = Math.min(32, Math.max(6, Math.round(Number(segments) || 24)));
  const z0 = center ? -h/2 : 0, z1 = center ? h/2 : h, c0 = new Vec3(0,0,z0), c1 = new Vec3(0,0,z1), polys = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i/segs)*Math.PI*2, a1 = ((i+1)/segs)*Math.PI*2;
    const b0 = new Vec3(Math.cos(a0)*rb, Math.sin(a0)*rb, z0), b1 = new Vec3(Math.cos(a1)*rb, Math.sin(a1)*rb, z0);
    const t0 = new Vec3(Math.cos(a0)*rt, Math.sin(a0)*rt, z1), t1 = new Vec3(Math.cos(a1)*rt, Math.sin(a1)*rt, z1);
    if (rb > 0) polys.push(new Polygon([c0.clone(), b1.clone(), b0.clone()]));
    if (rt > 0) polys.push(new Polygon([c1.clone(), t0.clone(), t1.clone()]));
    if (rb > 0 && rt > 0) polys.push(new Polygon([b0, b1, t1, t0]));
    else if (rb > 0) polys.push(new Polygon([b0, b1, c1.clone()]));
    else polys.push(new Polygon([c0.clone(), t1, t0]));
  }
  return new CSG(polys);
}
function makeTorus(majorR = 15, minorR = 4, majorSegs = 20, minorSegs = 12) {
  const R = Number(majorR), r = Number(minorR);
  if (!(R > 0 && r > 0 && r < R)) throw new Error("torus requires major_radius > minor_radius > 0.");
  const uSeg = Math.min(28, Math.max(8, Math.round(Number(majorSegs) || 20))), vSeg = Math.min(20, Math.max(6, Math.round(Number(minorSegs) || 12)));
  const pt = (u, v) => new Vec3((R + r*Math.cos(v))*Math.cos(u), (R + r*Math.cos(v))*Math.sin(u), r*Math.sin(v));
  const polys = [];
  for (let i = 0; i < uSeg; i++) for (let j = 0; j < vSeg; j++) {
    const u0 = (i/uSeg)*Math.PI*2, u1 = ((i+1)/uSeg)*Math.PI*2, v0 = (j/vSeg)*Math.PI*2, v1 = ((j+1)/vSeg)*Math.PI*2;
    polys.push(new Polygon([pt(u0,v0), pt(u1,v0), pt(u1,v1), pt(u0,v1)]));
  }
  return new CSG(polys);
}
function rotateVec(v, deg) {
  const [rx, ry, rz] = (deg || [0,0,0]).map((d) => (Number(d) || 0) * Math.PI / 180);
  let { x, y, z } = v;
  if (rx) { const c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y*c - z*s, y*s + z*c]; }
  if (ry) { const c = Math.cos(ry), s = Math.sin(ry); [x, z] = [x*c + z*s, -x*s + z*c]; }
  if (rz) { const c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x*c - y*s, x*s + y*c]; }
  return new Vec3(x, y, z);
}
function evalSpec(spec, counter = { n: 0 }) {
  if (!spec || typeof spec !== "object") throw new Error("CSG spec must be an object.");
  if (++counter.n > MAX_NODES) throw new Error("CSG tree exceeds max node count (" + MAX_NODES + ").");
  const op = String(spec.op || spec.type || "").toLowerCase();
  let csg;
  if (op === "box" || op === "cube") csg = makeBox(spec.size ?? [20,20,20], spec.center !== false);
  else if (op === "sphere") csg = makeSphere(spec.radius ?? 10, spec.segments ?? 16);
  else if (op === "cylinder") csg = makeCylinder(spec.radius_bottom ?? spec.radius ?? 10, spec.radius_top ?? spec.radius ?? 10, spec.height ?? 20, spec.segments ?? 24, spec.center !== false);
  else if (op === "cone") csg = makeCylinder(spec.radius ?? 10, 0, spec.height ?? 20, spec.segments ?? 24, spec.center !== false);
  else if (op === "torus") csg = makeTorus(spec.major_radius ?? 15, spec.minor_radius ?? 4, spec.major_segments ?? 20, spec.minor_segments ?? 12);
  else if (op === "translate") { const [dx,dy,dz] = (spec.offset || [0,0,0]).map(Number); csg = evalSpec(spec.child, counter).mapVertices((v) => new Vec3(v.x+dx, v.y+dy, v.z+dz)); }
  else if (op === "rotate") csg = evalSpec(spec.child, counter).mapVertices((v) => rotateVec(v, spec.degrees));
  else if (op === "scale") { const f = Array.isArray(spec.factor) ? spec.factor.map(Number) : [Number(spec.factor), Number(spec.factor), Number(spec.factor)]; csg = evalSpec(spec.child, counter).mapVertices((v) => new Vec3(v.x*f[0], v.y*f[1], v.z*f[2]), (f[0]*f[1]*f[2]) < 0); }
  else if (op === "union" || op === "subtract" || op === "intersect") {
    if (!Array.isArray(spec.children) || spec.children.length < 2) throw new Error(op + " requires at least 2 children.");
    csg = evalSpec(spec.children[0], counter);
    for (let i = 1; i < spec.children.length; i++) {
      const next = evalSpec(spec.children[i], counter);
      csg = op === "union" ? csg.union(next) : op === "subtract" ? csg.subtract(next) : csg.intersect(next);
      if (csg.polygons.length > MAX_POLYGONS) throw new Error("Mesh exceeded polygon budget (" + MAX_POLYGONS + ").");
    }
  } else throw new Error("Unsupported op: " + op);
  if (spec.scale && op !== "scale") { const f = Array.isArray(spec.scale) ? spec.scale.map(Number) : [Number(spec.scale), Number(spec.scale), Number(spec.scale)]; csg = csg.mapVertices((v) => new Vec3(v.x*f[0], v.y*f[1], v.z*f[2]), (f[0]*f[1]*f[2]) < 0); }
  if (spec.rotate && op !== "rotate") csg = csg.mapVertices((v) => rotateVec(v, spec.rotate));
  if (spec.translate && op !== "translate") { const [dx,dy,dz] = spec.translate.map(Number); csg = csg.mapVertices((v) => new Vec3(v.x+dx, v.y+dy, v.z+dz)); }
  return csg;
}

function triangulate(csg) {
  const tris = [];
  for (const p of csg.polygons) {
    const v = p.vertices;
    for (let i = 2; i < v.length; i++) {
      const a = v[0], b = v[i-1], c = v[i], n = b.minus(a).cross(c.minus(a)), len = n.length();
      if (len > 1e-10) tris.push({ a, b, c, n: n.dividedBy(len), area: 0.5 * len });
    }
  }
  return tris;
}
function analyzeTriangles(tris, infillPct = 20) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity, area = 0, vol6 = 0;
  for (const t of tris) {
    area += t.area; vol6 += t.a.dot(t.b.cross(t.c));
    for (const p of [t.a, t.b, t.c]) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
  }
  const volumeMm3 = Math.abs(vol6) / 6, volumeCm3 = volumeMm3 / 1000, r2 = (v) => Number(v.toFixed(2));
  const effFill = Math.min(1, Math.max(0.1, (Number(infillPct) || 20) / 100 + 0.25));
  return {
    triangles: tris.length,
    bounds_mm: { min: [r2(minX), r2(minY), r2(minZ)], max: [r2(maxX), r2(maxY), r2(maxZ)] },
    size_mm: [r2(maxX - minX), r2(maxY - minY), r2(maxZ - minZ)],
    surface_area_mm2: r2(area), volume_mm3: r2(volumeMm3), volume_cm3: Number(volumeCm3.toFixed(3)),
    est_pla_grams: Number((volumeCm3 * 1.24 * effFill).toFixed(1)),
    est_petg_grams: Number((volumeCm3 * 1.27 * effFill).toFixed(1)),
  };
}
function buildBinaryStl(tris) {
  const buf = new ArrayBuffer(84 + tris.length * 50), view = new DataView(buf), header = "mcp-plugin-3d binary STL (mm)";
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, tris.length, true);
  let off = 84;
  for (const t of tris) {
    view.setFloat32(off, t.n.x, true); off += 4; view.setFloat32(off, t.n.y, true); off += 4; view.setFloat32(off, t.n.z, true); off += 4;
    for (const p of [t.a, t.b, t.c]) { view.setFloat32(off, p.x, true); off += 4; view.setFloat32(off, p.y, true); off += 4; view.setFloat32(off, p.z, true); off += 4; }
    view.setUint16(off, 0, true); off += 2;
  }
  return new Uint8Array(buf);
}
function buildObj(tris) {
  const lines = ["# mcp-plugin-3d OBJ (mm)"]; let idx = 1;
  for (const t of tris) {
    lines.push("v " + t.a.x.toFixed(4) + " " + t.a.y.toFixed(4) + " " + t.a.z.toFixed(4));
    lines.push("v " + t.b.x.toFixed(4) + " " + t.b.y.toFixed(4) + " " + t.b.z.toFixed(4));
    lines.push("v " + t.c.x.toFixed(4) + " " + t.c.y.toFixed(4) + " " + t.c.z.toFixed(4));
    lines.push("f " + idx + " " + (idx + 1) + " " + (idx + 2)); idx += 3;
  }
  return lines.join("\n");
}
function encodeSpecB64(spec) {
  const bytes = new TextEncoder().encode(JSON.stringify(spec));
  let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeSpecB64(b64) {
  const pad = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
  const bin = atob(pad), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}
const escapeHtml = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const PRESETS = {
  l_bracket: { description: "40x40x20mm L-bracket (4mm walls) with two M5 mounting holes", spec: { op: "subtract", children: [{ op: "union", children: [{ op: "box", size: [40, 20, 4], center: false }, { op: "box", size: [4, 20, 40], center: false }] }, { op: "cylinder", radius: 2.7, height: 12, segments: 20, translate: [26, 10, 2] }, { op: "cylinder", radius: 2.7, height: 12, segments: 20, rotate: [0, 90, 0], translate: [2, 10, 26] }] } },
  spacer: { description: "20mm OD x 8mm ID x 10mm tall washer/spacer", spec: { op: "subtract", children: [{ op: "cylinder", radius: 10, height: 10, segments: 28 }, { op: "cylinder", radius: 4, height: 14, segments: 24 }] } },
  open_box: { description: "60x40x25mm open-top organizer tray with 3mm walls", spec: { op: "subtract", children: [{ op: "box", size: [60, 40, 25], center: false }, { op: "box", size: [54, 34, 24], center: false, translate: [3, 3, 3] }] } },
  hex_collar: { description: "Hexagonal collar (24mm across corners, 10mm bore, 12mm tall)", spec: { op: "subtract", children: [{ op: "cylinder", radius: 12, height: 12, segments: 6 }, { op: "cylinder", radius: 5, height: 16, segments: 24 }] } },
};

function renderViewerHtml(label, metrics, tris, specB64, activePreset = "") {
  const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "model";
  const stlUrl = "/3d/stl?spec=" + encodeURIComponent(specB64) + "&name=" + encodeURIComponent(safeName + ".stl");
  const objUrl = "/3d/obj?spec=" + encodeURIComponent(specB64) + "&name=" + encodeURIComponent(safeName + ".obj");
  const pos = [], norm = [];
  const [minX, minY, minZ] = metrics.bounds_mm.min, [maxX, maxY, maxZ] = metrics.bounds_mm.max;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  const radius = Math.max(1, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2);
  for (const t of tris) for (const p of [t.a, t.b, t.c]) {
    pos.push(Number((p.x - cx).toFixed(3)), Number((p.y - cy).toFixed(3)), Number((p.z - cz).toFixed(3)));
    norm.push(Number(t.n.x.toFixed(3)), Number(t.n.y.toFixed(3)), Number(t.n.z.toFixed(3)));
  }
  const presetPills = Object.keys(PRESETS).map((k) => '<a class="pill' + (k === activePreset ? " active" : "") + '" href="/3d/view/' + k + '">' + k + "</a>").join("");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />',
    '<title>' + escapeHtml(label) + ' · 3D Viewer</title><style>',
    '*{box-sizing:border-box;}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;display:flex;flex-direction:column;height:100vh;}',
    'header{padding:.75rem 1.25rem;background:#1e293b;border-bottom:1px solid #334155;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem;}',
    '.left{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;}h1{font-size:1.05rem;margin:0;}',
    '.pills{display:flex;gap:.35rem;flex-wrap:wrap;}.pill{font-size:.76rem;padding:.25rem .6rem;border-radius:999px;background:#334155;color:#e2e8f0;text-decoration:none;}',
    '.pill.active{background:#38bdf8;color:#0f172a;font-weight:600;}.actions{display:flex;gap:.5rem;flex-wrap:wrap;}',
    '.btn{background:#38bdf8;color:#0f172a;font-weight:600;padding:.45rem .9rem;border-radius:7px;text-decoration:none;border:none;cursor:pointer;font-size:.85rem;}',
    '.btn.sec{background:#334155;color:#f8fafc;}main{flex:1;position:relative;min-height:320px;}',
    'canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none;}canvas:active{cursor:grabbing;}',
    'footer{padding:.75rem 1.25rem;background:#1e293b;border-top:1px solid #334155;display:flex;flex-wrap:wrap;gap:1.25rem;font-size:.84rem;color:#cbd5e1;}strong{color:#f8fafc;}',
    '</style></head><body>',
    '<header><div class="left"><h1>' + escapeHtml(label) + '</h1><div class="pills">' + presetPills + '</div></div><div class="actions">',
    '<button class="btn sec" id="toggle-wire" type="button">Wireframe</button><button class="btn sec" id="reset-view" type="button">Reset View</button>',
    '<a class="btn" href="' + escapeHtml(stlUrl) + '" download="' + escapeHtml(safeName) + '.stl">Download STL</a>',
    '<a class="btn sec" href="' + escapeHtml(objUrl) + '" download="' + escapeHtml(safeName) + '.obj">Download OBJ</a></div></header>',
    '<main><canvas id="gl"></canvas></main>',
    '<footer><div><strong>Size:</strong> ' + metrics.size_mm[0] + ' × ' + metrics.size_mm[1] + ' × ' + metrics.size_mm[2] + ' mm</div>',
    '<div><strong>Volume:</strong> ' + metrics.volume_cm3 + ' cm³</div><div><strong>Est. PLA:</strong> ~' + metrics.est_pla_grams + ' g</div><div><strong>Triangles:</strong> ' + metrics.triangles + '</div><div>Drag to orbit · Scroll to zoom</div></footer>',
    '<script>',
    'const POS=new Float32Array(' + JSON.stringify(pos) + '),NORM=new Float32Array(' + JSON.stringify(norm) + '),RADIUS=' + radius.toFixed(3) + ';',
    'const canvas=document.getElementById("gl"),gl=canvas.getContext("webgl",{antialias:true});',
    'let yaw=.65,pitch=.55,dist=RADIUS*2.8,wireframe=false;',
    'const vs="attribute vec3 aPos;attribute vec3 aNorm;uniform mat4 uMVP;varying vec3 vNorm;void main(){vNorm=aNorm;gl_Position=uMVP*vec4(aPos,1.0);}";',
    'const fs="precision mediump float;varying vec3 vNorm;uniform float uWire;void main(){if(uWire>0.5){gl_FragColor=vec4(0.22,0.74,0.97,1.0);return;}vec3 n=normalize(vNorm);float d1=max(dot(n,normalize(vec3(0.6,0.4,0.8))),0.0);float d2=max(dot(n,normalize(vec3(-0.6,-0.5,0.3))),0.0);gl_FragColor=vec4(vec3(0.18,0.58,0.82)*(0.28+0.65*d1)+vec3(0.12,0.22,0.34)*d2,1.0);}";',
    'function compile(t,s){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);return sh;}',
    'const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,vs));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);gl.useProgram(prog);',
    'const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,POS,gl.STATIC_DRAW);const aPos=gl.getAttribLocation(prog,"aPos");gl.enableVertexAttribArray(aPos);gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,0,0);',
    'const nb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,nb);gl.bufferData(gl.ARRAY_BUFFER,NORM,gl.STATIC_DRAW);const aNorm=gl.getAttribLocation(prog,"aNorm");gl.enableVertexAttribArray(aNorm);gl.vertexAttribPointer(aNorm,3,gl.FLOAT,false,0,0);',
    'const uMVP=gl.getUniformLocation(prog,"uMVP"),uWire=gl.getUniformLocation(prog,"uWire");',
    'function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}',
    'function persp(f,a,n,fa){const t=1/Math.tan(f/2),nf=1/(n-fa);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(fa+n)*nf,-1,0,0,2*fa*n*nf,0]);}',
    'function lookAt(e){const l=Math.hypot(e[0],e[1],e[2]),zx=e[0]/l,zy=e[1]/l,zz=e[2]/l;let xx=-zy,xy=zx,xz=0;const xl=Math.hypot(xx,xy)||1;xx/=xl;xy/=xl;const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;return new Float32Array([xx,yx,zx,0,xy,yy,zy,0,xz,yz,zz,0,-(xx*e[0]+xy*e[1]+xz*e[2]),-(yx*e[0]+yy*e[1]+yz*e[2]),-(zx*e[0]+zy*e[1]+zz*e[2]),1]);}',
    'function draw(){const d=window.devicePixelRatio||1,w=canvas.clientWidth*d,h=canvas.clientHeight*d;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.06,.09,.16,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);const eye=[dist*Math.cos(pitch)*Math.cos(yaw),dist*Math.cos(pitch)*Math.sin(yaw),dist*Math.sin(pitch)];gl.uniformMatrix4fv(uMVP,false,mul(persp(.8,canvas.width/Math.max(1,canvas.height),RADIUS*.02,RADIUS*40),lookAt(eye)));gl.uniform1f(uWire,wireframe?1:0);gl.drawArrays(wireframe?gl.LINES:gl.TRIANGLES,0,POS.length/3);}',
    'let drag=false,lx=0,ly=0;canvas.addEventListener("pointerdown",e=>{drag=true;lx=e.clientX;ly=e.clientY;canvas.setPointerCapture(e.pointerId);});canvas.addEventListener("pointerup",()=>{drag=false;});canvas.addEventListener("pointermove",e=>{if(!drag)return;yaw-=(e.clientX-lx)*.01;pitch=Math.max(-1.5,Math.min(1.5,pitch+(e.clientY-ly)*.01));lx=e.clientX;ly=e.clientY;draw();});canvas.addEventListener("wheel",e=>{e.preventDefault();dist=Math.max(RADIUS*.8,Math.min(RADIUS*12,dist*(1+e.deltaY*.001)));draw();},{passive:false});',
    'document.getElementById("toggle-wire").onclick=()=>{wireframe=!wireframe;draw();};document.getElementById("reset-view").onclick=()=>{yaw=.65;pitch=.55;dist=RADIUS*2.8;draw();};window.addEventListener("resize",draw);draw();',
    '</script></body></html>',
  ].join("\n");
}

function renderMcpApp3dShell() {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />',
    '<title>3D Model MCP App</title><style>',
    'body{margin:0;padding:14px;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;}',
    '.card{background:#1e293b;border-radius:12px;padding:14px;}',
    'h1{font-size:1rem;margin:0 0 8px;}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:10px 0;}',
    '.stat{background:#0f172a;padding:8px 10px;border-radius:8px;font-size:.82rem;}.stat strong{display:block;color:#38bdf8;font-size:.95rem;}',
    '.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;}',
    '.btn{background:#38bdf8;color:#0f172a;font-weight:600;padding:7px 12px;border-radius:7px;text-decoration:none;font-size:.84rem;}',
    '.btn.sec{background:#334155;color:#f8fafc;}',
    '</style></head><body><div class="card"><h1 id="title">Waiting for 3D model result...</h1><div class="grid" id="stats"></div><div class="actions" id="actions"></div></div>',
    '<script>',
    'function render(d){',
    '  document.getElementById("title").textContent=d.label||"3D Model";',
    '  const m=d.metrics||{};',
    '  document.getElementById("stats").innerHTML=',
    '    "<div class=stat>Size (mm)<strong>"+(m.size_mm?m.size_mm.join(" × "):"-")+"</strong></div>"+',
    '    "<div class=stat>Volume<strong>"+(m.volume_cm3??"-")+" cm³</strong></div>"+',
    '    "<div class=stat>Est. PLA<strong>~"+(m.est_pla_grams??"-")+" g</strong></div>"+',
    '    "<div class=stat>Triangles<strong>"+(m.triangles??"-")+"</strong></div>";',
    '  const act=document.getElementById("actions"); act.innerHTML="";',
    '  if(d.view_url) act.innerHTML+="<a class=btn href=\\""+d.view_url+"\\" target=_blank>Open WebGL Viewer</a>";',
    '  if(d.stl_url) act.innerHTML+="<a class=\\"btn sec\\" href=\\""+d.stl_url+"\\" target=_blank>Download STL</a>";',
    '  if(d.obj_url) act.innerHTML+="<a class=\\"btn sec\\" href=\\""+d.obj_url+"\\" target=_blank>Download OBJ</a>";',
    '}',
    'window.addEventListener("message",(ev)=>{',
    '  const msg=ev.data; if(!msg||typeof msg!=="object") return;',
    '  if(msg.method==="ui/notifications/tool-result"||msg.method==="notifications/tool-result"){',
    '    const txt=msg.params?.content?.find(c=>c.type==="text")?.text;',
    '    if(txt){ try{ render(JSON.parse(txt)); }catch{} }',
    '  }',
    '});',
    'window.parent?.postMessage({jsonrpc:"2.0",method:"ui/notifications/initialized",params:{}}, "*");',
    '</script></body></html>',
  ].join("\n");
}

const TOOLS = {
  model3d_build: {
    definition: {
      name: "model3d_build",
      description: "Build a parametric 3D CSG model (mm) on Cloudflare Edge. Returns structured JSON with bounding box, volume, filament estimate, hosted /3d/view WebGL preview URL, and direct binary .stl / .obj download URLs.",
      inputSchema: {
        type: "object",
        properties: {
          spec: { type: "object", description: "Declarative CSG tree." },
          label: { type: "string", default: "3D Model" },
          infill_pct: { type: "number", default: 20 },
        },
        required: ["spec"],
      },
      _meta: { ui: { resourceUri: UI_RESOURCE_URI } },
    },
    handler: async (args, originUrl) => {
      const tris = triangulate(evalSpec(args.spec));
      const metrics = analyzeTriangles(tris, args.infill_pct);
      const label = args.label || "3D Model";
      const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "model";
      const specB64 = encodeSpecB64(args.spec);
      const payload = {
        label,
        metrics,
        view_url: originUrl + "/3d/view?spec=" + encodeURIComponent(specB64) + "&label=" + encodeURIComponent(label),
        stl_url: originUrl + "/3d/stl?spec=" + encodeURIComponent(specB64) + "&name=" + encodeURIComponent(safeName + ".stl"),
        obj_url: originUrl + "/3d/obj?spec=" + encodeURIComponent(specB64) + "&name=" + encodeURIComponent(safeName + ".obj"),
      };
      return {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
        _meta: { ui: { resourceUri: UI_RESOURCE_URI } },
      };
    },
  },
  model3d_measure: {
    definition: {
      name: "model3d_measure",
      description: "Compute bounding box, dimensions (mm), surface area, volume, triangle count, and estimated PLA/PETG filament grams for a CSG spec.",
      inputSchema: {
        type: "object",
        properties: { spec: { type: "object" }, infill_pct: { type: "number", default: 20 } },
        required: ["spec"],
      },
    },
    handler: async (args) => {
      const tris = triangulate(evalSpec(args.spec));
      return { content: [{ type: "text", text: JSON.stringify(analyzeTriangles(tris, args.infill_pct), null, 2) }] };
    },
  },
  model3d_presets: {
    definition: {
      name: "model3d_presets",
      description: "List built-in parametric CSG example specs (l_bracket, spacer, open_box, hex_collar).",
      inputSchema: { type: "object", properties: {} },
    },
    handler: async () => ({ content: [{ type: "text", text: JSON.stringify(PRESETS, null, 2) }] }),
  },
};

const RESOURCES = [
  {
    uri: UI_RESOURCE_URI,
    name: "3D Model Interactive Summary & Viewer",
    description: "MCP App HTML card for 3D CSG metrics and direct WebGL/STL/OBJ links.",
    mimeType: "text/html;profile=mcp-app",
  },
];

const jsonRpc = (id, body) =>
  new Response(JSON.stringify({ jsonrpc: "2.0", id, ...body }), {
    headers: { "Content-Type": "application/json", "X-MCP-Route": "mcp-plugin-3d" },
  });

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const { pathname, searchParams } = url;
    const publicOrigin = request.headers.get("X-Forwarded-Origin") || url.origin;

    if (pathname === "/health" || pathname === "/3d/health") {
      return new Response(JSON.stringify({
        status: "ok", service: SERVICE_INFO, tools: Object.keys(TOOLS),
        resources: RESOURCES.map((r) => r.uri), presets: Object.keys(PRESETS),
      }), { headers: { "Content-Type": "application/json" } });
    }

    if (pathname === "/" && request.method === "GET") {
      const presetKey = "l_bracket";
      const spec = PRESETS[presetKey].spec;
      const tris = triangulate(evalSpec(spec)), metrics = analyzeTriangles(tris);
      return new Response(renderViewerHtml("Preset: " + presetKey, metrics, tris, encodeSpecB64(spec), presetKey), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    const m = pathname.match(/^\/3d\/(view|stl|obj)(?:\/([a-z0-9_]+))?\/?$/i);
    if (m && request.method === "GET") {
      const action = m[1].toLowerCase(), pathPreset = m[2] ? m[2].toLowerCase() : "";
      const b64 = searchParams.get("spec");
      const presetKey = pathPreset || searchParams.get("preset") || (!b64 && action === "view" ? "l_bracket" : "");
      let spec;
      try {
        if (b64) spec = decodeSpecB64(b64);
        else if (presetKey && PRESETS[presetKey]) spec = PRESETS[presetKey].spec;
        else return new Response("Missing ?spec= or valid preset", { status: 400 });
        const tris = triangulate(evalSpec(spec)), metrics = analyzeTriangles(tris);
        if (action === "stl") {
          const name = (searchParams.get("name") || (presetKey || "model") + ".stl").replace(/[^a-zA-Z0-9._-]/g, "_");
          return new Response(buildBinaryStl(tris), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="' + name + '"', "Cache-Control": "private, max-age=3600" } });
        }
        if (action === "obj") {
          const name = (searchParams.get("name") || (presetKey || "model") + ".obj").replace(/[^a-zA-Z0-9._-]/g, "_");
          return new Response(buildObj(tris), { headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": 'attachment; filename="' + name + '"', "Cache-Control": "private, max-age=3600" } });
        }
        const label = searchParams.get("label") || (presetKey ? "Preset: " + presetKey : "3D Model");
        return new Response(renderViewerHtml(label, metrics, tris, b64 || encodeSpecB64(spec), presetKey), { headers: { "Content-Type": "text/html; charset=utf-8" } });
      } catch (e) { return new Response("3D build error: " + e.message, { status: 400 }); }
    }

    if (pathname === "/mcp" && request.method === "POST") {
      let rpc;
      try { rpc = await request.json(); } catch { return jsonRpc(null, { error: { code: -32700, message: "Invalid JSON" } }); }
      const { id, method, params } = rpc;
      if (method === "ping") return jsonRpc(id, { result: {} });
      if (method === "initialize") {
        return jsonRpc(id, { result: { protocolVersion: params?.protocolVersion || "2025-03-26", capabilities: { tools: {}, resources: {} }, serverInfo: SERVICE_INFO } });
      }
      if (method === "tools/list") return jsonRpc(id, { result: { tools: Object.values(TOOLS).map((t) => t.definition) } });
      if (method === "resources/list") return jsonRpc(id, { result: { resources: RESOURCES } });
      if (method === "resources/read") {
        if (params?.uri === UI_RESOURCE_URI) {
          return jsonRpc(id, { result: { contents: [{ uri: UI_RESOURCE_URI, mimeType: "text/html;profile=mcp-app", text: renderMcpApp3dShell() }] } });
        }
        return jsonRpc(id, { error: { code: -32602, message: "Unknown 3D resource: " + params?.uri } });
      }
      if (method === "tools/call") {
        const tool = TOOLS[params?.name];
        if (!tool) return jsonRpc(id, { error: { code: -32601, message: "Unknown 3D tool: " + params?.name } });
        try { return jsonRpc(id, { result: await tool.handler(params?.arguments || {}, publicOrigin) }); }
        catch (err) { return jsonRpc(id, { result: { isError: true, content: [{ type: "text", text: err.message }] } }); }
      }
      return jsonRpc(id, { error: { code: -32601, message: "Unsupported method: " + method } });
    }
    return new Response("Not Found", { status: 404 });
  },
};
