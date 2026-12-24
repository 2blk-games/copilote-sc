// La tenue du joueur, telle que tous les écrans la lisent : ce qu'elle supporte et l'alerte du moment.
// À pied, l'alerte vient de ce que le jeu mesure dehors. Aux commandes, elle parle de l'astre où l'on va (ou de
// celui où l'on est) : d'après les relevés du joueur, sinon d'après les fiches du jeu, et c'est alors une estimation.
import type { Objet } from '@copilote/carte';
import { alerteAvant, alerteSurPlace, bilanTenue, releverTemperature, type AlerteTenue, type BilanTenue, type PaquetClimats, type Releve } from '@copilote/equipement';
import { etat } from './etat.svelte';
import { armurerie, chargerArmurerie } from './hangar.svelte';
import { chargerLieux, lieuDuJoueur, lieuVise } from './lieux.svelte';

const CLE = 'copilote.climats.v1';
interface Releves { version: string | null; astres: Record<string, Releve> }

let climats = $state.raw<PaquetClimats | null>(null);
let releves = $state.raw<Releves>(lire());
let demande: Promise<unknown> | null = null;

function lire(): Releves {
  try {
    const r = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    if (r && typeof r.astres === 'object') return r;
  } catch { /* stockage refusé ou abîmé : on repart de zéro */ }
  return { version: null, astres: {} };
}
globalThis.addEventListener?.('storage', (e) => { if (e.key === CLE) releves = lire(); });

/** Charge les fiches des armures, des climats et la carte ; sans effet la deuxième fois. */
export function chargerTenue() {
  demande ??= Promise.all([
    chargerArmurerie(), chargerLieux(),
    import('../../../donnees/patchs/5.0.0/climats.json').then((p) => { climats = p.default as unknown as PaquetClimats; }),
  ]).catch((e) => { console.error('tenue', e); demande = null; });
  return demande;
}

const bilan = $derived(etat.tenue && armurerie.paquet && climats ? bilanTenue(etat.tenue, armurerie.paquet, climats) : null);
export const maTenue = (): BilanTenue | null => bilan;

/** L'astre dont le sol attend le joueur. Une station, une ville ou un point de l'espace n'en a pas : on y est à l'abri. */
function sol(o: Objet | null): Objet | null {
  if (!o || o.genre === 'etoile') return null;
  if (o.astre) return o;
  return o.auSol && o.genre !== 'ville' ? o.surAstre : null;
}

// Le nom seul : l'état change quatre fois par seconde, pas la destination.
const destination = $derived(etat.quantum?.destination ?? null);
const chemin = $derived(etat.lieu?.source === 'telemetrie' ? etat.lieu.chemin.join('\n') : null);
const ici = $derived(chemin === null ? null : lieuDuJoueur(chemin.split('\n')));
const vise = $derived(destination ? sol(lieuVise(destination, ici?.systeme)) : sol(ici));

// Dans le vide (EVA), rien ne dit comment le jeu compte la température : pas d'alerte.
const marche = $derived(etat.contexte === 'pied' && !etat.menuOuvert);
const dehors = $derived(marche ? etat.pied?.exterieurC ?? null : null);
const radiation = $derived(marche ? etat.pied?.radiation ?? 0 : 0);

const alerte = $derived.by((): AlerteTenue | null => {
  if (!bilan?.plage || etat.menuOuvert) return null;
  if (dehors !== null) return alerteSurPlace(bilan, dehors, radiation);
  if (!etat.vaisseau || !vise?.fiche) return null;
  // Les relevés d'un autre patch ne valent plus rien.
  const releve = releves.version === etat.versionJeu ? releves.astres[vise.fiche] : undefined;
  return alerteAvant(bilan, vise.nom, climats?.astres[vise.fiche], releve);
});
export const alerteTenue = (): AlerteTenue | null => alerte;

/** À appeler une fois, dans la fenêtre principale : garde les températures rencontrées à pied, astre par astre, sur ce PC. */
export function releverClimats() {
  void chargerTenue();
  $effect.root(() => {
    // Un relevé compte à l'air libre comme dans un abri : seuls les extrêmes servent.
    $effect(() => {
      const astre = ici && (ici.astre ? ici : ici.surAstre)?.fiche;
      if (dehors === null || !astre || etat.mode !== 'live') return;
      const base = releves.version === etat.versionJeu ? releves : { version: etat.versionJeu, astres: {} };
      const neuf = releverTemperature(base.astres[astre], dehors);
      if (neuf === base.astres[astre]) return;
      releves = { ...base, astres: { ...base.astres, [astre]: neuf } };
      try { localStorage.setItem(CLE, JSON.stringify(releves)); } catch { /* le relevé vit le temps de la session */ }
    });
  });
}
