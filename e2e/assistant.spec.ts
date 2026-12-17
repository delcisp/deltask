import { expect, test } from '@playwright/test';
import { checkA11y, createTasks, navigate, signUp } from './helpers';

test('assistente: cria direto, pede confirmação para excluir e executa só no clique', async ({
  page,
}) => {
  await signUp(page);
  await createTasks(page, [{ title: 'Pagar conta de luz', priority: 'HIGH' }]);
  await navigate(page, 'Assistente');

  const input = page.getByLabel('Mensagem para o Deltask AI');
  await input.fill('Crie uma tarefa para estudar Node.js amanhã');
  await input.press('Enter');
  await expect(page.getByText(/Tarefa criada: Estudar Node\.js/)).toBeVisible();

  await input.fill('Apague a tarefa da conta de luz');
  await input.press('Enter');
  const card = page.getByRole('region', { name: 'Confirmação necessária' });
  await expect(card.getByText('Pagar conta de luz')).toBeVisible();
  await checkA11y(page, 'chat com cartão de confirmação');

  await card.getByRole('button', { name: /Excluir/ }).click();
  await expect(card.getByText('Aprovado e executado')).toBeVisible();
  await expect(page.getByText(/Tarefa excluída: Pagar conta de luz/)).toBeVisible();

  // O trace mostra os passos, sem raciocínio do modelo.
  await page.getByRole('button', { name: 'Ver como o Deltask trabalhou' }).first().click();
  await expect(page.getByRole('list', { name: 'Passos do assistente' }).first()).toBeVisible();
  await checkA11y(page, 'chat com o trace aberto');

  // Painel flutuante (Ctrl/⌘+J) em outra página.
  await navigate(page, 'Dashboard');
  await page.getByRole('button', { name: /Abrir o assistente/ }).click();
  await expect(page.getByRole('dialog', { name: 'Deltask AI' })).toBeVisible();
  await expect(page.getByLabel('Mensagem para o Deltask AI')).toBeFocused();
  await checkA11y(page, 'painel do assistente');
  await page.keyboard.press('Escape');

  await navigate(page, 'Tarefas');
  await expect(page.getByText('Estudar Node.js').first()).toBeVisible();
  await expect(page.getByText('Pagar conta de luz')).toHaveCount(0);
});
