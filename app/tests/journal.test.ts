import { describe, expect, it } from 'vitest';
import { detailJournal, genreJournal, sourceJournal } from '../src/lib/journal';

describe('journal en français', () => {
  it('nomme les genres connus et rend lisible un genre inconnu', () => {
    expect(genreJournal('objectif_termine')).toEqual({ nom: 'Objectif rempli', ton: 'ok' });
    expect(genreJournal('nouveau_genre').nom).toBe('Nouveau genre');
    expect(sourceJournal('telemetrie')).toBe('Télémétrie');
  });
  it('écrit les montants et les lieux', () => {
    expect(detailJournal({ genre: 'solde', donnees: { aUEC: 1284500, ecart: 34500 } })).toBe('+34\u202f500 aUEC');
    expect(detailJournal({ genre: 'lieu', donnees: { chemin: ['Stanton', 'Hurston', 'Lorville'] } })).toBe('Lorville, Hurston, Stanton');
    expect(detailJournal({ genre: 'achat_marchandise', donnees: { boutique: 'TDD_Area18', total: 31500, guid: 'x', quantite_scu: 96 } })).toBe('96 SCU, 31\u202f500 aUEC, TDD Area18');
  });
  it('raconte un posé', () => {
    expect(detailJournal({ genre: 'pose', donnees: { vaisseau: 'RSI Hermes', classe: 'RSI_Hermes', lieu: 'Lorville', rebonds: 0, descente_ms: 1.2, derive_ms: 0.4, coque_perdue: 0, repos_m: 4.5 } })).toBe('en douceur, 1,2 m/s, RSI Hermes, Lorville');
  });
  it('tait les identifiants', () => {
    expect(detailJournal({ genre: 'contrat_accepte', donnees: { mission_id: '00000000-0000-4000-8000-0000000000a1', titre: 'Cease and Desist' } })).toBe('Cease and Desist');
    expect(detailJournal({ genre: 'mission_suivie', donnees: { titre: null } })).toBe('Plus aucune mission suivie');
  });
  it("nomme l'action envoyée comme le menu Actions", () => {
    expect(detailJournal({ genre: 'action_envoyee', donnees: { action: 'toggle_flashlight', statut: 'ok' } })).toBe('Lampe torche (ON/OFF)');
    expect(detailJournal({ genre: 'action_envoyee', donnees: { action: 'v_lights', statut: 'carte_inactive' } })).toBe('Phares (ON/OFF), carte inactive');
  });
  it('dit quand une action reçue par le jeu n\'a rien changé, seulement si le jeu transmet cet état', () => {
    const detail = (action: string, change: object) => detailJournal({ genre: 'action_envoyee', donnees: { action, statut: 'ok', change } });
    expect(detail('v_lights', {})).toBe('Phares (ON/OFF), aucun changement vu');
    expect(detail('v_lights', { feux: true })).toBe('Phares (ON/OFF)');
    expect(detail('v_vtol_toggle', {})).not.toContain('aucun changement');
    expect(detail('mobiglas', {})).not.toContain('aucun changement');
  });
  it('écrit un achat avec le nom de l\'article et un saut avec son trajet', () => {
    const achat = { genre: 'achat_boutique', donnees: { boutique: 'SCShop_JuiceBar_Food_RestStop', objet: '0794', article: 'Drink_bottle_smoothie_01_a', prix: 7, quantite: 2 } };
    expect(detailJournal(achat)).toBe('2 × Drink bottle smoothie 01 a, 7 aUEC');
    expect(detailJournal(achat, () => 'Smoothie aux fruits rouges')).toBe('2 × Smoothie aux fruits rouges, 7 aUEC');
    expect(detailJournal({ genre: 'saut_quantique', donnees: { vaisseau: 'DRAK_Clipper', depart: 'New Babbage', destination: 'MIC-L1', duree_s: 29, part_du_plein: 0.04 } })).toBe('New Babbage vers MIC-L1, 29 s, 4 % du plein');
    expect(detailJournal({ genre: 'saut_quantique', donnees: { depart: null, destination: null, duree_s: 29, part_du_plein: null } })).toBe('29 s');
  });
  it('dit la partie blessée et sa gravité', () => {
    expect(detailJournal({ genre: 'blessure', donnees: { partie: 'bras_gauche', gravite: 2 } })).toBe('Bras gauche, modérée');
    expect(detailJournal({ genre: 'blessure', donnees: { partie: 'torse', gravite: 0 } })).toBe('Torse, guérie');
    expect(detailJournal({ genre: 'soin_lit', donnees: { parties: ['tete', 'torse'] } })).toBe('Tête, Torse');
  });
});
