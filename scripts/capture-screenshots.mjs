// Gera as imagens do README (docs/assets) a partir do app rodando com a conta demo.
//
//   npm run seed:demo -- --url=http://localhost:8080
//   node scripts/capture-screenshots.mjs --url=http://localhost:8080
//
// O assistente precisa de um modelo respondendo. As imagens do repositório foram feitas com o
// Ollama simulado dos testes E2E (e2e/mock-ollama.mjs), então as respostas são roteirizadas.
// O GIF exige ffmpeg instalado.
/* global document -- usado dentro de page.evaluate, no navegador */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;

const baseUrl = arg('url', 'http://localhost:5173').replace(/\/$/, '');
const email = arg('email', 'demo@deltask.local');
const password = process.env.DEMO_PASSWORD ?? 'deltask-demo1';
const outDir = 'docs/assets';
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);

async function session({ theme = 'LIGHT', viewport = { width: 1280, height: 800 }, video } = {}) {
  const context = await browser.newContext({
    baseURL: baseUrl,
    viewport,
    deviceScaleFactor: video ? 1 : 2,
    colorScheme: theme === 'DARK' ? 'dark' : 'light',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    ...(video ? { recordVideo: { dir: video, size: viewport } } : {}),
  });
  await context.addInitScript((t) => localStorage.setItem('deltask.theme', t), theme);
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${baseUrl}/`);
  return { context, page };
}

async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  await page.waitForTimeout(300);
}

async function shot(page, path, name) {
  await page.goto(path);
  await settle(page);
  await page.screenshot({ path: join(shotsDir, `${name}.png`) });
  console.log(`  ${name}.png`);
}

console.log(`Capturando de ${baseUrl}`);

// Tema claro, desktop.
{
  const { context, page } = await session();
  await shot(page, '/', 'dashboard');
  await shot(page, '/tasks', 'tarefas');
  await shot(page, '/kanban', 'kanban');
  await shot(page, '/calendar', 'calendario');
  await context.close();
}

// Tema escuro e celular.
{
  const { context, page } = await session({ theme: 'DARK' });
  await shot(page, '/', 'dashboard-escuro');
  await context.close();
}
{
  const { context, page } = await session({ viewport: { width: 390, height: 844 } });
  await shot(page, '/', 'celular-dashboard');
  await shot(page, '/kanban', 'celular-kanban');
  await context.close();
}

// Assistente: criação direta, cartão de confirmação e trace. Gravado em vídeo para o GIF.
{
  const videoDir = mkdtempSync(join(tmpdir(), 'deltask-video-'));
  const recordingStart = Date.now();
  const { context, page } = await session({ video: videoDir });
  await page.goto('/assistant');
  await settle(page);
  // O GIF começa aqui, sem a tela de login.
  const skipSeconds = ((Date.now() - recordingStart) / 1000).toFixed(1);
  const input = page.getByLabel('Mensagem para o Deltask AI');
  const type = async (text) => {
    await input.pressSequentially(text, { delay: 35 });
    await page.waitForTimeout(400);
    await input.press('Enter');
  };

  await type('Crie uma tarefa para estudar Node.js amanhã');
  await page.getByText(/Tarefa criada: Estudar Node\.js/).waitFor();
  await page.waitForTimeout(1200);

  await type('Apague a tarefa da conta de luz');
  const card = page.getByRole('region', { name: 'Confirmação necessária' });
  await card.getByText('Pagar conta de luz').waitFor();
  await settle(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shotsDir, 'assistente-confirmacao.png') });
  console.log('  assistente-confirmacao.png (1x, do vídeo)');

  await card.getByRole('button', { name: /Excluir/ }).click();
  await card.getByText('Aprovado e executado').waitFor();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Ver como o Deltask trabalhou' }).last().click();
  await page.getByRole('list', { name: 'Passos do assistente' }).last().waitFor();
  await page.getByRole('list', { name: 'Passos do assistente' }).last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(2000);
  await context.close();

  const video = readdirSync(videoDir).find((f) => f.endsWith('.webm'));
  try {
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-ss',
      skipSeconds,
      '-i',
      join(videoDir, video),
      '-vf',
      'fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
      join(outDir, 'assistente.gif'),
    ]);
    console.log('  assistente.gif');
  } catch {
    console.warn('  ffmpeg não encontrado: GIF não gerado');
  }
  rmSync(videoDir, { recursive: true, force: true });
}

await browser.close();
