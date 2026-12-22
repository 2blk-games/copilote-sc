// État de l'écran « Plans et récompenses » : ce que le joueur a, vise et a déjà réuni.
// Gardé dans le stockage local, partagé entre les fenêtres. Le paquet (1,8 Mo) ne se charge
// qu'au premier besoin, pour ne pas ralentir le démarrage de l'app.
import { Atlas, type PaquetCarte } from '@copilote/carte';
import { creerCatalogue, plansRecus, type Catalogue, type Cible, type Coches, type Joueur, type MesRangs, type PaquetMissions } from '@copilote/missions';
import { api } from './api';
import { indexGisements, type Gisement } from './plans';

const CLE = 'copilote.plans.v1';

interface MesPlans {
  rangs: MesRangs;
  /** Réglé à la main, l'emporte sur le journal : vrai = je l'ai, faux = je ne l'ai pas. */
  manuels: Record<string, boolean>;
  chasse: Cible[];
  coches: Coches;
}

function lire(): MesPlans {
  const defaut: MesPlans = { rangs: {}, manuels: {}, chasse: [], coches: {} };
  try {
    return { ...defaut, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
  } catch {
    return defaut;
  }
}

export const mesPlans: MesPlans = $state(lire());
/** Filtres de la vue Plans, gardés quand on passe par une autre vue. */
export const filtres = $state({ recherche: '', categorie: '', obtenables: true, ouverts: false, manquants: false });
const enregistrer = () => localStorage.setItem(CLE, JSON.stringify(mesPlans));
window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(mesPlans, lire());
});

type Donnees = { cat: Catalogue; gisements: (nom: string) => Gisement[] };
let charge = $state.raw<Donnees | null>(null);
export const donnees = () => charge;

let chargement: Promise<void> | null = null;
export function chargerPlans(): Promise<void> {
  chargement ??= Promise.all([
    import('../../../donnees/patchs/5.0.0/missions.json'),
    import('../../../donnees/patchs/5.0.0/carte.json'),
  ]).then(([m, c]) => {
    charge = {
      cat: creerCatalogue(m.default as unknown as PaquetMissions),
      gisements: indexGisements(new Atlas(c.default as unknown as PaquetCarte)),
    };
  }).catch((e) => {
    chargement = null; // un échec ne bloque pas l'essai suivant
    throw e;
  });
  return chargement;
}

let noms = $state.raw<string[]>([]);
/** Relit les plans reçus dans le journal. Sans journal (jeu pas encore réglé), on garde la liste d'avant. */
export async function relireRecus() {
  try {
    const l = (await api.derniersEvenements(2000, 'plan_recu')).map((e) => String(e.donnees.nom ?? '')).filter(Boolean);
    if (l.length !== noms.length) noms = l;
  } catch { /* journal indisponible : l'écran Journal le dit déjà */ }
}

const recus = $derived(charge ? plansRecus(charge.cat, noms) : { ids: new Set<string>(), inconnus: [] });
const possedes = $derived.by(() => {
  const s = new Set(recus.ids);
  for (const [id, oui] of Object.entries(mesPlans.manuels)) if (oui) s.add(id); else s.delete(id);
  return s;
});
const leJoueur = $derived<Joueur>({ rangs: mesPlans.rangs, possedes });
export const joueur = () => leJoueur;
export const plansInconnus = () => recus.inconnus;
export const recuDuJeu = (id: string) => recus.ids.has(id);

export function marquerPossede(id: string, oui: boolean) {
  if (oui === recus.ids.has(id)) delete mesPlans.manuels[id];
  else mesPlans.manuels[id] = oui;
  enregistrer();
}
export function reglerRang(cle: string, rang: string) {
  if (rang) mesPlans.rangs[cle] = rang;
  else delete mesPlans.rangs[cle];
  enregistrer();
}
export const estVisee = (c: Cible) => mesPlans.chasse.includes(c);
export function viser(c: Cible, oui: boolean) {
  mesPlans.chasse = oui ? [...mesPlans.chasse.filter((x) => x !== c), c] : mesPlans.chasse.filter((x) => x !== c);
  if (!oui) delete mesPlans.coches[c];
  enregistrer();
}
/** Cocher un besoin met la cible dans la liste : on ne réunit pas pour rien. */
export function cocher(c: Cible, i: number, oui: boolean) {
  const avant = mesPlans.coches[c] ?? [];
  mesPlans.coches[c] = oui ? [...new Set([...avant, i])] : avant.filter((x) => x !== i);
  if (oui && !estVisee(c)) mesPlans.chasse = [...mesPlans.chasse, c];
  enregistrer();
}
