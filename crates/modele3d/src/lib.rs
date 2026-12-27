//! Allège un modèle `.glb` exporté du jeu par StarBreaker, une fois pour toutes, avant que l'interface l'ouvre.
//!
//! Un vaisseau sort en 1 500 à 2 000 pièces, chacune dessinée à part : c'est ce qui figeait l'app. Ici les
//! pièces sont posées à leur place puis réunies par matière (une centaine de dessins), les sommets inutiles
//! et ce qui ne se voit pas (surfaces d'aide, emplacements de texte vides) sont retirés, et les données que
//! l'interface n'utilise pas sont laissées de côté. La sortie reste un `.glb` ordinaire.

use serde_json::{json, Value};

mod habits;
mod personnage;
mod systemes;
pub use habits::habiller;

/// Ce qu'il reste après l'allègement.
#[derive(Debug, PartialEq, Eq)]
pub struct Bilan {
    pub pieces: usize,
    pub groupes: usize,
    pub triangles: usize,
    pub sommets: usize,
}

type M4 = [f32; 16];
const IDENTITE: M4 = [
    1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.,
];
/// Profondeur maximale de l'arbre des pièces : au-delà, le fichier boucle sur lui-même.
const PROFONDEUR: usize = 256;

fn fois(a: &M4, b: &M4) -> M4 {
    std::array::from_fn(|i| (0..4).map(|k| a[k * 4 + i % 4] * b[i / 4 * 4 + k]).sum())
}
fn point(m: &M4, p: [f32; 3]) -> [f32; 3] {
    std::array::from_fn(|i| m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i])
}
fn vecteur(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}
/// Les cofacteurs du bloc 3 × 3 (transforment une normale sans la fausser) et son déterminant.
fn normales(m: &M4) -> ([[f32; 3]; 3], f32) {
    let c = |i: usize| [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]];
    let (x, y, z) = (c(0), c(1), c(2));
    let k = [vecteur(y, z), vecteur(z, x), vecteur(x, y)];
    let det = x[0] * k[0][0] + x[1] * k[0][1] + x[2] * k[0][2];
    (k, det)
}

struct Source<'a> {
    json: Value,
    bin: &'a [u8],
}

fn u32le(o: &[u8], i: usize) -> Option<usize> {
    Some(u32::from_le_bytes(o.get(i..i + 4)?.try_into().ok()?) as usize)
}
fn indice(v: &Value) -> Option<usize> {
    v.as_u64().and_then(|x| usize::try_from(x).ok())
}

/// Un tableau de valeurs du fichier, lu à la demande : les pièces d'un vaisseau désignent chacune une petite
/// part d'un même grand tableau, le décoder à chaque fois prenait plusieurs secondes.
struct Lecteur<'a, const N: usize> {
    vue: &'a [u8],
    genre: usize,
    octets: usize,
    pas: usize,
    nombre: usize,
    norme: bool,
}

impl<const N: usize> Lecteur<'_, N> {
    fn lire(&self, i: usize) -> Option<[f32; N]> {
        if i >= self.nombre {
            return None;
        }
        Some(std::array::from_fn(|c| {
            let p = i * self.pas + c * self.octets;
            let o = &self.vue[p..p + self.octets];
            let (x, max) = match self.genre {
                5120 => (f32::from(o[0] as i8), 127.),
                5121 => (f32::from(o[0]), 255.),
                5122 => (f32::from(i16::from_le_bytes([o[0], o[1]])), 32767.),
                5123 => (f32::from(u16::from_le_bytes([o[0], o[1]])), 65535.),
                5125 => (u32::from_le_bytes([o[0], o[1], o[2], o[3]]) as f32, 1.),
                _ => (f32::from_le_bytes([o[0], o[1], o[2], o[3]]), 1.),
            };
            if self.norme {
                (x / max).max(-1.)
            } else {
                x
            }
        }))
    }
}

impl<'a> Source<'a> {
    fn lire(o: &'a [u8]) -> Option<Self> {
        if o.get(..4)? != b"glTF" || u32le(o, 4)? != 2 {
            return None;
        }
        let n = u32le(o, 12)?;
        let json = serde_json::from_slice(o.get(20..20 + n)?).ok()?;
        let debut = 20 + n;
        let bin = match u32le(o, debut) {
            Some(l) => o.get(debut + 8..debut + 8 + l)?,
            None => &[],
        };
        Some(Self { json, bin })
    }

    fn vue(&self, i: usize) -> Option<(&'a [u8], usize)> {
        let v = &self.json["bufferViews"][i];
        let debut = indice(&v["byteOffset"]).unwrap_or(0);
        let fin = debut.checked_add(indice(&v["byteLength"])?)?;
        Some((
            self.bin.get(debut..fin)?,
            indice(&v["byteStride"]).unwrap_or(0),
        ))
    }

    /// De quoi lire un accesseur de `N` nombres par élément, sans le décoder en entier.
    fn lecteur<const N: usize>(&self, i: usize) -> Option<Lecteur<'a, N>> {
        let a = &self.json["accessors"][i];
        let genre = indice(&a["componentType"])?;
        let octets = match genre {
            5120 | 5121 => 1,
            5122 | 5123 => 2,
            5125 | 5126 => 4,
            _ => return None,
        };
        let composants = match a["type"].as_str()? {
            "SCALAR" => 1,
            "VEC2" => 2,
            "VEC3" => 3,
            "VEC4" => 4,
            "MAT4" => 16,
            _ => return None,
        };
        if composants != N {
            return None;
        }
        let (vue, pas) = self.vue(indice(&a["bufferView"])?)?;
        let pas = if pas == 0 { octets * N } else { pas };
        let nombre = indice(&a["count"])?;
        let vue = vue.get(indice(&a["byteOffset"]).unwrap_or(0)..)?;
        if nombre > 0 {
            vue.get(..(nombre - 1).checked_mul(pas)?.checked_add(octets * N)?)?;
        }
        let norme = a["normalized"].as_bool() == Some(true);
        Some(Lecteur {
            vue,
            genre,
            octets,
            pas,
            nombre,
            norme,
        })
    }

    fn indices(&self, i: usize) -> Option<Vec<u32>> {
        let a = &self.json["accessors"][i];
        let (vue, _) = self.vue(indice(&a["bufferView"])?)?;
        let n = indice(&a["count"])?;
        let o = vue.get(indice(&a["byteOffset"]).unwrap_or(0)..)?;
        Some(match indice(&a["componentType"])? {
            5121 => o.get(..n)?.iter().map(|x| u32::from(*x)).collect(),
            5123 => o
                .get(..n * 2)?
                .as_chunks::<2>()
                .0
                .iter()
                .map(|x| u32::from(u16::from_le_bytes([x[0], x[1]])))
                .collect(),
            5125 => o
                .get(..n * 4)?
                .as_chunks::<4>()
                .0
                .iter()
                .map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]]))
                .collect(),
            _ => return None,
        })
    }

    /// La place de chaque pièce dans le modèle ; None pour une pièce hors de la scène.
    fn places(&self) -> Vec<Option<M4>> {
        let noeuds = self.json["nodes"].as_array().map_or(&[][..], Vec::as_slice);
        let mut places = vec![None; noeuds.len()];
        let scene = &self.json["scenes"][indice(&self.json["scene"]).unwrap_or(0)];
        let mut pile: Vec<(usize, M4, usize)> = scene["nodes"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|n| Some((indice(n)?, IDENTITE, 0)))
            .collect();
        while let Some((i, parent, profondeur)) = pile.pop() {
            let Some(n) = noeuds.get(i) else { continue };
            if profondeur > PROFONDEUR || places[i].is_some() {
                continue;
            }
            let m = fois(&parent, &place_locale(n));
            places[i] = Some(m);
            for e in n["children"].as_array().into_iter().flatten() {
                if let Some(e) = indice(e) {
                    pile.push((e, m, profondeur + 1));
                }
            }
        }
        places
    }
}

fn nombres<const N: usize>(v: &Value, defaut: [f32; N]) -> [f32; N] {
    match v.as_array() {
        Some(a) if a.len() == N => {
            std::array::from_fn(|i| a[i].as_f64().map_or(defaut[i], |x| x as f32))
        }
        _ => defaut,
    }
}

fn place_locale(n: &Value) -> M4 {
    if n["matrix"].is_array() {
        return nombres(&n["matrix"], IDENTITE);
    }
    let t = nombres(&n["translation"], [0.; 3]);
    let [x, y, z, w] = nombres(&n["rotation"], [0., 0., 0., 1.]);
    let s = nombres(&n["scale"], [1.; 3]);
    [
        (1. - 2. * (y * y + z * z)) * s[0],
        2. * (x * y + z * w) * s[0],
        2. * (x * z - y * w) * s[0],
        0.,
        2. * (x * y - z * w) * s[1],
        (1. - 2. * (x * x + z * z)) * s[1],
        2. * (y * z + x * w) * s[1],
        0.,
        2. * (x * z + y * w) * s[2],
        2. * (y * z - x * w) * s[2],
        (1. - 2. * (x * x + y * y)) * s[2],
        0.,
        t[0],
        t[1],
        t[2],
        1.,
    ]
}

/// À quoi sert une matière, d'après ce que StarBreaker a lu dans le jeu. None : elle ne se dessine pas.
fn genre(m: &Value) -> Option<&'static str> {
    let (extra, sens) = (&m["extras"], &m["extras"]["semantic"]);
    let shader = extra["shader"].as_str().unwrap_or("");
    let vrai = |v: &Value| v.as_bool() == Some(true);
    let decalque = vrai(&sens["is_decal"]) || shader == "MeshDecal";
    let sans_image = m["pbrMetallicRoughness"]["baseColorTexture"].is_null();
    // Les emplacements de texte et d'emblème sont remplis par le jeu : dans le fichier, ce sont des plaques
    // blanches. Leur image est dite virtuelle (`$TintPaletteDecal`, `$RenderToTexture`).
    let image = &sens["texture_slots"][0];
    let vide = vrai(&image["is_virtual"]);
    if vrai(&sens["is_hidden"]) || shader == "NoDraw" || (decalque && (sans_image || vide)) {
        None
    } else if vrai(&sens["is_glass"]) || shader == "GlassPBR" {
        Some("verre")
    } else if decalque {
        Some("decalque")
    } else {
        Some("plein")
    }
}

#[derive(Default)]
struct Groupe {
    positions: Vec<[f32; 3]>,
    normales: Vec<[i8; 4]>,
    images: Vec<[f32; 2]>,
    indices: Vec<u32>,
    /// Le système du vaisseau auquel appartient chaque sommet (`systemes::SYSTEMES`), 0 pour la coque.
    systemes: Vec<u8>,
}

/// Le tampon de sortie : chaque bloc ajouté devient une vue, alignée sur 4 octets.
#[derive(Default)]
struct Sortie {
    bin: Vec<u8>,
    vues: Vec<Value>,
    acces: Vec<Value>,
}

impl Sortie {
    fn vue(&mut self, octets: impl IntoIterator<Item = u8>, plus: Value) -> usize {
        let debut = self.bin.len();
        self.bin.extend(octets);
        let mut v =
            json!({ "buffer": 0, "byteOffset": debut, "byteLength": self.bin.len() - debut });
        if let (Some(v), Value::Object(p)) = (v.as_object_mut(), plus) {
            v.extend(p);
        }
        while !self.bin.len().is_multiple_of(4) {
            self.bin.push(0);
        }
        self.vues.push(v);
        self.vues.len() - 1
    }
    fn acces(&mut self, a: Value) -> usize {
        self.acces.push(a);
        self.acces.len() - 1
    }
    fn groupe(&mut self, g: &Groupe, matiere: usize) -> Value {
        let n = g.positions.len();
        let borne = |f: fn(f32, f32) -> f32| {
            g.positions.iter().skip(1).fold(g.positions[0], |a, p| {
                std::array::from_fn(|i| f(a[i], p[i]))
            })
        };
        let (min, max) = (borne(f32::min), borne(f32::max));
        let v = self.vue(
            g.positions.iter().flatten().flat_map(|x| x.to_le_bytes()),
            json!({ "target": 34962 }),
        );
        let position = self.acces(
            json!({ "bufferView": v, "componentType": 5126, "count": n, "type": "VEC3", "min": min, "max": max }),
        );
        let v = self.vue(
            g.normales.iter().flatten().map(|x| *x as u8),
            json!({ "target": 34962, "byteStride": 4 }),
        );
        let normale = self.acces(
            json!({ "bufferView": v, "componentType": 5120, "normalized": true, "count": n, "type": "VEC3" }),
        );
        let v = self.vue(
            g.images.iter().flatten().flat_map(|x| x.to_le_bytes()),
            json!({ "target": 34962 }),
        );
        let image = self
            .acces(json!({ "bufferView": v, "componentType": 5126, "count": n, "type": "VEC2" }));
        let court = n <= usize::from(u16::MAX);
        let cible = json!({ "target": 34963 });
        let v = if court {
            self.vue(
                g.indices.iter().flat_map(|x| (*x as u16).to_le_bytes()),
                cible,
            )
        } else {
            self.vue(g.indices.iter().flat_map(|x| x.to_le_bytes()), cible)
        };
        let genre = if court { 5123 } else { 5125 };
        let indices = self.acces(
            json!({ "bufferView": v, "componentType": genre, "count": g.indices.len(), "type": "SCALAR" }),
        );
        let mut attributs = json!({ "POSITION": position, "NORMAL": normale, "TEXCOORD_0": image });
        // Un groupe tout en coque s'en passe : sans la donnée, la carte graphique lit 0.
        if g.systemes.iter().any(|s| *s > 0) {
            let v = self.vue(
                g.systemes.iter().flat_map(|s| [*s, 0, 0, 0]),
                json!({ "target": 34962, "byteStride": 4 }),
            );
            attributs["_SYSTEME"] = json!(self.acces(
                json!({ "bufferView": v, "componentType": 5121, "count": n, "type": "SCALAR" })
            ));
        }
        json!({ "attributes": attributs, "indices": indices, "material": matiere })
    }
}

/// Le milieu et la taille du modèle, sans les pièces isolées au loin (1 % de chaque bout).
fn boite(groupes: &[(usize, &'static str, Groupe)], total: usize) -> Value {
    let pas = (total / 50_000).max(1);
    let mut axes: [Vec<f32>; 3] = Default::default();
    for (_, _, g) in groupes {
        for p in g.positions.iter().step_by(pas) {
            for (axe, x) in axes.iter_mut().zip(p) {
                axe.push(*x);
            }
        }
    }
    let bornes = axes.map(|mut t| {
        t.sort_by(f32::total_cmp);
        let a = |part: f32| t[((t.len() as f32 * part) as usize).min(t.len() - 1)];
        (a(0.01), a(0.99))
    });
    json!({ "centre": bornes.map(|(a, b)| (a + b) / 2.), "dim": bornes.map(|(a, b)| b - a) })
}

/// Lit un modèle, le rend allégé. Les pièces articulées sont figées dans la pose du fichier.
pub fn alleger(octets: &[u8]) -> Result<(Vec<u8>, Bilan), String> {
    let s = Source::lire(octets).ok_or("ce n'est pas un modèle .glb lisible")?;
    let places = s.places();
    let mut reperes = systemes::Reperes::lire(&s.json, &places);
    let vide = Vec::new();
    let tableau = |nom: &str| s.json[nom].as_array().unwrap_or(&vide);
    let (noeuds, maillages, matieres) = (tableau("nodes"), tableau("meshes"), tableau("materials"));

    // Une matière en double (même apparence, autre nom) ne fait qu'un groupe.
    let mut vues: Vec<(Value, usize)> = Vec::new();
    let mut destination: Vec<Option<(usize, &'static str)>> = Vec::new();
    for (i, m) in matieres.iter().enumerate() {
        let Some(g) = genre(m) else {
            destination.push(None);
            continue;
        };
        let mut nue = m.clone();
        if let Some(o) = nue.as_object_mut() {
            o.remove("name");
            // L'ombrage de contact ne se voit pas à cette taille, et double le nombre d'images.
            o.remove("occlusionTexture");
            // Transparence calculée : elle ferait dessiner la scène deux fois. L'interface a son propre verre.
            o.remove("extensions");
            o.insert("extras".into(), json!({ "genre": g }));
        }
        let cible = match vues.iter().find(|(v, _)| *v == nue) {
            Some((_, deja)) => *deja,
            None => {
                vues.push((nue, i));
                i
            }
        };
        destination.push(Some((cible, g)));
    }

    let mut groupes: Vec<(usize, &'static str, Groupe)> = Vec::new();
    let mut pieces = 0;
    // Où chaque sommet de la pièce en cours a été rangé ; le tour évite de tout effacer entre deux pièces.
    let mut range: Vec<(u32, u32)> = Vec::new();
    let mut tour = 0;
    for (i_piece, (n, place)) in noeuds.iter().zip(&places).enumerate() {
        let systeme = reperes.systeme(i_piece);
        let (Some(place), Some(m)) = (place, indice(&n["mesh"]).and_then(|i| maillages.get(i)))
        else {
            continue;
        };
        let os: Option<Vec<M4>> = indice(&n["skin"]).and_then(|i| {
            let peau = &s.json["skins"][i];
            let inverses = indice(&peau["inverseBindMatrices"]).and_then(|a| s.lecteur::<16>(a));
            let joints = peau["joints"].as_array()?;
            joints
                .iter()
                .enumerate()
                .map(|(k, j)| {
                    let monde = (*places.get(indice(j)?)?)?;
                    Some(match &inverses {
                        Some(inv) => fois(&monde, &inv.lire(k)?),
                        None => monde,
                    })
                })
                .collect()
        });
        for p in m["primitives"].as_array().into_iter().flatten() {
            if indice(&p["mode"]).unwrap_or(4) != 4 {
                continue;
            }
            let (matiere, genre) = match indice(&p["material"]) {
                Some(i) => match destination.get(i).copied().flatten() {
                    Some((i, g)) => (i, g),
                    None => continue,
                },
                None => (usize::MAX, "plein"),
            };
            let v = Sommets::ouvrir(&s, &p["attributes"], os.as_deref(), place)
                .ok_or("sommets illisibles")?;
            let nombre = v.positions.nombre;
            let indices = match indice(&p["indices"]) {
                Some(i) => s.indices(i).ok_or("triangles illisibles")?,
                None => (0..nombre as u32).collect(),
            };
            pieces += 1;
            let g = match groupes.iter().position(|(m, _, _)| *m == matiere) {
                Some(i) => &mut groupes[i].2,
                None => {
                    groupes.push((matiere, genre, Groupe::default()));
                    &mut groupes.last_mut().expect("ajouté juste avant").2
                }
            };
            tour += 1;
            if range.len() < nombre {
                range.resize(nombre, (0, 0));
            }
            for t in indices.as_chunks::<3>().0 {
                if t.iter().any(|i| *i as usize >= nombre) {
                    return Err("un triangle désigne un sommet absent".into());
                }
                let mut pris = [0; 3];
                for (r, i) in pris.iter_mut().zip(t) {
                    let i = *i as usize;
                    if range[i].0 != tour {
                        range[i] = (tour, g.positions.len() as u32);
                        let (position, normale) = v.poser(i).ok_or("sommet illisible")?;
                        g.positions.push(position);
                        g.systemes.push(systeme);
                        reperes.agrandir(i_piece, position);
                        g.normales.push(normale);
                        let image = v.images.as_ref().and_then(|x| x.lire(i));
                        g.images.push(image.unwrap_or_default());
                    }
                    *r = range[i].1;
                }
                // Une pièce posée en miroir a ses triangles à l'envers.
                if v.miroir {
                    pris.swap(1, 2);
                }
                g.indices.extend(pris);
            }
        }
    }
    groupes.retain(|(_, _, g)| !g.indices.is_empty());
    if groupes.is_empty() {
        return Err("aucune surface visible dans ce modèle".into());
    }

    let sommets = groupes.iter().map(|(_, _, g)| g.positions.len()).sum();
    let mut sortie = Sortie::default();
    let mut nouvelles: Vec<Value> = Vec::new();
    let mut images: Vec<usize> = Vec::new();
    let mut objets: Vec<Value> = Vec::new();
    for (m, genre, g) in &groupes {
        let mut matiere = vues.iter().find(|(_, i)| i == m).map_or_else(
            || json!({ "extras": { "genre": genre } }),
            |(v, _)| v.clone(),
        );
        renumeroter(&mut matiere, &mut images);
        nouvelles.push(matiere);
        let primitive = sortie.groupe(g, nouvelles.len() - 1);
        objets.push(json!({ "primitives": [primitive] }));
    }

    let mut textures = Vec::new();
    let mut fichiers = Vec::new();
    for t in &images {
        let texture = &s.json["textures"][*t];
        let source = &s.json["images"][indice(&texture["source"]).ok_or("image absente")?];
        let (o, _) = indice(&source["bufferView"])
            .and_then(|v| s.vue(v))
            .ok_or("image illisible")?;
        let vue = sortie.vue(o.iter().copied(), json!({}));
        fichiers.push(json!({ "bufferView": vue, "mimeType": source["mimeType"] }));
        let mut t = json!({ "source": fichiers.len() - 1 });
        if !texture["sampler"].is_null() {
            t["sampler"] = texture["sampler"].clone();
        }
        textures.push(t);
    }

    let mut json = json!({
        "asset": { "version": "2.0", "generator": "Copilote SC", "extras": { "boite": boite(&groupes, sommets), "systemes": reperes.json() } },
        "scene": 0,
        "scenes": [{ "nodes": (0..objets.len()).collect::<Vec<_>>() }],
        "nodes": (0..objets.len()).map(|i| json!({ "mesh": i })).collect::<Vec<_>>(),
        "meshes": objets,
        "materials": nouvelles,
        "accessors": sortie.acces,
        "bufferViews": sortie.vues,
        "buffers": [{ "byteLength": sortie.bin.len() }],
    });
    if !textures.is_empty() {
        json["textures"] = json!(textures);
        json["images"] = json!(fichiers);
        if s.json["samplers"].is_array() {
            json["samplers"] = s.json["samplers"].clone();
        }
        // La seule extension gardée : l'échelle des images qui se répètent.
        json["extensionsUsed"] = json!(["KHR_texture_transform"]);
    }
    let bilan = Bilan {
        pieces,
        groupes: groupes.len(),
        triangles: groupes.iter().map(|(_, _, g)| g.indices.len() / 3).sum(),
        sommets,
    };
    Ok((ecrire(&json, &sortie.bin), bilan))
}

/// Les sommets d'une pièce, posés à leur place dans le modèle au fur et à mesure.
struct Sommets<'a> {
    positions: Lecteur<'a, 3>,
    normales: Option<Lecteur<'a, 3>>,
    images: Option<Lecteur<'a, 2>>,
    /// Pour une pièce articulée : la place de ses os, puis les os et les poids de chaque sommet.
    os: Option<(&'a [M4], Lecteur<'a, 4>, Lecteur<'a, 4>)>,
    place: &'a M4,
    cofacteurs: [[f32; 3]; 3],
    miroir: bool,
}

impl<'a> Sommets<'a> {
    fn ouvrir(
        s: &Source<'a>,
        attributs: &Value,
        os: Option<&'a [M4]>,
        place: &'a M4,
    ) -> Option<Self> {
        let attribut = |nom: &str| indice(&attributs[nom]);
        let os = os.and_then(|os| {
            Some((
                os,
                s.lecteur::<4>(attribut("JOINTS_0")?)?,
                s.lecteur::<4>(attribut("WEIGHTS_0")?)?,
            ))
        });
        // Une pièce articulée suit ses os, pas sa place dans l'arbre.
        let (cofacteurs, det) =
            normales(os.as_ref().and_then(|(o, _, _)| o.first()).unwrap_or(place));
        Some(Self {
            positions: s.lecteur::<3>(attribut("POSITION")?)?,
            normales: attribut("NORMAL").and_then(|a| s.lecteur::<3>(a)),
            images: attribut("TEXCOORD_0").and_then(|a| s.lecteur::<2>(a)),
            os,
            place,
            cofacteurs,
            miroir: det < 0.,
        })
    }

    fn poser(&self, i: usize) -> Option<([f32; 3], [i8; 4])> {
        let (mut m, mut cofacteurs) = (*self.place, self.cofacteurs);
        if let Some((os, joints, poids)) = &self.os {
            let (j, w) = (joints.lire(i)?, poids.lire(i)?);
            let somme: f32 = w.iter().sum();
            if somme > 0. {
                m = [0.; 16];
                for (j, w) in j.iter().zip(w).filter(|(_, w)| *w > 0.) {
                    for (a, b) in m.iter_mut().zip(os.get(*j as usize)?) {
                        *a += b * w / somme;
                    }
                }
            }
            cofacteurs = normales(&m).0;
        }
        let n = self
            .normales
            .as_ref()
            .and_then(|n| n.lire(i))
            .unwrap_or([0., 1., 0.]);
        let sens = if self.miroir { -1. } else { 1. };
        let v: [f32; 3] =
            std::array::from_fn(|k| sens * (0..3).map(|c| cofacteurs[c][k] * n[c]).sum::<f32>());
        let l = v.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-20);
        let [x, y, z] = v.map(|x| (x / l * 127.) as i8);
        Some((point(&m, self.positions.lire(i)?), [x, y, z, 0]))
    }
}

/// Remplace les numéros d'images d'une matière par ceux de la sortie, où seules les images utiles restent.
fn renumeroter(v: &mut Value, images: &mut Vec<usize>) {
    let Some(o) = v.as_object_mut() else { return };
    let texture = |cle: &str| cle.ends_with("Texture");
    for (cle, x) in o.iter_mut() {
        if texture(cle) {
            // Les pièces réunies n'ont gardé que leur premier placage.
            if let Some(m) = x.as_object_mut() {
                m.remove("texCoord");
            }
            if let Some(i) = indice(&x["index"]) {
                let rang = images.iter().position(|y| *y == i).unwrap_or_else(|| {
                    images.push(i);
                    images.len() - 1
                });
                x["index"] = json!(rang);
            }
        } else if x.is_object() && cle != "extras" {
            renumeroter(x, images);
        }
    }
}

fn ecrire(json: &Value, bin: &[u8]) -> Vec<u8> {
    let mut j = serde_json::to_vec(json).unwrap_or_default();
    j.resize(j.len().next_multiple_of(4), b' ');
    let total = 12 + 8 + j.len() + 8 + bin.len();
    let mut o = Vec::with_capacity(total);
    o.extend(b"glTF");
    for x in [2, total as u32, j.len() as u32] {
        o.extend(x.to_le_bytes());
    }
    o.extend(b"JSON");
    o.extend(&j);
    o.extend((bin.len() as u32).to_le_bytes());
    o.extend(b"BIN\0");
    o.extend(bin);
    o
}

/// Les noms de matière d'un modèle, pour les essais.
#[cfg(test)]
fn entete(o: &[u8]) -> Value {
    Source::lire(o).map(|s| s.json).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Un triangle de côté 1 dans le plan z = 0, posé par autant de pièces que demandé.
    fn modele(noeuds: Value, matieres: Value, primitives: Value) -> Vec<u8> {
        let mut s = Sortie::default();
        let f = |t: &[f32]| t.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<_>>();
        s.vue(f(&[0., 0., 0., 1., 0., 0., 0., 1., 0.]), json!({}));
        s.vue(f(&[0., 0., 1., 0., 0., 1., 0., 0., 1.]), json!({}));
        s.vue([0u16, 1, 2].iter().flat_map(|x| x.to_le_bytes()), json!({}));
        s.vue(b"image".iter().copied(), json!({}));
        let n = noeuds.as_array().unwrap().len();
        let j = json!({
            "asset": { "version": "2.0" }, "scenes": [{ "nodes": (0..n).collect::<Vec<_>>() }], "nodes": noeuds,
            "meshes": [{ "primitives": primitives }], "materials": matieres,
            "accessors": [
                { "bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3" },
                { "bufferView": 1, "componentType": 5126, "count": 3, "type": "VEC3" },
                { "bufferView": 2, "componentType": 5123, "count": 3, "type": "SCALAR" }],
            "bufferViews": s.vues, "buffers": [{ "byteLength": s.bin.len() }],
            "textures": [{ "source": 0 }, { "source": 0 }], "images": [{ "bufferView": 3, "mimeType": "image/png" }],
        });
        ecrire(&j, &s.bin)
    }
    fn tout<const N: usize>(s: &Source, i: usize) -> Vec<[f32; N]> {
        let l = s.lecteur::<N>(i).unwrap();
        (0..l.nombre).map(|i| l.lire(i).unwrap()).collect()
    }
    fn piece(matiere: usize) -> Value {
        json!({ "attributes": { "POSITION": 0, "NORMAL": 1 }, "indices": 2, "material": matiere })
    }

    #[test]
    fn les_pieces_de_meme_matiere_ne_font_qu_un_dessin() {
        let peinture = |nom: &str| json!({ "name": nom, "pbrMetallicRoughness": { "baseColorFactor": [1, 0, 0, 1] } });
        let o = modele(
            json!([{ "mesh": 0 }, { "mesh": 0, "translation": [5, 0, 0] }]),
            json!([peinture("a"), peinture("b")]),
            json!([piece(0), piece(1)]),
        );
        let (leger, bilan) = alleger(&o).unwrap();
        assert_eq!(
            bilan,
            Bilan {
                pieces: 4,
                groupes: 1,
                triangles: 4,
                sommets: 12
            }
        );
        let s = Source::lire(&leger).unwrap();
        let p = tout::<3>(&s, 0);
        assert_eq!(p[1], [1., 0., 0.]);
        assert_eq!(p[7], [6., 0., 0.]);
        assert_eq!(tout::<3>(&s, 1)[0], [0., 0., 1.]);
    }

    #[test]
    fn une_piece_en_miroir_garde_son_endroit() {
        let o = modele(
            json!([{ "mesh": 0, "scale": [-1, 1, 1] }]),
            json!([{}]),
            json!([piece(0)]),
        );
        let (leger, _) = alleger(&o).unwrap();
        let s = Source::lire(&leger).unwrap();
        let (p, i) = (tout::<3>(&s, 0), s.indices(3).unwrap());
        let [a, b, c] = [0, 1, 2].map(|k| p[i[k] as usize]);
        let cote = |x: [f32; 3], y: [f32; 3]| std::array::from_fn(|k| y[k] - x[k]);
        // La face regarde toujours vers +z, comme sa normale.
        assert!(vecteur(cote(a, b), cote(a, c))[2] > 0.);
        assert_eq!(tout::<3>(&s, 1)[0], [0., 0., 1.]);
    }

    #[test]
    fn ce_qui_ne_se_voit_pas_est_retire() {
        let decalque = |vide: bool| json!({ "extras": { "semantic": { "is_decal": true, "texture_slots": [{ "is_virtual": vide }] } }, "pbrMetallicRoughness": { "baseColorTexture": { "index": 1 } } });
        let o = modele(
            json!([{ "mesh": 0 }]),
            json!([
                { "name": "x", "extras": { "shader": "NoDraw" } }, decalque(true), decalque(false),
                { "extras": { "shader": "GlassPBR" } }]),
            json!([piece(0), piece(1), piece(2), piece(3)]),
        );
        let (leger, bilan) = alleger(&o).unwrap();
        assert_eq!((bilan.pieces, bilan.groupes), (2, 2));
        let e = entete(&leger);
        assert_eq!(e["materials"][0]["extras"]["genre"], "decalque");
        assert_eq!(e["materials"][1]["extras"]["genre"], "verre");
        // L'image utile est renumérotée, l'autre n'est pas recopiée.
        let image = &e["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"];
        assert_eq!(*image, 0);
        assert_eq!(e["images"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn chaque_systeme_garde_ses_pieces_et_sa_place() {
        // Un propulseur visible, un réacteur sans forme, un rayon tracteur (pas une arme) et la coque.
        let noeuds = json!([
            { "name": "coque", "mesh": 0 },
            { "name": "hardpoint_thruster_main_left", "translation": [10, 0, 0], "children": [2] },
            { "name": "RSI_Hermes_Thruster_Main", "mesh": 0 },
            { "name": "hardpoint_power_plant_01", "translation": [0, 5, 0] },
            { "name": "hardpoint_power_plant_01_hermes", "translation": [0, 5.1, 0] },
            { "name": "hardpoint_remote_turret", "translation": [0, 0, 9], "children": [6] },
            { "name": "GRIN_TractorBeam_S2", "mesh": 0 },
            { "name": "hardpoint_weapon_rack", "translation": [0, 0, 3] },
        ]);
        let mut o = modele(noeuds, json!([{}]), json!([piece(0)]));
        // `modele` met tous les nœuds à la racine : on y laisse seulement ceux qui n'ont pas de parent.
        let mut s = Source::lire(&o).unwrap();
        s.json["scenes"][0]["nodes"] = json!([0, 1, 3, 4, 5, 7]);
        o = ecrire(&s.json, s.bin);
        let (leger, _) = alleger(&o).unwrap();
        let s = Source::lire(&leger).unwrap();
        let i = indice(&s.json["meshes"][0]["primitives"][0]["attributes"]["_SYSTEME"]).unwrap();
        let v: Vec<f32> = tout::<1>(&s, i).into_iter().flatten().collect();
        assert_eq!(v, [0., 0., 0., 1., 1., 1., 0., 0., 0.]);
        assert_eq!(
            s.json["asset"]["extras"]["systemes"],
            json!([
                { "systeme": "thr", "place": [10.5, 0.5, 0.], "taille": 1. },
                { "systeme": "pwr", "place": [0., 5., 0.], "taille": 0. }])
        );
    }

    #[test]
    fn un_fichier_abime_est_refuse_sans_planter() {
        assert!(alleger(b"").is_err());
        assert!(alleger(b"glTF\x02\0\0\0").is_err());
        let o = modele(json!([{ "mesh": 0 }]), json!([{}]), json!([piece(0)]));
        for fin in (0..o.len()).step_by(7) {
            assert!(alleger(&o[..fin]).is_err());
        }
        let rien = modele(json!([]), json!([]), json!([]));
        assert!(alleger(&rien).is_err());
    }
}
