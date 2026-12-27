import { beforeEach, describe, expect, it, vi } from 'vitest';

// L'interrupteur Publique / Test, sans Tauri : ce qui se télécharge, et ce que devient le choix si ça rate.
const faux = vi.hoisted(() => ({
  reponses: {} as Record<string, unknown>, appels: [] as string[], echec: false,
  reglages: { versionsTest: true as boolean | null }, drapeaux: [] as string[],
}));
vi.mock('@tauri-apps/api/app', () => ({ getVersion: async () => '0.13.0' }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: async (c: string, a?: { essais?: boolean }) => {
  faux.appels.push(a && 'essais' in a ? `${c}:${a.essais}` : c);
  const r = faux.reponses[c];
  if (r instanceof Error) throw r;
  return r ? { rid: 1, currentVersion: '0.0.0', version: r } : null;
} }));
vi.mock('@tauri-apps/plugin-updater', () => ({ Update: class {
  version: string;
  constructor(m: { version: string }) { this.version = m.version; }
  async downloadAndInstall() { faux.appels.push(`installe:${this.version}`); if (faux.echec) throw new Error('réseau'); }
} }));
vi.mock('@tauri-apps/plugin-process', () => ({ relaunch: async () => { faux.appels.push('relance'); } }));
vi.mock('../src/lib/reglages.svelte', () => ({ reglages: faux.reglages, enregistrer: () => {} }));
vi.mock('../src/lib/memoire', () => ({
  memoireEcrite: async () => { faux.appels.push('réglages écrits'); },
  partirSansFichier: () => faux.drapeaux.push('parti'), resterAvecFichier: () => faux.drapeaux.push('resté'),
}));

const { changerCanal, confirmerPublique, verifierMaj, version } = await import('../src/lib/version.svelte');

describe('l\'interrupteur Publique / Test', () => {
  beforeEach(() => {
    Object.assign(faux, { reponses: {}, appels: [], echec: false, drapeaux: [] });
    Object.assign(version, { etat: { genre: 'inconnu' }, installation: null, aConfirmer: null, bulleFermee: false });
  });
  it('télécharge et installe la version de test d\'un seul geste', async () => {
    faux.reglages.versionsTest = false;
    faux.reponses.version_chercher = '0.14.0-essai.400';
    await changerCanal(true);
    expect(faux.appels).toEqual(['version_chercher:true', 'réglages écrits', 'installe:0.14.0-essai.400', 'relance']);
    expect(faux.reglages.versionsTest).toBe(true);
  });
  it('revient en public d\'un seul geste', async () => {
    faux.reglages.versionsTest = true;
    faux.reponses.version_publique = '0.13.0';
    await changerCanal(false);
    expect(faux.appels).toContain('installe:0.13.0');
    expect(faux.reglages.versionsTest).toBe(false);
  });
  it('suit les essais même quand aucun n\'est plus récent', async () => {
    faux.reglages.versionsTest = false;
    await changerCanal(true);
    expect(faux.appels).toEqual(['version_chercher:true']);
    expect(faux.reglages.versionsTest).toBe(true);
    expect(version.etat.genre).toBe('a_jour');
  });
  it('remet le choix d\'avant si GitHub ne répond pas ou si l\'installation rate', async () => {
    faux.reglages.versionsTest = false;
    faux.reponses.version_chercher = new Error('hors ligne');
    await changerCanal(true);
    expect(faux.reglages.versionsTest).toBe(false);
    faux.reponses.version_chercher = '0.14.0-essai.400';
    faux.echec = true;
    await changerCanal(true);
    expect(faux.reglages.versionsTest).toBe(false);
    expect(version.installation?.echec).toBe(true);
    // Un échec ne bloque pas l'essai suivant.
    faux.echec = false;
    await changerCanal(true);
    expect(faux.reglages.versionsTest).toBe(true);
  });
  it('demande avant d\'aller sur une version qui n\'a pas l\'interrupteur', async () => {
    faux.reglages.versionsTest = true;
    faux.reponses.version_publique = '0.12.0';
    await changerCanal(false);
    expect(faux.appels).toEqual(['version_publique']);
    expect(version.aConfirmer).toBe('0.12.0');
    expect(faux.reglages.versionsTest).toBe(true);
    await confirmerPublique();
    expect(faux.appels).toContain('installe:0.12.0');
    expect(faux.drapeaux).toEqual(['parti']);
    expect(faux.reglages.versionsTest).toBe(false);
  });
  it('au lancement, propose sans rien installer', async () => {
    faux.reponses.version_chercher = '0.14.0-essai.400';
    await verifierMaj();
    expect(faux.appels.some((a) => a.startsWith('installe'))).toBe(false);
    expect(version.bulleFermee).toBe(false);
  });
});
