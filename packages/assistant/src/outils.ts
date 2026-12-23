// Les outils que l'IA peut appeler. Tous lisent les données du patch, aucun n'écrit ni n'agit dans le jeu.
// Ce sont les mêmes calculs que la recherche gratuite : l'IA n'a aucun chiffre que l'app ne puisse montrer.
import { BESOINS, lieuxPour, parDistance } from '@copilote/carte';
import { filAriane, type Contexte } from './contexte';
import type { GenreFiche, Source } from './fiches';
import { gisementsDe } from './sources';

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
      'Lit le détail d\'une fiche par son identifiant (donné par « chercher »). Selon le genre : services et position d\'un lieu, zones où trouver un matériau, recette d\'un plan et contrats qui le donnent, ce que demande un échange Wikelo, touches attribuées à une commande, boutiques et prix d\'un objet quand ils sont connus.',
    schema: { type: 'object', properties: { id: { type: 'string', description: 'Par exemple « materiau:ouratite ».' } }, required: ['id'] },
  },
  {
    nom: 'ou_trouver_materiau',
    description:
      'Zones (planètes, lunes, champs d\'astéroïdes) où récolter un matériau, triées par part décroissante puis par distance depuis le joueur. La distance est calculée par l\'app ; elle est absente si la position du joueur est inconnue.',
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
    description: 'Lieux qui offrent un service, du plus proche au plus lointain depuis le joueur quand sa position est connue.',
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

const texte = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Exécute un outil et renvoie son résultat en JSON compact. Lève une erreur lisible par le modèle. */
export function executerOutil(nom: string, entree: Record<string, unknown>, c: Contexte, source: Source): string {
  switch (nom) {
    case 'chercher': {
      const genres = Array.isArray(entree.genres) ? (entree.genres.filter((g) => GENRES.includes(g as GenreFiche)) as GenreFiche[]) : undefined;
      const r = source.chercher(texte(entree.texte), { genres: genres?.length ? genres : undefined, max: 12 });
      return JSON.stringify(r.length ? r.map((t) => ({ ...t.fiche, note: Math.round(t.note * 100) / 100 })) : { resultat: 'aucune fiche', conseil: 'essaie un autre nom, en anglais ou en français' });
    }
    case 'lire_fiche': {
      const d = source.lire(texte(entree.id));
      if (!d) throw new Error(`fiche inconnue : ${texte(entree.id)} (utilise « chercher » pour trouver l'identifiant)`);
      return JSON.stringify(d);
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
      return JSON.stringify({
        materiau: id,
        position_du_joueur_connue: !!c.ici,
        zones: lignes.slice(0, 12).map(({ lieu: _lieu, ...l }) => l),
        remarque: 'part_pct = part du matériau parmi les gisements de la zone pour ce mode ; ni densité ni chance par roche.',
      });
    }
    case 'lieux_avec_service': {
      const besoin = BESOINS.find((b) => b.id === entree.service);
      if (!besoin) throw new Error(`service inconnu : ${texte(entree.service)}`);
      const tous = lieuxPour(c.atlas, besoin);
      const tries = c.ici ? parDistance(c.atlas, c.ici, tous) : tous.map((o) => ({ o, km: Infinity }));
      return JSON.stringify({
        service: besoin.titre, position_du_joueur_connue: !!c.ici, note: besoin.note,
        lieux: tries.slice(0, 10).map(({ o, km }) => ({ nom: o.nom, ou: filAriane(o), distance_km: Number.isFinite(km) ? Math.round(km) : undefined })),
      });
    }
    case 'etat_donnees':
      return JSON.stringify({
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
    case 'lieux_avec_service': return 'Je classe les lieux par distance';
    case 'etat_donnees': return 'Je vérifie la version des données';
    default: return `Outil ${nom}`;
  }
}
