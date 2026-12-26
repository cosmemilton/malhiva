import {test,expect} from '@playwright/test';

test('language picker shows ten icons and updates the recipe with mouse and keyboard', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/');
  await page.getByRole('button',{name:'Adicionar API',exact:true}).click();
  await page.getByRole('button',{name:'Configurar origem do contêiner'}).click();
  const dialog=page.getByRole('dialog',{name:'Preparar meu código'});
  await dialog.getByRole('button',{name:/Só tenho o código/}).click();
  await dialog.getByRole('button',{name:'Continuar',exact:true}).click();
  const select=dialog.getByLabel('Linguagem ou tipo de projeto');
  await expect(select).toHaveValue('python');
  await expect(select.locator('option img')).toHaveCount(10);
  await expect.poll(()=>select.locator('option img').evaluateAll(imgs=>imgs.every(img=>(img as HTMLImageElement).complete&&(img as HTMLImageElement).naturalWidth>0))).toBe(true);
  const root=process.env.MALHIVA_LANGUAGE_SCREENSHOTS;
  const snap=async(name:string)=>{if(root){const box=await dialog.boundingBox(); if(box)await page.screenshot({path:root+'/'+name+'.png',clip:box});}};
  await select.click();
  await expect(select).toHaveCSS('appearance','base-select');
  expect(await select.evaluate(el=>el.matches(':open'))).toBe(true);
  await snap('Malhiva-Linguagens-Claro');
  await page.getByRole('option',{name:'PHP',exact:true}).click();
  await expect(select).toHaveValue('php');
  await expect(dialog.getByLabel('Framework')).toHaveValue('Laravel / Apache');
  await select.focus();
  await page.keyboard.press('Space');
  expect(await select.evaluate(el=>el.matches(':open'))).toBe(true);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(select).toHaveValue('python');
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  await select.click();
  await snap('Malhiva-Linguagens-Escuro');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  for(const id of ['node','static','php','java','dotnet','go','ruby','rust','kotlin','python']){
    await select.selectOption(id);
    await expect(select).toHaveValue(id);
    await expect(select.locator('button img')).toHaveAttribute('src',new RegExp('/'+id+'\\.svg$'));
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
