//! Le panneau du téléphone sans Windows ni le jeu, avec le vrai serveur :
//!   cargo run -p telephone --example vitrine -- app/dist scene.json carnet.json
//! `scene.json` est un `EtatDirect`, relu toutes les 250 ms (le changer change le panneau).
//! Écrit l'adresse d'appairage, puis chaque commande reçue. Voir outils/apercu/telephone.mjs.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use serde_json::{json, Value};
use telephone::{demarrer, Diffusion, Fichier, Moteur, Registre, Reponse};

struct Vitrine {
    dist: PathBuf,
    /// Fichier relu à chaque demande : l'aperçu peut changer ce que le jeu propose.
    actions: String,
}

impl Moteur for Vitrine {
    fn fichier(&self, chemin: &str) -> Option<Fichier> {
        let type_mime = match chemin.rsplit('.').next()? {
            "html" => "text/html; charset=utf-8",
            "js" => "text/javascript",
            "css" => "text/css",
            "woff2" => "font/woff2",
            "svg" => "image/svg+xml",
            "png" => "image/png",
            _ => "application/json",
        };
        Some(Fichier {
            octets: std::fs::read(self.dist.join(chemin)).ok()?,
            type_mime: type_mime.into(),
        })
    }
    fn appeler(&self, commande: String, arguments: Value) -> Reponse {
        println!("commande {commande} {arguments}");
        let r = match commande.as_str() {
            "actions_jeu" => Ok(serde_json::from_str(&lire(&self.actions)).unwrap_or_default()),
            "declencher_action" => Ok(json!("ok")),
            "copier_etape" => Ok(Value::Null),
            "minuteur" => Ok(Value::Null),
            _ => Err("commande réservée au PC".to_owned()),
        };
        Box::pin(async move { r })
    }
}

fn lire(f: &str) -> String {
    std::fs::read_to_string(f).unwrap_or_else(|_| "null".into())
}

#[tokio::main]
async fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let [dist, scene, carnet, actions] = &a[..] else {
        eprintln!("vitrine <dist> <scene.json> <carnet.json> <actions.json>");
        std::process::exit(2);
    };
    // `VITRINE_DOSSIER` : garder téléphones et certificats d'un lancement à l'autre.
    let dossier = std::env::var_os("VITRINE_DOSSIER").map_or_else(
        || std::env::temp_dir().join(format!("copilote-vitrine-{}", std::process::id())),
        PathBuf::from,
    );
    let registre = Arc::new(Registre::ouvrir(dossier.join("telephone.json")));
    let diffusion = Arc::new(Diffusion::default());
    let moteur = Vitrine {
        dist: dist.into(),
        actions: actions.clone(),
    };
    let serveur = demarrer(
        &dossier,
        Arc::clone(&registre),
        Arc::clone(&diffusion),
        Arc::new(moteur),
    )
    .await
    .expect("serveur");
    let code = registre.nouveau_code();
    println!("directe {}", serveur.invitation(&code));
    println!("adresse https://127.0.0.1:{}/#{code}", serveur.port);
    loop {
        for (canal, f) in [(&diffusion.etat, scene), (&diffusion.carnet, carnet)] {
            let t = lire(f).trim().to_owned();
            canal.send_if_modified(|v| std::mem::replace(v, t.clone()) != t);
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    }
}
