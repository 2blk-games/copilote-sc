import { describe, expect, it } from 'vitest';
import type { EtatDirect } from '@copilote/domaine';
import { bascules } from '../src/lib/bascules';

type Entree = Pick<EtatDirect, 'vaisseau' | 'vol'>;
const lire = (e: unknown) => Object.fromEntries(bascules(e as Entree).map((b) => [b.id, b]));

describe('bascules du vaisseau (PC et téléphone)', () => {
  it('n\'invente aucun état quand le jeu ne transmet rien', () => {
    for (const b of Object.values(lire({ vaisseau: null, vol: null }))) {
      expect(b.allume).toBeNull();
      expect(b.mot).toBe('État non transmis');
      expect(b.alerte ?? false).toBe(false);
    }
  });
  it('dit l\'état lu dans le jeu', () => {
    const b = lire({
      vaisseau: { lumieres: true, portes: { ouvertes: false, verrouillees: true }, energie: { centrales: true, moteurs: false } },
      vol: { train: 'sortie', decouple: false, atterri: false },
    });
    expect([b.feux.mot, b.train.mot, b.couple.mot, b.portes.mot, b.verrou.mot, b.pret.mot]).toEqual(['Allumés', 'En sortie', 'Couplé', 'Fermées', 'Verrouillées', 'En veille']);
    expect([b.feux.allume, b.train.allume, b.pret.allume]).toEqual([true, true, false]);
  });
  it('alerte pour une porte ouverte en vol, pas au sol', () => {
    const portes = { ouvertes: true, verrouillees: false };
    const vaisseau = { lumieres: false, portes, energie: null };
    expect(lire({ vaisseau, vol: { train: 'rentre', decouple: false, atterri: false } }).portes.alerte).toBe(true);
    expect(lire({ vaisseau, vol: { train: 'sorti', decouple: false, atterri: true } }).portes.alerte).toBe(false);
  });
  it('ouvre et ferme les portes, sans confondre avec le verrou', () => {
    const avec = (ouvertes: boolean, verrouillees: boolean) => lire({ vaisseau: { lumieres: false, portes: { ouvertes, verrouillees }, energie: null }, vol: null });
    expect(avec(false, true).portes.action).toBe('v_open_all_doors');
    expect(avec(true, false).portes.action).toBe('v_close_all_doors');
    expect(avec(false, true).verrou.action).toBe('v_unlock_all_doors');
    expect(avec(false, false).verrou.action).toBe('v_lock_all_doors');
    const inconnu = lire({ vaisseau: null, vol: null });
    expect([inconnu.portes.action, inconnu.verrou.action]).toEqual(['v_toggle_all_doors', 'v_toggle_all_doorlocks']);
  });
  it('demande un vol couplé ou découplé précis, et ne dit pas « Découplé » moteurs coupés', () => {
    const avec = (moteurs: boolean, decouple: boolean) => lire({ vaisseau: { lumieres: false, portes: null, energie: { centrales: true, moteurs } }, vol: { train: 'rentre', decouple, atterri: false } }).couple;
    expect([avec(true, false).action, avec(true, true).action]).toEqual(['v_ifcs_vector_decoupling_on', 'v_ifcs_vector_decoupling_off']);
    expect(avec(true, true)).toMatchObject({ mot: 'Découplé', alerte: true });
    expect(avec(false, true)).toMatchObject({ mot: 'Moteurs éteints', allume: null, alerte: false });
  });
});
