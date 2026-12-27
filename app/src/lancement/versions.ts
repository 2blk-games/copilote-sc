// Joystick Gremlin et HidHide sont-ils à jour, et est-ce le moment d'en changer (ADR 0038) ?
// Rien n'est lu sur le PC ni sur Internet ici : tout se teste.
import connues from '../../../donnees/outils-joystick.json';
import type { Publication } from '../lib/api';

export type OutilSuivi = 'gremlin' | 'hidhide';
export const OUTILS_SUIVIS: Record<OutilSuivi, { nom: string; page: string; notes: string; versions: { version: string; apporte: string[]; attention?: string }[] }> = connues;

/** « Release_16.2 », « v1.5.230.0 », « 16.2.0 » → des nombres. null si ce n'est pas un numéro (« Nightly »). */
export function numeros(version: string | null | undefined): number[] | null {
  const m = /^(?:release[_ ]?|v|r)?(\d+(?:\.\d+)*)$/i.exec(version?.trim() ?? '');
  return m ? m[1].split('.').map(Number) : null;
}
export function comparer(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
/** « 16.2.0 » se lit « 16.2 » : les zéros de la fin n'apprennent rien. */
export const lisible = (n: number[]) => n.join('.').replace(/(\.0)+$/, '');

const JOUR_MS = 86_400_000;
/** Une version toute neuve attend un peu : la 16.1 de Gremlin a cassé les actions à la suite, réparé neuf jours après. */
const RECUL_JOURS = 10;

export interface AvisVersion {
  /** `recente` : une plus récente existe, sortie depuis peu ; `nouvelle` : elle existe et a eu le temps de faire ses preuves. */
  etat: 'a_jour' | 'nouvelle' | 'recente' | 'installee_inconnue' | 'non_verifie';
  installee: string | null;
  derniere: string | null;
  phrase: string;
  apporte: string[];
  attention: string[];
}

export function avisVersion(outil: OutilSuivi, installee: string | null | undefined, publiee: Publication | undefined, maintenant: number): AvisVersion {
  const i = numeros(installee), d = numeros(publiee?.etiquette);
  const base = { installee: i && lisible(i), derniere: d && lisible(d), apporte: [] as string[], attention: [] as string[] };
  if (!d) return { ...base, etat: 'non_verifie', phrase: 'Dernière version pas encore vérifiée.' };
  if (!i) return { ...base, etat: 'installee_inconnue', phrase: `Version installée illisible. La dernière est la ${base.derniere}.` };
  if (comparer(i, d) >= 0) return { ...base, etat: 'a_jour', phrase: 'À jour.' };
  const manquees = OUTILS_SUIVIS[outil].versions.filter((v) => { const n = numeros(v.version)!; return comparer(n, i) > 0 && comparer(n, d) <= 0; });
  const connue = manquees.some((v) => comparer(numeros(v.version)!, d) === 0);
  const jours = Math.floor((maintenant - Date.parse(publiee!.publieeLe)) / JOUR_MS);
  const suite = { ...base, apporte: manquees.flatMap((v) => v.apporte), attention: manquees.flatMap((v) => v.attention ?? []) };
  if (jours < RECUL_JOURS) return { ...suite, etat: 'recente', phrase: `La ${base.derniere} vient de sortir. Rien ne presse : laisse-lui quelques jours, le temps que ses défauts se voient.` };
  return { ...suite, etat: 'nouvelle', phrase: connue ? `La ${base.derniere} vaut le coup, un jour où tu ne joues pas.` : `La ${base.derniere} est sortie. Le Copilote ne la connaît pas encore : lis ce qu'elle change avant de l'installer.` };
}
