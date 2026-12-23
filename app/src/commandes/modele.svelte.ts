// Le modèle 3D du SOL-R, lu une fois et partagé par les deux sticks de l'écran Commandes (ADR 0015).
// Il n'est pas dans l'app : il est sur ce PC si le joueur l'a téléchargé, et seulement sur son clic.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Cote } from '@copilote/commandes';
import { api } from '../lib/api';

export type EtatModele = 'inconnu' | 'absent' | 'telechargement' | 'ouverture' | 'pret' | 'erreur';

const CARTES = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const;

class Modele {
  etat = $state<EtatModele>('inconnu');
  erreur = $state<string | null>(null);
  /** Le modèle tel qu'il est dans le fichier. Jamais affiché : chaque stick en prend une copie. */
  #gabarit: THREE.Group | null = null;

  /** À l'ouverture de l'écran : le modèle est-il déjà sur ce PC ? */
  async verifier() {
    if (this.etat !== 'inconnu') return;
    this.etat = 'ouverture';
    try {
      if (await api.modeleStickPresent()) await this.#ouvrir();
      else this.etat = 'absent';
    } catch (e) {
      this.#echec(e);
    }
  }

  /** Clic du joueur : télécharge le modèle chez son auteur, puis l'ouvre. */
  async telecharger() {
    if (this.etat === 'telechargement' || this.etat === 'ouverture') return;
    this.etat = 'telechargement';
    this.erreur = null;
    try {
      await api.telechargerModeleStick();
      await this.#ouvrir();
    } catch (e) {
      this.#echec(e);
    }
  }

  async #ouvrir() {
    this.etat = 'ouverture';
    const gltf = await new GLTFLoader().parseAsync(await api.modeleStick(), '');
    this.#gabarit = gltf.scene;
    this.etat = 'pret';
  }

  #echec(e: unknown) {
    this.erreur = String(e);
    this.etat = 'erreur';
  }

  /**
   * Une copie du modèle pour un rendu. Elle partage les sommets et les images du gabarit, mais ses
   * formes, matières et textures sont à elle : `liberer` rend la mémoire de sa carte graphique sans
   * toucher au gabarit ni à l'autre stick.
   * Le stick gauche est le stick droit dont la poignée seule est retournée (repose-pouce de l'autre côté).
   */
  copie(cote: Cote): { racine: THREE.Object3D; liberer(): void } {
    if (!this.#gabarit) throw new Error('modèle pas encore ouvert');
    const aJeter: { dispose(): void }[] = [];
    const matieres = new Map<THREE.Material, THREE.Material>();
    const racine = this.#gabarit.clone(true);
    racine.traverse((o) => {
      const maille = o as THREE.Mesh;
      if (!maille.isMesh) return;
      const source = maille.geometry;
      const forme = new THREE.BufferGeometry();
      forme.setIndex(source.index);
      for (const [nom, attribut] of Object.entries(source.attributes)) forme.setAttribute(nom, attribut);
      for (const g of source.groups) forme.addGroup(g.start, g.count, g.materialIndex);
      forme.boundingBox = source.boundingBox;
      forme.boundingSphere = source.boundingSphere;
      maille.geometry = forme;
      aJeter.push(forme);

      const origine = maille.material as THREE.MeshStandardMaterial;
      let matiere = matieres.get(origine) as THREE.MeshStandardMaterial | undefined;
      if (!matiere) {
        matiere = origine.clone();
        for (const carte of CARTES) {
          const texture = origine[carte];
          if (!texture) continue;
          const copie = texture.clone();
          copie.anisotropy = 8;
          copie.needsUpdate = true;
          matiere[carte] = copie;
          aJeter.push(copie);
        }
        matieres.set(origine, matiere);
        aJeter.push(matiere);
      }
      maille.material = matiere;
    });
    if (cote === 'G') {
      const poignee = racine.getObjectByName('Grip');
      if (poignee) poignee.scale.x = -1;
    }
    return { racine, liberer: () => aJeter.forEach((x) => x.dispose()) };
  }
}

export const modele = new Modele();
