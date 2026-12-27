// Les réponses aux questions, à partir de l'état en direct : pas d'IA, rien n'est envoyé sur Internet.
import { boucliersCoupes, direSouci, REGLAGES_DEPART, soucisDepart, verifierDepart, type EtatDirect, type ReglagesDepart } from '@copilote/domaine';
import { enJeu, majuscule, propre } from './annonces';
import { duree, enLettres, heure, montant, pourCent } from './nombres';

export interface Autour { maintenant: number; minuteurs: { nom: string; fin: number }[]; phrases: 'courtes' | 'completes'; /** Ce que le joueur veut vérifier avant de partir. */ depart?: ReglagesDepart }

const PAS_LA = 'Je ne vois pas le jeu.';
const INCONNU = 'Le jeu ne me donne pas cette information.';
const horsVaisseau = (e: EtatDirect) => (e.vehiculeSol
  ? `${e.vehiculeSol.nom ? `Tu es à bord : ${e.vehiculeSol.nom}.` : 'Tu es dans un véhicule au sol.'} Le jeu ne transmet pas son état.` : 'Tu n\'es pas dans un vaisseau.');
const liste = (m: string[]) => (m.length < 2 ? m.join('') : `${m.slice(0, -1).join(', ')} et ${m.at(-1)}`);

/** Répond à une question. `id` : une commande de genre `question`. */
export function repondre(id: string, e: EtatDirect, a: Autour): string {
  const long = a.phrases === 'completes';
  if (id === 'heure') return `Il est ${heure(new Date(a.maintenant))}.`;
  if (id === 'minuteurs') {
    const m = a.minuteurs.filter((x) => x.fin > a.maintenant).sort((x, y) => x.fin - y.fin).slice(0, 3);
    return m.length ? `${m.map((x) => `${propre(x.nom)}, encore ${duree((x.fin - a.maintenant) / 1000)}`).join('. ')}.` : 'Aucun minuteur en cours.';
  }
  if (!enJeu(e)) return PAS_LA;
  const v = e.vaisseau;
  switch (id) {
    case 'mission': {
      const m = e.mission;
      if (!m) return 'Aucune mission suivie. Choisis-en une dans le mobiGlas.';
      const reste = m.finLe && m.finLe > a.maintenant ? ` Il reste ${duree((m.finLe - a.maintenant) / 1000)}.` : '';
      const objectif = m.objectif ? majuscule(propre(m.objectif)) : null;
      if (!long && objectif) return `${objectif}.${reste}`;
      return `${propre(m.titre)}.${objectif ? ` ${objectif}.` : ''}${m.total > 1 ? ` ${majuscule(enLettres(m.faits))} objectif${m.faits > 1 ? 's' : ''} sur ${enLettres(m.total)}.` : ''}${reste}`;
    }
    case 'vaisseau': {
      if (!v) return horsVaisseau(e);
      const d: string[] = [];
      if (v.coque != null) d.push(`coque ${pourCent(v.coque)}`);
      if (v.boucliers) d.push(boucliersCoupes(v) ? 'boucliers éteints' : `boucliers ${pourCent(v.boucliers.niveau)}`);
      if (e.vol?.hydrogene != null) d.push(`hydrogène ${pourCent(e.vol.hydrogene)}`);
      if (long && e.vol?.quantumCarburant != null) d.push(`quantique ${pourCent(e.vol.quantumCarburant)}`);
      if (long && v.portes?.ouvertes) d.push('portes ouvertes');
      return d.length ? `${majuscule(d.join(', '))}.` : INCONNU;
    }
    case 'depart': {
      if (!v) return horsVaisseau(e);
      const points = verifierDepart(e, a.depart ?? REGLAGES_DEPART), soucis = soucisDepart(points);
      if (points.every((x) => x.bon === null)) return INCONNU;
      if (!soucis.length) return long ? `Tout est bon : ${liste(points.filter((x) => x.bon).map((x) => x.nom))}.` : 'Tout est bon, on peut partir.';
      const geste = soucis.find((x) => x.dire);
      return `À voir : ${liste(soucis.map((x) => direSouci(x, pourCent)))}.${geste ? ` Tu peux dire : ${geste.dire}.` : ''}`;
    }
    case 'carburant':
      if (!e.vol) return horsVaisseau(e);
      return `Hydrogène ${e.vol.hydrogene == null ? 'inconnu tant que les moteurs sont coupés' : pourCent(e.vol.hydrogene)}${e.vol.quantumCarburant != null ? `, quantique ${pourCent(e.vol.quantumCarburant)}` : ''}.`;
    case 'saut': {
      const q = e.quantum;
      if (q?.etat !== 'voyage') return 'On n\'est pas en saut.';
      if (!q.etaS || q.etaS <= 0) return INCONNU;
      return long && q.destination ? `${propre(q.destination)} dans ${duree(q.etaS)}.` : `${majuscule(duree(q.etaS))}.`;
    }
    case 'lieu': {
      if (!e.lieu?.chemin.length || e.lieu.source !== 'telemetrie') return INCONNU;
      const c = e.lieu.chemin.map(propre);
      return `${long ? c.slice(-3).reverse().join(', ') : c.at(-1)}.${long && e.lieu.armistice ? ' Zone d\'armistice.' : ''}`;
    }
    case 'solde': return e.solde ? `Tu as ${montant(e.solde.aUEC)} crédits.` : INCONNU;
    case 'sante': {
      const x = e.pied;
      if (!x || x.sante == null) return INCONNU;
      const d = [`santé ${pourCent(x.sante)}`];
      if (x.oxygene != null && (long || x.oxygene < 0.9)) d.push(`oxygène ${pourCent(x.oxygene)}${(e.autonomie?.oxygeneS ?? 0) >= 5 ? `, environ ${duree(e.autonomie!.oxygeneS!)}` : ''}`);
      if (x.soif != null && x.soif < 0.4) d.push('pense à boire');
      if (x.faim != null && x.faim < 0.4) d.push('pense à manger');
      return `${majuscule(d.join(', '))}.`;
    }
  }
  return INCONNU;
}
