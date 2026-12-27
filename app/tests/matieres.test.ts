import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { colorer, genreDe, imagesDe, zonesEteintes } from '../src/lib/matieres';

const lisere = () => ({ uLisere: { value: new THREE.Color() }, uForce: { value: 1 }, uZones: { value: zonesEteintes() } });
const piece = (nom: string, matiere: THREE.MeshStandardMaterial) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(), matiere);
  m.name = nom;
  return m;
};

describe('matières : ce qui se voit et comment', () => {
  it('le genre écrit par la préparation prime', () => {
    expect(genreDe({ userData: { genre: 'verre', shader: 'Illum' } })).toBe('verre');
  });
  it('sans préparation, lit les indications de StarBreaker', () => {
    expect(genreDe({ userData: { shader: 'GlassPBR' } })).toBe('verre');
    expect(genreDe({ userData: { shader: 'NoDraw' } })).toBeNull();
    expect(genreDe({ userData: { semantic: { is_decal: true } } })).toBeNull();
    expect(genreDe({ userData: { semantic: { is_decal: true } }, map: {} })).toBe('decalque');
    expect(genreDe({ userData: {} })).toBe('plein');
  });
  it('cache ce qui est masqué, ignore la teinte d’usure et grise une couleur inconnue', () => {
    const groupe = new THREE.Group();
    const coque = piece('coque', new THREE.MeshStandardMaterial({ color: '#803020', vertexColors: true, metalness: 1 }));
    const blanche = piece('plaque', new THREE.MeshStandardMaterial());
    const cheveux = piece('m_hair_31', new THREE.MeshStandardMaterial());
    groupe.add(coque, blanche, cheveux);
    colorer(groupe, lisere(), /hair/);
    expect(coque.material.vertexColors).toBe(false);
    expect(coque.material.metalness).toBeLessThan(0.5);
    expect(coque.material.color.getHexString()).toBe('803020');
    expect(blanche.material.color.getHexString()).not.toBe('ffffff');
    expect(cheveux.visible).toBe(false);
  });
  it('n’envoie que les images des pièces visibles, une seule fois', () => {
    const image = new THREE.Texture(), cachee = new THREE.Texture();
    const groupe = new THREE.Group();
    const c = piece('c', new THREE.MeshStandardMaterial({ map: cachee }));
    c.visible = false;
    groupe.add(piece('a', new THREE.MeshStandardMaterial({ map: image })), piece('b', new THREE.MeshStandardMaterial({ map: image })), c);
    expect(imagesDe(groupe)).toEqual([image]);
  });
});
