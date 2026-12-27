//! Appels directs à Windows. `set_focus` de Tauri n'est pas utilisé exprès : quand Windows refuse, il
//! simule un appui sur Alt, que le jeu recevrait (ADR 0006 : aucune touche simulée).

use std::ptr::null_mut;

use windows_sys::Win32::Foundation::HWND;
use windows_sys::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible,
    SetForegroundWindow, SetWindowPos, ShowWindow, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_RESTORE, SW_SHOWNOACTIVATE,
};

const SANS_BOUGER: u32 = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;

/// Cette touche est-elle enfoncée, quel que soit le programme qui a le clavier ?
pub fn enfoncee(touche: u16) -> bool {
    // Le bit de poids fort (donc un nombre négatif) : enfoncée en ce moment.
    unsafe { GetAsyncKeyState(i32::from(touche)) < 0 }
}

pub fn celle_de_devant() -> Option<isize> {
    let f = unsafe { GetForegroundWindow() };
    (!f.is_null()).then_some(f as isize)
}

/// Donne le clavier à la fenêtre `f`. À appeler depuis le fil de cette fenêtre. Windows réserve ce
/// droit au programme qui vient de recevoir une touche ; sinon on se rattache un instant à la file du
/// programme de devant. Faux : `f` est posée par-dessus tout, sans le clavier, jusqu'à `rendre`.
pub fn mettre_devant(f: isize) -> bool {
    let h = f as HWND;
    unsafe {
        if SetForegroundWindow(h) == 0 || celle_de_devant() != Some(f) {
            let autre = GetWindowThreadProcessId(GetForegroundWindow(), null_mut());
            let moi = GetCurrentThreadId();
            if autre != 0 && autre != moi && AttachThreadInput(moi, autre, 1) != 0 {
                SetForegroundWindow(h);
                AttachThreadInput(moi, autre, 0);
            }
        }
        let devant = celle_de_devant() == Some(f);
        let place = if devant { HWND_NOTOPMOST } else { HWND_TOPMOST };
        SetWindowPos(h, place, 0, 0, 0, 0, SANS_BOUGER);
        devant
    }
}

/// Pose `f` par-dessus tout sans lui donner le clavier : le jeu le garde, donc les sticks aussi.
pub fn poser(f: isize) {
    let h = f as HWND;
    unsafe {
        if IsIconic(h) != 0 || IsWindowVisible(h) == 0 {
            ShowWindow(h, SW_SHOWNOACTIVATE);
        }
        SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, SANS_BOUGER);
    }
}

/// Rend la place à `avant` (le jeu) et passe `f` derrière. Faux si `avant` n'existe plus ou ne veut pas revenir.
pub fn rendre(avant: isize, f: isize) -> bool {
    let a = avant as HWND;
    unsafe {
        if IsWindow(a) == 0 {
            return false;
        }
        // Un jeu en plein écran exclusif se réduit quand il perd le clavier.
        if IsIconic(a) != 0 {
            ShowWindow(a, SW_RESTORE);
        }
        if celle_de_devant() != Some(avant) && SetForegroundWindow(a) == 0 {
            return false;
        }
        SetWindowPos(f as HWND, HWND_BOTTOM, 0, 0, 0, 0, SANS_BOUGER);
        true
    }
}

/// Un compteur que Windows avance à chaque copie, sans rien dire du contenu : il évite d'ouvrir le
/// presse-papiers quand rien n'a changé.
pub fn numero_presse_papiers() -> u32 {
    unsafe { windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber() }
}
