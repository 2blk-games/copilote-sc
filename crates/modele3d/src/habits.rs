//! Habille une tenue de ses vraies textures.
//!
//! `armour export` pose et anime le personnage, mais ne donne à ses pièces qu'un aplat. Le même outil sait en
//! revanche décrire leurs matières, images comprises (`--kind package`). On réunit les deux : chaque matière du
//! modèle retrouve sa description par son nom, et l'image que le jeu calcule en direct est fabriquée ici une
//! fois pour toutes.
//!
//! Une pièce d'armure est faite de quatre couches au plus (peinture, tissu, caoutchouc, métal…), chacune avec son
//! motif et sa teinte ; une image de mélange dit, en rouge, vert et bleu, où passent la deuxième, la troisième et
//! la quatrième. L'usure est laissée de côté, comme pour les vaisseaux.

use std::collections::HashMap;
use std::io::Cursor;
use std::path::{Path, PathBuf};

use image::{imageops, Rgb, RgbImage, RgbaImage};
use serde_json::{json, Value};

use crate::personnage::{self as corps, Couleur};
use crate::{ecrire, Sortie, Source};

/// Côté maximal d'une image fabriquée.
const COTE: u32 = 1024;

/// Ce qu'une matière devient dans le modèle : ses images (déjà rangées) et ses réglages.
type Matiere = Value;

struct Atelier {
    racine: PathBuf,
    sortie: Sortie,
    images: Vec<Value>,
    /// Les images reprises telles quelles, partagées entre les pièces d'un même vêtement.
    deja: HashMap<String, usize>,
    lues: HashMap<String, RgbaImage>,
    /// La couleur des mèches du personnage, pour l'ombre qu'elles laissent sur la peau.
    chevelure: Option<Couleur>,
    barbe: Option<Couleur>,
}

/// Les cheveux d'une matière : mélanine, teinte et teinture choisies par le joueur.
fn pigments(m: &Value) -> corps::Cheveux {
    let teinture = || {
        Some(corps::Teinture {
            quantite: nombre(m, "DyeAmount")?,
            couleur: regle(m, "DyeColor")?,
            variation: nombre(m, "DyePigmentVariation").unwrap_or(0.),
            depart: nombre(m, "DyeShift").unwrap_or(0.),
            fondu: nombre(m, "DyeFadeout").unwrap_or(0.),
        })
    };
    let coloree = option(m, "HAIR_COAT") || !option(m, "NO_BAKED_DATA");
    corps::Cheveux {
        dose: nombre(m, "BaseMelanin").unwrap_or(0.8),
        rousse: nombre(m, "BaseMelaninRedness").unwrap_or(0.),
        variation: nombre(m, "BaseMelaninVariation").unwrap_or(0.),
        teinte: regle(m, "BaseTintColor").unwrap_or([1.; 3]),
        numerotes: option(m, "CARD_ID_MAP"),
        teinture: coloree.then(teinture).flatten(),
    }
}

pub(crate) fn lineaire(x: u8) -> f32 {
    let x = f32::from(x) / 255.;
    if x <= 0.040_45 {
        x / 12.92
    } else {
        ((x + 0.055) / 1.055).powf(2.4)
    }
}
fn srgb(x: f32) -> u8 {
    let x = x.clamp(0., 1.);
    let y = if x <= 0.003_130_8 {
        x * 12.92
    } else {
        1.055 * x.powf(1. / 2.4) - 0.055
    };
    (y * 255. + 0.5) as u8
}
fn octet(x: f32) -> u8 {
    (x.clamp(0., 1.) * 255. + 0.5) as u8
}
fn melanger(a: &mut [f32; 5], b: &[f32; 5], part: f32) {
    for (a, b) in a.iter_mut().zip(b) {
        *a += (*b - *a) * part;
    }
}

/// Une couche prête à peindre : couleur (linéaire), rugosité, métal, et son motif ramené à la taille d'un carreau.
struct Couche {
    teinte: [f32; 5],
    motif: Option<(RgbImage, f32)>,
}

impl Couche {
    fn couleur(&self, x: u32, y: u32, clair: &[f32; 256]) -> [f32; 5] {
        let mut c = self.teinte;
        if let Some((motif, repetition)) = &self.motif {
            let place =
                |v: u32, cote: u32| ((v as f32 * repetition).fract() * cote as f32) as u32 % cote;
            let p = motif.get_pixel(place(x, motif.width()), place(y, motif.height()));
            for (c, p) in c.iter_mut().zip(p.0) {
                *c *= clair[usize::from(p)];
            }
        }
        c
    }
}

fn reglage(liste: &Value, nom: &str) -> Option<f32> {
    liste.as_array()?.iter().find(|a| a["name"] == nom)?["value"]
        .as_str()?
        .parse()
        .ok()
}
/// Un réglage du shader : un nombre, ou une couleur « r,g,b ».
fn regle<const N: usize>(m: &Value, nom: &str) -> Option<[f32; N]> {
    let v = m["authored_public_params"]
        .as_array()?
        .iter()
        .find(|a| a["name"] == nom)?["value"]
        .as_str()?;
    let mut l = v.split(',').map(|x| x.trim().parse().ok());
    let mut r = [0.; N];
    for x in &mut r {
        *x = l.next()??;
    }
    Some(r)
}
fn nombre(m: &Value, nom: &str) -> Option<f32> {
    regle::<1>(m, nom).map(|[x]| x)
}
/// Une option du shader, cochée dans la matière.
fn option(m: &Value, nom: &str) -> bool {
    m["decoded_feature_flags"]["tokens"]
        .as_array()
        .is_some_and(|l| l.iter().any(|t| t == nom))
}
fn trois(v: &Value) -> [f32; 3] {
    std::array::from_fn(|i| v[i].as_f64().unwrap_or(1.) as f32)
}
/// L'image rangée à cette place du shader du jeu.
fn place<'a>(m: &'a Value, slot: &str) -> Option<&'a str> {
    m["texture_slots"]
        .as_array()?
        .iter()
        .find(|t| t["slot"] == slot)?["export_path"]
        .as_str()
}

impl Atelier {
    fn lire(&mut self, chemin: &str) -> Option<&RgbaImage> {
        if !self.lues.contains_key(chemin) {
            // Le chemin vient d'un fichier : il ne doit pas sortir du dossier.
            if chemin.contains("..") || Path::new(chemin).is_absolute() || chemin.contains(':') {
                return None;
            }
            let i = image::open(self.racine.join(chemin)).ok()?.into_rgba8();
            self.lues.insert(chemin.into(), i);
        }
        self.lues.get(chemin)
    }

    fn ranger(&mut self, octets: Vec<u8>, genre: &str) -> usize {
        let vue = self.sortie.vue(octets, json!({}));
        self.images
            .push(json!({ "bufferView": vue, "mimeType": genre }));
        self.images.len() - 1
    }
    fn jpeg(&mut self, i: &RgbImage, qualite: u8) -> Option<usize> {
        let mut o = Cursor::new(Vec::new());
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut o, qualite)
            .encode_image(i)
            .ok()?;
        Some(self.ranger(o.into_inner(), "image/jpeg"))
    }

    /// Une image du jeu reprise telle quelle, sans sa transparence (elle porte une autre donnée).
    fn reprise(&mut self, chemin: Option<&str>) -> Option<usize> {
        let chemin = chemin?;
        if let Some(i) = self.deja.get(chemin) {
            return Some(*i);
        }
        let i = image::DynamicImage::ImageRgba8(self.lire(chemin)?.clone()).into_rgb8();
        let n = self.jpeg(&i, 92)?;
        self.deja.insert(chemin.into(), n);
        Some(n)
    }

    /// Une image du jeu en couleurs linéaires ; `donnees` : elle porte des mesures, pas des couleurs.
    fn carte(&mut self, m: &Value, slot: &str, donnees: bool) -> Option<image::Rgba32FImage> {
        Some(corps::lire(self.lire(place(m, slot)?)?, donnees))
    }

    /// La peau : la photo du visage, au teint du joueur, avec ses taches, son tatouage et son maquillage.
    fn peau(&mut self, m: &Value) -> Option<usize> {
        let photo = self.carte(m, "TexSlot1", false)?;
        let cases = |nom: &str| {
            Some(corps::Cases {
                nombre: [
                    nombre(m, &format!("{nom}NumTilesU"))?,
                    nombre(m, &format!("{nom}NumTilesV"))?,
                ],
                decalage: [
                    nombre(m, &format!("{nom}OffsetU"))?,
                    nombre(m, &format!("{nom}OffsetV"))?,
                ],
            })
        };
        let teint = option(m, "TONE_ADJUSTMENT")
            .then(|| {
                Some(corps::Teint {
                    voulu: regle(m, "FinalSkinTone")?,
                    photo: regle(m, "SourceAverageColor")?,
                    detail: nombre(m, "SourceDetail")?,
                })
            })
            .flatten();
        let masque = self.carte(m, "TexSlot7", true);
        let retouches = option(m, "CUSTOMISATION_ADVANCED");
        let reglage_de = |nom: &str| nombre(m, nom).unwrap_or(0.);
        let taches = corps::Taches([
            [reglage_de("FrecklesOpacity"), reglage_de("FrecklesAmount")],
            [reglage_de("SunSpotsOpacity"), reglage_de("SunSpotsAmount")],
        ]);
        // Sans l'une de ses deux images, une tache n'est pas dessinée.
        let taches = (retouches && taches.visibles())
            .then(|| {
                Some((
                    taches,
                    self.carte(m, "TexSlot5", true)?,
                    self.carte(m, "TexSlot10", true)?,
                ))
            })
            .flatten();
        let tatouage = retouches
            .then(|| {
                let t = corps::Tatouage {
                    cases: cases("Tattoo")?,
                    rotation: reglage_de("TattooHueRotation"),
                    age: reglage_de("TattooAge"),
                    miroir: reglage_de("TattooMirror") as i32,
                };
                Some((t, self.carte(m, "TexSlot9", false)?))
            })
            .flatten();
        let mut maquillages = Vec::new();
        for n in (1..=3).filter(|_| retouches) {
            let nom = format!("Makeup{n}");
            let couleur = |c: &str| regle::<3>(m, &format!("{nom}Diffuse{c}"));
            let opacite = |c: &str| nombre(m, &format!("{nom}Opacity{c}"));
            let (Some(cases), Some(motif)) = (
                cases(&nom),
                self.carte(m, &format!("TexSlot{}", 12 + n), true),
            ) else {
                continue;
            };
            let (Some(r), Some(g), Some(b)) = (couleur("R"), couleur("G"), couleur("B")) else {
                continue;
            };
            maquillages.push((
                corps::Maquillage {
                    cases,
                    creux: reglage_de(&format!("{nom}CavityWeight")),
                    opacite: ["R", "G", "B"].map(|c| opacite(c).unwrap_or(1.)),
                    couleurs: [r, g, b],
                },
                motif,
            ));
        }
        let creux = self.carte(m, "TexSlot4", false);
        let (l, h) = photo.dimensions();
        let peinte = RgbImage::from_fn(l, h, |x, y| {
            let uv = [(x as f32 + 0.5) / l as f32, (y as f32 + 0.5) / h as f32];
            let [r, v, b, _] = photo.get_pixel(x, y).0;
            let mut c: Couleur = [r, v, b];
            if let Some(t) = &teint {
                c = t.poser(c, masque.as_ref().map_or([1.; 4], |m| corps::point(m, uv)));
            }
            if let Some((t, masque, numero)) = &taches {
                c = t.poser(c, corps::point(masque, uv), corps::point(numero, uv));
            }
            if let Some((t, motif)) = &tatouage {
                c = t.poser(c, uv, motif);
            }
            for (q, motif) in &maquillages {
                let creux = creux.as_ref().map_or(1., |i| {
                    let [r, v, b, _] = corps::point(i, uv);
                    corps::luminance([r, v, b])
                });
                c = q.poser(c, uv, creux, motif);
            }
            Rgb(c.map(srgb))
        });
        self.jpeg(&peinte, 92)
    }

    fn oeil(&mut self, m: &Value) -> Option<usize> {
        let couleur = regle(m, "IrisColor")?;
        let oeil = self.carte(m, "TexSlot1", false)?;
        let i = RgbImage::from_fn(oeil.width(), oeil.height(), |x, y| {
            Rgb(corps::iris(oeil.get_pixel(x, y).0, couleur).map(srgb))
        });
        self.jpeg(&i, 95)
    }

    /// Les cheveux, la barbe et les sourcils : la couleur choisie, découpée par l'image des mèches.
    /// `longueurs` : à quelle distance de la racine se trouve chaque sommet.
    fn cheveux(&mut self, m: &Value, longueurs: &[f32]) -> Option<usize> {
        if option(m, "HAIR_CAP") {
            return self.crane(m);
        }
        let duvet = option(m, "HAIR_COAT");
        let cheveux = pigments(m);
        let teinture = cheveux.teinture;
        // Un modèle n'a qu'une image par matière : la teinture y prend sa part moyenne sur toute la longueur.
        let part = teinture.map_or(0., |t| match longueurs {
            _ if duvet => t.part(0.015),
            [] => t.part(1.),
            l => l.iter().map(|x| t.part(*x)).sum::<f32>() / l.len() as f32,
        });
        let motif = self.carte(m, "TexSlot11", false);
        let moyen = motif.as_ref().map_or([1.; 4], corps::moyenne);
        let numeros = cheveux
            .numerotes
            .then(|| self.carte(m, "TexSlot4", true))
            .flatten();
        let numero_seul = if duvet { 0. } else { 0.5 };
        // Les mèches n'ont que 256 numéros : leurs couleurs sont calculées d'avance.
        let couleurs: Vec<[u8; 3]> = (0..=255)
            .map(|n| {
                let n = if numeros.is_some() {
                    n as f32 / 255.
                } else {
                    numero_seul
                };
                cheveux.couleur(n, moyen, part).map(srgb)
            })
            .collect();
        let gamma = 0.8 / nombre(m, "OpacityMapGamma").unwrap_or(1.).max(0.01);
        let mut i = self.lire(place(m, "TexSlot1")?)?.clone();
        let (l, h) = i.dimensions();
        for (x, y, p) in i.enumerate_pixels_mut() {
            let numero = numeros.as_ref().map_or(0., |n| {
                corps::point(
                    n,
                    [(x as f32 + 0.5) / l as f32, (y as f32 + 0.5) / h as f32],
                )[0]
            });
            let [r, v, b] = couleurs[usize::from(octet(numero))];
            let trait_ = f32::from(p.0[0]) / 255.;
            p.0 = [
                r,
                v,
                b,
                if duvet {
                    octet(trait_.powf(gamma))
                } else {
                    p.0[0]
                },
            ];
        }
        self.png(&i)
    }

    /// L'ombre des cheveux sur le crâne ou de la barbe sur la joue. Son image est en gris : elle prend la couleur
    /// des cheveux ou de la barbe, sauf si le joueur lui en a donné une.
    fn crane(&mut self, m: &Value) -> Option<usize> {
        let mut teinte = regle(m, "BaseTintColor").unwrap_or([1.; 3]);
        if teinte.iter().all(|t| *t > 0.95) {
            let barbe = m["submaterial_name"]
                .as_str()
                .is_some_and(|n| n.contains("facial"));
            if let Some(c) = if barbe { self.barbe } else { self.chevelure } {
                teinte = c;
            }
        }
        let mut i = self.lire(place(m, "TexSlot1")?)?.clone();
        if i.width() > COTE {
            i = imageops::thumbnail(&i, COTE, COTE * i.height() / i.width());
        }
        for p in i.pixels_mut() {
            for (c, t) in p.0.iter_mut().zip(teinte) {
                *c = srgb(lineaire(*c) * t);
            }
        }
        self.png(&i)
    }

    fn png(&mut self, i: &RgbaImage) -> Option<usize> {
        let mut o = Cursor::new(Vec::new());
        i.write_to(&mut o, image::ImageFormat::Png).ok()?;
        Some(self.ranger(o.into_inner(), "image/png"))
    }

    fn couche(&mut self, l: &Value, cote: u32) -> Couche {
        let tenue = &l["layer_snapshot"];
        let teinte = trois(&l["tint_color"]);
        // Un métal n'a presque pas de couleur propre : c'est son reflet qui est teinté.
        let metal = tenue["metallic"].as_f64().unwrap_or(0.) > 0.5;
        let fond = trois(&tenue[if metal { "specular" } else { "diffuse" }]);
        let gloss = l["gloss_mult"].as_f64().unwrap_or(1.) as f32;
        let poli = l["ddna_derivations"][0]["smoothness_mean"]
            .as_f64()
            .map_or_else(
                || tenue["shininess"].as_f64().unwrap_or(128.) as f32 / 255.,
                |x| x as f32 / 255.,
            );
        let repetition = reglage(&l["authored_attributes"], "UVTiling").unwrap_or(1.);
        let motif = l["diffuse_export_path"].as_str().and_then(|c| {
            // Le motif est réduit à la taille d'un carreau : sans cela, il grouillerait.
            let carreau = ((cote as f32 / repetition.max(0.01)) as u32).clamp(1, 512);
            let i = image::DynamicImage::ImageRgba8(self.lire(c)?.clone()).into_rgb8();
            let carreau = carreau.min(i.width());
            Some((
                imageops::thumbnail(&i, carreau, carreau),
                repetition / cote as f32,
            ))
        });
        Couche {
            teinte: [
                teinte[0] * fond[0],
                teinte[1] * fond[1],
                teinte[2] * fond[2],
                1. - (poli * gloss).clamp(0., 1.),
                f32::from(u8::from(metal)),
            ],
            motif,
        }
    }

    /// Peint une matière à couches : rend l'image de couleur et celle de surface (ombre, rugosité, métal).
    fn peindre(&mut self, m: &Value) -> Option<(usize, usize)> {
        let melange = place(m, "TexSlot12").and_then(|c| self.lire(c).cloned());
        let creux = place(m, "TexSlot13").and_then(|c| self.lire(c).cloned());
        let cote = melange.as_ref().map_or(COTE, |i| i.width().clamp(4, COTE));
        let melange = melange.map(|i| imageops::thumbnail(&i, cote, cote));
        let creux = creux.map(|i| imageops::resize(&i, cote, cote, imageops::FilterType::Triangle));
        let mut couches: [Option<Couche>; 4] = Default::default();
        for l in m["layer_manifest"].as_array()? {
            let nom = l["name"].as_str().unwrap_or("");
            let n = nom
                .strip_prefix("BaseLayer")
                .and_then(|n| n.parse::<usize>().ok());
            if let Some(n) = n.filter(|n| (1..=4).contains(n)) {
                couches[n - 1] = Some(self.couche(l, cote));
            }
        }
        // Une pièce peut n'avoir pas de première couche : la suivante tient lieu de fond.
        let fond = couches.iter().position(Option::is_some)?;
        let clair: [f32; 256] = std::array::from_fn(|i| lineaire(i as u8));
        let mut couleur = RgbImage::new(cote, cote);
        let mut surface = RgbImage::new(cote, cote);
        for y in 0..cote {
            for x in 0..cote {
                let mut c = couches[fond].as_ref()?.couleur(x, y, &clair);
                if let Some(i) = &melange {
                    let parts = i.get_pixel(x, y).0;
                    for (couche, part) in couches[1..].iter().zip(parts) {
                        if let (Some(couche), 1..) = (couche, part) {
                            let b = couche.couleur(x, y, &clair);
                            melanger(&mut c, &b, f32::from(part) / 255.);
                        }
                    }
                }
                let ombre = creux.as_ref().map_or(255, |i| i.get_pixel(x, y).0[1]);
                couleur.put_pixel(x, y, Rgb([srgb(c[0]), srgb(c[1]), srgb(c[2])]));
                surface.put_pixel(x, y, Rgb([ombre, octet(c[3]), octet(c[4])]));
            }
        }
        Some((self.jpeg(&couleur, 90)?, self.jpeg(&surface, 90)?))
    }

    /// Traduit la matière du jeu. None : on garde l'aplat d'origine.
    fn matiere(&mut self, m: &Value, longueurs: &[f32]) -> Option<Matiere> {
        let texture = |i: usize| json!({ "index": i });
        let mut r = json!({
            "doubleSided": m["alpha_config"]["two_sided"].as_bool().unwrap_or(false),
            "extras": { "genre": "plein" },
            "pbrMetallicRoughness": { "metallicFactor": 0., "roughnessFactor": 0.6 },
        });
        let cachee = json!({ "extras": { "genre": "cache" } });
        if m["activation_state"]["state"] != "active" {
            return Some(cachee);
        }
        let relief = place(m, "TexSlot3")
            .filter(|_| m["shader"] == "LayerBlend_V2")
            .or_else(|| place(m, "TexSlot2"));
        match m["shader"].as_str()? {
            "LayerBlend_V2" | "LayerBlend" => {
                let (couleur, surface) = self.peindre(m)?;
                r["pbrMetallicRoughness"] = json!({
                    "baseColorTexture": texture(couleur),
                    "metallicRoughnessTexture": texture(surface),
                });
                r["occlusionTexture"] = texture(surface);
            }
            "HumanSkin_V2" => {
                // Le visage et le corps portent les réglages du joueur ; des dents, par exemple, n'en ont pas.
                let i = if option(m, "TONE_ADJUSTMENT") || option(m, "CUSTOMISATION_ADVANCED") {
                    self.peau(m)
                } else {
                    self.reprise(place(m, "TexSlot1"))
                };
                r["pbrMetallicRoughness"]["baseColorTexture"] = texture(i?);
            }
            "Eye" => {
                // Les voiles d'ombre et de larmes posés sur l'œil demandent le shader du jeu.
                if m["submaterial_name"] != "shader_eyeInner" {
                    return Some(cachee);
                }
                let i = self
                    .oeil(m)
                    .or_else(|| self.reprise(place(m, "TexSlot1")))?;
                r["pbrMetallicRoughness"]["baseColorTexture"] = texture(i);
                r["pbrMetallicRoughness"]["roughnessFactor"] = json!(0.2);
                return Some(r);
            }
            "HairPBR" => {
                let i = self.cheveux(m, longueurs)?;
                r["pbrMetallicRoughness"]["baseColorTexture"] = texture(i);
                r["doubleSided"] = json!(true);
                if option(m, "HAIR_CAP") || option(m, "HAIR_COAT") {
                    r["alphaMode"] = json!("BLEND");
                } else {
                    r["alphaMode"] = json!("MASK");
                    r["alphaCutoff"] = json!(0.3);
                }
                return Some(r);
            }
            "GlassPBR" => {
                r["extras"]["genre"] = json!("verre");
                return Some(r);
            }
            "NoDraw" => return Some(cachee),
            _ => {
                r["pbrMetallicRoughness"]["baseColorTexture"] =
                    texture(self.reprise(place(m, "TexSlot1"))?);
            }
        }
        if let Some(i) = self.reprise(relief) {
            r["normalTexture"] = texture(i);
        }
        Some(r)
    }
}

/// Les matières décrites dans le paquet, rangées sous le nom que le modèle leur donne.
fn descriptions(dossier: &Path, profondeur: usize, d: &mut HashMap<String, Value>) {
    for f in std::fs::read_dir(dossier).into_iter().flatten().flatten() {
        let chemin = f.path();
        let nom = f.file_name().to_string_lossy().to_lowercase();
        if chemin.is_dir() {
            if profondeur > 0 && nom != "shadergraphs" {
                descriptions(&chemin, profondeur - 1, d);
            }
        } else if nom.ends_with(".materials.json") {
            let Some(j) = std::fs::read(&chemin)
                .ok()
                .and_then(|o| serde_json::from_slice::<Value>(&o).ok())
            else {
                continue;
            };
            let source = j["source_material_path"].as_str().unwrap_or("");
            let tige = source.rsplit(['/', '\\']).next().unwrap_or("");
            let tige = tige.trim_end_matches(".mtl");
            for m in j["submaterials"].as_array().into_iter().flatten() {
                let (Some(n), Some(i)) = (m["submaterial_name"].as_str(), m["index"].as_u64())
                else {
                    continue;
                };
                let fin = format!("_mtl_{n}_0{i}").to_lowercase();
                // Le visage change de fichier d'un export à l'autre : sa fin de nom suffit à le retrouver.
                d.entry(fin.clone()).or_insert_with(|| m.clone());
                d.insert(format!("{}{fin}", tige.to_lowercase()), m.clone());
            }
        }
    }
}

/// La description d'une matière du modèle. Le visage change de fichier d'un export à l'autre : la fin du nom suffit.
fn decrite<'a>(d: &'a HashMap<String, Value>, nom: &str) -> Option<&'a Value> {
    let fin = nom.rfind("_mtl_").map_or("", |i| &nom[i..]);
    d.get(nom).or_else(|| d.get(fin))
}

fn rouges(s: &Source, i: usize) -> Vec<f32> {
    if let Some(l) = s.lecteur::<4>(i) {
        (0..l.nombre).filter_map(|i| Some(l.lire(i)?[0])).collect()
    } else if let Some(l) = s.lecteur::<3>(i) {
        (0..l.nombre).filter_map(|i| Some(l.lire(i)?[0])).collect()
    } else {
        Vec::new()
    }
}

/// La distance à la racine de chaque sommet, par matière : le jeu la range dans le rouge des sommets des cheveux.
fn longueurs(s: &Source) -> HashMap<usize, Vec<f32>> {
    let mut l: HashMap<usize, Vec<f32>> = HashMap::new();
    for m in s.json["meshes"].as_array().into_iter().flatten() {
        for p in m["primitives"].as_array().into_iter().flatten() {
            let (Some(n), Some(c)) = (p["material"].as_u64(), p["attributes"]["COLOR_0"].as_u64())
            else {
                continue;
            };
            let cheveux = s.json["materials"][n as usize]["name"]
                .as_str()
                .is_some_and(|n| n.contains("hair") || n.contains("brows"));
            if cheveux {
                l.entry(n as usize)
                    .or_default()
                    .extend(rouges(s, c as usize));
            }
        }
    }
    l
}

/// Donne à une tenue (`armour export`, `.glb`) les textures de son paquet (`armour export --kind package`).
pub fn habiller(octets: &[u8], paquet: &Path) -> Result<Vec<u8>, String> {
    let s = Source::lire(octets).ok_or("ce n'est pas un modèle .glb lisible")?;
    let mut d = HashMap::new();
    descriptions(&paquet.join("Data"), 16, &mut d);
    if d.is_empty() {
        return Err("aucune matière dans le paquet".into());
    }
    let longueurs = longueurs(&s);
    let mut json = s.json;
    let mut a = Atelier {
        racine: paquet.to_owned(),
        sortie: Sortie {
            bin: s.bin.to_vec(),
            vues: json["bufferViews"].as_array().cloned().unwrap_or_default(),
            acces: Vec::new(),
        },
        images: Vec::new(),
        deja: HashMap::new(),
        lues: HashMap::new(),
        chevelure: None,
        barbe: None,
    };
    while !a.sortie.bin.len().is_multiple_of(4) {
        a.sortie.bin.push(0);
    }
    for m in json["materials"].as_array().into_iter().flatten() {
        let nom = m["name"].as_str().unwrap_or("").to_lowercase();
        let Some(m) = decrite(&d, &nom).filter(|m| option(m, "HAIR_CARDS")) else {
            continue;
        };
        // La racine : ni la teinture des pointes ni l'écart d'une mèche à l'autre.
        let racine = || Some(pigments(m).couleur(0.5, [1.; 4], 0.));
        if nom.contains("facial_hair") {
            a.barbe = a.barbe.or_else(racine);
        } else if nom.contains("hair") {
            a.chevelure = a.chevelure.or_else(racine);
        }
    }
    let mut trouvees = 0;
    for (n, m) in json["materials"]
        .as_array_mut()
        .into_iter()
        .flatten()
        .enumerate()
    {
        let nom = m["name"].as_str().unwrap_or("").to_lowercase();
        let Some(neuve) = decrite(&d, &nom)
            .and_then(|m| a.matiere(m, longueurs.get(&n).map_or(&[], Vec::as_slice)))
        else {
            continue;
        };
        *m = neuve;
        m["name"] = json!(nom);
        trouvees += 1;
    }
    if trouvees == 0 {
        return Err("aucune matière du modèle n'est décrite dans le paquet".into());
    }
    // La couleur des sommets dose l'usure dans le jeu : ce n'est pas une teinte.
    for m in json["meshes"].as_array_mut().into_iter().flatten() {
        for p in m["primitives"].as_array_mut().into_iter().flatten() {
            if let Some(o) = p["attributes"].as_object_mut() {
                o.remove("COLOR_0");
            }
        }
    }
    json["textures"] = (0..a.images.len())
        .map(|i| json!({ "source": i }))
        .collect();
    json["images"] = json!(a.images);
    json["bufferViews"] = json!(a.sortie.vues);
    json["buffers"] = json!([{ "byteLength": a.sortie.bin.len() }]);
    json["asset"]["extras"] = json!({ "habille": true });
    Ok(ecrire(&json, &a.sortie.bin))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn couche(nom: &str, teinte: [f32; 3], metal: f32) -> Value {
        json!({
            "name": nom, "tint_color": teinte, "gloss_mult": 0.5,
            "authored_attributes": [{ "name": "UVTiling", "value": "4" }],
            "layer_snapshot": { "diffuse": [1., 1., 1.], "specular": [0.5, 0.5, 0.5], "metallic": metal, "shininess": 255. },
        })
    }

    /// Un paquet à une matière : fond rouge, et une couche de métal sur la moitié droite de l'image.
    fn paquet(nom: &str, melange: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("modele3d-{nom}-{}", std::process::id()));
        std::fs::create_dir_all(d.join("Data/armure")).unwrap();
        RgbaImage::from_fn(16, 16, |x, _| {
            image::Rgba([if x < 8 { 0 } else { 255 }, 0, 0, 255])
        })
        .save(d.join("Data/armure/melange.png"))
        .unwrap();
        let m = json!({
            "source_material_path": "Data/Objects/Armure_01.mtl",
            "submaterials": [{
                "index": 1, "submaterial_name": "core_m", "shader": "LayerBlend_V2",
                "activation_state": { "state": "active" },
                "texture_slots": [{ "slot": "TexSlot12", "export_path": melange }],
                "layer_manifest": [couche("BaseLayer1", [1., 0., 0.], 0.), couche("BaseLayer2", [1., 1., 1.], 1.), couche("WearLayer1", [0., 1., 0.], 0.)],
            }],
        });
        std::fs::write(d.join("Data/armure/a_TEX1.materials.json"), m.to_string()).unwrap();
        d
    }

    fn tenue(matiere: &str) -> Vec<u8> {
        let j = json!({
            "asset": { "version": "2.0" },
            "materials": [{ "name": matiere }, { "name": "inconnue" }],
            "meshes": [{ "primitives": [{ "attributes": { "POSITION": 0, "COLOR_0": 1 }, "material": 0 }] }],
        });
        ecrire(&j, &[1, 2, 3, 4])
    }

    fn image_de(o: &[u8], n: usize) -> RgbImage {
        let s = Source::lire(o).unwrap();
        let vue = s.json["images"][n]["bufferView"].as_u64().unwrap() as usize;
        image::load_from_memory(s.vue(vue).unwrap().0)
            .unwrap()
            .into_rgb8()
    }

    #[test]
    fn les_couches_se_melangent_selon_l_image() {
        let d = paquet("couches", "Data/armure/melange.png");
        let o = habiller(&tenue("armure_01_mtl_core_m_01"), &d).unwrap();
        std::fs::remove_dir_all(&d).unwrap();
        let s = Source::lire(&o).unwrap();
        let m = &s.json["materials"][0]["pbrMetallicRoughness"];
        assert_eq!(m["baseColorTexture"]["index"], 0);
        assert_eq!(s.json["materials"][1], json!({ "name": "inconnue" }));
        assert!(s.json["meshes"][0]["primitives"][0]["attributes"]["COLOR_0"].is_null());
        // Les données d'origine n'ont pas bougé : les triangles pointent toujours au bon endroit.
        assert_eq!(&s.bin[..4], [1, 2, 3, 4]);
        let couleur = image_de(&o, 0);
        let (gauche, droite) = (couleur.get_pixel(1, 8).0, couleur.get_pixel(14, 8).0);
        assert!(gauche[0] > 230 && gauche[1] < 25, "{gauche:?}");
        assert!(
            droite[0].abs_diff(188) < 12 && droite[1].abs_diff(188) < 12,
            "{droite:?}"
        );
        let surface = image_de(&o, 1);
        assert!(surface.get_pixel(1, 8).0[2] < 25 && surface.get_pixel(14, 8).0[2] > 230);
    }

    #[test]
    fn une_image_hors_du_paquet_n_est_pas_lue() {
        let d = paquet("dehors", "../melange.png");
        std::fs::copy(d.join("Data/armure/melange.png"), d.join("../melange.png")).unwrap();
        let o = habiller(&tenue("autre_mtl_core_m_01"), &d).unwrap();
        std::fs::remove_file(d.join("../melange.png")).unwrap();
        std::fs::remove_dir_all(&d).unwrap();
        // Sans image de mélange, seul le fond se voit ; et la fin du nom a suffi à trouver la matière.
        let droite = *image_de(&o, 0).get_pixel(COTE - 2, 8);
        assert!(droite.0[1] < 25, "{droite:?}");
    }

    #[test]
    fn un_paquet_vide_est_refuse() {
        let d = std::env::temp_dir().join("modele3d-absent");
        assert!(habiller(&tenue("armure_01_mtl_core_m_01"), &d).is_err());
        assert!(habiller(b"abc", &d).is_err());
    }
}
