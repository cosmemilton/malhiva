import { test, expect } from '@playwright/test';
import { demo } from '../src/domain/model';
import { writeProjectFile } from '../src/domain/projectFile';

test('Reabrir exemplo desvincula o arquivo anterior no desktop e cancelar mantém o projeto',async({page})=>{
 const current=demo();current.title='Projeto descartável';
 await page.addInitScript(content=>{
   const saved: unknown[]=[];
   Object.assign(window,{__saved:saved,malhivaDesktop:{
     openProject:async()=>({id:'file-antigo',name:'antigo.malhiva',content}),
     saveProject:async(data:unknown)=>{saved.push(data);return {id:'file-novo',name:'novo.malhiva'};},
     saveExport:async()=>true
   }});
 },writeProjectFile(current));
 await page.goto('/');
 const action=async(label:string)=>{await page.getByRole('button',{name:'Projeto',exact:true}).click();await page.getByRole('button',{name:label,exact:true}).click();};
 const name=page.getByRole('textbox',{name:'Nome do projeto'});
 await action('Abrir projeto');
 await expect(name).toHaveValue('Projeto descartável');
 await name.fill('Rascunho descartável');
 await action('Reabrir exemplo');
 const confirm=page.getByRole('dialog',{name:'Trocar de projeto?'});
 await confirm.getByRole('button',{name:'Cancelar',exact:true}).click();
 await expect(name).toHaveValue('Rascunho descartável');
 await expect(page.locator('.saved')).toHaveAttribute('title','antigo.malhiva');
 await action('Reabrir exemplo');
 await confirm.getByRole('button',{name:'Continuar sem salvar'}).click();
 await expect(name).toHaveValue('Loja Demo');
 await action('Salvar projeto');
 await expect.poll(()=>page.evaluate(()=> (window as unknown as {__saved:{id:string|null}[]}).__saved[0]?.id)).toBeNull();
});
