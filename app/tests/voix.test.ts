// La voix : ce qui décide d'envoyer une action, et ce qui se répond. Sans micro ni jeu.
import { describe, expect, it, vi } from 'vitest';
import type { EtatDirect } from '@copilote/domaine';
import { COMMANDES, commandeVocale, lireReglages, vocabulaire } from '@copilote/voix';
import paquet from '../../donnees/patchs/5.0.0/voix.json';
import actions from '../../donnees/patchs/5.0.0/actions-telemetrie.json';
import type { StatutAction } from '../src/lib/api';
import { comprendre, executer, PATIENCE_MS, PHRASES_FIXES, reponse, reprendreAnciens } from '../src/lib/voix-execution';
import { ligneVoix } from '../src/lib/voix-hud';

const regles = lireReglages(null).commandes;
const mots = vocabulaire();
const etat = (train: string) => ({ contexte: 'pilote', menuOuvert: false, vol: { train } }) as unknown as EtatDirect;
const sortir = commandeVocale('train_sortir')!;

describe('voix.json', () => {
  it('chaque commande de jeu a une action que le jeu connaît, et rien de plus', () => {
    const connues = new Set(actions.actions.map((a) => a.id));
    const attendues = COMMANDES.filter((c) => c.genre === 'jeu').map((c) => c.id).sort();
    expect(Object.keys(paquet.commandes).sort()).toEqual(attendues);
    for (const [id, a] of Object.entries(paquet.commandes)) expect(connues.has(a), `${id} : ${a}`).toBe(true);
  });
});

describe('du texte à la commande', () => {
  it('comprend, refuse, et ne dit rien d\'un bouton effleuré', () => {
    expect(comprendre({ texte: 'Sort le train.', confiance: 0.95 }, mots, regles)).toMatchObject({ sorte: 'commande', commande: { id: 'train_sortir' } });
    expect(comprendre({ texte: 'Il fait beau.', confiance: 0.95 }, mots, regles)).toMatchObject({ sorte: 'refus', dire: 'Pas compris.' });
    expect(comprendre({ texte: 'Coupe les moteurs.', confiance: 0.95 }, mots, regles)).toMatchObject({ sorte: 'refus', dire: 'Cette commande est coupée.' });
    expect(comprendre({ texte: '', raison: 'court' }, mots, regles)).toEqual({ sorte: 'rien' });
    expect(comprendre({ texte: '', raison: 'muet' }, mots, regles)).toMatchObject({ sorte: 'refus' });
    expect(comprendre({ texte: '', raison: 'panne', cause: 'refuse' }, mots, regles)).toMatchObject({ dire: 'Windows me refuse le micro.' });
    expect(comprendre({ texte: '', raison: 'panne', cause: 'inconnue' }, mots, regles)).toMatchObject({ dire: 'Le micro s\'est arrêté.' });
    expect(comprendre({ texte: '', raison: 'faible' }, mots, regles)).toMatchObject({ dire: 'Je t\'entends à peine.' });
    expect(comprendre({ texte: '', raison: 'pas_ouvert' }, mots, regles)).toMatchObject({ sorte: 'refus' });
  });
  it('un texte dont le modèle doute ne lance rien', () => {
    expect(comprendre({ texte: 'Sort le train.', confiance: 0.2 }, mots, regles).sorte).toBe('refus');
    expect(comprendre({ texte: 'Sort le train.', confiance: 0.2 }, mots, { ...regles, certitude: 'souple' }).sorte).toBe('commande');
  });
  it('toute phrase de refus est fabriquée d\'avance', () => {
    for (const x of [{ texte: '', raison: 'muet' as const }, { texte: '', raison: 'pas_pret' as const }, { texte: '' }, { texte: 'Il fait beau.' }, { texte: 'Coupe les moteurs.' }, { texte: 'Débrouille les portes.' }]) {
      const c = comprendre(x, mots, regles);
      expect(c.sorte === 'refus' && PHRASES_FIXES.includes(c.dire), JSON.stringify(x)).toBe(true);
    }
  });
});

describe('envoyer une action', () => {
  const jouer = (depart: string, effetApres: number | null, statut: StatutAction = 'ok', verifier = true) => {
    let t = 0;
    const envoyer = vi.fn(async () => statut);
    return { envoyer, fin: executer(sortir, { etat: () => etat(effetApres !== null && t >= effetApres ? 'sorti' : depart), envoyer, attendre: async (ms) => { t += ms; } }, verifier) };
  };
  it('n\'envoie qu\'une fois, puis attend l\'effet', async () => {
    const j = jouer('rentre', 3000);
    expect(await j.fin).toBe('faite');
    expect(j.envoyer).toHaveBeenCalledTimes(1);
  });
  it('n\'envoie rien si c\'est déjà fait', async () => {
    const j = jouer('sorti', null);
    expect(await j.fin).toBe('deja');
    expect(j.envoyer).not.toHaveBeenCalled();
  });
  it('dit quand le vaisseau ne réagit pas', async () => {
    expect(await jouer('rentre', PATIENCE_MS + 1000).fin).toBe('sans_effet');
  });
  it('ne renvoie jamais une action refusée', async () => {
    for (const [statut, suite] of [['carte_inactive', 'indisponible'], ['echec', 'refusee'], ['trop_rapide', 'refusee']] as const) {
      const j = jouer('rentre', null, statut);
      expect(await j.fin).toBe(suite);
      expect(j.envoyer).toHaveBeenCalledTimes(1);
    }
  });
  it('rien ne part hors du jeu', async () => {
    const envoyer = vi.fn(async () => 'ok' as const);
    expect(await executer(sortir, { etat: () => ({ contexte: null, menuOuvert: false }) as unknown as EtatDirect, envoyer, attendre: async () => {} }, true)).toBe('pas_en_jeu');
    expect(envoyer).not.toHaveBeenCalled();
  });
});

describe('répondre', () => {
  it('suit le choix du joueur', () => {
    expect(reponse(sortir, 'faite', 'verifiee')).toEqual({ dire: 'Train sorti.' });
    // Le vaisseau annonce déjà son train : un petit son suffit, mais un échec se dit.
    expect(reponse(sortir, 'faite', 'verifiee', true)).toEqual({ bip: 'compris' });
    expect(reponse(sortir, 'sans_effet', 'verifiee', true)).toEqual({ dire: 'Pas de réaction du vaisseau.' });
    expect(reponse(sortir, 'envoyee', 'verifiee')).toEqual({ bip: 'compris' });
    expect(reponse(sortir, 'envoyee', 'courte')).toEqual({ dire: 'Reçu.' });
    expect(reponse(sortir, 'sans_effet', 'bip')).toEqual({ bip: 'refus' });
    expect(reponse(sortir, 'sans_effet', 'aucune')).toEqual({});
  });
});

describe('reprise des anciens réglages', () => {
  it('garde le volume et les alertes coupées, et reste aussi peu bavard', () => {
    const r = reprendreAnciens({ voix: true, voixCoupees: ['coque'], volume: 0.4 });
    expect([r.active, r.niveau, r.volume, r.choix.coque, r.commandes.actives]).toEqual([true, 'discret', 0.4, false, false]);
    expect(reprendreAnciens({}).active).toBe(false);
  });
});

describe('HUD', () => {
  it('montre l\'écoute, puis ce qui est compris, un instant', () => {
    expect(ligneVoix({ sorte: 'ecoute', t: 0 }, 1000)?.cle).toBe('Micro');
    expect(ligneVoix({ sorte: 'ecoute', t: 0 }, 60_000)).toBeNull();
    expect(ligneVoix({ sorte: 'compris', texte: 'Sortir le train', t: 0 }, 1000)).toEqual({ cle: 'Compris', texte: 'Sortir le train' });
    expect(ligneVoix({ sorte: 'compris', texte: 'x', t: 0 }, 5000)).toBeNull();
  });
});
