//! La liaison directe : WebTransport (HTTP/3 sur UDP) depuis une page publique du projet.
//!
//! Le navigateur n'affiche aucun avertissement : la page vient d'un site au certificat ordinaire,
//! et elle ne parle au PC que si le certificat du PC porte une des empreintes lues dans le QR code
//! (`serverCertificateHashes`). Le PC sert ensuite sa propre interface par ce canal. Rien de ce que
//! le PC envoie ne passe par le site.
//!
//! Une demande = un flux : un objet JSON, puis la réponse. `flux` répond sans fin, un événement
//! JSON par ligne.

use std::net::{Ipv4Addr, UdpSocket};
use std::sync::Arc;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};
use tokio::sync::{mpsc, Semaphore};
use tokio::task::JoinSet;
use tokio_rustls::rustls;
use wtransport::endpoint::endpoint_side::Server;
use wtransport::endpoint::IncomingSession;
use wtransport::{Connection, Endpoint, RecvStream, SendStream, ServerConfig, VarInt};

use crate::certificat::Certificats;
use crate::serveur::{diffuser, Contexte, CONNEXIONS_MAX};
use crate::{reseau, PAGE};

const DEMANDE_MAX: usize = 16 * 1024;
const DELAI: Duration = Duration::from_secs(10);
/// Flux ouverts en même temps par un téléphone : le direct, et quelques appuis.
const FLUX_MAX: usize = 16;

#[derive(Deserialize)]
#[serde(tag = "q", rename_all = "camelCase")]
enum Demande {
    Jumeler {
        code: String,
        #[serde(default)]
        nom: String,
        /// Le même téléphone rescanne : son ancien jeton.
        ancien: Option<String>,
    },
    /// L'interface du panneau, sauf si le téléphone a déjà celle de cette version.
    Page {
        #[serde(default)]
        version: String,
    },
    Session {
        jeton: String,
    },
    Commande {
        jeton: String,
        nom: String,
        #[serde(default)]
        args: Value,
    },
    Flux {
        jeton: String,
    },
}

/// Seule la page du projet peut ouvrir une liaison (et `localhost`, pour les essais).
fn origine_permise(origine: Option<&str>) -> bool {
    let Some(o) = origine else { return false };
    let publique = PAGE.splitn(4, '/').take(3).collect::<Vec<_>>().join("/");
    o == publique || o.starts_with("http://localhost:")
}

pub(crate) fn ouvrir(prise: UdpSocket, c: &Certificats) -> Result<Endpoint<Server>, String> {
    let mut tls = rustls::ServerConfig::builder_with_provider(Arc::new(
        rustls::crypto::aws_lc_rs::default_provider(),
    ))
    .with_protocol_versions(&[&rustls::version::TLS13])
    .map_err(|e| e.to_string())?
    .with_no_client_auth()
    .with_cert_resolver(c.resolveur()?);
    tls.alpn_protocols = vec![b"h3".to_vec()];
    let config = ServerConfig::builder()
        .with_bind_socket(prise)
        .with_custom_tls(tls)
        .keep_alive_interval(Some(Duration::from_secs(4)))
        .max_idle_timeout(Some(Duration::from_secs(20)))
        .map_err(|e| e.to_string())?
        .build();
    Endpoint::server(config).map_err(|e| format!("liaison directe : {e}"))
}

pub(crate) fn prise(port: u16) -> std::io::Result<UdpSocket> {
    UdpSocket::bind((Ipv4Addr::UNSPECIFIED, port))
}

pub(crate) async fn accepter(ecoute: Endpoint<Server>, c: Arc<Contexte>) {
    let places = Arc::new(Semaphore::new(CONNEXIONS_MAX));
    // Le lâcher (serveur éteint) coupe les téléphones reliés.
    let mut liaisons = JoinSet::new();
    loop {
        while liaisons.try_join_next().is_some() {}
        let entrante = ecoute.accept().await;
        if !reseau::locale(entrante.remote_address().ip()) {
            entrante.ignore();
            continue;
        }
        let Ok(place) = Arc::clone(&places).try_acquire_owned() else {
            entrante.refuse();
            continue;
        };
        let c = Arc::clone(&c);
        liaisons.spawn(async move {
            let _place = place;
            if let Some(l) = saluer(entrante).await {
                suivre(l, c).await;
            }
        });
    }
}

async fn saluer(entrante: IncomingSession) -> Option<Connection> {
    let demande = tokio::time::timeout(DELAI, entrante).await.ok()?.ok()?;
    if !origine_permise(demande.origin()) {
        demande.forbidden().await;
        return None;
    }
    demande.accept().await.ok()
}

async fn suivre(l: Connection, c: Arc<Contexte>) {
    let places = Arc::new(Semaphore::new(FLUX_MAX));
    let mut flux = JoinSet::new();
    while let Ok((envoi, lecture)) = l.accept_bi().await {
        while flux.try_join_next().is_some() {}
        let Ok(place) = Arc::clone(&places).try_acquire_owned() else {
            l.close(VarInt::from_u32(1), b"trop de demandes");
            return;
        };
        let c = Arc::clone(&c);
        flux.spawn(async move {
            let _place = place;
            repondre(envoi, lecture, &c).await;
        });
    }
}

async fn lire(mut l: RecvStream) -> Option<Demande> {
    let mut texte = Vec::new();
    let mut morceau = [0u8; 2048];
    while let Some(n) = l.read(&mut morceau).await.ok()? {
        texte.extend_from_slice(&morceau[..n]);
        if texte.len() > DEMANDE_MAX {
            return None;
        }
    }
    serde_json::from_slice(&texte).ok()
}

fn erreur(mot: &str) -> Value {
    json!({ "erreur": mot })
}

async fn repondre(mut envoi: SendStream, lecture: RecvStream, c: &Arc<Contexte>) {
    let demande = tokio::time::timeout(DELAI, lire(lecture))
        .await
        .ok()
        .flatten();
    let reponse = match demande {
        None => erreur("demande_illisible"),
        Some(Demande::Jumeler { code, nom, ancien }) => {
            let ancien = ancien.and_then(|j| c.registre.reconnaitre(&j));
            match c.registre.jumeler(&code, &nom, ancien.as_deref()) {
                Ok(jeton) => json!({ "jeton": jeton }),
                Err(mot) => erreur(mot),
            }
        }
        Some(Demande::Page { version }) => page(c, &version),
        Some(Demande::Session { jeton }) => {
            json!({ "jumele": c.registre.reconnaitre(&jeton).is_some() })
        }
        Some(Demande::Commande { jeton, nom, args }) => {
            if c.registre.reconnaitre(&jeton).is_none() {
                erreur("pas_jumele")
            } else {
                match c.moteur.appeler(nom, args).await {
                    Ok(v) => json!({ "ok": v }),
                    Err(e) => erreur(&e),
                }
            }
        }
        Some(Demande::Flux { jeton }) => match c.registre.reconnaitre(&jeton) {
            Some(id) => return couler(envoi, Arc::clone(c), id).await,
            None => erreur("pas_jumele"),
        },
    };
    let _ = envoi.write_all(reponse.to_string().as_bytes()).await;
    let _ = envoi.finish().await;
}

fn page(c: &Contexte, connue: &str) -> Value {
    let version = env!("CARGO_PKG_VERSION");
    let texte = |f: &str| {
        c.moteur
            .fichier(f)
            .and_then(|f| String::from_utf8(f.octets).ok())
    };
    match (texte("panneau/panneau.js"), texte("panneau/panneau.css")) {
        (Some(js), Some(css)) => {
            // L'empreinte plutôt que la version seule : une préversion garde le même numéro.
            let version = format!("{version}-{}", crate::empreinte(&format!("{js}{css}")));
            if version == connue {
                json!({ "version": version })
            } else {
                json!({ "version": version, "js": js, "css": css })
            }
        }
        _ => erreur("page_absente"),
    }
}

async fn couler(mut envoi: SendStream, c: Arc<Contexte>, id: String) {
    let (tx, mut rx) = mpsc::channel(4);
    // Où retrouver ce PC plus tard, même si la box lui change son adresse ou si le certificat tourne.
    let _ = tx.try_send(("acces", c.acces().to_string()));
    let source = tokio::spawn(diffuser(c, id, tx));
    while let Some((nom, donnees)) = rx.recv().await {
        let ligne = format!("{{\"e\":\"{nom}\",\"d\":{donnees}}}\n");
        if envoi.write_all(ligne.as_bytes()).await.is_err() {
            break;
        }
    }
    source.abort();
    let _ = envoi.finish().await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seule_la_page_du_projet_ouvre_une_liaison() {
        assert!(origine_permise(Some("https://2blk-games.github.io")));
        assert!(origine_permise(Some("http://localhost:4000")));
        for o in [
            "https://2blk-games.github.io.autre.fr",
            "https://exemple.fr",
            "http://localhost.exemple.fr",
            "null",
        ] {
            assert!(!origine_permise(Some(o)), "{o}");
        }
        assert!(!origine_permise(None));
    }
}
