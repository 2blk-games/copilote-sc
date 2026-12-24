<script lang="ts">
  // L'équipement de combat d'un vaisseau : ses armes emplacement par emplacement, ce qu'on peut y poser
  // à la place, et le bilan (dégâts par seconde, boucliers, missiles). L'app ne monte rien dans le jeu.
  import { Tuile, formatNombre } from '@copilote/ui';
  import {
    GENRES_DEGATS, alpha, armePosee, armesCompatibles, bilan, dps, nettoyerChoix, nomAffiche, nomRole, nomsEmplacements, portee, poserPartout, posteDe, sansJumelles,
    somme, taillesAcceptees, type Arme, type Arsenal, type Vaisseau,
  } from '@copilote/equipement';
  import { etat } from '../lib/etat.svelte';
  import { enregistrerFlotte, maFlotte, nouvelleCle, regard, regarder } from '../lib/hangar.svelte';
  import ChoixVaisseau from './ChoixVaisseau.svelte';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { aUEC, ventesDe } from '../lib/ventes.svelte';

  let { ars }: { ars: Arsenal } = $props();

  const aBord = $derived(ars.vaisseau(etat.vaisseau?.classe));
  const v = $derived<Vaisseau | undefined>(ars.vaisseau(regard.id));
  const possede = $derived(regard.cle ? maFlotte.liste.find((p) => p.cle === regard.cle) : undefined);
  const choix = $derived(v ? nettoyerChoix(ars, v, regard.choix) : {});
  const b = $derived(v ? bilan(ars, v, choix) : null);
  const origine = $derived(v ? bilan(ars, v) : null);
  const ports = $derived(v ? nomsEmplacements(v) : []);
  const achats = $derived(v ? ventesDe({ classe: v.id }) : []);
  const locations = $derived(v ? ventesDe({ classe: v.id }, 'location') : []);
  /** L'emplacement dont on regarde les boutiques de l'arme. */
  let achete = $state<number | null>(null);
  $effect(() => { void v?.id; achete = null; });
  const modifie = $derived(Object.keys(choix).length > 0);

  // Sans choix, on ouvre sur le vaisseau dans lequel on est assis.
  $effect(() => { if (!regard.id && aBord) regarder(aBord.id); });

  function garder() {
    if (!possede) return;
    possede.choix = { ...choix };
    enregistrerFlotte();
  }
  function poser(rang: number, id: string) {
    regard.choix = { ...regard.choix, [rang]: id };
    garder();
  }
  function partout(rang: number) {
    if (!v) return;
    const a = armePosee(ars, v, rang, choix);
    if (a) regard.choix = poserPartout(ars, v, choix, a.id, posteDe(v, v.armes[rang]));
    garder();
  }
  function dorigine() {
    regard.choix = {};
    garder();
  }
  function ajouterALaFlotte() {
    if (!v) return;
    const cle = nouvelleCle();
    maFlotte.liste.push({ cle, id: v.id, surnom: '', note: '', choix: { ...choix }, ajouteLe: Date.now() });
    enregistrerFlotte();
    regard.cle = cle;
  }

  const n = (x: number | null | undefined) => (x === null || x === undefined ? '—' : formatNombre(Math.round(x)));
  const ecart = (x: number, base: number) => {
    const d = Math.round(x - base);
    return d === 0 ? '' : `${d > 0 ? '+' : '−'}${formatNombre(Math.abs(d))} par rapport à l'origine`;
  };
  const libelle = (a: Arme) => `${nomAffiche(a)} · T${a.taille} · ${dps(a) === null ? 'dég./s inconnus' : `${n(dps(a))} dég./s`}`;
  const genres = $derived(b ? Object.entries(b.parGenre).sort((x, y) => y[1] - x[1]) : []);
  const tailles = (rang: number) => {
    const [mini, maxi] = taillesAcceptees(ars, v!.armes[rang]);
    return mini === maxi ? `T${maxi}` : `T${mini} à T${maxi}`;
  };
  const nomBouclier = (id: string) => { const s = ars.boucliers.get(id.toLowerCase()); return s ? nomAffiche(s) : id; };
  const nomMissile = (id: string) => { const m = ars.missiles.get(id.toLowerCase()); return m ? nomAffiche(m) : id; };
  const auPilote = $derived(!!v && v.armes.some((e) => posteDe(v, e) === 'pilote'));
  const noms = (ids: string[]) => {
    const compte = new Map<string, number>();
    for (const id of ids) {
      if (/_fake$/i.test(id)) continue; // objet technique du jeu, sans existence à bord
      const nom = ars.noms.get(id.toLowerCase()) ?? nomBouclier(id);
      compte.set(nom, (compte.get(nom) ?? 0) + 1);
    }
    return [...compte].map(([nom, k]) => (k > 1 ? `${k} × ${nom}` : nom)).join(', ') || '—';
  };
</script>

<div class="haut">
  <ChoixVaisseau {ars} onchoisir={(x) => regarder(x.id)} />
  {#if aBord && aBord.id !== v?.id}
    <button type="button" class="petit" onclick={() => regarder(aBord.id)}>Mon vaisseau actuel : {nomAffiche(aBord)}</button>
  {/if}
</div>

{#if !v || !b || !origine}
  <div class="c-plaque vide">
    <p>Cherche un vaisseau pour voir ses armes, ses boucliers et ses dégâts par seconde, puis essaie d'autres armes à la place.</p>
    <p class="c-legende">Quand tu es assis dans un vaisseau, l'écran s'ouvre sur lui.</p>
  </div>
{:else}
  <div class="titre">
    <div>
      <h2>{nomAffiche(v)}{#if possede?.surnom}<span class="c-legende"> « {possede.surnom} »</span>{/if}</h2>
      <span class="c-legende">{nomRole(v.role) ?? 'Rôle non renseigné'}{v.equipage ? ` · ${v.equipage} place${v.equipage > 1 ? 's' : ''} d'équipage` : ''}{possede ? ' · dans ta flotte, équipement gardé' : ''}</span>
    </div>
    <div class="outils">
      {#if modifie}<button type="button" class="petit" onclick={dorigine}>Remettre l'équipement d'origine</button>{/if}
      {#if !possede}<button type="button" class="principal" onclick={ajouterALaFlotte}>Ajouter à ma flotte</button>{/if}
    </div>
  </div>

  <div class="chiffres">
    <Tuile etiquette="Dégâts par seconde, pilote" icone="armes" ton={modifie ? 'voix' : 'neutre'}>
      <div><span class="c-n1">{n(b.dpsPilote)}</span><span class="c-unite">dég./s</span></div>
      <span class="c-legende">{ecart(b.dpsPilote, origine.dpsPilote) || (auPilote ? `Une pression sur tout : ${n(b.alphaPilote)} dégâts` : 'Le pilote n\'a pas d\'arme')}</span>
    </Tuile>
    <Tuile etiquette="Tourelles" icone="siege">
      <div><span class="c-n2">{n(b.dpsTourelles)}</span><span class="c-unite">dég./s</span></div>
      <span class="c-legende">{ecart(b.dpsTourelles, origine.dpsTourelles) || (b.dpsTourelles ? `Avec les tourelles : ${n(b.dps)} dég./s` : 'Pas de tourelle armée')}</span>
    </Tuile>
    <Tuile etiquette="Genres de dégâts" icone="energie">
      <div class="genres">
        {#each genres as [g, x] (g)}
          <div class="c-barre" style="--p:{b.dps ? (x / b.dps) * 100 : 0}"><i></i></div>
          <span>{GENRES_DEGATS[g] ?? g}</span><b>{b.dps ? Math.round((x / b.dps) * 100) : 0} %</b>
        {:else}<span class="c-legende">Aucune arme</span>{/each}
      </div>
    </Tuile>
    <Tuile etiquette="Boucliers" icone="coque">
      <div><span class="c-n2">{n(b.boucliers.points)}</span><span class="c-unite">points</span></div>
      <span class="c-legende">{b.boucliers.nombre ? `${noms(v.boucliers)} · ${n(b.boucliers.regen)} points rendus par seconde` : 'Pas de bouclier'}</span>
    </Tuile>
    <Tuile etiquette="Missiles" icone="missile">
      <div><span class="c-n2">{b.missiles.nombre}</span><span class="c-unite">à bord</span></div>
      <span class="c-legende">{b.missiles.nombre ? `${n(b.missiles.degats)} dégâts si tous touchent` : 'Aucun missile par défaut'}</span>
    </Tuile>
  </div>

  <div class="achats">
    <Tuile etiquette="Où l'acheter" icone="solde" note={achats.length ? `à partir de ${aUEC(achats[0].prix)}` : null}>
      <Achat ventes={achats} court={4} vide="Aucun vendeur en jeu connu de UEX." />
    </Tuile>
    <Tuile etiquette="Où le louer" icone="horloge" note={locations.length ? `à partir de ${aUEC(locations[0].prix)} par jour` : null}>
      <Achat ventes={locations} quoi="location" court={4} vide="Aucun loueur en jeu connu de UEX." />
    </Tuile>
  </div>

  <Tuile etiquette="Armes, emplacement par emplacement" icone="armes" note={`${v.armes.length} emplacement${v.armes.length > 1 ? 's' : ''}`} nue>
    {#if v.armes.length}
      <table class="c-tableau">
        <thead><tr><th>Poste</th><th>Emplacement</th><th>Accepte</th><th>Arme posée</th><th class="nombre">Dég./s</th><th class="nombre">Par tir</th><th class="nombre">Portée</th><th class="nombre">Vitesse</th><th class="nombre">Prix de l'arme</th><th></th></tr></thead>
        <tbody>
          {#each v.armes as e, rang (rang)}
            {const a = $derived(armePosee(ars, v, rang, choix))}
            {const pilote = $derived(posteDe(v, e) === 'pilote')}
            {const possibles = $derived(sansJumelles(armesCompatibles(ars, e), [a?.id, e.arme]))}
            <tr class={{ change: choix[rang] !== undefined }}>
              <td>{pilote ? 'Pilote' : 'Tourelle'}</td>
              <td class="port">{ports[rang]}</td>
              <td>{tailles(rang)}</td>
              <td>
                <select value={a?.id ?? ''} onchange={(ev) => poser(rang, ev.currentTarget.value)} aria-label="Arme sur {ports[rang]}">
                  {#each possibles as p (p.id)}<option value={p.id}>{libelle(p)}{p.id.toLowerCase() === e.arme.toLowerCase() ? ' (origine)' : ''}</option>{/each}
                </select>
              </td>
              <td class="nombre fort">{a ? n(dps(a)) : '—'}</td>
              <td class="nombre">{a ? n(alpha(a)) : '—'}</td>
              <td class="nombre">{a && portee(a) ? `${n(portee(a))} m` : '—'}</td>
              <td class="nombre">{a?.vitesse_m_s ? `${n(a.vitesse_m_s)} m/s` : '—'}</td>
              <td class="nombre">{#if a}<Prix article={{ classe: a.id }} ouvert={achete === rang} onclick={() => (achete = achete === rang ? null : rang)} />{:else}—{/if}</td>
              <td><button type="button" class="petit" onclick={() => partout(rang)} title="Pose cette arme sur tous les emplacements {pilote ? 'du pilote' : 'de tourelle'} qui l'acceptent">Partout</button></td>
            </tr>
            {#if achete === rang && a}<tr class="detail"><td colspan="10"><Achat ventes={ventesDe({ classe: a.id })} /></td></tr>{/if}
          {/each}
        </tbody>
      </table>
    {:else}
      <p class="c-vide marge">Ce vaisseau n'a pas d'arme dans son équipement par défaut.</p>
    {/if}
  </Tuile>

  <div class="bas">
    <Tuile etiquette="Composants d'origine" icone="reglages">
      <dl>
        <dt>Générateur</dt><dd>{noms(v.generateurs)}</dd>
        <dt>Refroidissement</dt><dd>{noms(v.refroidisseurs)}</dd>
        <dt>Moteur quantique</dt><dd>{noms(v.quantum)}</dd>
        <dt>Radar</dt><dd>{noms(v.radars)}</dd>
        <dt>Missiles</dt><dd>{Object.entries(v.missiles).map(([id, k]) => `${k} × ${nomMissile(id)}`).join(', ') || '—'}</dd>
      </dl>
    </Tuile>
    <Tuile etiquette="Comment lire ces chiffres" icone="copilote">
      <p class="c-legende">Ce sont les valeurs de base des fiches du jeu {ars.paquet.version_jeu} : dégâts d'un tir multipliés par la cadence, en tenant la détente. La surchauffe, la réserve d'énergie du vaisseau, les réglages de puissance et la résistance de la cible ne sont pas comptés : sers-t'en pour comparer deux armes, pas pour prédire un combat.</p>
      <p class="c-legende">Les tailles acceptées viennent de la monture d'origine. Les prix et les boutiques sont des relevés de joueurs sur UEX. L'app ne change rien dans le jeu : c'est à toi de monter les armes.{b.nonComptees ? ` ${b.nonComptees} arme${b.nonComptees > 1 ? 's' : ''} sans dégâts par seconde connus (salve) ne ${b.nonComptees > 1 ? 'sont' : 'est'} pas dans le total.` : ''}</p>
    </Tuile>
  </div>
{/if}

<style>
  .haut { display: grid; grid-template-columns: minmax(280px, 520px) auto; gap: var(--e-3); align-items: center; justify-content: start; margin-bottom: var(--e-3); }
  .vide { padding: var(--e-5); max-width: 640px; }
  .titre { display: flex; justify-content: space-between; align-items: end; gap: var(--e-4); margin-bottom: var(--e-3); flex-wrap: wrap; }
  h2 { margin: 0; font-size: var(--t-titre); color: var(--c-texte-fort); }
  h2 .c-legende { margin-left: 8px; }
  .outils { display: flex; gap: var(--e-2); }
  .chiffres { display: grid; grid-template-columns: 1.3fr 1fr 1.2fr 1.3fr 1fr; gap: var(--e-3); margin-bottom: var(--e-3); }
  .achats { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-3); margin-bottom: var(--e-3); align-items: start; }
  tr.detail > td { background: var(--c-voile); }
  .genres { display: grid; grid-template-columns: 1fr auto auto; gap: 6px var(--e-3); align-items: center; }
  .genres b { font-variant-numeric: tabular-nums; text-align: right; }
  table { width: 100%; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort { color: var(--c-texte-fort); font-weight: 600; }
  .port { color: var(--c-texte-fort); }
  select { width: 100%; max-width: 440px; }
  tr.change td:first-child { box-shadow: inset 3px 0 0 var(--c-accent); }
  .marge { padding: var(--e-4); }
  .bas { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-3); margin-top: var(--e-3); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 6px var(--e-4); margin: 0; }
  dt { color: var(--c-texte-doux); }
  dd { margin: 0; color: var(--c-texte-fort); }
  p { margin: 0 0 var(--e-2); }
  p:last-child { margin-bottom: 0; }
  @container (max-width: 1000px) { .chiffres { grid-template-columns: repeat(3, 1fr); } .bas, .achats { grid-template-columns: 1fr; } }
</style>
