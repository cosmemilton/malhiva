import {
  type Project,
  defaultWine,
  wineExe,
  proxy,
  defaultProxy,
  presets,
  defaultSchedule,
  emptyRuntime,
  sensitiveRuntimeName,
  scheduleTarget,
  runtimeVolumePath,
  normalizeRuntimePath,
  maxReplicas,
  replicaCount,
} from './model.ts';
import { postgresInitDirectory, postgresScriptExtension, supportsPostgresInit } from './postgresInit.ts';
import { lacksRabbitPanel, rabbitImage } from './rabbitPanel.ts';

import { activeBuild, buildError, buildSpec, drivers, languageName } from './appBuild.ts';

const publicHostname =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/i;

const validExePath = (value: string) =>
  /\.exe$/i.test(value) &&
  value
    .split('/')
    .every((part) => /^[\p{L}\p{N}_-][\p{L}\p{N}_. -]*$/u.test(part) && !/[. ]$/.test(part));

const envName = /^[A-Z][A-Z0-9_]*$/;

const validMountSegments = (v: string) =>
  v
    .split('/')
    .every((s) => s.length > 0 && s !== '.' && s !== '..' && !/[\x00-\x1f$:*?"<>|]/.test(s));

const validHostPath = (v: string) =>
  v.startsWith('./')
    ? validMountSegments(v.slice(2))
    : /^[a-z]:\//i.test(v)
      ? validMountSegments(v.slice(3))
      : v.startsWith('/') && validMountSegments(v.slice(1));

const validTarget = (v: string) => v.startsWith('/') && validMountSegments(v.slice(1));

const imageRef = /^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,511}$/;

export function validCron(value: string) {
  const fields = value.trim().split(/[ \t]+/);
  if (fields.length !== 5 || /[\r\n]/.test(value)) return false;
  const limits = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 6],
  ];
  return fields.every((field, i) =>
    field.split(',').every((part) => {
      const m = /^(\*|\d{1,2}(?:-\d{1,2})?)(?:\/(\d{1,2}))?$/.exec(part);
      if (!m) return false;
      const [low, high] = limits[i];
      if (m[2] && (+m[2] < 1 || +m[2] > high - low + 1 || /^\d+$/.test(m[1]))) return false;
      if (m[1] === '*') return true;
      const [a, b = a] = m[1].split('-').map(Number);
      return a >= low && a <= b && b <= high;
    }),
  );
}

function validZone(value: string) {
  if (!/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)*$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const slug = /^[a-z][a-z0-9_-]*$/;

const portOK = (p: number) => Number.isInteger(p) && p >= 0 && p <= 65535;

export type Issue = { level: 'error' | 'warn'; text: string; serviceId?: string };

export function validate(p: Project): Issue[] {
  const out: Issue[] = [];
  const names = new Set<string>();
  const ports = new Set<number>();
  const ids = new Set(p.services.map((s) => s.id));
  const byId = new Map(p.services.map((s) => [s.id, s]));
  const graph = new Map<string, string[]>();
  // `serviceId` is the card to open to fix the problem. It is required, so that no message is left without
  // its button by mistake: pass undefined when there isn't a single card.
  const issue = (level: Issue['level'], text: string, serviceId: string | undefined) =>
    out.push(serviceId ? { level, text, serviceId } : { level, text });
  const authoredFiles = new Map<string,boolean>();
  for (const service of p.services) {
    const error = buildError(p,service);
    if (error) issue('error', service.name + ': ' + error, service.id);
    const spec = buildSpec(p,service);
    if (!spec || spec.owner !== service) continue;
    for (const path of spec.generated ? [spec.output,spec.output+'.dockerignore'] : [spec.output]) {
      const key = path.toLowerCase();
      const prior = authoredFiles.get(key);
      if (prior !== undefined && (spec.generated || prior))
        issue('error', service.name + ': caminho do Dockerfile em conflito: '+ path, service.id);
      if (/^(compose\.yaml|\.env\.example|leia-me-malhiva\.txt)(\/|$)/i.test(key))
        issue('error', service.name + ': caminho reservado na exportação: '+ path, service.id);
      authoredFiles.set(key,spec.generated);
    }
  }
  if (!p.services.length) issue('error', 'Adicione pelo menos um serviço.', undefined);
  for (const s of p.services) {
    if (!slug.test(s.name) || names.has(s.name))
      issue('error', `Nome inválido ou repetido: ${s.name}.`, s.id);
    names.add(s.name);
    if (!slug.test(s.network)) issue('error', `${s.name}: nome de rede inválido.`, s.id);
    if (s.kind === 'wine' && s.mode === 'build') {
      const w = s.wineConfig ?? defaultWine;
      if (!validExePath(wineExe(w.executable)))
        issue('error', s.name + ': informe o caminho relativo de um EXE dentro de bin/.', s.id);
      if (w.arch !== 'win32' && w.arch !== 'win64')
        issue('error', s.name + ': selecione Win32 ou Win64.', s.id);
      if (w.args.includes('\0')) issue('error', s.name + ': argumentos inválidos.', s.id);
    }
    if (
      s.mode === 'build' &&
      !activeBuild(s) &&
      s.baseImage &&
      !/^node:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(s.baseImage)
    )
      issue('error', s.name + ': informe uma tag Node.js valida.', s.id);
    if (s.mode === 'image' && !s.image.trim()) issue('error', `${s.name}: informe a imagem.`, s.id);
    if (s.mode === 'build' && !activeBuild(s) && (!s.context.trim() || s.context.includes('\n')))
      issue('error', `${s.name}: informe um contexto de build válido.`, s.id);
    if (!portOK(s.port) || !portOK(s.publicPort) || (s.publicPort && !s.port))
      issue('error', `${s.name}: confira as portas.`, s.id);
    const localPort =
      s.publicPort &&
      (!proxy(s.kind) || !s.proxyConfig || s.proxyConfig.mode === defaultProxy.mode);
    if (localPort && ports.has(s.publicPort))
      issue('error', `Porta local repetida: ${s.publicPort}.`, s.id);
    if (localPort) ports.add(s.publicPort);
    if (
      s.publicPort &&
      (presets[s.kind].database || ['redis', 'memcached', 'rabbitmq'].includes(s.kind))
    )
      issue('warn', `${s.name}: publicar banco/cache no host foge do padrão privado.`, s.id);
    if (s.kind === 'rabbitmq' && s.rabbitHostname && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(s.rabbitHostname))
      issue('error', s.name + ': nome do nó RabbitMQ inválido (até 63 caracteres, sem espaços).', s.id);
    if (s.kind === 'rabbitmq' && !s.rabbitHostname && (s.volume || s.runtime?.mounts.some((m) => m.target.startsWith('/var/lib/rabbitmq'))))
      issue('warn', s.name + ': para preservar filas existentes, confira o hostname do contêiner atual antes de recriá-lo.', s.id);
    if (s.kind === 'rabbitmq' && s.panelPort !== undefined) {
      if (!s.panelPort || !portOK(s.panelPort))
        issue('error', `${s.name}: informe a porta local do painel web, de 1 a 65535.`, s.id);
      else if (ports.has(s.panelPort)) issue('error', `Porta local repetida: ${s.panelPort}.`, s.id);
      ports.add(s.panelPort);
      if (s.mode === 'image' && lacksRabbitPanel(s.image))
        issue(
          'warn',
          `${s.name}: a imagem ${s.image} não traz o painel web. Use ${rabbitImage(s.image, true)}.`,
          s.id,
        );
    }
    const replicas = replicaCount(s);
    if (!Number.isInteger(replicas) || replicas < 1 || replicas > maxReplicas)
      issue('error', `${s.name}: informe de 1 a ${maxReplicas} réplicas.`, s.id);
    else if (replicas > 1 && s.publicPort)
      issue(
        'warn',
        `${s.name}: só uma réplica consegue usar a porta local ${s.publicPort}, e as outras não sobem. Deixe a Porta local vazia e use um proxy (Caddy ou Nginx) na frente, ou volte para 1 réplica.`,
        s.id,
      );
    if (s.kind === 'migrate' && !s.command.trim())
      issue('error', `${s.name}: informe o comando da tarefa pontual.`, s.id);
    if (s.kind === 'scheduled') {
      const schedule = s.schedule ?? defaultSchedule;
      if (s.mode !== 'image' || !imageRef.test(s.image))
        issue('error', s.name + ': escolha uma imagem Linux com shell para a tarefa agendada.', s.id);
      if (!validCron(schedule.expression))
        issue('error', s.name + ': informe um cron válido de cinco campos.', s.id);
      if (!validZone(schedule.timezone))
        issue('error', s.name + ': informe um fuso horário IANA válido.', s.id);
      if (!s.command.trim() || /[\r\n\0]/.test(s.command))
        issue('error', s.name + ': informe o comando agendado em uma linha.', s.id);
      if (s.publicPort || s.port)
        issue('error', s.name + ': uma tarefa agendada não publica portas.', s.id);
    }
    const runtime = s.runtime ?? emptyRuntime;
    const envNames = new Set<string>();
    for (const item of runtime.env) {
      if (!envName.test(item.name) || envNames.has(item.name))
        issue('error', s.name + ': informe nomes de variáveis válidos e sem repetição.', s.id);
      envNames.add(item.name);
      if (item.mode === 'reference' && !envName.test(item.value))
        issue('error', s.name + ': informe o nome da variável externa de ' + item.name + '.', s.id);
      if (item.mode === 'literal' && sensitiveRuntimeName(item.name))
        issue('error', s.name + ': use referência externa para ' + item.name + '.', s.id);
      if (item.value.includes('\0')) issue('error', s.name + ': variável contém valor inválido.', s.id);
    }
    const scripts = s.postgresInitScripts ?? [];
    if (scripts.length) {
      if (!supportsPostgresInit(s))
        issue('error', s.name + ': scripts automáticos exigem a imagem oficial postgres.', s.id);
      if (s.command.trim())
        issue('error', s.name + ': remova o comando personalizado para usar a inicialização padrão do PostgreSQL.', s.id);
      const sources = new Set<string>();
      for (const path of scripts) {
        const source = normalizeRuntimePath(path);
        if (!validHostPath(source) || !postgresScriptExtension.test(source))
          issue('error', s.name + ': informe um caminho de script .sql ou .sql.gz, como ./sql/setup.sql.', s.id);
        if (sources.has(source))
          issue('error', s.name + ': script de inicialização repetido: ' + source + '.', s.id);
        sources.add(source);
      }
      if (runtime.mounts.some(({ target }) => {
        const path = normalizeRuntimePath(target);
        return path === postgresInitDirectory || path.startsWith(postgresInitDirectory + '/');
      }))
        issue('error', s.name + ': remova as montagens manuais de /docker-entrypoint-initdb.d para usar a ordem automática.', s.id);
    }
    const targets = new Set<string>();
    if (s.kind === 'scheduled') targets.add(scheduleTarget);
    if (s.kind === 'wine' && s.wineConfig?.persistData) targets.add('/data');
    if (s.volume && runtimeVolumePath(s)) targets.add(runtimeVolumePath(s)!);
    if (s.kind === 'caddy' || s.kind === 'nginx') {
      targets.add(s.kind === 'caddy' ? '/etc/caddy/Caddyfile' : '/etc/nginx/conf.d/default.conf');
      if (s.proxyConfig && s.proxyConfig.mode !== 'local') {
        if (s.kind === 'caddy') targets.add('/data');
        if (s.proxyConfig.mode === 'provided') targets.add('/run/tls');
      }
    }
    for (const mount of runtime.mounts) {
      const source = normalizeRuntimePath(mount.source),
        target = normalizeRuntimePath(mount.target);
      if (!validTarget(target) || targets.has(target))
        issue('error', s.name + ': destino de montagem inválido ou repetido: ' + target + '.', s.id);
      targets.add(target);
      if (mount.kind === 'volume' ? !slug.test(source) : !validHostPath(source))
        issue(
          'error',
          s.name + ': informe um volume válido ou um caminho de origem como ./config.',
          s.id,
        );
    }
    if (proxy(s.kind)) {
      const settings = s.proxyConfig ?? defaultProxy;
      const routes = p.links.filter((e) => e.from === s.id && e.kind === 'route');
      if (routes.length !== 1)
        issue('error', `${s.name}: escolha um Destino HTTP no painel do proxy (Roteia para).`, s.id);
      if (!s.port && settings.mode === defaultProxy.mode)
        issue('error', `${s.name}: informe a porta interna do proxy.`, s.id);
      if (settings.mode !== 'local') {
        if (!publicHostname.test(settings.domain))
          issue('error', `${s.name}: informe um nome DNS completo, sem URL, porta ou wildcard.`, s.id);
        if (settings.mode === 'automatic' && s.kind !== 'caddy')
          issue(
            'error',
            `${s.name}: HTTPS automático não está disponível para esta imagem no editor.`,
            s.id,
          );
        const httpsPorts = settings.mode === 'automatic' || settings.redirect ? [80, 443] : [443];
        for (const port of httpsPorts) {
          if (ports.has(port)) issue('error', `Porta local repetida: ${port}.`, s.id);
          ports.add(port);
        }
        issue(
          'warn',
          `${s.name}: HTTPS publica portas no host; confirme DNS, firewall e disponibilidade antes de subir.`,
          s.id,
        );
      }
    }
  }
  const warnedDrivers = new Set<string>();
  for (const e of p.links) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) {
      issue('error', 'Conexão inválida.', undefined);
      continue;
    }
    const s = byId.get(e.from)!;
    const t = byId.get(e.to)!;
    if (['uses', 'route', 'healthy'].includes(e.kind) && s.network !== t.network)
      issue('error', `${s.name} → ${t.name}: conecte os dois à mesma rede.`, undefined);
    if (e.kind === 'route' && (!proxy(s.kind) || !t.port))
      issue('error', `${s.name} → ${t.name}: rota exige proxy na origem e porta no destino.`, undefined);
    if (e.kind === 'route' && proxy(s.kind)) {
      const phpTag =
        /^(?:(?:docker\.io|index\.docker\.io|registry-1\.docker\.io)\/)?(?:library\/)?php:([\w.-]+)(?:@sha256:[\da-fA-F]{64})?$/.exec(
          (t.mode === 'image' ? t.image : buildSpec(p,t)?.plan.recipe?.runtime ?? '').trim(),
        )?.[1];
      const variant = phpTag?.split('-') ?? [];
      if (variant.includes('fpm')) {
        issue(
          'error',
          `${s.name} → ${t.name}: PHP-FPM usa FastCGI, mas esta ligação gera um proxy HTTP. Use PHP com Apache ou coloque um servidor HTTP configurado com FastCGI entre o proxy e o PHP-FPM.`,
          t.id,
        );
      } else if (variant.includes('apache') && portOK(t.port) && t.port > 0 && t.port !== 80) {
        issue(
          'warn',
          `${s.name} aponta para ${t.name}:${t.port}, mas o Apache da imagem PHP escuta na porta 80 por padrão. Use 80 no card ou confirme que o Apache foi configurado para ${t.port}.`,
          t.id,
        );
      }
    }
    // The driver lives in the image, so a card that reuses a build points to the card that owns it.
    const image = e.kind === 'route' ? undefined : buildSpec(p, s);
    const recipe = image?.plan.recipe;
    const driver = recipe && drivers[recipe.profile]?.[t.kind];
    if (image && driver && !recipe.drivers?.includes(t.kind) && !warnedDrivers.has(image.owner.id + t.kind)) {
      warnedDrivers.add(image.owner.id + t.kind);
      const label = presets[t.kind].label;
      const where = `${label} em Drivers, no cartão ${image.owner.name}.`;
      issue(
        'warn',
        `${s.name} → ${t.name}: ` +
          (driver.libs
            ? `se o projeto usa ${driver.libs}, marque ${where}` +
              (driver.free ? ` Com ${driver.free}, ignore este aviso.` : '')
            : `a imagem do ${languageName(recipe.profile)} não traz o driver do ${label}. Marque ${where}`),
        image.owner.id,
      );
    }
    if (e.kind === 'healthy' && !t.health.trim())
      issue('error', `${t.name}: falta healthcheck para a espera de saúde.`, t.id);
    if (e.kind === 'completed' && t.kind !== 'migrate')
      issue('error', `${t.name}: a espera de conclusão exige uma tarefa pontual.`, t.id);
    if (['started', 'healthy', 'completed'].includes(e.kind)) {
      graph.set(e.from, [...(graph.get(e.from) ?? []), e.to]);
    }
  }
  const done = new Set<string>(),
    active = new Set<string>();
  function circular(id: string): boolean {
    if (active.has(id)) return true;
    if (done.has(id)) return false;
    active.add(id);
    for (const next of graph.get(id) ?? []) if (circular(next)) return true;
    active.delete(id);
    done.add(id);
    return false;
  }
  if ([...graph.keys()].some(circular))
    issue('error', 'Há um ciclo entre as condições de inicialização.', undefined);
  return out;
}
