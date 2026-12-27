// Les étapes du lancement, dans l'ordre. Le jeu lit ses réglages et ses manettes en démarrant :
// tout ce qui le concerne passe donc avant le lanceur.
import { openUrl } from '@tauri-apps/plugin-opener';
import { ecran } from '../commandes/etat.svelte';
import { api } from '../lib/api';
import { aller } from '../lib/navigation.svelte';
import { utilise } from '../lib/outils';
import { reglages } from '../lib/reglages.svelte';
import { verifierVisage } from '../lib/visage';
import { constatCommandes, constatEssai, constatGremlin, constatHidHide, constatJeu, constatLien, constatSticks, sticksManquants, TELEMETRIE_COUPEE } from './constats';
import { lancement as l } from './etat.svelte';
import PanneauEssai from './PanneauEssai.svelte';
import PanneauGremlin from './PanneauGremlin.svelte';
import PanneauHidHide from './PanneauHidHide.svelte';
import type { Etape } from './sequence';
import type { OutilSuivi } from './versions';

const version = (outil: OutilSuivi) => { const v = l.aSignaler(outil); return v && `${v} disponible`; };
const vjoysDuJeu = () => (ecran.brut?.profil.peripheriques ?? []).filter((p) => p.genre === 'joystick' && /vjoy/i.test(p.produit)).length;
async function commandes() { if (!ecran.brut) await ecran.charger(); }

const sticks: Etape = {
  id: 'sticks', nom: 'Sticks', ordre: 10, outil: 'sticks', bloquante: true,
  pourquoi: 'Tes sticks doivent être branchés avant le reste : Joystick Gremlin et le jeu les cherchent en démarrant.',
  async verifier() {
    const [h, g] = await Promise.all([l.lireHidHide(), l.lireGremlin()]);
    const attendus = g.exe ? [...new Set(l.profil?.sticks ?? [])].filter((n) => !l.reglages.ignores.includes(n)) : [];
    let branches: string[] | null;
    if (h.installe && !h.erreur) branches = h.appareils.filter((a) => !a.vjoy).map((a) => a.nom);
    else {
      // Sans HidHide, l'app sait combien de sticks sont branchés, pas leurs noms.
      await commandes();
      const n = ecran.brut?.materiel.sticksThrustmaster ?? null;
      branches = n === null ? null : Array<string>(n).fill('');
    }
    const c = constatSticks(branches, attendus);
    const manquants = branches?.some(Boolean) ? sticksManquants(branches, attendus) : [];
    if (c.statut !== 'attention' || !manquants.length || manquants.length === attendus.length) return c;
    return { ...c, corrections: [{ nom: manquants.length > 1 ? 'Je ne m\'en sers pas' : `Je ne me sers pas de « ${manquants[0]} »`, faire: () => { l.reglages.ignores.push(...manquants); l.garderReglages(); } }] };
  },
};

const hidhide: Etape = {
  id: 'hidhide', nom: 'HidHide', ordre: 20, outil: 'sticks', bloquante: false, panneau: PanneauHidHide, signal: () => version('hidhide'),
  pourquoi: 'Cache tes vrais sticks au jeu, qui ne voit plus que les vJoy : pas de double commande, et des numéros de joystick qui ne changent pas.',
  async verifier() {
    const [h, g] = await Promise.all([l.lireHidHide(), l.lireGremlin(), l.lireConfig()]);
    const c = constatHidHide(h, g, l.aCacher);
    // Sans attendre : une réponse lente de GitHub ne retarde pas la préparation.
    if (h.installe) void l.chercherVersions();
    return h.installe ? c : { ...c, corrections: [{ nom: 'Page officielle de HidHide', faire: () => openUrl('https://github.com/nefarius/HidHide/releases') }] };
  },
  preparer: () => l.masquer(true),
};

const gremlin: Etape = {
  id: 'gremlin', nom: 'Joystick Gremlin', ordre: 30, outil: 'sticks', bloquante: true, panneau: PanneauGremlin, delaiMs: 20_000, signal: () => version('gremlin'),
  pourquoi: 'Traduit tes sticks en boutons vJoy, avec les couches de ton profil. S\'il est fermé, le jeu ne reçoit rien.',
  async verifier() {
    const c = constatGremlin(await l.lireGremlin(), l.gremlinARelancer);
    if (l.gremlin!.exe) void l.chercherVersions();
    if (l.gremlin!.exe || c.statut === 'absent') return c;
    return { ...c, corrections: [{ nom: 'Choisir joystick_gremlin.exe', faire: () => l.choisirExe('Joystick Gremlin', 'gremlinExe') }] };
  },
  preparer: () => l.ouvrirGremlin(),
};

const essai: Etape = {
  id: 'essai', nom: 'Ce que voit le jeu', ordre: 40, outil: 'sticks', bloquante: false, panneau: PanneauEssai,
  pourquoi: 'Le Copilote n\'est pas autorisé dans HidHide : il voit les mêmes manettes que Star Citizen.',
  async verifier() {
    await commandes();
    const g = await l.lireGremlin();
    return constatEssai(await l.lireManettes(true), vjoysDuJeu(), l.bouges, !!g.exe && !g.lance);
  },
};

const actions: Etape = {
  id: 'commandes', nom: 'Commandes du jeu', ordre: 50, outil: 'sticks', bloquante: false,
  pourquoi: 'Compare ce que tes boutons envoient et ce que le jeu attend dans cette version.',
  async verifier() {
    await ecran.charger();
    const attendus = l.manettes.filter((m) => m.vjoy).length;
    const c = constatCommandes(!!ecran.actuel, vjoysDuJeu(), attendus, ecran.problemes);
    return c.statut === 'pret' ? c : { ...c, corrections: [{ nom: 'Ouvrir l\'écran Commandes', faire: () => { ecran.volet = 'controles'; aller('commandes'); } }] };
  },
};

// Sans `preparer` : « Préparer et lancer » ne touche jamais à la FOIP ni au suivi. Les allumer est un geste à part.
const visage: Etape = {
  id: 'visage', nom: 'Webcam et suivi de la tête', ordre: 60, outil: 'webcam', bloquante: false,
  pourquoi: 'Le jeu lit ces réglages en démarrant : c\'est ici, avant de jouer, qu\'on allume ou coupe la FOIP. Le Copilote ne le fait jamais de lui-même.',
  async verifier() {
    const v = await verifierVisage();
    const detail = v.points.length > 1 ? `${v.points.join('. ')}.` : undefined;
    return {
      statut: v.etat === 'ok' ? 'pret' : 'attention', resume: v.resume, detail,
      corrections: [...(v.interrupteurs ?? []).map((i) => ({ nom: i.geste, faire: i.faire })), { nom: 'Régler la webcam', faire: () => aller('visage') }],
    };
  },
};

// Sans `preparer`, comme la webcam : sinon chaque lancement rallumerait une télémétrie que le joueur a coupée dans le jeu.
const lien: Etape = {
  id: 'lien', nom: 'Lien avec le jeu', ordre: 70, bloquante: false,
  pourquoi: 'Le Copilote suit ta partie grâce au dossier du jeu et à la télémétrie officielle, que le jeu lit en démarrant.',
  async verifier() {
    const { dossierJeu, telemetrie } = await l.lireConfig();
    const c = constatLien(dossierJeu ? await api.inspecterDossierJeu(dossierJeu) : null, telemetrie);
    if (c.statut === 'pret') return c;
    const eteinte = dossierJeu && c.resume === TELEMETRIE_COUPEE;
    return { ...c, corrections: [
      ...(eteinte ? [
        { nom: 'L\'activer dans user.cfg', faire: () => api.activerTelemetrieUserCfg(dossierJeu) },
        { nom: 'Jouer sans', faire: () => l.regler({ telemetrie: false }) },
      ] : []),
      { nom: 'Ouvrir les réglages', faire: () => aller('parametres', 'reglages') },
    ] };
  },
};

const jeu: Etape = {
  id: 'jeu', nom: 'Star Citizen', ordre: 100, bloquante: false, memePrete: true, delaiMs: 20_000,
  pourquoi: 'Ouvre le lanceur RSI. Le bouton « Launch Game » reste à toi.',
  async verifier() {
    const j = await l.lireJeu();
    if (!j.lance) l.jeuARelancer = false;
    const c = constatJeu(j, l.jeuARelancer);
    if (j.lanceurVisible && !j.lance) return { ...c, corrections: [{ nom: 'Remettre le lanceur devant', faire: () => api.lancementOuvrirLanceur() }] };
    return c.statut === 'probleme' ? { ...c, corrections: [{ nom: 'Choisir RSI Launcher.exe', faire: () => l.choisirExe('Lanceur RSI', 'lanceurRsi') }] } : c;
  },
  preparer: () => api.lancementOuvrirLanceur(),
};

const ETAPES: Etape[] = [sticks, hidhide, gremlin, essai, actions, visage, lien, jeu];
/** Les étapes utiles à ce joueur, d'après ce qu'il a dit utiliser. */
export const etapes = () => ETAPES.filter((e) => utilise(reglages.outils, e.outil));
