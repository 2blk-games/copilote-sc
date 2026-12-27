import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Alarmes, Energie } from '@copilote/domaine';
import { marquerCorps, numero, pannes, partieDeLOs, NOMBRE_ZONES, PARTIES, SYSTEMES } from '../src/lib/zonesModele';

const normal: Alarmes = { pwr: 'normal', wpn: 'normal', thr: 'normal', shld: 'normal', cool: 'normal', qdrv: 'normal', radr: 'normal', prox: 'majeur', hit: 'majeur', misl: 'majeur' };
const allume: Energie = { centrales: true, moteurs: true, armes: true, refroidissement: true, supportVie: true, gravite: true, capteurs: true, generateursBoucliers: true, emetteursBoucliers: true };

describe('zones d’un modèle', () => {
  it('numérote chaque zone à partir de 1', () => {
    expect(SYSTEMES.map(numero)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(PARTIES.map(numero)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(NOMBRE_ZONES).toBe(8);
  });
  it('ne tient pour une panne que ce qui touche un système, le pire d’abord', () => {
    expect(pannes(normal, allume)).toEqual([]);
    expect(pannes(null, null)).toEqual([]);
    expect(pannes({ ...normal, thr: 'mineur', pwr: 'majeur' }, allume).map((p) => [p.systeme, p.gravite])).toEqual([['pwr', 3], ['thr', 1]]);
  });
  it('un système coupé par le joueur n’est pas une panne', () => {
    expect(pannes({ ...normal, wpn: 'off' }, { ...allume, armes: false })).toEqual([]);
    expect(pannes({ ...normal, wpn: 'off' }, allume)[0]).toMatchObject({ systeme: 'wpn', gravite: 0, mot: 'Éteint' });
  });
  it('range les os par partie du corps', () => {
    expect(['Head', 'FACIAL_L_Eye', 'Neck1'].map(partieDeLOs)).toEqual(['tete', 'tete', 'tete']);
    expect(['LeftForeArm', 'LeftHandThumb2', 'RightShoulder', 'RightArmBicep_def'].map(partieDeLOs)).toEqual(['bras_gauche', 'bras_gauche', 'bras_droit', 'bras_droit']);
    expect(['LeftUpLeg', 'RightToeBase', 'RightThighceps_def'].map(partieDeLOs)).toEqual(['jambe_gauche', 'jambe_droite', 'jambe_droite']);
    expect(['Spine2', 'Hips', 'LeftLat_def'].map(partieDeLOs)).toEqual(['torse', 'torse', 'torse']);
    expect(partieDeLOs('backpack_attach_1_override')).toBe('aucune');
    expect(partieDeLOs('grenade_attach_1_override')).toBeNull();
  });
  it('marque les sommets d’après leur os le plus fort, ou celui qui le porte', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 1, 0, 0, 0, 1, 0, 0, 2, 0, 0, 0], 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([0.9, 0.1, 0, 0, 0.2, 0.8, 0, 0, 1, 0, 0, 0], 4));
    const [torse, bras, attache] = ['Spine2', 'LeftForeArm', 'grenade_attach_1_override'].map((n) => Object.assign(new THREE.Bone(), { name: n }));
    torse.add(bras, attache);
    const m = new THREE.SkinnedMesh(g);
    m.add(torse);
    m.bind(new THREE.Skeleton([torse, bras, attache]));
    const reperes = marquerCorps(m);
    expect([...g.attributes._systeme.array]).toEqual([numero('torse'), numero('bras_gauche'), numero('torse')]);
    expect(reperes.get('bras_gauche')).toBe(bras);
  });
});
