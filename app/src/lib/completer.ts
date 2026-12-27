/** Des réglages gardés par une version plus ancienne, complétés par ceux d'origine, groupe par groupe : un
 *  nouveau réglage dans un groupe connu prend sa valeur d'origine, et les choix du joueur restent. */
export function completer<T extends object>(origine: T, garde: unknown): T {
  const r = structuredClone(origine) as Record<string, unknown>;
  if (!garde || typeof garde !== 'object') return r as T;
  const objet = (x: unknown): x is object => !!x && typeof x === 'object' && !Array.isArray(x);
  for (const [c, v] of Object.entries(garde)) r[c] = objet(v) && objet(r[c]) ? { ...(r[c] as object), ...v } : v;
  return r as T;
}
