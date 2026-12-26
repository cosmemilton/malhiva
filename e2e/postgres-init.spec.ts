import { test, expect } from '@playwright/test';
import { parse } from 'yaml';

test('PostgreSQL orders startup SQL, persists it, and exports the original paths', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Adicionar PostgreSQL', exact: true }).click();
  await page.getByLabel('Nome do serviço').fill('banco-teste');
  await expect(page.getByRole('button', { name: /Volumes e arquivos/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Variáveis e segredos/ })).toBeVisible();
  await page.getByRole('button', { name: /Scripts de inicialização/ }).click();
  await expect(page.getByText(/apenas ao inicializar um banco novo/)).toBeVisible();
  const add = page.getByRole('button', { name: '+ Script SQL', exact: true });
  await add.click();
  await page.getByLabel('Caminho do script 1').fill('./sql/setup.sql');
  await add.click();
  await page.getByLabel('Caminho do script 2').fill('./sql/role.sql');
  await page.getByRole('button', { name: 'Subir script 2', exact: true }).click();
  await expect(page.getByLabel('Caminho do script 1')).toHaveValue('./sql/role.sql');
  await expect(page.getByText('00-role.sql', { exact: true })).toBeVisible();
  await expect(page.getByText('10-setup.sql', { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Projeto', exact: true }).click();
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Arquivos gerados' });
  await expect(dialog.getByText('./sql/role.sql', { exact: true })).toBeVisible();
  await expect(dialog.getByText('./sql/setup.sql', { exact: true })).toBeVisible();
  await dialog.getByRole('tab', { name: 'Arquivos', exact: true }).click();
  const yaml = parse(await dialog.locator('pre').innerText());
  expect(yaml.services['banco-teste'].volumes.slice(1)).toEqual([
    { type: 'bind', source: './sql/role.sql', target: '/docker-entrypoint-initdb.d/00-role.sql',
      read_only: true, bind: { create_host_path: false } },
    { type: 'bind', source: './sql/setup.sql', target: '/docker-entrypoint-initdb.d/10-setup.sql',
      read_only: true, bind: { create_host_path: false } },
  ]);
});
