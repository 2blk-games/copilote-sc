import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ etatCommandes: vi.fn(), ecrireProfilCommandes: vi.fn() }));
vi.mock('../src/lib/api', () => ({ api }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const { ecran } = await import('../src/commandes/etat.svelte');
const fixture = (nom: string) => readFileSync(new URL(`../../packages/commandes/tests/fixtures/${nom}`, import.meta.url), 'utf8');

describe('écran Commandes', () => {
  beforeEach(() => { ecran.modifs = []; api.ecrireProfilCommandes.mockClear(); });

  it('dit pourquoi il n\'écrit pas quand les commandes du jeu ne sont pas lues', async () => {
    api.etatCommandes.mockResolvedValue({ erreur: null, actuel: null, profils: [], gremlin: null });
    await ecran.charger();
    ecran.lier('seat_general', 'v_eject', 'js1_button1');
    await ecran.ecrire('essai');
    expect(ecran.erreurEcriture).toContain('Commandes du jeu non lues');
    expect(api.ecrireProfilCommandes).not.toHaveBeenCalled();
    expect(ecran.modifs).toHaveLength(1);
  });
  it('affiche les boutons avec « Use Heuristic » et deux profils du même nom', async () => {
    const xml = fixture('profil.xml');
    api.etatCommandes.mockResolvedValue({
      erreur: null, actuel: { nom: 'actionmaps', xml: fixture('actionmaps.xml') }, profils: [{ nom: 'layout_b', xml }, { nom: 'layout_a', xml }],
      gremlin: { nom: 'g', xml: fixture('gremlin.xml').replace('<startup-mode>SCM Mode<', '<startup-mode>Use Heuristic<') },
    });
    await ecran.charger();
    expect(ecran.erreurs).toEqual([]);
    expect(ecran.erreurEcriture).toBeNull();
    expect(ecran.mode).toBe('SCM Mode');
    expect(ecran.profils.map((p) => p.nom)).toEqual(['REFERENCE']);
  });
});
