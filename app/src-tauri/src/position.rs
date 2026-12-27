//! La position exacte du joueur (ADR 0034). C'est lui qui tape `/showlocation` dans le jeu, qui copie
//! alors « Coordinates: x:… y:… z:… » dans le presse-papiers. L'app n'y lit que ce texte-là : tout
//! autre contenu est oublié aussitôt, ni gardé, ni journalisé, ni transmis à la fenêtre.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Once;
use std::time::Duration;

use ::raccourcis::fenetres::numero_presse_papiers;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Position en mètres, dans le repère du système.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Position {
    p: [f64; 3],
    /// ms depuis l'époque Unix.
    le: i64,
}

static SUIVI: AtomicBool = AtomicBool::new(false);
const RYTHME: Duration = Duration::from_millis(400);

/// Les trois nombres du texte de `/showlocation` ; `None` pour tout autre texte.
fn lire(texte: &str) -> Option<[f64; 3]> {
    // Le texte du jeu tient en une ligne courte : un long contenu copié n'est même pas parcouru.
    if texte.len() > 200 {
        return None;
    }
    let mut reste = texte.trim().strip_prefix("Coordinates:")?;
    let mut p = [0.0; 3];
    for (valeur, axe) in p.iter_mut().zip(["x:", "y:", "z:"]) {
        reste = reste.trim_start().strip_prefix(axe)?.trim_start();
        let fin = reste.find(char::is_whitespace).unwrap_or(reste.len());
        *valeur = reste[..fin]
            .parse()
            .ok()
            .filter(|v: &f64| v.is_finite() && v.abs() < 1e13)?;
        reste = &reste[fin..];
    }
    reste.trim().is_empty().then_some(p)
}

fn relever() -> Option<Position> {
    let texte = arboard::Clipboard::new().ok()?.get_text().ok()?;
    lire(&texte).map(|p| Position {
        p,
        le: chrono::Utc::now().timestamp_millis(),
    })
}

/// Sur un clic : la position copiée, s'il y en a une.
#[tauri::command]
pub async fn lire_position() -> Option<Position> {
    tauri::async_runtime::spawn_blocking(relever)
        .await
        .ok()
        .flatten()
}

/// Allume ou coupe la lecture d'elle-même : chaque position copiée part vers la fenêtre principale
/// (« position-lue »). Coupé, le presse-papiers n'est plus regardé du tout.
#[tauri::command]
pub fn suivre_position(app: AppHandle, actif: bool) {
    static FIL: Once = Once::new();
    SUIVI.store(actif, Ordering::Relaxed);
    if !actif {
        return;
    }
    FIL.call_once(|| {
        std::thread::spawn(move || {
            // Ce qui était copié avant n'est pas une position d'aujourd'hui.
            let mut vu = numero_presse_papiers();
            loop {
                std::thread::sleep(RYTHME);
                let numero = numero_presse_papiers();
                if numero == vu {
                    continue;
                }
                vu = numero;
                if !SUIVI.load(Ordering::Relaxed) {
                    continue;
                }
                // Le jeu peut encore tenir le presse-papiers à cet instant : un second essai suffit.
                let lue = relever().or_else(|| {
                    std::thread::sleep(Duration::from_millis(60));
                    relever()
                });
                if let Some(position) = lue {
                    let _ = app.emit_to("principale", "position-lue", position);
                }
            }
        });
    });
}

#[cfg(test)]
mod tests {
    use super::lire;

    #[test]
    fn ne_lit_que_le_texte_du_jeu() {
        // Texte réel, relevé par le projet SC-Tools le 1er novembre 2026.
        let jeu = "Coordinates: x:-43498588585.727356 y:-18397314648.922775 z:33676.674324";
        assert_eq!(
            lire(jeu),
            Some([-43498588585.727356, -18397314648.922775, 33676.674324])
        );
        assert_eq!(lire(&format!(" {jeu}\r\n")), lire(jeu));
        for autre in [
            "",
            "hunter2",
            "Coordinates: x:1 y:2",
            "Coordinates: x:1 y:deux z:3",
            "Coordinates: x:nan y:2 z:3",
            "Coordinates: x:1 y:2 z:3 et la suite",
            "note : Coordinates: x:1 y:2 z:3",
        ] {
            assert_eq!(lire(autre), None, "{autre}");
        }
        assert_eq!(lire(&format!("{jeu}{}", " ".repeat(300))), None);
    }
}
