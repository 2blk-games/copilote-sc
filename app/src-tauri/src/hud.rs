//! HUD posé sur le jeu (ADR 0004) : une petite fenêtre transparente, sans cadre, toujours devant,
//! qui ne prend jamais le focus et laisse passer la souris. Rien n'est injecté dans le jeu :
//! c'est une fenêtre ordinaire de Windows, comme celle d'un lecteur de musique.

use std::sync::Arc;

use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

use crate::moteur::Partage;

/// Étiquette de la fenêtre (voir `capabilities/hud.json`).
pub const ETIQUETTE: &str = "hud";
/// Taille de la fenêtre au départ, en pixels logiques. Petite exprès : une grande vue transparente
/// coûte cher. L'interface donne ensuite la taille de la forme choisie.
const LARGEUR: f64 = 400.0;
const HAUTEUR: f64 = 240.0;

/// Où poser la fenêtre : coin haut gauche, en pixels physiques, pour un écran et une ancre donnés.
/// `ancre` : `haut`, `milieu` ou `bas`, puis `-gauche`, `-centre` ou `-droite`. Une ancre inconnue
/// vaut `haut-droite`. `marge` : écart au bord de l'écran.
pub fn position(
    ancre: &str,
    ecran: (i32, i32, u32, u32),
    fenetre: (u32, u32),
    marge: u32,
) -> (i32, i32) {
    let (ex, ey, el, eh) = ecran;
    let libre_x = el.saturating_sub(fenetre.0) as i32;
    let libre_y = eh.saturating_sub(fenetre.1) as i32;
    let marge_x = (marge as i32).min(libre_x);
    let marge_y = (marge as i32).min(libre_y);
    let (vertical, horizontal) = ancre.split_once('-').unwrap_or(("haut", "droite"));
    let x = match horizontal {
        "gauche" => marge_x,
        "centre" => libre_x / 2,
        _ => libre_x - marge_x,
    };
    let y = match vertical {
        "milieu" => libre_y / 2,
        "bas" => libre_y - marge_y,
        _ => marge_y,
    };
    (ex + x, ey + y)
}

/// Pose le HUD et lui donne sa taille. La taille en pixels est calculée, pas relue : juste après
/// un changement de taille, Windows peut encore rendre l'ancienne.
fn placer(f: &WebviewWindow, ancre: &str, marge: f64, taille: (f64, f64)) -> tauri::Result<()> {
    // L'écran principal : c'est celui du jeu dans presque toutes les installations.
    if let Some(ecran) = f.primary_monitor()? {
        let echelle = ecran.scale_factor();
        let (x, y) = position(
            ancre,
            (
                ecran.position().x,
                ecran.position().y,
                ecran.size().width,
                ecran.size().height,
            ),
            (
                (taille.0 * echelle).round() as u32,
                (taille.1 * echelle).round() as u32,
            ),
            (marge.clamp(0.0, 2000.0) * echelle) as u32,
        );
        f.set_position(PhysicalPosition::new(x, y))?;
    }
    // Après la position : l'échelle appliquée est alors celle de l'écran d'arrivée.
    f.set_size(LogicalSize::new(taille.0, taille.1))
}

/// La fenêtre, encore invisible. Elle n'a ni cadre ni bouton dans la barre des tâches ; elle part
/// avec la fenêtre principale, dont la fermeture quitte l'app (voir `run` dans `lib.rs`).
fn creer(app: &AppHandle, masquer_captures: bool) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(app, ETIQUETTE, WebviewUrl::App("index.html#/hud".into()))
        .title("Copilote SC · HUD")
        .inner_size(LARGEUR, HAUTEUR)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        .content_protected(masquer_captures)
        .visible(false)
        .build()
}

fn montrer(
    f: &WebviewWindow,
    ancre: &str,
    marge: f64,
    taille: (f64, f64),
    masquer_captures: bool,
) -> tauri::Result<()> {
    // Avant de la montrer, et à chaque fois : une fenêtre qui prendrait la souris gênerait le jeu.
    f.set_ignore_cursor_events(true)?;
    f.set_content_protected(masquer_captures)?;
    placer(f, ancre, marge, taille)?;
    f.show()?;
    // Certaines fenêtres plein écran repassent devant : on redit « toujours devant » à chaque réglage.
    f.set_always_on_top(true)
}

/// Affiche, déplace ou masque le HUD. Appelée par la fenêtre principale au lancement et à chaque
/// changement de réglage ; la fenêtre n'est créée qu'au premier affichage.
/// Asynchrone : sous Windows, créer une fenêtre dans une commande synchrone bloque l'app.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn regler_hud(
    app: AppHandle,
    p: State<'_, Arc<Partage>>,
    affiche: bool,
    ancre: String,
    marge: f64,
    largeur: f64,
    hauteur: f64,
) -> Result<(), String> {
    /// Un réglage à la fois, dans l'ordre : le second appel retrouve la fenêtre du premier.
    /// Verrou asynchrone, pris seulement ici : attendre ne bloque aucun fil, surtout pas le
    /// principal, dont la création a besoin.
    static REGLAGE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _reglage = REGLAGE.lock().await;

    let existante = app.get_webview_window(ETIQUETTE);
    if !affiche {
        return match existante {
            Some(f) => f.hide().map_err(|e| e.to_string()),
            None => Ok(()),
        };
    }
    // Verrou de `config` relâché avant de construire la fenêtre.
    let masquer_captures = p.config.lock().unwrap().masquer_captures;
    let f = match existante {
        Some(f) => f,
        None => creer(&app, masquer_captures).map_err(|e| e.to_string())?,
    };
    // Bornes : assez pour une ligne, jamais une vue transparente de la taille de l'écran.
    let taille = (largeur.clamp(160.0, 1200.0), hauteur.clamp(40.0, 400.0));
    montrer(&f, &ancre, marge, taille, masquer_captures).map_err(|e| {
        // Pas de HUD à moitié réglé sur le jeu : le prochain essai repart d'une fenêtre neuve.
        let _ = f.destroy();
        e.to_string()
    })
}

#[cfg(test)]
mod tests {
    use super::position;

    const ECRAN: (i32, i32, u32, u32) = (0, 0, 2560, 1440);
    const FENETRE: (u32, u32) = (400, 190);

    #[test]
    fn ancres_aux_coins_et_au_centre() {
        assert_eq!(position("haut-gauche", ECRAN, FENETRE, 24), (24, 24));
        assert_eq!(position("haut-droite", ECRAN, FENETRE, 24), (2136, 24));
        assert_eq!(position("bas-droite", ECRAN, FENETRE, 24), (2136, 1226));
        assert_eq!(position("haut-centre", ECRAN, FENETRE, 24), (1080, 24));
        assert_eq!(position("milieu-gauche", ECRAN, FENETRE, 24), (24, 625));
    }

    #[test]
    fn ecran_decale_ancre_inconnue_et_fenetre_trop_grande() {
        // Un second écran à gauche du principal a des coordonnées négatives.
        assert_eq!(
            position("haut-gauche", (-1920, 0, 1920, 1080), FENETRE, 10),
            (-1910, 10)
        );
        assert_eq!(position("n'importe quoi", ECRAN, FENETRE, 24), (2136, 24));
        // Jamais hors de l'écran, même avec une marge démesurée ou un écran minuscule.
        assert_eq!(position("bas-droite", ECRAN, FENETRE, 99_999), (0, 0));
        assert_eq!(
            position("bas-droite", (0, 0, 300, 100), FENETRE, 24),
            (0, 0)
        );
    }
}
