//! Boutons de sticks choisis par le joueur pour ouvrir les pages du Copilote pendant le jeu (ADR 0031).
//! La lecture est dans la crate `raccourcis` ; ici, on la règle et on transmet les appuis à
//! l'interface, qui décide quoi montrer. Rien n'est envoyé au jeu ni écrit dans Joystick Gremlin.

use std::sync::Mutex;

use ::raccourcis::manettes::{Bouton, Choix, Evenement, Geste, Lecteur, Reglage};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::raccourcis::{est_devant, noter, poignee, poser, PRINCIPALE};

/// La fenêtre du 2e écran, qui ne prend jamais le clavier.
const SECOND_ECRAN: &str = "f-ecran";

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Genre {
    Court,
    Long,
    Tenu,
}

#[derive(Deserialize)]
pub struct BoutonChoisi {
    id: String,
    /// Par exemple `js2_button67`.
    bouton: String,
    geste: Genre,
}

/// Ce que reçoit la fenêtre principale à chaque appui.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Appui {
    id: String,
    /// Le Copilote était déjà visible sur le jeu.
    devant: bool,
    /// La fenêtre du 2e écran est ouverte : elle peut montrer la page sans couvrir le jeu.
    second_ecran: bool,
}

#[derive(Clone, Serialize)]
struct Tenu {
    id: String,
    bas: bool,
}

static LECTEUR: Mutex<Option<Lecteur>> = Mutex::new(None);

/// Remplace tous les boutons suivis. `capture` : le joueur en choisit un, l'interface reçoit le
/// prochain bouton pressé (`bouton-choisi`) et les autres se taisent.
#[tauri::command]
pub async fn regler_boutons(
    app: AppHandle,
    boutons: Vec<BoutonChoisi>,
    capture: bool,
) -> Result<(), String> {
    let choix = lire(boutons)?;
    let mut lecteur = LECTEUR.lock().unwrap();
    if lecteur.is_none() {
        // Sans rien à lire, pas de fil : c'est le cas de qui joue au clavier.
        if choix.is_empty() && !capture {
            return Ok(());
        }
        *lecteur = Some(Lecteur::demarrer(move |e| {
            // Une fenêtre se manipule depuis son fil, le principal.
            let a = app.clone();
            let _ = app.run_on_main_thread(move || transmettre(&a, e));
        })?);
    }
    lecteur
        .as_ref()
        .map_or(Ok(()), |l| l.regler(Reglage { choix, capture }))
}

fn lire(boutons: Vec<BoutonChoisi>) -> Result<Vec<Choix>, String> {
    boutons
        .into_iter()
        .map(|b| {
            Ok(Choix {
                bouton: Bouton::lire(&b.bouton)
                    .ok_or_else(|| format!("bouton inconnu : {}", b.bouton))?,
                id: b.id,
                geste: match b.geste {
                    Genre::Court => Geste::Court,
                    Genre::Long => Geste::Long,
                    Genre::Tenu => Geste::Tenu,
                },
            })
        })
        .collect()
}

fn transmettre(app: &AppHandle, e: Evenement) {
    let _ = match e {
        Evenement::Appui(id) => {
            let Some(f) = app.get_webview_window(PRINCIPALE) else {
                return;
            };
            let devant = est_devant(poignee(&f));
            let second_ecran = app.get_webview_window(SECOND_ECRAN).is_some_and(|f| {
                f.is_visible().unwrap_or(false) && !f.is_minimized().unwrap_or(true)
            });
            noter(app, &id, "stick", devant, None);
            app.emit_to(
                PRINCIPALE,
                "bouton",
                Appui {
                    id,
                    devant,
                    second_ecran,
                },
            )
        }
        Evenement::Tenu(id, bas) => app.emit_to(PRINCIPALE, "bouton-tenu", Tenu { id, bas }),
        Evenement::Choisi(b) => app.emit_to(PRINCIPALE, "bouton-choisi", b.to_string()),
    };
}

/// Pose le Copilote sur le jeu en laissant le clavier au jeu : les sticks continuent de piloter.
#[tauri::command]
pub fn poser_sur_le_jeu(app: AppHandle) {
    if let Some(f) = app.get_webview_window(PRINCIPALE) {
        poser(&f);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_ce_que_l_interface_envoie() {
        let lus = |t: &str| lire(serde_json::from_str(t).unwrap());
        let c = lus(r#"[{"id":"hud","bouton":"js2_button42","geste":"court"},{"id":"copilote","bouton":"js2_button42","geste":"long"}]"#).unwrap();
        assert_eq!(c[0].geste, Geste::Court);
        assert_eq!(c[1].geste, Geste::Long);
        assert_eq!(c[1].bouton.to_string(), "js2_button42");
        assert!(lus(r#"[{"id":"hud","bouton":"kb1_f3","geste":"tenu"}]"#).is_err());
    }
}
