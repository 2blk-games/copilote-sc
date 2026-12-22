<script lang="ts">
  // Trading : la page v1 (copilote-sc.html), en attendant l'écran Svelte branché sur @copilote/trading.
  // L'app lui envoie le vaisseau piloté et le solde lus par la télémétrie (message dans la même origine).
  // La page v1 reste telle quelle sur le disque : à l'ouverture, l'app lui pose l'habit « Laiton »
  // (couleurs, police, arrondis) par-dessus sa feuille de style, sans toucher à son code.
  import { etat } from '../lib/etat.svelte';

  const page = '/trading-v1/index.html';
  let cadre = $state<HTMLIFrameElement | null>(null);
  let pret = $state(false);

  $effect(() => {
    const message = { type: 'copilote-etat', vaisseau: etat.vaisseau?.nom ?? null, solde: etat.solde?.aUEC ?? null };
    if (pret && cadre?.contentWindow) cadre.contentWindow.postMessage(message, location.origin);
  });

  const HABIT = `
    :root{
      --bg:#171310; --surface:#1e1915; --raised:#2a231d; --ink:#f1e8d8; --muted:#ada190; --line:rgba(241,232,216,.11);
      --accent:#e9ac4c; --accent-soft:#382b17;
      --good:#a9d47a; --good-soft:#26301b; --warn:#e9ac4c; --warn-soft:#382b17; --bad:#f4604a; --bad-soft:#3a1a14;
      --display:'Bricolage Grotesque Variable','Segoe UI',system-ui,sans-serif;
      --body:'Bricolage Grotesque Variable','Segoe UI',system-ui,sans-serif;
      --mono:'Bricolage Grotesque Variable','Segoe UI',system-ui,sans-serif;
    }
    body{background:transparent;font-size:16px}
    .brand,.rank,.rt-title,.money .p,.livetitle,h2,.tabs button,.tile .tv{font-family:var(--display)!important;font-stretch:75%;letter-spacing:0}
    .brand small,.field label,.legend,th{text-transform:none;letter-spacing:0;font-size:13px;font-stretch:100%}
    aside{background:linear-gradient(180deg,#27211c,#1e1915);border:0;border-radius:24px;margin:0 20px 0 0;box-shadow:inset 0 1px 0 rgba(241,232,216,.06)}
    .field input,.field select,.bar select{border:0;border-radius:14px;padding:10px 14px;background:#14100d;box-shadow:inset 0 0 0 1px var(--line),inset 0 2px 6px rgba(0,0,0,.35)}
    .seg{border:0;border-radius:999px;padding:4px;gap:2px;background:rgba(241,232,216,.05)}
    .seg button{border:0;border-radius:999px;background:none}
    .seg button[aria-pressed="true"]{color:#1c150b}
    .btn{border:0;border-radius:999px;padding:10px 18px;background:rgba(241,232,216,.07);box-shadow:inset 0 0 0 1px var(--line)}
    .btn:hover{box-shadow:inset 0 0 0 1px var(--accent)}
    .tabs{border:0;gap:4px;padding:5px;border-radius:999px;background:rgba(241,232,216,.05);width:fit-content}
    .tabs button{border:0;border-radius:999px;font-size:17px;padding:9px 18px}
    .tabs button[aria-selected="true"]{background:var(--accent);color:#1c150b}
    .route,.live,.empty,.tablebox,.tile{border:0;border-radius:24px;background:linear-gradient(180deg,#27211c,#1e1915);box-shadow:inset 0 1px 0 rgba(241,232,216,.06)}
    .route{padding:18px 22px;position:relative}
    .route::before{content:'';position:absolute;left:10px;top:18px;bottom:18px;width:4px;border-radius:2px;background:var(--muted)}
    .route.c-hi::before{background:var(--good)} .route.c-mid::before{background:var(--warn)} .route.c-lo::before{background:var(--bad)}
    .live{box-shadow:inset 0 0 0 1.5px var(--accent)}
    .callout{border:0;border-radius:24px 24px 24px 6px;background:linear-gradient(180deg,#223a35,#1a2c28)}
    .tablebox{overflow:hidden} th{background:none}
    .pill{font-size:12.5px;padding:3px 10px}
    .check input{accent-color:var(--accent)}
    :focus-visible{outline-color:var(--accent)}
    *{scrollbar-width:thin;scrollbar-color:rgba(241,232,216,.2) transparent}
  `;

  function habiller() {
    const doc = cadre?.contentDocument;
    if (!doc || doc.getElementById('habit-laiton')) return;
    // La police est déjà chargée par l'app : on recopie ses règles @font-face dans la page.
    const polices = [...document.styleSheets]
      .flatMap((f) => { try { return [...f.cssRules]; } catch { return []; } })
      .filter((r): r is CSSFontFaceRule => r instanceof CSSFontFaceRule && r.style.getPropertyValue('font-family').includes('Bricolage'))
      .map((r) => r.cssText)
      .join('\n');
    const style = doc.createElement('style');
    style.id = 'habit-laiton';
    style.textContent = polices + HABIT;
    doc.head.append(style);
  }
</script>

<iframe bind:this={cadre} src={page} title="Trading (v1)" onload={() => { habiller(); pret = false; setTimeout(() => (pret = true), 1500); }}></iframe>

<style>
  iframe { width: 100%; height: calc(calc(100 * var(--vh, 1vh)) - 50px); border: 0; background: transparent; color-scheme: dark; }
</style>
