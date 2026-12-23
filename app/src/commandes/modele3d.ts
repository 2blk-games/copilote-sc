// Le SOL-R 2 en volume, modelé pour l'app à partir de formes simples (aucun fichier ni image du
// constructeur), d'après les photos des sticks de Nate : socle octogonal, manche, capot, et une
// pièce cliquable par commande.
// Repère : 1 = 1 cm, y vers le haut, le pilote regarde vers -z (il est assis du côté +z).
// Les places sont approchées : elles servent à reconnaître la commande, pas à mesurer le stick.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Cote } from '@copilote/commandes';

export interface Piece {
  id: string;
  /** La pièce cliquable, avec ses matières à elle (pour l'allumer sans toucher aux voisines). */
  objet: THREE.Object3D;
  /** Le point visé par le fil de l'étiquette, dans le repère de `objet`. */
  ancre: THREE.Vector3;
  /** Colonne d'étiquettes : à gauche ou à droite du stick, vu par le pilote. */
  colonne: 'g' | 'd';
  /** Angle de vue (radians autour de l'axe vertical) d'où la commande se voit bien ; absent : de face. */
  vue?: number;
}

/** Place des commandes du socle (x vers la droite du pilote, z vers lui), stick droit, relevée sur photos.
 *  Le socle du stick gauche est le même, tourné d'un demi-tour. */
const SOCLE: Record<string, [number, number]> = {
  inter1: [-9.6, -4.2], inter2: [-6.6, -5.6],
  bouton5: [-9.9, 1.1], bouton6: [-7.0, -0.9], bouton7: [-8.1, 4.0], bouton8: [-5.2, 2.0],
  encodeur: [-5.6, 8.3],
  gaz: [5.6, 6.2], reglages: [10.6, 5.2],
  selecteur: [9.4, -0.4],
  bouton17: [4.9, -4.6], bouton18: [7.1, -2.9], bouton19: [8.3, -5.6], bouton16: [6.1, -7.3],
  inter3: [1.2, -8.3], inter4: [3.9, -9.6],
};
/** Commandes de la tête et de la poignée placées à gauche de l'axe du manche (les mêmes sur les deux sticks). */
const A_GAUCHE = new Set(['chapeau30', 'bouton35', 'manche', 'petitdoigt', 'bouton29']);

/** Colonne d'étiquettes d'une commande : celle du côté où elle se trouve sur le stick, vu par le pilote. */
export function colonneDe(cote: Cote, id: string): 'g' | 'd' {
  const place = SOCLE[id];
  if (place) return (cote === 'G' ? -place[0] : place[0]) < 0 ? 'g' : 'd';
  return A_GAUCHE.has(id) ? 'g' : 'd';
}

export interface Stick3D {
  racine: THREE.Group;
  pieces: Piece[];
  liberer(): void;
}

const TEINTES = {
  coque: 0xe2e4e6,
  coqueOmbre: 0xb9bec6,
  dessus: 0x16181c,
  gomme: 0x101216,
  noir: 0x0a0b0d,
  metal: 0xb4bac2,
  lisere: 0x9aa3ad,
  orange: 0xf26a21,
};

export function construireStick(cote: Cote): Stick3D {
  const aJeter: { dispose(): void }[] = [];
  const geo = <T extends THREE.BufferGeometry>(g: T): T => { aJeter.push(g); return g; };
  const matiere = (couleur: number, r = 0.55, m = 0, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const x = new THREE.MeshStandardMaterial({ color: couleur, roughness: r, metalness: m, ...extra });
    aJeter.push(x);
    return x;
  };
  const boite = (l: number, h: number, p: number, rayon: number, mat: THREE.Material) => new THREE.Mesh(geo(new RoundedBoxGeometry(l, h, p, 4, rayon)), mat);
  const cylindre = (r1: number, r2: number, h: number, mat: THREE.Material, seg = 40) => new THREE.Mesh(geo(new THREE.CylinderGeometry(r1, r2, h, seg)), mat);
  /** Plaque à pans coupés (le socle est un octogone), posée à plat, son dessus à y = 0. */
  const octogone = (l: number, p: number, coin: number, h: number, mat: THREE.Material) => {
    const f = new THREE.Shape();
    const a = l / 2, b = p / 2;
    f.moveTo(-a + coin, -b); f.lineTo(a - coin, -b); f.lineTo(a, -b + coin); f.lineTo(a, b - coin);
    f.lineTo(a - coin, b); f.lineTo(-a + coin, b); f.lineTo(-a, b - coin); f.lineTo(-a, -b + coin); f.closePath();
    const g = geo(new THREE.ExtrudeGeometry(f, { depth: h, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 3 }));
    g.rotateX(Math.PI / 2);
    return new THREE.Mesh(g, mat);
  };

  const coque = matiere(TEINTES.coque, 0.48);
  const coqueOmbre = matiere(TEINTES.coqueOmbre, 0.6);
  const dessus = matiere(TEINTES.dessus, 0.62);
  const gomme = matiere(TEINTES.gomme, 0.9);
  const noir = matiere(TEINTES.noir, 0.55);
  const metal = matiere(TEINTES.metal, 0.3, 0.85);
  const lisere = matiere(TEINTES.lisere, 0.5, 0, { emissive: 0x9fb4c8, emissiveIntensity: 0.25 });
  const orange = () => matiere(TEINTES.orange, 0.42, 0, { emissive: TEINTES.orange, emissiveIntensity: 0.22 });

  const racine = new THREE.Group();
  const pieces: Piece[] = [];
  // Côté extérieur du stick : -1 pour le gauche, +1 pour le droit (le repose-main est de ce côté).
  const ext = cote === 'G' ? -1 : 1;

  /** Déclare une pièce cliquable : ses matières sont copiées pour pouvoir l'allumer seule. */
  function piece(id: string, objet: THREE.Object3D, ancre: [number, number, number] = [0, 0, 0], vue?: number) {
    objet.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const copie = (m.material as THREE.MeshStandardMaterial).clone();
      copie.userData.base = { couleur: copie.emissive.getHex(), force: copie.emissiveIntensity };
      aJeter.push(copie);
      m.material = copie;
      m.userData.piece = id;
    });
    pieces.push({ id, objet, ancre: new THREE.Vector3(...ancre), colonne: colonneDe(cote, id), vue });
    return objet;
  }

  // ---- Socle : un octogone blanc au dessus noir, le manche en son centre ---------------------------
  // Le socle du stick gauche est celui du droit tourné d'un demi-tour (ses inscriptions sont alors à l'envers).
  const socle = new THREE.Group();
  if (cote === 'G') socle.rotation.y = Math.PI;
  racine.add(socle);
  const caisse = octogone(25.6, 25.6, 5.2, 4.4, coque);
  caisse.position.y = -0.5;
  socle.add(caisse);
  const plateau = octogone(24.2, 24.2, 4.8, 0.5, dessus);
  plateau.position.y = 0.02;
  socle.add(plateau);
  const semelle = octogone(24.6, 24.6, 5, 0.5, gomme);
  semelle.position.y = -5.2;
  socle.add(semelle);
  // Façade avant : le renfoncement noir sous le nom du constructeur.
  const renfoncement = boite(7.6, 1.5, 0.5, 0.2, noir);
  renfoncement.position.set(-1.2, -2.7, 13.0);
  socle.add(renfoncement);
  // Deux plages mates en biais, comme les aplats du vrai plateau.
  for (const [x, z, l, p, a] of [[-7.6, 1.4, 8.4, 13.5, 0.32], [7.2, -4.8, 8.6, 9.4, 0.3]] as const) {
    const plage = boite(l, 0.12, p, 0.05, matiere(0x1f2228, 0.8));
    plage.position.set(x, 0.07, z);
    plage.rotation.y = a;
    socle.add(plage);
  }

  // Puits du manche : cuvette, rotule en caoutchouc, bague moletée.
  const cuvette = cylindre(4.6, 4.9, 0.5, noir, 56);
  cuvette.position.y = 0.25;
  socle.add(cuvette);
  const jonc = new THREE.Mesh(geo(new THREE.TorusGeometry(4.25, 0.12, 10, 64)), matiere(0x2a2d33, 0.6));
  jonc.rotation.x = Math.PI / 2;
  jonc.position.y = 0.5;
  socle.add(jonc);
  const rotule = new THREE.Mesh(geo(new THREE.SphereGeometry(3.0, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2)), gomme);
  rotule.scale.y = 0.75;
  rotule.position.y = 0.4;
  socle.add(rotule);

  const en = (g: THREE.Object3D, id: string, tourne = 0) => {
    const [x, z] = SOCLE[id];
    g.position.set(x, 0.3, z);
    g.rotation.y = tourne;
    return g;
  };

  // Interrupteurs à bascule : une palette noire striée dans son cadre.
  function interrupteur(id: string, tourne: number) {
    const g = new THREE.Group();
    const cadre = boite(1.7, 0.3, 2.9, 0.12, noir);
    cadre.position.y = 0.12;
    const palette = boite(1.25, 1.5, 0.7, 0.14, gomme);
    palette.position.set(0, 0.85, 0);
    palette.rotation.x = -0.32;
    g.add(cadre, palette);
    for (const y of [0.55, 0.85, 1.15]) {
      const strie = boite(1.3, 0.09, 0.78, 0.03, matiere(0x2c3036, 0.7));
      strie.position.set(0, y, (y - 0.85) * 0.33);
      strie.rotation.x = -0.32;
      g.add(strie);
    }
    socle.add(piece(id, en(g, id, tourne), [0, 1.6, 0]));
  }
  interrupteur('inter1', 0.42);
  interrupteur('inter2', 0.42);
  interrupteur('inter3', Math.PI + 0.42);
  interrupteur('inter4', Math.PI + 0.42);

  // Boutons carrés : touche noire cernée d'un liseré clair, posés en losange.
  function bouton(id: string) {
    const g = new THREE.Group();
    const cerne = boite(2.55, 0.18, 2.55, 0.3, lisere);
    cerne.position.y = 0.06;
    const touche = boite(2.2, 0.5, 2.2, 0.22, matiere(0x1b1e23, 0.6));
    touche.position.y = 0.28;
    g.add(cerne, touche);
    socle.add(piece(id, en(g, id, 0.5), [0, 0.6, 0]));
  }
  for (const n of [5, 6, 7, 8, 16, 17, 18, 19]) bouton(`bouton${n}`);

  // Molette crantée (9, 10, appui 11) : bouton moleté dans sa collerette graduée.
  {
    const g = new THREE.Group();
    const collerette = new THREE.Mesh(geo(new THREE.TorusGeometry(1.75, 0.07, 8, 48)), lisere);
    collerette.rotation.x = Math.PI / 2;
    collerette.position.y = 0.06;
    const corps = cylindre(1.05, 1.3, 1.7, gomme, 22);
    corps.position.y = 0.95;
    const chapeauM = cylindre(0.95, 1.05, 0.25, noir, 22);
    chapeauM.position.y = 1.9;
    g.add(collerette, corps, chapeauM);
    socle.add(piece('encodeur', en(g, 'encodeur'), [0, 2.0, 0]));
  }
  // Sélecteur à quatre positions (20 à 23) : bouton à ailette blanche.
  {
    const g = new THREE.Group();
    const embase = cylindre(1.25, 1.4, 0.35, noir);
    embase.position.y = 0.15;
    const corps = cylindre(0.9, 1.1, 1.3, gomme, 28);
    corps.position.y = 0.95;
    const ailette = boite(0.55, 1.25, 1.9, 0.18, gomme);
    ailette.position.set(0, 1.3, -0.2);
    const repere = boite(0.2, 0.9, 0.22, 0.06, coque);
    repere.position.set(0, 1.45, -1.12);
    g.add(embase, corps, ailette, repere);
    socle.add(piece('selecteur', en(g, 'selecteur', -0.9), [0, 1.9, 0]));
  }
  // Curseur de poussée : une glissière en biais, graduée, et sa poignée noire.
  {
    const g = new THREE.Group();
    const fond = boite(5.4, 0.16, 8.2, 0.2, matiere(0x202329, 0.7));
    fond.position.y = 0.05;
    const fente = boite(1.0, 0.1, 6.0, 0.04, noir);
    fente.position.set(-0.5, 0.16, 0);
    g.add(fond, fente);
    for (let i = 0; i < 4; i++) for (const z of [-2.2, 2.2]) {
      const trait = boite(0.2, 0.06, 1.0, 0.03, coque);
      trait.position.set(0.7 + i * 0.5, 0.15, z);
      g.add(trait);
    }
    const pied = boite(1.5, 0.9, 2.0, 0.2, gomme);
    pied.position.set(-0.5, 0.6, -0.6);
    const poignee = boite(2.3, 1.5, 2.6, 0.35, gomme);
    poignee.position.set(-0.5, 1.55, -0.6);
    poignee.rotation.x = 0.12;
    g.add(pied, poignee);
    socle.add(piece('gaz', en(g, 'gaz', 0.62), [-0.5, 2.3, -0.6]));
  }
  // Curseur et cadran de réglage : leur place n'est pas relevée ; ils figurent sur la grille du bord droit.
  {
    const g = new THREE.Group();
    const grille = boite(1.5, 0.14, 5.0, 0.1, matiere(0x2a2e35, 0.7));
    g.add(grille);
    for (let i = 0; i < 6; i++) {
      const lame = boite(1.3, 0.08, 0.3, 0.03, coqueOmbre);
      lame.position.set(0, 0.1, -1.9 + i * 0.76);
      g.add(lame);
    }
    socle.add(piece('reglages', en(g, 'reglages', -0.35), [0, 0.2, 0]));
  }

  // ---- Manche ------------------------------------------------------------------------------------
  const manche = new THREE.Group();
  manche.position.y = 1.9;
  manche.scale.setScalar(1.14); // un peu grossi : les commandes de la tête restent cliquables
  racine.add(manche);

  const bague = cylindre(2.45, 2.6, 1.5, metal, 40);
  bague.position.y = 1.0;
  manche.add(bague);
  for (let i = 0; i < 28; i++) {
    const cran = boite(0.22, 1.3, 0.2, 0.05, matiere(0x8f969f, 0.4, 0.8));
    const a = (i / 28) * Math.PI * 2;
    cran.position.set(Math.sin(a) * 2.55, 1.0, Math.cos(a) * 2.55);
    cran.rotation.y = a;
    manche.add(cran);
  }
  // Équerre blanche et repose-main noir, déporté du côté extérieur.
  const equerre = boite(5.6, 0.9, 5.6, 0.4, coque);
  equerre.position.set(ext * 0.3, 2.2, 0.2);
  manche.add(equerre);
  const repose = boite(7.6, 0.9, 6.4, 0.45, noir);
  repose.position.set(ext * 2.0, 2.95, 0.9);
  repose.rotation.y = ext * -0.18;
  manche.add(repose);

  // La poignée : fine, blanche, cambrée vers l'avant, avec deux flancs en gomme quadrillée.
  // C'est elle qu'on clique pour les axes du manche.
  const poignee = new THREE.Group();
  poignee.position.y = 3.2;
  poignee.rotation.x = -0.1;
  manche.add(poignee);
  {
    const g = new THREE.Group();
    const profil = [[1.95, 0], [2.1, 0.6], [2.05, 3.0], [1.85, 6.0], [1.8, 8.4], [1.95, 10.0], [2.3, 11.4]].map(([r, y]) => new THREE.Vector2(r, y));
    const corps = new THREE.Mesh(geo(new THREE.LatheGeometry(profil, 48)), coque);
    corps.scale.set(1.02, 1, 1.3);
    g.add(corps);
    for (const centre of [Math.PI / 2, Math.PI * 1.5]) {
      const flanc = new THREE.Mesh(geo(new THREE.LatheGeometry(profil.slice(1, 5).map((v) => new THREE.Vector2(v.x + 0.06, v.y)), 18, centre - 0.62, 1.24)), gomme);
      flanc.scale.set(1.02, 1, 1.3);
      g.add(flanc);
    }
    // Filets noirs du dos de la poignée.
    for (const [y, h] of [[2.4, 1.3], [4.3, 0.5]] as const) {
      const filet = boite(0.5, h, 0.12, 0.04, noir);
      filet.position.set(0.25, y, 2.68);
      filet.rotation.z = -0.25;
      g.add(filet);
    }
    poignee.add(piece('manche', g, [-1.75, 5.0, 0.6]));
  }

  // Commandes de l'index, à l'avant (côté opposé au pilote) : on tourne le stick pour les voir.
  const AVANT = Math.PI * 0.6 * -ext;
  // Levier du petit doigt : la palette noire, en bas à l'avant de la poignée.
  {
    const g = new THREE.Group();
    const bras = boite(1.5, 0.7, 2.6, 0.25, gomme);
    bras.position.set(0, 0, -1.0);
    const bec = boite(1.7, 1.5, 0.6, 0.22, gomme);
    bec.position.set(0, -0.5, -2.3);
    bec.rotation.x = 0.3;
    g.add(bras, bec);
    g.position.set(-0.3, 4.3, -1.9);
    poignee.add(piece('petitdoigt', g, [0, -0.4, -2.4], AVANT));
  }
  // Bouton 29 : le poussoir ovale au bas de la poignée (place supposée).
  {
    const g = new THREE.Group();
    const b = cylindre(0.5, 0.5, 0.4, gomme, 20);
    b.rotation.x = Math.PI / 2;
    b.scale.x = 1.5;
    g.add(b);
    g.position.set(-0.6, 2.2, -2.5);
    poignee.add(piece('bouton29', g, [0, 0, -0.3], AVANT));
  }

  // ---- Tête : un capot blanc en coin qui part vers l'avant, sa façade noire tournée vers le pilote ----
  const tete = new THREE.Group();
  tete.position.set(0, 15.8, 0.1);
  tete.rotation.x = -0.3;
  // La façade est plus couchée que le capot : elle regarde le pilote par en dessous.
  const face = new THREE.Group();
  face.position.set(0, 0.5, 1.5);
  face.rotation.x = -0.45;
  tete.add(face);
  manche.add(tete);
  {
    // Capot : plus étroit contre la façade, plus large et plus haut au bout (vers l'avant).
    const f = new THREE.Shape();
    f.moveTo(-4.3, -2.2); f.lineTo(4.3, -2.2); f.quadraticCurveTo(4.9, -2.2, 4.9, -1.5); f.lineTo(4.6, 2.6);
    f.quadraticCurveTo(4.5, 3.4, 3.6, 3.4); f.lineTo(-3.6, 3.4); f.quadraticCurveTo(-4.5, 3.4, -4.6, 2.6); f.lineTo(-4.9, -1.5);
    f.quadraticCurveTo(-4.9, -2.2, -4.3, -2.2);
    const g = geo(new THREE.ExtrudeGeometry(f, { depth: 7.0, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, bevelSegments: 4 }));
    g.translate(0, 0, -7.0);
    const capot = new THREE.Mesh(g, coque);
    capot.position.set(0, 0.2, 0.1);
    tete.add(capot);
    for (const x of [-4.95, 4.95]) for (const z of [-2.0, -5.4]) {
      const vis = cylindre(0.28, 0.28, 0.12, matiere(0x4a4f57, 0.5));
      vis.rotation.z = Math.PI / 2;
      vis.position.set(x, -0.6, z);
      tete.add(vis);
    }
    // Col entre la poignée et le capot.
    const col = boite(4.0, 4.6, 4.4, 1.2, coque);
    col.position.set(0, -3.4, -1.2);
    col.rotation.x = 0.25;
    tete.add(col);
  }
  // Façade : large en haut, resserrée en bas autour de la molette.
  {
    const f = new THREE.Shape();
    f.moveTo(-1.5, -4.6); f.lineTo(1.5, -4.6); f.quadraticCurveTo(2.0, -4.6, 2.0, -4.0); f.lineTo(2.2, -2.6);
    f.quadraticCurveTo(4.4, -2.0, 4.5, 0.2); f.lineTo(4.3, 2.4); f.quadraticCurveTo(4.2, 3.3, 3.2, 3.3); f.lineTo(-3.2, 3.3);
    f.quadraticCurveTo(-4.2, 3.3, -4.3, 2.4); f.lineTo(-4.5, 0.2); f.quadraticCurveTo(-4.4, -2.0, -2.2, -2.6); f.lineTo(-2.0, -4.0);
    f.quadraticCurveTo(-2.0, -4.6, -1.5, -4.6);
    const plaque = new THREE.Mesh(geo(new THREE.ExtrudeGeometry(f, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 })), dessus);
    plaque.position.z = 0.45;
    face.add(plaque);
    const dosFace = boite(9.6, 6.4, 2.6, 1.0, coque);
    dosFace.position.set(0, 0.45, -0.85);
    face.add(dosFace);
    // La languette blanche qui porte le bas de la façade et rejoint la poignée.
    const languette = boite(4.6, 3.6, 2.2, 0.9, coque);
    languette.position.set(0, -3.6, -0.55);
    face.add(languette);
  }

  const Z = 0.88; // surface de la façade
  function chapeau(id: string, x: number, y: number, etoile: boolean) {
    const g = new THREE.Group();
    const embase = cylindre(1.45, 1.55, 0.35, noir);
    const capuchon = cylindre(1.05, 1.25, 0.9, gomme, 28);
    capuchon.position.y = 0.6;
    g.add(embase, capuchon);
    if (etoile) {
      // Chapeau 30 : calotte en étoile à huit branches.
      for (let i = 0; i < 8; i++) {
        const branche = boite(0.2, 0.16, 0.95, 0.05, matiere(0x3a3f47, 0.6));
        const a = (i * Math.PI) / 4;
        branche.position.set(Math.sin(a) * 0.52, 1.08, Math.cos(a) * 0.52);
        branche.rotation.y = a;
        g.add(branche);
      }
    } else {
      // Chapeau 40 : calotte à cercles concentriques.
      for (const r of [0.4, 0.75]) {
        const cercle = new THREE.Mesh(geo(new THREE.TorusGeometry(r, 0.07, 8, 28)), matiere(0x3a3f47, 0.6));
        cercle.rotation.x = Math.PI / 2;
        cercle.position.y = 1.07;
        g.add(cercle);
      }
    }
    g.rotation.x = Math.PI / 2;
    g.position.set(x, y, Z);
    face.add(piece(id, g, [0, 1.15, 0]));
  }
  chapeau('chapeau30', -2.75, 1.35, true);
  chapeau('chapeau40', 2.75, 1.55, false);
  // Mini-stick : le gros champignon creux, en haut au milieu.
  {
    const g = new THREE.Group();
    const embase = cylindre(1.5, 1.6, 0.3, noir);
    const tige = cylindre(0.7, 0.9, 0.7, gomme, 20);
    tige.position.y = 0.45;
    const tete2 = cylindre(1.3, 1.15, 0.55, gomme, 32);
    tete2.position.y = 1.0;
    const creux = cylindre(0.85, 0.85, 0.06, matiere(0x25282e, 0.95), 28);
    creux.position.y = 1.29;
    g.add(embase, tige, tete2, creux);
    g.rotation.x = Math.PI / 2;
    g.position.set(-0.1, 2.05, Z);
    face.add(piece('ministick', g, [0, 1.3, 0]));
  }
  // Boutons orange 35 (à gauche) et 39 (à droite), cerclés de blanc : les mêmes sur les deux sticks.
  function rond(id: string, x: number, y: number) {
    const g = new THREE.Group();
    const cercle = new THREE.Mesh(geo(new THREE.TorusGeometry(1.05, 0.06, 8, 36)), lisere);
    cercle.rotation.x = Math.PI / 2;
    cercle.position.y = 0.04;
    const b = cylindre(0.72, 0.78, 0.5, orange(), 28);
    b.position.y = 0.22;
    g.add(cercle, b);
    g.rotation.x = Math.PI / 2;
    g.position.set(x, y, Z);
    face.add(piece(id, g, [0, 0.5, 0]));
  }
  rond('bouton35', -1.95, -0.95);
  rond('bouton39', 1.95, -0.55);
  // Molette (« SCROLL »), en bas au milieu.
  {
    const g = new THREE.Group();
    const cage = boite(1.25, 0.3, 2.3, 0.3, noir);
    const roue = cylindre(0.85, 0.85, 0.8, gomme, 18);
    roue.rotation.z = Math.PI / 2;
    roue.position.y = 0.05;
    g.add(cage, roue);
    g.rotation.x = Math.PI / 2;
    g.position.set(0, -2.9, Z);
    face.add(piece('molette', g, [0, 0.9, 0]));
  }
  // Gâchette : la lame noire courbe qui pend au bout du capot.
  {
    const g = new THREE.Group();
    const haut = boite(1.5, 1.6, 0.7, 0.25, gomme);
    haut.position.set(0, -0.6, 0);
    const lame = boite(1.3, 3.4, 0.6, 0.25, gomme);
    lame.position.set(0, -2.6, 0.5);
    lame.rotation.x = 0.4;
    g.add(haut, lame);
    g.position.set(0, -2.1, -6.7);
    tete.add(piece('gachette', g, [0, -3.0, 0.6], AVANT));
  }
  // Gâchette rapide : la palette orange, sous le capot, contre la poignée.
  {
    const g = new THREE.Group();
    const palette = boite(1.5, 3.0, 1.6, 0.35, orange());
    palette.rotation.x = 0.45;
    g.add(palette);
    g.position.set(0, -4.6, -4.4);
    tete.add(piece('rapide', g, [0, -0.6, -0.6], AVANT));
  }

  return { racine, pieces, liberer: () => aJeter.forEach((x) => x.dispose()) };
}

export type Eclat = 'repos' | 'libre' | 'fonction' | 'survol' | 'trouve' | 'choisi';
const ECLATS: Record<Exclude<Eclat, 'repos' | 'libre'>, [number, number]> = {
  fonction: [0xffc35a, 0.55],
  survol: [0x7fd0ff, 0.75],
  trouve: [0x6fe3b0, 0.9],
  choisi: [0x7fd0ff, 1.25],
};

/** Allume une pièce selon son état, ou la rend à ses matières d'origine. */
export function eclairer(p: Piece, eclat: Eclat) {
  p.objet.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m?.userData.base) return;
    const base = m.userData.base as { couleur: number; force: number };
    if (eclat === 'repos' || eclat === 'libre') {
      m.emissive.setHex(base.couleur);
      m.emissiveIntensity = eclat === 'libre' ? base.force * 0.35 : base.force;
    } else {
      m.emissive.setHex(ECLATS[eclat][0]);
      m.emissiveIntensity = ECLATS[eclat][1];
    }
  });
}
