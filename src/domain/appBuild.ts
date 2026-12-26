import type { Kind, Project, Service } from './model.ts';
import { imageLabel } from './imageCatalog.ts';

export type AppBuild = {
  source: 'existing' | 'guided' | 'custom' | 'shared';
  dockerfile: string;
  content: string;
  ignore: string;
  serviceId: string;
  recipe?: Recipe;
};

export const canPrepare = (kind: Service['kind']) => ['api', 'worker', 'frontend', 'migrate'].includes(kind);
export const emptyBuild: AppBuild = { source: 'existing', dockerfile: 'Dockerfile', content: '', ignore: '', serviceId: '' };

const part = /^[\p{L}\p{N}_. -]+$/u;
const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
export function buildPath(value: string, dot = false) {
  return (dot && value === '.') || value.replace(/^\.\//, '').split('/').every(
    (piece) => part.test(piece) && piece !== '.' && piece !== '..' &&
      !reserved.test(piece) && !/^[ ]|[. ]$/.test(piece),
  );
}
const line = (value: string) => !/[\r\n\x00]/.test(value);
const ref = (value: string) => /^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,250}$/.test(value);
export const generatedDockerfile = (service: Service) => 'Dockerfile.malhiva.' + service.name;
export const joinBuildPath = (context: string, file: string) => {
  const root = context.replace(/^\.\//, '');
  return root === '.' ? file : root + '/' + file;
};
export const activeBuild = (s: Service) => s.mode === 'build' ? s.appBuild : undefined;

export function buildOwner(project: Project, service: Service) {
  const plan = activeBuild(service);
  if (plan?.source !== 'shared') return service;
  return project.services.find((s) =>
    s.id === plan.serviceId && s.id !== service.id && activeBuild(s) && s.appBuild?.source !== 'shared');
}

export function buildSpec(project: Project, service: Service) {
  const owner = buildOwner(project, service);
  const plan = owner && activeBuild(owner);
  if (!owner || !plan) return undefined;
  const generated = plan.source !== 'existing';
  const dockerfile = generated ? generatedDockerfile(owner) : plan.dockerfile;
  return {
    owner, plan, generated,
    context: owner.context === '.' || owner.context.startsWith('./') ? owner.context : './' + owner.context,
    dockerfile, output: joinBuildPath(owner.context, dockerfile),
  };
}

export function buildError(project: Project, service: Service): string | undefined {
  const plan = activeBuild(service);
  if (!plan) return;
  if (!canPrepare(service.kind)) return 'a origem de código não é compatível com este cartão.';
  if (plan.source === 'shared') {
    if (!buildOwner(project, service)) return 'o cartão de origem do build não existe ou não tem um Dockerfile próprio.';
    if (service.kind === 'worker' && !service.command.trim()) return 'informe o comando do Worker ao reutilizar um build.';
    return;
  }
  if (!buildPath(service.context, true)) return 'use um contexto relativo ao Compose, sem .. (por exemplo: . ou ./app).';
  if (plan.source === 'existing' && !buildPath(plan.dockerfile)) return 'informe o caminho do Dockerfile relativo à pasta do código.';
  if (plan.source !== 'existing' && (!plan.content.trim() || !/^FROM\s+\S/im.test(plan.content) || plan.content.includes('\0')))
    return 'o Dockerfile precisa ter pelo menos uma instrução FROM.';
  if (plan.content.length > 40000 || plan.ignore.length > 8000) return 'o Dockerfile ou a lista de arquivos ignorados é grande demais.';
}

export type ProfileId = 'python'|'node'|'static'|'php'|'java'|'dotnet'|'go'|'ruby'|'rust'|'kotlin';
export type Recipe = {
  profile: ProfileId;
  variant: string;
  builder: string;
  runtime: string;
  entry: string;
  output: string;
  install: string;
  build: string;
  start: string;
  port: number;
  drivers?: Kind[];
};
// `worker` is the variant suggested on Worker cards, which don't serve HTTP. Without it, the first one is used.
type Profile = { label: string; hint: string; variants: string[]; worker?: string };
export const profiles: Record<ProfileId, Profile> = {
  python: { label:'Python', hint:'requirements.txt e módulo de início', variants:['Flask','FastAPI','Django','Script Python'], worker:'Script Python' },
  node: { label:'Node.js / TypeScript', hint:'package.json e scripts do projeto', variants:['Express','NestJS','Next.js','Node.js'], worker:'Node.js' },
  static: { label:'Frontend estático', hint:'Arquivos prontos, sem servidor Node em execução', variants:['React / Vite','Vue / Vite','Angular','HTML / CSS'] },
  php: { label:'PHP', hint:'Composer; Apache ou PHP-FPM', variants:['Laravel / Apache','Symfony / Apache','Laravel / FPM','Symfony / FPM'] },
  java: { label:'Java', hint:'Spring Boot, Maven ou Gradle', variants:['Spring Boot / Maven','Spring Boot / Gradle'] },
  dotnet: { label:'.NET / C#', hint:'Projeto .csproj e DLL publicada', variants:['ASP.NET Core','Worker Service'], worker:'Worker Service' },
  go: { label:'Go', hint:'go.mod e pacote principal', variants:['net/http','Gin','Fiber'] },
  ruby: { label:'Ruby', hint:'Bundler; servidor Puma ou Sidekiq', variants:['Rails / Puma','Sidekiq'], worker:'Sidekiq' },
  rust: { label:'Rust', hint:'Cargo e binário compilado', variants:['Axum','Actix Web','Sem framework'], worker:'Sem framework' },
  kotlin: { label:'Kotlin', hint:'Ktor, Gradle e JAR executável', variants:['Ktor / Gradle'] },
};
// Short name for messages and cards: "Node.js / TypeScript" becomes "Node.js".
export const languageName = (profile: ProfileId) => profiles[profile].label.split(' / ')[0];

// Files that using Malhiva adds to the project: the export, the saved project and the certificates of a proxy.
// No application reads them, and a static site would publish them, private key included.
const malhivaFiles = ['**/Dockerfile','**/Dockerfile.*','**/.dockerignore','compose*.y*ml','LEIA-ME-MALHIVA.txt','*.malhiva','tls/**/*.pem'];
// Folders compiled on the developer's computer. The image compiles the code again, so copying them only slows the build.
const compiledFolders: Partial<Record<ProfileId, string[]>> = {
  java: ['target','build','.gradle'],
  dotnet: ['**/bin','**/obj'],
  rust: ['target'],
  kotlin: ['build','.gradle'],
};
// Suggested .dockerignore. Some builds read .env.example, but a static site would only publish it.
export const defaultIgnore = (profile: ProfileId) => listing('.git','.env','.env.*',profile==='static'?'':'!.env.example',
  'node_modules','.venv','__pycache__','*.pem','*.key',...(compiledFolders[profile] ?? []),...malhivaFiles);

// Some language images can't talk to a data service until its client library is installed.
// Languages missing here ship their drivers as regular project dependencies.
export type Driver = {
  install: string; // PHP extensions, or Debian packages for the other languages.
  buildPackages?: string; // Native libraries needed in a separate compilation stage.
  libs?: string; // Project libraries that use the driver. Absent when every project needs it.
  free?: string; // Alternatives that work without it.
};
export const drivers: Partial<Record<ProfileId, Partial<Record<Kind, Driver>>>> = {
  php: {
    mysql: { install:'pdo_mysql' },
    postgres: { install:'pdo_pgsql' },
    mongo: { install:'mongodb' },
    firebird: { install:'pdo_firebird' },
    redis: { install:'redis', libs:'PhpRedis', free:'Predis' },
    memcached: { install:'memcached' },
    rabbitmq: { install:'amqp sockets' },
  },
  python: {
    postgres: { install:'gcc libc6-dev libpq-dev', libs:'psycopg2 ou psycopg', free:'psycopg2-binary, psycopg[binary] ou asyncpg' },
    mysql: { install:'gcc libc6-dev pkg-config default-libmysqlclient-dev', libs:'mysqlclient', free:'PyMySQL ou mysql-connector-python' },
    firebird: { install:'libfbclient2', libs:'firebird-driver ou fdb', free:'firebirdsql' },
  },
  ruby: {
    mysql: { install:'default-libmysqlclient-dev', libs:'mysql2', free:'trilogy' },
    firebird: { install:'firebird-dev', libs:'fb' },
  },
  rust: {
    postgres: { install:'libpq5', buildPackages:'pkg-config libpq-dev', libs:'Diesel', free:'SQLx ou tokio-postgres' },
    mysql: { install:'libmariadb3', buildPackages:'pkg-config default-libmysqlclient-dev', libs:'Diesel', free:'SQLx' },
  },
};
// Keeps only the drivers that exist for the recipe's language, always in the same order.
export function withDrivers(recipe: Recipe, kinds: readonly Kind[] = []): Recipe {
  const { drivers: _previous, ...rest } = recipe;
  const chosen = (Object.keys(drivers[recipe.profile] ?? {}) as Kind[]).filter((kind) => kinds.includes(kind));
  return chosen.length ? { ...rest, drivers: chosen } : rest;
}
export function defaults(profile: ProfileId, chosen?: string, worker = false): Recipe {
  const { variants, worker: workerVariant } = profiles[profile];
  const variant = chosen ?? (worker && workerVariant || variants[0]);
  const r: Recipe = { profile, variant, builder:'', runtime:'', entry:'', output:'', install:'', build:'', start:'', port:0 };
  switch (profile) {
    case 'python':
      return { ...r, builder:'python:3.13-slim', entry: variant === 'FastAPI' ? 'main:app' : variant === 'Django' ? 'projeto.wsgi:application' : 'app.py',
        install:'pip install --no-cache-dir -r requirements.txt', port:worker ? 0 : 8000 };
    case 'node':
      return { ...r, builder:'node:24-alpine', install:'npm ci', build:/NestJS|Next\.js/.test(variant)?'npm run build':'',
        start:variant === 'Next.js' && !worker ? 'npm run start -- --hostname 0.0.0.0' : 'npm start', port:worker?0:3000 };
    case 'static':
      return { ...r, builder:variant === 'HTML / CSS' ? '' : 'node:24-alpine', runtime:'nginx:alpine',
        output:variant === 'Angular' ? 'dist/meu-app/browser' : variant === 'HTML / CSS' ? 'public' : 'dist',
        install:variant === 'HTML / CSS' ? '' : 'npm ci', build:variant === 'HTML / CSS' ? '' : 'npm run build', port:80 };
    case 'php':
      return { ...r, builder:'composer:2', runtime:variant.endsWith('FPM')?'php:8.4-fpm':'php:8.4-apache',
        install:'composer install --no-dev --no-interaction --prefer-dist', port:variant.endsWith('FPM')?9000:80 };
    case 'java':
    case 'kotlin': {
      const gradle = variant.endsWith('Gradle');
      return { ...r, builder:gradle?'gradle:8-jdk21':'maven:3-eclipse-temurin-21',runtime:'eclipse-temurin:21-jre',
        build:profile==='kotlin'?'gradle buildFatJar --no-daemon':gradle?'gradle bootJar --no-daemon':'mvn -B -DskipTests package',
        output:gradle?'build/libs/app.jar':'target/app.jar', port:worker?0:8080 };
    }
    case 'dotnet':
      return { ...r, builder:'mcr.microsoft.com/dotnet/sdk:10.0', runtime:variant==='Worker Service'?'mcr.microsoft.com/dotnet/runtime:10.0':'mcr.microsoft.com/dotnet/aspnet:10.0',
        entry:'App.csproj', output:'App.dll', port:variant==='Worker Service'||worker?0:8080 };
    case 'go':
      return { ...r, builder:'golang:1-alpine', runtime:'alpine:3', entry:'.', install:'go mod download', port:worker?0:8080 };
    case 'ruby':
      return { ...r, builder:'ruby:3.4-slim',
        install:'bundle config set without development test && bundle install',
        start:variant==='Sidekiq'?'bundle exec sidekiq':'bundle exec puma -b tcp://0.0.0.0:3000',port:variant==='Sidekiq'||worker?0:3000 };
    case 'rust':
      return { ...r, builder:'rust:1-bookworm', runtime:'debian:bookworm-slim',
        entry:'app', build:'cargo build --locked --release --bin app', port:worker?0:8080 };
  }
}

export function isRecipe(value: unknown): value is Recipe {
  if (!value || typeof value !== 'object') return false;
  const r = value as Recipe;
  return Object.hasOwn(profiles, r.profile) && profiles[r.profile].variants.includes(r.variant) &&
    [r.builder,r.runtime,r.entry,r.output,r.install,r.build,r.start].every(v => typeof v === 'string' && v.length <= 3000) &&
    Number.isInteger(r.port) && r.port >= 0 && r.port <= 65535 &&
    (r.drivers === undefined || (Array.isArray(r.drivers) &&
      r.drivers.every(kind => typeof kind === 'string' && Object.hasOwn(drivers[r.profile] ?? {}, kind))));
}

const copy = (from: string, to: string, stage = '') => 'COPY ' + (stage ? '--from='+stage+' ' : '') + JSON.stringify([from,to]);
const run = (command: string) => command ? 'RUN '+command : '';
const cmd = (words: string[]) => 'CMD '+JSON.stringify(words);
const shell = (start: string) => start ? cmd(['sh','-c','exec '+start]) : '';
const listing = (...lines: string[]) => lines.filter(Boolean).join('\n')+'\n';
const q = (s: string) => "'" + s.replace(/'/g, "'\"'\"'") + "'";
const apt = (packages: string) => packages &&
  'RUN apt-get update && apt-get install -y --no-install-recommends '+packages+' && rm -rf /var/lib/apt/lists/*';
const staged = (r: Recipe, build: string, file: string, launcher: string, env = '', packages = '', buildPackages = '') =>
  listing('FROM '+r.builder+' AS builder',apt(buildPackages),'WORKDIR /src',copy('.', '.'),run(r.install),run(build),
    'FROM '+r.runtime,apt(packages),'WORKDIR /app',copy(file, '/app/', 'builder'),env,r.port?'EXPOSE '+r.port:'',launcher);

export function renderRecipe(r: Recipe): string {
  if (!isRecipe(r) || [...[r.builder,r.runtime,r.entry,r.output,r.install,r.build,r.start]].some(v => !line(v)))
    throw new Error('Use uma linha por campo de comando.');
  const requiredBase = r.profile !== 'static' || r.variant !== 'HTML / CSS';
  if ((requiredBase && !ref(r.builder)) || (['static','php','java','dotnet','go','rust','kotlin'].includes(r.profile) && !ref(r.runtime)))
    throw new Error('Informe uma imagem base válida.');
  const expose = r.port ? 'EXPOSE '+r.port : '';
  const overrides = shell(r.start);
  const file = (name: string) => { if (!buildPath(name)) throw new Error('Informe um caminho relativo válido, sem .. .'); return name.replace(/^\.\//,''); };
  const selected = (r.drivers ?? []).map((kind) => drivers[r.profile]![kind]!);
  const uniquePackages = (items: string[]) => [...new Set(items.flatMap(item => item.split(' ')).filter(Boolean))].join(' ');
  const packages = uniquePackages(selected.map(driver => driver.install));
  const buildPackages = uniquePackages(selected.map(driver => driver.buildPackages ?? ''));
  if (packages && r.profile !== 'php' && [r.builder,r.runtime].some(image => /alpine/i.test(image)))
    throw new Error('Os drivers usam pacotes do Debian. Troque a imagem Alpine por uma versão slim ou desmarque os drivers.');
  switch (r.profile) {
    case 'python': {
      let start: string[];
      if (r.variant === 'FastAPI') {
        if (!/^\w+(\.\w+)*:\w+$/.test(r.entry)) throw new Error('Informe o módulo ASGI, por exemplo main:app.');
        start = ['python','-m','uvicorn',r.entry,'--host','0.0.0.0','--port',String(r.port || 8000)];
      } else if (r.variant === 'Django') {
        if (!/^\w+(\.\w+)*:\w+$/.test(r.entry)) throw new Error('Informe o módulo WSGI, por exemplo projeto.wsgi:application.');
        start = ['python','-m','gunicorn','--bind','0.0.0.0:'+String(r.port||8000),r.entry];
      } else {
        const path = file(r.entry);
        if (!/^(?:[a-zA-Z_]\w*\/)*[a-zA-Z_]\w*\.py$/.test(path)) throw new Error('Escolha um arquivo .py com nome de módulo válido.');
        start = ['python','-m',path.slice(0,-3).replace(/\//g,'.')];
      }
      // Copy the source before installing so local requirements are also supported.
      return listing('FROM '+r.builder,'ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1',apt(packages),'WORKDIR /app',copy('.','.'),run(r.install),run(r.build),expose,overrides||cmd(start));
    }
    case 'node':
      return listing('FROM '+r.builder,'WORKDIR /app',copy('.','.'),run(r.install),run(r.build),
        'ENV NODE_ENV=production HOST=0.0.0.0 HOSTNAME=0.0.0.0'+(r.port?' PORT='+r.port:''),expose,overrides||cmd(['npm','start']));
    case 'static': {
      const output=r.output==='.' ? '.' : file(r.output);
      const caddy = /(?:^|\/)caddy(?=[:@]|$)/.test(r.runtime);
      if (!caddy && !/(?:^|\/)nginx(?=[:@]|$)/.test(r.runtime))
        throw new Error('O perfil estático usa uma imagem Nginx ou Caddy. Para outro servidor, personalize o Dockerfile.');
      const serverConfig = caddy
        ? "RUN printf '%s\\n' ':80 {' '  root * /srv' '  try_files {path} /index.html' '  file_server' '}' > /etc/caddy/Caddyfile"
        : "RUN printf '%s\\n' 'server { listen 80; root /usr/share/nginx/html; location / { try_files $uri $uri/ /index.html; } }' > /etc/nginx/conf.d/default.conf";
      return listing(requiredBase?'FROM '+r.builder+' AS builder':'',requiredBase?'WORKDIR /src':'',requiredBase?copy('.','.'):'',requiredBase?run(r.install):'',
        requiredBase?run(r.build):'','FROM '+r.runtime,
        copy((requiredBase?'/src/':'')+output+'/', caddy?'/srv/':'/usr/share/nginx/html/', requiredBase?'builder':''),
        serverConfig,
        'EXPOSE 80',overrides);
    }
    case 'php': {
      const apache = r.variant.endsWith('Apache');
      // Composer needs unzip to open the packages. Alpine images ship it; the Debian PHP images don't.
      const unzip = r.install && 'command -v unzip || (if command -v apk >/dev/null; then apk add --no-cache unzip; else apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*; fi)';
      return listing('FROM '+r.builder+' AS composer','FROM '+r.runtime,'WORKDIR /var/www/html',run(unzip),
        packages && copy('/usr/bin/install-php-extensions','/usr/local/bin/','mlocati/php-extension-installer:2'),
        packages && run('install-php-extensions '+packages),
        copy('/usr/bin/composer','/usr/local/bin/composer','composer'),copy('.','.'),
        apache?"RUN a2enmod rewrite && sed -i 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/000-default.conf && printf '%s\\n' '<Directory /var/www/html/public>' 'AllowOverride All' 'Require all granted' '</Directory>' > /etc/apache2/conf-enabled/malhiva.conf":'',
        run(r.install),run(r.build),'RUN chown -R www-data:www-data /var/www/html',apache?'EXPOSE 80':'EXPOSE 9000',overrides);
    }
    case 'java':
    case 'kotlin':
      return staged(r,r.build,'/src/'+file(r.output),overrides||cmd(['java','-jar','/app/'+file(r.output).split('/').at(-1)]));
    case 'dotnet':
      return staged(r,r.build || 'dotnet publish '+q(file(r.entry))+' -c Release -o /out','/out/',overrides||cmd(['dotnet',file(r.output)]),
        r.port?'ENV ASPNETCORE_URLS=http://0.0.0.0:'+r.port:'');
    case 'go':
      return staged(r,r.build || 'CGO_ENABLED=0 go build -o /tmp/app '+q(r.entry==='.'?'.':'./'+file(r.entry)),'/tmp/app',overrides||cmd(['/app/app']));
    case 'ruby':
      return listing('FROM '+r.builder,'WORKDIR /app','ENV RAILS_ENV=production',
        apt('build-essential libpq-dev pkg-config'+(packages && ' '+packages)),
        copy('.','.'),run(r.install),run(r.build),expose,overrides||cmd(['bundle','exec','puma']));
    case 'rust': {
      const bin=file(r.entry);
      if (bin.includes('/')) throw new Error('Informe o nome do binário Cargo, sem pasta.');
      return staged(r,r.build,'/src/target/release/'+bin,overrides||cmd(['/app/'+bin]),'',packages,buildPackages);
    }
  }
}

export function sharedWorkerCommand(profile: ProfileId, entry: string) {
  const path = entry.trim().replace(/\\/g,'/').replace(/^\.\//,'');
  if (profile==='python') {
    if (!/^(?:[a-zA-Z_]\w*\/)*[a-zA-Z_]\w*\.py$/.test(path))
      throw new Error('Informe um arquivo Python, como pythonping/worker.py.');
    return 'exec python -m '+path.slice(0,-3).replace(/\//g,'.');
  }
  if (profile==='node') {
    if (!buildPath(path) || !/\.(?:js|mjs|cjs)$/.test(path))
      throw new Error('Informe o arquivo JavaScript que o Node executa, como dist/worker.js.');
    return 'exec node '+q(path);
  }
  return '';
}
// Example for the command field of a card that reuses another card's build, in the language of that build.
// The language is unknown until a card is chosen, and when that card has its own Dockerfile.
export function commandExample(profile: ProfileId | undefined, task: boolean) {
  const name = task ? 'migrate' : 'worker';
  switch (profile) {
    case 'python': return 'exec python -m pythonping.'+name;
    case 'node': return 'exec node dist/'+name+'.js';
    case 'php': return 'exec php artisan '+(task ? 'migrate --force' : 'queue:work');
    case 'ruby': return 'exec bundle exec '+(task ? 'rails db:migrate' : 'sidekiq');
    case 'java':
    case 'kotlin': return 'exec java -jar /app/app.jar '+name;
    case 'dotnet': return 'exec dotnet App.dll '+name;
    case 'go':
    case 'rust': return 'exec /app/app '+name;
    default: return 'O comando que você usaria no terminal';
  }
}

// Technology shown on the card, or undefined when the Dockerfile gives no clue.
export function buildLabel(service: Service): string | undefined {
  const plan = activeBuild(service);
  if (!plan) return 'Node.js'; // Projects without a build plan use the automatic Node.js Dockerfile.
  if (plan.recipe) {
    const { profile, variant } = plan.recipe;
    return profile === 'static' ? variant.split(' / ')[0] : languageName(profile);
  }
  return Array.from(plan.content.matchAll(/^FROM\s+(?:--\S+\s+)*(\S+)/gim), ([, base]) => imageLabel(base)).filter(Boolean).at(-1);
}

export type FolderHints = { profile?: ProfileId; variant?: string; entry?: string; dockerfile?: string; lock?: string };
export function detectFolder(paths: readonly string[]): FolderHints {
  const files = new Set(paths);
  const match = (pattern: RegExp) => paths.find(p=>pattern.test(p));
  if (files.has('requirements.txt') || files.has('manage.py')) return files.has('manage.py')
    ? {profile:'python',variant:'Django',entry:match(/^[^/]+\/wsgi\.py$/)?.replace(/\/wsgi\.py$/,'.wsgi:application'),dockerfile:files.has('Dockerfile')?'Dockerfile':undefined}
    : {profile:'python',entry:match(/^app\.py$|^main\.py$|^[^/]+\/api\.py$/),dockerfile:files.has('Dockerfile')?'Dockerfile':undefined};
  let result: FolderHints = {};
  // PHP projects often carry front-end tooling (Laravel ships with Vite), so composer.json comes first.
  if (files.has('composer.json')) result = {profile:'php',variant:files.has('artisan')?'Laravel / Apache':'Symfony / Apache'};
  else if (files.has('angular.json')) result = {profile:'static',variant:'Angular'};
  else if (match(/^vite\.config\./)) result = {profile:'static',variant:match(/\.vue$/)?'Vue / Vite':'React / Vite'};
  else if (files.has('package.json')) result = {profile:'node',variant:match(/^next\.config\./)?'Next.js':files.has('nest-cli.json')?'NestJS':undefined};
  else if (files.has('go.mod')) result = {profile:'go'};
  else if (files.has('Cargo.toml')) result = {profile:'rust'};
  else if (files.has('Gemfile')) result = {profile:'ruby'};
  else if (match(/^[^/]+\.csproj$/)) result = {profile:'dotnet',entry:match(/^[^/]+\.csproj$/)};
  else if (files.has('build.gradle.kts') && match(/\.kt$/)) result = {profile:'kotlin'};
  else if (files.has('pom.xml') || files.has('build.gradle') || files.has('build.gradle.kts'))
    result = {profile:'java',variant:files.has('pom.xml')?'Spring Boot / Maven':'Spring Boot / Gradle'};
  else if (files.has('index.html')) result = {profile:'static',variant:'HTML / CSS',entry:'.'};
  return {...result,dockerfile:files.has('Dockerfile')?'Dockerfile':undefined,
    lock:files.has('package-lock.json')?'npm ci':files.has('pnpm-lock.yaml')?'corepack enable && pnpm install --frozen-lockfile':
      files.has('yarn.lock')?'corepack enable && yarn install':files.has('package.json')?'npm install':undefined};
}
