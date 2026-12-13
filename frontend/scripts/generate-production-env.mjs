import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const apiBaseUrl = process.env.GRUMPIS_API_BASE_URL?.trim();

if (!apiBaseUrl) {
  throw new Error(
    'GRUMPIS_API_BASE_URL is required for a production build.'
  );
}

if (!/^https?:\/\/\S+$/.test(apiBaseUrl)) {
  throw new Error('GRUMPIS_API_BASE_URL must be an absolute HTTP(S) URL.');
}

const outputPath = resolve(
  'src',
  'environments',
  'environment.prod.ts'
);
const buildId = randomUUID();
const releasedAt = new Date().toISOString();
const notes = JSON.parse(await readFile(resolve('src', 'assets', 'release-notes.json'), 'utf8'));
if (!['es', 'en'].every(language =>
  Array.isArray(notes[language]) && notes[language].length > 0 &&
  notes[language].every(item => typeof item === 'string' && item.trim().length > 0)
)) {
  throw new Error('release-notes.json must contain es and en arrays of strings.');
}

const source = `export const environment = {
  apiBaseUrl: ${JSON.stringify(apiBaseUrl.replace(/\/$/, ''))},
  buildId: ${JSON.stringify(buildId)} as string | null
};
`;

await writeFile(outputPath, source, 'utf8');
await writeFile(resolve('src', 'version.json'), JSON.stringify({
  version: buildId,
  releasedAt,
  changelog: notes.es,
  changelogEn: notes.en
}), 'utf8');
await writeFile(resolve('src', 'assets', 'deployment.json'), JSON.stringify({ buildId, notes }), 'utf8');
