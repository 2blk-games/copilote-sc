// La roche du cadran de minage : un bloc à facettes fabriqué par l'app (aucun modèle du jeu).
// C'est une image, pas la roche visée : le jeu ne donne ni sa forme ni sa composition.
// Seule sa taille à l'écran suit une vraie donnée, la masse lue ou tapée.
import * as THREE from 'three';

/** Tirage répétable : la roche a la même forme à chaque ouverture. */
function tirage(graine: number) {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function construireRoche(): THREE.Mesh {
  const hasard = tirage(41);
  // Une boule cabossée, puis taillée par des plans : chaque coupe laisse un méplat, comme un éclat.
  const coupes = Array.from({ length: 16 }, () => {
    const z = hasard() * 2 - 1;
    const t = hasard() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    return { n: new THREE.Vector3(r * Math.cos(t), z, r * Math.sin(t)), d: 0.6 + hasard() * 0.28 };
  });
  const g = new THREE.IcosahedronGeometry(1, 6);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    v.multiplyScalar(1 + 0.12 * Math.sin(2.1 * v.x + 0.7) * Math.cos(1.7 * v.y - 0.3) + 0.08 * Math.sin(2.6 * v.z + 1.9));
    for (const c of coupes) {
      const depasse = v.dot(c.n) - c.d;
      if (depasse > 0) v.addScaledVector(c.n, -depasse);
    }
    pos.setXYZ(i, v.x * 1.16, v.y * 0.98, v.z);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g);
}

/** Taille à l'écran pour une masse en kg : une petite roche reste lisible, une énorme remplit le cadran. */
export function echellePourMasse(masse: number | null | undefined): number {
  if (!masse || masse <= 0) return 0.7;
  const t = Math.min(1, Math.max(0, Math.log10(masse / 300) / Math.log10(30000 / 300)));
  return 0.55 + 0.45 * t;
}
