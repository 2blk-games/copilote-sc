// Par où le panneau parle au PC. Deux chemins, le même contrat :
// - la page publique du projet ouvre une liaison directe et la dépose dans `__copiloteCanal`
//   (site/telephone/accueil.js) : c'est le chemin normal, sans avertissement du navigateur ;
// - la page servie par le PC lui-même (certificat à accepter) passe par HTTPS et des événements SSE.
export interface Canal {
  jumele(): Promise<boolean>;
  /** Lève `{ refus }` quand le PC dit non, autre chose quand il ne répond pas. */
  commande(nom: string, args: unknown): Promise<unknown>;
  /** Suit l'état du PC jusqu'à `coupe`. Rend de quoi arrêter. */
  suivre(recu: (nom: string, donnees: unknown) => void, coupe: () => void): () => void;
  relancer(): void;
}

const EVENEMENTS = ['etat-direct', 'carnet', 'infos', 'battement', 'retire'];

export function joindre(chemin: string, corps?: unknown): Promise<Response> {
  return fetch(chemin, {
    method: corps === undefined ? 'GET' : 'POST',
    headers: corps === undefined ? {} : { 'content-type': 'application/json' },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    signal: AbortSignal.timeout(6_000),
    cache: 'no-store',
  });
}

const parHttps: Canal = {
  jumele: async () => (await (await joindre('/api/session')).json()).jumele,
  async commande(nom, args) {
    const r = await joindre(`/api/commande/${encodeURIComponent(nom)}`, args);
    const v = await r.json().catch(() => null);
    if (!r.ok) throw { refus: v?.erreur ?? 'Refusé par le PC' };
    return v;
  },
  suivre(recu, coupe) {
    const f = new EventSource('/api/flux');
    f.onerror = () => { f.close(); coupe(); };
    for (const nom of EVENEMENTS) f.addEventListener(nom, (e) => recu(nom, JSON.parse((e as MessageEvent<string>).data)));
    return () => f.close();
  },
  relancer: () => location.reload(),
};

export const directe = (globalThis as { __copiloteCanal?: Canal }).__copiloteCanal;
export const canal: Canal = directe ?? parHttps;
