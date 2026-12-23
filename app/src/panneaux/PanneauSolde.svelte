<script lang="ts">
  import { TuileSolde } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
</script>

<TuileSolde solde={etat.solde} />
