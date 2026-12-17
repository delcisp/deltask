import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

let counter = 0;

/** Cria uma conta nova pela tela de cadastro e espera o painel. */
export async function signUp(page: Page, name = 'Delta Teste') {
  const email = `e2e-${Date.now()}-${process.pid}-${++counter}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Nome').fill(name);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('senhaForte1');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL('/');
  return { email, password: 'senhaForte1' };
}

type NewTask = { title: string; description?: string; priority?: string; dueDate?: string };

/** Cria tarefas direto pela API, na sessão do navegador (cookie de refresh). */
export async function createTasks(page: Page, tasks: NewTask[]) {
  await page.evaluate(async (list) => {
    const refresh = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
    const { accessToken } = (await refresh.json()) as { accessToken: string };
    for (const task of list) {
      const res = await fetch('/api/v1/tasks', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(task),
      });
      if (!res.ok) throw new Error(`Falha ao criar tarefa: ${res.status}`);
    }
  }, tasks);
}

/** `YYYY-MM-DD` daqui a `days` dias (data local). */
export function dayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA');
}

/** Em telas estreitas a navegação fica atrás do botão de menu. */
export async function navigate(page: Page, label: string) {
  // Abaixo de 1024 px (lg) a barra lateral é uma gaveta.
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    await page.getByRole('button', { name: 'Abrir menu' }).click();
  }
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: label })
    .click();
}

/** Falha em violações sérias ou críticas das regras WCAG 2.1 A/AA. */
export async function checkA11y(page: Page, path: string) {
  // Animações de entrada (opacidade) distorcem a medida de contraste.
  // As infinitas (pulso de carregamento, indicador "pensando") não atrapalham.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).join(', ')}`,
    );
  expect.soft(serious, `axe em ${path}`).toEqual([]);
}
