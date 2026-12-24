// Le lien mission → où trouver, sur les vrais paquets du patch 5.0.0.
import { describe, expect, it } from 'vitest';
import { creerIndex, type Sources, type Trouvaille } from '@copilote/encyclopedie';
import { creerDeroules, type PaquetDeroules } from '@copilote/missions';
import catalogue from '../../donnees/patchs/5.0.0/catalogue.json';
import butin from '../../donnees/patchs/5.0.0/butin.json';
import gisements from '../../donnees/patchs/5.0.0/gisements.json';
import carte from '../../donnees/patchs/5.0.0/carte.json';
import missions from '../../donnees/patchs/5.0.0/missions.json';
import deroules from '../../donnees/patchs/5.0.0/deroules.json';
import { arretsPossibles, sourcesDe, tourneeAchats } from '../src/lib/fiche-mission';

const index = creerIndex({ catalogue, butin, gisements, carte, missions } as unknown as Sources);
const cat = creerDeroules(deroules as unknown as PaquetDeroules);
const boutique = (nom: string, lieu: string, prix: number) => ({ genre: 'boutique', nom, detail: `Stanton · ${lieu}`, lieuId: nom, prix }) as unknown as Trouvaille;
const sansDistance = () => null;

describe('sourcesDe', () => {
  it('prévient qu’un autre smoothie porte le même nom (mission « Très faim » de Wikelo)', () => {
    const [smoothie, glace] = cat.de('2597ef18-f1d5-4d97-bba4-8b6f900ded50')!.demandes!;
    expect(sourcesDe(index, smoothie)).toMatchObject({ piege: true });
    expect(sourcesDe(index, smoothie).fiche).toBeTruthy();
    expect(sourcesDe(index, glace).fiche).toBeTruthy();
  });
  it('relie un matériau demandé à ses gisements, même écrit autrement', () => {
    const s = sourcesDe(index, { nom: 'Quartz', scu: 9 } as never);
    expect(s.gisements.length).toBeGreaterThan(0);
    expect(s.gisements.every((g) => g.genre === 'gisement')).toBe(true);
  });
  it('dit honnêtement qu’il ne sait pas', () => {
    expect(sourcesDe(index, { nom: 'Objet qui n’existe pas', quantite: 1 } as never)).toMatchObject({ boutiques: [], butin: [], gisements: [], missions: [], fiche: null });
  });
});

describe('tourneeAchats', () => {
  const besoins = [
    { rang: 0, boutiques: [boutique('Bar', 'Area18', 5), boutique('Café', 'Lorville', 3)] },
    { rang: 1, boutiques: [boutique('Glacier', 'Area18', 7)] },
    { rang: 2, boutiques: [] },
  ];
  it('préfère le lieu qui vend tout', () => {
    const t = tourneeAchats(besoins, sansDistance);
    expect(t.map((a) => a.nom)).toEqual(['Area18']);
    expect(t[0].achats.map((x) => x.boutique)).toEqual(['Bar', 'Glacier']);
  });
  it('ajoute un arrêt quand il le faut, et rien quand rien ne se vend', () => {
    expect(tourneeAchats([besoins[1], { rang: 3, boutiques: [boutique('Armurier', 'Orison', 9)] }], sansDistance)).toHaveLength(2);
    expect(tourneeAchats([besoins[2]], sansDistance)).toEqual([]);
  });
  it('à utilité égale, prend le plus proche', () => {
    expect(arretsPossibles([besoins[0]], (n) => (n === 'Area18' ? 10 : 20))[0].nom).toBe('Area18');
    expect(arretsPossibles([besoins[0]], (n) => (n === 'Area18' ? 30 : 20))[0].nom).toBe('Lorville');
  });
});
