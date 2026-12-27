//! Les couleurs du personnage : peau, yeux, cheveux.
//!
//! Le joueur choisit son teint, ses yeux, ses cheveux et son maquillage dans l'éditeur du jeu. Le jeu ne les range
//! pas dans des images : il les calcule en direct à partir de réglages. On refait ici le même calcul, une fois.
//!
//! Formules reprises du portage de StarBreaker (`preview_tint.rs`, `preview_skin.rs`), licence MIT,
//! © 2026 Diogo Trindade : <https://github.com/diogotr7/StarBreaker> (texte dans `LICENCE-StarBreaker.txt`).
//! Toutes les couleurs sont linéaires, de 0 à 1.

use image::{Rgba32FImage, RgbaImage};

use crate::habits::lineaire;

pub type Couleur = [f32; 3];

pub fn melange(a: Couleur, b: Couleur, part: f32) -> Couleur {
    std::array::from_fn(|i| a[i] + (b[i] - a[i]) * part)
}
pub fn luminance(c: Couleur) -> f32 {
    c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
}
fn borne(x: f32) -> f32 {
    x.clamp(0., 1.)
}

/// Une image du jeu ramenée en couleurs linéaires. `donnees` : elle porte des mesures, pas des couleurs.
pub fn lire(i: &RgbaImage, donnees: bool) -> Rgba32FImage {
    let table: [f32; 256] = std::array::from_fn(|x| {
        if donnees {
            x as f32 / 255.
        } else {
            lineaire(x as u8)
        }
    });
    Rgba32FImage::from_fn(i.width(), i.height(), |x, y| {
        let [r, g, b, a] = i.get_pixel(x, y).0;
        image::Rgba([
            table[usize::from(r)],
            table[usize::from(g)],
            table[usize::from(b)],
            f32::from(a) / 255.,
        ])
    })
}
/// Le point d'une image à ces coordonnées, de 0 à 1.
pub fn point(i: &Rgba32FImage, uv: [f32; 2]) -> [f32; 4] {
    let place = |v: f32, cote: u32| ((v * cote as f32).max(0.) as u32).min(cote - 1);
    i.get_pixel(place(uv[0], i.width()), place(uv[1], i.height()))
        .0
}
pub fn moyenne(i: &Rgba32FImage) -> [f32; 4] {
    let n = (i.width() * i.height()) as f64;
    let somme = i.pixels().fold([0f64; 4], |s, p| {
        std::array::from_fn(|c| s[c] + f64::from(p.0[c]))
    });
    somme.map(|s| (s / n) as f32)
}

/// Le teint choisi, posé sur une peau photographiée.
pub struct Teint {
    pub voulu: Couleur,
    pub photo: Couleur,
    pub detail: f32,
}
impl Teint {
    /// `masque` : en rouge, où poser le teint ; en vert, combien garder du grain de la photo.
    pub fn poser(&self, peau: Couleur, masque: [f32; 4]) -> Couleur {
        let (voulu, photo) = (self.voulu, self.photo);
        let ecart = (0..3)
            .map(|i| (peau[i] - photo[i]).abs())
            .fold(0., f32::max);
        let clarte = luminance(voulu) - luminance(photo);
        let mut detail = self.detail + (self.detail.min(1.) - self.detail) * borne(ecart * 4.);
        detail *= if clarte < 0. {
            1. + borne(-2. * clarte)
        } else {
            1. / (1. + borne(clarte))
        };
        detail *= masque[1];
        let mut grain: Couleur = std::array::from_fn(|i| peau[i] / photo[i].max(1e-6));
        let vert_bleu = grain[1] * 0.7 + grain[2] * 0.3;
        let k = borne(4. * (photo[1] - voulu[1]).abs());
        for g in &mut grain[1..] {
            *g += (vert_bleu - *g) * k;
        }
        let teinte = std::array::from_fn(|i| borne(grain[i].powf(detail) * voulu[i]));
        melange(peau, teinte, masque[0])
    }
}

/// Taches de rousseur (`[0]`) et de soleil (`[1]`) : opacité et quantité.
pub struct Taches(pub [[f32; 2]; 2]);
impl Taches {
    pub fn visibles(&self) -> bool {
        self.0.iter().any(|t| t[0] > 0.)
    }
    pub fn poser(&self, mut peau: Couleur, masque: [f32; 4], numero: [f32; 4]) -> Couleur {
        const PALE: Couleur = [0.539_48, 0.158_961, 0.068_478];
        const SOMBRE: Couleur = [0.004_391, 0.003_035, 0.001_821];
        let fonce = 1. - borne((luminance(peau) - 0.004) / 0.396);
        for (i, [opacite, quantite]) in self.0.into_iter().enumerate() {
            if quantite >= numero[i] {
                let melanine = (fonce + (1. - numero[i]) * 0.2).min(1.);
                peau = melange(peau, melange(PALE, SOMBRE, melanine), masque[i] * opacite);
            }
        }
        peau
    }
}

/// Où un tatouage ou un maquillage se pose sur le visage : une grille de huit cases de côté.
#[derive(Clone, Copy)]
pub struct Cases {
    pub nombre: [f32; 2],
    pub decalage: [f32; 2],
}
impl Cases {
    /// Coordonnées dans l'image du motif ; None en dehors.
    pub fn place(&self, uv: [f32; 2], miroir: i32) -> Option<[f32; 2]> {
        const COTE: f32 = 8.;
        let ([nu, nv], [du, dv]) = (self.nombre, self.decalage);
        let mut u = (uv[0] * COTE - (COTE - nu + nu % 2.) / 2. - du) / nu;
        let v = (uv[1] * COTE - (COTE - nv - nv % 2.) / 2. + dv) / nv;
        if miroir != 0 {
            let cote = if miroir == 2 { u } else { 1. - u };
            u = cote * 2. - 1.;
            if miroir == 1 {
                // Des deux côtés à la fois.
                u = u.abs();
            }
        }
        ((0. ..1.).contains(&u) && (0. ..1.).contains(&v)).then_some([u, v])
    }
}

/// Fait tourner une couleur autour de l'axe des gris ; `angle` en radians.
fn tourner(c: Couleur, angle: f32) -> Couleur {
    let (s, k) = angle.sin_cos();
    let tiers = (1. - k) / 3.;
    let r = (1f32 / 3.).sqrt() * s;
    let c = c.map(f32::sqrt);
    [
        [k + tiers, tiers - r, tiers + r],
        [tiers + r, k + tiers, tiers - r],
        [tiers - r, tiers + r, k + tiers],
    ]
    .map(|l| borne(l[0] * c[0] + l[1] * c[1] + l[2] * c[2]).powi(2))
}

pub struct Tatouage {
    pub cases: Cases,
    pub rotation: f32,
    pub age: f32,
    pub miroir: i32,
}
impl Tatouage {
    pub fn poser(&self, peau: Couleur, uv: [f32; 2], motif: &Rgba32FImage) -> Couleur {
        let Some(uv) = self.cases.place(uv, self.miroir) else {
            return peau;
        };
        let [r, g, b, a] = point(motif, uv);
        let c = [r, g, b];
        let mut encre = melange(c, tourner(c, self.rotation * std::f32::consts::TAU), a);
        for e in &mut encre[..2] {
            *e = borne(*e + 0.1 * self.age);
        }
        let encre = melange([1.; 3], encre, borne(1. - self.age * 0.3));
        std::array::from_fn(|i| peau[i] * encre[i])
    }
}

/// Une couche de maquillage : trois couleurs, chacune posée par un canal du motif.
pub struct Maquillage {
    pub cases: Cases,
    pub creux: f32,
    pub opacite: Couleur,
    pub couleurs: [Couleur; 3],
}
impl Maquillage {
    pub fn poser(&self, peau: Couleur, uv: [f32; 2], creux: f32, motif: &Rgba32FImage) -> Couleur {
        let Some(uv) = self.cases.place(uv, 0) else {
            return peau;
        };
        let m = point(motif, uv);
        let mut reste = 1.;
        let mut couvert = 0.;
        let mut ajout = [0.; 3];
        for (i, c) in self.couleurs.iter().enumerate() {
            let part = m[i] * self.opacite[i] * reste;
            reste -= part;
            let part = part * (1. - self.creux + self.creux * creux);
            couvert += part;
            let eclat = borne(0.45 / (c[0] * 0.1 + c[1] * 0.7 + c[2] * 0.2).max(0.01));
            for (a, c) in ajout.iter_mut().zip(c) {
                *a += c * eclat * part;
            }
        }
        std::array::from_fn(|i| peau[i] * (1. - couvert) + ajout[i])
    }
}

/// L'œil : la couleur choisie teinte l'iris, que la transparence de l'image délimite.
pub fn iris(oeil: [f32; 4], couleur: Couleur) -> Couleur {
    let [r, g, b, a] = oeil;
    let c = [r, g, b];
    let teinte = std::array::from_fn(|i| borne(2. * couleur[i] * c[i]));
    melange(teinte, c, (1. - a).powi(8))
}

/// La couleur naturelle d'un cheveu : sa dose de mélanine, et la part rousse.
pub fn melanine(dose: f32, rousse: f32) -> Couleur {
    let brune = [0.419 * 1.2, 0.697 * 1.2, 1.37 * 1.2];
    let rouge = [0.187f32, 0.4, 1.05].map(|x| (x * 2.4).powf(1.35));
    let quantite = -(1. - dose * dose).max(0.0001).ln();
    let b = 0.3f32;
    let d = ((((0.245 * b + 5.574) * b - 10.73) * b + 2.532) * b - 0.215) * b + 5.969;
    std::array::from_fn(|i| {
        let absorbe: f32 = quantite * ((1. - rousse) * brune[i] + rousse * rouge[i]);
        (-absorbe.sqrt() * d).exp()
    })
}

/// La teinture : elle peut n'apparaître que vers la pointe.
#[derive(Clone, Copy)]
pub struct Teinture {
    pub quantite: f32,
    pub couleur: Couleur,
    pub variation: f32,
    pub depart: f32,
    pub fondu: f32,
}
impl Teinture {
    /// Ce qu'elle couvre à cette longueur du cheveu (0 à la racine, 1 à la pointe).
    pub fn part(&self, longueur: f32) -> f32 {
        let t = borne(borne(longueur.max(0.001) - self.depart) / self.fondu.max(0.001));
        t * t * (3. - 2. * t)
    }
}

pub struct Cheveux {
    pub dose: f32,
    pub rousse: f32,
    pub variation: f32,
    pub teinte: Couleur,
    /// Chaque mèche a son numéro : la couleur varie autour de la moyenne.
    pub numerotes: bool,
    pub teinture: Option<Teinture>,
}
impl Cheveux {
    /// `numero` : celui de la mèche ; `motif` : l'image de teinture ; `part` : ce que la teinture couvre.
    pub fn couleur(&self, numero: f32, motif: [f32; 4], part: f32) -> Couleur {
        let dose = self.dose
            + if self.numerotes {
                (numero - 0.5) * self.variation * 0.5
            } else {
                numero * numero * self.variation
            };
        let naturelle = melanine(borne(dose), self.rousse);
        let c = std::array::from_fn(|i| naturelle[i] * self.teinte[i]);
        let Some(t) = self.teinture.filter(|t| t.quantite > 0.) else {
            return c;
        };
        let quantite = t.quantite * motif[3] * motif[3];
        let teint = std::array::from_fn(|i| {
            borne((t.couleur[i] * motif[i]).sqrt() + (0.5 - numero) * 0.75 * t.variation).powi(2)
        });
        let meche = borne((quantite - numero) * 2.).sqrt();
        let pleine = quantite * quantite;
        melange(c, teint, (meche + (1. - meche) * pleine) * part)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn proche(a: Couleur, b: Couleur) {
        for i in 0..3 {
            assert!((a[i] - b[i]).abs() < 1e-3, "{a:?} au lieu de {b:?}");
        }
    }

    #[test]
    fn une_peau_moyenne_prend_le_teint_choisi() {
        let t = Teint {
            voulu: [0.3, 0.2, 0.1],
            photo: [0.1, 0.05, 0.04],
            detail: 1.5,
        };
        proche(
            t.poser([0.1, 0.05, 0.04], [1., 1., 0., 1.]),
            [0.3, 0.2, 0.1],
        );
        // Hors du masque (lèvres, sourcils), la photo reste.
        proche(
            t.poser([0.1, 0.05, 0.04], [0., 1., 0., 1.]),
            [0.1, 0.05, 0.04],
        );
    }

    #[test]
    fn l_iris_prend_la_couleur_et_le_blanc_reste_blanc() {
        proche(iris([0.5, 0.5, 0.5, 1.], [0.4, 0.2, 0.1]), [0.4, 0.2, 0.1]);
        proche(iris([0.8, 0.7, 0.6, 0.], [0.4, 0.2, 0.1]), [0.8, 0.7, 0.6]);
    }

    #[test]
    fn plus_de_melanine_fonce_et_une_teinture_pleine_la_couvre() {
        proche(melanine(0., 0.5), [1.; 3]);
        let (clair, brun) = (melanine(0.5, 0.), melanine(0.9, 0.));
        assert!(luminance(brun) < luminance(clair) && clair[0] > clair[2]);
        let teinture = Teinture {
            quantite: 1.,
            couleur: [0.6, 0.1, 0.3],
            variation: 0.,
            depart: 0.,
            fondu: 0.5,
        };
        let c = Cheveux {
            dose: 0.5,
            rousse: 0.,
            variation: 0.,
            teinte: [1.; 3],
            numerotes: true,
            teinture: Some(teinture),
        };
        proche(c.couleur(0.5, [1.; 4], teinture.part(0.6)), [0.6, 0.1, 0.3]);
        // À la racine, la couleur naturelle.
        proche(
            c.couleur(0.5, [1.; 4], teinture.part(0.)),
            melanine(0.5, 0.),
        );
    }

    #[test]
    fn un_motif_se_pose_dans_ses_cases() {
        let entier = Cases {
            nombre: [8., 8.],
            decalage: [0., 0.],
        };
        assert_eq!(entier.place([0.25, 0.5], 0), Some([0.25, 0.5]));
        let demi = Cases {
            nombre: [4., 4.],
            decalage: [0., 0.],
        };
        assert_eq!(demi.place([0.5, 0.5], 0), Some([0.5, 0.5]));
        assert_eq!(demi.place([0.1, 0.5], 0), None);
    }

    #[test]
    fn le_maquillage_couvre_selon_son_opacite() {
        let motif = Rgba32FImage::from_pixel(2, 2, image::Rgba([1., 0., 0., 1.]));
        let m = |o| Maquillage {
            cases: Cases {
                nombre: [8., 8.],
                decalage: [0., 0.],
            },
            creux: 0.,
            opacite: [o, 1., 1.],
            couleurs: [[0.4, 0.1, 0.1]; 3],
        };
        proche(m(1.).poser([0.5; 3], [0.5; 2], 1., &motif), [0.4, 0.1, 0.1]);
        proche(m(0.).poser([0.5; 3], [0.5; 2], 1., &motif), [0.5; 3]);
    }
}
