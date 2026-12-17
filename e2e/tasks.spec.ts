import { expect, test } from '@playwright/test';
import { checkA11y, navigate, signUp } from './helpers';

test('cadastro, sair e entrar de novo', async ({ page }) => {
  const account = await signUp(page);
  await page.getByRole('button', { name: /menu da conta/i }).click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/');
  // Recarregar mantém a sessão (refresh por cookie).
  await page.reload();
  await expect(page).toHaveURL('/');
});

test('tarefa do início ao fim: criar, concluir, editar e excluir', async ({ page }) => {
  await signUp(page);
  await navigate(page, 'Tarefas');
  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Nova tarefa' }).first().click();
  const form = page.getByRole('dialog');
  await checkA11y(page, 'formulário de nova tarefa');
  await form.getByLabel('Título').fill('Escrever relatório');
  await form.getByRole('button', { name: 'Criar tarefa' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Escrever relatório').first()).toBeVisible();

  await page.getByRole('checkbox', { name: 'Concluir Escrever relatório' }).click();
  await expect(page.getByRole('checkbox', { name: 'Reabrir Escrever relatório' })).toBeChecked();

  await page.getByRole('button', { name: 'Ações de Escrever relatório' }).click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  await page.getByRole('dialog').getByLabel('Título').fill('Escrever relatório final');
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Escrever relatório final').first()).toBeVisible();

  await page.getByRole('button', { name: 'Ações de Escrever relatório final' }).click();
  await page.getByRole('menuitem', { name: 'Excluir' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText('Escrever relatório final')).toHaveCount(0);
});
