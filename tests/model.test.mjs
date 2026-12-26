import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { demo, emptyRuntime, service } from '../src/domain/model.ts';
import { generate } from '../src/domain/compose.ts';
import { validate } from '../src/domain/validation.ts';
import { readProjectFile, writeProjectFile } from '../src/domain/projectFile.ts';
import { rabbitImage } from '../src/domain/rabbitPanel.ts';

test('demo tem proxy local, banco privado e execução ordenada',()=>{
 const p=demo();assert.deepEqual(validate(p),[]);
 const files=generate(p), c=parse(files['compose.yaml']);
 assert.deepEqual(c.services.caddy.ports,['127.0.0.1:8080:80']);
 assert.match(c.configs['caddy-config'].content,/reverse_proxy api:3000/);
 assert.equal(c.services.postgres.ports,undefined);
 assert.deepEqual(c.services.postgres.volumes,['postgres-dados:/var/lib/postgresql/data']);
 assert.equal(c.services.api.depends_on.migracao.condition,'service_completed_successfully');
 assert.equal(c.services.migracao.depends_on.postgres.condition,'service_healthy');
 assert.equal(c.services.worker.environment.PGPASSWORD,c.services.postgres.environment.POSTGRES_PASSWORD);
 assert.match(c.services.worker.environment.PGPASSWORD,/^\$\{POSTGRES_PASSWORD:/);
 assert.equal(files['.env.example'],'POSTGRES_PASSWORD=\n');
});
test('sinaliza porta duplicada, rede incompatível, dependência circular e probe faltando',()=>{
 const p=demo();p.services.find(s=>s.id==='api').publicPort=8080;
 p.services.find(s=>s.id==='api').network='outra';
 p.services.find(s=>s.id==='postgres').health='';
 p.links.push({id:'ciclo',from:'postgres',to:'api',kind:'started'});
 const out=validate(p).map(x=>x.text).join(' ');
 for(const expected of ['repetida','mesma rede','ciclo','healthcheck'])assert.ok(out.includes(expected));
 assert.deepEqual(generate(p),{});
});
test('presets sem exposição por padrão e build gerado separadamente',()=>{
 const p={title:'Teste',services:[service('firebird','firebird',0,0),service('memcached','cache',0,0),{...service('api','api',0,0),mode:'build',context:'./api'}],links:[]};
 const files=generate(p), c=parse(files['compose.yaml']);
 assert.equal(c.services.firebird.ports,undefined);
 assert.equal(c.services.cache.ports,undefined);
 assert.equal(c.services.api.build.context,'./api');
 assert.match(files['./api/Dockerfile'],/FROM node:/);
});

test('MongoDB preserva tag, autentica\u00e7\u00e3o por vari\u00e1vel e disco privado',()=>{
 const m={...service('mongo','mongo',0,0),image:'mongo:7.0'};
 const p={title:'Mongo',services:[m],links:[]};
 const files=generate(p), entry=parse(files['compose.yaml']).services.mongo;
 assert.equal(entry.image,'mongo:7.0');assert.equal(entry.ports,undefined);
 assert.deepEqual(entry.volumes,['mongo-dados:/data/db']);
 assert.match(entry.healthcheck.test[1],/mongosh/);assert.equal(entry.healthcheck.timeout,'10s');
 assert.match(entry.environment.MONGO_INITDB_ROOT_PASSWORD,/MONGO_INITDB_ROOT_PASSWORD:/);
 assert.equal(files['.env.example'],'MONGO_INITDB_ROOT_PASSWORD=\n');
});
test('Dockerfile usa a vers\u00e3o Node escolhida e bloqueia linhas extras',()=>{
 const a={...service('api','api',0,0),mode:'build',baseImage:'node:22-alpine'};
 assert.match(generate({title:'Node',services:[a],links:[]})['./Dockerfile'],/^FROM node:22-alpine/m);
 assert.equal(Object.keys(generate({title:'Node',services:[{...a,baseImage:'node:22-alpine\nRUN echo x'}],links:[]})).length,0);
});
test('imagem oficial PostgreSQL 18 monta o volume no caminho novo',()=>{
 const s={...service('postgres','postgres',0,0),image:'postgres:18-alpine'};
 const result=parse(generate({title:'PG18',services:[s],links:[]})['compose.yaml']);
 assert.deepEqual(result.services.postgres.volumes,['postgres-dados:/var/lib/postgresql']);
});
test('proxy HTTPS modes export safe, distinct configurations',()=>{
 const p=demo(), caddy=p.services.find(s=>s.id==='caddy');
 caddy.proxyConfig={mode:'automatic',domain:'app.exemplo.com',redirect:true};
 let c=parse(generate(p)['compose.yaml']);
 assert.deepEqual(c.services.caddy.ports,['80:80','443:443']);
 assert.deepEqual(c.services.caddy.volumes,['caddy-tls-data:/data']);
 assert.match(c.configs['caddy-config'].content,/^app\.exemplo\.com \{/);
 assert.match(c.configs['caddy-config'].content,/reverse_proxy api:3000/);
 assert.equal(c.services.api.ports,undefined);
 caddy.kind='nginx';caddy.image='nginx:alpine';assert.deepEqual(generate(p),{});
 caddy.proxyConfig.mode='provided';c=parse(generate(p)['compose.yaml']);
 assert.deepEqual(c.services.caddy.volumes,['./tls/caddy:/run/tls:ro']);
 assert.match(c.configs['caddy-config'].content,/listen 443 ssl/);
 assert.match(c.configs['caddy-config'].content,/app\.exemplo\.com\$\$request_uri/);
 caddy.proxyConfig.redirect=false;c=parse(generate(p)['compose.yaml']);
 assert.deepEqual(c.services.caddy.ports,['443:443']);
 assert.doesNotMatch(c.configs['caddy-config'].content,/listen 80/);
 caddy.proxyConfig.domain='app.exemplo.com\n bad';
 assert.deepEqual(generate(p),{});
 caddy.proxyConfig.domain='app.exemplo.com';
 p.services.find(s=>s.id==='api').publicPort=443;
 assert.ok(validate(p).some(i=>i.level==='error'&&i.text.includes('443')));
});

test('réplicas entram no Compose em API, Worker e Frontend; com 1, nada muda',()=>{
 const p=demo(), before=generate(p)['compose.yaml'], card=id=>p.services.find(s=>s.id===id);
 card('api').replicas=1;card('postgres').replicas=4;card('caddy').replicas=2;card('migracao').replicas=2;
 assert.equal(generate(p)['compose.yaml'],before);
 card('worker').replicas=3;p.services.push({...service('frontend','site',0,0),replicas:2});
 const {services}=parse(generate(p)['compose.yaml']);
 assert.deepEqual(services.worker.deploy,{replicas:3});
 assert.equal(services.worker.restart,'unless-stopped');
 assert.deepEqual(services.site.deploy,{replicas:2});
 for(const name of ['api','postgres','caddy','migracao'])assert.equal(services[name].deploy,undefined,name);
});

test('réplicas fora do limite impedem gerar; com porta local, a validação só avisa',()=>{
 const p=demo(), api=p.services.find(s=>s.id==='api');
 for(const replicas of [0,-1,2.5,101]){
  api.replicas=replicas;
  assert.deepEqual(validate(p),[{level:'error',serviceId:'api',text:'api: informe de 1 a 100 réplicas.'}]);
  assert.deepEqual(generate(p),{});
 }
 api.replicas=100;assert.deepEqual(validate(p),[]);
 api.publicPort=8000;
 const [issue,...others]=validate(p);
 assert.deepEqual(others,[]);
 assert.deepEqual([issue.level,issue.serviceId],['warn','api']);
 assert.match(issue.text,/^api: só uma réplica consegue usar a porta local 8000, .*Caddy ou Nginx/);
 assert.deepEqual(parse(generate(p)['compose.yaml']).services.api.deploy,{replicas:100});
 api.replicas=1;assert.deepEqual(validate(p),[]);
});

test('proxy divide os acessos entre as réplicas, com e sem HTTPS',()=>{
 const p=demo(), card=p.services.find(s=>s.id==='caddy'), api=p.services.find(s=>s.id==='api');
 const config=()=>parse(generate(p)['compose.yaml']).configs['caddy-config'].content;
 for(const [kind,mode] of [['caddy','local'],['caddy','automatic'],['caddy','provided'],['nginx','local'],['nginx','provided']]){
  Object.assign(card,{kind,image:kind==='nginx'?'nginx:alpine':'caddy:2-alpine',proxyConfig:{mode,domain:'app.exemplo.com',redirect:true}});
  api.replicas=undefined;
  assert.match(config(),kind==='caddy'?/reverse_proxy api:3000\n/:/location \/ \{ proxy_pass http:\/\/api:3000; \}/,kind+' '+mode);
  api.replicas=3;
  const content=config();
  assert.doesNotMatch(content,/reverse_proxy api|proxy_pass http/,kind+' '+mode);
  if(kind==='caddy')assert.match(content,/reverse_proxy \{\n    dynamic a api 3000 \{/,mode);
  else for(const line of ['resolver 127.0.0.11 valid=10s;','set $$destino http://api:3000;','proxy_pass $$destino;','proxy_redirect $$destino/ $$scheme://$$http_host/;'])
   assert.ok(content.includes('    '+line+'\n'),mode+': '+line);
 }
});

test('projeto guarda as réplicas, abre arquivos sem elas e recusa o que não é número',()=>{
 const p=demo(), api=p.services.find(s=>s.id==='api'), saved=()=>readProjectFile(writeProjectFile(p)).services.find(s=>s.id==='api');
 assert.ok(!('replicas' in saved()));
 api.replicas=3;assert.equal(saved().replicas,3);
 for(const replicas of ['3',[3],true]){api.replicas=replicas;assert.throws(saved,/inválidos/);}
});

test('Wine exports an isolated non-root image with Windows arguments as literal values',()=>{
 const w=service('wine','api-pascal',0,0);
 assert.deepEqual(generate({title:'Wine',services:[w],links:[]}),{});
 w.wineConfig={arch:'win32',executable:'Util\\Minha API.exe',args:'--port\r\n9000\n$HOME; literal',virtualDisplay:true,persistData:true};
 w.port=9000;
 const p={title:'Wine',services:[w],links:[]};
 let f=generate(p), c=parse(f['compose.yaml']), df=f['wine/api-pascal/Dockerfile.api-pascal.wine'];
 assert.deepEqual(c.services['api-pascal'].build,{context:'./wine/api-pascal',dockerfile:'Dockerfile.api-pascal.wine'});
 assert.equal(c.services['api-pascal'].platform,'linux/amd64');
 assert.equal(c.services['api-pascal'].init,true);
 assert.equal(c.services['api-pascal'].ports,undefined);
 assert.deepEqual(c.services['api-pascal'].volumes,['api-pascal-dados:/data']);
 assert.match(df,/dpkg --add-architecture i386/);
 assert.match(df,/wine32:i386/);
 assert.match(df,/^ENV .* LANG=C\.UTF-8 /m);
 // Wine is set up once, as the app user and before the program: a new EXE must not redo it.
 assert.match(df,/WINEARCH=win32\nWORKDIR \/opt\/app\nUSER 10001:10001\nRUN wineboot --init && wineserver --wait\nCOPY --chown=10001:10001 bin\/ /);
 assert.deepEqual(JSON.parse(df.split('ENTRYPOINT ')[1]),['xvfb-run','-a','wine','./Util/Minha API.exe','--port','9000','$HOME; literal']);
 assert.equal(f['wine/api-pascal/Dockerfile.api-pascal.wine.dockerignore'],'**\n!bin/\n!bin/**\n');
 w.wineConfig.arch='win64';w.wineConfig.virtualDisplay=false;
 df=generate(p)['wine/api-pascal/Dockerfile.api-pascal.wine'];
 assert.match(df,/WINEARCH=win64/);assert.doesNotMatch(df,/--add-architecture|xvfb-run/);
 for(const executable of ['../fora.exe','C:\\fora.exe','//fora.exe','arquivo.dll','ok.exe\nRUN texto']){
  w.wineConfig.executable=executable;assert.deepEqual(generate(p),{});
 }
 w.mode='image';w.image='minha-api:1.0';
 f=generate(p);c=parse(f['compose.yaml']);
 assert.equal(c.services['api-pascal'].image,'minha-api:1.0');
 assert.equal(c.services['api-pascal'].build,undefined);
 assert.equal(Object.keys(f).some(k=>k.includes('Dockerfile')),false);
});

test('runtime exports folders, an INI file, external env and a file secret',()=>{
 const a={...service('wine','app-demo',0,0),mode:'image',image:'example/nfe:test',port:9000};
 a.runtime={mounts:[
  {kind:'bind',source:'./config',target:'/app/config',readOnly:true},
  {kind:'bind',source:'C:\\Testes\\dados-demo',target:'/data/',readOnly:false},
  {kind:'volume',source:'historico',target:'/historico',readOnly:false},
  {kind:'file',source:'./settings/app.ini',target:'/app/settings/app.ini',readOnly:true},
  {kind:'secret',source:'./segredos/db.ini',target:'/run/secrets/db.ini',readOnly:true},
 ],env:[
  {mode:'literal',name:'TZ',value:'America/Recife'},
  {mode:'literal',name:'LABEL',value:'teste $literal'},
  {mode:'reference',name:'DATABASE_URL',value:'DEMO_DATABASE_URL'},
 ]};
 const p={title:'Runtime',services:[a],links:[]};
 const files=generate(p),c=parse(files['compose.yaml']), e=c.services['app-demo'];
 assert.deepEqual(e.volumes,[
  {type:'bind',source:'./config',target:'/app/config',read_only:true,bind:{create_host_path:false}},
  {type:'bind',source:'C:/Testes/dados-demo',target:'/data',read_only:false,bind:{create_host_path:false}},
  {type:'volume',source:'historico',target:'/historico',read_only:false},
  {type:'bind',source:'./settings/app.ini',target:'/app/settings/app.ini',read_only:true,bind:{create_host_path:false}},
 ]);
 assert.deepEqual(c.volumes,{historico:{}});
 assert.deepEqual(c.secrets,{'app-demo-arquivo-5':{file:'./segredos/db.ini'}});
 assert.deepEqual(e.secrets,[{source:'app-demo-arquivo-5',target:'/run/secrets/db.ini'}]);
 assert.equal(e.environment.TZ,'America/Recife');
 assert.equal(e.environment.LABEL,'teste $$literal');
 assert.equal(e.environment.DATABASE_URL,'$'+'{DEMO_DATABASE_URL:?defina DEMO_DATABASE_URL}');
 assert.equal(files['.env.example'],'DEMO_DATABASE_URL=\n');
 a.runtime.env[2]={name:'DATABASE_URL',mode:'literal',value:'demo'};
 assert.deepEqual(generate(p),{});
 a.runtime.env.pop();
 a.wineConfig={arch:'win64',executable:'',args:'',virtualDisplay:false,persistData:true};
 assert.ok(validate(p).some(i=>i.text.includes('repetido')&&i.text.includes('/data')));
 assert.deepEqual(generate(p),{});
 a.wineConfig.persistData=false;
 a.runtime.mounts[0].source='./../host';assert.deepEqual(generate(p),{});
});

test('Tarefa agendada uses a pinned scheduler, chosen cron and timezone without opening ports',()=>{
 const a={...service('scheduled','agenda',0,0),image:'alpine:3.23',command:"echo 'hora' $APP_NAME",schedule:{expression:'15 2 * * 1-5',timezone:'America/Recife'}};
 const p={title:'Agenda',services:[a],links:[]};
 const c=parse(generate(p)['compose.yaml']), e=c.services.agenda;
 assert.equal(e.restart,'unless-stopped');
 assert.equal(e.ports,undefined);
 assert.equal(e.environment.TZ,'America/Recife');
 assert.match(e.build.dockerfile_inline,/v0\.2\.51/);
 assert.match(e.build.dockerfile_inline,/sha256sum -c/);
 assert.ok(e.build.dockerfile_inline.includes('$$TARGETARCH'));
 assert.match(e.build.dockerfile_inline,/USER 65532:65532/);
 assert.match(e.build.dockerfile_inline,/FROM alpine:3\.23/);
 assert.deepEqual(e.command,['/etc/infracanvas-schedule.cron']);
 assert.match(c.configs['agenda-agenda'].content,/^CRON_TZ=America\/Recife\n15 2 \* \* 1-5 exec \/bin\/sh -ec /);
 assert.match(c.configs['agenda-agenda'].content,/\$\$APP_NAME/);
 for(const expression of ['61 * * * *','0 24 * * *','0 4 * * 7','0 4 * * * *','*/0 * * * *','0 * * * *\n0 * * * *']){
  a.schedule.expression=expression;assert.deepEqual(generate(p),{});
 }
 a.schedule.expression='*/5 * * * *';assert.notDeepEqual(generate(p),{});
 a.schedule.timezone='not/a/timezone';assert.deepEqual(generate(p),{});
 a.schedule.timezone='UTC';a.image='alpine:3.23\nRUN bad';assert.deepEqual(generate(p),{});
 a.image='alpine:3.23';a.command='echo ok\nadditional-command';assert.deepEqual(generate(p),{});
});

test('todo aviso sobre um cartão aponta para ele; os do projeto e das ligações não apontam para nenhum',()=>{
 const card=(id,kind,changes)=>({...service(kind,kind,0,0),...changes,id});
 const env=(name,mode,value)=>({name,mode,value});
 const p={title:'Teste',services:[
  card('c1','api',{name:'API ruim',network:'Rede Ruim',mode:'image',image:'',port:-1,runtime:{
   env:[env('x-y','literal','1'),env('REGIAO','reference','a-b'),env('SENHA_PASSWORD','literal','1'),env('NULO','literal','\0')],
   mounts:[{kind:'volume',source:'Volume Ruim',target:'relativo'}]}}),
  card('c2','wine',{mode:'build',wineConfig:{arch:'arm',executable:'../app.exe',args:'\0',virtualDisplay:false,persistData:false}}),
  card('c3','frontend',{mode:'build',context:'',baseImage:'python:3',port:80,publicPort:80,appBuild:undefined}),
  card('c4','mysql',{publicPort:3306,health:''}),
  card('c5','redis',{publicPort:3306}),
  card('c6','rabbitmq',{publicPort:15672,panelPort:15672}),
  card('c7','scheduled',{mode:'build',command:'',port:1,schedule:{expression:'x',timezone:'x'}}),
  card('c8','nginx',{proxyConfig:{mode:'automatic',domain:'x',redirect:true}}),
  card('c9','caddy',{port:0}),
 ],links:[
  {id:'l1',from:'c1',to:'c4',kind:'healthy'},{id:'l2',from:'c1',to:'c5',kind:'completed'},{id:'l3',from:'c1',to:'c1',kind:'uses'},
  {id:'l4',from:'c3',to:'c4',kind:'route'},{id:'l5',from:'c5',to:'c1',kind:'started'},
 ]};
 const expected={
  c1:['Nome inválido ou repetido: API ruim.','nome de rede inválido','informe a imagem','confira as portas','nomes de variáveis válidos',
   'variável externa de REGIAO','referência externa para SENHA_PASSWORD','variável contém valor inválido','destino de montagem inválido','informe um volume válido'],
  c2:['EXE dentro de bin/','selecione Win32 ou Win64','argumentos inválidos'],
  c3:['tag Node.js','contexto de build válido'],
  c4:['mysql: publicar banco/cache','mysql: falta healthcheck'],
  c5:['Porta local repetida: 3306','redis: a espera de conclusão'],
  c6:['Porta local repetida: 15672'],
  c7:['imagem Linux com shell','cron válido','fuso horário','comando agendado','não publica portas'],
  c8:['nome DNS completo','HTTPS automático não está disponível','Porta local repetida: 80','HTTPS publica portas'],
  c9:['caddy: escolha um Destino HTTP','caddy: informe a porta interna do proxy'],
  undefined:['Conexão inválida','conecte os dois à mesma rede','rota exige proxy','Há um ciclo'],
 };
 const issues=validate(p);
 for(const [id,texts] of Object.entries(expected))for(const text of texts){
  const found=issues.filter(i=>i.text.includes(text));
  assert.ok(found.length,'faltou: '+text);
  assert.deepEqual([...new Set(found.map(i=>String(i.serviceId)))],[id],text);
 }
 assert.deepEqual(validate({title:'Vazio',services:[],links:[]}),[{level:'error',text:'Adicione pelo menos um serviço.'}]);
});

test('Tarefa pontual sem comando gera um erro que aponta para o cartão',()=>{
 const p=demo();
 p.services.find(s=>s.id==='migracao').command=' ';
 assert.deepEqual(validate(p),[{level:'error',serviceId:'migracao',text:'migracao: informe o comando da tarefa pontual.'}]);
});

test('Tarefa pontual keeps the existing kind, restart policy and completion dependency',()=>{
 const p=demo();
 const a={...service('scheduled','agenda',0,0),command:'echo check'};
 p.services.push(a);
 const c=parse(generate(p)['compose.yaml']);
 assert.equal(c.services.migracao.restart,'no');
 assert.equal(c.services.api.depends_on.migracao.condition,'service_completed_successfully');
 p.links.push({id:'invalid-completed',from:'api',to:'agenda',kind:'completed'});
 assert.ok(validate(p).some(i=>i.text.includes('tarefa pontual')));
});
test('rota HTTP para PHP segue a variante, não a porta pública nem o tipo do card',()=>{
 const p=demo();
 const api=p.services.find(s=>s.id==='api');
 api.image='php:8.4-apache'; api.command='';
 assert.deepEqual(validate(p),[{level:'warn',serviceId:'api',text:'caddy aponta para api:3000, mas o Apache da imagem PHP escuta na porta 80 por padrão. Use 80 no card ou confirme que o Apache foi configurado para 3000.'}]);
 assert.match(generate(p)['compose.yaml'],/api:3000/);
 api.port=80; api.publicPort=8181;
 assert.deepEqual(validate(p),[]);
 assert.match(generate(p)['compose.yaml'],/api:80/);
 api.image='docker.io/library/php:8.4-fpm-alpine';api.port=9000;
 assert.equal(validate(p)[0].level,'error');
 assert.equal(validate(p)[0].serviceId,'api');
 assert.match(validate(p)[0].text,/FastCGI/);
 assert.deepEqual(generate(p),{});
 api.port=80;
 assert.equal(validate(p)[0].level,'error');
 api.image='empresa/php:8.4-fpm';
 assert.deepEqual(validate(p),[]);
 api.image='php:8.4-fpm';
 p.links=p.links.filter(l=>l.kind!=='route');
 assert.ok(!validate(p).some(i=>i.text.includes('FastCGI')));
});

test('Postgres init scripts create ordered read-only binds for official versions', async () => {
 const { composePackage } = await import('../src/domain/composePackage.ts');
 const p = demo(), pg = p.services.find(s => s.kind === 'postgres');
 pg.postgresInitScripts = ['./sql/20-role.sql', './sql/Esquema inicial.SQL.GZ'];
 const expected = [
  { type:'bind', source:'./sql/20-role.sql', target:'/docker-entrypoint-initdb.d/00-role.sql', read_only:true, bind:{ create_host_path:false } },
  { type:'bind', source:'./sql/Esquema inicial.SQL.GZ', target:'/docker-entrypoint-initdb.d/10-Esquema-inicial.sql.gz', read_only:true, bind:{ create_host_path:false } },
 ];
 for(const version of [15,16,17,18]) {
  pg.image = 'postgres:' + version + '-alpine';
  assert.deepEqual(validate(p), []);
  const files = generate(p), service = parse(files['compose.yaml']).services.postgres;
  assert.deepEqual(service.volumes.slice(1), expected);
  assert.match(service.healthcheck.test[1], /-h 127\.0\.0\.1/);
  const pack = composePackage(p, files);
  assert.deepEqual(pack.runtimeInputs, pg.postgresInitScripts);
  assert.match(pack.guide, /20-role\.sql/);
 }
 pg.postgresInitScripts.reverse();
 const reversed = parse(generate(p)['compose.yaml']).services.postgres.volumes.slice(1);
 assert.equal(reversed[0].target, '/docker-entrypoint-initdb.d/00-Esquema-inicial.sql.gz');
 assert.equal(reversed[1].target, '/docker-entrypoint-initdb.d/10-role.sql');
});

test('Postgres scripts reject invalid paths, duplicates, incompatible images and manual conflicts', () => {
 const p = demo(), pg = p.services.find(s => s.kind === 'postgres');
 pg.postgresInitScripts = ['./sql/role.sql', './sql/role.sql', './sql/../unsafe.sh'];
 pg.image = 'empresa/postgres:17-alpine';
 pg.command = 'sleep infinity';
 pg.runtime = { env: [], mounts: [{kind:'bind', source:'./manual', target:'/docker-entrypoint-initdb.d', readOnly:true}] };
 const messages = validate(p).map(i => i.text).join('\n');
 for(const part of ['imagem oficial postgres', 'script de inicialização repetido', 'caminho de script .sql', 'comando personalizado', 'montagens manuais']) assert.ok(messages.includes(part), part);
 assert.deepEqual(generate(p), {});
});

test('bancos e filas só ficam prontos quando aceitam conexões, também em projetos salvos', () => {
 const check=(kind,health)=>{
  const s=service(kind,kind,0,0);if(health!==undefined)s.health=health;
  return parse(generate({title:'Prontos',services:[s],links:[]})['compose.yaml']).services[kind].healthcheck.test;
 };
 const cases={
  postgres:['pg_isready -U app -d app','pg_isready -h 127.0.0.1 -U app -d app'],
  mysql:['mysqladmin ping -h localhost --silent','mysqladmin ping -h 127.0.0.1 --silent'],
  mongo:["mongosh --quiet --eval 'quit(db.adminCommand({ping:1}).ok ? 0 : 1)'","mongosh --quiet --host `hostname` --eval 'quit(db.adminCommand({ping:1}).ok ? 0 : 1)'"],
  rabbitmq:['rabbitmq-diagnostics -q ping','test -s /var/lib/rabbitmq/.erlang.cookie && rabbitmq-diagnostics -q check_port_connectivity'],
 };
 for(const [kind,[before,now]] of Object.entries(cases)){
  assert.deepEqual(check(kind),['CMD-SHELL',now]);
  assert.deepEqual(check(kind,before),['CMD-SHELL',now]);
  assert.deepEqual(check(kind,'meu-teste --rapido'),['CMD-SHELL','meu-teste --rapido']);
 }
});

test('bancos e Redis com volume têm até 30 segundos para encerrar antes de o Docker forçar a parada; os outros cartões não mudam', () => {
 const waits=(kinds,update)=>{
  const {services}=parse(generate({title:'Parada',services:kinds.map(kind=>({...service(kind,kind,0,0),...update})),links:[]})['compose.yaml']);
  return kinds.map(kind=>services[kind].stop_grace_period);
 };
 assert.deepEqual(waits(['postgres','mysql','mongo','firebird']),Array(4).fill('30s'));
 assert.deepEqual(waits(['redis','rabbitmq'],{volume:true}),['30s',undefined]);
 assert.deepEqual(waits(['api','worker','frontend','redis','memcached','rabbitmq']),Array(6).fill(undefined));
});

test('RabbitMQ tem nome fixo, para a fila continuar no volume quando o contêiner é recriado', () => {
 const fila={...service('rabbitmq','fila_de_compras',0,0),volume:true};
 const c=parse(generate({title:'Fila',services:[fila,service('redis','redis',0,0)],links:[]})['compose.yaml']);
 assert.equal(c.services.fila_de_compras.hostname,'fila_de_compras');
 assert.deepEqual(c.services.fila_de_compras.volumes,['fila_de_compras-dados:/var/lib/rabbitmq']);
 assert.equal(c.services.redis.hostname,undefined);
 const longo=service('rabbitmq','fila'.repeat(20),0,0);
 assert.equal(parse(generate({title:'Fila',services:[longo],links:[]})['compose.yaml']).services[longo.name].hostname,longo.name.slice(0,63));
 const legacy={...fila,rabbitHostname:undefined};
 const project={title:'Fila antiga',services:[legacy],links:[]};
 assert.equal(parse(generate(project)['compose.yaml']).services.fila_de_compras.hostname,undefined);
 assert.ok(validate(project).some(i=>i.level==='warn'&&i.text.includes('hostname')));
 legacy.rabbitHostname='container-antigo';
 assert.equal(parse(generate(project)['compose.yaml']).services.fila_de_compras.hostname,'container-antigo');
 assert.deepEqual(readProjectFile(writeProjectFile(project)),project);
 legacy.rabbitHostname='nome inválido';
 assert.deepEqual(generate(project),{});
});

test('painel web do RabbitMQ publica só o painel e avisa quando a imagem não o traz', () => {
 const project=(update,...others)=>({title:'Painel',services:[{...service('rabbitmq','rabbitmq',0,0),...update},...others],links:[]});
 const ports=(p)=>parse(generate(p)['compose.yaml']).services.rabbitmq.ports;
 const texts=(p)=>validate(p).map(({level,text})=>level+': '+text);
 assert.equal(ports(project({})),undefined);
 const on=project({panelPort:15672,image:'rabbitmq:4-management-alpine'});
 assert.deepEqual(validate(on),[]);
 assert.deepEqual(ports(on),['127.0.0.1:15672:15672']);
 assert.deepEqual(ports(project({panelPort:8090,publicPort:5673,image:'rabbitmq:management'})),['127.0.0.1:5673:5672','127.0.0.1:8090:15672']);
 assert.deepEqual(texts(project({panelPort:15672})),['warn: rabbitmq: a imagem rabbitmq:4-alpine não traz o painel web. Use rabbitmq:4-management-alpine.']);
 assert.deepEqual(texts(project({panelPort:15672,image:'bitnami/rabbitmq:4'})),[]);
 assert.deepEqual(texts(project({panelPort:8080,image:'rabbitmq:management'},{...service('api','api',0,0),publicPort:8080})),['error: Porta local repetida: 8080.']);
 for(const panelPort of [0,70000,1.5]) assert.deepEqual(texts(project({panelPort,image:'rabbitmq:management'})),['error: rabbitmq: informe a porta local do painel web, de 1 a 65535.']);
 assert.deepEqual(readProjectFile(writeProjectFile(on)),on);
 assert.throws(()=>readProjectFile(writeProjectFile(project({panelPort:'15672'}))),/inválidos/);
});

test('ligar e desligar o painel troca só a versão da imagem oficial do RabbitMQ', () => {
 const pairs=[['rabbitmq:4-alpine','rabbitmq:4-management-alpine'],['rabbitmq:4','rabbitmq:4-management'],['rabbitmq:3.13.7-alpine','rabbitmq:3.13.7-management-alpine'],
  ['rabbitmq:latest','rabbitmq:management'],['docker.io/library/rabbitmq:alpine','docker.io/library/rabbitmq:management-alpine']];
 for(const [plain,panel] of pairs){
  assert.equal(rabbitImage(plain,true),panel);
  assert.equal(rabbitImage(panel,true),panel);
  assert.equal(rabbitImage(panel,false),plain);
 }
 assert.equal(rabbitImage('rabbitmq',true),'rabbitmq:management');
 for(const other of ['bitnami/rabbitmq:4','ghcr.io/exemplo/fila:1','rabbitmq:4-alpine@sha256:'+'a'.repeat(64)]) assert.equal(rabbitImage(other,true),other);
});

test('quem se liga ao MySQL ou ao Firebird recebe a senha do banco, como no PostgreSQL', () => {
 const project=(pairs,env=[])=>({title:'Senha',services:[service('mysql','mysql',0,0),service('mysql','copia',0,0),service('firebird','firebird',0,0),
  {...service('api','api',0,0),runtime:{...emptyRuntime,env}}],links:pairs.map(([from,to])=>({id:from+to,from,to,kind:'uses'}))});
 const files=generate(project([['api','mysql'],['api','firebird'],['copia','mysql']]));
 const {api,mysql,copia,firebird}=parse(files['compose.yaml']).services;
 assert.deepEqual(api.environment,{MYSQL_PWD:mysql.environment.MYSQL_ROOT_PASSWORD,ISC_PASSWORD:firebird.environment.FIREBIRD_ROOT_PASSWORD});
 assert.equal(files['.env.example'],'FIREBIRD_ROOT_PASSWORD=\nMYSQL_ROOT_PASSWORD=\n');
 // Um servidor MySQL com MYSQL_PWD não conclui a primeira subida.
 assert.equal(copia.environment.MYSQL_PWD,undefined);
 const env=(...args)=>parse(generate(project(...args))['compose.yaml']).services.api.environment;
 assert.equal(env([]),undefined);
 // Vale o que a pessoa escreveu no cartão, inclusive em projetos salvos.
 assert.deepEqual(env([['api','mysql']],[{name:'MYSQL_PWD',mode:'reference',value:'SENHA_DA_API'}]),{MYSQL_PWD:'${SENHA_DA_API:?defina SENHA_DA_API}'});
});
import { planProjectRoutes, cardRect, intersectsRect, moveSegment, manualWaypoints, validWaypoints } from '../src/domain/edgeRouting.ts';

test('traçado automático não depende do id, separa portas e contorna os cartões',()=>{
 const p=demo(),layout=planProjectRoutes(p),before=layout.routes.get('worker-migrate');
 assert.equal(layout.byEdge.get('worker-migrate').source.side,'top');
 assert.equal(layout.byEdge.get('worker-migrate').target.side,'left');
 assert.notEqual(layout.byEdge.get('worker-migrate').target.id,layout.byEdge.get('api-migrate').target.id);
 for(const link of p.links){
   const points=layout.routes.get(link.id).points;
   for(let i=1;i<points.length;i++){
     const [a,b]=[points[i-1],points[i]];assert.ok(a.x===b.x||a.y===b.y);
     for(const obstacle of p.services.filter(s=>s.id!==link.from&&s.id!==link.to))
       assert.equal(intersectsRect(a,b,cardRect(obstacle)),false);
   }
 }
 const original=p.links.find(l=>l.id==='worker-migrate');
 p.links=p.links.filter(l=>l.id!==original.id);p.links.push({...original,id:'recriada',sourceSide:'top',targetSide:'left'});
 assert.deepEqual(planProjectRoutes(p).routes.get('recriada'),before);
});
test('traçado manual é salvo sem alterar Compose; restauração e validação de coordenadas',()=>{
 const p=demo(),before=generate(p),edge=p.links.find(l=>l.id==='worker-migrate'),route=planProjectRoutes(p).routes.get(edge.id);
 const points=route.points,i=points.findIndex((a,i)=>i>0&&i<points.length-2&&a.y===points[i+1].y&&Math.abs(a.x-points[i+1].x)>50);
 assert.ok(i>=1);
 const moved=moveSegment(points,i,points[i].y+32);edge.waypoints=manualWaypoints(moved);
 assert.ok(validWaypoints(edge.waypoints));
 const saved=readProjectFile(writeProjectFile(p));
 assert.deepEqual(saved.links.find(l=>l.id===edge.id).waypoints,edge.waypoints);
 assert.notDeepEqual(planProjectRoutes(saved).routes.get(edge.id).points,points);
 assert.deepEqual(generate(saved),before);
 edge.waypoints=[{x:Infinity,y:0}];assert.throws(()=>readProjectFile(writeProjectFile(p)),/inválidos/);
 delete edge.waypoints;assert.deepEqual(planProjectRoutes(p).routes.get(edge.id).points,points);
});

test('regressão: traçado antigo com retorno e cruzamento não gera ramificações',async()=>{
 const {isSimpleOrthogonal,eraseLoops,orthogonalPath,canUseRoute}=await import('../src/domain/edgeRouting.ts');
 const p=demo(),edge=p.links.find(l=>l.id==='worker-postgres');
 // This waypoint sequence reproduced the visible extra horizontal tail on v0.1.8.
 edge.waypoints=[{x:635,y:541.5},{x:635,y:426.5},{x:563,y:426.5},{x:783,y:426.5},{x:783,y:541.5}];
 const before=generate(p),layout=planProjectRoutes(p),path=layout.routes.get(edge.id).points;
 assert.equal(isSimpleOrthogonal(path),true);
 assert.equal(canUseRoute(path,layout.obstacles),true);
 assert.ok(path.every(q=>q.x>=611),'sem ponta voltando para trás do worker');
 assert.ok(!orthogonalPath(path).includes('563'));
 assert.deepEqual(generate(p),before);
 const cross=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:50,y:100},{x:50,y:-50},{x:200,y:-50}];
 assert.equal(isSimpleOrthogonal(cross),false);
 assert.equal(isSimpleOrthogonal(eraseLoops(cross)),true);
});
test('ajustes repetidos de uma conexão reta nunca acumulam ramificações nem stubs antigos',async()=>{
 const {isSimpleOrthogonal,canUseRoute,simplify}=await import('../src/domain/edgeRouting.ts');
 const p=demo(),edge=p.links.find(l=>l.id==='worker-postgres');
 let plan=planProjectRoutes(p),points=plan.routes.get(edge.id).points;
 const first=moveSegment(points,1,points[1].y-115);
 assert.equal(canUseRoute(first,plan.obstacles),true);
 edge.waypoints=manualWaypoints(first);
 points=planProjectRoutes(p).routes.get(edge.id).points;
 // Moving the first vertical segment too far left would backtrack on its port stub.
 assert.equal(canUseRoute(moveSegment(points,1,points[1].x-72),plan.obstacles),false);
 // Stress repeated alternating horizontal and vertical drags; commit legal candidates only.
 let accepted=0,rejected=0;
 for(let turn=0;turn<80;turn++){
  plan=planProjectRoutes(p);points=plan.routes.get(edge.id).points;
  assert.ok(isSimpleOrthogonal(points));
  const candidates=points.slice(1,-2).map((_,i)=>i+1).filter(i=>Math.abs(points[i].x-points[i+1].x)+Math.abs(points[i].y-points[i+1].y)>24);
  const i=candidates[turn%candidates.length],a=points[i],b=points[i+1];
  if(i===undefined)continue;
  const coordinate=(a.y===b.y?a.y:a.x)+(turn%2?-32:40);
  const moved=moveSegment(points,i,coordinate);
  if(canUseRoute(moved,plan.obstacles)){
   edge.waypoints=manualWaypoints(moved);accepted++;
   const rendered=planProjectRoutes(p).routes.get(edge.id).points;
   assert.ok(isSimpleOrthogonal(rendered),JSON.stringify(rendered));
   assert.deepEqual(simplify(rendered),simplify(moved),'a geometria aceita não muda ao soltar');
  }else rejected++;
  assert.ok(edge.waypoints.length<=64);
 }
 assert.ok(accepted>1&&rejected>1);
 p.services.find(s=>s.id==='worker').x-=65;
 p.services.find(s=>s.id==='worker').y+=35;
 const relocated=planProjectRoutes(p).routes.get(edge.id).points;
 assert.ok(isSimpleOrthogonal(relocated));
 assert.equal(relocated[0].x,546);
 // Saving/reopening preserves the repaired topology and does not affect Compose semantics.
 const saved=readProjectFile(writeProjectFile(p));
 assert.deepEqual(planProjectRoutes(saved).routes.get(edge.id).points,relocated);
});
