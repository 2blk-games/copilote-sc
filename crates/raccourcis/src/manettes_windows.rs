//! Lecture des manettes par Windows (« Raw Input »), dans un fil à part. `RIDEV_INPUTSINK` remet les
//! boutons à l'app même quand le jeu est devant ; le jeu les reçoit aussi, comme d'habitude. Seules
//! les manettes sont demandées : ni clavier ni souris ne passent par ici.
//!
//! Windows n'accepte qu'un abonné par programme et par sorte d'appareil : ce fil doit rester le seul.

use std::cell::RefCell;
use std::collections::BTreeSet;
use std::ptr::{null, null_mut};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::time::Instant;

use windows_sys::Win32::Devices::HumanInterfaceDevice::{
    HidP_GetUsages, HidP_Input, HidP_MaxUsageListLength, HIDP_STATUS_SUCCESS,
};
use windows_sys::Win32::Foundation::{GetLastError, HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::Input::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

use super::{nommer, Evenement, Reglage, Suivi};

const PAGE_GENERALE: u16 = 1;
const PAGE_BOUTONS: u16 = 9;
/// Joystick, manette de jeu, contrôleur à plusieurs axes.
const SORTES: [u16; 3] = [4, 5, 8];
const REGLER: u32 = WM_APP + 1;
const REVEIL: usize = 1;

/// Le fil de lecture. Il vit autant que l'app.
pub struct Lecteur {
    fenetre: isize,
    reglages: Sender<Demande>,
}

/// Un réglage, et où répondre s'il est pris.
type Demande = (Reglage, Sender<Result<(), String>>);

impl Lecteur {
    /// `recu` est appelé depuis le fil de lecture : il doit rendre la main tout de suite.
    pub fn demarrer(recu: impl Fn(Evenement) + Send + 'static) -> Result<Self, String> {
        let (reglages, a_regler) = channel();
        let (pret, attendre) = channel();
        std::thread::spawn(move || {
            let f = creer();
            if f.is_null() {
                let _ = pret.send(Err(derniere("fenêtre de lecture des sticks")));
                return;
            }
            LECTURE.with(|l| {
                *l.borrow_mut() = Some(Lecture {
                    fenetre: f,
                    a_regler,
                    recu: Box::new(recu),
                    suivi: Suivi::default(),
                    appareils: Vec::new(),
                    abonne: false,
                });
            });
            let _ = pret.send(Ok(f as isize));
            unsafe {
                let mut m: MSG = std::mem::zeroed();
                while GetMessageW(&mut m, null_mut(), 0, 0) > 0 {
                    DispatchMessageW(&m);
                }
            }
        });
        let fenetre = attendre.recv().map_err(|e| e.to_string())??;
        Ok(Self { fenetre, reglages })
    }

    /// Remplace les boutons suivis. Sans aucun bouton, l'app ne lit plus rien.
    pub fn regler(&self, reglage: Reglage) -> Result<(), String> {
        let (reponse, attendre) = channel();
        self.reglages
            .send((reglage, reponse))
            .map_err(|e| e.to_string())?;
        if unsafe { PostMessageW(self.fenetre as HWND, REGLER, 0, 0) } == 0 {
            return Err(derniere("réglage des boutons"));
        }
        attendre.recv().map_err(|e| e.to_string())?
    }
}

struct Appareil {
    poignee: isize,
    nom: String,
    /// Description des rapports de l'appareil, donnée par Windows. En `u64` pour être bien alignée.
    description: Vec<u64>,
}

struct Lecture {
    fenetre: HWND,
    a_regler: Receiver<Demande>,
    recu: Box<dyn Fn(Evenement)>,
    suivi: Suivi,
    appareils: Vec<Appareil>,
    abonne: bool,
}

thread_local! {
    static LECTURE: RefCell<Option<Lecture>> = const { RefCell::new(None) };
}

fn derniere(quoi: &str) -> String {
    format!("{quoi} : erreur Windows {}", unsafe { GetLastError() })
}

/// Une fenêtre qui ne reçoit que des messages : jamais affichée.
fn creer() -> HWND {
    let nom: Vec<u16> = "copilote-manettes\0".encode_utf16().collect();
    unsafe {
        let c = WNDCLASSW {
            lpfnWndProc: Some(traiter),
            lpszClassName: nom.as_ptr(),
            hInstance: GetModuleHandleW(null()),
            ..std::mem::zeroed()
        };
        RegisterClassW(&c);
        CreateWindowExW(
            0,
            nom.as_ptr(),
            null(),
            0,
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
            null_mut(),
            c.hInstance,
            null(),
        )
    }
}

unsafe extern "system" fn traiter(f: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    LECTURE.with(|lecture| {
        // Déjà emprunté : un message arrivé pendant un appel à Windows, sans intérêt ici.
        let Ok(mut lecture) = lecture.try_borrow_mut() else {
            return;
        };
        let Some(lecture) = lecture.as_mut() else {
            return;
        };
        match message {
            REGLER => lecture.regler(),
            WM_INPUT => lecture.lire(l as HRAWINPUT),
            WM_INPUT_DEVICE_CHANGE => lecture.recenser(),
            WM_TIMER => {
                let e = lecture.suivi.tic(Instant::now());
                lecture.annoncer(e);
            }
            _ => {}
        }
    });
    unsafe { DefWindowProcW(f, message, w, l) }
}

impl Lecture {
    fn annoncer(&self, evenements: Vec<Evenement>) {
        for e in evenements {
            (self.recu)(e);
        }
        unsafe {
            match self.suivi.echeance() {
                Some(t) => {
                    let ms = t.saturating_duration_since(Instant::now()).as_millis() as u32;
                    SetTimer(self.fenetre, REVEIL, ms + 1, None);
                }
                None => {
                    KillTimer(self.fenetre, REVEIL);
                }
            }
        }
    }

    fn regler(&mut self) {
        while let Ok((r, reponse)) = self.a_regler.try_recv() {
            let e = self.suivi.regler(r);
            self.annoncer(e);
            let _ = reponse.send(self.abonner());
        }
    }

    /// S'abonne aux manettes, ou s'en désabonne quand plus aucun bouton n'est choisi.
    fn abonner(&mut self) -> Result<(), String> {
        let utile = !self.suivi.inutile();
        if utile == self.abonne {
            return Ok(());
        }
        let (drapeaux, cible) = if utile {
            (RIDEV_INPUTSINK | RIDEV_DEVNOTIFY, self.fenetre)
        } else {
            (RIDEV_REMOVE, null_mut())
        };
        let demandes = SORTES.map(|usage| RAWINPUTDEVICE {
            usUsagePage: PAGE_GENERALE,
            usUsage: usage,
            dwFlags: drapeaux,
            hwndTarget: cible,
        });
        let taille = size_of::<RAWINPUTDEVICE>() as u32;
        let fait = unsafe {
            RegisterRawInputDevices(demandes.as_ptr(), demandes.len() as u32, taille) != 0
        };
        if !fait {
            return Err(derniere("abonnement aux sticks"));
        }
        self.abonne = utile;
        if utile {
            self.recenser();
        } else {
            self.oublier(|_| true);
        }
        Ok(())
    }

    /// Oublie des manettes, après avoir relâché leurs boutons.
    fn oublier(&mut self, partie: impl Fn(&Appareil) -> bool) {
        let mut e = Vec::new();
        for a in self.appareils.iter().filter(|a| partie(a)) {
            e.extend(self.suivi.debrancher(&a.nom));
        }
        self.appareils.retain(|a| !partie(a));
        self.annoncer(e);
    }

    /// Relit la liste des manettes : une a été branchée ou débranchée.
    fn recenser(&mut self) {
        let vues = manettes();
        // Une manette qui change de numéro repart de zéro.
        self.oublier(|a| !vues.iter().any(|(h, nom)| *h == a.poignee && *nom == a.nom));
        for (poignee, nom) in vues {
            if self.appareils.iter().any(|a| a.poignee == poignee) {
                continue;
            }
            if let Some(description) = information(poignee, RIDI_PREPARSEDDATA) {
                self.appareils.push(Appareil {
                    poignee,
                    nom,
                    description,
                });
            }
        }
    }

    fn lire(&mut self, entree: HRAWINPUT) {
        let entete = size_of::<RAWINPUTHEADER>() as u32;
        let mut taille = 0;
        let mut tampon: Vec<u64>;
        unsafe {
            GetRawInputData(entree, RID_INPUT, null_mut(), &mut taille, entete);
            if taille < entete {
                return;
            }
            tampon = vec![0; (taille as usize).div_ceil(8)];
            let lus = GetRawInputData(
                entree,
                RID_INPUT,
                tampon.as_mut_ptr().cast(),
                &mut taille,
                entete,
            );
            if lus != taille {
                return;
            }
        }
        let brut = tampon.as_ptr().cast::<RAWINPUT>();
        let (poignee, par_rapport, nombre, debut) = unsafe {
            if (*brut).header.dwType != RIM_TYPEHID {
                return;
            }
            let hid = &raw const (*brut).data.hid;
            let debut = (&raw const (*hid).bRawData).cast::<u8>();
            (
                (*brut).header.hDevice as isize,
                (*hid).dwSizeHid as usize,
                (*hid).dwCount as usize,
                debut as usize - brut as usize,
            )
        };
        if debut + par_rapport * nombre > taille as usize {
            return;
        }
        if !self.appareils.iter().any(|a| a.poignee == poignee) {
            self.recenser();
        }
        let Some(a) = self.appareils.iter().find(|a| a.poignee == poignee) else {
            return;
        };
        let mut e = Vec::new();
        for i in 0..nombre {
            let rapport = unsafe {
                std::slice::from_raw_parts_mut(
                    tampon
                        .as_mut_ptr()
                        .cast::<u8>()
                        .add(debut + i * par_rapport),
                    par_rapport,
                )
            };
            if let Some(b) = boutons(&a.description, rapport) {
                e.extend(self.suivi.relever(&a.nom, b, Instant::now()));
            }
        }
        if !e.is_empty() || self.suivi.echeance().is_some() {
            self.annoncer(e);
        }
    }
}

/// Les boutons enfoncés dans ce rapport. None si le rapport parle d'autre chose.
fn boutons(description: &[u64], rapport: &mut [u8]) -> Option<BTreeSet<u16>> {
    let d = description.as_ptr() as isize;
    unsafe {
        let mut n = HidP_MaxUsageListLength(HidP_Input, PAGE_BOUTONS, d);
        let mut liste = vec![0u16; n as usize];
        let etat = HidP_GetUsages(
            HidP_Input,
            PAGE_BOUTONS,
            0,
            liste.as_mut_ptr(),
            &mut n,
            d,
            rapport.as_mut_ptr().cast(),
            rapport.len() as u32,
        );
        (etat == HIDP_STATUS_SUCCESS).then(|| liste[..n as usize].iter().copied().collect())
    }
}

/// Une information sur un appareil, telle que Windows la donne.
fn information(poignee: isize, quoi: u32) -> Option<Vec<u64>> {
    let h = poignee as _;
    unsafe {
        let mut n = 0;
        GetRawInputDeviceInfoW(h, quoi, null_mut(), &mut n);
        // Le nom se compte en caractères de deux octets, le reste en octets.
        let octets = n as usize * if quoi == RIDI_DEVICENAME { 2 } else { 1 };
        let mut v = vec![0u64; octets.div_ceil(8)];
        let lus = GetRawInputDeviceInfoW(h, quoi, v.as_mut_ptr().cast(), &mut n);
        (octets > 0 && lus != u32::MAX && lus > 0).then_some(v)
    }
}

/// Les manettes que voit l'app, avec leur nom.
fn manettes() -> Vec<(isize, String)> {
    let taille = size_of::<RAWINPUTDEVICELIST>() as u32;
    let liste = unsafe {
        let mut n = 0;
        GetRawInputDeviceList(null_mut(), &mut n, taille);
        let mut v = vec![std::mem::zeroed::<RAWINPUTDEVICELIST>(); n as usize];
        let lus = GetRawInputDeviceList(v.as_mut_ptr(), &mut n, taille);
        v.truncate(if lus == u32::MAX { 0 } else { lus as usize });
        v
    };
    let (poignees, identites): (Vec<_>, Vec<_>) = liste
        .iter()
        .filter(|a| a.dwType == RIM_TYPEHID)
        .filter_map(|a| {
            let h = a.hDevice as isize;
            let (fabricant, produit) = identite(h)?;
            let chemin: Vec<u16> = information(h, RIDI_DEVICENAME)?
                .iter()
                .flat_map(|m| m.to_ne_bytes())
                .collect::<Vec<u8>>()
                .chunks_exact(2)
                .map(|c| u16::from_ne_bytes([c[0], c[1]]))
                .take_while(|c| *c != 0)
                .collect();
            Some((h, (String::from_utf16_lossy(&chemin), fabricant, produit)))
        })
        .unzip();
    poignees.into_iter().zip(nommer(&identites)).collect()
}

/// Fabricant et produit, si l'appareil est une manette.
fn identite(poignee: isize) -> Option<(u32, u32)> {
    unsafe {
        let mut i: RID_DEVICE_INFO = std::mem::zeroed();
        let mut n = size_of::<RID_DEVICE_INFO>() as u32;
        i.cbSize = n;
        let lus =
            GetRawInputDeviceInfoW(poignee as _, RIDI_DEVICEINFO, (&raw mut i).cast(), &mut n);
        if lus == u32::MAX || lus == 0 || i.dwType != RIM_TYPEHID {
            return None;
        }
        let h = i.Anonymous.hid;
        (h.usUsagePage == PAGE_GENERALE && SORTES.contains(&h.usUsage))
            .then_some((h.dwVendorId, h.dwProductId))
    }
}
