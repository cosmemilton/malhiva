import {test,expect} from '@playwright/test';
import {demo} from '../src/domain/model';

test('regressão: arrastar várias alças na ligação Worker/Postgres sem pontas soltas',async({page})=>{
 await page.setViewportSize({width:1600,height:900});
 await page.goto('/');
 const edge=page.locator('.react-flow__edge[data-id="worker-postgres"]');
 const path=edge.locator('path.react-flow__edge-path');
 const select=async()=>{
  const pt=await path.evaluate((p:SVGPathElement)=>{const point=p.getPointAtLength(p.getTotalLength()*.45).matrixTransform(p.getScreenCTM()!);return {x:point.x,y:point.y};});
  await page.mouse.click(pt.x,pt.y);
  await expect(page.getByRole('heading',{name:'Configurar conexão'})).toBeVisible();
 };
 const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('infracanvas-v1')!));
 const drag=async(orientation:string,delta:number)=>{
  const handle=page.locator('.route-segment-handle.'+orientation+'[data-edge-id="worker-postgres"]').first();
  const b=await handle.boundingBox();if(!b)throw new Error('Alça não encontrada');
  const x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+(orientation==='vertical'?delta:0),y+(orientation==='horizontal'?delta:0),{steps:15});
  await page.mouse.up();
 };
 await select();await drag('horizontal',-90);
 await expect.poll(async()=> (await snapshot()).links.find((l:{id:string})=>l.id==='worker-postgres').waypoints?.length??0).toBeGreaterThan(0);
 const initial=await path.getAttribute('d');
 // Attempt to pull the vertical segment backwards through the source stub.
 await drag('vertical',-95);
 // It may advance slightly to the last valid position, but must never leave reversed fragments.
 const {isSimpleOrthogonal,planProjectRoutes}=await import('../src/domain/edgeRouting');
 let p=await snapshot();expect(isSimpleOrthogonal(planProjectRoutes(p).routes.get('worker-postgres')!.points)).toBe(true);
 await drag('vertical',40);
 await drag('horizontal',32);
 p=await snapshot();expect(isSimpleOrthogonal(planProjectRoutes(p).routes.get('worker-postgres')!.points)).toBe(true);
 const changed=await path.getAttribute('d');expect(changed).not.toBe(initial);
 await page.reload();
 await expect(path).toHaveAttribute('d',changed!);
 await select();
 await page.getByRole('button',{name:'Opções da conexão'}).click();
 await page.getByRole('button',{name:'Restaurar traçado automático'}).click();
 await expect.poll(async()=> (await snapshot()).links.find((l:{id:string})=>l.id==='worker-postgres').waypoints?.length??0).toBe(0);
});

test('rascunho v0.1.8 com retorno antigo abre com rota corrigida',async({page})=>{
 const p=demo();p.links.find(l=>l.id==='worker-postgres')!.waypoints=[{x:635,y:541.5},{x:635,y:426.5},{x:563,y:426.5},{x:783,y:426.5},{x:783,y:541.5}];
 await page.addInitScript(value=>localStorage.setItem('infracanvas-v1',JSON.stringify(value)),p);
 await page.setViewportSize({width:1600,height:900});
 await page.goto('/');
 const path=page.locator('.react-flow__edge[data-id="worker-postgres"] path.react-flow__edge-path');
 await expect(path).toBeAttached();
 expect(await path.getAttribute('d')).not.toContain('563');
 await page.reload();
 expect(await path.getAttribute('d')).not.toContain('563');
});
