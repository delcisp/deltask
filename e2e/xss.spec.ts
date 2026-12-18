import { expect, test } from '@playwright/test';
import { createTasks, dayFromToday, navigate, signUp } from './helpers';

const PAYLOAD = '<img src=x onerror="window.__xss=1">';

test('título com HTML aparece como texto em todas as telas (security.md §8)', async ({ page }) => {
  await signUp(page);
  await createTasks(page, [
    { title: PAYLOAD, description: '<script>window.__xss=2</script>', dueDate: dayFromToday(0) },
  ]);
  // A tarefa foi criada fora da interface: recarrega para o painel buscar os dados.
  await page.reload();

  for (const label of ['Dashboard', 'Tarefas', 'Kanban', 'Calendário', 'Histórico']) {
    await navigate(page, label);
    await expect(page.getByText(PAYLOAD).first()).toBeVisible();
    expect(await page.locator('img[src="x"]').count()).toBe(0);
    expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
  }
});
