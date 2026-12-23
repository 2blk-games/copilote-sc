// Les paquets déjà dans l'app rendus cherchables : lieux, matériaux, plans, échanges Wikelo, commandes.
// Quand l'encyclopédie couvre un genre, sa source passe en plus par `Contexte.sources`.
import { BESOINS, type Objet } from '@copilote/carte';
import { lireEntree, nomAction, nomCarte, estVide } from '@copilote/commandes';
import { materiaux, ouTrouver } from '@copilote/minage';
import { nomDe, originesTriees, type Contrat, type Plan } from '@copilote/missions';
import { astreDeZone, distanceDepuisIci, filAriane, nomZone, NOMS_SYSTEMES, type Contexte } from './contexte';
import { Index, reunir, type Fiche, type Source } from './fiches';

const RARETES: Record<string, string> = { common: 'courant', uncommon: 'peu courant', rare: 'rare', epic: 'épique', legendary: 'légendaire' };

const GENRES_LIEUX: Record<string, string> = {
  etoile: 'Étoile', planete: 'Planète', lune: 'Lune', ville: 'Ville', station: 'Station', portail: 'Portail de saut',
  lagrange: 'Point de Lagrange', avant_poste: 'Avant-poste',
};
const MODES: Record<string, string> = { vaisseau: 'en vaisseau', roc: 'au ROC', main: 'à la main', cueillette: 'cueillette' };
export const nomMode = (m: string): string => MODES[m] ?? m;

const titreContrat = (c: Contrat): string => (c.sans_titre ? 'Contrat sans nom dans les fichiers du jeu' : c.titre_fr ?? c.titre);
const pct = (chance: number): number => Math.round(chance * 1000) / 10;

function lieux(c: Contexte): Source {
  const index = new Index(
    [...c.atlas.objets.values()].map((o) => ({
      id: `lieu:${o.id}`, genre: 'lieu' as const, nom: o.nom, nom_fr: o.nom_fr ?? null,
      sous_titre: [GENRES_LIEUX[o.genre] ?? 'Lieu', filAriane(o)].filter(Boolean).join(' · '),
      autres: [o.fiche],
    })),
  );
  return {
    chercher: (t, o) => index.chercher(t, o),
    lire(id) {
      const o = id.startsWith('lieu:') ? c.atlas.objets.get(id.slice(5)) : undefined;
      return o ? detailLieu(c, o) : null;
    },
  };
}

export function detailLieu(c: Contexte, o: Objet): Record<string, unknown> {
  const services = BESOINS.filter((b) => o.services?.some((s) => b.services.includes(s))).map((b) => b.nom);
  return {
    id: `lieu:${o.id}`, genre: 'lieu', nom: o.nom, type: GENRES_LIEUX[o.genre] ?? o.genre, systeme: NOMS_SYSTEMES[o.systeme] ?? o.systeme,
    ou: filAriane(o), au_sol: o.auSol || undefined, services: services.length ? services : undefined,
    services_du_jeu: o.services?.length ? o.services : undefined,
    description: (o.description_fr ?? o.description)?.slice(0, 500),
    distance_km: distanceDepuisIci(c, o) ?? undefined,
    donnees: `fichiers du jeu ${c.atlas.paquet.version_jeu}`,
  };
}

function matieres(c: Contexte): Source {
  const liste = materiaux(c.gisements);
  const index = new Index(
    liste.map((m) => ({
      id: `materiau:${m.id}`, genre: 'materiau' as const, nom: m.nom, nom_fr: m.nom_fr,
      sous_titre: ['Matériau', m.modes.map(nomMode).join(', ')].filter(Boolean).join(' · '),
      autres: [m.id],
    })),
  );
  return {
    chercher: (t, o) => index.chercher(t, o),
    lire(id) {
      const m = id.startsWith('materiau:') ? liste.find((x) => x.id === id.slice(9)) : undefined;
      if (!m) return null;
      return {
        id, genre: 'materiau', nom: m.nom, nom_fr: m.nom_fr ?? undefined, recolte: m.modes.map(nomMode), rarete: m.rarete ? RARETES[m.rarete] ?? m.rarete : undefined,
        ou_trouver: gisementsDe(c, m.id).slice(0, 8),
        remarque: 'Le pourcentage est la part de ce matériau parmi les gisements de la zone pour ce mode de récolte ; ce n\'est ni une densité ni une position.',
        donnees: `fichiers du jeu ${c.gisements.version_jeu}`,
      };
    },
  };
}

export interface LigneGisement { zone: string; lieu: string | null; systeme: string; mode: string; part_pct: number; distance_km: number | null }

/** Où trouver un matériau : meilleure part d'abord, la plus proche à part égale. */
export function gisementsDe(c: Contexte, materiau: string, mode?: string): LigneGisement[] {
  return ouTrouver(c.gisements, materiau, {
    mode: mode as never,
    distanceKm: (z) => distanceDepuisIci(c, astreDeZone(c.atlas, z)),
  }).map((t) => {
    const astre = astreDeZone(c.atlas, t.zone);
    return {
      zone: nomZone(c.atlas, t.zone), lieu: astre ? `lieu:${astre.id}` : null, systeme: NOMS_SYSTEMES[t.zone.systeme] ?? t.zone.systeme,
      mode: nomMode(t.mode), part_pct: t.part_pct, distance_km: t.distance_km === null ? null : Math.round(t.distance_km),
    };
  });
}

function plans(c: Contexte): Source {
  const cat = c.catalogue;
  const visibles = cat.paquet.plans.filter((p) => !p.sans_nom);
  const index = new Index(
    visibles.map((p) => ({
      id: `plan:${p.id}`, genre: 'plan' as const, nom: p.nom, nom_fr: p.nom_fr ?? null,
      sous_titre: ['Plan de fabrication', p.fabricant, p.depart ? 'connu dès le départ' : null].filter(Boolean).join(' · '),
    })),
  );
  return {
    chercher: (t, o) => index.chercher(t, o),
    lire(id) {
      const p = id.startsWith('plan:') ? cat.plan(id.slice(5)) : undefined;
      return p ? detailPlan(c, p) : null;
    },
  };
}

export interface LigneOrigine { contrat: string; donneur: string | null; chance_pct: number; parmi: number; acces: string; ou: string | null }

export function originesDe(c: Contexte, p: Plan, max = 8): LigneOrigine[] {
  const vus = new Set<string>();
  const lignes: LigneOrigine[] = [];
  for (const o of originesTriees(c.catalogue, p.id, c.mesRangs)) {
    // Certains contrats n'ont pas de titre dans les fichiers du jeu (« … ») : le donneur suffit à les retrouver.
    const brut = titreContrat(o.contrat).trim();
    const titre = /[\p{L}\p{N}]/u.test(brut) ? brut : 'Contrat sans titre dans les fichiers du jeu';
    const cle = `${titre}|${o.contrat.faction ?? ''}|${pct(o.chance)}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const faction = o.contrat.faction ? c.catalogue.paquet.factions[o.contrat.faction] : undefined;
    lignes.push({
      contrat: titre, donneur: faction ? nomDe(faction) : null, chance_pct: pct(o.chance), parmi: o.parmi,
      acces: { ouvert: 'ouvert à ton rang', a_regler: 'rang à renseigner dans Plans', trop_bas: 'rang trop bas', depasse: 'rang dépassé' }[o.acces],
      ou: o.contrat.systemes?.length ? o.contrat.systemes.map((s) => NOMS_SYSTEMES[s] ?? s).join(', ') : (o.contrat.astres ?? []).slice(0, 3).join(', ') || null,
    });
    if (lignes.length >= max) break;
  }
  return lignes;
}

export function detailPlan(c: Contexte, p: Plan): Record<string, unknown> {
  return {
    id: `plan:${p.id}`, genre: 'plan', nom: p.nom, nom_fr: p.nom_fr ?? undefined, fabricant: p.fabricant, type: p.type,
    connu_des_le_depart: p.depart || undefined,
    recette: p.recette.map((e) => ({ emplacement: e.nom_fr ?? e.nom, options: e.options.map((m) => ({ nom: m.nom_fr ?? m.nom, scu: m.scu, quantite: m.quantite })) })),
    contrats_qui_le_donnent: originesDe(c, p),
    evenements: c.catalogue.evenements(p.id).length || undefined,
    donnees: `fichiers du jeu ${c.catalogue.paquet.version_jeu}`,
  };
}

function wikelo(c: Contexte): Source {
  const liste = c.catalogue.paquet.wikelo;
  const fiches: (Fiche & { autres: string[] })[] = liste.map((w, i) => ({
    id: `contrat:wikelo-${i}`, genre: 'contrat' as const, nom: w.titre, nom_fr: w.titre_fr ?? null, sous_titre: 'Échange Wikelo',
    autres: ['wikelo', ...(w.objets ?? []).flatMap((o) => [o.nom, o.nom_fr ?? ''])],
  }));
  const index = new Index(fiches);
  return {
    chercher: (t, o) => index.chercher(t, o),
    lire(id) {
      const m = /^contrat:wikelo-(\d+)$/.exec(id);
      const w = m ? liste[Number(m[1])] : undefined;
      if (!w) return null;
      return {
        id, genre: 'contrat', nom: titreContrat(w), donneur: 'Wikelo',
        demande: (w.wikelo ?? []).map((x) => ({ nom: x.nom_fr ?? x.nom, scu: x.scu, quantite: x.quantite })),
        donne: (w.objets ?? []).map((o) => o.nom_fr ?? o.nom),
        a_confirmer: w.a_confirmer || undefined,
        donnees: `fichiers du jeu ${c.catalogue.paquet.version_jeu}`,
      };
    },
  };
}

/** La touche du joueur pour une action, sinon celle par défaut du jeu. */
export function toucheDe(c: Contexte, carte: string, action: string): { entrees: string[]; defaut: string | null } {
  const a = c.commandes.actions.find((x) => x.carte === carte && x.id === action);
  const entrees = c.liaisons.filter((l) => l.carte === carte && l.action === action && !estVide(l.entree)).map((l) => lireEntree(l.entree));
  return { entrees, defaut: a?.clavier ? `Clavier · ${a.clavier}` : a?.souris ? `Souris · ${a.souris}` : null };
}

/** Mots que les joueurs emploient pour une commande que le jeu nomme autrement. */
const AUTRES_NOMS: [RegExp, string][] = [[/landing system/i, 'landing gear train atterrissage']];

function commandes(c: Contexte): Source {
  const index = new Index(
    c.commandes.actions.map((a) => ({
      id: `commande:${a.carte}/${a.id}`, genre: 'commande' as const, nom: a.nom_en, nom_fr: a.nom_fr ? nomAction(a) : null,
      sous_titre: ['Commande', nomCarte(c.commandes, a.carte)].join(' · '),
      autres: [a.id.replace(/^v_/, '').replace(/_/g, ' '), ...AUTRES_NOMS.filter(([r]) => r.test(a.nom_en)).map(([, n]) => n)],
    })),
  );
  return {
    chercher: (t, o) => index.chercher(t, o),
    lire(id) {
      if (!id.startsWith('commande:')) return null;
      const [carte, action] = id.slice(9).split('/');
      const a = c.commandes.actions.find((x) => x.carte === carte && x.id === action);
      if (!a) return null;
      const t = toucheDe(c, carte, action);
      return {
        id, genre: 'commande', nom: nomAction(a), nom_en: a.nom_en, groupe: nomCarte(c.commandes, carte), aide: a.aide_en ?? undefined,
        tes_touches: t.entrees.length ? t.entrees : undefined, touche_par_defaut: t.defaut ?? undefined,
        non_attribuee: !t.entrees.length && !t.defaut ? true : undefined,
        donnees: `fichiers du jeu ${c.commandes.version_jeu}${c.liaisons.length ? ' et tes réglages (actionmaps.xml)' : ''}`,
      };
    },
  };
}

/** Toutes les sources de l'assistant ; celles de l'encyclopédie passent devant à note égale. */
export function creerSources(c: Contexte): Source {
  return reunir([...(c.sources ?? []), matieres(c), lieux(c), plans(c), wikelo(c), commandes(c)]);
}
