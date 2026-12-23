<script lang="ts">
  // La page v1 du trading (copilote-sc.html), montrée onglet par onglet : l'app porte le titre et les onglets,
  // la page ne montre que le contenu demandé (`onglet`), avec ou sans son volet de réglages.
  // L'app lui envoie le vaisseau piloté et le solde lus par la télémétrie (message dans la même origine).
  // La page v1 reste telle quelle sur le disque : à l'ouverture, l'app lui pose l'habit « Verrière »
  // (couleurs, police, arrondis) par-dessus sa feuille de style, sans toucher à son code
  // (seul le lien vers Google Fonts a été retiré : l'app a sa police et n'appelle rien d'autre que UEX et le wiki).
  import { etat } from '../lib/etat.svelte';

  let { onglet, reglages = true }: { onglet: 'routes' | 'plans' | 'mine' | 'journal' | 'doc'; reglages?: boolean } = $props();

  const page = '/trading-v1/index.html';
  let cadre = $state<HTMLIFrameElement | null>(null);
  let pret = $state(false);

  $effect(() => {
    const message = { type: 'copilote-etat', vaisseau: etat.vaisseau?.nom ?? null, solde: etat.solde?.aUEC ?? null };
    if (pret && cadre?.contentWindow) cadre.contentWindow.postMessage(message, location.origin);
  });

  const HABIT = `
    :root{
      --bg:#060a15; --surface:#0c1526; --raised:#1a2a47; --ink:#eaf2ff; --muted:#93a4bf; --line:rgba(140,185,255,.17);
      --accent:#7fd0ff; --accent-soft:#12304a;
      --good:#6fe3b0; --good-soft:#0f2f26; --warn:#ffc35a; --warn-soft:#3a2c10; --bad:#ff6b84; --bad-soft:#3a1220;
      --display:'Archivo Variable','Segoe UI',system-ui,sans-serif;
      --body:'Archivo Variable','Segoe UI',system-ui,sans-serif;
      --mono:'Archivo Variable','Segoe UI',system-ui,sans-serif;
    }
    body{background:transparent;font-size:16px}
    .tabs,.brand{display:none!important}
    body.sans-reglages aside{display:none} body.sans-reglages .app{grid-template-columns:minmax(0,1fr)}
    main{padding-top:0!important}
    .brand,.rank,.rt-title,.money .p,.livetitle,h2,.tabs button,.tile .tv{font-family:var(--display)!important;font-stretch:86%;letter-spacing:0}
    .brand small,.field label,.legend,th{text-transform:none;letter-spacing:0;font-size:13px;font-stretch:100%}
    aside{background:linear-gradient(180deg,rgba(22,36,62,.78),rgba(12,21,38,.78));border:0;border-radius:8px;margin:0 20px 0 0;box-shadow:inset 0 0 0 1px rgba(140,185,255,.17)}
    .field input,.field select,.bar select{border:0;border-radius:6px;padding:10px 14px;background:#081020;box-shadow:inset 0 0 0 1px var(--line),inset 0 2px 6px rgba(0,0,0,.35)}
    .seg{border:0;border-radius:6px;padding:4px;gap:2px;background:rgba(140,185,255,.05)}
    .seg button{border:0;border-radius:4px;background:none}
    .seg button[aria-pressed="true"]{color:#04121e}
    .btn{border:0;border-radius:6px;padding:10px 18px;background:rgba(140,185,255,.07);box-shadow:inset 0 0 0 1px var(--line)}
    .btn:hover{box-shadow:inset 0 0 0 1px var(--accent)}
    .tabs{border:0;gap:4px;padding:4px;border-radius:6px;background:rgba(140,185,255,.05);width:fit-content}
    .tabs button{border:0;border-radius:4px;font-size:15px;padding:8px 16px}
    .tabs button[aria-selected="true"]{background:var(--accent);color:#04121e}
    .route,.live,.empty,.tablebox,.tile{border:0;border-radius:8px;background:linear-gradient(180deg,rgba(22,36,62,.78),rgba(12,21,38,.78));box-shadow:inset 0 0 0 1px rgba(140,185,255,.17)}
    .route{padding:18px 22px;position:relative}
    .route::before{content:'';position:absolute;left:10px;top:18px;bottom:18px;width:4px;border-radius:2px;background:var(--muted)}
    .route.c-hi::before{background:var(--good)} .route.c-mid::before{background:var(--warn)} .route.c-lo::before{background:var(--bad)}
    .live{box-shadow:inset 0 0 0 1.5px var(--accent)}
    .callout{border:0;border-radius:8px;background:linear-gradient(180deg,#13304a,#0e2238)}
    .tablebox{overflow:hidden} th{background:none}
    .pill{font-size:12.5px;padding:3px 10px}
    .app{height:100%;min-height:0;grid-template-columns:330px minmax(0,1fr)}
    aside,main{min-height:0;overflow:auto} main{padding:0 6px 24px 0}
    .field select,.bar select{appearance:none;padding-right:36px;background:#081020 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='9' fill='none' stroke='%237fd0ff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1.5 1.5 7 7l5.5-5.5'/%3E%3C/svg%3E") no-repeat right 13px center}
    option{background:#0b1424;color:#eaf2ff}
    input[type=number]::-webkit-inner-spin-button{display:none}
    .row2{align-items:start} .row2 .field:nth-child(3){grid-column:1/-1}
    .check{align-items:center;gap:10px}
    .check input{appearance:none;flex:none;position:relative;width:36px;height:20px;margin:0;border-radius:999px;background:rgba(140,185,255,.2);cursor:pointer}
    .check input::before{content:'';position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#cfdbee}
    .check input:checked{background:rgba(111,227,176,.4)} .check input:checked::before{transform:translateX(16px);background:var(--good)}
    :focus-visible{outline-color:var(--accent)}
    *{scrollbar-width:thin;scrollbar-color:rgba(140,185,255,.2) transparent}
  `;

  /** Montre l'onglet demandé de la page (elle garde ses propres boutons, cachés). */
  function montrer() {
    const doc = cadre?.contentDocument;
    doc?.body?.classList.toggle('sans-reglages', !reglages);
    doc?.getElementById(`t-${onglet}`)?.click();
  }
  $effect(() => { void onglet; void reglages; montrer(); });

  function habiller() {
    const doc = cadre?.contentDocument;
    if (!doc || doc.getElementById('habit-verriere')) return;
    // La police est déjà chargée par l'app : on recopie ses règles @font-face dans la page.
    const polices = [...document.styleSheets]
      .flatMap((f) => { try { return [...f.cssRules]; } catch { return []; } })
      .filter((r): r is CSSFontFaceRule => r instanceof CSSFontFaceRule && r.style.getPropertyValue('font-family').includes('Archivo'))
      .map((r) => r.cssText)
      .join('\n');
    const style = doc.createElement('style');
    style.id = 'habit-verriere';
    style.textContent = polices + HABIT;
    doc.head.append(style);
    // « Suivi en direct » de la v1 : l'app lit déjà le jeu (solde, vaisseau, Bilan de session). Le bloc ne sert plus
    // qu'au carnet de ventes de la page : il va dans son onglet Journal, et revient en tête une fois le dossier relié
    // (il dit alors où revendre ce qui est en soute).
    const bloc = doc.querySelector<HTMLElement>('.live'), bouton = doc.getElementById('liveconnect'), carnet = doc.getElementById('v-journal');
    const routes = bloc?.parentElement, suivant = bloc?.nextSibling ?? null;
    if (!bloc || !bouton || !carnet || !routes) return;
    const ranger = () => (bouton.hidden ? routes.insertBefore(bloc, suivant) : carnet.prepend(bloc));
    ranger();
    new MutationObserver(ranger).observe(bouton, { attributes: true, attributeFilter: ['hidden'] });
  }
</script>

<iframe bind:this={cadre} src={page} title="Trading (v1)" onload={() => { habiller(); montrer(); pret = false; setTimeout(() => (pret = true), 1500); }}></iframe>

<style>
  iframe { flex: 1; min-height: 0; width: 100%; height: 100%; display: block; border: 0; background: transparent; color-scheme: dark; }
</style>
