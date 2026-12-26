//! Les mesures de performances du jeu (`GameFrame.debug`, une par seconde), quand le joueur a
//! allumé « Game Telemetry Debug Info ». Elles restent sur le PC (licence du SDK, section 5).

use sc_telemetry_proto::v1::{GameState, TelemetryStreamResponse};
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mesure {
    pub images_s: f32,
    pub image_ms: f32,
    /// Fil principal du processeur, sans l'attente de la carte graphique.
    pub principal_ms: f32,
    /// Fil de rendu du processeur.
    pub rendu_ms: f32,
    pub carte_ms: Option<f32>,
    pub vram_mo: Option<u32>,
    pub vram_budget_mo: Option<u32>,
    pub ping_ms: Option<f32>,
    /// Images par seconde du serveur de jeu : un serveur lent se sent aussi chez le joueur.
    pub serveur_s: Option<f32>,
}

impl Mesure {
    /// `None` hors partie, menu ouvert, ou si le jeu n'envoie pas ces mesures.
    pub fn depuis_trame(trame: &TelemetryStreamResponse) -> Option<Self> {
        let jeu = trame.game.as_ref()?;
        if jeu.state != GameState::InGame as i32 || jeu.menu_open {
            return None;
        }
        let d = jeu.debug.as_ref()?;
        let valide = |x: f32| x.is_finite() && x > 0.0;
        if !valide(d.fps) || !valide(d.frame_time_ms) {
            return None;
        }
        Some(Self {
            images_s: d.fps,
            image_ms: d.frame_time_ms,
            principal_ms: d.main_thread_ms,
            rendu_ms: d.render_thread_ms,
            // Le jeu écrit parfois une durée absurde pour la carte graphique.
            carte_ms: d.gpu_ms.filter(|x| valide(*x) && *x < 1000.0),
            vram_mo: d.vram.as_ref().map(|v| v.used_mb),
            vram_budget_mo: d.vram.as_ref().map(|v| v.budget_mb),
            ping_ms: d.network.as_ref().map(|n| n.ping_ms),
            serveur_s: d.server.as_ref().map(|s| s.fps).filter(|x| valide(*x)),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_proto::v1::{GameDebugInfo, GameFrame, VideoMemory};

    fn trame(menu_open: bool, fps: f32, gpu_ms: f32) -> TelemetryStreamResponse {
        TelemetryStreamResponse {
            game: Some(GameFrame {
                state: GameState::InGame as i32,
                menu_open,
                debug: Some(GameDebugInfo {
                    fps,
                    frame_time_ms: 1000.0 / fps,
                    main_thread_ms: 10.0,
                    render_thread_ms: 6.0,
                    gpu_ms: Some(gpu_ms),
                    vram: Some(VideoMemory {
                        used_mb: 7000,
                        budget_mb: 11000,
                    }),
                    ..Default::default()
                }),
                ..Default::default()
            }),
            ..Default::default()
        }
    }

    #[test]
    fn lit_une_mesure_et_ecarte_le_menu_et_l_absurde() {
        let m = Mesure::depuis_trame(&trame(false, 62.5, 7.4)).unwrap();
        assert_eq!((m.image_ms, m.carte_ms), (16.0, Some(7.4)));
        assert_eq!((m.vram_mo, m.serveur_s), (Some(7000), None));
        assert!(Mesure::depuis_trame(&trame(true, 62.5, 7.4)).is_none());
        assert!(Mesure::depuis_trame(&trame(false, 0.0, 7.4)).is_none());
        assert!(Mesure::depuis_trame(&TelemetryStreamResponse::default()).is_none());
        let m = Mesure::depuis_trame(&trame(false, 60.0, 38_124_084.0)).unwrap();
        assert_eq!(m.carte_ms, None);
    }
}
