// État de l'écran « Encyclopédie » : l'index (chargé au premier besoin, 7 Mo de paquets), la fiche ouverte
// et les prix relevés par UEX. `chargerEncyclopedie` et `ouvrirFiche` servent aussi à la palette et à l'assistant.
import { ajouterBoutiques, creerIndex, viderBoutiques, type GenreFiche, type Index, type PaquetLivraisons, type Sources } from '@copilote/encyclopedie';
import { demanderPrix, DUREE_MS, prixGardes, type Prix } from './uex';

let index = $state.raw<Index | null>(null);
export const lIndex = () => index;

/** Ce que l'écran montre, gardé quand on passe par un autre écran. */
export const vue = $state<{ recherche: string; genre: GenreFiche | ''; choisie: string | null }>({ recherche: '', genre: '', choisie: null });
/** Réglages de la vue Livraisons. `depart` et `arrivee` : « lieu:<rang dans le paquet> » ou l'identifiant d'une zone. */
export const reglagesLivraisons = $state<{ depart: string | null; arrivee: string | null; rang: string; caisse: string }>({ depart: null, arrivee: null, rang: '', caisse: '' });

let livraisons = $state.raw<PaquetLivraisons | null>(null);
export const lesLivraisons = () => livraisons;
let chargementLivraisons: Promise<PaquetLivraisons> | null = null;
/** Charge les contrats de transport du patch (au premier besoin). */
export function chargerLivraisons(): Promise<PaquetLivraisons> {
  chargementLivraisons ??= import('../../../donnees/patchs/5.0.0/livraisons.json')
    .then((m) => (livraisons = m.default as unknown as PaquetLivraisons))
    .catch((e) => {
      chargementLivraisons = null;
      throw e;
    });
  return chargementLivraisons;
}

/** Où en sont les prix. `revision` change quand de nouveaux relevés sont rangés dans l'index. */
export const prix = $state<{ etat: 'aucun' | 'chargement' | 'pret' | 'erreur'; demande_le: number | null; nombre: number; message: string; revision: number }>({
  etat: 'aucun',
  demande_le: null,
  nombre: 0,
  message: '',
  revision: 0,
});

let chargement: Promise<Index> | null = null;
/** Charge les paquets du patch et construit l'index. Une seule fois : les appels suivants rendent le même index. */
export function chargerEncyclopedie(): Promise<Index> {
  chargement ??= Promise.all([
    import('../../../donnees/patchs/5.0.0/catalogue.json'),
    import('../../../donnees/patchs/5.0.0/butin.json'),
    import('../../../donnees/patchs/5.0.0/gisements.json'),
    import('../../../donnees/patchs/5.0.0/carte.json'),
    import('../../../donnees/patchs/5.0.0/missions.json'),
  ])
    .then(([catalogue, butin, gisements, carte, missions]) => {
      index = creerIndex({ catalogue: catalogue.default, butin: butin.default, gisements: gisements.default, carte: carte.default, missions: missions.default } as unknown as Sources);
      return index;
    })
    .catch((e) => {
      chargement = null; // un échec ne bloque pas l'essai suivant
      throw e;
    });
  return chargement;
}

function ranger(i: Index, p: Prix) {
  viderBoutiques(i);
  prix.nombre = ajouterBoutiques(i, p.releves);
  prix.demande_le = p.demande_le;
  prix.etat = 'pret';
  prix.message = '';
  prix.revision++;
}

let enCours: Promise<void> | null = null;
/** Range les prix dans l'index : ceux gardés sur le PC d'abord, puis une demande à UEX s'ils ont plus d'une heure (ou si `forcer`). */
export function chargerPrix(forcer = false): Promise<void> {
  enCours ??= (async () => {
    const i = await chargerEncyclopedie();
    if (!forcer && prix.etat === 'pret' && Date.now() - (prix.demande_le ?? 0) < DUREE_MS) return;
    const gardes = await prixGardes();
    if (gardes && prix.etat !== 'pret') ranger(i, gardes);
    if (!forcer && gardes && Date.now() - gardes.demande_le < DUREE_MS) return;
    const avant = prix.etat;
    prix.etat = 'chargement';
    try {
      ranger(i, await demanderPrix());
    } catch (e) {
      // Hors ligne ou UEX muet : on garde les anciens relevés s'il y en a.
      prix.etat = avant === 'pret' ? 'pret' : 'erreur';
      prix.message = e instanceof TypeError ? 'UEX injoignable : vérifie ta connexion à Internet.' : `Prix UEX non reçus : ${e instanceof Error ? e.message : e}.`;
    }
  })().finally(() => (enCours = null));
  return enCours;
}

/** Tient les prix à jour tant qu'un écran qui les montre est ouvert ; rend de quoi arrêter. */
export function suivrePrix(): () => void {
  const relire = () => void chargerPrix().catch((e) => { prix.etat = 'erreur'; prix.message = `Prix illisibles : ${e instanceof Error ? e.message : e}.`; });
  relire();
  const t = setInterval(relire, 5 * 60 * 1000); // ne redemande à UEX que si l'heure est passée
  return () => clearInterval(t);
}

/** Ouvre une fiche dans l'écran Encyclopédie, d'où qu'on soit dans l'app. */
export function ouvrirFiche(id: string) {
  vue.choisie = id;
  window.dispatchEvent(new CustomEvent('copilote:fiche', { detail: { id } }));
}
