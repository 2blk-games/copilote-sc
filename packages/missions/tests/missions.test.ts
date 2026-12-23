import { describe, expect, it } from 'vitest';
import brut from '../../../donnees/patchs/5.0.0/missions.json';
import {
  accesContrat, accesPlan, avancement, chercherPlans, chercherWikelo, cleRang, creerCatalogue, effetsQualite, originesTriees,
  plansRecus, resteAReunir, type Contrat, type Joueur, type PaquetMissions,
} from '../src/index';

const p = brut as unknown as PaquetMissions;
const cat = creerCatalogue(p);
const personne: Joueur = { rangs: {}, possedes: new Set() };

describe('paquet 5.0.0', () => {
  it('ne contient que des renvois valides', () => {
    expect(p.plans.length).toBeGreaterThan(1700);
    expect(new Set(p.plans.map((x) => x.id)).size).toBe(p.plans.length);
    for (const l of p.lots) for (const i of l.plans) expect(p.plans[i], l.id).toBeDefined();
    const ids = [...p.contrats, ...p.wikelo].flatMap((c) => c.ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of [...p.contrats, ...p.wikelo]) {
      for (const [l] of c.plans ?? []) expect(p.lots[l], c.titre).toBeDefined();
      if (c.faction) expect(p.factions[c.faction], c.titre).toBeDefined();
      for (const [f, e, min, max] of c.rang ?? []) {
        expect(p.factions[f]).toBeDefined();
        const rangs = p.echelles[e].rangs.map((r) => r.id);
        for (const r of [min, max]) if (r) expect(rangs, `${c.titre} : ${r}`).toContain(r);
      }
    }
  });
  it('n’a pas de recette vide, ni de nom de traduction manquante', () => {
    for (const x of p.plans) {
      expect(x.recette.length, x.id).toBeGreaterThan(0);
      for (const e of x.recette) expect(e.options.length, x.id).toBeGreaterThan(0);
    }
    expect(JSON.stringify(p)).not.toContain('TRANSLATION NOT FOUND');
  });
  it('dit ce que Wikelo demande pour chaque échange, avec une quantité', () => {
    for (const w of p.wikelo) {
      expect(w.wikelo?.length, w.titre).toBeGreaterThan(0);
      for (const m of w.wikelo!) expect(m.scu || m.quantite, `${w.titre} : ${m.nom}`).toBeTruthy();
    }
  });
});

describe('contrat en cours', () => {
  // Trois contrats réussis par Nate le 20/12/2026 : le Game.log donne l'identifiant, puis le plan reçu.
  it('retrouve le plan reçu à partir de l’identifiant du contrat', () => {
    const plans = (id: string) => {
      const r = cat.recompenses(id);
      return r.etat === 'connu' ? cat.plansDe(r.contrat).map((x) => [x.plan.nom, x.chance]) : r.etat;
    };
    expect(plans('af2cd896-2671-48bf-8050-d93fcfcf207d')).toEqual([['LH86 Pistol Magazine (25 cap)', 1]]);
    expect(plans('28b42ffb-eb44-4296-8bf1-2c507ec59141')).toEqual([['Demeco LMG Battery (100 cap)', 1]]);
  });
  it('distingue « ne donne rien » et « inconnu »', () => {
    expect(cat.recompenses(p.sans_recompense[0]).etat).toBe('rien');
    expect(cat.recompenses('00000000-0000-0000-0000-000000000000').etat).toBe('inconnu');
  });
});

describe('plans reçus', () => {
  it('reconnaît les noms du journal et signale les autres', () => {
    const r = plansRecus(cat, ['LifeGuard Refill', 'Demeco LMG Battery (100 cap)', 'Objet inventé']);
    expect(r.ids.size).toBe(2);
    expect(r.inconnus).toEqual(['Objet inventé']);
  });
  it('sépare ce que j’ai de ce qui me manque', () => {
    const j: Joueur = { rangs: {}, possedes: plansRecus(cat, ['LifeGuard Refill']).ids };
    const oui = chercherPlans(cat, { possedes: 'oui' }, j);
    expect(oui.map((x) => x.nom)).toContain('LifeGuard Refill');
    expect(oui).toHaveLength(1 + p.plans.filter((x) => x.depart).length);
    expect(oui.length + chercherPlans(cat, { possedes: 'non' }, j).length).toBe(p.plans.length);
  });
});

describe('recherche', () => {
  it('trouve par nom, matière et sans accents', () => {
    expect(chercherPlans(cat, { recherche: 'demeco lmg' }, personne)[0].nom).toBe('Demeco LMG');
    const h = chercherPlans(cat, { recherche: 'hadanite', categorie: 'arme' }, personne);
    expect(h.length).toBeGreaterThan(0);
    for (const x of h) expect(x.famille).toMatch(/^fpsgear\/weapons/);
    expect(chercherPlans(cat, { recherche: 'zzzz' }, personne)).toEqual([]);
  });
  it('trie les échanges Wikelo par genre', () => {
    const v = chercherWikelo(cat, '', 'vaisseau');
    expect(v.length + chercherWikelo(cat, '', 'objet').length).toBe(p.wikelo.length);
    expect(chercherWikelo(cat, 'polaris').length).toBeGreaterThan(0);
  });
});

describe('réputation', () => {
  const echelle = 'factionreputationscope';
  const rangs = p.echelles[echelle].rangs.map((r) => r.id);
  const faction = 'factionreputation_lawful_eckhartsecurity';
  const contrat = (min: string, max: string): Contrat => ({ titre: 't', rang: [[faction, echelle, min, max]], ids: ['x'], source: '' });
  const moi = (r: string) => ({ [cleRang(faction, echelle)]: r });
  it('compare mon rang au minimum et au maximum', () => {
    const c = contrat(rangs[2], rangs[4]);
    expect(accesContrat(p, c, moi(rangs[1]))).toBe('trop_bas');
    expect(accesContrat(p, c, moi(rangs[2]))).toBe('ouvert');
    expect(accesContrat(p, c, moi(rangs[4]))).toBe('ouvert');
    expect(accesContrat(p, c, moi(rangs[5]))).toBe('depasse');
    expect(accesContrat(p, c, {})).toBe('a_regler');
  });
  it('un contrat ouvert à tous les rangs ne demande aucun réglage', () => {
    expect(accesContrat(p, contrat(rangs[0], rangs.at(-1)!), {})).toBe('ouvert');
    expect(accesContrat(p, { titre: 't', ids: ['x'], source: '' }, {})).toBe('ouvert');
  });
  it('met les contrats accessibles en premier', () => {
    const id = p.plans.find((x) => new Set(cat.origines(x.id).map((o) => accesContrat(p, o.contrat, {}))).size > 1)!.id;
    const o = originesTriees(cat, id, {});
    expect(o[0].acces).toBe(accesPlan(cat, id, {}));
    for (const x of o) expect(x.chance).toBeGreaterThan(0);
  });
  it('un plan qu’aucun contrat ne donne n’a pas d’accès', () => {
    const seul = p.plans.find((x) => !cat.origines(x.id).length)!;
    expect(accesPlan(cat, seul.id, {})).toBeNull();
    expect(chercherPlans(cat, { obtenables: true }, personne).length).toBeLessThan(p.plans.length);
  });
});

describe('liste de chasse', () => {
  const demeco = 'plan:bp_craft_klwe_lmg_energy_01' as const;
  it('additionne les matières et retire les cases cochées', () => {
    expect(resteAReunir(cat, [demeco], {}).map((m) => [m.nom, m.scu ?? m.quantite])).toEqual(
      expect.arrayContaining([['Corundum', 0.06], ['Copper', 0.02], ['Hadanite', 1]]),
    );
    expect(resteAReunir(cat, [demeco], { [demeco]: [0] }).map((m) => m.nom)).not.toContain('Corundum');
  });
  it('ne demande que le nombre d’emplacements exigé quand ils sont au choix', () => {
    // Jambières Aztalan : 3 emplacements (Taranite, Aslarite, Lindinium), 2 suffisent.
    const c = 'plan:bp_craft_thp_light_legs_01_01_01' as const;
    const vu = (faits: number[]) => [avancement(cat, c, { [c]: faits }), resteAReunir(cat, [c], { [c]: faits }).map((m) => m.nom)];
    expect(vu([])).toEqual([{ faits: 0, total: 2, complet: false, auChoix: true }, ['Aslarite', 'Taranite']]);
    expect(vu([2])).toEqual([{ faits: 1, total: 2, complet: false, auChoix: true }, ['Taranite']]);
    expect(vu([0, 2])).toEqual([{ faits: 2, total: 2, complet: true, auChoix: true }, []]);
    expect(vu([0, 1, 2])).toEqual([{ faits: 2, total: 2, complet: true, auChoix: true }, []]);
    expect(resteAReunir(cat, [c], {}).every((m) => m.au_choix)).toBe(true);
    expect(avancement(cat, demeco, { [demeco]: [0] })).toMatchObject({ faits: 1, complet: false, auChoix: false });
    expect(avancement(cat, 'plan:disparu', {})).toMatchObject({ total: 0, complet: false });
  });
  it('mélange plans et échanges Wikelo', () => {
    const w = p.wikelo.find((x) => x.titre === 'Fortune ship for you')!;
    const cible = `wikelo:${w.ids[0]}` as const;
    const r = resteAReunir(cat, [demeco, cible], {});
    expect(r.find((m) => m.nom === 'Wikelo Favor')).toMatchObject({ quantite: 3, pour: [cible] });
    expect(r.find((m) => m.nom === 'Copper')?.pour).toEqual([demeco]);
  });
});

describe('qualité', () => {
  const plan = cat.plan('bp_craft_klwe_lmg_energy_01')!;
  const cadence = (q: number) => effetsQualite(plan, q).find((b) => b.propriete === 'gpp_weapon_firerate')!.valeur;
  it('interpole entre la pire et la meilleure qualité', () => {
    expect(cadence(0)).toBeCloseTo(0.88);
    expect(cadence(500)).toBeCloseTo(1);
    expect(cadence(1000)).toBeCloseTo(1.12);
  });

  it('reconnaît un chargeur que le journal du jeu écrit sans sa capacité', () => {
    const { ids, inconnus } = plansRecus(cat, ['LifeGuard Refill', 'Demeco LMG Battery', 'LH86 Pistol Magazine']);
    expect(inconnus).toEqual([]);
    expect(ids.size).toBe(3);
  });
});
