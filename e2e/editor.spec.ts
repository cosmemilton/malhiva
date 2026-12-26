import { demo } from '../src/domain/model';
import { test, expect, type Page } from '@playwright/test';
async function projectAction(page:Page,name:string){
 await page.getByRole('button',{name:'Projeto',exact:true}).click();
 await page.getByRole('button',{name,exact:true}).click();
 if (name === 'Exportar') await page.getByRole('tab',{name:'Arquivos',exact:true}).click();
}
test('editor: arraste, conexão, persistência e download',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Adicionar Redis',exact:true}).dragTo(page.locator('.react-flow__pane'),{targetPosition:{x:260,y:125}});
 await expect(page.getByRole('heading',{name:'Configurar redis',exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Conexões',exact:true}).click();
 await page.getByRole('button',{name:'Adicionar conexão'}).click();
 await page.getByLabel('Ligar a outro serviço').selectOption('postgres');
 await expect(page.getByRole('heading',{name:'Configurar conexão'})).toBeVisible();
 await page.getByLabel('Tipo de conexão',{exact:true}).selectOption('healthy');
 await expect(page.locator('.link-example')).toContainText('service_healthy');
 await expect(page.locator('.link-example')).toContainText('Nenhuma regra de acesso criada');
 await page.reload();
 await expect(page.locator('.tile').filter({hasText:'Redis'})).toHaveCount(1);
 await page.getByRole('button',{name:'Validar'}).click();
 await expect(page.getByText('Nenhum erro ou aviso',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Fechar',exact:true}).click();
 await projectAction(page,'Exportar');
 await expect(page.locator('.sheet pre')).toContainText('service_completed_successfully');
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Baixar compose.yaml'}).click();
 expect((await pending).suggestedFilename()).toBe('compose.yaml');
});
test('MongoDB: versão sugerida, tag personalizada e configuração persistente',async({page})=>{
 await page.goto('/');
 await page.getByLabel('Buscar bloco').fill('MongoDB');
 await page.getByRole('button',{name:'Adicionar MongoDB'}).click();
 await page.getByLabel('Selecionar versão').selectOption('mongo:7.0');
 await expect(page.getByLabel('Imagem e versão',{exact:true})).toHaveValue('mongo:7.0');
 await page.getByLabel('Imagem e versão',{exact:true}).fill('mongo:8.0-jammy');
 await page.getByRole('button',{name:'YAML',exact:true}).click();
 await expect(page.locator('.yaml-snippet')).toContainText('mongo:8.0-jammy');
 await expect(page.locator('.yaml-snippet')).toContainText('mongo-dados:/data/db');
 await expect(page.locator('.yaml-snippet')).toContainText('MONGO_INITDB_ROOT_PASSWORD');
 await expect(page.locator('.yaml-snippet')).not.toContainText('ports:');
});
test('imagem base Node segue a versão escolhida',async({page})=>{
 const project=demo();project.services.find(s=>s.id==='api')!.mode='build';
 await page.addInitScript(p=>localStorage.setItem('infracanvas-v1',JSON.stringify(p)),project);
 await page.goto('/');
 await page.getByLabel('Selecionar versão').selectOption('node:22-alpine');
 await projectAction(page,'Exportar');
 await page.getByLabel('Arquivo para visualizar').selectOption('./Dockerfile');
 await expect(page.locator('.sheet pre')).toContainText('FROM node:22-alpine');
});

test('reposiciona as pontas e preserva conexao e Compose',async({page})=>{
 await page.setViewportSize({width:1752,height:898});await page.goto('/');
 await projectAction(page,'Exportar');
 const before=await page.locator('.sheet pre').innerText();await page.getByRole('button',{name:'Fechar',exact:true}).click();
 const edge=page.locator('.react-flow__edge[data-id="worker-postgres"]');
 const path=edge.locator('path.react-flow__edge-interaction');
 const mid=await path.evaluate((p:SVGPathElement)=>{const c=p.getPointAtLength(p.getTotalLength()*.33).matrixTransform(p.getScreenCTM()!);return {x:c.x,y:c.y};});
 await page.mouse.click(mid.x,mid.y);
 const target=page.getByLabel('Ponta de destino',{exact:true}),source=page.getByLabel('Ponta de origem',{exact:true});
 const start=await edge.locator('.react-flow__edgeupdater-target').boundingBox();
 const end=await page.locator('.react-flow__node[data-id="postgres"] [data-handleid="target-right"]').boundingBox();
 if(!start||!end)throw new Error('Ponta ou borda nao renderizada');
 await page.mouse.move(start.x+start.width/2,start.y+start.height/2);await page.mouse.down();
 await page.mouse.move(end.x+end.width/2,end.y+end.height/2,{steps:22});await page.mouse.up();
 await expect(target).toHaveValue('right');
 for(const side of ['right','top','bottom','left'])await target.selectOption(side);
 await source.selectOption('bottom');await target.selectOption('top');
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('infracanvas-v1')!).links.find((l:{id:string})=>l.id==='worker-postgres'));
 await expect.poll(saved).toMatchObject({from:'worker',to:'postgres',kind:'uses',sourceSide:'bottom',targetSide:'top'});
 await projectAction(page,'Exportar');expect(await page.locator('.sheet pre').innerText()).toBe(before);
 await page.reload();await expect.poll(saved).toMatchObject({sourceSide:'bottom',targetSide:'top'});
});

test("Kubernetes is a static coming-soon label; Compose remains active", async ({page})=>{
  await page.goto("/");
  const formats=page.locator(".switch");
  const upcoming=formats.locator(".upcoming");
  await expect(upcoming).toHaveText("Kubernetes Em breve");
  await expect(formats.locator("button, a, [role=button], [tabindex]")).toHaveCount(0);
  await upcoming.click();
  await expect(formats.locator(".active")).toHaveText("Compose");
  await projectAction(page,'Exportar');
  await expect(page.locator(".sheet pre")).toBeVisible();
});
test('proxy panel converts Uses into a route and exports automatic Caddy HTTPS',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>{
  const p=JSON.parse(localStorage.getItem('infracanvas-v1')!);
  p.links.find((l:{id:string})=>l.id==='route').kind='uses';
  localStorage.setItem('infracanvas-v1',JSON.stringify(p));
 });
 await page.reload();
 await page.locator('.react-flow__node[data-id="caddy"]').click();
 await page.getByRole('button',{name:'Proxy e HTTPS',exact:true}).click();
 await page.getByLabel('Destino HTTP').selectOption('api');
 await page.getByLabel('Modo de certificado').selectOption('automatic');
 await page.getByLabel('Domínio').fill('app.exemplo.com');
 await projectAction(page,'Exportar');
 await expect(page.locator('.sheet pre')).toContainText('reverse_proxy api:3000');
 await expect(page.locator('.sheet pre')).toContainText('app.exemplo.com');
 await expect(page.locator('.sheet pre')).toContainText('caddy-tls-data:/data');
});

test('réplicas aparecem no cartão e no Compose; com porta local, a validação avisa',async({page})=>{
 await page.goto('/');
 const card=page.locator('.react-flow__node[data-id="api"]'), replicas=page.getByLabel('Réplicas',{exact:true});
 await card.click();
 await expect(replicas).toHaveValue('1');
 await expect(card.getByTitle(/réplicas/)).toHaveCount(0);
 await replicas.press('End');
 await replicas.press('Backspace');
 await expect(replicas).toHaveValue('');
 await replicas.press('3');
 await expect(card.getByTitle('3 réplicas')).toHaveText('×3');
 await expect(page.getByRole('button',{name:'Sem pendências'})).toBeVisible();
 await page.getByLabel('Porta local').fill('8000');
 await page.getByRole('button',{name:'Validar',exact:true}).click();
 const checks=page.getByRole('dialog',{name:'Validação',exact:true});
 await expect(checks).toContainText('Aviso: api: só uma réplica consegue usar a porta local 8000');
 await checks.getByRole('button',{name:'Fechar',exact:true}).click();
 await page.getByLabel('Porta local').fill('');
 await expect(page.getByRole('button',{name:'Sem pendências'})).toBeVisible();
 await page.reload();
 await card.click();
 await expect(replicas).toHaveValue('3');
 await projectAction(page,'Exportar');
 await expect(page.locator('.sheet pre')).toContainText('replicas: 3');
 await expect(page.locator('.sheet pre')).toContainText('dynamic a api 3000');
 await page.getByRole('button',{name:'Fechar',exact:true}).click();
 await replicas.fill('');
 await replicas.press('Tab');
 await expect(replicas).toHaveValue('1');
 await expect(card.getByTitle(/réplicas/)).toHaveCount(0);
 for(const id of ['postgres','migracao','caddy']){
  await page.locator(`.react-flow__node[data-id="${id}"]`).click();
  await expect(page.getByLabel('Nome do serviço')).toHaveValue(id);
  await expect(replicas).toHaveCount(0);
 }
});
test('o aviso abre o cartão com problema, mesmo com o nome vazio',async({page})=>{
 await page.goto('/');
 const node=(id:string)=>page.locator(`.react-flow__node[data-id="${id}"]`), name=page.getByLabel('Nome do serviço');
 const open=async(button:string)=>{
  await page.getByRole('button',{name:'Validar',exact:true}).click();
  await page.getByRole('dialog',{name:'Validação',exact:true}).getByRole('button',{name:button,exact:true}).click();
 };
 await node('postgres').click();
 await name.fill('');
 await node('worker').click();
 await page.getByLabel('Rede',{exact:true}).fill('rede ruim');
 await node('api').click();
 await expect(name).toHaveValue('api');
 await open('Abrir worker');
 await expect(name).toHaveValue('worker');
 await open('Abrir serviço');
 await expect(name).toHaveValue('');
});
test('Wine block can join a proxy and exports the chosen executable',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Adicionar Aplicação Windows (Wine)',exact:true}).click();
 await page.getByLabel('Executável relativo a bin/').fill('Api Pascal.exe');
 await page.getByLabel('Porta interna',{exact:true}).fill('9000');
 await page.getByLabel('Argumentos (um por linha)').fill('--porta\n9000');
 await page.getByLabel('Tela virtual (Xvfb)').check();
 await page.locator('.react-flow__node[data-id="caddy"]').click();
 await page.getByRole('button',{name:'Proxy e HTTPS',exact:true}).click();
 await page.getByLabel('Destino HTTP').selectOption('wine');
 await projectAction(page,'Exportar');
 await expect(page.locator('.sheet pre')).toContainText('reverse_proxy wine:9000');
 await page.getByLabel('Arquivo para visualizar').selectOption('wine/wine/Dockerfile.wine.wine');
 await expect(page.locator('.sheet pre')).toContainText('ENTRYPOINT ["xvfb-run","-a","wine","./Api Pascal.exe","--porta","9000"]');
});

test("Wine catalog label fits and leaves the plus visible at desktop breakpoints",async({page})=>{
 await page.goto("/");
 const row=page.getByRole("button",{name:"Adicionar Aplicação Windows (Wine)",exact:true});
 for(const width of [1024,1280,1440]){
  await page.setViewportSize({width,height:900});
  await expect(row).toHaveAttribute("title","Aplicação Windows (Wine)");
  await expect(row.locator(".catalog-label")).toHaveText("Windows");
  const fits=await row.evaluate(el=>{
   const label=el.querySelector(".catalog-label")!, plus=el.querySelector("b")!;
   const a=label.getBoundingClientRect(), b=plus.getBoundingClientRect();
   return label.scrollWidth<=label.clientWidth && a.right<=b.left && b.right<=el.getBoundingClientRect().right;
  });
  expect(fits).toBe(true);
 }
});

test("Inspector heading shows the whole service name above its type",async({page})=>{
 await page.setViewportSize({width:1536,height:800});
 await page.goto("/");
 for(const [block,name,type] of [
  ["Aplicação Windows (Wine)","api-pagamentos","Windows"],
  ["Tarefa agendada","limpeza-geral","Tarefa agendada"],
  ["PostgreSQL","banco-clientes","PostgreSQL"],
 ]){
  await page.getByRole("button",{name:"Adicionar "+block,exact:true}).click();
  await page.getByLabel("Nome do serviço").fill(name);
  await expect(page.getByRole("heading",{name:"Configurar "+name,exact:true})).toBeVisible();
  const title=page.locator(".inspector-title");
  await expect(title.locator("b")).toHaveText(type);
  const fits=(selector:string)=>title.locator(selector).evaluate(text=>text.scrollWidth<=text.clientWidth);
  expect(await fits("h2 span")).toBe(true);
  await page.setViewportSize({width:1280,height:800});
  expect(await fits("b")).toBe(true);
  await page.setViewportSize({width:1536,height:800});
 }
});

test("Windows exports custom folders, an INI and external credentials",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Adicionar Aplicação Windows (Wine)",exact:true}).click();
 await page.getByLabel("Origem Windows").selectOption("image");
 await page.getByLabel("Imagem Wine pronta").fill("example/app:demo");
 await page.getByLabel("Porta interna",{exact:true}).fill("9000");
 await page.getByRole("button",{name:/Volumes e arquivos/}).click();
 await page.getByText("Como preencher os caminhos?",{exact:true}).click();
 await expect(page.locator(".runtime-path-help")).toContainText("C:\\MinhaDemo\\config\\app.ini");
 await page.getByText("Como preencher os caminhos?",{exact:true}).click();
 await page.getByRole("button",{name:"+ Pasta",exact:true}).click();
 await page.getByLabel("Origem 1",{exact:true}).fill("./meus-dados");
 await page.getByLabel("Destino 1",{exact:true}).fill("/data");
 await page.getByLabel("Somente leitura",{exact:true}).first().uncheck();
 await page.getByRole("button",{name:"+ Arquivo",exact:true}).click();
 await page.getByLabel("Origem 2",{exact:true}).fill("./config/app.ini");
 await page.getByLabel("Destino 2",{exact:true}).fill("/app/config.ini");
 await expect(page.getByLabel("Somente leitura",{exact:true}).nth(1)).toBeChecked();
 await page.getByRole("button",{name:"+ Arquivo secreto",exact:true}).click();
 await page.getByLabel("Origem 3",{exact:true}).fill("./segredos/demo.ini");
 await page.getByLabel("Destino 3",{exact:true}).fill("/run/secrets/demo.ini");
 await page.getByRole("button",{name:/Variáveis e segredos/}).click();
 await page.getByRole("button",{name:"+ Valor comum",exact:true}).click();
 await page.getByLabel("Nome da variável 1",{exact:true}).fill("DATABASE_URL");
 await expect(page.getByLabel("Tipo de variável 1",{exact:true})).toHaveValue("reference");
 await page.getByLabel("Referência 1",{exact:true}).fill("DEMO_DATABASE_URL");
 await projectAction(page,'Exportar');
 const output=page.locator(".sheet pre");
 await expect(output).toContainText("source: ./meus-dados");
 await expect(output).toContainText("source: ./config/app.ini");
 await expect(output).toContainText("target: /app/config.ini");
 await expect(output).toContainText("read_only: true");
 await expect(output).toContainText("target: /run/secrets/demo.ini");
 await expect(output).toContainText("DATABASE_URL: $"+"{DEMO_DATABASE_URL:?defina DEMO_DATABASE_URL}");
 await page.getByLabel("Arquivo para visualizar").selectOption(".env.example");
 await expect(output).toContainText("DEMO_DATABASE_URL=");
});
test("right panel collapses independently and retains the current selection",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto("/");
 await page.getByRole("button",{name:"Avançado",exact:true}).click();
 const before=(await page.locator(".diagram").boundingBox())!.width;
 await page.getByRole("button",{name:"Recolher painel direito",exact:true}).click();
 const expand=page.getByRole("button",{name:"Expandir painel direito",exact:true});
 await expect(expand).toHaveAttribute("aria-expanded","false");
 await expect(page.getByLabel("Comando do healthcheck")).toBeHidden();
 expect((await page.locator(".diagram").boundingBox())!.width).toBeGreaterThan(before+200);
 await page.getByRole("button",{name:"Recolher catálogo",exact:true}).click();
 await expect(page.locator(".shell")).toHaveClass(/catalog-collapsed/);
 await expect(expand).toBeVisible();
 await expand.press("Enter");
 await expect(page.getByRole("heading",{name:"Configurar api",exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Avançado",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(page.getByRole("button",{name:"Expandir catálogo",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Recolher painel direito",exact:true}).click();
 await page.locator('.react-flow__node[data-id="caddy"]').click();
 await expect(expand).toBeVisible();
 await expand.click();
 await expect(page.getByRole("heading",{name:"Configurar caddy",exact:true})).toBeVisible();
});
test("service removal is only in the anchored popup and can be undone",async({page})=>{
 await page.goto("/");
 const options=page.getByRole("button",{name:"Opções do serviço",exact:true});
 const remove=page.getByRole("button",{name:"Remover serviço",exact:true});
 const tabs=page.locator(".inspector-tabs");
 const before=(await tabs.boundingBox())!.y;
 await expect(remove).toBeHidden();
 await options.click();
 await expect(remove).toBeVisible();
 expect((await tabs.boundingBox())!.y).toBe(before);
 await options.press("Escape");
 await expect(remove).toBeHidden();
 await expect(options).toBeFocused();
 await options.click();
 await page.getByRole("heading",{name:"Configurar api",exact:true}).click();
 await expect(remove).toBeHidden();
 await page.getByRole("button",{name:"Avançado",exact:true}).click();
 await expect(remove).toBeHidden();
 await options.click();
 await remove.click();
 await expect(page.locator('.react-flow__node[data-id="api"]')).toHaveCount(0);
 await page.getByRole("button",{name:"Desfazer",exact:true}).click();
 await expect(page.locator('.react-flow__node[data-id="api"]')).toHaveCount(1);
});
test("Space pans temporarily without moving cards and returns to the selected tool",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto("/");
 const hand=page.getByRole("button",{name:"Mover tela",exact:true});
 const select=page.getByRole("button",{name:"Selecionar",exact:true});
 const viewport=page.locator(".react-flow__viewport");
 const card=page.locator('.react-flow__node[data-id="api"]');
 const position=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('infracanvas-v1')!).services.find((s:{id:string})=>s.id==='api'));
 const initial=await position();
 await card.focus();
 const view=await viewport.evaluate(el=>getComputedStyle(el).transform);
 await page.keyboard.down("Space");
 await expect(hand).toHaveAttribute("aria-pressed","true");
 const box=(await card.boundingBox())!;
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x+box.width/2+75,box.y+box.height/2+40,{steps:10});await page.mouse.up();
 expect(await viewport.evaluate(el=>getComputedStyle(el).transform)).not.toBe(view);
 expect(await position()).toMatchObject({x:initial.x,y:initial.y});
 await page.keyboard.up("Space");
 await expect(select).toHaveAttribute("aria-pressed","true");
 await page.keyboard.press("h");
 await page.keyboard.down("Space");await page.keyboard.up("Space");
 await expect(hand).toHaveAttribute("aria-pressed","true");
 await page.keyboard.press("v");
 await page.keyboard.down("Space");
 await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
 await expect(select).toHaveAttribute("aria-pressed","true");
 await page.keyboard.up("Space");
});

test("V and H switch tools; arrows move only the focused card and don't hijack inputs",async({page})=>{
 await page.goto("/");
 const hand=page.getByRole("button",{name:"Mover tela",exact:true});
 const select=page.getByRole("button",{name:"Selecionar",exact:true});
 await expect(hand).toHaveAttribute("title",/H.*Espaço/);
 await expect(select).toHaveAttribute("title","Selecionar (V)");
 await page.keyboard.press("h");
 await expect(hand).toHaveAttribute("aria-pressed","true");
 await page.keyboard.press("v");
 await expect(select).toHaveAttribute("aria-pressed","true");
 const card=page.locator('.react-flow__node[data-id="postgres"]');
 const position=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('infracanvas-v1')!).services.find((s:{id:string})=>s.id==='postgres'));
 const initial=await position();
 await card.focus();
 await page.keyboard.press("ArrowRight");
 await expect.poll(position).toMatchObject({x:initial.x+4,y:initial.y});
 await page.keyboard.press("ArrowDown");
 await expect.poll(position).toMatchObject({x:initial.x+4,y:initial.y+4});
 await page.keyboard.press("Control+z");
 await expect.poll(position).toMatchObject({x:initial.x+4,y:initial.y});
 const search=page.getByLabel("Buscar bloco");
 await search.focus();
 await page.keyboard.type("h v");
 await page.keyboard.press("ArrowLeft");
 await expect(search).toHaveValue("h v");
 await expect(select).toHaveAttribute("aria-pressed","true");
 expect(await position()).toMatchObject({x:initial.x+4,y:initial.y});
});
test("appearance follows the system initially and changes colors without remounting the editor",async({page})=>{
 await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
 await page.setViewportSize({width:1366,height:768});
 await page.goto("/");
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 await page.getByRole("button",{name:"Avançado",exact:true}).click();
 await page.getByLabel("Comando do healthcheck").fill("wget -qO- http://127.0.0.1:3000/health");
 await page.getByRole("button",{name:"Aumentar zoom",exact:true}).click();
 await page.getByRole("button",{name:"Recolher catálogo",exact:true}).click();
 await expect(page.getByRole("button",{name:"Expandir catálogo",exact:true})).toBeVisible();
 // Let the responsive grid pass through its ResizeObserver before measuring.
 await page.waitForTimeout(250);
 const geometry=()=>page.evaluate(()=>{
  const selectors=[".top",".catalog",".diagram",".inspector",".footer",".layers",".overview",".tile",".edge-label"];
  return selectors.flatMap(s=>Array.from(document.querySelectorAll(s)).map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
 });
 const before=await geometry();
 const viewport=await page.locator(".react-flow__viewport").getAttribute("style");
 const project=await page.evaluate(()=>localStorage.getItem("infracanvas-v1"));
 const oldInk=await page.locator("html").evaluate(e=>getComputedStyle(e).color);
 await projectAction(page,'Exportar');
 const yaml=await page.locator(".sheet pre").innerText();
 await page.getByRole("dialog").getByRole("button",{name:"Fechar",exact:true}).click();
 await page.getByRole("button",{name:"Opções do projeto",exact:true}).click();
 await page.getByRole("button",{name:"Claro",exact:true}).click();
 await expect(page.locator("html")).toHaveAttribute("data-theme","light");
 const after=await geometry();
 expect(after).toHaveLength(before.length);
 expect(Math.max(...before.flatMap((r,i)=>r.map((number,j)=>Math.abs(number-after[i][j]))))).toBeLessThanOrEqual(1);
 expect(await page.locator("html").evaluate(e=>getComputedStyle(e).color)).not.toBe(oldInk);
 expect(await page.locator(".react-flow__viewport").getAttribute("style")).toBe(viewport);
 expect(await page.evaluate(()=>localStorage.getItem("infracanvas-v1"))).toBe(project);
 await expect(page.getByRole("button",{name:"Avançado",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(page.getByRole("heading",{name:"Configurar api",exact:true})).toBeVisible();
 await projectAction(page,'Exportar');
 expect(await page.locator(".sheet pre").innerText()).toBe(yaml);
 await page.reload();
 await expect(page.locator("html")).toHaveAttribute("data-theme","light");
 await page.setViewportSize({width:1920,height:1080});
 await page.getByRole("button",{name:"Opções do projeto",exact:true}).click();
 await page.getByRole("button",{name:"Escuro",exact:true}).click();
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 await expect(page.locator(".diagram")).toBeVisible();
});

test("Tarefa agendada offers presets, editable cron and timezone; migration is a one-off task",async({page})=>{
 await page.goto("/");
 await expect(page.getByRole("button",{name:"Adicionar Tarefa pontual",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Adicionar Tarefa agendada",exact:true}).click();
 await expect(page.getByLabel("Porta interna",{exact:true})).toHaveCount(0);
 await page.getByRole("button",{name:"Horário e comando",exact:true}).click();
 await page.getByLabel("Frequência",{exact:true}).selectOption("0 2 * * *");
 await expect(page.getByLabel("Expressão cron",{exact:true})).toHaveValue("0 2 * * *");
 await page.getByLabel("Fuso horário",{exact:true}).fill("America/Recife");
 await page.getByLabel("Comando agendado",{exact:true}).fill("echo tarefa");
 await projectAction(page,'Exportar');
 const yaml=page.locator(".sheet pre");
 await expect(yaml).toContainText("CRON_TZ=America/Recife");
 await expect(yaml).toContainText("0 2 * * * exec /bin/sh -ec");
 await expect(yaml).toContainText("supercronic-linux");
 await expect(yaml).toContainText("service_completed_successfully");
});
test("header actions are compact and validation remains accessible with an icon only",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto("/");
 const validate=page.getByRole("button",{name:"Validar",exact:true});
 const exportButton=page.getByRole("button",{name:"Projeto",exact:true});
 await expect(validate).toHaveText("");
 await expect(validate).toHaveAttribute("title","Validar projeto");
 const val=await validate.boundingBox(),exp=await exportButton.boundingBox();
 expect(val).toMatchObject({width:34,height:34});
 expect(exp!.width).toBeLessThan(110);
 await validate.press("Enter");
 const dialog=page.getByRole("dialog");
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"Validação Compose"})).toBeVisible();
 await dialog.getByRole("button",{name:"Fechar",exact:true}).click();
 await projectAction(page,'Exportar');
 await expect(dialog.getByRole("heading",{name:"Arquivos gerados"})).toBeVisible();
});


test('Projeto: salva A, começa B e reabre A com posições, configurações e conexões',async({page})=>{
 await page.goto('/');
 await expect(page).toHaveTitle('Malhiva');
 await expect(page.locator('.brand')).toHaveText('Malhiva');
 await page.getByRole('textbox',{name:'Nome do projeto'}).fill('Projeto A');
 await page.getByRole('button',{name:'Adicionar MongoDB'}).click();
 await page.getByLabel('Selecionar versão').selectOption('mongo:7.0');
 await page.locator('.react-flow__node[data-id="mongo"]').focus();
 await page.keyboard.press('ArrowRight');
 const draft=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('infracanvas-v1')!));
 const before=await draft();
 const downloaded=page.waitForEvent('download');
 await projectAction(page,'Salvar projeto');
 const a=await downloaded, aPath=(await a.path())!;
 expect(a.suggestedFilename()).toBe('Projeto-A.malhiva');
 await projectAction(page,'Novo projeto');
 await expect(page.getByRole('textbox',{name:'Nome do projeto'})).toHaveValue('Novo projeto');
 await expect(page.locator('.react-flow__node')).toHaveCount(0);
 await page.getByRole('textbox',{name:'Nome do projeto'}).fill('Projeto B');
 await page.getByRole('button',{name:'Adicionar Redis',exact:true}).click();
 const picker=page.waitForEvent('filechooser');
 await projectAction(page,'Abrir projeto');
 await (await picker).setFiles(aPath);
 const prompt=page.getByRole('dialog',{name:'Trocar de projeto?'});
 await expect(prompt).toBeVisible();
 await prompt.getByRole('button',{name:'Cancelar'}).click();
 await expect(page.getByRole('textbox',{name:'Nome do projeto'})).toHaveValue('Projeto B');
 const {readFile}=await import('node:fs/promises');
 await page.locator('input[type="file"]').setInputFiles({name:'Projeto-A.infracanvas',mimeType:'application/json',buffer:await readFile(aPath)});
 const bDownload=page.waitForEvent('download');
 await prompt.getByRole('button',{name:'Salvar e continuar'}).click();
 const b=await bDownload, bPath=(await b.path())!;
 expect(b.suggestedFilename()).toBe('Projeto-B.malhiva');
 await expect(page.getByRole('textbox',{name:'Nome do projeto'})).toHaveValue('Projeto A');
 expect(await draft()).toEqual(before);
 await page.reload();
 expect(await draft()).toEqual(before);
 await page.locator('input[type="file"]').setInputFiles(bPath);
 await prompt.getByRole('button',{name:'Continuar sem salvar'}).click();
 await expect(page.getByRole('textbox',{name:'Nome do projeto'})).toHaveValue('Projeto B');
 await expect(page.locator('.react-flow__node')).toHaveCount(1);
});
test('Projeto: arquivo incompatível ou inválido não sobrescreve o rascunho',async({page})=>{
 await page.goto('/');
 await page.getByRole('textbox',{name:'Nome do projeto'}).fill('Rascunho preservado');
 for(const [content,message] of [
  ['services: {}','não é um projeto do Malhiva'],
  ['{"format":"infracanvas","version":2}','não é compatível'],
  ['{"format":"infracanvas","version":1,"project":{"title":"Teste","services":[null],"links":[]}}','dados de projeto inválidos'],
 ]){
  await page.locator('input[type="file"]').setInputFiles({name:'teste.infracanvas',mimeType:'application/json',buffer:Buffer.from(content)});
  await expect(page.getByRole('alert')).toContainText(message);
  await expect(page.getByRole('textbox',{name:'Nome do projeto'})).toHaveValue('Rascunho preservado');
 }
 await page.reload();
 await expect(page.getByRole('textbox',{name:'Nome do projeto'})).toHaveValue('Rascunho preservado');
});
