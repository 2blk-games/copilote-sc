// Deux modèles .glb de remplacement, dessinés ici : un vaisseau générique (le nez vers -z) et un mannequin.
// Ils ne ressemblent à rien du jeu, ils servent seulement à voir l'hologramme et sa bulle.

/** Relie des sections (anneaux de points) en triangles. */
function relier(anneaux, t) {
  for (let i = 0; i + 1 < anneaux.length; i++) {
    const a = anneaux[i], b = anneaux[i + 1], n = a.length;
    for (let k = 0; k < n; k++) { const l = (k + 1) % n; t.push(a[k], b[k], a[l], a[l], b[k], b[l]); }
  }
  for (const [an, sens] of [[anneaux[0], 1], [anneaux.at(-1), -1]])
    for (let k = 1; k + 1 < an.length; k++) t.push(an[0], ...(sens > 0 ? [an[k], an[k + 1]] : [an[k + 1], an[k]]));
}
const anneau = (x, y, z, lx, ly, n = 8) => Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * Math.PI * 2; return [x + lx * Math.cos(a), y + ly * Math.sin(a), z]; });
const anneauH = (x, y, z, rx, rz, n = 10) => Array.from({ length: n }, (_, k) => { const a = -(k / n) * Math.PI * 2; return [x + rx * Math.cos(a), y, z + rz * Math.sin(a)]; });

function glb(triangles) {
  const pos = [], nor = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = triangles.slice(i, i + 3);
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { pos.push(...p); nor.push(...n.map((x) => x / l)); }
  }
  const nb = pos.length / 3, axe = (k, f) => f(...Array.from({ length: Math.min(nb, 1e5) }, (_, i) => pos[i * 3 + k]));
  const bin = Buffer.from(new Float32Array([...pos, ...nor]).buffer);
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'coque' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 } }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: nb, type: 'VEC3', min: [0, 1, 2].map((k) => axe(k, Math.min)), max: [0, 1, 2].map((k) => axe(k, Math.max)) },
      { bufferView: 1, componentType: 5126, count: nb, type: 'VEC3' },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: nb * 12 }, { buffer: 0, byteOffset: nb * 12, byteLength: nb * 12 }],
    buffers: [{ byteLength: bin.length }],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const bloc = (type, d) => { const e = Buffer.alloc(8); e.writeUInt32LE(d.length, 0); e.writeUInt32LE(type, 4); return Buffer.concat([e, d]); };
  const corps = Buffer.concat([bloc(0x4e4f534a, j), bloc(0x004e4942, bin)]);
  const tete = Buffer.alloc(12); tete.writeUInt32LE(0x46546c67, 0); tete.writeUInt32LE(2, 4); tete.writeUInt32LE(12 + corps.length, 8);
  return Buffer.concat([tete, corps]);
}

export function vaisseau() {
  const t = [];
  relier([[-12, 0.4, 0.3], [-10, 1.1, 0.7], [-7, 1.8, 1.3], [-2, 2.4, 1.7], [5, 2.6, 1.8], [9, 2.2, 1.6], [11, 1.5, 1.1]].map(([z, x, y]) => anneau(0, 0, z, x, y)), t);
  relier([[-6.5, 0.5, 0.2], [-5, 1, 0.7], [-2.5, 1, 0.6], [-1, 0.6, 0.2]].map(([z, x, y]) => anneau(0, 1.5, z, x, y, 6)), t);
  for (const s of [-1, 1]) {
    const profil = (x, z0, z1, y, e) => [[x * s, y - e, z0], [x * s, y - e, z1], [x * s, y + e, z1], [x * s, y + e, z0]].map((p) => p);
    relier([profil(2, -2, 7, 0, 0.35), profil(6, 2, 8, -0.3, 0.22), profil(9.5, 5.5, 8.6, -0.7, 0.1)], t);
    relier([[2.5, 0.7], [4, 1], [8, 1], [10.5, 0.7]].map(([z, r]) => anneau(4.6 * s, 0.1, z, r, r)), t);
    relier([[-9, 0.15], [-4, 0.22], [-2, 0.3]].map(([z, r]) => anneau(2.6 * s, -0.7, z, r, r, 6)), t);
  }
  return glb(t);
}

export function mannequin() {
  const t = [];
  const colonne = (points) => relier(points.map(([x, y, z, rx, rz]) => anneauH(x, y, z, rx, rz)), t);
  colonne([[0, 0.95, 0, 0.17, 0.13], [0, 1.1, 0, 0.16, 0.12], [0, 1.3, 0, 0.21, 0.15], [0, 1.45, 0, 0.2, 0.13], [0, 1.52, 0, 0.08, 0.08]]);
  colonne([[0, 1.53, 0, 0.09, 0.1], [0, 1.6, 0, 0.13, 0.14], [0, 1.72, 0, 0.13, 0.14], [0, 1.82, 0, 0.07, 0.08]]);
  for (const s of [-1, 1]) {
    colonne([[0.12 * s, 0, 0.04, 0.07, 0.13], [0.12 * s, 0.1, 0, 0.07, 0.08], [0.12 * s, 0.45, 0, 0.085, 0.09], [0.1 * s, 0.9, 0, 0.1, 0.11]]);
    colonne([[0.37 * s, 0.78, 0.02, 0.04, 0.05], [0.35 * s, 0.9, 0, 0.055, 0.06], [0.31 * s, 1.15, 0, 0.06, 0.07], [0.25 * s, 1.45, 0, 0.08, 0.09]]);
  }
  return glb(t);
}
