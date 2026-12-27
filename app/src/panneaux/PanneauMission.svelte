<script lang="ts">
  import { TuileMission } from '@copilote/ui';
  import { etat, horloge } from '../lib/etat.svelte';
  import { vueMissions } from '../lib/missions.svelte';
  import { aller } from '../lib/navigation.svelte';

  // Dans un panneau détaché ou sur le 2e écran, il n'y a pas de menu : le bouton n'ouvrirait rien.
  const principale = !location.hash.replace(/^#\//, '');
  function ouvrir() {
    const c = etat.contrats.find((x) => x.titre === etat.mission?.titre);
    vueMissions.choisie = c ? `mission:${c.missionId}` : null;
    vueMissions.recherche = '';
    vueMissions.genre = '';
    aller('missions');
  }
</script>

<TuileMission mission={etat.mission} maintenant={horloge.maintenant} onfiche={principale ? ouvrir : undefined} />
