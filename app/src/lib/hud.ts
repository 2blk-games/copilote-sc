// HUD posé sur le jeu : quoi afficher. Fonctions pures ; le réglage de la fenêtre est dans hud-fenetre.ts.
import { direSouci, noterPose, NOTES_POSE, oxygeneTombe, reserveAir, resteJauge, sePose, soucisDepart, trainOublie, type EtatDirect, type PointDepart } from '@copilote/domaine';
import type { Guidage } from '@copilote/carte';
import { etatMinuteur, trierMinuteurs, type Minuteur } from '@copilote/session';

export interface LigneHud { cle: string; texte: string; valeur?: string; long?: boolean }

/** Le HUD ne se montre qu'en partie : pas au menu, pas pendant un chargement, pas jeu fermé. */
export const hudVisible = (e: Pick<EtatDirect, 'contexte' | 'menuOuvert'>) => e.contexte !== null && !e.menuOuvert;

const chrono = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : m > 0 ? `${m} min` : `${s} s`;
};

/** Les lignes en plus du HUD : le minuteur le plus proche de sa fin, puis l'étape à viser du trajet en cours, sinon le prochain arrêt de la tournée. */
export function lignesHud(minuteurs: Minuteur[], prochainArret: string | null, maintenant: number, trajet: Pick<Guidage, 'etape' | 'phase'> | null = null): LigneHud[] {
  const lignes: LigneHud[] = [];
  const m = trierMinuteurs(minuteurs, maintenant).find((x) => x.fin > maintenant);
  if (m) lignes.push({ cle: 'Minuteur', valeur: chrono(etatMinuteur(m, maintenant).restantS), texte: m.nom || m.lieu });
  // Route réglée ou en saut : le HUD montre déjà le voyage, l'étape n'apprend plus rien.
  if (trajet?.phase === 'viser') lignes.push({ cle: 'À viser', texte: trajet.etape.nom });
  else if (trajet?.phase === 'portail') lignes.push({ cle: 'Portail', texte: `à traverser vers ${trajet.etape.puis}` });
  else if (prochainArret) lignes.push({ cle: 'Arrêt', texte: prochainArret });
  return lignes;
}

/** Le temps qu'il reste à respirer, quand l'oxygène tombe ou que la réserve est bientôt vide. Sinon, rien. */
export function ligneAir(e: Pick<EtatDirect, 'pied' | 'autonomie'>): LigneHud[] {
  if (oxygeneTombe(e)) return [{ cle: 'Oxygène', texte: `reste ${resteJauge(e.autonomie, 'oxygene')}` }];
  const r = reserveAir(e.autonomie);
  return r?.bas && e.autonomie?.oxygeneS == null ? [{ cle: 'Air', texte: `reste ${r.valeur}` }] : [];
}

const metres = (m: number) => `${Math.round(m)}\u00a0m`;
const parSeconde = (x: number) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0m/s`;
/** Le posé reste affiché un instant. */
export const DUREE_POSE_HUD_MS = 8000;
/** Pendant qu'on se pose : la hauteur, la descente et le train ; juste après, la douceur du posé. */
export function ligneSol(e: Pick<EtatDirect, 'contexte' | 'operateur' | 'vol' | 'approche' | 'dernierPose'>, maintenant: number): LigneHud | null {
  const p = e.dernierPose;
  if (p && e.vol?.atterri && maintenant - p.le < DUREE_POSE_HUD_MS) return { cle: 'Posé', valeur: parSeconde(p.descenteMs), texte: NOTES_POSE[noterPose(p)].nom.toLowerCase() };
  const oublie = trainOublie(e);
  if (!e.approche || !(oublie || sePose(e))) return null;
  const d = e.approche.descenteMs, train = oublie ? 'train rentré' : e.vol?.train === 'sortie' ? 'train en sortie' : '';
  return { cle: 'Sol', valeur: metres(e.approche.hauteurM), texte: [Math.abs(d) < 0.3 ? 'stable' : `${d > 0 ? 'descend' : 'monte'} à ${parSeconde(Math.abs(d))}`, train].filter(Boolean).join(', ') };
}
/** Pendant la préparation : ce qui cloche, sinon « prêt ». */
export function ligneDepart(points: PointDepart[], prepare: boolean): LigneHud | null {
  if (!prepare || !points.some((p) => p.bon !== null)) return null;
  return { cle: 'Départ', texte: soucisDepart(points).map((p) => direSouci(p)).join(', ') || 'prêt', long: true };
}

/** Après un appui sur le raccourci, le HUD dit qu'il est là, même s'il n'a rien d'autre à montrer. */
export const DUREE_CONFIRMATION_HUD_MS = 4000;
export function confirmationHud(appuyeLe: number | undefined, touche: string, maintenant: number): LigneHud | null {
  if (!appuyeLe || maintenant - appuyeLe >= DUREE_CONFIRMATION_HUD_MS) return null;
  return { cle: 'HUD', texte: touche ? `affiché, ${touche} pour le masquer` : 'affiché' };
}

/** Durée d'affichage d'une alerte sur le HUD, à partir du moment où elle se déclenche. */
export const DUREE_ALERTE_HUD_MS = 5000;

/**
 * Suit les alertes d'un état à l'autre : une alerte s'affiche quand sa condition devient vraie,
 * pendant DUREE_ALERTE_HUD_MS, puis rend la place au reste (une coque basse dure des minutes).
 */
export function suiviAlertes<E>(alertes: { id: string; phrase: string; condition: (e: E) => boolean }[]) {
  const actives = new Set<string>();
  let courante: { phrase: string; jusqua: number } | null = null;
  return (e: E, enJeu: boolean, maintenant: number): string | null => {
    for (const a of alertes) {
      const vrai = enJeu && a.condition(e);
      if (vrai && !actives.has(a.id)) {
        actives.add(a.id);
        courante = { phrase: a.phrase, jusqua: maintenant + DUREE_ALERTE_HUD_MS };
      } else if (!vrai) actives.delete(a.id);
    }
    if (courante && maintenant >= courante.jusqua) courante = null;
    return courante?.phrase ?? null;
  };
}
