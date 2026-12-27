<script lang="ts">
  // Énergie : une ligne par système que le jeu laisse commander (allumé ou éteint, c'est ce qu'il transmet).
  // Les interrupteurs s'envoient d'ici. Les priorités (plus, moins, maximum) non : en 5.0 le jeu ne les
  // met pas dans la liste des actions ouvertes aux applications. L'app montre donc la commande du joueur,
  // sur ses sticks ou au clavier. Si un patch les ouvre, les trois boutons reviennent tout seuls.
  // Les quatre autres systèmes n'ont aucune action : ils sont lus, en bas.
  // Un bouton n'envoie rien sans l'appui du joueur, verrou des actions ouvert (licence du SDK).
  import { Tuile, Icone, type NomIcone } from '@copilote/ui';
  import type { Energie } from '@copilote/domaine';
  import { etat } from '../lib/etat.svelte';
  import { commande, envoyer, proposee, suivreActions, RACCOURCIS, MAINTIEN_MS } from '../lib/commande.svelte';
  import { tenuCommun } from '../lib/touches';
  import { raisonRefus, suivreTouches, toucheJeu } from '../lib/touchesJeu.svelte';

  $effect(suivreActions);
  $effect(suivreTouches);

  type Groupe = keyof typeof RACCOURCIS.energie.groupes;
  const SYSTEMES: { cle: keyof Energie; nom: string; court?: string; icone: NomIcone; groupe?: Groupe; bascule?: string }[] = [
    { cle: 'centrales', nom: 'Centrales', icone: 'energie', bascule: RACCOURCIS.energie.tout },
    { cle: 'moteurs', nom: 'Moteurs', icone: 'moteurs', groupe: 'moteurs' },
    { cle: 'generateursBoucliers', nom: 'Boucliers', icone: 'coque', groupe: 'boucliers' },
    { cle: 'armes', nom: 'Armes', icone: 'armes', groupe: 'armes' },
    { cle: 'refroidissement', nom: 'Refroidissement', court: 'Refroid.', icone: 'froid' },
    { cle: 'capteurs', nom: 'Capteurs', icone: 'capteurs' },
    { cle: 'supportVie', nom: 'Support de vie', court: 'Survie', icone: 'vie' },
    { cle: 'gravite', nom: 'Gravité', icone: 'gravite' },
  ];
  const e = $derived(etat.vaisseau?.energie ?? null);
  const actions = (s: (typeof SYSTEMES)[number]) => (s.groupe ? RACCOURCIS.energie.groupes[s.groupe] : null);
  const bascule = (s: (typeof SYSTEMES)[number]) => actions(s)?.bascule ?? s.bascule ?? null;
  const retourDe = (s: (typeof SYSTEMES)[number]) => {
    const a = actions(s);
    const noms = [bascule(s), a?.plus, a?.moins, a?.max].filter((n): n is string => !!n);
    return noms.map((n) => commande.retours[n]).find(Boolean) ?? null;
  };
  const aide = (nom: string | null | undefined, quoi: string) =>
    !proposee(nom) ? raisonRefus() : commande.deverrouille ? quoi : `${quoi} Ouvre d'abord le verrou des commandes.`;
  const GROUPES = Object.values(RACCOURCIS.energie.groupes);
  const reglable = $derived(GROUPES.some((g) => proposee(g.plus)));
  const paires = $derived(GROUPES.map((g) => ({ plus: toucheJeu(g.plus), moins: toucheJeu(g.moins), max: toucheJeu(g.max) })));
  const tenu = $derived(tenuCommun(paires));
  // « Appui gardé » n'est vrai que si le joueur a posé le maximum au même endroit que le plus.
  const maintienMax = $derived(paires.every((p) => p.plus && p.plus.court === p.max?.court));
  const egalite = $derived(toucheJeu(RACCOURCIS.energie.remise));
  const consignes = $derived([
    ...(tenu ? [{ signe: '+', texte: 'appui' }, { signe: '−', texte: `avec ${tenu}` }] : []),
    ...(maintienMax ? [{ signe: 'Max', texte: 'appui gardé' }] : []),
    ...(egalite ? [{ signe: '=', texte: egalite.court }] : []),
  ]);
</script>

<Tuile etiquette="Énergie" icone="energie" note={!e ? null : reglable ? 'le jeu ne renvoie pas le niveau réglé' : 'plus et moins : sur tes commandes'}>
  {#if e}
    <div class="zone">
    <ul class="reglables">
      {#each SYSTEMES.filter((s) => bascule(s)) as s (s.cle)}
        {const allume = $derived(e[s.cle])}
        {const a = $derived(actions(s))}
        {const b = $derived(bascule(s))}
        {const retour = $derived(retourDe(s))}
        <li class={{ eteint: !allume }}>
          <Icone nom={s.icone} />
          <span class="nom">{s.nom}</span>
          <span class={['c-mot', retour ? (retour.ok ? 'c-ton-ok' : 'c-ton-attention') : allume ? 'c-ton-ok' : 'c-ton-attention']}>{retour ? retour.texte : allume ? 'En marche' : 'Éteint'}</span>
          {#if a && !proposee(a.plus)}
            <dl class="touches" title={etat.actionsDisponibles ? 'Le jeu ne laisse pas les applications régler la priorité : utilise ta commande.' : raisonRefus()}>
              {#each tenu ? [{ signe: '±', quoi: 'Plus et moins', id: a.plus }] : [{ signe: '+', quoi: 'Plus', id: a.plus }, { signe: '−', quoi: 'Moins', id: a.moins }] as l (l.id)}
                {const t = $derived(toucheJeu(l.id))}
                <div><dt aria-label="{l.quoi} d'énergie : {s.nom}">{l.signe}</dt><dd title={t?.long}>{t?.court ?? 'aucune commande'}</dd></div>
              {/each}
            </dl>
          {:else if a}
            <div class="priorite" role="group" aria-label="Priorité d'énergie : {s.nom}">
              <button type="button" disabled={!proposee(a.moins)} aria-label="Moins d'énergie : {s.nom}" title={aide(a.moins, 'Baisse la priorité d\'un cran.')} onclick={() => envoyer(a.moins)}><Icone nom="moins" taille={14} /></button>
              <button type="button" disabled={!proposee(a.plus)} aria-label="Plus d'énergie : {s.nom}" title={aide(a.plus, 'Monte la priorité d\'un cran.')} onclick={() => envoyer(a.plus)}><Icone nom="plus" taille={14} /></button>
              <button type="button" class="max" disabled={!proposee(a.max)} title={aide(a.max, 'Met toute la priorité sur ce système.')} onclick={() => envoyer(a.max, MAINTIEN_MS)}>Max</button>
            </div>
          {:else}
            <span class="c-legende tout">toute l'alimentation</span>
          {/if}
          <button type="button" class="inter" disabled={!proposee(b)} aria-pressed={allume} aria-label="{allume ? 'Couper' : 'Allumer'} : {s.nom}"
            title={aide(b, s.cle === 'centrales' ? "Coupe ou rallume toute l'alimentation du vaisseau." : `Coupe ou rallume : ${s.nom.toLowerCase()}.`)} onclick={() => envoyer(b!, undefined, s.cle, () => String(etat.vaisseau?.energie?.[s.cle]))}>
            <span class={['c-inter', { allume }]}></span>
          </button>
        </li>
      {/each}
    </ul>
    {#if !reglable && consignes.length}
      <p class="consigne" title={egalite ? `Remettre à égalité : ${egalite.long}` : undefined}>{#each consignes as c (c.signe)}<span><b>{c.signe}</b> {c.texte}</span>{/each}</p>
    {/if}
    <ul class="lus" aria-label="Systèmes que le jeu ne laisse pas régler">
      {#each SYSTEMES.filter((s) => !bascule(s)) as s (s.cle)}
        <li class={{ eteint: !e[s.cle] }} title="{s.nom} : {e[s.cle] ? 'en marche' : 'éteint'}. Le jeu ne propose aucun réglage pour ce système.">
          <i class={['c-point', { attention: !e[s.cle] }]} aria-hidden="true"></i>{s.court ?? s.nom}
        </li>
      {/each}
    </ul>
    </div>
  {:else}
    <span class="c-vide">{etat.vaisseau ? "Ce vaisseau ne transmet pas l'état de ses systèmes." : "L'état des systèmes s'affiche ici quand tu es à bord."}</span>
  {/if}
</Tuile>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  .zone { flex: 1; display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; container-type: inline-size; }
  .reglables { flex: 1; display: grid; grid-auto-rows: minmax(30px, 1fr); gap: 5px; min-height: 0; }
  .reglables li { display: grid; grid-template-columns: 16px minmax(0, 1fr) 84px minmax(118px, 1.5fr) 40px; align-items: center; gap: 10px; min-width: 0; padding: 0 4px 0 10px; border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px var(--c-trait); background: rgba(var(--rvb-accent), 0.04); color: var(--c-ok); }
  .reglables li.eteint { box-shadow: inset 0 0 0 1px rgba(255, 195, 90, 0.45); background: var(--c-attention-fond); color: var(--c-attention); }
  .nom { min-width: 0; font-size: var(--t-legende); font-weight: 600; color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .c-mot { overflow: hidden; text-overflow: ellipsis; }
  .tout { color: var(--c-texte-discret); white-space: nowrap; }
  .touches { display: grid; align-content: center; gap: 1px; min-width: 0; margin: 0; font-size: var(--t-mini); line-height: 1.15; }
  .touches div { display: flex; gap: 6px; min-width: 0; }
  .touches dt { flex: none; width: 10px; text-align: center; font-weight: 700; color: var(--c-accent-texte); }
  .touches dd { margin: 0; min-width: 0; color: var(--c-texte); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .consigne { flex: none; display: flex; flex-wrap: wrap; gap: 2px 14px; margin: 0; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .consigne b { font-weight: 700; color: var(--c-accent-texte); }
  .inter { grid-column: -2; justify-self: end; display: grid; place-items: center; min-height: 0; padding: 5px 4px; background: none; box-shadow: none; }
  .inter:hover:not(:disabled) { background: none; box-shadow: none; }
  .inter:disabled { opacity: 0.55; }
  .priorite { display: grid; grid-template-columns: 1fr 1fr 1.3fr; gap: 4px; }
  .priorite button { min-height: 24px; padding: 0; display: grid; place-items: center; border-radius: var(--r-petit); font-size: var(--t-mini); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
  .priorite button.max:not(:disabled) { box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.5); background: var(--c-accent-fond); color: var(--c-accent-texte); }
  /* Tuile étroite : le mot d'état s'efface, la bascule et la couleur de la ligne le disent déjà. */
  @container (max-width: 400px) {
    .reglables li { grid-template-columns: 16px minmax(0, 1fr) minmax(118px, 1.7fr) 40px; }
    .reglables .c-mot, .reglables .tout { display: none; }
  }
  .lus { flex: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
  .lus li { display: flex; align-items: center; justify-content: center; gap: 7px; height: 26px; border-radius: var(--r-petit); box-shadow: inset 0 0 0 1px var(--c-trait); font-size: var(--t-mini); color: var(--c-texte); white-space: nowrap; }
  .lus li.eteint { box-shadow: inset 0 0 0 1px rgba(255, 195, 90, 0.45); background: var(--c-attention-fond); color: var(--c-attention-texte); }
</style>
