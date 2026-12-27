//! Essai sur un vrai Windows (CI), avec un faux jeu qui coupe les raccourcis comme Star Citizen
//! (`RIDEV_NOHOTKEYS`). Trois programmes : le jeu, le « joueur » qui presse les touches, et l'app.
//!
//! Windows n'y refuse jamais de passer une fenêtre devant : les deux secours de `mettre_devant`
//! (rattachement, pose par-dessus) n'y sont donc pas éprouvés. La pose sans clavier, elle, l'est.
//!
//!     cargo run -p raccourcis --example faux_jeu

#[cfg(not(windows))]
fn main() {
    println!("Rien à essayer hors de Windows.");
}

#[cfg(windows)]
fn main() {
    essai::main();
}

#[cfg(windows)]
mod essai {
    use std::io::{BufRead, BufReader};
    use std::process::{Child, Command, Stdio};
    use std::ptr::{null, null_mut};
    use std::time::{Duration, Instant};

    use raccourcis::manettes::{Bouton, Choix, Geste, Lecteur, Reglage};
    use raccourcis::{fenetres, Combinaison, Guet};
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;
    use windows_sys::Win32::UI::Input::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;

    const INSER: u16 = 0x2D;

    fn large(t: &str) -> Vec<u16> {
        t.encode_utf16().chain([0]).collect()
    }

    fn fenetre(nom: &str) -> HWND {
        let (classe, nom) = (large(&format!("essai-{nom}")), large(nom));
        unsafe {
            let c = WNDCLASSW {
                lpfnWndProc: Some(DefWindowProcW),
                lpszClassName: classe.as_ptr(),
                hInstance: GetModuleHandleW(null()),
                ..std::mem::zeroed()
            };
            RegisterClassW(&c);
            CreateWindowExW(
                0,
                classe.as_ptr(),
                nom.as_ptr(),
                WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                50,
                50,
                600,
                400,
                null_mut(),
                null_mut(),
                c.hInstance,
                null(),
            )
        }
    }

    /// Traite les messages pendant `duree`. Rend le nombre de raccourcis remis par Windows.
    fn traiter(duree: Duration, mut a_chaque_tour: impl FnMut()) -> u32 {
        let (fin, mut remis) = (Instant::now() + duree, 0);
        while Instant::now() < fin {
            unsafe {
                let mut m: MSG = std::mem::zeroed();
                while PeekMessageW(&mut m, null_mut(), 0, 0, PM_REMOVE) != 0 {
                    remis += u32::from(m.message == WM_HOTKEY);
                    DispatchMessageW(&m);
                }
            }
            a_chaque_tour();
            std::thread::sleep(Duration::from_millis(10));
        }
        remis
    }

    fn jeu(coupe: bool) {
        let f = fenetre("jeu");
        unsafe {
            if coupe {
                let clavier = RAWINPUTDEVICE {
                    usUsagePage: 1,
                    usUsage: 6,
                    dwFlags: RIDEV_NOLEGACY | RIDEV_NOHOTKEYS,
                    hwndTarget: f,
                };
                let taille = size_of::<RAWINPUTDEVICE>() as u32;
                assert_ne!(RegisterRawInputDevices(&clavier, 1, taille), 0);
            }
            fenetres::mettre_devant(f as isize);
        }
        println!("{}", f as isize);
        traiter(Duration::from_secs(40), || {});
    }

    /// Le joueur : un programme à part, pour que l'app n'ait aucun droit de plus que chez lui.
    fn presser() {
        let envoyer = |touche: u16, drapeaux: u32| unsafe {
            let mut e: INPUT = std::mem::zeroed();
            e.r#type = INPUT_KEYBOARD;
            e.Anonymous.ki.wVk = touche;
            e.Anonymous.ki.dwFlags = drapeaux;
            assert_eq!(SendInput(1, &e, size_of::<INPUT>() as i32), 1);
            std::thread::sleep(Duration::from_millis(60));
        };
        envoyer(VK_MENU, 0);
        envoyer(INSER, KEYEVENTF_EXTENDEDKEY);
        envoyer(INSER, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP);
        envoyer(VK_MENU, KEYEVENTF_KEYUP);
    }

    fn lancer(role: &str) -> Child {
        Command::new(std::env::current_exe().unwrap())
            .arg(role)
            .stdout(Stdio::piped())
            .spawn()
            .unwrap()
    }

    fn partie(role: &str) -> (u32, usize) {
        let mut j = lancer(role);
        let mut ligne = String::new();
        BufReader::new(j.stdout.take().unwrap())
            .read_line(&mut ligne)
            .unwrap();
        let jeu: isize = ligne.trim().parse().unwrap();
        let moi = fenetre("app") as isize;
        unsafe { RegisterHotKey(null_mut(), 1, MOD_ALT | MOD_NOREPEAT, u32::from(INSER)) };
        // Le jeu passe devant, comme quand le joueur joue.
        fenetres::mettre_devant(moi);
        fenetres::rendre(jeu, moi);
        traiter(Duration::from_millis(500), || {});
        let devant_avant = fenetres::celle_de_devant() == Some(jeu);

        let mut guet = Guet::nouveau([Combinaison::lire("Alt+Insert").unwrap()]);
        guet.relever(fenetres::enfoncee);
        let mut vus = 0;
        let mut joueur = lancer("presser");
        let remis = traiter(Duration::from_secs(2), || {
            vus += guet.relever(fenetres::enfoncee).len();
        });
        joueur.wait().unwrap();

        let encore = fenetres::celle_de_devant() == Some(jeu);
        let simple = unsafe { SetForegroundWindow(moi as HWND) } != 0
            && fenetres::celle_de_devant() == Some(moi);
        if simple {
            fenetres::rendre(jeu, moi);
        }
        let mis = fenetres::mettre_devant(moi);
        traiter(Duration::from_millis(300), || {});
        let devant = fenetres::celle_de_devant() == Some(moi);
        let rendu = fenetres::rendre(jeu, moi);
        traiter(Duration::from_millis(300), || {});
        let retour = fenetres::celle_de_devant() == Some(jeu);

        // Depuis un stick : l'app se pose sur le jeu, qui garde le clavier, puis repasse derrière.
        let dessus =
            || unsafe { GetWindowLongPtrW(moi as HWND, GWL_EXSTYLE) } & WS_EX_TOPMOST as isize != 0;
        unsafe { ShowWindow(moi as HWND, SW_MINIMIZE) };
        fenetres::rendre(jeu, moi);
        fenetres::poser(moi);
        traiter(Duration::from_millis(300), || {});
        let posee = dessus() && unsafe { IsIconic(moi as HWND) } == 0;
        let garde = fenetres::celle_de_devant() == Some(jeu);
        let retiree = fenetres::rendre(jeu, moi) && !dessus();
        println!("{role}: jeu devant {devant_avant}/{encore}, remis par Windows {remis}, vus {vus}, SetForegroundWindow seul {simple}, mettre_devant {mis}/{devant}, rendre {rendu}/{retour}");
        unsafe {
            UnregisterHotKey(null_mut(), 1);
            DestroyWindow(moi as HWND);
        }
        j.kill().unwrap();
        j.wait().unwrap();
        assert!(devant_avant && encore, "le faux jeu n'était pas devant");
        assert!(mis && devant, "l'app n'est pas passée devant");
        assert!(rendu && retour, "le jeu n'est pas revenu devant");
        assert!(
            posee && retiree,
            "l'app n'est pas posée ({posee}) ou pas retirée ({retiree})"
        );
        assert!(garde, "le jeu a perdu le clavier");
        (remis, vus)
    }

    /// La CI n'a pas de stick : on vérifie que Windows accepte l'abonnement, deux fois de suite.
    fn sticks() {
        let l = Lecteur::demarrer(|e| println!("stick : {e:?}")).unwrap();
        for _ in 0..2 {
            l.regler(Reglage {
                choix: vec![Choix {
                    id: "trading".into(),
                    bouton: Bouton::lire("js2_button67").unwrap(),
                    geste: Geste::Court,
                }],
                capture: false,
            })
            .unwrap();
            l.regler(Reglage::default()).unwrap();
        }
        println!("abonnement aux sticks accepté");
    }

    pub fn main() {
        match std::env::args().nth(1).as_deref() {
            Some("jeu") => jeu(false),
            Some("jeu-qui-coupe") => jeu(true),
            Some("presser") => presser(),
            _ => {
                sticks();
                assert_eq!(partie("jeu"), (1, 1));
                // Le défaut vu chez Nate le 24/12/2026 : Windows ne remet rien, l'état des touches si.
                assert_eq!(partie("jeu-qui-coupe"), (0, 1));
            }
        }
    }
}
