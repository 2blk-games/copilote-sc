//! La liaison directe vue d'un téléphone : un vrai client WebTransport qui, comme un navigateur, ne
//! reconnaît le PC qu'à l'empreinte de son certificat.

use std::sync::Arc;
use std::time::Duration;

use serde_json::{json, Value};
use telephone::{demarrer, Diffusion, Fichier, Moteur, Registre, Reponse, Serveur, PAGE};
use wtransport::endpoint::ConnectOptions;
use wtransport::tls::Sha256Digest;
use wtransport::{ClientConfig, Connection, Endpoint, RecvStream};

struct Faux;

impl Moteur for Faux {
    fn fichier(&self, chemin: &str) -> Option<Fichier> {
        chemin.starts_with("panneau/").then(|| Fichier {
            octets: chemin.as_bytes().to_vec(),
            type_mime: "text/plain".into(),
        })
    }
    fn appeler(&self, commande: String, arguments: Value) -> Reponse {
        Box::pin(async move {
            match commande.as_str() {
                "echo" => Ok(arguments),
                _ => Err("commande réservée au PC".to_owned()),
            }
        })
    }
}

struct Banc {
    serveur: Serveur,
    registre: Arc<Registre>,
    diffusion: Arc<Diffusion>,
}

async fn banc() -> Banc {
    let d = std::env::temp_dir().join(format!("copilote-direct-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    let registre = Arc::new(Registre::ouvrir(d.join("telephone.json")));
    let diffusion = Arc::new(Diffusion::default());
    let serveur = demarrer(
        &d,
        Arc::clone(&registre),
        Arc::clone(&diffusion),
        Arc::new(Faux),
    )
    .await
    .unwrap();
    Banc {
        serveur,
        registre,
        diffusion,
    }
}

fn empreintes(b: &Banc) -> Vec<Sha256Digest> {
    use base64::Engine;
    let i = b.serveur.invitation("code");
    i.rsplit('.')
        .take(2)
        .map(|e| {
            let o = base64::engine::general_purpose::URL_SAFE_NO_PAD
                .decode(e)
                .unwrap();
            Sha256Digest::new(o.try_into().unwrap())
        })
        .collect()
}

async fn joindre(b: &Banc, e: Vec<Sha256Digest>, origine: &str) -> Option<Connection> {
    let config = ClientConfig::builder()
        .with_bind_address("127.0.0.1:0".parse().unwrap())
        .with_server_certificate_hashes(e)
        .build();
    let options = ConnectOptions::builder(format!("https://127.0.0.1:{}/", b.serveur.port))
        .add_header("origin", origine)
        .build();
    let client = Endpoint::client(config).unwrap();
    let c = client.connect(options);
    match tokio::time::timeout(Duration::from_secs(5), c).await {
        Ok(Ok(c)) => Some(c),
        e => {
            // Lisible si le test échoue ; attendu pour les refus.
            println!("liaison refusée : {e:?}");
            None
        }
    }
}

async fn ouvrir(c: &Connection, demande: Value) -> RecvStream {
    let (mut e, l) = c.open_bi().await.unwrap().await.unwrap();
    e.write_all(demande.to_string().as_bytes()).await.unwrap();
    e.finish().await.unwrap();
    l
}

async fn demander(c: &Connection, demande: Value) -> Value {
    let mut l = ouvrir(c, demande).await;
    let (mut t, mut m) = (Vec::new(), [0; 1024]);
    while let Some(n) = l.read(&mut m).await.unwrap() {
        t.extend_from_slice(&m[..n]);
    }
    serde_json::from_slice(&t).unwrap()
}

/// Lit le flux jusqu'à voir `mot`, ou jusqu'à sa fin.
async fn attendre(l: &mut RecvStream, vu: &mut String, mot: &str) -> bool {
    let lecture = async {
        let mut m = [0; 4096];
        while !vu.contains(mot) {
            match l.read(&mut m).await {
                Ok(Some(n)) => vu.push_str(&String::from_utf8_lossy(&m[..n])),
                _ => return false,
            }
        }
        true
    };
    tokio::time::timeout(Duration::from_secs(5), lecture)
        .await
        .unwrap_or(false)
}

#[tokio::test(flavor = "multi_thread")]
async fn la_liaison_directe_de_bout_en_bout() {
    let b = banc().await;
    let bonne = PAGE.split("/copilote-sc").next().unwrap();
    let bonnes = empreintes(&b);

    // Un autre certificat, ou une autre page : rien ne s'ouvre.
    assert!(joindre(&b, vec![Sha256Digest::new([0; 32])], bonne)
        .await
        .is_none());
    assert!(joindre(&b, bonnes.clone(), "https://exemple.fr")
        .await
        .is_none());

    let c = joindre(&b, bonnes, bonne).await.expect("liaison");
    for q in [
        json!({ "q": "commande", "jeton": "a.b", "nom": "echo", "args": 1 }),
        json!({ "q": "flux", "jeton": "a.b" }),
    ] {
        assert_eq!(demander(&c, q).await, json!({ "erreur": "pas_jumele" }));
    }
    let faux = json!({ "q": "jumeler", "code": "0", "nom": "x" });
    assert_eq!(demander(&c, faux).await["erreur"], "code_perime");
    assert_eq!(
        demander(&c, json!({ "q": "autre" })).await["erreur"],
        "demande_illisible"
    );

    let code = b.registre.nouveau_code();
    let r = demander(&c, json!({ "q": "jumeler", "code": code, "nom": "Pixel" })).await;
    let jeton = r["jeton"].as_str().unwrap().to_owned();

    // L'interface du PC, une fois : ensuite le téléphone a déjà la bonne.
    let page = demander(&c, json!({ "q": "page" })).await;
    assert_eq!(page["js"], "panneau/panneau.js");
    let encore = demander(&c, json!({ "q": "page", "version": page["version"] })).await;
    assert!(encore.get("js").is_none() && encore["version"] == page["version"]);

    let echo = json!({ "q": "commande", "jeton": jeton, "nom": "echo", "args": { "a": 1 } });
    assert_eq!(demander(&c, echo).await, json!({ "ok": { "a": 1 } }));
    let interdit = json!({ "q": "commande", "jeton": jeton, "nom": "lire_config" });
    assert_eq!(
        demander(&c, interdit).await["erreur"],
        "commande réservée au PC"
    );

    // Le même téléphone rescanne : il remplace son ancienne entrée.
    let code = b.registre.nouveau_code();
    let r = demander(
        &c,
        json!({ "q": "jumeler", "code": code, "nom": "Pixel", "ancien": jeton }),
    )
    .await;
    let jeton = r["jeton"].as_str().unwrap().to_owned();
    assert_eq!(b.registre.appareils().len(), 1);

    let mut flux = ouvrir(&c, json!({ "q": "flux", "jeton": jeton })).await;
    let mut vu = String::new();
    assert!(attendre(&mut flux, &mut vu, "\"empreintes\"").await, "{vu}");
    b.diffusion
        .etat
        .send_replace(json!({ "mode": "essai" }).to_string());
    assert!(
        attendre(
            &mut flux,
            &mut vu,
            "{\"e\":\"etat-direct\",\"d\":{\"mode\":\"essai\"}}"
        )
        .await,
        "{vu}"
    );
    assert!(b.registre.appareils()[0].connecte);

    // Retiré sur le PC : prévenu, puis coupé.
    let id = b.registre.appareils()[0].id.clone();
    b.registre.retirer(&id).unwrap();
    assert!(attendre(&mut flux, &mut vu, "\"retire\"").await, "{vu}");
    assert!(!attendre(&mut flux, &mut vu, "jamais").await);
    let apres = json!({ "q": "commande", "jeton": jeton, "nom": "echo", "args": 1 });
    assert_eq!(demander(&c, apres).await["erreur"], "pas_jumele");

    // Éteint sur le PC : la liaison tombe aussitôt.
    drop(b.serveur);
    tokio::time::timeout(Duration::from_secs(5), c.closed())
        .await
        .expect("liaison coupée");
}
