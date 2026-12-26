import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { service, demo } from '../src/domain/model.ts';
import { buildLabel, commandExample, defaultIgnore, defaults, detectFolder, drivers, emptyBuild, profiles, renderRecipe, withDrivers } from '../src/domain/appBuild.ts';
import { generate } from '../src/domain/compose.ts';
import { composePackage, guideName } from '../src/domain/composePackage.ts';
import { readProjectFile, writeProjectFile } from '../src/domain/projectFile.ts';
import { validate } from '../src/domain/validation.ts';

const project = (...services) => ({title:'Teste Python',services,links:[]});
const recipe = {...defaults('python'),entry:'pythonping/api.py',port:9000};
const api = () => ({...service('api','api',0,0),port:9000,mode:'build',context:'.',
  appBuild:{...emptyBuild,source:'guided',content:renderRecipe(recipe),recipe}});

test('dez famílias e todas as variantes geram um Dockerfile; comandos Python correspondem ao framework',()=>{
  assert.equal(Object.keys(profiles).length,10);
  for(const [name,profile] of Object.entries(profiles))for(const variant of profile.variants){
    const output=renderRecipe(defaults(name,variant));
    assert.match(output,/^FROM /,name+':'+variant);
    assert.ok(!output.includes('undefined'),name+':'+variant);
  }
  assert.match(renderRecipe(recipe), /CMD \["python","-m","pythonping\.api"\]/);
  assert.match(renderRecipe(defaults('python','FastAPI')), /uvicorn/);
  assert.match(renderRecipe(defaults('python','Django')), /gunicorn/);
  assert.match(renderRecipe(defaults('static','React / Vite')), /COPY --from=builder/);
  assert.match(renderRecipe(defaults('php','Laravel / FPM')), /php:8\.4-fpm/);
});

test('Rust sugere Sem framework no Worker, sem porta, e mantém Axum na API',()=>{
  const worker=defaults('rust',undefined,true);
  assert.equal(worker.variant,'Sem framework');
  assert.equal(worker.port,0);
  assert.doesNotMatch(renderRecipe(worker),/EXPOSE/);
  assert.equal(defaults('rust','Axum',true).variant,'Axum');
  assert.equal(defaults('rust').variant,'Axum');
  assert.match(renderRecipe(defaults('rust')),/EXPOSE 8080/);
});

test('Worker sugere a opção que não abre site; na API, a primeira opção continua',()=>{
  const worker={python:'Script Python',node:'Node.js',dotnet:'Worker Service',ruby:'Sidekiq',rust:'Sem framework'};
  for(const [name,{variants}] of Object.entries(profiles)) {
    assert.equal(defaults(name,undefined,true).variant,worker[name]??variants[0],name);
    assert.equal(defaults(name).variant,variants[0],name);
    for(const variant of variants) assert.equal(defaults(name,variant,true).variant,variant,name);
  }
  const ruby=renderRecipe(defaults('ruby',undefined,true));
  assert.match(ruby,/bundle exec sidekiq/);
  assert.doesNotMatch(ruby,/puma|EXPOSE/);
  assert.match(renderRecipe(defaults('dotnet',undefined,true)),/FROM mcr\.microsoft\.com\/dotnet\/runtime:/);
});

test('lista de ignorados segue a linguagem e deixa fora da imagem o que o Malhiva põe na pasta',()=>{
  const lines=(profile)=>defaultIgnore(profile).trimEnd().split('\n');
  const fromMalhiva=['**/Dockerfile','**/Dockerfile.*','**/.dockerignore','compose*.y*ml',guideName,'*.malhiva','tls/**/*.pem'];
  const compiled={java:['target','build','.gradle'],dotnet:['**/bin','**/obj'],rust:['target'],kotlin:['build','.gradle']};
  for(const profile of Object.keys(profiles)) {
    const list=lines(profile);
    for(const pattern of ['.env','.env.*','*.pem','*.key',...fromMalhiva]) assert.ok(list.includes(pattern),profile+': '+pattern);
    assert.equal(list.includes('!.env.example'),profile!=='static',profile);
    assert.deepEqual(['target','build','.gradle','**/bin','**/obj'].filter(f=>list.includes(f)),compiled[profile]??[],profile);
  }
});

test('PHP garante o unzip antes do composer install, em Apache e FPM',()=>{
  for(const variant of profiles.php.variants)
    assert.match(renderRecipe(defaults('php',variant)),/\nRUN command -v unzip \|\| \(if command -v apk [^\n]* apk add --no-cache unzip; else apt-get [^\n]* unzip [^\n]*\)\n[^]*\nRUN composer install /,variant);
  assert.doesNotMatch(renderRecipe({...defaults('php'),install:''}),/unzip/);
});

test('API e Worker compartilham o Dockerfile, não dependem um do outro, e sobrevivem salvar/abrir',()=>{
  const server=api();
  const worker={...service('worker','worker',0,0),mode:'build',command:'exec python -m pythonping.worker',
    appBuild:{...emptyBuild,source:'shared',serviceId:'api'}};
  const p=project(server,worker);
  assert.deepEqual(readProjectFile(writeProjectFile(p)),p);
  assert.deepEqual(validate(p),[]);
  const files=generate(p);
  assert.deepEqual(Object.keys(files).filter(k=>k.startsWith('Dockerfile')),['Dockerfile.malhiva.api','Dockerfile.malhiva.api.dockerignore']);
  const c=parse(files['compose.yaml']);
  assert.deepEqual(c.services.api.build,{context:'.',dockerfile:'Dockerfile.malhiva.api'});
  assert.deepEqual(c.services.worker.build,c.services.api.build);
  // One image name for both would restart them without a change and clash with other projects.
  for(const name of ['api','worker'])for(const key of ['image','pull_policy'])assert.equal(c.services[name][key],undefined,name+' '+key);
  assert.deepEqual(c.services.worker.command,['sh','-ec','exec python -m pythonping.worker']);
  assert.equal(c.services.worker.depends_on,undefined);
  const packet=composePackage(p,files);
  assert.equal(packet.buildFlag,true);
  assert.deepEqual(packet.buildInputs,['./ (código do projeto)']);
  assert.ok(packet.makeZip().size>0);
});

test('exemplo de comando acompanha a linguagem do build reaproveitado, no Worker e na Tarefa pontual',()=>{
  assert.equal(commandExample('node',false),'exec node dist/worker.js');
  assert.equal(commandExample('node',true),'exec node dist/migrate.js');
  assert.equal(commandExample('python',false),'exec python -m pythonping.worker');
  for(const profile of [...Object.keys(profiles),undefined])for(const task of [false,true])
    assert.equal(/python/.test(commandExample(profile,task)),profile==='python',profile);
});

test('Dockerfile próprio não é sobrescrito e aparece como entrada necessária',()=>{
  const server={...api(),context:'./backend',appBuild:{...emptyBuild,source:'existing',dockerfile:'docker/Dockerfile.prod'}};
  const p=project(server), files=generate(p);
  assert.deepEqual(parse(files['compose.yaml']).services.api.build,
    {context:'./backend',dockerfile:'docker/Dockerfile.prod'});
  assert.equal(Object.keys(files).length,2);
  assert.deepEqual(composePackage(p,files).buildInputs,['./backend/ (código do projeto)','./backend/docker/Dockerfile.prod (Dockerfile existente)']);
});

test('bloqueia traversal, referência quebrada e custom vazio; não altera projetos legados',()=>{
  const server=api();
  const worker={...service('worker','worker',0,0),mode:'build',command:'echo ok',
    appBuild:{...emptyBuild,source:'shared',serviceId:'apagado'}};
  assert.equal(Object.keys(generate(project(worker))).length,0);
  assert.ok(validate(project({...server,context:'../fora'})).some(i=>i.level==='error'));
  assert.ok(validate(project({...server,appBuild:{...emptyBuild,source:'custom'}})).some(i=>i.level==='error'));
  assert.deepEqual(validate(readProjectFile(writeProjectFile(demo()))),[]);
});

test('sugestão inspeciona só nomes; versão de runtime PHP-FPM gera erro em rota HTTP',()=>{
  assert.deepEqual(detectFolder(['package.json','next.config.mjs','pnpm-lock.yaml']).variant,'Next.js');
  assert.equal(detectFolder(['requirements.txt','pythonping/api.py']).entry,'pythonping/api.py');
  const proxy=service('caddy','caddy',0,0);
  const php=defaults('php','Laravel / FPM');
  const server={...api(),port:9000,appBuild:{...emptyBuild,source:'guided',content:renderRecipe(php),recipe:php}};
  const p={...project(proxy,server),links:[{id:'route',from:'caddy',to:'api',kind:'route'}]};
  assert.ok(validate(p).some(i=>i.level==='error'&&i.text.includes('FastCGI')));
});

test('composer.json indica PHP mesmo com Vite ou package.json; projetos só de JavaScript não mudam',()=>{
  const vite=['package.json','vite.config.js','resources/js/app.js'];
  const hint=(...paths)=>{const {profile,variant}=detectFolder(paths);return [profile,variant];};
  assert.deepEqual(hint('artisan','composer.json','composer.lock',...vite),['php','Laravel / Apache']);
  assert.deepEqual(hint('composer.json','package.json','webpack.config.js'),['php','Symfony / Apache']);
  assert.deepEqual(hint(...vite),['static','React / Vite']);
  assert.deepEqual(hint('angular.json','package.json'),['static','Angular']);
  assert.deepEqual(hint('package.json'),['node',undefined]);
});

test('cartão mostra a tecnologia do build em vez de sempre Node.js',()=>{
  const label=(appBuild)=>buildLabel({...service('api','api',0,0),mode:'build',appBuild});
  const guided=(profile)=>{const recipe=defaults(profile);return {...emptyBuild,source:'guided',content:renderRecipe(recipe),recipe};};
  const custom=(content)=>({...emptyBuild,source:'custom',content});
  assert.deepEqual(Object.keys(profiles).map(p=>label(guided(p))),
    ['Python','Node.js','React','PHP','Java','.NET','Go','Ruby','Rust','Kotlin']);
  assert.equal(label(custom(renderRecipe(defaults('php')))),'PHP');
  assert.equal(label(custom('FROM --platform=linux/amd64 python:3.13-slim AS base\nFROM base\n')),'Python');
  assert.equal(label(custom('FROM registro.exemplo/base:1\n')),undefined);
  assert.equal(label(emptyBuild),undefined);
  assert.equal(label(undefined),'Node.js');
});

const guidedCard = (id, recipe) => ({...service('api',id,0,0),port:recipe.port,mode:'build',
  appBuild:{...emptyBuild,source:'guided',content:renderRecipe(recipe),recipe}});
const linkTo = (from, to, kind='uses') => ({id:from+'-'+to+'-'+kind,from,to,kind});
const warnings = (services, links) => validate({title:'Drivers',services,links}).filter(i=>i.level==='warn');

test('driver marcado entra no Dockerfile antes das dependências; sem marcar, nada muda',()=>{
  assert.deepEqual(Object.keys(drivers),['php','python','ruby','rust']);
  const dependencies={php:'RUN composer install',python:'RUN pip install',ruby:'&& bundle install',rust:'COPY --from=builder'};
  for(const [profile,options] of Object.entries(drivers)) {
    assert.equal(renderRecipe(withDrivers(defaults(profile),[])),renderRecipe(defaults(profile)));
    for(const [kind,{install}] of Object.entries(options)) {
      const output=renderRecipe(withDrivers(defaults(profile),[kind]));
      const at=output.indexOf(install);
      assert.ok(at>0&&at<output.indexOf(dependencies[profile]),profile+': '+kind);
    }
  }
  const php=renderRecipe(withDrivers(defaults('php'),['mongo','mysql']));
  assert.match(php,/\nCOPY --from=mlocati\/php-extension-installer:2 [^\n]+\nRUN install-php-extensions pdo_mysql mongodb\n/);
  const python=renderRecipe(withDrivers(defaults('python'),['mysql','postgres']));
  assert.equal(python.match(/ gcc /g).length,1);
  const rust=renderRecipe(withDrivers(defaults('rust'),['postgres']));
  assert.ok(rust.indexOf('libpq5')>rust.indexOf('FROM debian'));
  assert.ok(rust.indexOf('pkg-config libpq-dev')>0 && rust.indexOf('libpq-dev')<rust.indexOf('RUN cargo build'));
  const rustMysql = renderRecipe(withDrivers(defaults('rust'),['mysql']));
  assert.ok(rustMysql.indexOf('default-libmysqlclient-dev')<rustMysql.indexOf('RUN cargo build'));
  assert.ok(rustMysql.indexOf('libmariadb3')>rustMysql.indexOf('FROM debian'));
  assert.throws(()=>renderRecipe(withDrivers({...defaults('rust'),builder:'rust:1-alpine'},['postgres'])),/slim/);
});

test('trocar a linguagem descarta drivers que ela não usa; Alpine só funciona no PHP',()=>{
  assert.deepEqual(withDrivers(defaults('python'),['mongo','mysql','postgres']).drivers,['postgres','mysql']);
  assert.ok(!('drivers' in withDrivers({...defaults('node'),drivers:['mysql']},['mysql'])));
  assert.throws(()=>renderRecipe(withDrivers({...defaults('python'),builder:'python:3.13-alpine'},['mysql'])),/slim/);
  assert.match(renderRecipe(withDrivers({...defaults('php'),runtime:'php:8.4-fpm-alpine'},['mysql'])),/install-php-extensions pdo_mysql/);
});

test('validação critica o driver que falta, sem impedir a geração',()=>{
  const php=(...kinds)=>guidedCard('loja',withDrivers(defaults('php'),kinds));
  const mongo=service('mongo','banco',0,0), links=[linkTo('loja','banco'),linkTo('loja','banco','healthy')];
  const [issue,...others]=warnings([php(),mongo],links);
  assert.deepEqual(others,[]);
  assert.equal(issue.serviceId,'loja');
  assert.equal(issue.text,'loja → banco: a imagem do PHP não traz o driver do MongoDB. Marque MongoDB em Drivers, no cartão loja.');
  assert.ok(generate({title:'Drivers',services:[php(),mongo],links})['compose.yaml']);
  assert.deepEqual(warnings([php('mongo'),mongo],links),[]);
  assert.equal(warnings([php('mysql'),mongo],links).length,1);
  assert.deepEqual(warnings([php(),mongo],[]),[]);
});

test('crítica do driver depende da linguagem e aponta para o cartão dono do build',()=>{
  const mysql=service('mysql','banco',0,0), links=[linkTo('api','banco')];
  const text=(profile)=>warnings([guidedCard('api',defaults(profile)),mysql],links).map(i=>i.text);
  assert.deepEqual(text('python'),['api → banco: se o projeto usa mysqlclient, marque MySQL em Drivers, no cartão api. Com PyMySQL ou mysql-connector-python, ignore este aviso.']);
  for(const profile of Object.keys(profiles)) assert.equal(text(profile).length,drivers[profile]?1:0,profile);
  const custom={...guidedCard('api',defaults('php')),appBuild:{...emptyBuild,source:'custom',content:renderRecipe(defaults('php'))}};
  assert.deepEqual(warnings([custom,mysql],links),[]);
  const worker={...service('worker','fila',0,0),mode:'build',command:'php artisan queue:work',appBuild:{...emptyBuild,source:'shared',serviceId:'api'}};
  const shared=warnings([guidedCard('api',defaults('php')),worker,mysql],[linkTo('fila','banco'),...links]);
  assert.deepEqual(shared.map(i=>[i.serviceId,i.text.includes('no cartão api')]),[['api',true]]);
});

test('projeto salvo guarda os drivers e recusa os que a linguagem não tem',()=>{
  const file=(recipe)=>writeProjectFile(project({...guidedCard('api',defaults('php')),appBuild:{...emptyBuild,source:'guided',content:'FROM php',recipe}}));
  const saved=withDrivers(defaults('php'),['mongo','redis']);
  assert.deepEqual(readProjectFile(file(saved)).services[0].appBuild.recipe,saved);
  for(const drivers of [['oracle'],['toString'],[['mysql']],'mysql',{}]) assert.throws(()=>readProjectFile(file({...defaults('php'),drivers})),/inválidos/);
  assert.throws(()=>readProjectFile(file({...defaults('node'),drivers:['mysql']})),/inválidos/);
});
