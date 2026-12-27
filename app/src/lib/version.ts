// Quelle version tourne, et d'où elle vient. Sans effet : les libellés se testent seuls.
// La « construction » est écrite dans l'app au moment où elle est compilée (vite.config.ts) :
// une version publiée, un installeur d'essai numéroté, ou une compilation faite à la main.

export type Canal = 'publiee' | 'essai' | 'local';

export interface Construction {
  canal: Canal;
  /** Numéro de l'installeur d'essai (celui de la préversion sur GitHub). */
  numero: number | null;
  /** Début de l'identifiant du commit compilé. */
  commit: string | null;
  /** Date de compilation, ISO. */
  date: string | null;
}

export type EtatMaj =
  | { genre: 'inconnu' }
  | { genre: 'verification' }
  | { genre: 'a_jour'; vuLe: number }
  | { genre: 'disponible'; version: string }
  | { genre: 'injoignable' };

/** Lit ce que la compilation a écrit ; tout ce qui manque ou étonne donne une construction locale. */
export function lireConstruction(brut: unknown): Construction {
  const b = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const canal: Canal = b.canal === 'publiee' || b.canal === 'essai' ? b.canal : 'local';
  const numero = Number(b.numero);
  const commit = typeof b.commit === 'string' && /^[0-9a-f]{7,40}$/i.test(b.commit) ? b.commit.slice(0, 7) : null;
  const date = typeof b.date === 'string' && !Number.isNaN(Date.parse(b.date)) ? b.date : null;
  return { canal, numero: Number.isInteger(numero) && numero > 0 ? numero : null, commit, date };
}

/** Les versions d'avant la 0.13.0 n'ont pas l'interrupteur Publique / Test : y aller est un aller simple.
 *  Elles ne connaissent pas non plus `preferences.json` (voir memoire.ts). */
export function sansInterrupteur(numero: string): boolean {
  const [majeur, mineur] = numero.split('.').map(Number);
  return majeur === 0 && mineur < 13;
}

/** « 0.13.0-essai.310 » se lit « 0.13.0, essai 310 » ; un numéro public reste tel quel. */
export function nomVersion(version: string): string {
  const [base, essai] = version.split('-essai.');
  return essai ? `${base}, essai ${essai}` : version;
}

/** « Version publiée », « Version d'essai n° 149 », « Compilée à la main ». */
export function nomCanal(c: Construction): string {
  if (c.canal === 'publiee') return 'Version publiée';
  if (c.canal === 'essai') return c.numero ? `Version d'essai n° ${c.numero}` : "Version d'essai";
  return 'Compilée à la main';
}

export interface Resume {
  /** « v0.11.1 » */
  numero: string;
  /** Le mot sous le numéro dans le menu : ce qu'il faut savoir d'un coup d'œil. */
  mot: string;
  ton: 'ok' | 'accent' | 'attention' | 'neutre';
  /** La phrase entière, pour l'infobulle et les lecteurs d'écran. */
  phrase: string;
}

/** Ce que le menu montre en permanence. Une mise à jour disponible passe avant tout le reste. */
export function resumer(version: string, c: Construction, etat: EtatMaj): Resume {
  // Le numéro d'essai se lit déjà dans le mot, juste dessous.
  const base = version.split('-')[0];
  const numero = base ? `v${base}` : 'v ?';
  const nom = `Copilote SC ${base || '?'}, ${nomCanal(c).toLowerCase()}`;
  if (etat.genre === 'disponible') return { numero, mot: 'mise à jour', ton: 'accent', phrase: `${nom}. La version ${nomVersion(etat.version)} est disponible.` };
  if (c.canal === 'essai') return { numero, mot: c.numero ? `essai ${c.numero}` : 'essai', ton: 'attention', phrase: `${nom}.` };
  if (c.canal === 'local') return { numero, mot: 'locale', ton: 'neutre', phrase: `${nom}.` };
  if (etat.genre === 'a_jour') return { numero, mot: 'à jour', ton: 'ok', phrase: `${nom}, à jour.` };
  return { numero, mot: '', ton: 'neutre', phrase: `${nom}.` };
}

/** La phrase d'état de l'écran Paramètres. */
export function phraseMaj(c: Construction, etat: EtatMaj): string {
  switch (etat.genre) {
    case 'verification': return "Recherche d'une nouvelle version…";
    case 'disponible': return `La version ${nomVersion(etat.version)} est disponible.`;
    case 'injoignable': return 'Vérification impossible : pas de réponse de GitHub. Ton PC est peut-être hors ligne.';
    case 'a_jour':
      return c.canal === 'publiee' ? 'Tu as la dernière version publiée.' : "Aucune version plus récente que celle-ci.";
    default: return 'Pas encore vérifié.';
  }
}
