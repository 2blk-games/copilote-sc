//! Le serveur vu d'un téléphone : vraies connexions TLS sur la boucle locale.

use std::io::{BufRead, BufReader};
use std::sync::Arc;
use std::time::Duration;

use serde_json::{json, Value};
use telephone::{demarrer, Diffusion, Fichier, Moteur, Registre, Reponse, Serveur};

struct Faux;

impl Moteur for Faux {
    fn fichier(&self, chemin: &str) -> Option<Fichier> {
        matches!(chemin, "telephone.html" | "assets/a.js" | "index.html").then(|| Fichier {
            octets: chemin.as_bytes().to_vec(),
            type_mime: "text/html".into(),
        })
    }
    fn appeler(&self, commande: String, arguments: Value) -> Reponse {
        Box::pin(async move {
            match commande.as_str() {
                "echo" => Ok(arguments),
                _ => Err("refusée".to_owned()),
            }
        })
    }
}

/// Un serveur à la fois : ils prennent le premier port libre d'une même courte liste, donc celui d'un
/// test éteint serait repris par son voisin, qui le ferait croire encore ouvert.
static TOUR: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

struct Banc {
    serveur: Serveur,
    registre: Arc<Registre>,
    diffusion: Arc<Diffusion>,
    client: ureq::Agent,
    _tour: tokio::sync::MutexGuard<'static, ()>,
}

async fn banc(nom: &str) -> Banc {
    let tour = TOUR.lock().await;
    let d = std::env::temp_dir().join(format!("copilote-tel-{nom}-{}", std::process::id()));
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
    let client = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .proxy(None)
        .timeout_global(Some(Duration::from_secs(10)))
        // Certificat fait maison : le téléphone l'accepte à la main, le test aussi.
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .disable_verification(true)
                .build(),
        )
        .build()
        .into();
    Banc {
        serveur,
        registre,
        diffusion,
        client,
        _tour: tour,
    }
}

impl Banc {
    fn url(&self, chemin: &str) -> String {
        format!("https://127.0.0.1:{}{chemin}", self.serveur.port)
    }
    fn lire(&self, chemin: &str) -> u16 {
        self.client
            .get(self.url(chemin))
            .call()
            .unwrap()
            .status()
            .as_u16()
    }
    fn envoyer(
        &self,
        chemin: &str,
        origine: &str,
        biscuit: &str,
        corps: Value,
    ) -> (u16, Value, Option<String>) {
        let mut r = self
            .client
            .post(self.url(chemin))
            .header("origin", origine)
            .header("cookie", biscuit)
            .header("content-type", "application/json")
            .send(corps.to_string())
            .unwrap();
        let b = r
            .headers()
            .get("set-cookie")
            .map(|v| v.to_str().unwrap().to_owned());
        let texte = r.body_mut().read_to_string().unwrap();
        (
            r.status().as_u16(),
            serde_json::from_str(&texte).unwrap_or_default(),
            b,
        )
    }
    fn origine(&self) -> String {
        self.url("")
    }
    fn jumeler(&self) -> String {
        let code = self.registre.nouveau_code();
        let (s, _, b) = self.envoyer(
            "/api/jumeler",
            &self.origine(),
            "",
            json!({ "code": code, "nom": "Pixel" }),
        );
        assert_eq!(s, 200);
        let b = b.unwrap();
        for mot in ["Secure", "HttpOnly", "SameSite=Strict"] {
            assert!(b.contains(mot));
        }
        b.split(';').next().unwrap().to_owned()
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn rien_sans_appairage_ni_depuis_un_autre_site() {
    let b = banc("refus").await;
    tokio::task::spawn_blocking(move || {
        assert_eq!(b.lire("/"), 200);
        assert_eq!(b.lire("/assets/a.js"), 200);
        // La page du PC ne sort jamais.
        assert_eq!(b.lire("/index.html"), 404);
        assert_eq!(b.lire("/assets/../index.html"), 404);
        assert_eq!(b.lire("/api/flux"), 401);
        let o = b.origine();
        assert_eq!(b.envoyer("/api/commande/echo", &o, "", json!({})).0, 401);
        let faux = json!({ "code": "faux" });
        assert_eq!(b.envoyer("/api/jumeler", &o, "", faux).0, 403);

        let biscuit = b.jumeler();
        let (s, v, _) = b.envoyer("/api/commande/echo", &o, &biscuit, json!({ "a": 1 }));
        assert_eq!((s, v), (200, json!({ "a": 1 })));
        assert_eq!(
            b.envoyer("/api/commande/autre", &o, &biscuit, json!({})).0,
            422
        );
        // Une page piégée ouverte sur le téléphone, ou un nom de domaine qui pointe vers le PC.
        let mal = "https://mechant.example";
        assert_eq!(
            b.envoyer("/api/commande/echo", mal, &biscuit, json!({})).0,
            403
        );
        let r = b
            .client
            .get(b.url("/api/session"))
            .header("host", "mechant.example")
            .call()
            .unwrap();
        assert_eq!(r.status().as_u16(), 403);
    })
    .await
    .unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn le_flux_pousse_l_etat_et_se_ferme_quand_on_retire_le_telephone() {
    let b = banc("flux").await;
    tokio::task::spawn_blocking(move || {
        b.diffusion.etat.send_replace(r#"{"mode":"demo"}"#.into());
        let biscuit = b.jumeler();
        let r = b
            .client
            .get(b.url("/api/flux"))
            .header("cookie", &biscuit)
            .call()
            .unwrap();
        assert_eq!(r.status().as_u16(), 200);
        let mut lignes = BufReader::new(r.into_body().into_reader())
            .lines()
            .map_while(Result::ok);
        let mut jusqu_a = |mot: &str| {
            assert!(
                lignes.any(|l| l.contains(mot)),
                "flux fermé avant « {mot} »"
            )
        };
        jusqu_a(r#"{"mode":"demo"}"#);
        b.diffusion.etat.send_replace(r#"{"mode":"live"}"#.into());
        jusqu_a(r#"{"mode":"live"}"#);
        b.registre.regler_actions(false).unwrap();
        jusqu_a(r#""actions":false"#);
        let a = b.registre.appareils();
        assert!(a[0].connecte);
        b.registre.retirer(&a[0].id).unwrap();
        jusqu_a("event: retire");
        assert_eq!(lignes.last().as_deref().unwrap_or(""), "");
        let o = b.origine();
        assert_eq!(
            b.envoyer("/api/commande/echo", &o, &biscuit, json!({})).0,
            401
        );
    })
    .await
    .unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn eteindre_coupe_les_telephones() {
    let b = banc("arret").await;
    let port = b.serveur.port;
    drop(b.serveur);
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert!(std::net::TcpStream::connect(("127.0.0.1", port)).is_err());
}
