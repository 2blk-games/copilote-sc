<script lang="ts">
  // La fenêtre HUD, posée sur le jeu : transparente, traversée par la souris, jamais au premier plan
  // du clavier. Budget (ADR 0004) : pas d'animation, pas d'ombre, pas de flou ; elle ne se redessine
  // que quand l'état change (au plus 4 fois par seconde) et une fois par seconde pour les comptes à rebours.
  import '@copilote/ui/hud.css';
  import { Hud } from '@copilote/ui';
  import { planifier, phraseFin } from '@copilote/session';
  import { etat, horloge } from '../lib/etat.svelte';
  import { reglages } from '../lib/reglages.svelte';
  import { carnet } from '../lib/session.svelte';
  import { chargerLieux, distanceLieux } from '../lib/lieux.svelte';
  import { chargerTenue } from '../lib/tenue.svelte';
  import { ALERTES_HUD } from '../lib/alertes-hud.svelte';
  import { ligneVoix, suivreMotVoix, type MotVoix } from '../lib/voix-hud';
  import { depart, pointsDepart, suivreDepart } from '../lib/depart.svelte';
  import { nomRaccourci, toucheRaccourci } from '../lib/raccourcis';
  import { lectureGuidage } from '../lib/guidage.svelte';
  import { chargerMonde, dangersDeRoute, entraide, ligneRepere, repereGuide, retourVers } from '../lib/entraide.svelte';
  import { titreRepere } from '@copilote/entraide';
  import { ligneBug } from '../lib/bugs.svelte';
  import { confirmationHud, hudVisible, ligneAir, ligneDepart, ligneSol, lignesHud, suiviAlertes } from '../lib/hud';

  chargerTenue();
  const suivre = suiviAlertes(ALERTES_HUD);
  const visible = $derived(hudVisible(etat));
  // Un minuteur qui vient de finir s'annonce comme une alerte, une demi-minute.
  const minuteurFini = $derived(carnet.minuteurs.find((m) => m.fin <= horloge.maintenant && horloge.maintenant - m.fin < 30_000) ?? null);
  const alerte = $derived(suivre(etat, visible, horloge.maintenant) ?? (minuteurFini ? phraseFin(minuteurFini) : null));
  // La carte ne se charge que s'il y a une tournée : le même ordre des arrêts que l'écran Session.
  $effect(() => { if (carnet.contrats.length) chargerLieux().catch(() => {}); });
  // À part : la tournée n'est recalculée que si le nom du lieu change, pas à chaque état reçu.
  const ici = $derived(etat.lieu?.chemin[etat.lieu.chemin.length - 1] ?? null);
  const arret = $derived(planifier(carnet.contrats, { depart: ici, capacite: carnet.capacite, distance: distanceLieux }).arrets[0]?.lieu ?? null);
  let motVoix = $state<MotVoix | null>(null);
  $effect(() => suivreMotVoix((m) => (motVoix = m)));
  // L'écoute passe en tête : c'est la réponse au bouton que le joueur tient.
  const parole = $derived(ligneVoix(motVoix, horloge.maintenant));
  // Un repère suivi ou un danger demandent la carte ; sans eux, elle ne se charge pas.
  $effect(() => { if (entraide.guide || entraide.reperes.some((r) => r.type === 'danger')) chargerMonde().catch(() => {}); });
  const repere = $derived.by(() => { const r = repereGuide(); return ligneRepere(r, r && retourVers(r), entraide.dernier?.le ?? 0, horloge.maintenant); });
  const danger = $derived(dangersDeRoute()[0] ?? null);
  suivreDepart();
  // Près du sol, la hauteur passe devant : elle ne sert qu'à cet instant.
  const sol = $derived(reglages.hud.approche === false ? null : ligneSol(etat, horloge.maintenant));
  const avantDepart = $derived(reglages.hud.depart === false ? null : ligneDepart(pointsDepart(), depart.prepare));
  const bug = $derived(ligneBug(horloge.maintenant));
  const lignes = $derived([...(parole ? [parole] : []), ...ligneAir(etat), ...(sol ? [sol] : []), ...(avantDepart ? [avantDepart] : []), ...(danger ? [{ cle: 'Danger', texte: `${titreRepere(danger)} signalé sur ta route` }] : []), ...(bug ? [bug] : []), ...(repere ? [repere] : []), ...lignesHud(carnet.minuteurs, arret, horloge.maintenant, lectureGuidage())]);
  const enVoyage = $derived(etat.quantum?.etat === 'voyage' && etat.quantum.etaS != null);
  const confirmation = $derived(confirmationHud(reglages.hud.confirmeLe, nomRaccourci(toucheRaccourci('hud', reglages.raccourcis)), horloge.maintenant));
  const quelqueChose = $derived(!!alerte || enVoyage || !!etat.mission || !!etat.lieu?.juridiction || !!etat.lieu?.armistice || lignes.length > 0);
</script>

{#if confirmation && !alerte}
  <div class={['hud-fenetre', reglages.hud.ancre]}>
    <Hud forme={reglages.hud.forme} lieu={null} mission={null} quantum={null} lignes={[confirmation]} />
  </div>
{:else if visible && quelqueChose}
  <div class={['hud-fenetre', reglages.hud.ancre]}>
    <Hud forme={reglages.hud.forme} lieu={etat.lieu} mission={etat.mission} quantum={etat.quantum} {alerte} {lignes} />
  </div>
{/if}

<style>
  /* Le contenu se cale dans le coin choisi : la fenêtre est un peu plus grande que lui. */
  .hud-fenetre { position: fixed; inset: 0; display: flex; padding: 2px; align-items: flex-start; justify-content: flex-end; }
  .hud-fenetre:global(.haut-gauche), .hud-fenetre:global(.milieu-gauche), .hud-fenetre:global(.bas-gauche) { justify-content: flex-start; }
  .hud-fenetre:global(.haut-centre), .hud-fenetre:global(.bas-centre) { justify-content: center; }
  .hud-fenetre:global(.milieu-gauche), .hud-fenetre:global(.milieu-droite) { align-items: center; }
  .hud-fenetre:global(.bas-gauche), .hud-fenetre:global(.bas-centre), .hud-fenetre:global(.bas-droite) { align-items: flex-end; }
  :global(html.fenetre-hud), :global(html.fenetre-hud body) { background: transparent !important; }
  :global(html.fenetre-hud body::before) { display: none !important; }
</style>
