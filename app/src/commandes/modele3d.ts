// Le SOL-R 2 en volume, modelé pour l'app à partir de formes simples (aucun fichier ni image du
// constructeur) : socle, soufflet, manche, tête, et une pièce cliquable par commande.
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

/** Colonne d'étiquettes d'une commande : celle du côté où elle se trouve sur le stick, vu par le pilote. */
export function colonneDe(cote: Cote, id: string): 'g' | 'd' {
  const droit = cote === 'D';
  if (id === 'bouton35') return droit ? 'd' : 'g';
  if (id === 'bouton39' || id === 'bouton29') return droit ? 'g' : 'd';
  if (id === 'molette') return droit ? 'd' : 'g';
  return /^(chapeau30|inter[12]|bouton[5-8]|encodeur|reglages|manche)$/.test(id) ? 'g' : 'd';
}

export interface Stick3D {
  racine: THREE.Group;
  pieces: Piece[];
  liberer(): void;
}

const TEINTES = {
  coque: 0xd6dbe3,
  coqueOmbre: 0xaab2bf,
  panneau: 0x2b313c,
  gomme: 0x171a20,
  noir: 0x0e1014,
  metal: 0xaeb7c2,
  led: 0x62d4ff,
  orange: 0xff6a2e,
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

  const coque = matiere(TEINTES.coque, 0.5);
  const coqueOmbre = matiere(TEINTES.coqueOmbre, 0.6);
  const panneau = matiere(TEINTES.panneau, 0.7);
  const gomme = matiere(TEINTES.gomme, 0.85);
  const metal = matiere(TEINTES.metal, 0.28, 0.9);
  const led = matiere(0x0b2a3a, 0.4, 0, { emissive: TEINTES.led, emissiveIntensity: 1.6 });

  const racine = new THREE.Group();
  const pieces: Piece[] = [];
  // Côté extérieur du stick : -1 pour le gauche, +1 pour le droit (repose-main, commandes du pouce).
  const ext = cote === 'G' ? -1 : 1;

  /** Déclare une pièce cliquable : ses matières sont copiées pour pouvoir l'allumer seule. */
  function piece(id: string, objet: THREE.Object3D, _colonne: 'g' | 'd', ancre: [number, number, number] = [0, 0, 0], vue?: number) {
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

  // ---- Socle -------------------------------------------------------------------------------------
  const socle = new THREE.Group();
  racine.add(socle);
  const caisse = boite(27, 5, 21, 1.7, coque);
  caisse.position.y = -2.5;
  socle.add(caisse);
  const semelle = boite(26.2, 0.8, 20.2, 0.4, gomme);
  semelle.position.y = -5.1;
  socle.add(semelle);
  // Les trois plages du dessus : deux grappes de commandes et la plage centrale du manche.
  for (const [x, l] of [[-8.7, 7.4], [0, 8.6], [8.7, 7.4]] as const) {
    const plage = boite(l, 0.5, 18.2, 0.45, x === 0 ? coqueOmbre : panneau);
    plage.position.set(x, -0.18, 0);
    socle.add(plage);
  }
  const bandeau = boite(8.2, 0.9, 0.5, 0.2, gomme);
  bandeau.position.set(0, -2.4, 10.4);
  socle.add(bandeau);

  // Puits du manche : couronne lumineuse, soufflet, bague.
  const puits = cylindre(3.7, 3.9, 0.5, gomme);
  puits.position.set(0, 0.25, -2.6);
  socle.add(puits);
  const couronne = new THREE.Mesh(geo(new THREE.TorusGeometry(3.95, 0.16, 12, 64)), led);
  couronne.rotation.x = Math.PI / 2;
  couronne.position.set(0, 0.42, -2.6);
  socle.add(couronne);
  const soufflet = new THREE.Mesh(geo(new THREE.LatheGeometry([[3.2, 0], [3.0, 0.7], [2.5, 0.9], [2.6, 1.5], [2.1, 1.7], [2.2, 2.3], [1.8, 2.5]].map(([r, y]) => new THREE.Vector2(r, y)), 40)), gomme);
  soufflet.position.set(0, 0.5, -2.6);
  socle.add(soufflet);

  // Interrupteurs à bascule : embase et levier en métal.
  function interrupteur(id: string, x: number, col: 'g' | 'd') {
    const g = new THREE.Group();
    const embase = boite(1.9, 0.5, 2.5, 0.25, gomme);
    embase.position.y = 0.3;
    const levier = new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.34, 1.5, 6, 16)), metal);
    levier.position.set(0, 1.2, -0.25);
    levier.rotation.x = -0.35;
    g.add(embase, levier);
    g.position.set(x, 0, -6.3);
    socle.add(piece(id, g, col, [0, 1.6, -0.4]));
  }
  interrupteur('inter1', -10.3, 'g');
  interrupteur('inter2', -7.1, 'g');
  interrupteur('inter3', 7.1, 'd');
  interrupteur('inter4', 10.3, 'd');

  // Boutons carrés rétroéclairés.
  function bouton(id: string, x: number, z: number, col: 'g' | 'd') {
    const g = new THREE.Group();
    const lueur = boite(2.5, 0.2, 2.1, 0.25, led);
    lueur.position.y = 0.12;
    const touche = boite(2.2, 0.55, 1.8, 0.22, gomme);
    touche.position.y = 0.36;
    g.add(lueur, touche);
    g.position.set(x, 0, z);
    socle.add(piece(id, g, col, [0, 0.7, 0]));
  }
  bouton('bouton5', -10.3, -2.6, 'g');
  bouton('bouton6', -7.1, -2.6, 'g');
  bouton('bouton7', -10.3, 0.2, 'g');
  bouton('bouton8', -7.1, 0.2, 'g');
  bouton('bouton17', 7.1, -2.6, 'd');
  bouton('bouton16', 10.3, -2.6, 'd');
  bouton('bouton19', 7.1, 0.2, 'd');
  bouton('bouton18', 10.3, 0.2, 'd');

  // Molette crantée (à gauche) et sélecteur à quatre positions (à droite).
  function molette(id: string, x: number, col: 'g' | 'd', pointe: boolean) {
    const g = new THREE.Group();
    const collerette = cylindre(1.75, 1.85, 0.3, panneau);
    collerette.position.y = 0.2;
    const corps = cylindre(1.15, 1.35, 1.5, gomme, pointe ? 40 : 18);
    corps.position.y = 1.05;
    g.add(collerette, corps);
    if (pointe) {
      const repere = boite(0.24, 0.2, 1.3, 0.08, coque);
      repere.position.set(0, 1.85, -0.35);
      g.add(repere);
      g.rotation.y = 0.6;
    } else {
      const dessus = cylindre(0.8, 0.8, 0.12, metal);
      dessus.position.y = 1.86;
      g.add(dessus);
    }
    g.position.set(x, 0, 5.4);
    socle.add(piece(id, g, col, [0, 1.9, 0]));
  }
  molette('encodeur', -8.7, 'g', false);
  molette('selecteur', 8.7, 'd', true);

  // Manette des gaz : une glissière et sa poignée en T, devant le manche.
  {
    const g = new THREE.Group();
    const rail = boite(3.4, 0.3, 6.2, 0.2, gomme);
    rail.position.y = 0.2;
    const fente = boite(0.5, 0.1, 5.2, 0.04, matiere(TEINTES.noir, 0.9));
    fente.position.y = 0.38;
    const tige = boite(0.5, 1.2, 0.6, 0.1, metal);
    tige.position.set(0, 0.9, 0.9);
    const poignee = boite(2.7, 0.9, 1.3, 0.3, coque);
    poignee.position.set(0, 1.7, 0.9);
    g.add(rail, fente, tige, poignee);
    g.position.set(0, 0, 5.2);
    socle.add(piece('gaz', g, 'd', [0.9, 2.1, 0.9]));
  }
  // Curseur et cadran de réglage, sur le bord avant.
  {
    const g = new THREE.Group();
    const rail = boite(4.6, 0.25, 0.9, 0.2, gomme);
    rail.position.y = 0.16;
    const curseur = boite(1.0, 0.6, 0.8, 0.15, metal);
    curseur.position.set(-0.9, 0.5, 0);
    g.add(rail, curseur);
    g.position.set(0, 0, 9.3);
    socle.add(piece('reglages', g, 'g', [-0.9, 0.8, 0]));
  }

  // ---- Manche ------------------------------------------------------------------------------------
  const manche = new THREE.Group();
  manche.position.set(0, 3.0, -2.6);
  manche.rotation.x = -0.1; // légèrement penché vers l'avant, comme au repos
  manche.scale.setScalar(1.32);
  racine.add(manche);

  const bague = cylindre(2.15, 2.25, 1.5, metal, 48);
  bague.position.y = 0.75;
  manche.add(bague);
  for (const y of [0.35, 0.75, 1.15]) {
    const gorge = new THREE.Mesh(geo(new THREE.TorusGeometry(2.22, 0.07, 8, 48)), gomme);
    gorge.rotation.x = Math.PI / 2;
    gorge.position.y = y;
    manche.add(gorge);
  }

  // La poignée : un profil tourné, aplati sur les côtés. C'est elle qu'on clique pour les axes du manche.
  {
    const g = new THREE.Group();
    const profil = [[1.7, 0], [2.05, 0.5], [2.2, 2.2], [2.05, 5.2], [1.85, 8.2], [1.9, 9.6], [2.25, 10.8], [2.4, 11.6]].map(([r, y]) => new THREE.Vector2(r, y));
    const corps = new THREE.Mesh(geo(new THREE.LatheGeometry(profil, 48)), coque);
    corps.scale.set(0.92, 1, 1.22);
    const dos = new THREE.Mesh(geo(new THREE.LatheGeometry(profil.slice(1, 6), 24, Math.PI * 0.25, Math.PI * 0.5)), gomme);
    dos.scale.set(0.96, 1, 1.27);
    g.add(corps, dos);
    // Repose-main, du côté extérieur.
    const repose = new THREE.Mesh(geo(new THREE.SphereGeometry(1, 32, 20)), coqueOmbre);
    repose.scale.set(3.3, 0.55, 3.0);
    repose.position.set(ext * 1.6, 1.5, 0.9);
    const bord = new THREE.Mesh(geo(new THREE.SphereGeometry(1, 32, 20)), gomme);
    bord.scale.set(3.1, 0.3, 2.8);
    bord.position.set(ext * 1.6, 1.82, 0.9);
    g.add(repose, bord);
    g.position.y = 1.5;
    manche.add(piece('manche', g, 'g', [-ext * 1.9, 4.6, 1.4]));
  }

  // Commandes de l'index, à l'avant de la poignée (côté opposé au pilote) : on tourne le stick pour les voir.
  const AVANT = Math.PI * 0.72 * -ext;
  {
    const g = new THREE.Group();
    const detente = boite(0.8, 2.4, 1.3, 0.35, matiere(0xc8313d, 0.45));
    detente.rotation.x = 0.22;
    g.add(detente);
    g.position.set(0, 9.7, -2.35);
    manche.add(piece('gachette', g, 'd', [0, 0, -0.5], AVANT));
  }
  {
    const g = new THREE.Group();
    const bascule = boite(0.9, 1.3, 0.9, 0.25, gomme);
    const arete = boite(0.95, 0.16, 1.0, 0.06, metal);
    g.add(bascule, arete);
    g.position.set(0, 12.1, -2.45);
    manche.add(piece('rapide', g, 'd', [0, 0, -0.5], AVANT));
  }
  {
    const g = new THREE.Group();
    const levier = boite(0.8, 2.6, 0.7, 0.25, metal);
    levier.rotation.x = -0.25;
    g.add(levier);
    g.position.set(0, 4.8, -2.7);
    manche.add(piece('petitdoigt', g, 'd', [0, 0, -0.4], AVANT));
  }
  // Bouton du pouce, sur le flanc intérieur de la poignée.
  {
    const g = new THREE.Group();
    const b = cylindre(0.62, 0.62, 0.5, matiere(TEINTES.orange, 0.4, 0, { emissive: TEINTES.orange, emissiveIntensity: 0.25 }), 24);
    b.rotation.z = Math.PI / 2;
    g.add(b);
    g.position.set(-ext * 1.95, 10.9, 0.5);
    manche.add(piece('bouton29', g, cote === 'G' ? 'd' : 'g', [-ext * 0.3, 0, 0], Math.PI * 0.3 * -ext));
  }

  // ---- Tête : la façade des commandes du pouce, tournée vers le pilote ----------------------------
  const tete = new THREE.Group();
  tete.position.set(0, 15.3, 0.5);
  tete.rotation.x = -0.62;
  manche.add(tete);
  const bloc = boite(9.2, 5.6, 3.4, 1.4, coque);
  tete.add(bloc);
  const facade = boite(8.2, 4.7, 0.5, 0.5, panneau);
  facade.position.z = 1.55;
  tete.add(facade);
  const cou = cylindre(2.0, 2.3, 2.6, coque);
  cou.position.set(0, -3.4, -0.6);
  cou.rotation.x = 0.5;
  tete.add(cou);

  const Z = 1.82; // surface de la façade
  function chapeau(id: string, x: number, col: 'g' | 'd') {
    const g = new THREE.Group();
    const embase = cylindre(1.25, 1.35, 0.3, gomme);
    const capuchon = cylindre(0.85, 1.0, 0.75, matiere(TEINTES.noir, 0.5), 8);
    capuchon.position.y = 0.5;
    g.add(embase, capuchon);
    for (let i = 0; i < 4; i++) {
      const strie = boite(0.22, 0.14, 0.75, 0.05, coqueOmbre);
      strie.position.set(Math.sin((i * Math.PI) / 2) * 0.5, 0.9, Math.cos((i * Math.PI) / 2) * 0.5);
      strie.rotation.y = (i * Math.PI) / 2;
      g.add(strie);
    }
    g.rotation.x = Math.PI / 2;
    g.position.set(x, 0.75, Z);
    tete.add(piece(id, g, col, [0, 1.0, 0]));
  }
  chapeau('chapeau30', -2.75, 'g');
  chapeau('chapeau40', 2.75, 'd');
  // Mini-stick analogique, au sommet, cerclé de lumière.
  {
    const g = new THREE.Group();
    const cercle = new THREE.Mesh(geo(new THREE.TorusGeometry(1.18, 0.11, 10, 40)), led);
    cercle.rotation.x = Math.PI / 2;
    cercle.position.y = 0.1;
    const cuvette = cylindre(1.1, 1.1, 0.25, matiere(TEINTES.noir, 0.6));
    const tige = cylindre(0.3, 0.4, 0.5, gomme, 16);
    tige.position.y = 0.3;
    const calotte = new THREE.Mesh(geo(new THREE.SphereGeometry(0.78, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), gomme);
    calotte.scale.y = 0.55;
    calotte.position.y = 0.5;
    g.add(cercle, cuvette, tige, calotte);
    g.rotation.x = Math.PI / 2;
    g.position.set(0, 1.25, Z);
    tete.add(piece('ministick', g, 'd', [0, 0.95, 0]));
  }
  // Deux boutons orange et la molette entre eux ; inversés sur le stick droit.
  function rond(id: string, x: number) {
    const g = new THREE.Group();
    const anneau = cylindre(0.82, 0.86, 0.2, gomme, 28);
    const b = cylindre(0.62, 0.66, 0.5, matiere(TEINTES.orange, 0.4, 0, { emissive: TEINTES.orange, emissiveIntensity: 0.3 }), 28);
    b.position.y = 0.2;
    g.add(anneau, b);
    g.rotation.x = Math.PI / 2;
    g.position.set(x, -1.25, Z);
    tete.add(piece(id, g, x < 0 ? 'g' : 'd', [0, 0.5, 0]));
  }
  rond('bouton35', -1.95 * -ext);
  rond('bouton39', 1.95 * -ext);
  {
    const g = new THREE.Group();
    const cage = boite(1.0, 0.35, 1.9, 0.15, gomme);
    const roue = cylindre(0.72, 0.72, 0.62, metal, 20);
    roue.rotation.z = Math.PI / 2;
    roue.position.y = 0.12;
    g.add(cage, roue);
    g.rotation.x = Math.PI / 2;
    g.position.set(0, -1.35, Z);
    tete.add(piece('molette', g, cote === 'G' ? 'g' : 'd', [0, 0.85, 0]));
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
