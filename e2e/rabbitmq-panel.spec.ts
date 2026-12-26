import { test, expect } from '@playwright/test';
import { parse } from 'yaml';

test('RabbitMQ abre o painel web por uma opção do cartão, com a imagem e a porta certas', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Adicionar RabbitMQ', exact: true }).click();
  const openPanel = async () => {
    const group = page.getByRole('button', { name: 'Painel web', exact: true });
    if (await group.getAttribute('aria-expanded') === 'false') await group.click();
  };
  await openPanel();
  const image = page.getByLabel('Imagem e versão', { exact: true });
  const panel = page.getByRole('switch', { name: 'Ativar painel web' });
  const port = page.getByLabel('Porta local do painel');
  const hostname = page.getByLabel('Nome do nó RabbitMQ');
  const yaml = async () => {
    await page.getByRole('button', { name: 'YAML', exact: true }).click();
    const text = await page.locator('.yaml-snippet').innerText();
    await page.getByRole('button', { name: 'Geral', exact: true }).click();
    await openPanel();
    return parse(text);
  };

  await expect(hostname).toHaveValue('rabbitmq');
  await hostname.fill('fila-demo');
  await expect(image).toHaveValue('rabbitmq:4-alpine');
  await expect(panel).toHaveAttribute('aria-checked', 'false');
  await expect(port).toHaveCount(0);
  expect(JSON.stringify(await yaml())).not.toContain('15672');

  await panel.click();
  await expect(image).toHaveValue('rabbitmq:4-management-alpine');
  await expect(port).toHaveValue('15672');
  await expect(page.getByText('http://localhost:15672', { exact: true })).toBeVisible();
  const config = await yaml();
  expect(JSON.stringify(config)).toContain('"127.0.0.1:15672:15672"');
  expect(config.services.rabbitmq.hostname).toBe('fila-demo');

  // Só um aviso, nunca um bloqueio, quando a versão escolhida depois não traz o painel.
  await page.getByLabel('Selecionar versão').selectOption('rabbitmq:4-alpine');
  await page.getByRole('button', { name: 'Validar', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('não traz o painel web. Use rabbitmq:4-management-alpine.');
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).click();

  await port.fill('8090');
  await page.reload();
  await page.locator('.react-flow__node[data-id="rabbitmq"]').click();
  await openPanel();
  await expect(port).toHaveValue('8090');
  await expect(hostname).toHaveValue('fila-demo');
  await panel.click();
  await expect(port).toHaveCount(0);
  await expect(image).toHaveValue('rabbitmq:4-alpine');

  await page.getByRole('button', { name: 'Adicionar Redis', exact: true }).click();
  await expect(panel).toHaveCount(0);
});
