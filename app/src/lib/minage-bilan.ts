// Le résultat du calculateur de casse, prêt à lire : les mots du verdict (écran Minage) et le résumé
// partagé avec le téléphone. Le calcul reste sur le PC, où sont l'équipement et la lecture du scan.
import { calculer, vaisseauDepuisNom, type Verdict } from '@copilote/minage';
import { equipement, minage, paquet } from './minage.svelte';

export const VERDICTS: Record<Verdict, readonly [string, string]> = {
  vide: ['Scanne une roche', 'Tape la masse et la résistance du panneau de scan.'],
  cassable: ['Cassable', ''],
  juste: ['Tout juste', 'Presque à fond : vise le haut de la zone verte.'],
  trop_fort: ['Trop puissant', 'Même au minimum, ça déborde : tire par petites rafales.'],
  a_plusieurs: ['À plusieurs lasers', 'Tous les lasers ensemble, au même réglage.'],
  impossible: ['Impossible', 'Pas assez de puissance : laisse-la, ou viens à plusieurs.'],
};

export interface BilanRoche {
  verdict: Verdict;
  titre: string;
  conseil: string;
  /** Part de la puissance à mettre (1 = 100 %) ; au-delà de 1, ce qu'il faudrait. */
  gaz: number | null;
  masse: number;
  resistance: number;
  instabilite: number;
  lasers: { nom: string; gaz: number; choisi: boolean }[];
  vaisseau: string;
  /** Le PC lit le panneau de scan à l'écran. */
  lectureAuto: boolean;
}

export function bilanRoche(nomVaisseau: string | null | undefined): BilanRoche {
  const id = minage.vaisseau || vaisseauDepuisNom(paquet, nomVaisseau) || 'misc_prospector';
  const r = calculer(paquet, equipement(id), { masse: minage.masse, resistance: minage.resistance }, minage.gadget || null);
  const gadget = r.verdict === 'impossible' ? paquet.gadgets.find((g) => g.id === r.gadgetConseille)?.nom : null;
  return {
    verdict: r.verdict,
    titre: VERDICTS[r.verdict][0],
    conseil: gadget ? `Avec un ${gadget}, ça passe.` : VERDICTS[r.verdict][1],
    gaz: r.verdict === 'vide' || r.gaz == null || !isFinite(r.gaz) ? null : r.gaz,
    masse: minage.masse, resistance: minage.resistance, instabilite: minage.instabilite,
    lasers: r.verdict === 'vide' ? [] : r.tetes.map((t) => ({ nom: t.laser.nom?.replace(' Mining Laser', '') ?? t.laser.id, gaz: isFinite(t.gaz) ? t.gaz : 99, choisi: r.choisies.includes(t.index) })),
    vaisseau: paquet.vaisseaux.find((v) => v.id === id)?.nom ?? '',
    lectureAuto: minage.lectureAuto,
  };
}
