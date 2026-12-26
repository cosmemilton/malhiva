import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright';

const root = process.cwd();
const tempRoot = process.env.MALHIVA_TEST_DIR ?? os.tmpdir();
const temp = await fs.mkdtemp(path.join(tempRoot, 'malhiva-desktop-'));
const project = path.join(temp, 'editor.malhiva');
const copy = path.join(temp, 'copia.malhiva');
const zip = path.join(temp, 'stack.zip');
const yaml = path.join(temp, 'compose.yaml');
const packaged = process.env.MALHIVA_TEST_EXECUTABLE;
const app = await _electron.launch({
  executablePath: packaged,
  args: [...(packaged ? [] : [root]), '--user-data-dir=' + path.join(temp, 'profile')],
  timeout: 120000,
});
try {
  const page = await app.firstWindow();
  // Small CI displays activate the compact header, which hides the title input.
  await page.setViewportSize({ width: 1440, height: 900 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', event => {
    if (event.type() === 'error') pageErrors.push(event.text());
  });
  page.on('requestfailed', request => pageErrors.push(request.url() + ': ' + request.failure()?.errorText));
  try {
    await page.getByRole('textbox', { name: 'Nome do projeto' }).waitFor();
  } catch (error) {
    console.error('Electron renderer startup:', {
      url: page.url(), title: await page.title().catch(() => ''),
      body: await page.locator('body').innerText({timeout: 1500}).then(text => text.slice(0, 400)).catch(() => ''),
      windows: app.windows().map(window => window.url()), pageErrors,
    });
    throw error;
  }
  assert.equal(new URL(page.url()).protocol, 'malhiva:');
  assert.deepEqual(await page.evaluate(() => [typeof window.malhivaDesktop, typeof window.require, typeof window.process]), ['object','undefined','undefined']);
  await app.evaluate(({ dialog }, paths) => {
    const saves = [...paths.saves];
    dialog.showSaveDialog = async () => {
      const filePath = saves.shift();
      return filePath ? { canceled: false, filePath } : { canceled: true };
    };
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [paths.project] });
  }, { saves: [project, copy, zip, yaml], project });
  const name = page.getByRole('textbox', { name: 'Nome do projeto' });
  const action = async (label) => {
    await page.getByRole('button', { name: 'Projeto', exact: true }).click();
    await page.getByRole('button', { name: label, exact: true }).click();
  };
  const fileReady = async (file, verify) => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const data = await fs.readFile(file).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      if (data && verify(data)) return;
      await new Promise(resolve => setTimeout(resolve, 140));
    }
    throw new Error('Conteúdo não gravado: ' + path.basename(file));
  };
  await name.fill('Malhiva desktop teste');
  await action('Salvar projeto');
  await fileReady(project, b => b.toString().includes('Malhiva desktop teste'));
  await name.fill('Salvo no mesmo arquivo');
  await action('Salvar projeto');
  await fileReady(project, b => b.toString().includes('Salvo no mesmo arquivo'));
  await action('Salvar como…');
  await fileReady(copy, b => b.toString().includes('Salvo no mesmo arquivo'));
  await name.fill('Rascunho não salvo');
  await action('Abrir projeto');
  const confirm = page.getByRole('dialog', { name: 'Trocar de projeto?' });
  await confirm.getByRole('button', { name: 'Cancelar', exact: true }).click();
  assert.equal(await name.inputValue(), 'Rascunho não salvo');
  await action('Abrir projeto');
  await confirm.getByRole('button', { name: 'Continuar sem salvar' }).click();
  assert.equal(await name.inputValue(), 'Salvo no mesmo arquivo');
  await action('Exportar');
  await page.getByRole('button', { name: 'Salvar projeto em ZIP' }).click();
  await fileReady(zip, b => b.subarray(0,4).equals(Buffer.from([0x50,0x4b,0x03,0x04])));
  await page.getByRole('tab', { name: 'Arquivos' }).click();
  await page.getByRole('button', { name: 'Salvar compose.yaml', exact: true }).click();
  await fileReady(yaml, b => b.toString().includes('services:'));
  console.log('Electron: renderer isolado; abrir, salvar, salvar como, cancelar, exportar ZIP e compose.yaml passaram.');
} finally {
  await app.close();
  for (const file of [project, copy, zip, yaml]) await fs.unlink(file).catch(() => {});
}
