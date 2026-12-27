// Le carnet de session : minuteurs, contrats de transport, équipage, liste d'avant départ.
// Tout est saisi par le joueur et gardé dans le stockage local de la vue web, sur ce PC seulement
// (rien ne part sur le réseau). Les fenêtres détachées lisent le même carnet.
import { aAnnoncer, phraseFin, type Contrat, type Depot, type Membre, type Minuteur } from '@copilote/session';
import { etat, horloge } from './etat.svelte';
import { reglages } from './reglages.svelte';
import { annoncer } from './voix.svelte';

const CLE = 'copilote.session.v1';

export interface PointDepart { id: string; texte: string; fait: boolean }

export interface Carnet {
  minuteurs: Minuteur[];
  contrats: Contrat[];
  /** Capacité de la soute en SCU, saisie par le joueur ; null = pas de limite. */
  capacite: number | null;
  depart: PointDepart[];
  equipage: Membre[];
  /** Rang du membre qui a reçu l'argent dans le jeu. */
  caisse: number;
  gains: number;
  frais: number;
  /** Ce que le joueur a noté avoir laissé quelque part. */
  depots: Depot[];
  notes: string;
  /** Ce pour quoi le joueur économise ; null = pas d'objectif. */
  objectif: { nom: string; montant: number } | null;
}

/** Liste de départ proposée la première fois ; le joueur la change comme il veut. */
const DEPART_DEFAUT = [
  'Point de réapparition réglé là où je pars',
  'Plein de carburant fait, vaisseau réparé et réarmé',
  'À boire et à manger dans le sac',
  'Soins sur moi : stylos médicaux et pistolet de soin',
  'Outil multifonction avec ses accessoires et des batteries',
  'Arme et chargeurs',
  'Combinaison adaptée au lieu (froid, chaud, vide)',
  'Soute vide, ou cargaison prévue chargée',
];

export const nouvelId = () => Math.random().toString(36).slice(2, 10);

function defaut(): Carnet {
  return {
    minuteurs: [], contrats: [], capacite: null,
    depart: DEPART_DEFAUT.map((texte) => ({ id: nouvelId(), texte, fait: false })),
    equipage: [{ nom: 'Moi', parts: 1 }], caisse: 0, gains: 0, frais: 0,
    depots: [], notes: '', objectif: null,
  };
}

function lire(): Carnet {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    return lu && typeof lu === 'object' ? { ...defaut(), ...lu } : defaut();
  } catch {
    return defaut();
  }
}

export const carnet: Carnet = $state(lire());

export function enregistrerCarnet() {
  localStorage.setItem(CLE, JSON.stringify(carnet));
}

// Une autre fenêtre de l'app a changé le carnet : on le reprend.
window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(carnet, lire());
});

/** Les fins de minuteur à montrer dans la bulle, tant que le joueur ne les a pas fermées. */
export const annonces: { liste: { id: string; phrase: string }[] } = $state({ liste: [] });

export function fermerAnnonce(id: string) {
  annonces.liste = annonces.liste.filter((a) => a.id !== id);
}

/** À appeler une fois, dans la fenêtre principale : après un décollage, la liste du joueur est prête pour le départ suivant. */
export function suivreDecollage() {
  let pose = false;
  $effect.root(() => {
    $effect(() => {
      const ici = etat.contexte === 'pilote' && etat.mode === 'live' ? etat.vol?.atterri : undefined;
      if (ici === false && pose && reglages.depart.decocher && carnet.depart.some((p) => p.fait)) {
        for (const p of carnet.depart) p.fait = false;
        enregistrerCarnet();
      }
      pose = ici === true;
    });
  });
}

/** À appeler une fois, dans la fenêtre principale : annonce chaque minuteur à sa fin, une seule fois. */
export function ecouterMinuteurs() {
  $effect.root(() => {
    $effect(() => {
      const finis = aAnnoncer(carnet.minuteurs, horloge.maintenant);
      if (!finis.length) return;
      for (const m of finis) {
        m.annonce = true;
        const phrase = phraseFin(m);
        // Un minuteur fini pendant que l'app était fermée s'affiche, mais ne parle pas des heures après.
        const recent = horloge.maintenant - m.fin < 60_000;
        annonces.liste = [...annonces.liste, { id: m.id, phrase }];
        if (recent) annoncer('minuteur', phrase);
      }
      enregistrerCarnet();
    });
  });
}
