import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('canvas export downloads one ZIP with directories, exact previews and a runtime checklist', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Adicionar Aplicação Windows (Wine)', exact: true }).click();
  await page.getByLabel('Nome do serviço').fill('minha-api');
  await page.getByLabel('Executável relativo a bin/').fill('release/Api Pascal.exe');
  await page.getByRole('button', { name: /Volumes e arquivos/ }).click();
  await page.getByRole('button', { name: '+ Arquivo', exact: true }).click();
  await page.getByLabel('Origem 1').fill('./config/Api.ini');
  await page.getByLabel('Destino 1').fill('/opt/app/Api.ini');
  await page.getByRole('button', { name: 'Projeto', exact: true }).click();
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Arquivos gerados' });
  const guide = dialog.getByRole('region', { name: 'Como usar a exportação' });
  await expect(guide).toContainText('wine/minha-api/bin/release/Api Pascal.exe');
  await expect(guide).toContainText('./config/Api.ini');
  const commands = guide.locator('.compose-export-commands code');
  await expect(commands).toHaveText(['docker compose config -q', 'docker compose up -d --build']);
  const instructionsTab = dialog.getByRole('tab', { name: 'Instruções' });
  const filesTab = dialog.getByRole('tab', { name: 'Arquivos', exact: true });
  const filePanel = dialog.getByRole('tabpanel', { name: 'Arquivos', exact: true });
  await expect(instructionsTab).toHaveAttribute('aria-selected', 'true');
  await expect(filePanel).toBeHidden();

  await instructionsTab.press('ArrowRight');
  await expect(filesTab).toBeFocused();
  await expect(filePanel).toBeVisible();
  await expect(guide).toBeHidden();
  const preview = filePanel.locator('pre');
  expect((await dialog.boundingBox())!.height).toBeGreaterThan(810);
  expect((await preview.boundingBox())!.height).toBeGreaterThan(520);
  await page.setViewportSize({ width: 1000, height: 540 });
  expect((await dialog.boundingBox())!.height).toBeLessThanOrEqual(496);
  await expect(dialog.getByRole('button', { name: 'Fechar' })).toBeInViewport();
  await expect(filePanel.getByRole('button', { name: 'Baixar compose.yaml' })).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 900 });
  const compose = await preview.textContent();

  const picker = filePanel.getByLabel('Arquivo para visualizar');
  await picker.selectOption('wine/minha-api/Dockerfile.minha-api.wine');
  await expect(filePanel.locator('pre')).toContainText('./release/Api Pascal.exe');
  await instructionsTab.click();
  await expect(guide).toBeVisible();
  await filesTab.click();
  await expect(picker).toHaveValue('wine/minha-api/Dockerfile.minha-api.wine');
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Baixar projeto em ZIP' }).click();
  const zip = await pending;
  expect(zip.suggestedFilename()).toMatch(/-compose\.zip$/);
  const bytes = await readFile((await zip.path())!);
  const contents = new Map<string, string>();
  for (let offset = 0; bytes.readUInt32LE(offset) === 0x04034b50;) {
    const size = bytes.readUInt32LE(offset + 18);
    const length = bytes.readUInt16LE(offset + 26);
    const start = offset + 30 + length + bytes.readUInt16LE(offset + 28);
    contents.set(bytes.toString('utf8', offset + 30, offset + 30 + length),
      bytes.toString('utf8', start, start + size));
    offset = start + size;
  }
  expect(contents.get('compose.yaml')).toBe(compose);
  expect(contents.has('.env.example')).toBeTruthy();
  expect(contents.get('wine/minha-api/Dockerfile.minha-api.wine')).toContain('./release/Api Pascal.exe');
  expect(contents.has('wine/minha-api/Dockerfile.minha-api.wine.dockerignore')).toBeTruthy();
  expect(contents.has('wine/minha-api/bin/')).toBeTruthy();
  expect(contents.has('wine/minha-api/bin/release/')).toBeTruthy();
  expect(contents.has('config/')).toBeTruthy();
  expect(contents.has('config/Api.ini')).toBeFalsy();
  expect(contents.has('.env')).toBeFalsy();
  expect(contents.get('LEIA-ME-MALHIVA.txt')).toContain('docker compose up -d --build');
});
