//! Le serveur HTTPS du panneau : les fichiers de l'interface, l'appairage, le flux de l'état en
//! direct (SSE) et les commandes du téléphone.
//!
//! Des événements SSE plutôt qu'un WebSocket : rien de plus à embarquer, le navigateur se
//! reconnecte seul, et tout marche avec un certificat accepté à la main.

use std::convert::Infallible;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use axum::body::{Body, Bytes};
use axum::extract::{DefaultBodyLimit, Path as Chemin, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode, Uri};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use hyper_util::rt::{TokioIo, TokioTimer};
use hyper_util::service::TowerToHyperService;
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tokio::sync::{mpsc, watch, Semaphore};
use tokio::task::{AbortHandle, JoinSet};
use tokio_rustls::TlsAcceptor;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;

use crate::certificat::{self, Certificats};
use crate::registre::Registre;
use crate::{direct, reseau, Moteur, PAGE, PORT};

const COOKIE: &str = "copilote_tel";
/// Un signe de vie, pour que le téléphone sache vite que le PC ne répond plus.
const BATTEMENT: Duration = Duration::from_secs(4);
/// Un téléphone qui ne lit plus rien pendant ce temps est tenu pour parti.
const SOURD: Duration = Duration::from_secs(20);
pub(crate) const CONNEXIONS_MAX: usize = 48;
/// La page ne charge que ce que le PC lui sert, et ne parle qu'à lui.
const CSP: &str = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/// Ce que l'app diffuse aux téléphones. Chaque canal garde la dernière valeur, en JSON : un
/// téléphone lent saute des états, il ne prend jamais de retard.
pub struct Diffusion {
    pub etat: watch::Sender<String>,
    pub carnet: watch::Sender<String>,
}

impl Default for Diffusion {
    fn default() -> Self {
        Self {
            etat: watch::Sender::new("null".into()),
            carnet: watch::Sender::new("null".into()),
        }
    }
}

pub(crate) struct Contexte {
    pub registre: Arc<Registre>,
    pub diffusion: Arc<Diffusion>,
    pub moteur: Arc<dyn Moteur>,
    pub certificats: Certificats,
    pub port: u16,
}

impl Contexte {
    /// Où joindre ce PC, et les empreintes de ses certificats pour l'année qui vient.
    pub fn acces(&self) -> Value {
        json!({ "hotes": reseau::hotes(), "port": self.port, "empreintes": self.certificats.empreintes() })
    }
}

type Ctx = State<Arc<Contexte>>;

/// Le serveur en marche. Le lâcher coupe tout, téléphones connectés compris.
pub struct Serveur {
    pub port: u16,
    contexte: Arc<Contexte>,
    taches: [AbortHandle; 2],
}

impl Serveur {
    /// L'adresse du QR code pour la page publique : où joindre le PC, le code, et l'empreinte de
    /// ses certificats du moment. Après le « # », donc jamais envoyée au site. Les premières cartes
    /// réseau y sont toutes : le téléphone trouve seul la bonne.
    pub fn invitation(&self, code: &str) -> String {
        let ips: Vec<String> = reseau::adresses()
            .iter()
            .take(3)
            .map(|a| a.ip.to_string())
            .collect();
        let ips = ips.join(",");
        let e = self.contexte.certificats.empreintes();
        format!(
            "{PAGE}#{ips}.{}.{code}.{}",
            self.port,
            e[..e.len().min(2)].join(".")
        )
    }
}

impl Drop for Serveur {
    fn drop(&mut self) {
        for t in &self.taches {
            t.abort();
        }
    }
}

fn erreur(code: StatusCode, mot: &str) -> Response {
    (code, Json(json!({ "erreur": mot }))).into_response()
}

/// L'hôte demandé est une adresse IP (ou localhost) : un nom de domaine qui pointerait vers ce PC
/// (attaque « DNS rebinding ») est refusé.
fn hote_permis(h: &HeaderMap) -> Option<&str> {
    let hote = h.get(header::HOST)?.to_str().ok()?;
    let nom = hote.rsplit_once(':').map_or(hote, |(n, _)| n);
    (nom == "localhost" || nom.parse::<Ipv4Addr>().is_ok()).then_some(hote)
}

/// Une demande qui change quelque chose doit venir de notre propre page.
fn origine_permise(h: &HeaderMap, hote: &str) -> bool {
    h.get(header::ORIGIN)
        .and_then(|o| o.to_str().ok())
        .is_some_and(|o| o == format!("https://{hote}"))
}

async fn garde(q: Request, suite: Next) -> Response {
    let permis = hote_permis(q.headers()).is_some_and(|h| {
        matches!(*q.method(), Method::GET | Method::HEAD) || origine_permise(q.headers(), h)
    });
    if !permis {
        return erreur(StatusCode::FORBIDDEN, "origine_refusee");
    }
    let mut r = suite.run(q).await;
    let e = r.headers_mut();
    for (nom, valeur) in [
        (header::CONTENT_SECURITY_POLICY, CSP),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::REFERRER_POLICY, "no-referrer"),
    ] {
        e.insert(nom, HeaderValue::from_static(valeur));
    }
    e.entry(header::CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    r
}

fn jeton(h: &HeaderMap) -> Option<&str> {
    h.get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix(COOKIE)?.strip_prefix('='))
}

fn appareil(c: &Contexte, h: &HeaderMap) -> Option<String> {
    c.registre.reconnaitre(jeton(h)?)
}

/// Les fichiers de l'interface. Seuls la page du téléphone et ses morceaux sortent, jamais la page
/// du PC. Ils ne contiennent rien de personnel : pas besoin d'être appairé pour les lire.
async fn fichiers(State(c): Ctx, uri: Uri) -> Response {
    let chemin = match uri.path().trim_start_matches('/') {
        "" => "telephone.html",
        p if p.starts_with("assets/") || p.starts_with("telephone/") => p,
        _ => return erreur(StatusCode::NOT_FOUND, "introuvable"),
    };
    if chemin.contains("..") || chemin.contains('\\') {
        return erreur(StatusCode::NOT_FOUND, "introuvable");
    }
    let Some(f) = c.moteur.fichier(chemin) else {
        return erreur(StatusCode::NOT_FOUND, "introuvable");
    };
    // Les morceaux portent une empreinte dans leur nom : le téléphone peut les garder.
    let cache = if chemin.starts_with("assets/") {
        "public, max-age=31536000, immutable"
    } else {
        "no-store"
    };
    (
        [
            (header::CONTENT_TYPE, f.type_mime.as_str()),
            (header::CACHE_CONTROL, cache),
        ],
        f.octets,
    )
        .into_response()
}

#[derive(Deserialize)]
struct Jumelage {
    code: String,
    #[serde(default)]
    nom: String,
}

async fn jumeler(State(c): Ctx, h: HeaderMap, Json(j): Json<Jumelage>) -> Response {
    let ancien = appareil(&c, &h);
    match c.registre.jumeler(&j.code, &j.nom, ancien.as_deref()) {
        Ok(jeton) => {
            let biscuit = format!(
                "{COOKIE}={jeton}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Strict"
            );
            (
                [(header::SET_COOKIE, biscuit)],
                Json(json!({ "jumele": true })),
            )
                .into_response()
        }
        Err(mot) => erreur(StatusCode::FORBIDDEN, mot),
    }
}

/// Dit au téléphone s'il est appairé, sans ouvrir de flux.
async fn session(State(c): Ctx, h: HeaderMap) -> Response {
    Json(json!({ "jumele": appareil(&c, &h).is_some() })).into_response()
}

async fn commande(
    State(c): Ctx,
    Chemin(nom): Chemin<String>,
    h: HeaderMap,
    corps: Bytes,
) -> Response {
    if appareil(&c, &h).is_none() {
        return erreur(StatusCode::UNAUTHORIZED, "pas_jumele");
    }
    let arguments = if corps.is_empty() {
        Value::Null
    } else {
        match serde_json::from_slice(&corps) {
            Ok(v) => v,
            Err(_) => return erreur(StatusCode::BAD_REQUEST, "arguments_illisibles"),
        }
    };
    match c.moteur.appeler(nom, arguments).await {
        Ok(v) => Json(v).into_response(),
        Err(e) => erreur(StatusCode::UNPROCESSABLE_ENTITY, &e),
    }
}

/// `serde_json` n'écrit jamais de retour à la ligne : une donnée tient sur une ligne.
fn evenement(nom: &str, donnees: &str) -> Bytes {
    format!("event: {nom}\ndata: {donnees}\n\n").into()
}

fn infos(r: &Registre) -> String {
    // La version : après une mise à jour du PC, le téléphone recharge sa page.
    json!({ "actions": r.actions(), "version": env!("CARGO_PKG_VERSION") }).to_string()
}

/// Un événement pour un téléphone : son nom, et ses données en JSON sur une ligne.
pub(crate) type Evenement = (&'static str, String);

pub(crate) async fn diffuser(c: Arc<Contexte>, id: String, tx: mpsc::Sender<Evenement>) {
    let _presence = c.registre.presence(&id);
    let mut etat = c.diffusion.etat.subscribe();
    let mut carnet = c.diffusion.carnet.subscribe();
    let mut revision = c.registre.suivre();
    let mut battement = tokio::time::interval(BATTEMENT);
    let mut dernieres_infos = infos(&c.registre);
    etat.mark_changed();
    carnet.mark_changed();
    let mut envoi = Some(("infos", dernieres_infos.clone()));
    loop {
        if let Some(e) = envoi.take() {
            if tx.send_timeout(e, SOURD).await.is_err() {
                return;
            }
        }
        tokio::select! {
            Ok(()) = etat.changed() => {
                envoi = Some(("etat-direct", etat.borrow_and_update().clone()));
            }
            Ok(()) = carnet.changed() => {
                envoi = Some(("carnet", carnet.borrow_and_update().clone()));
            }
            Ok(()) = revision.changed() => {
                if !c.registre.connait(&id) {
                    let _ = tx.try_send(("retire", "null".into()));
                    return;
                }
                let i = infos(&c.registre);
                if i != dernieres_infos {
                    envoi = Some(("infos", i.clone()));
                    dernieres_infos = i;
                }
            }
            _ = battement.tick() => envoi = Some(("battement", "null".into())),
            () = tx.closed() => return,
        }
    }
}

async fn flux(State(c): Ctx, h: HeaderMap) -> Response {
    let Some(id) = appareil(&c, &h) else {
        return erreur(StatusCode::UNAUTHORIZED, "pas_jumele");
    };
    let (tx, rx) = mpsc::channel(4);
    tokio::spawn(diffuser(c, id, tx));
    (
        [(header::CONTENT_TYPE, "text/event-stream")],
        Body::from_stream(
            ReceiverStream::new(rx).map(|(nom, d)| Ok::<_, Infallible>(evenement(nom, &d))),
        ),
    )
        .into_response()
}

fn routes(c: Arc<Contexte>) -> Router {
    Router::new()
        .route("/api/jumeler", post(jumeler))
        .route("/api/session", get(session))
        .route("/api/flux", get(flux))
        .route("/api/commande/{nom}", post(commande))
        .fallback(get(fichiers))
        .layer(DefaultBodyLimit::max(16 * 1024))
        .layer(middleware::from_fn(garde))
        .with_state(c)
}

/// Le même numéro de port en TCP (page servie par le PC) et en UDP (liaison directe).
async fn ecouter() -> Result<(TcpListener, UdpSocket), String> {
    let mut derniere = String::new();
    for port in PORT..PORT + 6 {
        let tcp = TcpListener::bind(SocketAddr::from((Ipv4Addr::UNSPECIFIED, port))).await;
        match tcp.and_then(|t| Ok((t, direct::prise(port)?))) {
            Ok(l) => return Ok(l),
            Err(e) => derniere = e.to_string(),
        }
    }
    Err(format!(
        "aucun port libre entre {PORT} et {} : {derniere}",
        PORT + 5
    ))
}

/// Allume le serveur. `dossier` garde le certificat.
pub async fn demarrer(
    dossier: &Path,
    registre: Arc<Registre>,
    diffusion: Arc<Diffusion>,
    moteur: Arc<dyn Moteur>,
) -> Result<Serveur, String> {
    let ips: Vec<IpAddr> = reseau::adresses()
        .into_iter()
        .map(|a| a.ip.into())
        .collect();
    let tls = TlsAcceptor::from(certificat::charger(dossier, &ips)?);
    let certificats = Certificats::charger(dossier)?;
    let (ecoute, prise) = ecouter().await?;
    let port = ecoute.local_addr().map_err(|e| e.to_string())?.port();
    let ecoute_directe = direct::ouvrir(prise, &certificats)?;
    let contexte = Arc::new(Contexte {
        registre,
        diffusion,
        moteur,
        certificats,
        port,
    });
    let app = routes(Arc::clone(&contexte));
    let taches = [
        tokio::spawn(accepter(ecoute, tls, app)).abort_handle(),
        tokio::spawn(direct::accepter(ecoute_directe, Arc::clone(&contexte))).abort_handle(),
    ];
    Ok(Serveur {
        port,
        contexte,
        taches,
    })
}

async fn accepter(ecoute: TcpListener, tls: TlsAcceptor, app: Router) {
    let places = Arc::new(Semaphore::new(CONNEXIONS_MAX));
    // Le lâcher (serveur éteint) coupe les connexions en cours.
    let mut connexions = JoinSet::new();
    loop {
        while connexions.try_join_next().is_some() {}
        let (tcp, pair) = match ecoute.accept().await {
            Ok(x) => x,
            Err(_) => {
                tokio::time::sleep(Duration::from_millis(200)).await;
                continue;
            }
        };
        if !reseau::locale(pair.ip()) {
            continue;
        }
        let Ok(place) = Arc::clone(&places).try_acquire_owned() else {
            continue;
        };
        let (tls, app) = (tls.clone(), app.clone());
        connexions.spawn(async move {
            let _place = place;
            let _ = tcp.set_nodelay(true);
            let Ok(Ok(flux)) = tokio::time::timeout(Duration::from_secs(10), tls.accept(tcp)).await
            else {
                return;
            };
            let _ = hyper::server::conn::http1::Builder::new()
                .timer(TokioTimer::new())
                .header_read_timeout(Duration::from_secs(30))
                .serve_connection(TokioIo::new(flux), TowerToHyperService::new(app))
                .await;
        });
    }
}
