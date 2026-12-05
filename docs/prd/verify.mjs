/* eslint-disable no-console, @typescript-eslint/no-unused-expressions */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const all = [
  'DESIGN.md',
  '00-PRD.md',
  '01-arquitetura.md',
  '02-ux-ui.md',
  '03-fase-0A-divida.md',
  '04-fase-0B-fundacao.md',
  '05-fase-1-redacao.md',
  '06-fase-2-audiencia.md',
  '07-fase-3-escala.md',
];
const phases = all.filter((f) => f.startsWith('0') && f.includes('fase-'));
const deliverables = all.filter((f) => f !== 'DESIGN.md');
const read = (f) => readFileSync(join(dir, f), 'utf8');

let fails = 0;
const fail = (m) => {
  console.error('FAIL: ' + m);
  fails++;
};
const ok = (m) => console.log('ok:   ' + m);

for (const f of all) existsSync(join(dir, f)) ? ok(`exists ${f}`) : fail(`missing ${f}`);

for (const f of phases) {
  if (!existsSync(join(dir, f))) continue;
  const t = read(f);
  for (const h of ['## Contexto', '## TRD', '## Plano', '## Auditoria'])
    t.includes(h) ? ok(`${f} ${h}`) : fail(`${f} missing ${h}`);
  /\S+\.(js|md|mjs):\d+/.test(t) ? ok(`${f} citation`) : fail(`${f} sem arquivo:linha`);
  /CREATE TABLE|ALTER TABLE|ADD COLUMN/.test(t) ? ok(`${f} DDL`) : fail(`${f} sem DDL`);
  /Critérios de aceite/i.test(t) ? ok(`${f} aceite`) : fail(`${f} sem critérios de aceite`);
  /(endpoint|rota|POST|GET|PATCH|DELETE)/i.test(t) ? ok(`${f} contratos`) : fail(`${f} sem contratos`);
}

for (const f of deliverables) {
  if (!existsSync(join(dir, f))) continue;
  const t = read(f);
  if (/hero_media_id\s+(uuid|text|int|REFERENCES)/i.test(t)) fail(`${f} usa hero_media_id em DDL`);
  if (t.includes('POST /api/v1/contents/media')) fail(`${f} cita endpoint de upload`);
  if (/CREATE TABLE\s+media_assets|ALTER TABLE\s+media_assets|media_assets\s*\(/i.test(t))
    fail(`${f} cria media_assets em DDL (deveria ser futuro)`);
  if (/media_assets/.test(t) && !/futuro|não-objetivo|fora do escopo|descartado/i.test(t))
    fail(`${f} cita media_assets sem marcar como futuro`);
  if (/\bupload de imagem\b/i.test(t) && !/não-objetivo|não vamos|sem upload|URL externa/i.test(t))
    fail(`${f} fala de upload sem declarar não-objetivo`);
}

if (existsSync(join(dir, '00-PRD.md'))) {
  const t = read('00-PRD.md');
  /NÃO-objetivos|Não-objetivos/i.test(t) ? ok('00 non-goals') : fail('00 sem seção não-objetivos');
  /URL externa/i.test(t) ? ok('00 URL externa') : fail('00 sem decisão de URL externa');
}
if (existsSync(join(dir, '04-fase-0B-fundacao.md'))) {
  const t = read('04-fase-0B-fundacao.md');
  t.includes('hero_image_url') ? ok('04 hero_image_url') : fail('04 sem hero_image_url');
  t.includes('caption') && t.includes('credit') ? ok('04 caption+credit') : fail('04 sem caption/credit');
}

console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
process.exit(fails ? 1 : 0);
