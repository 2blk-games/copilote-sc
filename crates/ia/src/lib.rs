//! Assistant IA du Copilote : une question du joueur, envoyée à l'API Claude avec SA clé.
//!
//! Règles tenues ici, pas dans l'interface :
//! - rien ne part sans demande explicite (c'est l'app qui appelle `demander` sur un clic) ;
//! - les outils sont fournis par l'hôte et ne font que lire les données du patch ;
//! - la télémétrie du jeu n'est jamais jointe à la demande (licence du SDK CIG) ;
//! - la dépense est bornée par question et par mois : le coût maximal de chaque appel est réservé
//!   auprès de l'hôte AVANT l'envoi, puis remplacé par le coût réel.

mod confidentialite;
mod registre;
mod sources;
mod tarifs;

use std::collections::HashSet;
use std::future::Future;
use std::time::Duration;

use anthropic::types::messages::{
    AllowedCaller, CacheControl, ContentBlock, EffortLevel, Message, MessageCreateParams,
    MessageParam, OutputConfig, StopReason, TextCitation, Tool, ToolChoice, ToolChoiceNone,
    ToolInputSchema, ToolResultBlockParam, Usage, WebSearchTool20260318,
};
use anthropic::Client;
use serde::{Deserialize, Serialize};

use confidentialite::{message_sur, sans_position};
pub use registre::{mois_courant, Registre};
pub use sources::{sites_verifies, Site};
pub use tarifs::{Consommation, Modele, PRIX_RECHERCHE_WEB_USD};

/// Nombre maximal d'allers-retours avec le modèle pour une question.
pub const TOURS_MAX: usize = 6;
/// Recherches web au plus par question.
pub const RECHERCHES_MAX: i64 = 3;
/// Une question s'arrête dès que sa dépense atteint ce montant.
pub const PLAFOND_QUESTION_USD: f64 = 0.50;
/// Longueur maximale d'un résultat d'outil renvoyé au modèle (caractères).
pub const RESULTAT_OUTIL_MAX: usize = 12_000;
/// Longueur maximale d'une question (caractères).
pub const QUESTION_MAX: usize = 4_000;
const TOKENS_REPONSE_MAX: i64 = 4_000;
/// En dessous, une réponse n'aurait pas la place de dire quelque chose : on n'envoie pas.
const TOKENS_REPONSE_MIN: i64 = 500;
/// Tokens réservés par recherche web possible (ses résultats comptent comme de l'entrée).
const TOKENS_PAR_RECHERCHE: u64 = 15_000;
/// Une demande sans réponse au bout de ce temps est abandonnée.
const DELAI_APPEL: Duration = Duration::from_secs(180);
/// Attentes avant de réessayer une demande que l'API n'a pas traitée (débit, surcharge).
const REPRISES: [Duration; 2] = [Duration::from_secs(1), Duration::from_secs(3)];

/// Un outil de lecture proposé au modèle ; l'hôte l'exécute.
#[derive(Clone, Debug, Deserialize)]
pub struct DefOutil {
    pub nom: String,
    pub description: String,
    /// Schéma JSON de l'entrée.
    pub schema: serde_json::Value,
}

/// Un échange précédent du même fil, pour les questions de suite.
#[derive(Clone, Debug, Deserialize)]
pub struct Echange {
    pub question: String,
    pub reponse: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Demande {
    pub question: String,
    #[serde(default)]
    pub precedents: Vec<Echange>,
    pub modele: Modele,
    /// Autorise la recherche web pour cette question.
    #[serde(default)]
    pub web: bool,
    pub consignes: String,
    #[serde(default)]
    pub outils: Vec<DefOutil>,
    /// Ce qu'il reste du plafond mensuel au moment de la demande.
    pub reste_mois_usd: f64,
}

/// Ce que l'hôte (l'app) fournit pendant une question.
pub trait Hote: Sync {
    /// Exécute un outil de lecture et renvoie son résultat en texte.
    fn outil(
        &self,
        nom: &str,
        entree: serde_json::Value,
    ) -> impl Future<Output = Result<String, String>> + Send;
    /// Une étape visible par le joueur (« je cherche dans les missions »).
    fn etape(&self, etape: Etape);
    /// Dépense de la question à ce jour, à enregistrer tout de suite. Appelée avant chaque envoi
    /// avec le coût maximal de l'appel compris (une erreur empêche l'envoi), puis avec le coût réel.
    /// Une question arrêtée ou une app fermée en plein appel laisse donc la réservation comptée.
    fn depense(&self, usd: f64) -> Result<(), String>;
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "genre", rename_all = "snake_case")]
pub enum Etape {
    Reflexion {
        tour: usize,
    },
    Outil {
        nom: String,
        entree: serde_json::Value,
    },
    Web {
        recherches: i64,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize)]
pub struct SourceWeb {
    pub url: String,
    pub titre: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Fin {
    /// Réponse complète.
    Complete,
    /// Réponse coupée par la longueur maximale.
    Coupee,
    /// Le modèle a refusé de répondre.
    Refus,
    /// Arrêt par un plafond (tours, dépense par question ou par mois).
    Plafond,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reponse {
    pub texte: String,
    pub sources: Vec<SourceWeb>,
    /// Noms des outils de données appelés, dans l'ordre.
    pub outils: Vec<String>,
    pub consommation: Consommation,
    pub cout_usd: f64,
    pub modele: Modele,
    pub fin: Fin,
}

#[derive(Debug, thiserror::Error)]
pub enum Erreur {
    #[error("Aucune clé API enregistrée.")]
    SansCle,
    #[error("La clé API a été refusée par Anthropic. Vérifie-la dans les réglages.")]
    CleRefusee,
    #[error("Le plafond de dépense du mois est atteint.")]
    PlafondMois,
    #[error(
        "Ce qu'il reste du plafond de dépense ne suffit pas pour cette question avec ce modèle."
    )]
    PlafondInsuffisant,
    #[error("La question est trop longue.")]
    TropLongue,
    #[error("La dépense n'a pas pu être enregistrée, la question n'est pas partie : {0}")]
    Registre(String),
    #[error("Trop de demandes en peu de temps, réessaie dans une minute.")]
    Debit,
    #[error("La recherche web n'est pas activée sur ce compte API (Console Claude, réglages de l'organisation).")]
    WebDesactive,
    #[error("Pas de connexion à l'API Claude : {0}")]
    Reseau(String),
    #[error("L'API Claude a répondu par une erreur : {0}")]
    Api(String),
    #[error("Outil mal décrit : {0}")]
    Outil(String),
}

impl From<anthropic::error::CallError> for Erreur {
    fn from(e: anthropic::error::CallError) -> Self {
        use anthropic::error::CallError;
        match &e {
            CallError::Api(a) => {
                let message = a.message().unwrap_or_default().to_string();
                match a.status().as_u16() {
                    401 | 403 => Erreur::CleRefusee,
                    429 => Erreur::Debit,
                    400 if message.to_lowercase().contains("web search") => Erreur::WebDesactive,
                    code => Erreur::Api(message_sur(&format!("{code} {message}"))),
                }
            }
            CallError::Timeout(_) | CallError::Connection(_) => {
                Erreur::Reseau(message_sur(&e.to_string()))
            }
            _ => Erreur::Api(message_sur(&e.to_string())),
        }
    }
}

/// Client de l'API pour la clé du joueur. La clé ne sort pas de cette fonction.
pub fn client(cle: &str) -> Result<Client, Erreur> {
    if cle.trim().is_empty() {
        return Err(Erreur::SansCle);
    }
    Client::new(cle.trim()).map_err(|e| Erreur::Api(message_sur(&e.to_string())))
}

fn parametres(d: &Demande, recherches: i64) -> Result<MessageCreateParams, Erreur> {
    let mut messages = Vec::with_capacity(d.precedents.len() * 2 + 1);
    // L'API refuse un message vide (réponse précédente coupée avant le premier mot).
    let dits = |e: &&Echange| !e.question.trim().is_empty() && !e.reponse.trim().is_empty();
    for e in d.precedents.iter().filter(dits) {
        messages.push(MessageParam::user(e.question.as_str()));
        messages.push(MessageParam::assistant(e.reponse.as_str()));
    }
    messages.push(MessageParam::user(d.question.as_str()));

    let mut p = MessageCreateParams::new(d.modele.id(), messages, TOKENS_REPONSE_MAX)
        .system(d.consignes.as_str())
        .output_config(OutputConfig::new().effort(EffortLevel::Medium))
        // Consignes et outils sont identiques d'un appel à l'autre : relus au tarif du cache.
        .cache_control(CacheControl::ephemeral());
    for o in &d.outils {
        let schema = ToolInputSchema::try_from(o.schema.clone())
            .map_err(|e| Erreur::Outil(format!("{} : {e}", o.nom)))?;
        p = p.add_tool(Tool::new(o.nom.as_str(), schema).description(o.description.as_str()));
    }
    if recherches > 0 {
        let domaines: Vec<String> = sites_verifies().into_iter().map(|s| s.domaine).collect();
        p = p.add_tool(
            WebSearchTool20260318::new()
                .max_uses(recherches)
                .allowed_domains(domaines)
                // Appel direct : `max_uses` vaut alors pour toute la question, tours d'outils
                // compris. Lancées depuis du code (le défaut), les recherches des tours
                // précédents ne seraient pas décomptées.
                .allowed_callers(vec![AllowedCaller::Direct]),
        );
    }
    Ok(p)
}

fn lire_usage(u: &Usage) -> Consommation {
    let n = |x: i64| x.max(0) as u64;
    Consommation {
        entree: n(u.input_tokens),
        sortie: n(u.output_tokens),
        cache_ecrit: n(u.cache_creation_input_tokens.unwrap_or(0)),
        cache_lu: n(u.cache_read_input_tokens.unwrap_or(0)),
        recherches_web: u
            .server_tool_use
            .as_ref()
            .map_or(0, |s| n(s.web_search_requests)),
    }
}

/// Tokens d'un texte, comptés large : deux octets par token (le français en fait plutôt trois).
fn tokens(octets: usize) -> u64 {
    octets as u64 / 2 + 1
}

/// La taille de la prochaine demande, pour réserver son coût avant de l'envoyer.
#[derive(Clone, Copy)]
struct Taille {
    /// Déjà envoyé au tour précédent, et relu au tarif du cache si l'API l'a gardé.
    connu: u64,
    en_cache: bool,
    nouveau: u64,
}

impl Taille {
    fn conso(self, recherches: u64) -> Consommation {
        let (cache_lu, ecrit) = if self.en_cache {
            (self.connu, 0)
        } else {
            (0, self.connu)
        };
        Consommation {
            cache_lu,
            cache_ecrit: ecrit + self.nouveau + recherches * TOKENS_PAR_RECHERCHE,
            recherches_web: recherches,
            ..Default::default()
        }
    }

    /// Coût maximal de l'appel et longueur de réponse permise, ou rien si `budget` ne suffit pas.
    fn reserver(self, m: Modele, recherches: u64, budget: f64) -> Option<(f64, i64)> {
        let c = self.conso(recherches);
        let lecture = m.cout_usd(&c);
        let prix = m.prix_sortie_usd(c.demande());
        let sortie = (((budget - lecture) / prix).floor() as i64).min(TOKENS_REPONSE_MAX);
        (sortie >= TOKENS_REPONSE_MIN).then_some((lecture + sortie as f64 * prix, sortie))
    }
}

/// Envoie une demande. En cas d'échec, dit aussi si elle a pu être traitée, donc facturée.
/// Les reprises du SDK sont coupées : après un délai dépassé, elles paieraient deux fois sans
/// que ce soit compté. Ici on ne réessaie que ce que l'API a refusé de traiter.
async fn envoyer(client: &Client, p: &MessageCreateParams) -> Result<Message, (Erreur, bool)> {
    use anthropic::error::CallError;
    let mut reprises = REPRISES.iter();
    loop {
        let e = match client
            .messages()
            .create(p)
            .timeout(DELAI_APPEL)
            .max_retries(0)
            .await
        {
            Ok(m) => return Ok(m),
            Err(e) => e,
        };
        let refusee = match &e {
            CallError::Api(a) => !a.status().is_success(),
            CallError::Request(_) => true,
            CallError::Connection(c) => c.is_connect(),
            CallError::Timeout(t) => t.is_connect(),
            _ => false,
        };
        match reprises.next() {
            Some(attente) if refusee && e.is_retryable() => tokio::time::sleep(*attente).await,
            _ => return Err((e.into(), !refusee)),
        }
    }
}

fn tronquer(mut texte: String) -> String {
    if texte.len() > RESULTAT_OUTIL_MAX {
        let mut fin = RESULTAT_OUTIL_MAX;
        while !texte.is_char_boundary(fin) {
            fin -= 1;
        }
        texte.truncate(fin);
        texte.push_str("\n[résultat tronqué : précise la demande]");
    }
    texte
}

/// Pose la question et mène les allers-retours d'outils jusqu'à la réponse ou jusqu'à un plafond.
pub async fn demander(client: &Client, d: &Demande, hote: &impl Hote) -> Result<Reponse, Erreur> {
    if d.reste_mois_usd.is_nan() || d.reste_mois_usd <= 0.0 {
        return Err(Erreur::PlafondMois);
    }
    if d.question.chars().count() > QUESTION_MAX {
        return Err(Erreur::TropLongue);
    }
    let plafond = PLAFOND_QUESTION_USD.min(d.reste_mois_usd);
    let octets = serde_json::to_vec(&parametres(d, 0)?).map_or(0, |v| v.len());
    let mut taille = Taille {
        connu: 0,
        en_cache: false,
        nouveau: tokens(octets) + 1_000,
    };
    // Autant de recherches que le plafond en permet, en gardant la place d'une réponse entière.
    // La liste des outils ne change plus ensuite : l'API lie la réflexion du modèle à cette liste.
    let recherches_max = if d.web { RECHERCHES_MAX as u64 } else { 0 };
    let recherches_max = (0..=recherches_max)
        .rev()
        .find(|n| {
            matches!(taille.reserver(d.modele, *n, plafond), Some((_, s)) if s == TOKENS_REPONSE_MAX)
        })
        .unwrap_or(0);
    let avec_outils = recherches_max > 0 || !d.outils.is_empty();
    let mut params = parametres(d, recherches_max as i64)?;
    let mut conso = Consommation::default();
    let mut cout = 0.0;
    let mut sources: Vec<SourceWeb> = Vec::new();
    let mut vues: HashSet<String> = HashSet::new();
    let mut outils: Vec<String> = Vec::new();
    let mut texte = String::new();
    let mut fin = Fin::Plafond;
    // Le tour précédent s'est arrêté au milieu d'une recherche : ce tour la termine.
    let mut reprise = false;

    for tour in 1..=TOURS_MAX {
        let budget = plafond - cout;
        let recherches = recherches_max.saturating_sub(conso.recherches_web);
        let mut conclure = tour == TOURS_MAX && !reprise;
        let mut reserve = None;
        if !conclure {
            reserve = taille.reserver(d.modele, recherches, budget);
        }
        if reserve.is_none() && !reprise {
            // Dernier tour, ou plus de quoi chercher encore : répondre avec ce qui est déjà lu.
            conclure = true;
            reserve = taille.reserver(d.modele, 0, budget);
        }
        let Some((cout_max, sortie)) = reserve else {
            if tour == 1 {
                return Err(Erreur::PlafondInsuffisant);
            }
            break;
        };
        let mut envoi = params.clone().max_tokens(sortie);
        if conclure && avec_outils && tour > 1 {
            envoi = envoi.tool_choice(ToolChoice::None(ToolChoiceNone::new()));
        }

        hote.etape(Etape::Reflexion { tour });
        hote.depense(cout + cout_max).map_err(Erreur::Registre)?;
        let mut reply = match envoyer(client, &envoi).await {
            Ok(m) => m,
            Err((e, facturee)) => {
                if !facturee {
                    let _ = hote.depense(cout);
                }
                return Err(e);
            }
        };
        let u = lire_usage(&reply.usage);
        cout += d.modele.cout_usd(&u);
        // En cas d'échec d'écriture, la réservation, plus élevée, reste comptée.
        let _ = hote.depense(cout);
        conso.entree += u.entree;
        conso.sortie += u.sortie;
        conso.cache_ecrit += u.cache_ecrit;
        conso.cache_lu += u.cache_lu;
        conso.recherches_web += u.recherches_web;
        taille = Taille {
            connu: u.demande() + u.sortie,
            en_cache: u.cache_ecrit + u.cache_lu > 0,
            nouveau: 0,
        };
        if let Some(s) = &reply.usage.server_tool_use {
            if s.web_search_requests > 0 {
                hote.etape(Etape::Web {
                    recherches: s.web_search_requests,
                });
            }
        }
        for bloc in &reply.content {
            if let ContentBlock::Text(t) = bloc {
                for c in t.citations.iter().flatten() {
                    if let TextCitation::WebSearchResultLocation(w) = c {
                        if vues.insert(w.url.clone()) {
                            sources.push(SourceWeb {
                                url: w.url.clone(),
                                titre: w.title.clone(),
                            });
                        }
                    }
                }
            }
        }
        // L'API refuse les blocs de texte vides dans une demande.
        reply
            .content
            .retain(|b| !matches!(b, ContentBlock::Text(t) if t.text.is_empty()));
        let morceau = reply.text();
        if reprise {
            texte.push_str(&morceau);
        } else if !morceau.trim().is_empty() {
            texte = morceau;
        }
        reprise = matches!(reply.stop_reason, Some(StopReason::PauseTurn));

        let depasse = cout >= plafond;
        match &reply.stop_reason {
            Some(StopReason::ToolUse) if !depasse && tour < TOURS_MAX => {
                let mut resultats: Vec<ToolResultBlockParam> = Vec::new();
                for appel in reply.tool_uses() {
                    outils.push(appel.name.clone());
                    hote.etape(Etape::Outil {
                        nom: appel.name.clone(),
                        entree: appel.input.clone(),
                    });
                    resultats.push(match hote.outil(&appel.name, appel.input.clone()).await {
                        Ok(r) => {
                            let r = tronquer(sans_position(r));
                            taille.nouveau += tokens(r.len()) + 100;
                            appel.result(r)
                        }
                        Err(e) => {
                            let e = tronquer(e);
                            taille.nouveau += tokens(e.len()) + 100;
                            appel.error_result(e)
                        }
                    });
                }
                params = params
                    .add_message(reply)
                    .add_message(MessageParam::user(resultats));
            }
            Some(StopReason::PauseTurn) if !depasse && tour < TOURS_MAX => {
                params = params.add_message(reply);
            }
            Some(StopReason::EndTurn) => {
                fin = Fin::Complete;
                break;
            }
            Some(StopReason::MaxTokens) => {
                // Longueur réduite pour tenir dans le plafond : c'est lui qui a coupé.
                fin = if sortie < TOKENS_REPONSE_MAX {
                    Fin::Plafond
                } else {
                    Fin::Coupee
                };
                break;
            }
            Some(StopReason::Refusal) => {
                fin = Fin::Refus;
                break;
            }
            Some(StopReason::ToolUse | StopReason::PauseTurn) => break,
            // Raison absente ou inconnue de cette version : la réponse est peut-être incomplète.
            _ => {
                fin = Fin::Coupee;
                break;
            }
        }
    }

    Ok(Reponse {
        texte,
        sources,
        outils,
        cout_usd: cout,
        consommation: conso,
        modele: d.modele,
        fin,
    })
}
