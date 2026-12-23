//! Assistant IA du Copilote : une question du joueur, envoyée à l'API Claude avec SA clé.
//!
//! Règles tenues ici, pas dans l'interface :
//! - rien ne part sans demande explicite (c'est l'app qui appelle `demander` sur un clic) ;
//! - les outils sont fournis par l'hôte et ne font que lire les données du patch ;
//! - la télémétrie du jeu n'est jamais jointe à la demande (licence du SDK CIG) ;
//! - la dépense est bornée par question et par mois (voir `registre`).

mod registre;
mod sources;
mod tarifs;

use std::collections::HashSet;
use std::future::Future;

use anthropic::types::messages::{
    CacheControl, ContentBlock, EffortLevel, MessageCreateParams, MessageParam, OutputConfig,
    StopReason, TextCitation, Tool, ToolInputSchema, ToolResultBlockParam, Usage,
    WebSearchTool20260318,
};
use anthropic::Client;
use serde::{Deserialize, Serialize};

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
const TOKENS_REPONSE_MAX: i64 = 4_000;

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
    /// Lève la restriction aux sites vérifiés, à la demande du joueur.
    #[serde(default)]
    pub web_ouvert: bool,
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
                    code => Erreur::Api(format!("{code} {message}")),
                }
            }
            CallError::Timeout(_) | CallError::Connection(_) => Erreur::Reseau(e.to_string()),
            _ => Erreur::Api(e.to_string()),
        }
    }
}

/// Client de l'API pour la clé du joueur. La clé ne sort pas de cette fonction.
pub fn client(cle: &str) -> Result<Client, Erreur> {
    if cle.trim().is_empty() {
        return Err(Erreur::SansCle);
    }
    Client::new(cle.trim()).map_err(|e| Erreur::Api(e.to_string()))
}

fn parametres(d: &Demande) -> Result<MessageCreateParams, Erreur> {
    let mut messages = Vec::with_capacity(d.precedents.len() * 2 + 1);
    for e in &d.precedents {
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
    if d.web {
        let mut web = WebSearchTool20260318::new().max_uses(RECHERCHES_MAX);
        if !d.web_ouvert {
            let domaines: Vec<String> = sites_verifies().into_iter().map(|s| s.domaine).collect();
            web = web.allowed_domains(domaines);
        }
        p = p.add_tool(web);
    }
    Ok(p)
}

fn ajouter(total: &mut Consommation, u: &Usage) {
    total.entree += u.input_tokens.max(0) as u64;
    total.sortie += u.output_tokens.max(0) as u64;
    total.cache_ecrit += u.cache_creation_input_tokens.unwrap_or(0).max(0) as u64;
    total.cache_lu += u.cache_read_input_tokens.unwrap_or(0).max(0) as u64;
    if let Some(s) = &u.server_tool_use {
        total.recherches_web += s.web_search_requests.max(0) as u64;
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
    if d.reste_mois_usd <= 0.0 {
        return Err(Erreur::PlafondMois);
    }
    let plafond = PLAFOND_QUESTION_USD.min(d.reste_mois_usd);
    let mut params = parametres(d)?;
    let mut conso = Consommation::default();
    let mut sources: Vec<SourceWeb> = Vec::new();
    let mut vues: HashSet<String> = HashSet::new();
    let mut outils: Vec<String> = Vec::new();
    let mut texte = String::new();
    let mut fin = Fin::Plafond;

    for tour in 1..=TOURS_MAX {
        hote.etape(Etape::Reflexion { tour });
        let mut reply = client.messages().create(&params).await?;
        ajouter(&mut conso, &reply.usage);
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
        if !morceau.trim().is_empty() {
            texte = morceau;
        }

        let depasse = d.modele.cout_usd(&conso) >= plafond;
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
                        Ok(r) => appel.result(tronquer(r)),
                        Err(e) => appel.error_result(e),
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
                fin = Fin::Coupee;
                break;
            }
            Some(StopReason::Refusal) => {
                fin = Fin::Refus;
                break;
            }
            _ => break,
        }
    }

    Ok(Reponse {
        texte,
        sources,
        outils,
        cout_usd: d.modele.cout_usd(&conso),
        consommation: conso,
        modele: d.modele,
        fin,
    })
}
