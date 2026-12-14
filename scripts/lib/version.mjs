import { readFileSync } from 'node:fs';

export const skillVersion = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url))).version;
export const workflow = 'atelier-' + skillVersion.split('.')[0];
