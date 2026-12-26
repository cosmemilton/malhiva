import { stringify } from 'yaml';

import { validate } from './validation.ts';
import { runtimeMounts } from './postgresInit.ts';

import {
  type Project,
  type Kind,
  defaultSchedule,
  scheduleTarget,
  defaultWine,
  wineFolder,
  wineExe,
  volumePath,
  runtimeVolumePath,
  defaultProxy,
  normalizeRuntimePath,
  replicaCount,
  healthCheck,
  presets,
} from './model.ts';
import { rabbitPanelPort } from './rabbitPanel.ts';

function scheduleDockerfile(base: string) {
  return (
    [
      'FROM alpine:3.23 AS scheduler',
      'ARG TARGETARCH',
      'RUN apk add --no-cache ca-certificates curl tzdata && case "$TARGETARCH" in amd64) sum=cc232108374e8e2b537045f2d5eaa1229f619db314c3ba6a14d38b35dc0aa123 ;; arm64) sum=4ae22576a78223d8ccdf5f3b3660a5cbb5288416bf0ca96afc4a36d195932b94 ;; *) exit 1 ;; esac && curl -fLsS "https://github.com/aptible/supercronic/releases/download/v0.2.51/supercronic-linux-$TARGETARCH" -o /supercronic && echo "$sum  /supercronic" | sha256sum -c - && chmod 0555 /supercronic',
      'FROM ' + base,
      'COPY --from=scheduler /supercronic /usr/local/bin/supercronic',
      'COPY --from=scheduler /usr/share/zoneinfo /usr/share/zoneinfo',
      'USER 65532:65532',
      'ENTRYPOINT ["/usr/local/bin/supercronic"]',
    ].join('\n') + '\n'
  );
}

import { buildSpec, activeBuild } from './appBuild.ts';

const pgSecret = '\${POSTGRES_PASSWORD:?defina POSTGRES_PASSWORD}';

const mongoSecret = '${MONGO_INITDB_ROOT_PASSWORD:?defina MONGO_INITDB_ROOT_PASSWORD}';

const mySecret = '\${MYSQL_ROOT_PASSWORD:?defina MYSQL_ROOT_PASSWORD}';

const fbSecret = '\${FIREBIRD_ROOT_PASSWORD:?defina FIREBIRD_ROOT_PASSWORD}';

// Variable where the client programs of each database look for the password. Whoever is linked to
// the card gets it.
const clientPassword: Partial<Record<Kind, [name: string, secret: string]>> = {
  postgres: ['PGPASSWORD', pgSecret],
  mysql: ['MYSQL_PWD', mySecret],
  firebird: ['ISC_PASSWORD', fbSecret],
};

export function generate(p: Project): Record<string, string> {
  if (validate(p).some((i) => i.level === 'error')) return {};
  const files: Record<string, string> = {};
  const services: Record<string, unknown> = {};
  const networks: Record<string, object> = {};
  const volumes: Record<string, object> = {};
  const configs: Record<string, object> = {};
  const secrets: Record<string, object> = {};
  const vars = new Set<string>();
  const envByKind: Partial<Record<Kind, Record<string, string>>> = {
    postgres: { POSTGRES_USER: 'app', POSTGRES_DB: 'app', POSTGRES_PASSWORD: pgSecret },
    mongo: { MONGO_INITDB_ROOT_USERNAME: 'admin', MONGO_INITDB_ROOT_PASSWORD: mongoSecret },
    mysql: { MYSQL_DATABASE: 'app', MYSQL_ROOT_PASSWORD: mySecret },
    firebird: { FIREBIRD_ROOT_PASSWORD: fbSecret },
  };
  for (const s of p.services) {
    const entry: Record<string, unknown> = {
      networks: [s.network],
      restart: s.kind === 'migrate' ? 'no' : 'unless-stopped',
    };
    networks[s.network] = {};
    if (s.kind === 'scheduled') {
      const schedule = s.schedule ?? defaultSchedule;
      const config = s.name + '-agenda';
      entry.build = {
        context: '.',
        dockerfile_inline: scheduleDockerfile(s.image).replace(/\$/g, () => '$$'),
      };
      entry.command = [scheduleTarget];
      entry.init = true;
      const shellCommand = "'" + s.command.trim().replace(/'/g, () => "'\"'\"'") + "'";
      configs[config] = {
        content: (
          'CRON_TZ=' +
          schedule.timezone +
          '\n' +
          schedule.expression.trim().replace(/[ \t]+/g, ' ') +
          ' exec /bin/sh -ec ' +
          shellCommand +
          '\n'
        ).replace(/\$/g, () => '$$'),
      };
      entry.configs = [{ source: config, target: scheduleTarget }];
    } else if (s.kind === 'wine' && s.mode === 'build') {
      const w = s.wineConfig ?? defaultWine;
      const folder = wineFolder(s.name),
        dockerfile = 'Dockerfile.' + s.name + '.wine';
      entry.platform = 'linux/amd64';
      entry.init = true;
      entry.build = { context: './' + folder, dockerfile };
      const setup = w.arch === 'win32' ? 'dpkg --add-architecture i386 && ' : '';
      const packages = w.arch === 'win32' ? 'wine wine32:i386 wine64' : 'wine wine64';
      const display = w.virtualDisplay ? ' xvfb xauth' : '';
      const command = [
        ...(w.virtualDisplay ? ['xvfb-run', '-a'] : []),
        'wine',
        './' + wineExe(w.executable),
        ...w.args.split(/\r?\n/).filter((x) => x.length > 0),
      ];
      files[folder + '/' + dockerfile] =
        [
          'FROM debian:bookworm-slim',
          'RUN ' +
            setup +
            'apt-get update && apt-get install -y --no-install-recommends ' +
            packages +
            display +
            ' && rm -rf /var/lib/apt/lists/*',
          'RUN useradd --uid 10001 --create-home app && install -d -o 10001 -g 10001 /data',
          // Without a UTF-8 locale, Wine garbles accents in arguments, folders and file names.
          'ENV HOME=/home/app WINEPREFIX=/home/app/.wine LANG=C.UTF-8 WINEARCH=' + w.arch,
          'WORKDIR /opt/app',
          'USER 10001:10001',
          // Wine takes tens of seconds to set itself up. Doing it once in the image, before the program is
          // copied, spares every new container that wait and keeps the setup messages out of its log.
          'RUN wineboot --init && wineserver --wait',
          'COPY --chown=10001:10001 bin/ /opt/app/',
          'ENTRYPOINT ' + JSON.stringify(command),
        ].join('\n') + '\n';
      files[folder + '/' + dockerfile + '.dockerignore'] = '**\n!bin/\n!bin/**\n';
    } else if (activeBuild(s)) {
      const spec = buildSpec(p, s)!;
      // Cards that reuse a build repeat it, each with its own image; Docker can reuse cached build layers.
      // A shared image name would restart services that didn't change, and another project with the same
      // title and card name could run the wrong code.
      entry.build = { context: spec.context, dockerfile: spec.dockerfile };
      if (spec.generated && spec.owner === s) {
        files[spec.output] = spec.plan.content.trimEnd() + '\n';
        files[spec.output + '.dockerignore'] = spec.plan.ignore.trimEnd() + '\n';
      }
    } else if (s.mode === 'build') {
      entry.build = { context: s.context };
      const file = s.context.replace(/\/$/, '') + '/Dockerfile';
      files[file] =
        'FROM ' +
        (s.baseImage || 'node:24-alpine') +
        '\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci --omit=dev\nCOPY --chown=node:node . .\nUSER node\nCMD ["npm","start"]\n';
    } else entry.image = s.image;
    const replicas = replicaCount(s);
    if (replicas > 1) entry.deploy = { replicas };
    // Keep a new RabbitMQ node stable, without silently changing the identity of an existing node.
    if (s.kind === 'rabbitmq' && s.rabbitHostname) entry.hostname = s.rabbitHostname;
    const env = { ...envByKind[s.kind] };
    if (s.kind === 'scheduled') env.TZ = (s.schedule ?? defaultSchedule).timezone;
    const outgoing = p.links.filter((l) => l.from === s.id);
    for (const l of outgoing) {
      const target = p.services.find((t) => t.id === l.to)!;
      // A MySQL server that finds this variable uses it before setting its own password, and the first
      // start fails.
      if (s.kind === 'mysql' && target.kind === 'mysql') continue;
      const password = clientPassword[target.kind];
      if (password) env[password[0]] = password[1];
    }
    for (const v of s.runtime?.env ?? []) {
      if (v.mode === 'reference') env[v.name] = '${' + v.value + ':?defina ' + v.value + '}';
      else env[v.name] = v.value.replace(/\$/g, () => '$$');
    }
    for (const value of Object.values(env)) {
      const key = /^\$\{([A-Z_]+):/.exec(value)?.[1];
      if (key) vars.add(key);
    }
    if (Object.keys(env).length) entry.environment = env;
    const ports = s.publicPort ? [`127.0.0.1:${s.publicPort}:${s.port}`] : [];
    if (s.kind === 'rabbitmq' && s.panelPort) ports.push(`127.0.0.1:${s.panelPort}:${rabbitPanelPort}`);
    if (ports.length) entry.ports = ports;
    if (s.kind === 'wine' && s.wineConfig?.persistData) {
      const v = s.name + '-dados';
      volumes[v] = {};
      entry.volumes = [v + ':/data'];
    }
    if (s.kind !== 'scheduled' && s.command.trim() && !(s.kind === 'wine' && s.mode === 'build'))
      entry.command = ['sh', '-ec', s.command];
    if (s.health.trim())
      entry.healthcheck = {
        test: ['CMD-SHELL', healthCheck(s)],
        interval: '5s',
        // Probes such as mongosh start a whole runtime: over 3s on a slow or busy computer.
        timeout: '10s',
        retries: 12,
        // Preparing a database for the first time is slow on some computers. Failures in this period don't
        // count, and the service is ready as soon as one check passes.
        start_period: '30s',
      };
    // Allow stateful services more time for graceful shutdown before Docker forces a stop.
    // This is a maximum wait; services exit immediately when they finish.
    if (presets[s.kind].database || (s.kind === 'redis' && s.volume)) entry.stop_grace_period = '30s';
    if (s.volume && volumePath[s.kind]) {
      const path = runtimeVolumePath(s)!;
      const v = s.name + '-dados';
      volumes[v] = {};
      entry.volumes = [v + ':' + path];
    }
    const depends: Record<string, { condition: string }> = {};
    for (const l of outgoing) {
      const target = p.services.find((t) => t.id === l.to)!;
      if (l.kind === 'started' || l.kind === 'healthy' || l.kind === 'completed')
        depends[target.name] = {
          condition: {
            started: 'service_started',
            healthy: 'service_healthy',
            completed: 'service_completed_successfully',
          }[l.kind],
        };
      if (l.kind === 'route') {
        const key = s.name + '-config';
        const dest = target.name + ':' + target.port;
        const options = s.proxyConfig ?? defaultProxy;
        // Nginx keeps the addresses found at startup and Caddy reuses an open connection, so one replica
        // would answer everything. With replicas, both look the name up again and choose one per request.
        // Nginx only corrects absolute redirects by itself when the destination has no variable.
        const replicated = replicaCount(target) > 1;
        const caddyRoute = replicated
          ? `reverse_proxy {\n    dynamic a ${target.name} ${target.port} {\n      refresh 10s\n    }\n  }`
          : `reverse_proxy ${dest}`;
        const nginxRoute = replicated
          ? `location / {\n    resolver 127.0.0.11 valid=10s;\n    set $$destino http://${dest};\n    proxy_pass $$destino;\n    proxy_redirect $$destino/ $$scheme://$$http_host/;\n  }`
          : `location / { proxy_pass http://${dest}; }`;
        let content =
          s.kind === 'caddy'
            ? `:${s.port} {\n  ${caddyRoute}\n}\n`
            : `server {\n  listen ${s.port};\n  ${nginxRoute}\n}\n`;
        if (options.mode !== 'local') {
          const { domain, redirect } = options;
          const automatic = options.mode === 'automatic';
          entry.ports = automatic || redirect ? ['80:80', '443:443'] : ['443:443'];
          const mounted: string[] = [];
          if (s.kind === 'caddy') {
            const data = s.name + '-tls-data';
            volumes[data] = {};
            mounted.push(data + ':/data');
            const global = redirect ? '' : '{\n  auto_https disable_redirects\n}\n\n';
            content =
              global +
              `${domain} {\n${automatic ? '' : '  tls /run/tls/fullchain.pem /run/tls/privkey.pem\n'}  ${caddyRoute}\n}\n`;
          } else {
            const http = redirect
              ? `server {\n  listen 80;\n  server_name ${domain};\n  return 308 https://${domain}$$request_uri;\n}\n\n`
              : '';
            content =
              http +
              `server {\n  listen 443 ssl;\n  server_name ${domain};\n  ssl_certificate /run/tls/fullchain.pem;\n  ssl_certificate_key /run/tls/privkey.pem;\n  ${nginxRoute}\n}\n`;
          }
          if (!automatic) mounted.push('./tls/' + s.name + ':/run/tls:ro');
          if (mounted.length) entry.volumes = mounted;
        }
        configs[key] = { content };
        entry.configs = [
          {
            source: key,
            target: s.kind === 'caddy' ? '/etc/caddy/Caddyfile' : '/etc/nginx/conf.d/default.conf',
          },
        ];
      }
    }
    if (Object.keys(depends).length) entry.depends_on = depends;
    const mounts: object[] = [];
    runtimeMounts(s).forEach((m, i) => {
      const source = normalizeRuntimePath(m.source),
        target = normalizeRuntimePath(m.target);
      if (m.kind === 'secret') {
        const name = s.name + '-arquivo-' + (i + 1);
        secrets[name] = { file: source };
        entry.secrets = [
          ...(Array.isArray(entry.secrets) ? entry.secrets : []),
          { source: name, target },
        ];
      } else if (m.kind === 'volume') {
        volumes[source] = {};
        mounts.push({ type: 'volume', source, target, read_only: m.readOnly });
      } else
        mounts.push({
          type: 'bind',
          source,
          target,
          read_only: m.readOnly,
          bind: { create_host_path: false },
        });
    });
    if (mounts.length)
      entry.volumes = [...(Array.isArray(entry.volumes) ? entry.volumes : []), ...mounts];
    services[s.name] = entry;
  }
  const compose = {
    services,
    networks,
    ...(Object.keys(volumes).length ? { volumes } : {}),
    ...(Object.keys(configs).length ? { configs } : {}),
    ...(Object.keys(secrets).length ? { secrets } : {}),
  };
  return {
    'compose.yaml': stringify(compose),
    '.env.example':
      [...vars]
        .sort()
        .map((k) => k + '=')
        .join('\n') + '\n',
    ...files,
  };
}
