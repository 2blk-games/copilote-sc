// Ce que la fenêtre HUD montre de l'écoute, et qu'un souci vient d'être noté. Elle est à part : le stockage local fait passer le mot.
const CLE = 'copilote.voix.hud';

export interface MotVoix { sorte: 'ecoute' | 'compris' | 'refus' | 'souci'; texte?: string; t: number }

export function direAuHud(sorte: MotVoix['sorte'] | null, texte?: string) {
  if (sorte) localStorage.setItem(CLE, JSON.stringify({ sorte, texte, t: Date.now() } satisfies MotVoix));
  else localStorage.removeItem(CLE);
}

export function suivreMotVoix(recu: (m: MotVoix | null) => void) {
  const lire = (v: string | null) => { try { recu(v ? JSON.parse(v) : null); } catch { recu(null); } };
  const f = (e: StorageEvent) => { if (e.key === CLE) lire(e.newValue); };
  window.addEventListener('storage', f);
  return () => window.removeEventListener('storage', f);
}

/** La ligne du HUD. Un mot ancien (app fermée en pleine écoute) ne reste pas. */
export function ligneVoix(m: MotVoix | null, maintenant: number): { cle: string; texte: string } | null {
  if (!m || maintenant - m.t > (m.sorte === 'ecoute' ? 14_000 : 3500)) return null;
  if (m.sorte === 'ecoute') return { cle: 'Micro', texte: 'je t\'écoute' };
  if (m.sorte === 'souci') return { cle: 'Souci', texte: 'noté, à raconter plus tard' };
  return { cle: m.sorte === 'compris' ? 'Compris' : 'Pas compris', texte: m.texte ?? '' };
}
