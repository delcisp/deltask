// Garante que o build do frontend não carrega segredos nem variáveis do servidor (security.md §8).
// Uso: node scripts/check-bundle.mjs [pasta] (padrão: frontend/dist)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'frontend/dist';
const PATTERNS = [
  ['chave do Gemini', /AIza[0-9A-Za-z_-]{30,}/],
  ['chave do Groq', /gsk_[0-9A-Za-z]{20,}/],
  ['chave estilo OpenAI/Anthropic', /\bsk-(?:ant-)?[0-9A-Za-z_-]{20,}/],
  [
    'variável do servidor',
    /\b(?:GEMINI_API_KEY|GROQ_API_KEY|JWT_SECRET|DATABASE_URL|REFRESH_TOKEN_PEPPER)\b/,
  ],
  ['URL de banco', /postgres(?:ql)?:\/\/[^\s"']+/],
  ['chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(js|css|html|map|json|txt)$/.test(name)) yield path;
  }
}

const findings = [];
let scanned = 0;
for (const file of files(root)) {
  scanned++;
  const text = readFileSync(file, 'utf8');
  for (const [label, pattern] of PATTERNS) {
    if (pattern.test(text)) findings.push(`${file}: ${label}`);
  }
}

if (scanned === 0) {
  console.error(`Nenhum arquivo em ${root}. Rode o build antes.`);
  process.exit(1);
}
if (findings.length) {
  console.error(`Possíveis segredos no bundle:\n${findings.join('\n')}`);
  process.exit(1);
}
console.log(`Bundle limpo: ${scanned} arquivos verificados em ${root}.`);
