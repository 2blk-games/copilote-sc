import { describe, expect, it } from 'vitest';
import { Atlas, type PaquetCarte } from '@copilote/carte';
import { ancrer, positionDe, type Ancre, type Repere, type Retour } from '@copilote/entraide';
import carte from '../../donnees/patchs/5.0.0/carte.json';
import rotations from '../../donnees/patchs/5.0.0/rotations.json';
import { ancreDuLieu, astreEntier, construireMonde, decrire, type PaquetRotations } from '../src/lib/monde';
import { ligneRepere, phraseRetour, repereDeMort } from '../src/lib/reperes';

const monde = construireMonde(new Atlas(carte as unknown as PaquetCarte), rotations as unknown as PaquetRotations);
const lieu = (nom: string) => [...monde.atlas.objets.values()].find((o) => o.nom === nom)!;
const t = Date.UTC(2026, 11, 27, 12);

describe('le monde du patch', () => {
  it('connaît la rotation de tous les astres solides de la carte', () => {
    const sans = carte.astres.filter((a) => a.genre !== 'etoile' && !monde.corps.some((c) => c.id === a.id)).map((a) => a.id);
    expect(sans.length + monde.corps.length).toBe(carte.astres.filter((a) => a.genre !== 'etoile').length);
    expect(sans).toEqual([]);
  });
  it('retrouve une ville depuis la position que le jeu donnerait à n\'importe quelle heure', () => {
    for (const nom of ['Lorville', 'New Babbage'])
      for (const h of [0, 5, 31]) {
        const le = t + h * 3_600_000, p = positionDe(ancreDuLieu(lieu(nom))!, monde.corps, le)!;
        expect(decrire(monde, ancrer({ p, le }, monde.corps, monde.fixes)!)).toContain(`à ${nom} (Stanton)`);
      }
  });
  it('dit un endroit au sol, en orbite et dans l\'espace', () => {
    const l = ancreDuLieu(lieu('Lorville'))!;
    expect(decrire(monde, { ...l, pos: [l.pos[0], l.pos[1], l.pos[2] + 12_000] })).toMatch(/^Hurston, à .*\skm au nord/);
    expect(decrire(monde, { ...l, pos: [l.pos[0] * 1.5, l.pos[1] * 1.5, l.pos[2] * 1.5] })).toMatch(/^En orbite de Hurston/);
    expect(decrire(monde, { systeme: 'pyro', corps: null, pos: [1e10, 0, 0] })).toMatch(/^Espace, à .* \(Pyro\)$/);
  });
  it('un astre annoncé seul n\'est pas un endroit, une étoile n\'en est pas un non plus', () => {
    expect(astreEntier(ancreDuLieu(lieu('Daymar'))!)).toBe(true);
    expect(ancreDuLieu(monde.atlas.etoile('stanton'))).toBeNull();
  });
});

describe('dernière mort', () => {
  const ici: Ancre = { systeme: 'stanton', corps: 'stanton-daymar', pos: [1, 2, 3] }, la: Ancre = { ...ici, pos: [9, 9, 9] };
  it('prend la position copiée peu avant', () => {
    expect(repereDeMort(t, { p: [0, 0, 0], le: t - 4 * 60_000 }, ici, [])).toEqual({ ancre: ici, approximatif: false, note: 'Position copiée 4 min avant' });
  });
  it('sinon le lieu d\'avant la mort, pas l\'hôpital où l\'on se réveille', () => {
    const lieux = [{ le: t - 600_000, ancre: la }, { le: t - 3000, ancre: ici }];
    expect(repereDeMort(t, { p: [0, 0, 0], le: t - 3_600_000 }, ici, lieux)).toMatchObject({ ancre: la, approximatif: true });
    expect(repereDeMort(t, { p: [0, 0, 0], le: t + 1000 }, ici, lieux)).toMatchObject({ approximatif: true });
  });
  it('ne pose rien sans savoir', () => {
    expect(repereDeMort(t, null, null, [])).toBeNull();
    expect(repereDeMort(t, null, null, [{ le: t - 60_000, ancre: null }])).toBeNull();
  });
});

describe('dire le retour', () => {
  const r = { nom: 'Grotte', type: 'endroit' } as Repere;
  const retour = (plus: Partial<Retour> = {}): Retour => ({ distance: 12_300, sol: { distance: 12_400, cap: 214.4, denivele: 0 }, marche: null, arrive: false, ...plus });
  it('sur le HUD : distance, sens, nom, et l\'âge quand la position date', () => {
    expect(ligneRepere(r, retour(), t, t + 1000)).toEqual({ cle: 'Repère', valeur: '12,4\u00a0km', texte: 'cap 214° · Grotte' });
    expect(ligneRepere(r, retour({ marche: { vitesse: 10, virage: -31, arriveeS: 60 } }), t, t + 5 * 60_000)?.texte).toBe('31° à gauche · il y a 5 min · Grotte');
    expect(ligneRepere(r, null, 0, t)?.texte).toContain('/showlocation');
    expect(ligneRepere(null, null, 0, t)).toBeNull();
  });
  it('à la voix, en toutes lettres', () => {
    expect(phraseRetour(retour({ marche: { vitesse: 10, virage: 31, arriveeS: null } }))).toBe('douze kilomètres, trente degrés à droite.');
    expect(phraseRetour(retour({ marche: { vitesse: 10, virage: 2, arriveeS: null } }))).toBe('douze kilomètres, tout droit.');
    expect(phraseRetour(retour())).toBe('douze kilomètres, cap deux cent quatorze.');
  });
});
