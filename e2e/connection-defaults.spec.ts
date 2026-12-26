import { test, expect } from '@playwright/test';
import { service } from '../src/domain/model';

test('a link to a one-off task waits for it to finish, and a link to MySQL brings the password', async ({ page }) => {
  const project = {
    title: 'Teste',
    services: [
      service('api', 'api', 40, 240),
      service('migrate', 'montagem', 340, 120),
      service('mysql', 'mysql', 340, 360),
    ],
    links: [],
  };
  await page.addInitScript((p) => localStorage.setItem('infracanvas-v1', JSON.stringify(p)), project);
  await page.goto('/');
  const connect = async (target: string) => {
    await page.locator('.tile-api').click();
    await page.getByRole('button',{name:'Conexões',exact:true}).click();
    await page.getByRole('button', { name: 'Adicionar conexão' }).click();
    await page.getByLabel('Ligar a outro serviço').selectOption(target);
    await expect(page.getByRole('heading', { name: 'Configurar conexão' })).toBeVisible();
  };
  const kind = page.getByLabel('Tipo de conexão', { exact: true });
  const example = page.locator('.link-example');
  const quick = (name: string) => example.getByRole('button', { name, exact: true });

  await connect('montagem');
  await expect(kind).toHaveValue('completed');
  await expect(example).toContainText('Corrija os erros de validação');
  await page.locator('.tile-migrate').click();
  await page.getByRole('button', { name: 'Avançado', exact: true }).click();
  await page.getByLabel('Comando do contêiner').fill('echo pronto');
  const path=page.locator('.react-flow__edge path.react-flow__edge-path');
  const point=await path.evaluate((p:SVGPathElement)=>{
    const q=p.getPointAtLength(p.getTotalLength()*.45).matrixTransform(p.getScreenCTM()!);
    return {x:q.x,y:q.y};
  });
  await page.mouse.click(point.x,point.y);
  await expect(example).toContainText('service_completed_successfully');
  await expect(quick('Aguarda concluir')).toHaveAttribute('aria-pressed', 'true');
  await expect(quick('Aguarda ficar pronto')).toHaveCount(0);
  await quick('Usa').click();
  await expect(example).toContainText('Nenhuma dependência ativa');
  await quick('Aguarda concluir').click();

  await connect('mysql');
  await expect(kind).toHaveValue('uses');
  await expect(quick('Aguarda ficar pronto')).toBeVisible();
  await page.locator('.tile-api').click();
  await page.getByRole('button', { name: 'YAML', exact: true }).click();
  await expect(page.locator('.yaml-snippet')).toContainText('MYSQL_PWD: ${MYSQL_ROOT_PASSWORD:?');

  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByText('Nenhum erro ou aviso', { exact: false })).toBeVisible();
});
