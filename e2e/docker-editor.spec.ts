import { test,expect,type Locator } from '@playwright/test';
import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';

async function field(group:Locator,name:string,type:string,value?:string){
 const rows=group.locator(':scope > .docker-field');
 const next=rows.last();
 await group.locator(':scope > .docker-add-field > button').click();
 if(name)await next.locator(':scope > .docker-field-row').getByLabel('Nome do campo').fill(name);
 if(type!=='text')await next.locator(':scope > .docker-field-row').getByLabel('Tipo do campo').selectOption(type);
 if(value!==undefined){
  const input=next.locator(':scope > textarea, :scope > input').first();
  await input.fill(value);
 }
 return next.locator(':scope > details.docker-nested > .docker-fields');
}
test('monta Compose, Dockerfile multistage e dockerignore só pelos controles',async({page})=>{
 test.slow(); // Multi-file workbench flow performs dozens of UI actions.
 await page.goto('/');
 async function open(){await page.getByRole('button',{name:'Projeto',exact:true}).click();await page.getByRole('button',{name:'Editor Docker',exact:true}).click();}
 await open();
 const editor=page.getByRole('dialog',{name:'Editor Docker'});
 await editor.getByRole('button',{name:'+ Compose',exact:true}).click();
 const root=editor.locator('.docker-file-editor > .docker-fields');
 await root.locator(':scope > .docker-add-field > select').selectOption('services');
 const services=root.locator(':scope > .docker-field > .docker-nested > .docker-fields');
 const db=await field(services,'db','map');
 await field(db,'image','text','postgres:17-alpine');
 const health=await field(db,'healthcheck','map');
 const probe=await field(health,'test','list');
 await field(probe,'','text','CMD');
 await field(probe,'','text','pg_isready');
 const api=await field(services,'api','map');
 const build=await field(api,'build','map');
 await field(build,'context','text','.');
 await field(build,'dockerfile','text','docker/app.Dockerfile');
 const deps=await field(api,'depends_on','map');
 const dependency=await field(deps,'db','map');
 await field(dependency,'condition','text','service_healthy');
 const deploy=await field(api,'deploy','map');
 await field(deploy,'replicas','number','2');
 const profiles=await field(api,'profiles','list');
 await field(profiles,'','text','dev');
 await editor.getByRole('button',{name:'Prévia do arquivo'}).click();
 const preview=editor.getByLabel('Conteúdo gerado');
 const config=parse(await preview.innerText());
 expect(config).toEqual({services:{db:{image:'postgres:17-alpine',healthcheck:{test:['CMD','pg_isready']}},api:{build:{context:'.',dockerfile:'docker/app.Dockerfile'},depends_on:{db:{condition:'service_healthy'}},deploy:{replicas:2},profiles:['dev']}}});
 await expect(editor.getByRole('region',{name:'Mapa de serviços'})).toContainText('Depende de: db');
 await editor.getByRole('button',{name:'+ Dockerfile',exact:true}).click();
 await editor.getByLabel('Caminho do arquivo').fill('docker/app.Dockerfile');
 for(const [instruction,args] of [['FROM','node:22-alpine AS build'],['RUN','node --version'],['FROM','node:22-alpine'],['COPY','--from=build /usr/local/bin/node /bin/node'],['CMD','["node","index.js"]']]){
  await editor.getByRole('button',{name:'Adicionar instrução'}).click();
  const row=editor.locator('.docker-line').last();
  await row.getByLabel('Instrução').selectOption(instruction);
  await row.getByLabel('Argumentos').fill(args);
 }
 await editor.getByRole('button',{name:'Prévia do arquivo'}).click();
 await expect(preview).toContainText('COPY --from=build /usr/local/bin/node /bin/node');
 await editor.getByRole('button',{name:'+ .dockerignore',exact:true}).click();
 for(const item of ['node_modules','.env','!examples/.env']){
  await editor.getByRole('button',{name:'Adicionar regra'}).click();
  await editor.getByLabel('Regra de exclusão').last().fill(item);
 }
 await editor.getByRole('button',{name:'Prévia do arquivo'}).click();
 expect(await preview.textContent()).toBe('node_modules\n.env\n!examples/.env\n');
 const download=page.waitForEvent('download');
 await editor.getByRole('button',{name:'Baixar todos em ZIP'}).click();
 const zip=await download;
 expect(zip.suggestedFilename()).toBe('arquivos-docker.zip');
 const bytes=await readFile((await zip.path())!);
 const saved=new Map<string,string>();
 for(let i=0;bytes.readUInt32LE(i)===0x04034b50;){
  const size=bytes.readUInt32LE(i+18), length=bytes.readUInt16LE(i+26);
  const name=bytes.toString('utf8',i+30,i+30+length);
  const start=i+30+length;
  saved.set(name,bytes.toString('utf8',start,start+size));i=start+size;
 }
 expect([...saved.keys()]).toEqual(['compose.yaml','docker/app.Dockerfile','.dockerignore']);
 expect(saved.get('.dockerignore')).toBe('node_modules\n.env\n!examples/.env\n');
 await page.reload();
 await open();
 await expect(editor.getByRole('button',{name:'docker/app.Dockerfile',exact:true})).toBeVisible();
 await expect(editor.getByRole('region',{name:'Mapa de serviços'})).toContainText('api');
 await editor.getByRole('button',{name:'Fechar',exact:true}).click();
 const projectMenu=page.getByRole('button',{name:'Projeto',exact:true});
 await projectMenu.click();
 const pendingFile=page.waitForEvent('download');
 await page.getByRole('button',{name:'Salvar projeto',exact:true}).click();
 const savedProject=(await pendingFile).path();
 await projectMenu.click();
 await page.getByRole('button',{name:'Novo projeto',exact:true}).click();
 await page.getByLabel('Arquivo de projeto').setInputFiles((await savedProject)!);
 await open();
 await expect(editor.getByRole('button',{name:'docker/app.Dockerfile',exact:true})).toBeVisible();
 await expect(editor.getByRole('button',{name:'.dockerignore',exact:true})).toBeVisible();
});
