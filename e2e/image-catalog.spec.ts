import { demo } from '../src/domain/model';
import { test, expect } from '@playwright/test';
import { parse } from 'yaml';

test('busca offline pelo card, escolhe imagem e variante em dois passos',async({page,context})=>{
 await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/');
 await page.getByRole('button',{name:'Buscar imagem no card api',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'Busca de imagens'});
 const image=page.getByLabel('Imagem e versão',{exact:true});
 await expect(picker.locator('[aria-current=step]')).toContainText('Escolher imagem');
 await picker.getByRole('searchbox').fill('php');
 await picker.getByRole('button',{name:/^PHP/}).click();
 await expect(picker.locator('[aria-current=step]')).toContainText('Escolher versão');
 await expect(image).toHaveValue('node:24-alpine');
 await expect(picker.getByRole('button',{name:'Usar imagem'})).toBeDisabled();
 await picker.getByRole('radio',{name:/^8\.4-fpm/}).check();
 await expect(picker).toContainText('FastCGI');
 await expect(picker.getByRole('link')).toHaveAttribute('href','https://hub.docker.com/_/php?tab=tags');
 await picker.getByRole('button',{name:'Voltar'}).click();
 await picker.getByRole('searchbox').fill('Python');
 await picker.getByRole('button',{name:/^Python/}).click();
 await picker.getByRole('radio',{name:/^3\.12-slim/}).check();
 await picker.getByRole('button',{name:'Usar imagem'}).click();
 await expect(picker).toHaveCount(0);
 await expect(image).toHaveValue('python:3.12-slim');
 await expect(page.locator('.react-flow__node[data-id="api"]')).toContainText('Python');
 await page.getByRole('button',{name:'Projeto',exact:true}).click();
 await page.getByRole('button',{name:'Exportar',exact:true}).click();
 await page.getByRole('tab',{name:'Arquivos',exact:true}).click();
 const compose=parse(await page.locator('.sheet pre').innerText());
 expect(compose.services.api.image).toBe('python:3.12-slim');
 expect(compose.services.api.command).toEqual(['sh','-ec',expect.stringContaining('node -e')]);
 await page.reload();
 await expect(image).toHaveValue('python:3.12-slim');
});

test('catálogo preserva edição manual e não oferece bases incompatíveis no build Node',async({page})=>{
 await page.goto('/');
 const search=page.getByRole('button',{name:'Buscar imagem',exact:true});
 const picker=page.getByRole('dialog',{name:'Busca de imagens'});
 const image=page.getByLabel('Imagem e versão',{exact:true});
 await image.fill('ghcr.io/exemplo/minha-api:1.2');
 await search.click();
 await picker.getByRole('searchbox').fill('inexistente');
 await expect(picker.getByRole('status')).toContainText('Nenhuma');
 await picker.getByRole('searchbox').press('Escape');
 await expect(picker).toHaveCount(0);
 await expect(image).toHaveValue('ghcr.io/exemplo/minha-api:1.2');
 const project=demo();const api=project.services.find(s=>s.id==='api')!;api.mode='build';api.image='ghcr.io/exemplo/minha-api:1.2';
 await page.evaluate(p=>localStorage.setItem('infracanvas-v1',JSON.stringify(p)),project);
 await page.reload();
 await search.click();
 await expect(picker.getByRole('button',{name:/^Node\.js/})).toBeVisible();
 await expect(picker.getByRole('button',{name:/^PHP/})).toHaveCount(0);
 await picker.getByRole('button',{name:/^Node\.js/}).click();
 await picker.getByRole('radio',{name:/^22-alpine/}).check();
 await picker.getByRole('button',{name:'Usar imagem'}).click();
 await expect(page.getByLabel('Imagem base e versão',{exact:true})).toHaveValue('node:22-alpine');
});


test('modal centralizado com ícones offline, versões do RabbitMQ e cópia',async({page})=>{
 await page.setViewportSize({width:1672,height:941});
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async(value:string)=>{document.documentElement.dataset.copied=value;}}});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Buscar imagem no card api',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Busca de imagens'});
 await expect(dialog.getByRole('heading',{name:'Imagem Docker'})).toBeVisible();
 await expect(dialog.locator('.image-catalog-column')).toHaveCount(2);
 await expect(dialog.locator('.image-brand img')).toHaveCount(22);
 await expect.poll(()=>dialog.locator('.image-brand img').evaluateAll(img=>img.every(i=>(i as HTMLImageElement).naturalWidth>0))).toBe(true);
 const first=await dialog.boundingBox();
 expect(Math.abs(first!.x+(first!.width/2)-836)).toBeLessThan(2);
 expect(Math.abs(first!.y+(first!.height/2)-470.5)).toBeLessThan(2);
 await dialog.getByRole('button',{name:/^RabbitMQ/}).click();
 await expect(dialog.getByRole('radio',{name:/^4-alpine/})).toBeVisible();
 await dialog.getByRole('radio',{name:/^4-management-alpine/}).check();
 await expect(dialog.locator('.image-reference-box')).toContainText('rabbitmq:4-management-alpine');
 await dialog.getByRole('button',{name:'Copiar referência da imagem'}).click();
 await expect(dialog.getByRole('status')).toHaveText('Imagem copiada');
 await expect(page.locator('html')).toHaveAttribute('data-copied','rabbitmq:4-management-alpine');
 await page.setViewportSize({width:390,height:844});
 const compact=await dialog.boundingBox();
 expect(compact!.width).toBeLessThan(390);
 await expect(dialog.getByRole('button',{name:'Usar imagem',exact:true})).toBeInViewport();
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(page.getByLabel('Imagem e versão',{exact:true})).toHaveValue('node:24-alpine');
});

test('imagem de registro próprio pode ser escolhida no modal',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Buscar imagem no card api',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Busca de imagens'});
 await dialog.getByRole('searchbox').fill('ghcr.io/exemplo/minha-api:1.2');
 await dialog.getByRole('button',{name:/^Usar imagem informada/}).click();
 await expect(dialog.locator('.image-reference-box')).toContainText('ghcr.io/exemplo/minha-api:1.2');
 await dialog.getByRole('button',{name:'Usar imagem',exact:true}).click();
 await expect(page.getByLabel('Imagem e versão',{exact:true})).toHaveValue('ghcr.io/exemplo/minha-api:1.2');
});
