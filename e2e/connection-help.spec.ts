import { test, expect, type Locator } from '@playwright/test';

async function center(handle: Locator) {
  const box = (await handle.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('first connection highlights only compatible points and offers removal in the popup', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.addInitScript(() => {
    if (!localStorage.getItem('infracanvas-v1')) {
      localStorage.setItem('infracanvas-v1', JSON.stringify({ title: 'Teste', services: [], links: [] }));
    }
  });
  await page.goto('/');
  const canvas = page.locator('.react-flow__pane');
  await page.getByRole('button', { name: 'Adicionar API', exact: true })
    .dragTo(canvas, { targetPosition: { x: 170, y: 245 } });
  await page.getByRole('button', { name: 'Adicionar PostgreSQL', exact: true })
    .dragTo(canvas, { targetPosition: { x: 470, y: 370 } });
  const api = page.locator('.tile-api');
  const pg = page.locator('.tile-postgres');
  const start = api.locator('[data-handleid="source-bottom"]');
  const target = pg.locator('[data-handleid="target-left"]');
  const wrong = pg.locator('[data-handleid="source-left"]');
  await api.hover();
  await expect(start).toHaveCSS('opacity', '1');
  await expect(api.locator('[data-handleid="target-top"]')).toHaveCSS('opacity', '0');
  const a = await center(start), b = await center(target);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x - 24, b.y - 25, { steps: 20 });
  const hint = page.getByText('Solte em um dos pontos destacados para conectar.');
  await expect(hint).toBeVisible();
  await expect(pg).toHaveAttribute('data-connection-state', 'destination');
  await expect(target).toHaveCSS('opacity', '1');
  await expect(wrong).toHaveCSS('opacity', '0');
  await expect(pg.locator('[data-handleid="target-left-low"]')).toHaveCSS('opacity', '0');
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
  await expect(hint).toBeHidden();
  const edge = page.locator('.react-flow__edge');
  await expect(edge).toHaveCount(1);
  await expect(page.getByLabel('Ponta de origem')).toHaveValue('bottom');
  await expect(page.getByLabel('Ponta de destino')).toHaveValue('left');

  await api.hover();
  const repeat = await center(start);
  await page.mouse.move(repeat.x, repeat.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 20 });
  await expect(pg).toHaveAttribute('data-connection-state', 'blocked');
  await expect(target).toHaveCSS('opacity', '0');
  await page.mouse.up();
  await expect(edge).toHaveCount(1);
  await expect(hint).toBeHidden();

  const options = page.getByRole('button', { name: 'Opções da conexão' });
  const remove = page.getByRole('button', { name: 'Remover conexão' });
  await expect(remove).toBeHidden();
  await options.click();
  await expect(remove).toBeVisible();
  await remove.press('Escape');
  await expect(options).toBeFocused();
  await expect(remove).toBeHidden();
  await options.click();
  await remove.click();
  await expect(edge).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(edge).toHaveCount(1);
});
