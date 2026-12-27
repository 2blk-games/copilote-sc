// config.json, réglé champ par champ : chaque écran ne change que ce qui est à lui, jamais une copie périmée du reste.
import { api, type Config } from './api';

let file: Promise<unknown> = Promise.resolve();

/** Change quelques réglages et rend la config écrite. L'un après l'autre : le dernier geste gagne. */
export function modifierConfig(partiel: Partial<Config>): Promise<Config> {
  const suite = file.then(async () => {
    const config = { ...(await api.lireConfig()).config, ...partiel };
    await api.enregistrerConfig(config);
    return config;
  });
  file = suite.catch(() => {});
  return suite;
}
