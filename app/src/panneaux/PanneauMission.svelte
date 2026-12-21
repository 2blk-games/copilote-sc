<script lang="ts">
  import { TuileMission } from '@copilote/ui';
  import { etat, horloge } from '../lib/etat.svelte';
</script>

<TuileMission mission={etat.mission} maintenant={horloge.maintenant} />
