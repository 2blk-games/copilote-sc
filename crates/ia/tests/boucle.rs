//! La boucle de questions contre une API simulée : outils, plafonds, sites vérifiés.

use std::sync::Mutex;

use anthropic::transport::mock::MockHttpClient;
use anthropic::types::messages::{Message, ToolUseBlockParam};
use ia::{demander, Demande, Erreur, Etape, Fin, Hote, Modele};
use serde_json::json;

#[derive(Default)]
struct HoteTest {
    appels: Mutex<Vec<(String, serde_json::Value)>>,
    etapes: Mutex<Vec<Etape>>,
    depenses: Mutex<Vec<f64>>,
    disque_plein: bool,
}

impl Hote for HoteTest {
    async fn outil(&self, nom: &str, entree: serde_json::Value) -> Result<String, String> {
        self.appels.lock().unwrap().push((nom.to_string(), entree));
        match nom {
            "ou_trouver" => Ok(r#"[{"lieu":"Lune A","chance_pct":12}]"#.into()),
            _ => Err(format!("outil inconnu : {nom}")),
        }
    }
    fn etape(&self, etape: Etape) {
        self.etapes.lock().unwrap().push(etape);
    }
    fn depense(&self, usd: f64) -> Result<(), String> {
        if self.disque_plein {
            return Err("disque plein".into());
        }
        self.depenses.lock().unwrap().push(usd);
        Ok(())
    }
}

fn demande() -> Demande {
    serde_json::from_value(json!({
        "question": "Où trouver de l'ouratite ?",
        "modele": "econome",
        "consignes": "Tu es l'assistant du Copilote.",
        "outils": [{
            "nom": "ou_trouver",
            "description": "Lieux où trouver un matériau.",
            "schema": {"type": "object", "properties": {"materiau": {"type": "string"}}, "required": ["materiau"]}
        }],
        "resteMoisUsd": 5.0
    }))
    .unwrap()
}

fn appel_outil(nom: &str) -> Message {
    let appel = ToolUseBlockParam::builder()
        .id("toolu_1")
        .name(nom)
        .input(json!({ "materiau": "ouratite" }))
        .build();
    let mut m = Message::mock([appel]);
    m.usage.input_tokens = 1_000;
    m.usage.output_tokens = 100;
    m
}

#[tokio::test]
async fn un_outil_puis_la_reponse() {
    let api = MockHttpClient::new();
    api.push_message(appel_outil("ou_trouver"));
    let mut fin = Message::mock("Sur la Lune A, 12 % de chance.");
    fin.usage.input_tokens = 1_200;
    fin.usage.output_tokens = 50;
    api.push_message(fin);

    let hote = HoteTest::default();
    let r = demander(&api.client(), &demande(), &hote).await.unwrap();

    assert_eq!(r.fin, Fin::Complete);
    assert_eq!(r.texte, "Sur la Lune A, 12 % de chance.");
    assert_eq!(r.outils, ["ou_trouver"]);
    assert_eq!((r.consommation.entree, r.consommation.sortie), (2_200, 150));
    assert!((r.cout_usd - (2_200.0 * 0.10 + 150.0 * 0.50) / 1e6).abs() < 1e-12);
    assert_eq!(
        hote.appels.lock().unwrap()[0].1,
        json!({ "materiau": "ouratite" })
    );

    let demandes = api.requests();
    assert_eq!(demandes.len(), 2);
    let corps: serde_json::Value = demandes[0].json();
    assert_eq!(corps["model"], "claude-haiku-5-5");
    assert_eq!(
        corps["tools"].as_array().unwrap().len(),
        1,
        "pas de recherche web sans demande"
    );
    let suite: serde_json::Value = demandes[1].json();
    let dernier = suite["messages"]
        .as_array()
        .unwrap()
        .last()
        .unwrap()
        .clone();
    assert_eq!(dernier["content"][0]["type"], "tool_result");
}

#[tokio::test]
async fn un_outil_en_echec_est_rendu_comme_erreur() {
    let api = MockHttpClient::new();
    api.push_message(appel_outil("inconnu"));
    api.push_message(Message::mock("Je n'ai pas cette information."));
    let r = demander(&api.client(), &demande(), &HoteTest::default())
        .await
        .unwrap();
    assert_eq!(r.fin, Fin::Complete);
    let suite: serde_json::Value = api.requests()[1].json();
    let dernier = suite["messages"]
        .as_array()
        .unwrap()
        .last()
        .unwrap()
        .clone();
    assert_eq!(dernier["content"][0]["is_error"], true);
}

#[tokio::test]
async fn le_web_est_limite_aux_sites_verifies() {
    let api = MockHttpClient::new();
    api.push_message(Message::mock("Réponse."));
    // L'interface ne peut pas lever la restriction : un champ en plus est ignoré.
    let mut d: Demande = serde_json::from_value(json!({
        "question": "Quoi de neuf ?", "modele": "econome", "consignes": "C.",
        "webOuvert": true, "resteMoisUsd": 5.0
    }))
    .unwrap();
    d.web = true;
    demander(&api.client(), &d, &HoteTest::default())
        .await
        .unwrap();
    let corps: serde_json::Value = api.requests()[0].json();
    let web = corps["tools"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == "web_search")
        .unwrap()
        .clone();
    assert_eq!(web["max_uses"], 3);
    // Sans quoi la limite repartirait à zéro à chaque tour d'outils.
    assert_eq!(web["allowed_callers"], json!(["direct"]));
    let domaines: Vec<&str> = web["allowed_domains"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap())
        .collect();
    let attendus: Vec<String> = ia::sites_verifies()
        .into_iter()
        .map(|s| s.domaine)
        .collect();
    assert_eq!(domaines, attendus);
}

#[tokio::test]
async fn rien_ne_part_quand_le_plafond_du_mois_est_atteint() {
    let api = MockHttpClient::new();
    let mut d = demande();
    d.reste_mois_usd = 0.0;
    let e = demander(&api.client(), &d, &HoteTest::default())
        .await
        .unwrap_err();
    assert!(matches!(e, Erreur::PlafondMois));
    assert!(api.requests().is_empty());
}

#[tokio::test]
async fn la_boucle_s_arrete_au_nombre_de_tours() {
    let api = MockHttpClient::new();
    for _ in 0..ia::TOURS_MAX {
        api.push_message(appel_outil("ou_trouver"));
    }
    let r = demander(&api.client(), &demande(), &HoteTest::default())
        .await
        .unwrap();
    assert_eq!(r.fin, Fin::Plafond);
    assert_eq!(api.requests().len(), ia::TOURS_MAX);
    assert_eq!(r.outils.len(), ia::TOURS_MAX - 1);
    let corps: serde_json::Value = api.last_request().json();
    assert_eq!(
        corps["tool_choice"]["type"], "none",
        "le dernier tour doit répondre, pas appeler un outil"
    );
}

#[tokio::test]
async fn la_question_s_arrete_quand_elle_coute_trop() {
    let api = MockHttpClient::new();
    let mut cher = appel_outil("ou_trouver");
    cher.usage.input_tokens = 200_000;
    api.push_message(cher);
    let mut d = demande();
    d.modele = Modele::Precis; // 200 000 tokens lus = 0,80 $ > 0,50 $
    let r = demander(&api.client(), &d, &HoteTest::default())
        .await
        .unwrap();
    assert_eq!(r.fin, Fin::Plafond);
    assert_eq!(api.requests().len(), 1);
}

#[tokio::test]
async fn le_cout_maximal_est_reserve_avant_l_envoi_puis_corrige() {
    let api = MockHttpClient::new();
    api.push_message(appel_outil("ou_trouver"));
    api.push_message(Message::mock("Réponse."));
    let hote = HoteTest::default();
    let r = demander(&api.client(), &demande(), &hote).await.unwrap();
    let d = hote.depenses.lock().unwrap().clone();
    assert_eq!(d.len(), 4, "réservation puis coût réel, à chaque tour");
    assert!(d[0] > d[1] && d[2] > d[1]);
    assert_eq!(d[3], r.cout_usd);
}

#[tokio::test]
async fn rien_ne_part_si_la_depense_ne_peut_pas_etre_ecrite() {
    let api = MockHttpClient::new();
    let hote = HoteTest {
        disque_plein: true,
        ..Default::default()
    };
    let e = demander(&api.client(), &demande(), &hote)
        .await
        .unwrap_err();
    assert!(matches!(e, Erreur::Registre(_)));
    assert!(api.requests().is_empty());
}

#[tokio::test]
async fn un_reste_trop_petit_raccourcit_la_reponse_ou_refuse() {
    let api = MockHttpClient::new();
    let mut d = demande();
    d.modele = Modele::Precis;
    d.reste_mois_usd = 0.005;
    let e = demander(&api.client(), &d, &HoteTest::default())
        .await
        .unwrap_err();
    assert!(matches!(e, Erreur::PlafondInsuffisant));
    assert!(api.requests().is_empty());

    api.push_message(Message::mock("Réponse."));
    d.reste_mois_usd = 0.04;
    d.web = true;
    let hote = HoteTest::default();
    demander(&api.client(), &d, &hote).await.unwrap();
    let corps: serde_json::Value = api.last_request().json();
    assert!(corps["max_tokens"].as_i64().unwrap() < 4_000);
    assert_eq!(
        corps["tools"].as_array().unwrap().len(),
        1,
        "pas de quoi payer une recherche"
    );
    assert!(hote.depenses.lock().unwrap()[0] <= 0.04 + 1e-9);
}

#[tokio::test]
async fn une_demande_sans_reponse_reste_comptee_et_n_est_pas_renvoyee() {
    let api = MockHttpClient::new();
    api.push_stall();
    let hote = HoteTest::default();
    let e = demander(&api.client(), &demande(), &hote)
        .await
        .unwrap_err();
    assert!(matches!(e, Erreur::Reseau(_)), "{e:?}");
    assert_eq!(api.requests().len(), 1);
    let d = hote.depenses.lock().unwrap().clone();
    assert_eq!(d.len(), 1);
    assert!(d[0] > 0.0);
}

#[tokio::test]
async fn un_refus_de_l_api_ne_compte_rien_et_ne_montre_pas_la_cle() {
    let api = MockHttpClient::new();
    let corps = json!({"type": "error", "error": {
        "type": "invalid_request_error", "message": "bad header x-api-key: sk-ant-api03-SECRET"}});
    api.push_json(400, corps.to_string());
    let hote = HoteTest::default();
    let e = demander(&api.client(), &demande(), &hote)
        .await
        .unwrap_err();
    assert!(!e.to_string().contains("SECRET"), "{e}");
    assert!(!format!("{e:?}").contains("SECRET"));
    assert_eq!(hote.depenses.lock().unwrap().last(), Some(&0.0));
}

#[tokio::test]
async fn une_surcharge_est_reessayee_puis_repond() {
    let api = MockHttpClient::new();
    let corps =
        json!({"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}});
    api.push_json(529, corps.to_string());
    api.push_message(Message::mock("Réponse."));
    let r = demander(&api.client(), &demande(), &HoteTest::default())
        .await
        .unwrap();
    assert_eq!(r.texte, "Réponse.");
    assert_eq!(api.requests().len(), 2);
}

#[test]
fn la_cle_ne_sort_ni_du_client_ni_de_son_erreur() {
    let c = ia::client("sk-ant-api03-SECRET").unwrap();
    assert!(!format!("{c:?}").contains("SECRET"));
    let e = ia::client("sk-ant-api03-SECRET\nautre").unwrap_err();
    assert!(!format!("{e} {e:?}").contains("SECRET"));
}
