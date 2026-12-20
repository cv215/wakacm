// Recopie les textes de l'application web (frontend/src/app/core/i18n/fr.ts et en.ts) dans assets/i18n/*.json :
// l'application mobile affiche exactement les mêmes textes et les mêmes messages d'erreur que le site.
// À relancer après chaque changement de texte sur le site :  node tool/sync_i18n.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, '..', 'frontend', 'src', 'app', 'core', 'i18n');
for (const lang of ['fr', 'en']) {
  const text = readFileSync(join(source, `${lang}.ts`), 'utf8');
  const start = text.indexOf('{', text.indexOf(`export const ${lang}`));
  const end = text.lastIndexOf('}');
  // Le fichier ne contient qu'un objet de textes : on l'évalue tel quel, sans le type TypeScript éventuel.
  const body = text.slice(start, end + 1).replace(/\}\s*(as const|satisfies[^;]*)\s*$/, '}');
  const dictionary = new Function(`return (${body});`)();
  const sorted = Object.fromEntries(Object.entries(dictionary).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(join(root, 'assets', 'i18n', `${lang}.json`), JSON.stringify(sorted, null, 1) + '\n');
  console.log(`${lang}: ${Object.keys(sorted).length} textes`);
}
