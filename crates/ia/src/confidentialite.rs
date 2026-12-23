//! Ce qui ne doit pas partir : la position du joueur vient de la télémétrie et du journal du jeu,
//! et des distances la trahissent (« à 0 km » donne le lieu exact). Les résultats d'outils en sont
//! débarrassés ici, quoi que l'interface ait calculé. Les clés de l'API sont masquées des messages.

use serde_json::Value;

/// Champs calculés depuis la position du joueur.
const CHAMPS_POSITION: [&str; 2] = ["distance_km", "position_du_joueur_connue"];
const REMARQUE: &str = "Distances non transmises : l'ordre des listes ne dit pas ce qui est proche du joueur. Le Copilote affiche les distances dans sa recherche gratuite.";

/// Retire du résultat JSON d'un outil tout ce qui dépend de la position du joueur. Une liste qui
/// portait des distances est retriée (part décroissante, puis nom) : son ordre aussi parlait.
pub fn sans_position(resultat: String) -> String {
    let Ok(mut v) = serde_json::from_str::<Value>(&resultat) else {
        return resultat;
    };
    if !retirer(&mut v) {
        return resultat;
    }
    if let Some(o) = v.as_object_mut() {
        o.insert("remarque_distances".into(), REMARQUE.into());
    }
    v.to_string()
}

fn retirer(v: &mut Value) -> bool {
    match v {
        Value::Object(o) => {
            let mut trouve = false;
            for champ in CHAMPS_POSITION {
                trouve |= o.remove(champ).is_some();
            }
            for x in o.values_mut() {
                trouve |= retirer(x);
            }
            trouve
        }
        Value::Array(liste) => {
            let mut trouve = false;
            for x in liste.iter_mut() {
                trouve |= retirer(x);
            }
            if trouve {
                let part = |x: &Value| x["part_pct"].as_f64().unwrap_or(0.0);
                liste.sort_by(|a, b| {
                    part(b)
                        .total_cmp(&part(a))
                        .then_with(|| a.to_string().cmp(&b.to_string()))
                });
            }
            trouve
        }
        _ => false,
    }
}

/// Un message d'erreur montrable : aucune clé, longueur bornée.
pub fn message_sur(texte: &str) -> String {
    const PREFIXE: &str = "sk-ant-";
    let mut sortie = String::new();
    let mut reste = texte;
    while let Some(i) = reste.find(PREFIXE) {
        sortie.push_str(&reste[..i]);
        sortie.push_str("[clé masquée]");
        let suite = &reste[i + PREFIXE.len()..];
        let fin = suite
            .find(|c: char| !(c.is_ascii_alphanumeric() || c == '-' || c == '_'))
            .unwrap_or(suite.len());
        reste = &suite[fin..];
    }
    sortie.push_str(reste);
    sortie.chars().take(400).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn ni_distance_ni_ordre_de_proximite() {
        let r = sans_position(
            json!({"position_du_joueur_connue": true, "lieux": [
                {"nom": "Port Z", "distance_km": 0}, {"nom": "Avant-poste A", "distance_km": 900}]})
            .to_string(),
        );
        assert!(!r.contains("distance_km") && !r.contains("position_du_joueur"));
        assert!(r.find("Avant-poste A") < r.find("Port Z"), "{r}");
        let r = sans_position(
            json!({"zones": [{"zone": "A", "part_pct": 5, "distance_km": null},
                {"zone": "B", "part_pct": 20, "distance_km": 3}]})
            .to_string(),
        );
        assert!(r.find("\"B\"") < r.find("\"A\""), "meilleure part d'abord");
    }

    #[test]
    fn le_reste_est_rendu_tel_quel() {
        for t in [r#"{"b":1, "a":[3,1,2]}"#, "pas du JSON"] {
            assert_eq!(sans_position(t.into()), t);
        }
    }

    #[test]
    fn une_cle_ne_passe_jamais_dans_un_message() {
        let m = message_sur("clé « sk-ant-api03-aB_c-9 » refusée, sk-ant-x");
        assert_eq!(m, "clé « [clé masquée] » refusée, [clé masquée]");
        assert_eq!(message_sur(&"é".repeat(900)).chars().count(), 400);
    }
}
