import { writeFile } from 'node:fs/promises';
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
const source = `export const environment = {
  apiBaseUrl: ${JSON.stringify(apiBaseUrl.replace(/\/$/, ''))}
};
`;

await writeFile(outputPath, source, 'utf8');
