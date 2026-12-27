import { describe, expect, it } from 'vitest';
import { COMMANDES, commandeVocale, lireReglages, reconnaitre, ressemblance, sons, vocabulaire } from '../src/index';
import releve from './fixtures/entendu.json';

const TOUT = Object.fromEntries(COMMANDES.map((c) => [c.id, true]));
const mots = vocabulaire(TOUT);

describe('comprendre une phrase', () => {
  it('chaque phrase écrite lance sa propre commande, même en mode strict', () => {
    for (const c of COMMANDES) for (const p of c.phrases) expect(reconnaitre(p, mots, 'stricte').commande?.id, p).toBe(c.id);
  });

  it('sur des voix d\'essai, ne se trompe jamais de commande et comprend presque tout', () => {
    const compte = { normal: { bon: 0, total: 0 }, fort: { bon: 0, total: 0 } };
    for (const [dit, entendu, bruit] of releve.lignes) {
      const attendu = reconnaitre(dit, mots).commande!.id, lu = reconnaitre(entendu, mots).commande?.id;
      if (lu) expect(lu, `${dit} → ${entendu}`).toBe(attendu);
      const c = compte[bruit as 'normal' | 'fort'];
      c.total++;
      if (lu) c.bon++;
    }
    expect(compte.normal.bon / compte.normal.total).toBeGreaterThan(0.85);
    expect(compte.fort.bon / compte.fort.total).toBeGreaterThan(0.7);
  });

  it('laisse passer ce qui n\'est pas une commande', () => {
    for (const p of ['je vais prendre un café', 'salut tout le monde', 'il y a un pirate derrière nous', 'éjecte-toi', 'autodestruction', 'largue la cargaison', 'tire un missile', 'sortie d\'urgence', 'rentre à la maison', 'coupe la musique', 'tire', 'non', 'c\'est bon', 'attention à gauche', 'priorité aux armes', 'vends la cargaison']) {
      expect(reconnaitre(p, mots).commande, p).toBeNull();
    }
  });

  it('refuse le silence et les bouts de mots', () => {
    for (const p of ['', ' ', '...', 'euh', 's\'il te plaît']) expect(reconnaitre(p, mots).raison).toBe('vide');
  });

  it('hésite plutôt que de choisir entre deux contraires', () => {
    expect(reconnaitre('débrouille les portes', mots).raison).toBe('hesitation');
  });

  it('une commande coupée est reconnue mais ne part pas, et sa voisine non plus', () => {
    const l = reconnaitre('coupe les moteurs', vocabulaire());
    expect(l.raison).toBe('coupee');
    expect(l.proches[0].id).toBe('moteurs_couper');
    expect(reconnaitre('sors le train', vocabulaire({ train_sortir: false })).raison).toBe('coupee');
  });

  it('accepte les phrases du joueur', () => {
    const v = vocabulaire({}, { train_sortir: ['pattes dehors'] });
    expect(reconnaitre('Pattes dehors !', v).commande?.id).toBe('train_sortir');
  });

  it('ignore la politesse et le nom du Copilote', () => {
    expect(reconnaitre('Copilote, sors le train s\'il te plaît.', mots).commande?.id).toBe('train_sortir');
  });
});

describe('sons', () => {
  it('rapproche les façons d\'écrire la même chose', () => {
    expect(sons('allumé')).toBe(sons('allumer'));
    expect(sons('sors le train')).toBe(sons('sort le train'));
    expect(ressemblance(sons('ferme'), sons('ferme'))).toBe(1);
    expect(ressemblance('', 'a')).toBe(0);
  });
});

describe('commandes', () => {
  it('ce qui est risqué est coupé d\'origine', () => {
    expect(COMMANDES.filter((c) => c.risque).map((c) => c.id).sort()).toEqual(['casque', 'energie_couper', 'moteurs_couper']);
  });
  it('identifiants uniques', () => {
    expect(new Set(COMMANDES.map((c) => c.id)).size).toBe(COMMANDES.length);
    expect(commandeVocale('train_sortir')?.fait).toBe('Train sorti.');
  });
});

describe('réglages', () => {
  it('tout est coupé d\'origine et un réglage incomplet est complété', () => {
    const r = lireReglages(null);
    expect([r.active, r.commandes.actives]).toEqual([false, false]);
    expect(lireReglages({ active: true, commandes: { actives: true } }).commandes.certitude).toBe('normale');
  });
  it('ne partage rien avec les réglages d\'origine', () => {
    const r = lireReglages(null);
    r.commandes.choix.lampe = false;
    expect(lireReglages(null).commandes.choix).toEqual({});
  });
});
