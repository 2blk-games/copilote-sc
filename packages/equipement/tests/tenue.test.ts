// La tenue portée, sur les vraies fiches du patch : une armure moyenne, un casque léger, une combinaison.
import { describe, expect, it } from 'vitest';
import type { PiecePortee } from '@copilote/domaine';
import { alerteAvant, alerteSurPlace, bilanTenue, cleTenue, ficheDe, piecesMontrees, releverTemperature, verdict, type PaquetArmurerie, type PaquetClimats } from '../src';
import armurerieJson from '../../../donnees/patchs/5.0.0/armurerie.json';
import climatsJson from '../../../donnees/patchs/5.0.0/climats.json';

const armurerie = armurerieJson as unknown as PaquetArmurerie;
const climats = climatsJson as unknown as PaquetClimats;
const TENUE: PiecePortee[] = [
  { emplacement: 'casque', classe: 'outlaw_legacy_armor_light_helmet_01_04_04' },
  { emplacement: 'torse', classe: 'cds_combat_medium_core_04_01_01' },
  { emplacement: 'bras', classe: 'cds_combat_medium_arms_04_01_01' },
  { emplacement: 'jambes', classe: 'cds_combat_medium_legs_04_01_01' },
  { emplacement: 'sac', classe: 'cds_combat_medium_backpack_02_01_01' },
  { emplacement: 'combinaison', classe: 'rsi_odyssey_undersuit_01_01_01' },
];
const bilan = (t = TENUE) => bilanTenue(t, armurerie, climats);

describe('tenue portée', () => {
  it('retrouve la fiche d\'une couleur, et rien pour une classe inconnue', () => {
    expect(TENUE.every((p) => ficheDe(armurerie, p.classe))).toBe(true);
    expect(ficheDe(armurerie, 'nouvelle_armure_01')).toBeNull();
    // Visage découvert : le casque sort de l'hologramme, pas du reste. Rien à montrer : une combinaison.
    expect(cleTenue(piecesMontrees(TENUE, false))).toBe(cleTenue(TENUE));
    expect(piecesMontrees(TENUE, true)).toEqual(TENUE.filter((p) => p.emplacement !== 'casque'));
    expect(cleTenue(piecesMontrees(null, false))).toBe('rsi_odyssey_undersuit_01_01_01');
    expect(cleTenue(TENUE.slice(0, 2))).toBe('outlaw_legacy_armor_light_helmet_01_04_04+cds_combat_medium_core_04_01_01');
  });
  it('la plage est celle de la zone la plus fragile, ici la tête ; le sac ne compte pas', () => {
    const b = bilan();
    expect(b.plage).toEqual({ min: -31, max: 61 });
    expect(b.plageLarge).toEqual({ min: -61, max: 91 });
    expect(b.zones.map((z) => z.arret.physique)).toEqual([0.2, 0.3, 0.3, 0.3]);
    expect(b.radiation).toEqual({ capacite: 26000, dissipation: 145.8 });
  });
  it('sans casque, la tête ne supporte que ce que supporte un corps nu', () => {
    const b = bilan(TENUE.slice(1));
    expect(b.plage).toEqual({ min: 4, max: 35 });
    expect(b.radiation).toBeNull();
    expect(verdict(b, 0)?.zones).toEqual(['tete']);
  });
  it('n\'affirme rien d\'une pièce inconnue', () => {
    const b = bilan([{ emplacement: 'casque', classe: 'nouvelle_01' }, ...TENUE.slice(1)]);
    expect(b.zones[0]).toMatchObject({ inconnue: true, plage: null });
    expect(b.plage).toEqual({ min: -61, max: 91 });
  });
});

describe('alerte', () => {
  it('sur place : rien, puis la zone faible, puis toute la tenue', () => {
    expect(alerteSurPlace(bilan(), 20, 0)).toBeNull();
    expect(alerteSurPlace(bilan(), -40, 0)).toMatchObject({ ton: 'attention', origine: 'mesure', genre: 'froid', texte: 'Il fait −40 °C. Point faible : la tête, qui tient jusqu\'à −31 °C.' });
    expect(alerteSurPlace(bilan(), 120, 0)).toMatchObject({ ton: 'danger', genre: 'chaud' });
  });
  it('radiations : seulement au-dessus de ce que la tenue évacue', () => {
    expect(alerteSurPlace(bilan(), 20, 100)).toBeNull();
    expect(alerteSurPlace(bilan(), 20, 200)).toMatchObject({ genre: 'radiation', ton: 'attention' });
  });
  it('avant d\'arriver : une estimation, jamais un danger ; un relevé du joueur passe devant', () => {
    const daymar = climats.astres.Stanton2b;
    expect(alerteAvant(bilan(), 'Daymar', daymar, undefined)).toMatchObject({ ton: 'attention', origine: 'estime', genre: 'chaud' });
    expect(alerteAvant(bilan(), 'Hurston', climats.astres.Stanton1, undefined)).toBeNull();
    expect(alerteAvant(bilan(), 'microTech', climats.astres.Stanton4, { min: -70, max: 5 })).toMatchObject({ origine: 'releve', genre: 'froid' });
    expect(alerteAvant(bilan(), 'Daymar', daymar, { min: 10, max: 40 })?.texte).toContain('Tu y as relevé de 10 °C à 40 °C');
  });
  it('les relevés s\'élargissent, et ne changent pas pour rien', () => {
    const r = releverTemperature(undefined, 5);
    expect(releverTemperature(r, 5)).toBe(r);
    expect(releverTemperature(r, -8)).toEqual({ min: -8, max: 5 });
  });
  it('les géantes gazeuses n\'ont pas de sol, donc pas de climat annoncé', () => {
    expect(climats.astres.Stanton2).toBeUndefined();
    expect(climats.meta.confiance).toBe('faible');
  });
});
