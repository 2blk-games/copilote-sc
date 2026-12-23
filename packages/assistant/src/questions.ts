// Les questions que l'app sait traiter seule, sans IA : une forme de phrase mène à un calcul
// sur les données du patch. Français ou anglais, fautes de frappe tolérées sur les noms.
import { BESOINS, lieuxPour, parDistance, type Objet } from '@copilote/carte';
import { nomAction, nomCarte } from '@copilote/commandes';
import { nomDe } from '@copilote/missions';
import { distanceDepuisIci, distanceLisible, filAriane, NOMS_SYSTEMES, type Contexte } from './contexte';
import { NOMS_GENRES, type Fiche, type GenreFiche, type Source, type Trouvee } from './fiches';
import { detailLieu, gisementsDe, originesDe, toucheDe } from './sources';
import { aplatir, mots } from './texte';

/** Où un clic mène : un écran de l'app, et éventuellement une fiche à y ouvrir. */
export interface Cible {
  module: 'carte' | 'plans' | 'commandes' | 'minage' | 'encyclopedie';
  fiche?: string;
}

export interface Ligne {
  texte: string;
  detail?: string;
  /** Valeur mise en avant à droite (« 12 % », « 0,8 Gm »). */
  valeur?: string;
  cible?: Cible;
}

export interface Reponse {
  /** Forme reconnue, pour les tests et le suivi. */
  forme: 'ou_trouver' | 'touche' | 'plan' | 'service' | 'lieu' | 'echange' | 'acheter' | 'fiche';
  titre: string;
  sous_titre?: string;
  lignes: Ligne[];
  /** Ce que la donnée ne dit pas, à lire avant de se déplacer. */
  note?: string;
  /** D'où vient la réponse (« données du jeu 5.0.0 »). */
  origine: string;
  cible?: Cible;
  /** L'app ne sait pas répondre complètement : proposer l'IA en premier. */
  incomplet?: boolean;
}

type Intention = 'miner' | 'touche' | 'plan' | 'service' | 'lieu' | 'echange' | 'acheter';

const MOTS_INTENTION: Record<Exclude<Intention, 'service'>, string[]> = {
  touche: ['touche', 'touches', 'bouton', 'binding', 'bind', 'keybind', 'raccourci', 'key', 'commande', 'controle'],
  plan: ['plan', 'plans', 'blueprint', 'blueprints', 'schema', 'fabriquer', 'craft', 'crafter'],
  echange: ['wikelo'],
  miner: ['miner', 'mine', 'mining', 'minage', 'recolter', 'ramasser', 'cueillir', 'gisement', 'gisements', 'minerai', 'farm', 'farmer', 'harvest', 'trouver', 'find'],
  acheter: ['acheter', 'achat', 'louer', 'location', 'buy', 'rent', 'vend', 'vendu', 'prix', 'price', 'coute', 'boutique', 'shop', 'magasin'],
  lieu: ['aller', 'rejoindre', 'distance', 'loin', 'situe', 'trouve', 'route', 'trajet'],
};

/** Mots qui désignent un service de la carte. L'ordre compte : le premier qui correspond gagne. */
const MOTS_SERVICES: [string, string[]][] = [
  ['raffinerie', ['raffiner', 'raffinerie', 'raffineries', 'refinery', 'refine']],
  ['soins', ['soigner', 'soins', 'hopital', 'hopitaux', 'clinique', 'medical', 'hospital', 'clinic', 'heal']],
  ['entretien', ['reparer', 'reparation', 'ravitailler', 'plein', 'carburant', 'rearmer', 'refuel', 'repair', 'rearm']],
  ['commerce', ['vendre', 'cargaison', 'marchandises', 'commodities', 'sell']],
  ['repas', ['manger', 'boire', 'nourriture', 'restaurant', 'food']],
];

const VIDES = new Set([
  'ou', 'où', 'est', 'sont', 'ce', 'que', 'qu', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'pour', 'le', 'la', 'les', 'l', 'un', 'une', 'des',
  'du', 'de', 'd', 'a', 'au', 'aux', 'en', 'dans', 'sur', 'se', 'je', 'j', 'on', 'peux', 'peut', 'puis', 'faire', 'avoir', 'obtenir', 'gagner', 'y',
  'il', 'plus', 'proche', 'proches', 'pres', 'moi', 'mon', 'ma', 'mes', 'ici', 'quoi', 'c', 't', 's', 'ça', 'ca', 'cette', 'cet', 'donne', 'donnent',
  'missions', 'mission', 'contrat', 'contrats', 'qui', 'meilleur', 'meilleure', 'mieux', 'avec', 'et', 'ou', 'the', 'is', 'are', 'where', 'what',
  'which', 'how', 'to', 'do', 'i', 'can', 'for', 'of', 'in', 'on', 'get', 'nearest', 'closest', 'near', 'me', 'my', 'best', 'some', 'does', 'it',
]);

const GENRES_PAR_INTENTION: Record<Intention, GenreFiche[]> = {
  miner: ['materiau'], touche: ['commande'], plan: ['plan'], echange: ['contrat'], acheter: ['objet', 'vaisseau'], lieu: ['lieu'], service: ['lieu'],
};

const pourcent = (n: number): string => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;

/** Façons de récolter citées dans la question (« à la main », « au ROC »). */
const MOTS_MODES: Record<string, string> = { main: 'main', pied: 'main', fps: 'main', hand: 'main', roc: 'roc', vaisseau: 'vaisseau', ship: 'vaisseau', cueillette: 'cueillette', cueillir: 'cueillette' };

interface Analyse {
  intentions: Intention[];
  /** Façon de récolter demandée, sinon null. */
  mode: string | null;
  service: string | null;
  /** Ce qu'il reste de la question une fois retirés les mots de liaison et d'intention. */
  sujet: string;
}

export function analyser(question: string): Analyse {
  const liste = mots(question);
  const intentions: Intention[] = [];
  let service: string | null = null;
  let mode: string | null = null;
  const reste: string[] = [];
  for (const m of liste) {
    const i = (Object.keys(MOTS_INTENTION) as Exclude<Intention, 'service'>[]).find((k) => MOTS_INTENTION[k].includes(m));
    const s = MOTS_SERVICES.find(([, l]) => l.includes(m));
    if (s && !service) service = s[0];
    if (i && !intentions.includes(i)) intentions.push(i);
    if (!i && !s && !VIDES.has(m)) reste.push(m);
    if (MOTS_MODES[m]) mode ??= MOTS_MODES[m];
  }
  if (service) intentions.unshift('service');
  return { intentions, service, mode, sujet: reste.join(' ') };
}

/** Répond à une question reconnue ; null quand aucune forme ne correspond (l'app montre alors les fiches). */
export function repondre(question: string, c: Contexte, source: Source): Reponse | null {
  const a = analyser(question);
  const origine = `données du jeu ${c.versionJeu}`;

  if (a.service && (!a.sujet || a.intentions[0] === 'service')) {
    const r = repondreService(a.service, c, origine);
    if (r) return r;
  }
  if (!a.sujet) return null;

  // Chaque intention citée est essayée sur son genre de fiche ; sans intention, le meilleur nom décide.
  const sansMode = a.sujet.split(' ').filter((m) => !MOTS_MODES[m]).join(' ');
  if (a.mode && sansMode) {
    const t = source.chercher(sansMode, { genres: ['materiau'], max: 3 })[0];
    const r = t && t.note >= 0.45 ? repondreFiche(t.fiche, 'miner', c, source, origine, a.mode) : null;
    if (r) return r;
  }
  for (const intention of a.intentions) {
    const trouvees = source.chercher(a.sujet, { genres: GENRES_PAR_INTENTION[intention], max: 6 });
    const t = trouvees[0];
    if (t && t.note >= 0.45) {
      const r = intention === 'touche' ? repondreTouches(trouvees.filter((x) => x.note >= t.note - 0.15), a.sujet, c, origine) : repondreFiche(t.fiche, intention, c, source, origine);
      if (r) return r;
    }
    if (intention === 'acheter') {
      if (t) return voulaisTuDire(trouvees, origine);
      return {
        forme: 'acheter', titre: `Où acheter « ${a.sujet} »`, lignes: [], origine, incomplet: true,
        note: 'Les boutiques et leurs prix ne sont pas dans les données de l\'app pour cet objet. Les fichiers du jeu ne contiennent ni prix ni stocks : l\'IA peut chercher sur les sites vérifiés.',
      };
    }
  }
  const meilleur: Trouvee | undefined = source.chercher(a.sujet, { max: 3 })[0];
  if (meilleur && meilleur.note >= (a.intentions.length ? 0.6 : 0.9)) return repondreFiche(meilleur.fiche, null, c, source, origine);
  return null;
}

/** Des noms approchants, trop peu sûrs pour répondre à leur place : le joueur choisit. */
function voulaisTuDire(trouvees: Trouvee[], origine: string): Reponse {
  const nom = (f: Fiche) => f.nom_fr ?? f.nom;
  const lignes = trouvees
    .filter((x, i) => trouvees.findIndex((y) => nom(y.fiche) === nom(x.fiche)) === i)
    .slice(0, 3)
    .map(({ fiche: f }) => ({ texte: nom(f), detail: f.sous_titre, cible: { module: 'encyclopedie' as const, fiche: f.id } }));
  return { forme: 'acheter', titre: `Tu voulais dire ${lignes[0].texte} ?`, lignes, origine, incomplet: true };
}

function repondreService(id: string, c: Contexte, origine: string): Reponse | null {
  const besoin = BESOINS.find((b) => b.id === id);
  if (!besoin) return null;
  const tous = lieuxPour(c.atlas, besoin);
  const tries: { o: Objet; km: number | null }[] = c.ici
    ? parDistance(c.atlas, c.ici, tous).map((x) => ({ o: x.o, km: Number.isFinite(x.km) ? x.km : null }))
    : tous.map((o) => ({ o, km: null }));
  return {
    forme: 'service', titre: besoin.titre, origine, cible: { module: 'carte' },
    sous_titre: c.ici ? `Du plus proche au plus lointain depuis ${c.ici.nom}` : 'Position inconnue : liste non triée par distance',
    lignes: tries.slice(0, 8).map(({ o, km }) => ({
      texte: o.nom, detail: filAriane(o), valeur: distanceLisible(km) ?? undefined, cible: { module: 'carte', fiche: `lieu:${o.id}` },
    })),
    note: besoin.note,
  };
}

/** Plusieurs commandes proches (déployer, rétracter, bascule) : toutes, avec leur touche, les attribuées d'abord. */
function repondreTouches(trouvees: Trouvee[], sujet: string, c: Contexte, origine: string): Reponse | null {
  const lignes = trouvees.flatMap((t) => {
    const [carte, action] = t.fiche.id.slice(9).split('/');
    const a = c.commandes.actions.find((x) => x.carte === carte && x.id === action);
    if (!a) return [];
    const touche = toucheDe(c, carte, action);
    const valeur = touche.entrees.join(' ou ') || touche.defaut || undefined;
    return [{ texte: nomAction(a), detail: [nomCarte(c.commandes, carte), touche.entrees.length ? 'ton réglage' : touche.defaut ? 'par défaut dans le jeu' : 'aucune touche'].join(' · '), valeur, cible: { module: 'commandes' as const, fiche: t.fiche.id } }];
  });
  if (!lignes.length) return null;
  lignes.sort((x, y) => Number(!!y.valeur) - Number(!!x.valeur));
  return {
    forme: 'touche', titre: lignes.length > 1 ? `Touches pour « ${sujet} »` : lignes[0].texte, origine, cible: { module: 'commandes', fiche: lignes[0].cible.fiche }, lignes,
    note: c.liaisons.length ? undefined : 'Tes réglages (actionmaps.xml) n\'ont pas été lus : seules les touches par défaut sont connues.',
  };
}

function repondreFiche(f: Fiche, intention: Intention | null, c: Contexte, source: Source, origine: string, mode?: string): Reponse | null {
  const nom = f.nom_fr ?? f.nom;
  if (f.genre === 'materiau') {
    const lignes = gisementsDe(c, f.id.slice(9), mode);
    if (!lignes.length) return null;
    return {
      forme: 'ou_trouver', titre: `Où trouver : ${nom}`, origine, cible: { module: 'encyclopedie', fiche: f.id },
      sous_titre: c.ici ? 'Meilleure part d\'abord, puis le plus proche' : 'Meilleure part d\'abord (position inconnue)',
      lignes: lignes.slice(0, 8).map((l) => ({
        texte: l.zone, detail: [l.systeme, l.mode, distanceLisible(l.distance_km)].filter(Boolean).join(' · '), valeur: pourcent(l.part_pct),
        cible: l.lieu ? { module: 'carte', fiche: l.lieu } : undefined,
      })),
      note: 'Le pourcentage est la part de ce matériau parmi les gisements de la zone, pas une chance par roche ni une position.',
    };
  }
  if (f.genre === 'commande') {
    const [carte, action] = f.id.slice(9).split('/');
    const a = c.commandes.actions.find((x) => x.carte === carte && x.id === action);
    if (!a) return null;
    const t = toucheDe(c, carte, action);
    const lignes: Ligne[] = t.entrees.map((e) => ({ texte: e, detail: 'Ton réglage' }));
    if (t.defaut) lignes.push({ texte: t.defaut, detail: 'Par défaut dans le jeu' });
    return {
      forme: 'touche', titre: nomAction(a), sous_titre: nomCarte(c.commandes, carte), origine, cible: { module: 'commandes', fiche: f.id },
      lignes: lignes.length ? lignes : [{ texte: 'Aucune touche attribuée', detail: 'À régler dans l\'écran Commandes' }],
      note: c.liaisons.length ? undefined : 'Tes réglages (actionmaps.xml) n\'ont pas été lus : seule la touche par défaut est connue.',
    };
  }
  if (f.genre === 'plan') {
    const p = c.catalogue.plan(f.id.slice(5));
    if (!p) return null;
    if (p.depart) return { forme: 'plan', titre: `Plan : ${nom}`, origine, cible: { module: 'plans', fiche: f.id }, lignes: [{ texte: 'Tu as ce plan dès le départ' }] };
    const origines = originesDe(c, p);
    return {
      forme: 'plan', titre: `Obtenir le plan : ${nom}`, origine, cible: { module: 'plans', fiche: f.id },
      sous_titre: origines.length ? 'Contrats ouverts à ton rang d\'abord, puis les plus sûrs' : undefined,
      lignes: origines.length
        ? origines.map((o) => ({ texte: o.contrat, detail: [o.donneur, o.ou, o.acces].filter(Boolean).join(' · '), valeur: pourcent(o.chance_pct) }))
        : [{ texte: 'Aucun contrat connu ne donne ce plan', detail: c.catalogue.evenements(p.id).length ? 'Il se gagne pendant un événement' : undefined }],
      note: origines.length ? 'Le pourcentage est la chance de recevoir ce plan en réussissant le contrat une fois.' : undefined,
    };
  }
  if (f.genre === 'contrat') {
    const d = source.lire(f.id) as { demande?: { nom: string; scu?: number; quantite?: number }[]; donne?: string[]; donneur?: string } | null;
    if (!d?.demande) return null;
    return {
      forme: 'echange', titre: nom, sous_titre: `Échange ${d.donneur ?? ''} · donne ${(d.donne ?? []).join(', ') || 'récompense inconnue'}`.trim(),
      origine, cible: { module: 'plans', fiche: f.id },
      lignes: d.demande.map((m) => ({ texte: m.nom, valeur: m.scu !== undefined ? `${m.scu} SCU` : `× ${m.quantite ?? 1}` })),
    };
  }
  if (f.genre === 'lieu') {
    const o = c.atlas.objets.get(f.id.slice(5));
    if (!o) return null;
    const d = detailLieu(c, o);
    const km = distanceDepuisIci(c, o);
    const lignes: Ligne[] = [{ texte: filAriane(o) || NOMS_SYSTEMES[o.systeme] || o.systeme, detail: String(d.type) }];
    if (km !== null) lignes.push({ texte: `Depuis ${c.ici?.nom}`, valeur: distanceLisible(km) ?? undefined });
    if (Array.isArray(d.services)) lignes.push({ texte: (d.services as string[]).join(', '), detail: 'Services' });
    return { forme: 'lieu', titre: o.nom, origine, cible: { module: 'carte', fiche: f.id }, lignes };
  }
  // Objet ou vaisseau : ce que l'encyclopédie sait. Où l'avoir d'abord (boutiques par prix, puis butin par chance).
  const d = source.lire(f.id);
  if (!d) return null;
  const aUEC = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} aUEC`;
  const ou = (Array.isArray(d.ou_trouver) ? d.ou_trouver : []) as { nom: string; genre: string; chance_pct?: number; prix?: number; prix_location?: number; detail?: string; lu_le?: string }[];
  const boutiques = ou.filter((t) => t.genre === 'boutique').sort((a, b) => (a.prix ?? a.prix_location ?? Infinity) - (b.prix ?? b.prix_location ?? Infinity));
  const ailleurs = ou.filter((t) => t.genre !== 'boutique').sort((a, b) => (b.chance_pct ?? 0) - (a.chance_pct ?? 0));
  const libelles: Record<string, string> = { boutique: 'Boutique', butin: 'Butin', gisement: 'Gisement' };
  const lignes: Ligne[] = [...boutiques, ...ailleurs].slice(0, 8).map((t) => ({
    texte: t.nom,
    detail: [libelles[t.genre] ?? t.genre, t.detail, t.genre === 'boutique' && t.lu_le ? `relevé le ${new Date(t.lu_le).toLocaleDateString('fr-FR')}` : ''].filter(Boolean).join(' · '),
    valeur: t.prix ? aUEC(t.prix) : t.prix_location ? `${aUEC(t.prix_location)} par jour` : t.chance_pct !== undefined ? `${t.chance_pct.toLocaleString('fr-FR')} %` : undefined,
  }));
  for (const [k, titre] of [['fabricant', 'Fabricant'], ['role', 'Rôle'], ['equipage', 'Équipage']] as const) {
    if (lignes.length < 8 && (typeof d[k] === 'string' || typeof d[k] === 'number')) lignes.push({ texte: String(d[k]), detail: titre });
  }
  const notes: string[] = [];
  if (!boutiques.length) notes.push('Aucun prix de boutique connu ici : les prix ne sont pas dans les fichiers du jeu, ils viennent des relevés UEX (écran Encyclopédie).');
  if (ailleurs.some((t) => t.genre === 'butin')) notes.push('Le pourcentage de butin est une chance estimée par tirage de la table.');
  return {
    forme: intention === 'acheter' ? 'acheter' : 'fiche', titre: intention === 'acheter' ? `Où avoir : ${nom}` : nom, sous_titre: f.sous_titre, origine,
    cible: { module: 'encyclopedie', fiche: f.id }, lignes, note: notes.join(' ') || undefined, incomplet: intention === 'acheter' && !boutiques.length,
  };
}

/** Exemples montrés quand la barre est vide. */
export const EXEMPLES = ['où trouver de l\'ouratite', 'quelle touche pour le train d\'atterrissage', 'raffinerie la plus proche', 'où réparer'];

/** Le nom aplati sert aussi à reconnaître une question déjà posée (mémoire des réponses de l'IA). */
export const cleQuestion = (question: string): string => aplatir(question);

/** Texte d'un échange donneur → joueur, utilisé par l'outil de l'IA. */
export const nomFaction = (c: Contexte, id: string | undefined): string | null => {
  const f = id ? c.catalogue.paquet.factions[id] : undefined;
  return f ? nomDe(f) : null;
};
