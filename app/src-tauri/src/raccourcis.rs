//! Raccourcis clavier qui marchent pendant le jeu (ADR 0026). Deux chemins : Windows les remet à l'app
//! (`RegisterHotKey`), sauf pendant Star Citizen, qui coupe ce service tant qu'il a le clavier ; un
//! guet lit donc aussi l'état des touches choisies, et d'elles seules (crate `raccourcis`). L'app
//! n'écoute pas les autres touches et n'envoie rien au jeu. Les raccourcis ne pilotent que ses fenêtres.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, Once};
use std::time::{Duration, Instant};

use ::raccourcis::{fenetres, Combinaison, Guet};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::moteur::Partage;

/// Les raccourcis qui ne mettent pas l'app devant : afficher le HUD, noter un souci pour plus tard.
const SANS_QUITTER_LE_JEU: [&str; 2] = ["hud", "souci"];
pub const PRINCIPALE: &str = "principale";

#[derive(Deserialize)]
pub struct Raccourci {
    id: String,
    /// Par exemple `Alt+Insert`.
    touche: String,
}

#[derive(Serialize)]
pub struct Refus {
    id: String,
    /// `prise` : un autre programme s'en sert déjà ; `refusee` : Windows n'en veut pas.
    raison: &'static str,
}

/// Ce que reçoit la fenêtre principale à chaque appui.
#[derive(Clone, Serialize)]
struct Appui {
    id: String,
    /// L'app était déjà devant au moment de l'appui.
    devant: bool,
}

/// Les touches surveillées, avec l'identifiant de chacune.
static GUET: Mutex<(Vec<String>, Option<Guet>)> = Mutex::new((Vec::new(), None));
/// Dernier appui pris en compte : le même arrive par les deux chemins quand Windows le remet aussi.
static DERNIER: Mutex<Option<(String, Instant)>> = Mutex::new(None);
const MEME_APPUI: Duration = Duration::from_millis(250);
/// Un appui dure 50 ms au moins : ce rythme n'en manque pas et ne coûte rien de mesurable.
const RYTHME: Duration = Duration::from_millis(15);
/// L'app est posée par-dessus le jeu sans avoir le clavier (Windows l'a refusé).
static POSEE: AtomicBool = AtomicBool::new(false);
/// Elle l'est exprès : un bouton de stick l'a posée en laissant le clavier au jeu (`boutons.rs`).
static EXPRES: AtomicBool = AtomicBool::new(false);

/// La fenêtre qui avait le clavier quand un raccourci a mis l'app devant : le jeu, en partie.
static AVANT: Mutex<Option<isize>> = Mutex::new(None);

/// Remplace tous les raccourcis par ceux-ci, et rend ceux que Windows a refusés. Une liste vide les
/// coupe tous (pendant que le joueur choisit une touche).
#[tauri::command]
pub async fn regler_raccourcis(
    app: AppHandle,
    raccourcis: Vec<Raccourci>,
) -> Result<Vec<Refus>, String> {
    /// Un réglage à la fois : le suivant repart d'une liste vide.
    static REGLAGE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _reglage = REGLAGE.lock().await;

    *GUET.lock().unwrap() = (Vec::new(), None);
    let globaux = app.global_shortcut();
    globaux.unregister_all().map_err(|e| e.to_string())?;
    let mut refus = Vec::new();
    let mut gardees = Vec::new();
    for Raccourci { id, touche } in raccourcis {
        let (Ok(touche), Some(combinaison)) =
            (touche.parse::<Shortcut>(), Combinaison::lire(&touche))
        else {
            refus.push(Refus {
                id,
                raison: "refusee",
            });
            continue;
        };
        let nom = id.clone();
        let pose = globaux.on_shortcut(touche, move |app, _, evenement| {
            if evenement.state == ShortcutState::Pressed {
                appui(app, &nom, "windows");
            }
        });
        match pose {
            Ok(()) => gardees.push((id, combinaison)),
            // Prise par un autre programme : le guet la laisse aussi, un appui ferait deux choses.
            Err(e) => refus.push(Refus {
                id,
                raison: raison(&e.to_string()),
            }),
        }
    }
    let (ids, combinaisons): (Vec<_>, Vec<_>) = gardees.into_iter().unzip();
    *GUET.lock().unwrap() = (ids, Some(Guet::nouveau(combinaisons)));
    guetter(&app);
    Ok(refus)
}

/// Démarre le guet, une fois pour toute la vie de l'app.
fn guetter(app: &AppHandle) {
    static DEPART: Once = Once::new();
    let app = app.clone();
    DEPART.call_once(move || {
        std::thread::spawn(move || loop {
            std::thread::sleep(RYTHME);
            let presses: Vec<String> = {
                let mut g = GUET.lock().unwrap();
                let (ids, guet) = &mut *g;
                let rangs = guet.as_mut().map(|g| g.relever(fenetres::enfoncee));
                rangs
                    .into_iter()
                    .flatten()
                    .map(|i| ids[i].clone())
                    .collect()
            };
            for id in presses {
                // Une fenêtre se manipule depuis son fil, le principal.
                let a = app.clone();
                let _ = app.run_on_main_thread(move || appui(&a, &id, "guet"));
            }
        });
    });
}

/// Vrai si cet appui vient d'être traité, arrivé par l'autre chemin.
fn deja_traite(dernier: &mut Option<(String, Instant)>, id: &str, maintenant: Instant) -> bool {
    if dernier
        .as_ref()
        .is_some_and(|(i, t)| i == id && maintenant.duration_since(*t) < MEME_APPUI)
    {
        return true;
    }
    *dernier = Some((id.to_owned(), maintenant));
    false
}

/// La poignée Windows de la fenêtre. Ailleurs, 0.
pub fn poignee(f: &WebviewWindow) -> isize {
    #[cfg(windows)]
    return f.hwnd().map_or(0, |h| h.0 as isize);
    #[cfg(not(windows))]
    {
        let _ = f;
        0
    }
}

/// Le greffon ne rend qu'un texte : « already registered » veut dire qu'un autre programme l'a prise.
fn raison(erreur: &str) -> &'static str {
    if erreur.contains("already registered") {
        "prise"
    } else {
        "refusee"
    }
}

/// Un appui, reçu par Windows ou par le guet (`par`). La fenêtre passe devant ici, tout de suite. Le
/// reste (écran à montrer, HUD, retour) est à l'interface.
fn appui(app: &AppHandle, id: &str, par: &str) {
    if deja_traite(&mut DERNIER.lock().unwrap(), id, Instant::now()) {
        return;
    }
    let Some(f) = app.get_webview_window(PRINCIPALE) else {
        return;
    };
    let reste_en_jeu = SANS_QUITTER_LE_JEU.contains(&id);
    let h = poignee(&f);
    let avant = fenetres::celle_de_devant();
    // Posée par un stick, elle n'a pas le clavier : un raccourci du clavier vient le demander.
    let devant = est_devant(h) && !(!reste_en_jeu && EXPRES.load(Ordering::Relaxed));
    let mut clavier = None;
    if !reste_en_jeu && !devant {
        *AVANT.lock().unwrap() = avant;
        EXPRES.store(false, Ordering::Relaxed);
        let _ = f.unminimize();
        let _ = f.show();
        let obtenu = fenetres::mettre_devant(h);
        POSEE.store(!obtenu, Ordering::Relaxed);
        clavier = Some(obtenu);
    }
    noter(app, id, par, devant, clavier);
    let _ = app.emit_to(
        PRINCIPALE,
        "raccourci",
        Appui {
            id: id.to_owned(),
            devant,
        },
    );
}

/// L'app est devant avec le clavier, ou posée par-dessus tout sans lui.
pub fn est_devant(h: isize) -> bool {
    POSEE.load(Ordering::Relaxed) || fenetres::celle_de_devant() == Some(h)
}

/// Pose la fenêtre principale sur le jeu sans lui prendre le clavier. Sans effet si elle est devant.
pub fn poser(f: &WebviewWindow) {
    let h = poignee(f);
    if est_devant(h) {
        return;
    }
    *AVANT.lock().unwrap() = fenetres::celle_de_devant();
    fenetres::poser(h);
    EXPRES.store(true, Ordering::Relaxed);
    POSEE.store(true, Ordering::Relaxed);
}

/// Note l'appui au journal : si un raccourci ne marche pas, on saura s'il est arrivé et par où.
/// `clavier` : l'app a obtenu le clavier en passant devant ; absent si elle n'avait pas à y passer.
pub fn noter(app: &AppHandle, id: &str, par: &str, devant: bool, clavier: Option<bool>) {
    let p = Arc::clone(&app.state::<Arc<Partage>>());
    let ts_ms = chrono::Utc::now().timestamp_millis();
    let donnees =
        serde_json::json!({ "raccourci": id, "par": par, "devant": devant, "clavier": clavier });
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(j) = p.journal.lock().unwrap().as_mut() {
            let _ = j.ajouter(&[journal::NouvelEvenement {
                ts_ms,
                source: "app".into(),
                genre: "raccourci".into(),
                version_jeu: None,
                donnees,
            }]);
        }
    });
}

/// L'app a reçu le clavier (clic du joueur) : elle n'a plus besoin d'être par-dessus tout.
pub fn clavier_recu(f: &tauri::Window) {
    EXPRES.store(false, Ordering::Relaxed);
    if POSEE.swap(false, Ordering::Relaxed) {
        if let Some(f) = f.app_handle().get_webview_window(PRINCIPALE) {
            fenetres::mettre_devant(poignee(&f));
        }
    }
}

/// Rend le clavier à la fenêtre d'avant (le jeu). Sans elle, réduit l'app.
#[tauri::command]
pub fn revenir_au_jeu(app: AppHandle) -> Result<(), String> {
    let Some(f) = app.get_webview_window(PRINCIPALE) else {
        return Ok(());
    };
    POSEE.store(false, Ordering::Relaxed);
    EXPRES.store(false, Ordering::Relaxed);
    let avant = AVANT.lock().unwrap().take();
    if avant.is_some_and(|a| fenetres::rendre(a, poignee(&f))) {
        return Ok(());
    }
    f.minimize().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Les touches que l'interface peut proposer (app/src/lib/raccourcis.ts) sont comprises ici.
    #[test]
    fn touches_de_l_interface_comprises() {
        let seules = [
            "Insert",
            "Pause",
            "ScrollLock",
            "F1",
            "F13",
            "F24",
            "Alt+Delete",
            "Alt+Home",
            "Alt+End",
            "Alt+PageUp",
            "Alt+PageDown",
            "Alt+ArrowUp",
            "Alt+ArrowLeft",
            "Alt+Space",
            "Alt+Backspace",
            "Alt+Numpad0",
            "Alt+NumpadAdd",
            "Alt+NumpadSubtract",
            "Alt+NumpadMultiply",
            "Alt+NumpadDivide",
            "Alt+NumpadDecimal",
            "Alt+NumpadEnter",
            "Alt+H",
            "Alt+8",
            "Ctrl+Shift+H",
            "Ctrl+Alt+Insert",
        ];
        for t in seules {
            assert!(t.parse::<Shortcut>().is_ok(), "{t}");
            assert!(Combinaison::lire(t).is_some(), "{t}");
        }
        assert!("Alt+²".parse::<Shortcut>().is_err());
    }

    #[test]
    fn un_appui_recu_par_les_deux_chemins_compte_une_fois() {
        let (mut dernier, t) = (None, Instant::now());
        assert!(!deja_traite(&mut dernier, "copilote", t));
        assert!(deja_traite(&mut dernier, "copilote", t + RYTHME));
        assert!(!deja_traite(&mut dernier, "hud", t + RYTHME));
        assert!(!deja_traite(&mut dernier, "copilote", t + MEME_APPUI * 2));
    }

    #[test]
    fn touche_prise_par_un_autre_programme() {
        let e = "HotKey already registered: HotKey { .. }";
        assert_eq!(raison(e), "prise");
        assert_eq!(raison("Unable to register hotkey: x"), "refusee");
    }
}
