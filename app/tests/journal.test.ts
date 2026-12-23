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
  it('tait les identifiants', () => {
    expect(detailJournal({ genre: 'contrat_accepte', donnees: { mission_id: '00000000-0000-4000-8000-0000000000a1', titre: 'Cease and Desist' } })).toBe('Cease and Desist');
    expect(detailJournal({ genre: 'mission_suivie', donnees: { titre: null } })).toBe('Plus aucune mission suivie');
  });
  it("nomme l'action envoyée comme le menu Actions", () => {
    expect(detailJournal({ genre: 'action_envoyee', donnees: { action: 'toggle_flashlight', statut: 'ok' } })).toBe('Lampe torche (ON/OFF)');
    expect(detailJournal({ genre: 'action_envoyee', donnees: { action: 'v_lights', statut: 'carte_inactive' } })).toBe('Phares (ON/OFF), carte inactive');
  });
});
