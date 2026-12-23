<script lang="ts">
  // Relier un téléphone : allumer le panneau, montrer le QR code, voir et retirer les téléphones.
  // Éteint par défaut : tant qu'il l'est, l'app n'écoute rien sur le réseau.
  import { onMount } from 'svelte';
  import { Alerte, Icone, Pastille } from '@copilote/ui';
  import { api, type InvitationTelephone, type PareFeu, type VueTelephone } from '../lib/api';
  import { ecouter } from '../lib/pont';

  let vue = $state<VueTelephone | null>(null);
  let invitation = $state<InvitationTelephone | null>(null);
  let ip = $state('');
  let pareFeu = $state<PareFeu>('inconnu');
  let erreur = $state('');
  let occupe = $state(false);

  /** Applique la réponse du moteur, puis montre un QR code s'il en faut un. */
  async function suivre(demande: Promise<VueTelephone>) {
    try {
      const v = await demande;
      // Un téléphone vient de prendre le code : le QR code affiché ne sert plus.
      if (invitation && v.codeS == null) invitation = null;
      vue = v;
      erreur = '';
      if (v.port == null) invitation = null;
      if (!v.adresses.some((a) => a.ip === ip)) ip = v.adresses[0]?.ip ?? '';
      if (v.port != null && !v.appareils.length && !invitation) await inviter(false);
    } catch (e) {
      erreur = String(e);
    }
  }
  async function inviter(nouveau: boolean) {
    if (!ip) return;
    try {
      invitation = await api.telephoneInviter(ip, nouveau);
    } catch (e) {
      erreur = String(e);
    }
  }
  async function basculer() {
    occupe = true;
    await suivre(api.telephoneActiver(!vue?.actif));
    occupe = false;
    if (vue?.port != null) lirePareFeu();
  }

  async function lirePareFeu() {
    try { pareFeu = await api.telephonePareFeu(); } catch { pareFeu = 'inconnu'; }
  }
  async function ouvrirPareFeu() {
    occupe = true;
    try { pareFeu = await api.telephoneOuvrirPareFeu(); erreur = ''; } catch (e) { erreur = String(e); }
    occupe = false;
  }

  onMount(() => {
    suivre(api.telephoneEtat()).then(() => { if (vue?.port != null) lirePareFeu(); });
    // Un téléphone arrive ou part : le moteur le dit. Le minuteur sert au code, qui périme en dix minutes.
    const relire = () => suivre(api.telephoneEtat());
    const arret = ecouter('telephone-change', relire);
    const minuteur = setInterval(relire, 15_000);
    return () => { clearInterval(minuteur); arret.then((f) => f()); };
  });

  const date = (ms: number) => new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
</script>

{#if erreur || vue?.erreur}<div class="message"><Alerte>{erreur || vue?.erreur}</Alerte></div>{/if}

{#if vue}
  <div class="colonnes">
    <div>
      <section>
        <h2>Ton téléphone, posé à côté du clavier</h2>
        <p class="doux">Vitesse, boucliers, réserves, mission, minuteurs et grosses touches d'actions, en grand sur l'écran du téléphone, qui reste allumé. Rien à installer : le PC lui envoie une page par ton Wi-Fi.</p>
        <label class="case"><input type="checkbox" checked={vue.actif} disabled={occupe} onchange={basculer} /> Autoriser un téléphone à se relier à ce PC</label>
        {#if vue.actif}
          <label class="case"><input type="checkbox" checked={vue.actions} onchange={() => suivre(api.telephoneActions(!vue!.actions))} /> Ses boutons peuvent envoyer des actions au jeu, comme l'écran Actions</label>
        {/if}
      </section>

      {#if vue.port != null && pareFeu === 'ferme'}
        <section class="bloque">
          <h2>Windows bloque ton téléphone</h2>
          <p>Le pare-feu ne laisse pas encore passer le Copilote sur ce réseau. Un clic l'ouvre, pour cette app et les appareils de ton réseau local seulement. Windows demandera ton accord.</p>
          <button type="button" class="principal" disabled={occupe} onclick={ouvrirPareFeu}>Autoriser dans Windows</button>
        </section>
      {/if}
      {#if vue.port != null}
        <section>
          <h2>Relier un téléphone</h2>
          {#if !vue.adresses.length}
            <p class="c-ton-attention">Ce PC n'est relié à aucun réseau local. Branche-le à ta box, en câble ou en Wi-Fi.</p>
          {:else if invitation}
            <div class="invitation">
              <svg viewBox="-3 -3 {invitation.qr.taille + 6} {invitation.qr.taille + 6}" role="img" aria-label="QR code à scanner avec le téléphone" shape-rendering="crispEdges"><rect x="-3" y="-3" width="100%" height="100%" fill="#fff" /><path d={invitation.qr.trace} fill="#000" /></svg>
              <ol>
                <li>Mets le téléphone sur le même Wi-Fi que le PC, puis scanne ce code avec l'appareil photo.</li>
                {#if invitation.directe}
                  <li>Touche <b>Relier</b>. Si le navigateur demande l'accès aux appareils du réseau local, touche <b>Autoriser</b>.</li>
                {:else}
                <li>Le navigateur prévient que la connexion n'est pas privée. C'est normal : le PC chiffre avec son propre certificat, qu'aucun site ne peut garantir. Touche <b>Paramètres avancés</b>, puis <b>Continuer vers le site</b>.</li>
                {/if}
                <li>Touche <b>Afficher le panneau</b> et pose le téléphone.{#if invitation.directe}{' '}Ajoute l'icône à l'écran d'accueil : elle le rouvre d'un toucher, sans QR code.{/if}</li>
              </ol>
            </div>
            <p class="doux">{#if !invitation.directe}Adresse : {invitation.adresse} · {/if}Code valable une fois, encore {Math.max(1, Math.ceil((vue.codeS ?? 0) / 60))} min. Ne partage pas ce QR code.</p>
          {/if}
          {#if vue.adresses.length}
            <div class="ligne">
              <button type="button" class={{ principal: !invitation }} onclick={() => inviter(true)}>{invitation ? 'Nouveau code' : vue.appareils.length ? 'Relier un autre téléphone' : 'Afficher le QR code'}</button>
              {#if vue.adresses.length > 1 && invitation && !invitation.directe}
                <label class="case">Carte réseau
                  <select bind:value={ip} onchange={() => inviter(false)}>{#each vue.adresses as a (a.ip)}<option value={a.ip}>{a.carte} ({a.ip})</option>{/each}</select>
                </label>
              {/if}
            </div>
          {/if}
        </section>
      {/if}
    </div>

    <div>
      {#if vue.appareils.length}
        <section>
          <h2>Téléphones reliés</h2>
          <ul class="appareils">
            {#each vue.appareils as a (a.id)}
              <li>
                <span><b>{a.nom}</b><small>{a.connecte ? `relié depuis le ${date(a.ajouteLe)}` : `vu le ${date(a.vuLe)}`}</small></span>
                <Pastille ton={a.connecte ? 'ok' : 'neutre'}>{a.connecte ? 'Connecté' : 'Absent'}</Pastille>
                <button type="button" class="petit" onclick={() => suivre(api.telephoneRetirer(a.id))}><Icone nom="fermer" taille={14} /> Retirer</button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      <section>
        <h2>La page ne s'ouvre pas ?</h2>
        <ul class="aide">
          <li>Si Windows demande si le Copilote peut communiquer sur le réseau, autorise-le. {#if pareFeu === 'ouvert'}<b>Vérifié : le pare-feu laisse passer.</b>{/if}</li>
          <li>Le téléphone doit être sur le Wi-Fi de la maison, pas en 4G ni sur un Wi-Fi invité.</li>
          {#if invitation && !invitation.directe}<li>Le téléphone redemandera d'accepter le certificat de temps en temps (Chrome l'oublie au bout d'une semaine).</li>{/if}
          <li>Rien ne vient ? Un VPN allumé sur le PC ou le téléphone coupe souvent le réseau local.</li>
        </ul>
      </section>
      <section>
        <h2>Ce qui circule</h2>
        <ul class="aide">
          <li>Seulement entre ce PC et les téléphones que tu as reliés, chiffré, sur ton réseau local. L'état du jeu et tes actions ne passent jamais par Internet.</li>
          <li>Une action part au jeu quand tu touches un bouton, verrou ouvert, jamais toute seule.</li>
          <li>Retirer un téléphone le coupe aussitôt. Décocher la première case les coupe tous.</li>
        </ul>
      </section>
    </div>
  </div>
{/if}

<style>
  .bloque { box-shadow: var(--ombre-plaque), inset 0 0 0 1px var(--c-attention); }
  .bloque p { margin: 0 0 var(--e-3); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > div { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .message { margin-bottom: var(--e-4); }
  .doux { color: var(--c-texte-doux); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible); cursor: pointer; }
  .ligne { display: flex; align-items: center; flex-wrap: wrap; gap: var(--e-3) var(--e-5); }
  .invitation { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: var(--e-5); align-items: center; }
  .invitation svg { width: 100%; border-radius: var(--r-moyen); }
  ol, .aide { margin: 0; padding-left: 1.3em; display: grid; gap: var(--e-2); }
  .aide { color: var(--c-texte-doux); }
  .appareils { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e-3); }
  .appareils li { display: flex; align-items: center; gap: var(--e-3); }
  .appareils span { min-width: 0; }
  .appareils li > span:first-child { flex: 1; display: grid; }
  .appareils small { color: var(--c-texte-doux); font-size: var(--t-legende); }
  .appareils button { display: inline-flex; align-items: center; gap: 6px; }
</style>
