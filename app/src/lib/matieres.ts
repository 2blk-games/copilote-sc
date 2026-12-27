// Les vraies matières d'un modèle tiré du jeu : peinture, métal, vitrages, marquages (ADR 0029).
// Le modèle garde ses couleurs et ses images ; on y ajoute un liseré lumineux, qui dit l'état de la coque.
import * as THREE from 'three';
import { NOMBRE_ZONES } from './zonesModele';

/** Ce que le modèle dit d'une matière. `genre` est écrit par la préparation (crates/modele3d) ; un modèle
 *  qui n'y est pas passé porte encore les indications de StarBreaker. */
interface Indications {
  genre?: 'plein' | 'verre' | 'decalque' | 'cache';
  shader?: string;
  semantic?: { is_glass?: boolean; is_decal?: boolean; is_hidden?: boolean };
}

export function genreDe(m: { userData: Indications; map?: unknown }): 'plein' | 'verre' | 'decalque' | null {
  const { genre, shader, semantic: s } = m.userData;
  if (genre) return genre === 'cache' ? null : genre;
  if (s?.is_hidden || shader === 'NoDraw') return null;
  if (s?.is_glass || shader === 'GlassPBR') return 'verre';
  // Un marquage sans son image couvrirait la pièce d'un aplat.
  if (s?.is_decal) return m.map ? 'decalque' : null;
  return 'plein';
}

/** `uZones` : une couleur et une force par zone du modèle (zonesModele.ts), pour allumer une blessure ou une panne. */
export interface Lisere { uLisere: { value: THREE.Color }; uForce: { value: number }; uZones: { value: THREE.Vector4[] } }
export const zonesEteintes = () => Array.from({ length: NOMBRE_ZONES }, () => new THREE.Vector4());

const NEUTRE = '#7f8894';
const PEAU = '#4a5563';

function eclairer(m: THREE.MeshStandardMaterial, lisere: Lisere) {
  m.onBeforeCompile = (programme) => {
    Object.assign(programme.uniforms, lisere);
    // La force est calculée par sommet : au bord d'une zone, la lueur se fond dans le reste.
    programme.vertexShader = programme.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float _systeme;\nuniform vec4 uZones[${NOMBRE_ZONES}];\nvarying vec4 vZone;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = uZones[int(_systeme + 0.5)];\nvZone.rgb *= vZone.a;');
    programme.fragmentShader = programme.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLisere;\nuniform float uForce;\nvarying vec4 vZone;')
      .replace('#include <opaque_fragment>', `float bord = 1.0 - abs(dot(normal, normalize(vViewPosition)));
outgoingLight = outgoingLight * (1.0 - 0.5 * vZone.a) + vZone.rgb * (0.16 + 1.1 * dot(outgoingLight, vec3(0.3, 0.6, 0.1)) + 0.7 * bord * bord);
outgoingLight += uLisere * uForce * (1.0 - vZone.a) * pow(bord, 3.0);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lisere';
}

/** Règle les matières d'un modèle et cache ce qui ne doit pas se voir. `masquer` : maillages à taire, par leur nom. */
export function colorer(modele: THREE.Object3D, lisere: Lisere, masquer?: RegExp) {
  const vues = new Map<THREE.Material, THREE.MeshStandardMaterial | null>();
  const regler = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial | null => {
    const genre = genreDe(m);
    if (!genre) return null;
    // Dans le jeu, la couleur des sommets dose l'usure : affichée telle quelle, elle teinte tout en bleu et violet.
    m.vertexColors = false;
    if (genre === 'verre') {
      m.dispose();
      m = new THREE.MeshStandardMaterial({ color: '#1b2a38', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.72, depthWrite: false });
    } else {
      // Sans les reflets d'une vraie scène, un métal pur serait noir.
      m.metalness = Math.min(m.metalness, 0.35);
      m.roughness = Math.max(m.roughness, 0.45);
      if (m.map) m.map.anisotropy = 8;
      // Sans image ni teinte, StarBreaker écrit du blanc pur : la vraie couleur est inconnue, on prend un gris neutre.
      else if (m.color.getHex() === 0xffffff) m.color.set(/_head/.test(m.name) ? PEAU : NEUTRE);
      if (genre === 'decalque') {
        m.polygonOffset = true;
        m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
        m.depthWrite = false;
      }
    }
    eclairer(m, lisere);
    return m;
  };
  modele.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const brute = m.material as THREE.MeshStandardMaterial;
    if (!vues.has(brute)) vues.set(brute, regler(brute));
    const matiere = vues.get(brute);
    // le chargeur glTF remplace les caractères spéciaux des noms : on regarde aussi le parent
    if (!matiere || masquer?.test(m.name) || masquer?.test(m.parent?.name ?? '')) { m.visible = false; return; }
    m.material = matiere;
    m.castShadow = !matiere.transparent && !matiere.polygonOffset;
    m.receiveShadow = true;
    m.frustumCulled = !(m as THREE.SkinnedMesh).isSkinnedMesh;
  });
}

/** Les images qu'un modèle utilise, à envoyer à la carte graphique avant de le montrer. */
export function imagesDe(modele: THREE.Object3D): THREE.Texture[] {
  const images = new Set<THREE.Texture>();
  modele.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.visible) for (const v of Object.values(m.material)) if ((v as THREE.Texture | null)?.isTexture) images.add(v as THREE.Texture);
  });
  return [...images];
}

/** Rend la mémoire d'un modèle : formes, matières et images. */
export function liberer(modele: THREE.Object3D) {
  modele.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const matiere = m.material as THREE.Material | undefined;
    // La matière bleue est commune à tous les modèles nus : elle reste.
    if (!(matiere as THREE.MeshStandardMaterial | undefined)?.isMeshStandardMaterial) return;
    for (const v of Object.values(matiere!)) {
      const t = v as THREE.Texture | null;
      if (t?.isTexture) { (t.image as ImageBitmap | undefined)?.close?.(); t.dispose(); }
    }
    matiere!.dispose();
  });
}
