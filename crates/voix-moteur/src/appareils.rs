//! Micros et sorties de ce PC.

use cpal::traits::{DeviceTrait, HostTrait};
use serde_json::{json, Value};

pub type Resultat<T> = Result<T, String>;

fn nom(d: &cpal::Device) -> String {
    d.description()
        .map(|x| x.name().to_owned())
        .unwrap_or_else(|_| "Appareil sans nom".into())
}

fn liste(appareils: impl Iterator<Item = cpal::Device>) -> Vec<Value> {
    appareils
        .filter_map(|d| Some(json!({ "id": d.id().ok()?.to_string(), "nom": nom(&d) })))
        .collect()
}

pub fn lister() -> Value {
    let hote = cpal::default_host();
    json!({
        "ev": "appareils",
        "micros": hote.input_devices().map(liste).unwrap_or_default(),
        "sorties": hote.output_devices().map(liste).unwrap_or_default(),
        "micro_windows": hote.default_input_device().map(|d| nom(&d)),
        "sortie_windows": hote.default_output_device().map(|d| nom(&d)),
    })
}

fn choisir(
    voulu: Option<&str>,
    mut tous: impl Iterator<Item = cpal::Device>,
    origine: Option<cpal::Device>,
) -> Option<cpal::Device> {
    // Un casque débranché : on retombe sur l'appareil de Windows plutôt que de se taire.
    voulu
        .and_then(|v| tous.find(|d| d.id().is_ok_and(|i| i.to_string() == v)))
        .or(origine)
}

pub fn micro(voulu: Option<&str>) -> Resultat<cpal::Device> {
    let hote = cpal::default_host();
    let tous = hote.input_devices().map_err(|e| e.to_string())?;
    choisir(voulu, tous, hote.default_input_device()).ok_or_else(|| "Aucun micro trouvé.".into())
}

pub fn sortie(voulu: Option<&str>) -> Resultat<cpal::Device> {
    let hote = cpal::default_host();
    let tous = hote.output_devices().map_err(|e| e.to_string())?;
    choisir(voulu, tous, hote.default_output_device())
        .ok_or_else(|| "Aucune sortie audio trouvée.".into())
}
