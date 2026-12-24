//! Raccourcis clavier qui marchent pendant le jeu (ADR 0026). Windows les remet à l'app même quand
//! une autre fenêtre a le clavier (`RegisterHotKey`) : l'app n'écoute pas les autres touches et
//! n'envoie rien au jeu. Ils ne pilotent que les fenêtres du Copilote.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// Le raccourci qui ne change que le HUD : il ne met pas l'app devant.
const HUD: &str = "hud";
const PRINCIPALE: &str = "principale";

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

    let globaux = app.global_shortcut();
    globaux.unregister_all().map_err(|e| e.to_string())?;
    let mut refus = Vec::new();
    for Raccourci { id, touche } in raccourcis {
        let Ok(touche) = touche.parse::<Shortcut>() else {
            refus.push(Refus {
                id,
                raison: "refusee",
            });
            continue;
        };
        let nom = id.clone();
        let pose = globaux.on_shortcut(touche, move |app, _, evenement| {
            if evenement.state == ShortcutState::Pressed {
                appui(app, &nom);
            }
        });
        if let Err(e) = pose {
            refus.push(Refus {
                id,
                raison: raison(&e.to_string()),
            });
        }
    }
    Ok(refus)
}

/// Le greffon ne rend qu'un texte : « already registered » veut dire qu'un autre programme l'a prise.
fn raison(erreur: &str) -> &'static str {
    if erreur.contains("already registered") {
        "prise"
    } else {
        "refusee"
    }
}

/// Un appui. La fenêtre passe devant ici, tout de suite : Windows n'accorde ce droit qu'au programme
/// qui vient de recevoir la touche. Le reste (écran à montrer, HUD, retour) est à l'interface.
fn appui(app: &AppHandle, id: &str) {
    let Some(f) = app.get_webview_window(PRINCIPALE) else {
        return;
    };
    let devant = fenetres::est_devant(&f);
    if id != HUD && !devant {
        *AVANT.lock().unwrap() = fenetres::celle_de_devant();
        let _ = f.unminimize();
        let _ = f.show();
        fenetres::mettre_devant(&f);
    }
    let _ = app.emit_to(
        PRINCIPALE,
        "raccourci",
        Appui {
            id: id.to_owned(),
            devant,
        },
    );
}

/// Rend le clavier à la fenêtre d'avant (le jeu). Sans elle, réduit l'app.
#[tauri::command]
pub fn revenir_au_jeu(app: AppHandle) -> Result<(), String> {
    let avant = AVANT.lock().unwrap().take();
    if avant.is_some_and(fenetres::rendre) {
        return Ok(());
    }
    match app.get_webview_window(PRINCIPALE) {
        Some(f) => f.minimize().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// Appels directs à Windows. `set_focus` de Tauri n'est pas utilisé exprès : quand Windows refuse, il
/// simule un appui sur Alt, que le jeu recevrait (ADR 0006 : aucune touche simulée).
#[cfg(windows)]
mod fenetres {
    use std::ffi::c_void;

    use tauri::WebviewWindow;

    type Fenetre = *mut c_void;
    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> Fenetre;
        fn SetForegroundWindow(f: Fenetre) -> i32;
        fn IsWindow(f: Fenetre) -> i32;
        fn IsIconic(f: Fenetre) -> i32;
        fn ShowWindow(f: Fenetre, ordre: i32) -> i32;
    }
    const RESTAURER: i32 = 9;

    pub fn celle_de_devant() -> Option<isize> {
        let f = unsafe { GetForegroundWindow() };
        (!f.is_null()).then_some(f as isize)
    }

    pub fn est_devant(f: &WebviewWindow) -> bool {
        f.hwnd()
            .is_ok_and(|h| celle_de_devant() == Some(h.0 as isize))
    }

    pub fn mettre_devant(f: &WebviewWindow) {
        if let Ok(h) = f.hwnd() {
            unsafe { SetForegroundWindow(h.0 as Fenetre) };
        }
    }

    /// Faux si cette fenêtre n'existe plus ou ne veut pas revenir.
    pub fn rendre(f: isize) -> bool {
        let f = f as Fenetre;
        unsafe {
            if IsWindow(f) == 0 {
                return false;
            }
            // Un jeu en plein écran exclusif se réduit quand il perd le clavier.
            if IsIconic(f) != 0 {
                ShowWindow(f, RESTAURER);
            }
            SetForegroundWindow(f) != 0
        }
    }
}
#[cfg(not(windows))]
mod fenetres {
    use tauri::WebviewWindow;

    pub fn celle_de_devant() -> Option<isize> {
        None
    }
    pub fn est_devant(f: &WebviewWindow) -> bool {
        f.is_focused().unwrap_or(false)
    }
    pub fn mettre_devant(f: &WebviewWindow) {
        let _ = f.set_focus();
    }
    pub fn rendre(_: isize) -> bool {
        false
    }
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
        }
        assert!("Alt+²".parse::<Shortcut>().is_err());
    }

    #[test]
    fn touche_prise_par_un_autre_programme() {
        let e = "HotKey already registered: HotKey { .. }";
        assert_eq!(raison(e), "prise");
        assert_eq!(raison("Unable to register hotkey: x"), "refusee");
    }
}
