<script lang="ts">
  // « Méthode » : comment lire une route et d'où viennent les chiffres. Reprend la page d'aide de la v1,
  // mise à jour pour l'app (les achats et les ventes viennent du journal, plus de dossier à connecter).
</script>

<div class="methode">
  <article class="c-plaque">
    <h2>Comment lire une route</h2>
    <dl>
      <dt>Stock suffisant</dt>
      <dd>La chance de trouver de quoi charger la quantité visée. Pour les meilleures routes, l'app relit tous les relevés de stock de ce terminal depuis le dernier patch et compte combien de fois il y en avait assez. Un relevé tout récent et très fourni pèse davantage, un relevé ancien presque plus.</dd>
      <dt>Fiabilité estimée</dt>
      <dd>Affichée tant que l'historique n'est pas analysé. Elle repose seulement sur l'âge du dernier relevé.</dd>
      <dt>Profit attendu</dt>
      <dd>Le chargement attendu multiplié par la marge, plus la moitié de la marge du produit de repli sur la place restante.</dd>
      <dt>Revente possible</dt>
      <dd>La chance que l'acheteur puisse prendre ta cargaison, d'après l'historique de son niveau de remplissage : un acheteur souvent plein est pénalisé, même si son prix est le meilleur.</dd>
      <dt>Durée</dt>
      <dd>Kiosque, chargement, décollage, quantum, arrivée, déchargement. Le chargement à la main dépend du nombre de caisses : seules comptent les tailles acceptées à la fois par le vendeur, par l'acheteur et par ton vaisseau, à environ 12 secondes par caisse plus 0,6 seconde par SCU. Une ville coûte plus de temps qu'une station, qui coûte un peu plus qu'un avant-poste.</dd>
      <dt>Risque</dt>
      <dd>Faible à Stanton sur les terminaux de l'UEE, moyen aux stations de portail, élevé à Nyx et à Pyro.</dd>
      <dt>La suite sur ta session</dt>
      <dd>Tu dis combien de temps tu joues encore. L'app cherche alors la suite de trajets qui rapporte le plus dans ce temps, trajets à vide comptés, sans jamais compter deux fois le même stock. Chaque arrivée est notée aussi par ce qu'elle permet ensuite, deux trajets à l'avance : une route qui paie bien mais te laisse loin de tout passe derrière une route un peu moins bonne qui te pose devant la suivante.</dd>
      <dt>Sûr, Équilibré, Gros gain</dt>
      <dd>Le risque que tu acceptes décide des routes qui entrent dans la suite. Sûr : 70 % de chances au moins à chaque trajet, lieux sans risque. Équilibré : une chance sur deux au moins. Gros gain : tout ce que tes zones autorisent à partir de 30 %, pour un profit attendu plus haut et plus de trajets qui tournent court.</dd>
      <dt>Recalcul</dt>
      <dd>Rien n'est figé : à chaque vente, la suite est refaite avec les prix du moment, ta position et le temps qu'il reste. Un stock que tu viens de vider n'est plus proposé pendant une heure et demie, par prudence : l'app ne sait pas à quel rythme le jeu le regarnit.</dd>
    </dl>
  </article>

  <article class="c-plaque">
    <h2>Ce que l'app apprend de tes trajets</h2>
    <dl>
      <dt>Ton vaisseau</dt>
      <dd>L'app reprend le vaisseau que tu pilotes. Sa soute et sa plus grande caisse viennent d'UEX, la vitesse quantum de son propulseur d'origine vient du Star Citizen Wiki.</dd>
      <dt>Ta vitesse quantum</dt>
      <dd>Chaque saut est chronométré entre le calcul de la route et l'arrivée. L'app en tire ta vitesse réelle, propulseur compris, et s'en sert à la place de la valeur d'origine.</dd>
      <dt>Ton rythme</dt>
      <dd>Chaque vente compare la durée réelle entre l'achat et la vente à la durée prévue, et corrige peu à peu toutes les estimations.</dd>
      <dt>Tes prix</dt>
      <dd>Chaque vente dit où tombe ton vrai prix entre le plus bas et la moyenne relevés : le prix « compté prudemment » s'y règle.</dd>
      <dt>En soute</dt>
      <dd>Après un achat, l'onglet Routes montre ce que tu transportes, où le vendre au mieux, et de quoi compléter la soute sans grand détour. Si le jeu refuse la transaction, elle est annulée ici aussi.</dd>
    </dl>
    <h2>Pourquoi le stock manque si souvent</h2>
    <p>Les stocks bougent énormément : un même terminal peut passer de 1 700 SCU à zéro puis remonter dans la même journée, parce que d'autres joueurs achètent la même chose que toi. Les outils classiques affichent le dernier relevé ou une moyenne, ce qui cache cette instabilité. Les terminaux à préférer sont ceux où presque tous les relevés dépassent ta soute.</p>
  </article>

  <article class="c-plaque">
    <h2>D'où viennent les données</h2>
    <dl>
      <dt>Prix, stocks et terminaux</dt>
      <dd>L'API publique d'UEX (uexcorp.space), des relevés faits par des joueurs. Rien ne vient directement des serveurs du jeu, et rien de toi n'est envoyé à UEX.</dd>
      <dt>Fraîcheur</dt>
      <dd>L'app interroge UEX à l'ouverture de l'écran puis toutes les 30 minutes. UEX recalcule ses données une fois par heure. La dernière réponse est gardée sur ton PC : l'écran s'ouvre même si UEX est injoignable.</dd>
      <dt>Achats, ventes et sauts</dt>
      <dd>Le jeu les écrit dans son fichier Game.log, que l'app lit déjà pour son journal. Rien à connecter ici, et rien n'est écrit dans le jeu.</dd>
    </dl>
    <h2>Le bon réflexe</h2>
    <p>Choisis d'abord une route dont le stock est suffisant dans plus de 70 % des relevés. Et quand tu arrives à un terminal, un relevé envoyé à UEX avec un datarunner améliore la prévision pour ton prochain passage.</p>
  </article>
</div>

<style>
  .methode { flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: var(--e-4); align-content: start; padding-right: 6px; }
  article { display: flex; flex-direction: column; gap: var(--e-3); padding: var(--e-5); }
  h2 { margin: 0; font-size: var(--t-titre); }
  h2:not(:first-child) { margin-top: var(--e-4); }
  dl { margin: 0; display: flex; flex-direction: column; gap: 4px; }
  dt { margin-top: var(--e-3); font-weight: 600; color: var(--c-texte-fort); }
  dd, p { margin: 0; line-height: 1.5; font-size: var(--t-petit); color: var(--c-texte); }
</style>
