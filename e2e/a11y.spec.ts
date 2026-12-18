import { expect, test, type Page } from '@playwright/test';
import { checkA11y, createTasks, dayFromToday, signUp } from './helpers';

const PUBLIC_PAGES = ['/login', '/register'];
const APP_PAGES = ['/', '/tasks', '/kanban', '/calendar', '/assistant', '/history', '/settings'];

/** Nada pode vazar na horizontal (rolagem lateral na página inteira). */
async function checkNoHorizontalScroll(page: Page, path: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(overflow, `rolagem horizontal em ${path}`).toBeLessThanOrEqual(0);
}

async function settle(page: Page, theme: 'LIGHT' | 'DARK') {
  await page.waitForLoadState('networkidle');
  // Garante que o tema pedido está aplicado antes de medir o contraste.
  const html = page.locator('html');
  if (theme === 'DARK') await expect(html).toHaveClass(/\bdark\b/);
  else await expect(html).not.toHaveClass(/\bdark\b/);
  // Espera esqueletos sumirem e animações de entrada terminarem.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.waitForTimeout(300);
}

for (const theme of ['LIGHT', 'DARK'] as const) {
  test.describe(`tema ${theme === 'LIGHT' ? 'claro' : 'escuro'}`, () => {
    // O perfil novo segue o sistema: o esquema de cores do navegador decide o tema.
    test.use({ colorScheme: theme === 'LIGHT' ? 'light' : 'dark' });
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('deltask.theme', t), theme);
    });

    test('páginas públicas: axe e layout', async ({ page }) => {
      for (const path of PUBLIC_PAGES) {
        await page.goto(path);
        await settle(page, theme);
        await checkA11y(page, path);
        await checkNoHorizontalScroll(page, path);
      }
    });

    test('páginas do app com dados: axe e layout', async ({ page }) => {
      await signUp(page);
      await createTasks(page, [
        { title: 'Atrasada importante', priority: 'URGENT', dueDate: dayFromToday(-2) },
        { title: 'Para hoje', priority: 'HIGH', dueDate: dayFromToday(0) },
        { title: 'Revisar proposta', priority: 'MEDIUM', dueDate: dayFromToday(1) },
        {
          title:
            'Uma tarefa com um título bem comprido para testar quebra de linha em telas pequenas',
          priority: 'LOW',
          dueDate: dayFromToday(3),
        },
      ]);
      for (const path of APP_PAGES) {
        await page.goto(path);
        await settle(page, theme);
        await checkA11y(page, path);
        await checkNoHorizontalScroll(page, path);
      }
    });
  });
}
