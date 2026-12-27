//! Raccourcis clavier pendant le jeu (ADR 0026). Star Citizen demande à Windows de ne plus remettre
//! aux autres programmes leurs raccourcis (`RegisterHotKey`) tant qu'il a le clavier. On regarde donc
//! l'état des touches choisies par le joueur, et d'elles seules : pas d'écoute de la frappe, rien
//! d'injecté dans le jeu, aucune touche simulée.

#[cfg(windows)]
pub mod fenetres;
#[cfg(not(windows))]
#[path = "fenetres_ailleurs.rs"]
pub mod fenetres;
pub mod manettes;

/// Codes de Windows (« virtual keys ») des touches à tenir.
const MAJ: u16 = 0x10;
const CTRL: u16 = 0x11;
const ALT: u16 = 0x12;

/// Une combinaison, par exemple `Alt+Insert`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Combinaison {
    touche: u16,
    ctrl: bool,
    alt: bool,
    maj: bool,
}

impl Combinaison {
    /// Lit l'écriture de l'interface (`app/src/lib/raccourcis.ts`). None pour une touche inconnue.
    pub fn lire(texte: &str) -> Option<Self> {
        let mut parts: Vec<&str> = texte.split('+').collect();
        let touche = code(parts.pop()?)?;
        let mut c = Self {
            touche,
            ctrl: false,
            alt: false,
            maj: false,
        };
        for p in parts {
            match p {
                "Ctrl" => c.ctrl = true,
                "Alt" => c.alt = true,
                "Shift" => c.maj = true,
                _ => return None,
            }
        }
        Some(c)
    }
}

fn code(nom: &str) -> Option<u16> {
    let seule = |n: &str| n.parse::<u16>().ok();
    if let [c @ (b'A'..=b'Z' | b'0'..=b'9')] = nom.as_bytes() {
        return Some(u16::from(*c));
    }
    if let Some(n) = nom.strip_prefix('F').and_then(seule) {
        return (1..=24).contains(&n).then_some(0x6F + n);
    }
    if let Some(n) = nom.strip_prefix("Numpad").and_then(seule) {
        return (n <= 9).then_some(0x60 + n);
    }
    Some(match nom {
        "Backspace" => 0x08,
        "NumpadEnter" => 0x0D,
        "Pause" => 0x13,
        "Space" => 0x20,
        "PageUp" => 0x21,
        "PageDown" => 0x22,
        "End" => 0x23,
        "Home" => 0x24,
        "ArrowLeft" => 0x25,
        "ArrowUp" => 0x26,
        "ArrowRight" => 0x27,
        "ArrowDown" => 0x28,
        "Insert" => 0x2D,
        "Delete" => 0x2E,
        "NumpadMultiply" => 0x6A,
        "NumpadAdd" => 0x6B,
        "NumpadSubtract" => 0x6D,
        "NumpadDecimal" => 0x6E,
        "NumpadDivide" => 0x6F,
        "ScrollLock" => 0x91,
        _ => return None,
    })
}

/// Repère le moment où chaque combinaison est pressée, relevé après relevé.
#[derive(Default)]
pub struct Guet {
    combinaisons: Vec<(Combinaison, bool)>,
}

impl Guet {
    /// Une touche déjà enfoncée au départ ne compte pas : elle vient d'être choisie dans les réglages.
    pub fn nouveau(combinaisons: impl IntoIterator<Item = Combinaison>) -> Self {
        Self {
            combinaisons: combinaisons.into_iter().map(|c| (c, true)).collect(),
        }
    }

    /// Le rang des combinaisons pressées depuis le dernier relevé. `enfoncee` : l'état d'une touche.
    pub fn relever(&mut self, enfoncee: impl Fn(u16) -> bool) -> Vec<usize> {
        let mut pressees = Vec::new();
        for (i, (c, avant)) in self.combinaisons.iter_mut().enumerate() {
            let bas = enfoncee(c.touche);
            // Exactement ces touches-là : Alt Gr (Ctrl et Alt) n'est pas Alt.
            if bas
                && !*avant
                && enfoncee(CTRL) == c.ctrl
                && enfoncee(ALT) == c.alt
                && enfoncee(MAJ) == c.maj
            {
                pressees.push(i);
            }
            *avant = bas;
        }
        pressees
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn relever(g: &mut Guet, touches: &[u16]) -> Vec<usize> {
        g.relever(|t| touches.contains(&t))
    }

    #[test]
    fn un_appui_compte_une_fois() {
        let c = |t| Combinaison::lire(t).unwrap();
        let mut g = Guet::nouveau([c("Alt+Insert"), c("Alt+Delete")]);
        assert!(relever(&mut g, &[]).is_empty());
        assert!(relever(&mut g, &[ALT]).is_empty());
        assert_eq!(relever(&mut g, &[ALT, 0x2D]), [0]);
        assert!(relever(&mut g, &[ALT, 0x2D]).is_empty(), "touche tenue");
        assert!(relever(&mut g, &[ALT]).is_empty());
        assert_eq!(relever(&mut g, &[ALT, 0x2D]), [0]);
        assert_eq!(relever(&mut g, &[ALT, 0x2E]), [1]);
    }

    #[test]
    fn les_touches_tenues_doivent_etre_exactes() {
        let mut g = Guet::nouveau([Combinaison::lire("Alt+Insert").unwrap()]);
        for tenues in [&[0x2D][..], &[ALT, CTRL, 0x2D], &[ALT, MAJ, 0x2D]] {
            assert!(relever(&mut g, &[]).is_empty());
            assert!(relever(&mut g, tenues).is_empty(), "{tenues:?}");
        }
        // Alt ajoutée après coup : ce n'est pas un nouvel appui.
        assert!(relever(&mut g, &[0x2D]).is_empty());
        assert!(relever(&mut g, &[ALT, 0x2D]).is_empty());
    }

    #[test]
    fn une_touche_deja_enfoncee_au_reglage_ne_compte_pas() {
        let mut g = Guet::nouveau([Combinaison::lire("F3").unwrap()]);
        assert!(relever(&mut g, &[0x72]).is_empty());
        assert!(relever(&mut g, &[]).is_empty());
        assert_eq!(relever(&mut g, &[0x72]), [0]);
    }

    #[test]
    fn ecritures_refusees() {
        for t in [
            "", "Alt+", "Alt+²", "F0", "F25", "Numpad12", "Super+A", "Alt+a",
        ] {
            assert_eq!(Combinaison::lire(t), None, "{t}");
        }
    }
}
