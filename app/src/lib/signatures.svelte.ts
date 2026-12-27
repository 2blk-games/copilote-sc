// Signatures du radar : le nombre tapé, les minerais visés, et les gisements là où est le joueur.
// Le nombre reste le temps de la fenêtre ; les minerais visés sont retenus (stockage local).
import { familles, materiaux, zonesDuJoueur, type FamilleSignature, type PaquetGisements, type PaquetSignatures } from '@copilote/minage';
import { etat } from './etat.svelte';
import { chargerLieux, ficheAstre } from './lieux.svelte';

const CLE = 'copilote.minage.vises';
function lireVises(): string[] {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) ?? '[]');
    return Array.isArray(lu) ? lu.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}

export const radar = $state<{ saisie: string; vises: string[] }>({ saisie: '', vises: lireVises() });
window.addEventListener('storage', (e) => { if (e.key === CLE) radar.vises = lireVises(); });

export function viser(id: string) {
  radar.vises = radar.vises.includes(id) ? radar.vises.filter((x) => x !== id) : [...radar.vises, id];
  localStorage.setItem(CLE, JSON.stringify(radar.vises));
}

let signatures = $state.raw<PaquetSignatures | null>(null);
let gisements = $state.raw<PaquetGisements | null>(null);
let noms = $state.raw(new Map<string, string>());
export const paquetSignatures = () => signatures;
let demande: Promise<void> | null = null;
export function chargerSignatures(): Promise<void> {
  void chargerLieux();
  demande ??= Promise.all([import('../../../donnees/patchs/5.0.0/signatures.json'), import('../../../donnees/patchs/5.0.0/gisements.json')])
    .then(([s, g]) => {
      signatures = s.default as unknown as PaquetSignatures;
      gisements = g.default as unknown as PaquetGisements;
      noms = new Map(materiaux(gisements).map((m) => [m.id, m.nom_fr ?? m.nom]));
    })
    .catch((e) => { demande = null; throw e; });
  return demande;
}

/** Le nom sans sa précision (« (brut) », « (minerai) », « (Ore) ») : sur le radar, tout est brut. */
const nomMateriau = (id: string) => (noms.get(id) ?? id).replace(/\s*\([^)]*\)$/, '');
export const nomFamille = (f: FamilleSignature) =>
  f.mode === 'vaisseau' ? nomMateriau(f.materiaux[0]) : f.mode === 'main' ? 'Gemmes à la main' : 'Gemmes au ROC';
export const detailFamille = (f: FamilleSignature) => (f.mode === 'vaisseau' ? '' : f.materiaux.map(nomMateriau).join(', '));
export const lesFamilles = () => (signatures ? familles(signatures) : []);

/** Où est le joueur : ses gisements et le nom à afficher ; null si le jeu ne dit rien d'exploitable. */
export function gisementsIci() {
  const chemin = etat.lieu?.chemin ?? [];
  if (!gisements || !chemin.length) return null;
  const mots = new Set(chemin.map((x) => x.toLowerCase()));
  const astre = gisements.zones.find((z) => z.fiche && mots.has((ficheAstre(z.fiche)?.nom ?? '').toLowerCase()));
  const systeme = ['stanton', 'pyro', 'nyx'].find((s) => mots.has(s)) ?? null;
  const zones = zonesDuJoueur(gisements, astre?.fiche ?? null, systeme);
  if (!zones.length) return null;
  return { zones, nom: astre ? ficheAstre(astre.fiche!)!.nom : `les champs d'astéroïdes de ${systeme![0].toUpperCase()}${systeme!.slice(1)}` };
}
