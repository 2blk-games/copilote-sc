// État de l'écran « Missions » : le paquet des déroulés (chargé au premier besoin), la mission ouverte,
// les cases cochées à la main et la fiche courte que le téléphone affiche.
import type { ContratEnCours } from '@copilote/domaine';
import { creerDeroules, direDemande, etapeEnCours, etapesDe, lignesDemandes, type Deroule, type Deroules, type LigneDemande, type PaquetDeroules } from '@copilote/missions';
import { chargerEncyclopedie, chargerPrix, lIndex, prix } from './encyclopedie.svelte';
import { etat } from './etat.svelte';
import { sourcesDe, tourneeAchats } from './fiche-mission';
import { chargerLieux, distanceDepuis, lieuxDesReperes, lieuxPrets } from './lieux.svelte';
import { invoke } from './pont';

const CLE = 'copilote.missions.v1';
/** On garde les cases des dernières missions seulement : le jeu donne un identifiant neuf à chaque acceptation. */
const MAX_GARDEES = 40;

/** Cases réglées à la main, par mission en cours (identifiant de mission) ou par contrat préparé d'avance. */
type Coches = Record<string, Record<number, boolean>>;
function lire(): Coches {
  try {
    const l = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    return l && typeof l === 'object' ? l : {};
  } catch {
    return {};
  }
}
export const coches = $state<{ par: Coches }>({ par: lire() });
window.addEventListener('storage', (e) => { if (e.key === CLE) coches.par = lire(); });

export function cocherDemande(cle: string, rang: number, oui: boolean) {
  const { [cle]: avant, ...autres } = coches.par;
  coches.par = Object.fromEntries([...Object.entries(autres).slice(1 - MAX_GARDEES), [cle, { ...avant, [rang]: oui }]]);
  localStorage.setItem(CLE, JSON.stringify(coches.par));
}

/** Ce que l'écran montre, gardé quand on passe par un autre. `choisie` : « mission:<id> » en cours, « contrat:<id> » du catalogue. */
export const vueMissions = $state<{ recherche: string; genre: string; choisie: string | null }>({ recherche: '', genre: '', choisie: null });

let deroules = $state.raw<Deroules | null>(null);
export const lesDeroules = () => deroules;
let chargement: Promise<void> | null = null;
export function chargerMissions(): Promise<void> {
  chargement ??= import('../../../donnees/patchs/5.0.0/deroules.json')
    .then((m) => { deroules = creerDeroules(m.default as unknown as PaquetDeroules); })
    .catch((e) => {
      chargement = null; // un échec ne bloque pas l'essai suivant
      throw e;
    });
  return chargement;
}

/** Les textes du jeu dans la langue installée (consigne de la mission, noms des objets). Vide si le moteur ne sait pas les lire. */
export const textesDuJeu = (cles: string[]): Promise<Record<string, string>> =>
  cles.length ? invoke<Record<string, string>>('noms_du_jeu', { cles }).then((r) => r ?? {}, () => ({})) : Promise.resolve({});

export const cochesDe = (c: ContratEnCours): Record<number, boolean> => coches.par[c.missionId] ?? {};

/**
 * Une mission préparée d'avance vient d'être acceptée : ses cases passent à la mission en cours. Elles
 * quittent le contrat, sinon la même mission reprise plus tard commencerait déjà cochée.
 */
export function reprendrePreparation(contrats: ContratEnCours[]) {
  for (const c of contrats) {
    const prepare = c.contratId && coches.par[c.contratId];
    if (!prepare) continue;
    const { [c.contratId!]: _, ...autres } = coches.par;
    coches.par = { ...autres, [c.missionId]: { ...prepare, ...autres[c.missionId] } };
    localStorage.setItem(CLE, JSON.stringify(coches.par));
  }
}

export interface Suivie {
  contrat: ContratEnCours;
  deroule: Deroule | null;
  lignes: LigneDemande[];
}
export function suivre(contrat: ContratEnCours): Suivie {
  const deroule = deroules?.de(contrat.contratId) ?? null;
  return { contrat, deroule, lignes: deroule ? lignesDemandes(deroule, contrat, cochesDe(contrat)) : [] };
}

/** Les lieux de livraison : ceux que le jeu a marqués s'ils sont connus, sinon ceux des fichiers. */
export function lieuxLivraison(d: Deroule | null, c: ContratEnCours | null): { noms: string[]; tire: boolean } {
  const fixes = (d?.lieux ?? []).map((l) => l.nom);
  const livraison = (c?.reperes ?? []).filter((r) => r.objectifId.startsWith('dropoff_'));
  const marques = lieuxPrets() ? lieuxDesReperes(livraison.map((r) => r.position)) : [];
  return marques.length ? { noms: marques, tire: false } : { noms: fixes, tire: !!d?.lieu_tire };
}

/* ---------- Fiche courte pour le téléphone ---------- */

export interface FicheCourte {
  missionId: string;
  titre: string;
  etapes: { texte: string; encours: boolean }[];
  demandes: { texte: string; etat: LigneDemande['etat']; ou: string | null }[];
  objectifs: { texte: string; fait: boolean }[];
}

/** Les fiches des contrats en cours, prêtes à lire. À appeler dans un `$derived`, une fois les données chargées. */
export function fichesCourtes(contrats: ContratEnCours[], chemin: string[]): FicheCourte[] {
  void prix.revision;
  const index = lIndex();
  return contrats.map((c) => {
    const { deroule, lignes } = suivre(c);
    const encours = deroule ? etapeEnCours(deroule, lignes) : null;
    const besoins = index && !deroule?.a_charger ? lignes.filter((l) => l.etat === 'a_trouver').map((l) => ({ rang: l.rang, boutiques: sourcesDe(index, l.demande).boutiques })) : [];
    const arrets = tourneeAchats(besoins, (nom) => distanceDepuis(chemin, nom));
    return {
      missionId: c.missionId,
      titre: c.titre ?? deroule?.titre_fr ?? deroule?.titre ?? 'Contrat sans titre',
      etapes: deroule ? etapesDe(deroule).map((e, i) => ({ texte: e.texte, encours: i === encours })) : [],
      demandes: lignes.map((l) => {
        const a = arrets.find((x) => x.achats.some((y) => y.rang === l.rang));
        return { texte: direDemande(l.demande), etat: l.etat, ou: a ? `${a.achats.find((y) => y.rang === l.rang)!.boutique}, ${a.nom}` : null };
      }),
      objectifs: c.objectifs.map((o) => ({ texte: o.texte, fait: o.fait })),
    };
  });
}

/** Charge tout ce qu'une fiche utilise. Les prix (UEX) arrivent après : la fiche s'affiche sans eux. */
export async function preparerFiches(): Promise<void> {
  await Promise.all([chargerMissions(), chargerLieux(), chargerEncyclopedie()]);
  void chargerPrix();
}

/**
 * Les contrats et le lieu du joueur, recalculés seulement quand ils changent vraiment : l'état du jeu est
 * remplacé quatre fois par seconde, et chercher où trouver chaque objet à ce rythme coûterait cher.
 * À appeler à la création d'un composant ou d'un effet.
 */
export function situationMissions() {
  const texte = $derived(JSON.stringify({ contrats: etat.contrats, chemin: etat.lieu?.chemin ?? [] }));
  const valeur = $derived(JSON.parse(texte) as { contrats: ContratEnCours[]; chemin: string[] });
  return { get contrats() { return valeur.contrats; }, get chemin() { return valeur.chemin; } };
}
