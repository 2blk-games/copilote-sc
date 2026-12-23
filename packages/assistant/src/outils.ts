// Les outils que l'IA peut appeler. Tous lisent les données du patch, aucun n'écrit ni n'agit dans le jeu.
// Ce sont les mêmes calculs que la recherche gratuite : l'IA n'a aucun chiffre que l'app ne puisse montrer.
// Elle en a moins : rien de ce qui vient du joueur (position, touches, rangs) n'entre ici, voir `creerOutilsIa`.
import { BESOINS, lieuxPour } from '@copilote/carte';
import { filAriane, type Contexte } from './contexte';
import type { GenreFiche, Source } from './fiches';
import { creerSources, gisementsDe } from './sources';

export interface DefOutil {
  nom: string;
  description: string;
  schema: Record<string, unknown>;
}

const GENRES: GenreFiche[] = ['objet', 'vaisseau', 'materiau', 'lieu', 'contrat', 'plan', 'commande'];

export const OUTILS: DefOutil[] = [
  {
    nom: 'chercher',
    description:
      'Cherche des fiches dans les données du jeu du Copilote par nom, en français ou en anglais (fautes de frappe tolérées). Renvoie identifiant, genre, nom et sous-titre. À appeler en premier pour trouver l\'identifiant d\'un objet, lieu, matériau, plan, échange Wikelo ou commande.',
    schema: {
      type: 'object',
      properties: {
        texte: { type: 'string', description: 'Nom ou partie du nom, sans phrase autour.' },
        genres: { type: 'array', items: { type: 'string', enum: GENRES }, description: 'Limiter à ces genres de fiches.' },
      },
      required: ['texte'],
    },
  },
  {
    nom: 'lire_fiche',
    description:
      'Lit le détail d\'une fiche par son identifiant (donné par « chercher »). Selon le genre : services et position d\'un lieu, zones où trouver un matériau, recette d\'un plan et contrats qui le donnent, ce que demande un échange Wikelo, touche par défaut d\'une commande (pas celles que le joueur a réglées), boutiques et prix d\'un objet quand ils sont connus.',
    schema: { type: 'object', properties: { id: { type: 'string', description: 'Par exemple « materiau:ouratite ».' } }, required: ['id'] },
  },
  {
    nom: 'ou_trouver_materiau',
    description:
      'Zones (planètes, lunes, champs d\'astéroïdes) où récolter un matériau, triées par part décroissante. La position du joueur n\'est pas transmise : l\'ordre ne dit rien de ce qui est proche de lui.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Identifiant de la fiche, par exemple « materiau:ouratite ».' },
        mode: { type: 'string', enum: ['vaisseau', 'roc', 'main', 'cueillette'], description: 'Limiter à une façon de récolter.' },
      },
      required: ['id'],
    },
  },
  {
    nom: 'lieux_avec_service',
    description: 'Lieux qui offrent un service, rangés par système et par astre. La position du joueur n\'est pas transmise : aucun de ces lieux ne peut être dit « le plus proche ».',
    schema: {
      type: 'object',
      properties: { service: { type: 'string', enum: BESOINS.map((b) => b.id), description: BESOINS.map((b) => `${b.id} = ${b.titre}`).join(' ; ') } },
      required: ['service'],
    },
  },
  {
    nom: 'etat_donnees',
    description: 'Version du jeu des données du Copilote, date de lecture, niveau de confiance et ce que les données ne contiennent pas.',
    schema: { type: 'object', properties: {} },
  },
];

/** Le moteur coupe un résultat d'outil à 12 000 octets. */
const LIEUX_MAX = 130;

const texte = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Ce que l'IA sait du joueur : rien. */
export const contextePourIa = (c: Contexte): Contexte => ({ ...c, ici: null, liaisons: [], mesRangs: {} });

/**
 * Les outils tels que l'IA les appelle, sur un contexte et des sources sans aucune donnée du joueur.
 * À créer une fois : ils ne suivent ni la position, ni les touches, ni les rangs, c'est voulu.
 */
export function creerOutilsIa(contexte: Contexte): (nom: string, entree: Record<string, unknown>) => string {
  const c = contextePourIa(contexte);
  const source = creerSources(c);
  return (nom, entree) => executerOutil(nom, entree, c, source);
}

/** Champs calculés pour le joueur : même vides ou faux, ils n'ont rien à faire dans une réponse d'outil. */
const CHAMPS_DU_JOUEUR = new Set(['distance_km', 'tes_touches', 'acces']);
const ecrire = (v: unknown): string => JSON.stringify(v, (cle, x) => (CHAMPS_DU_JOUEUR.has(cle) ? undefined : x));

/** Exécute un outil et renvoie son résultat en JSON compact. Lève une erreur lisible par le modèle. */
export function executerOutil(nom: string, entree: Record<string, unknown>, c: Contexte, source: Source): string {
  switch (nom) {
    case 'chercher': {
      const genres = Array.isArray(entree.genres) ? (entree.genres.filter((g) => GENRES.includes(g as GenreFiche)) as GenreFiche[]) : undefined;
      const r = source.chercher(texte(entree.texte), { genres: genres?.length ? genres : undefined, max: 12 });
      return ecrire(r.length ? r.map((t) => ({ ...t.fiche, note: Math.round(t.note * 100) / 100 })) : { resultat: 'aucune fiche', conseil: 'essaie un autre nom, en anglais ou en français' });
    }
    case 'lire_fiche': {
      const d = source.lire(texte(entree.id));
      if (!d) throw new Error(`fiche inconnue : ${texte(entree.id)} (utilise « chercher » pour trouver l'identifiant)`);
      return ecrire(d);
    }
    case 'ou_trouver_materiau': {
      const demande = texte(entree.id).replace(/^materiau:/, '');
      const mode = typeof entree.mode === 'string' ? entree.mode : undefined;
      let id = demande;
      let lignes = gisementsDe(c, id, mode);
      if (!lignes.length) {
        // Un nom au lieu d'un identifiant (« quantanium » pour « quantainium ») : on retrouve la fiche.
        const proche = source.chercher(demande, { genres: ['materiau'], max: 1 })[0];
        if (proche && proche.note >= 0.45) {
          id = proche.fiche.id.replace(/^materiau:/, '');
          lignes = gisementsDe(c, id, mode);
        }
      }
      if (!lignes.length) throw new Error(`aucun gisement connu pour « ${id} » dans les données ${c.gisements.version_jeu}`);
      return ecrire({
        materiau: id,
        zones: lignes.slice(0, 12).map(({ lieu: _lieu, ...l }) => l),
        remarque: 'part_pct = part du matériau parmi les gisements de la zone pour ce mode ; ni densité ni chance par roche.',
      });
    }
    case 'lieux_avec_service': {
      const besoin = BESOINS.find((b) => b.id === entree.service);
      if (!besoin) throw new Error(`service inconnu : ${texte(entree.service)}`);
      const tous = lieuxPour(c.atlas, besoin)
        .map((o) => ({ nom: o.nom, ou: filAriane(o) }))
        .sort((a, b) => a.ou.localeCompare(b.ou) || a.nom.localeCompare(b.nom));
      return ecrire({ service: besoin.titre, note: besoin.note, total: tous.length, lieux: tous.slice(0, LIEUX_MAX) });
    }
    case 'etat_donnees':
      return ecrire({
        version_du_jeu: c.versionJeu,
        paquets: {
          carte: { lu_le: c.atlas.paquet.lu_le, confiance: c.atlas.paquet.confiance },
          gisements: { lu_le: c.gisements.lu_le, confiance: c.gisements.confiance },
          missions_et_plans: { lu_le: c.catalogue.paquet.lu_le, confiance: c.catalogue.paquet.confiance },
          commandes: { lu_le: (c.commandes as { lu_le?: string }).lu_le, confiance: (c.commandes as { confiance?: string }).confiance },
        },
        absent_des_fichiers_du_jeu: ['prix des marchandises et des objets', 'stocks des boutiques', 'montant en aUEC des récompenses de contrats'],
      });
    default:
      throw new Error(`outil inconnu : ${nom}`);
  }
}

/** Libellé d'une étape pour le joueur (« Je lis la fiche ouratite »). */
export function libelleEtape(nom: string, entree: Record<string, unknown>): string {
  switch (nom) {
    case 'chercher': return `Je cherche « ${texte(entree.texte)} » dans les données du jeu`;
    case 'lire_fiche': return `Je lis la fiche ${texte(entree.id).replace(/^[a-z]+:/, '')}`;
    case 'ou_trouver_materiau': return 'Je classe les zones de récolte';
    case 'lieux_avec_service': return 'Je liste les lieux qui offrent ce service';
    case 'etat_donnees': return 'Je vérifie la version des données';
    default: return `Outil ${nom}`;
  }
}
