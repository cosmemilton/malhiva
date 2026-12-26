// On the first start, database images run a private server to prepare the data and then restart, and RabbitMQ
// opens its port last. The checks go through the network, so they only pass when other services can connect.
export const presets = {
  api: {
    label: 'API',
    group: 'Aplicação',
    icon: '⌘',
    image: 'node:24-alpine',
    port: 3000,
    command: '',
    health: '',
    database: false,
  },
  frontend: {
    label: 'Frontend',
    group: 'Aplicação',
    icon: '▣',
    image: 'nginx:alpine',
    port: 80,
    command: '',
    health: '',
    database: false,
  },
  worker: {
    label: 'Worker',
    group: 'Aplicação',
    icon: '⚙',
    image: 'node:24-alpine',
    port: 0,
    command: '',
    health: '',
    database: false,
  },
  migrate: {
    label: 'Tarefa pontual',
    group: 'Aplicação',
    icon: '⇥',
    image: 'postgres:17-alpine',
    port: 0,
    command: '',
    health: '',
    database: false,
  },
  scheduled: {
    label: 'Tarefa agendada',
    group: 'Aplicação',
    icon: '',
    image: 'alpine:3.23',
    port: 0,
    command: '',
    health: '',
    database: false,
  },
  postgres: {
    label: 'PostgreSQL',
    group: 'Banco',
    icon: '◉',
    image: 'postgres:17-alpine',
    port: 5432,
    command: '',
    health: 'pg_isready -h 127.0.0.1 -U app -d app',
    database: true,
  },
  mongo: {
    label: 'MongoDB',
    group: 'Banco',
    icon: 'M',
    image: 'mongo:8.0',
    port: 27017,
    command: '',
    // The private server of MongoDB answers on 127.0.0.1, so this one uses the address of the container.
    health: "mongosh --quiet --host `hostname` --eval 'quit(db.adminCommand({ping:1}).ok ? 0 : 1)'",
    database: true,
  },
  mysql: {
    label: 'MySQL',
    group: 'Banco',
    icon: '◉',
    image: 'mysql:8.4',
    port: 3306,
    command: '',
    health: 'mysqladmin ping -h 127.0.0.1 --silent',
    database: true,
  },
  firebird: {
    label: 'Firebird',
    group: 'Banco',
    icon: '◈',
    image: 'firebirdsql/firebird:5',
    port: 3050,
    command: '',
    health: '',
    database: true,
  },
  redis: {
    label: 'Redis',
    group: 'Cache e filas',
    icon: '▱',
    image: 'redis:7-alpine',
    port: 6379,
    command: '',
    health: 'redis-cli ping',
    database: false,
  },
  memcached: {
    label: 'Memcached',
    group: 'Cache e filas',
    icon: '▦',
    image: 'memcached:1.6-alpine',
    port: 11211,
    command: '',
    health: '',
    database: false,
  },
  rabbitmq: {
    label: 'RabbitMQ',
    group: 'Cache e filas',
    icon: '◆',
    image: 'rabbitmq:4-alpine',
    port: 5672,
    command: '',
    // Wait for the broker to create its cookie; running the CLI too early can create it as root.
    health: 'test -s /var/lib/rabbitmq/.erlang.cookie && rabbitmq-diagnostics -q check_port_connectivity',
    database: false,
  },
  caddy: {
    label: 'Caddy',
    group: 'Entrada HTTP',
    icon: '⇄',
    image: 'caddy:2-alpine',
    port: 80,
    command: '',
    health: '',
    database: false,
  },
  nginx: {
    label: 'Nginx',
    group: 'Entrada HTTP',
    icon: '⇄',
    image: 'nginx:alpine',
    port: 80,
    command: '',
    health: '',
    database: false,
  },
  wine: {
    label: 'Aplicação Windows (Wine)',
    group: 'Aplicação',
    icon: '',
    image: '',
    port: 0,
    command: '',
    health: '',
    database: false,
  },
  generic: {
    label: 'Contêiner',
    group: 'Outros',
    icon: '◇',
    image: '',
    port: 0,
    command: '',
    health: '',
    database: false,
  },
} as const;

export type Kind = keyof typeof presets;

// The catalog and the inspector heading have little room for the full Wine label.
export const shortLabel = (kind: Kind) => (kind === 'wine' ? 'Windows' : presets[kind].label);

// Checks of earlier versions, saved with the projects. They passed before the service accepted connections.
const earlyChecks: Record<string, string> = {
  'pg_isready -U app -d app': presets.postgres.health,
  "mongosh --quiet --eval 'quit(db.adminCommand({ping:1}).ok ? 0 : 1)'": presets.mongo.health,
  'mysqladmin ping -h localhost --silent': presets.mysql.health,
  'rabbitmq-diagnostics -q ping': presets.rabbitmq.health,
};

export const healthCheck = (s: Service) => earlyChecks[s.health.trim()] ?? s.health;

export type LinkKind = 'uses' | 'started' | 'healthy' | 'completed' | 'route';

export const linkLabels: Record<LinkKind, string> = {
  uses: 'Usa',
  started: 'Espera iniciar',
  healthy: 'Espera ficar saudável',
  completed: 'Espera concluir',
  route: 'Roteia HTTP',
};

// Whoever depends on a one-off task needs it finished before starting. The other cards stay on.
export const initialLinkKind = (target: Kind): LinkKind =>
  target === 'migrate' ? 'completed' : 'uses';

export type ProxyMode = 'local' | 'automatic' | 'provided';

export type ProxyConfig = { mode: ProxyMode; domain: string; redirect: boolean };

export const defaultProxy: ProxyConfig = { mode: 'local', domain: '', redirect: true };

export type WineConfig = {
  arch: 'win32' | 'win64';
  executable: string;
  args: string;
  virtualDisplay: boolean;
  persistData: boolean;
};

export const defaultWine: WineConfig = {
  arch: 'win32',
  executable: '',
  args: '',
  virtualDisplay: false,
  persistData: false,
};

export const wineExe = (value: string) => value.trim().replace(/\\/g, '/');

export const wineFolder = (name: string) => 'wine/' + name;

export type RuntimeMount = {
  kind: 'bind' | 'file' | 'volume' | 'secret';
  source: string;
  target: string;
  readOnly: boolean;
};

export type RuntimeEnv = { name: string; mode: 'literal' | 'reference'; value: string };

export type RuntimeConfig = { mounts: RuntimeMount[]; env: RuntimeEnv[] };

export const emptyRuntime: RuntimeConfig = { mounts: [], env: [] };

export const normalizeRuntimePath = (value: string) =>
  value.trim().replace(/\\/g, '/').replace(/\/$/, '');

export const sensitiveRuntimeName = (name: string) =>
  /(PASSWORD|PASSWD|SECRET|TOKEN|CREDENTIAL|PRIVATE_KEY|API_KEY|DATABASE_URL|REDIS_URL|MONGO_URL|PGPASS|CONNECTION_STRING)/i.test(
    name,
  );

export const defaultSchedule = { expression: '0 * * * *', timezone: 'UTC' };

export const scheduleTarget = '/etc/infracanvas-schedule.cron';

export type Service = {
  id: string;
  kind: Kind;
  name: string;
  x: number;
  y: number;
  image: string;
  port: number;
  publicPort: number;
  command: string;
  health: string;
  volume: boolean;
  network: string;
  mode: 'image' | 'build';
  context: string;
  baseImage?: string;
  appBuild?: import('./appBuild.ts').AppBuild;
  proxyConfig?: ProxyConfig;
  wineConfig?: WineConfig;
  runtime?: RuntimeConfig;
  postgresInitScripts?: string[];
  schedule?: typeof defaultSchedule;
  replicas?: number;
  panelPort?: number; // Local port of the RabbitMQ web panel. Absent when the panel is off.
  rabbitHostname?: string; // Persisted node hostname; absent for projects created before this feature.
};

export type Link = {
  id: string;
  from: string;
  to: string;
  kind: LinkKind;
  sourceSide?: import('./anchors').AnchorSide;
  targetSide?: import('./anchors').AnchorSide;
  waypoints?: import('./edgeRouting').Point[];
};

export type Project = {
  title: string;
  services: Service[];
  links: Link[];
  dockerAssets?: import('./dockerWorkbench').DockerAsset[];
};

export function service(kind: Kind, id: string, x: number, y: number): Service {
  const p = presets[kind];
  return {
    id,
    kind,
    name: id,
    x,
    y,
    image: p.image,
    port: p.port,
    publicPort: 0,
    command: p.command,
    health: p.health,
    volume: p.database,
    network: 'aplicacao',
    mode: kind === 'wine' ? 'build' : 'image',
    context: '.',
    ...(kind === 'rabbitmq' ? { rabbitHostname: id.slice(0, 63) } : {}),
  };
}

const demoApi =
  "node -e \"require('http').createServer((req,res)=>res.end(req.url==='/health'?'ok':'Malhiva demo')).listen(3000,'0.0.0.0')\"";

export function demo(): Project {
  const pg = service('postgres', 'postgres', 807, 498);
  const migrate = {
    ...service('migrate', 'migracao', 824, 237),
    command:
      'psql -h postgres -U app -d app -v ON_ERROR_STOP=1 -c "CREATE TABLE IF NOT EXISTS canvas_demo (id integer PRIMARY KEY)"',
  };
  const api = {
    ...service('api', 'api', 402, 237),
    command: demoApi,
    health: 'wget -qO- http://127.0.0.1:3000/health >/dev/null',
  };
  const worker = {
    ...service('worker', 'worker', 388, 498),
    image: 'postgres:17-alpine',
    command:
      'psql -h postgres -U app -d app -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM canvas_demo" && sleep infinity',
  };
  const proxy = { ...service('caddy', 'caddy', 20, 237), publicPort: 8080 };
  return {
    title: 'Loja Demo',
    services: [proxy, api, migrate, pg, worker],
    links: [
      { id: 'route', from: 'caddy', to: 'api', kind: 'route' },
      { id: 'api-migrate', from: 'api', to: 'migracao', kind: 'completed' },
      { id: 'migrate-postgres', from: 'migracao', to: 'postgres', kind: 'healthy' },
      { id: 'worker-migrate', from: 'worker', to: 'migracao', kind: 'completed' },
      { id: 'worker-postgres', from: 'worker', to: 'postgres', kind: 'uses' },
    ],
  };
}

export const proxy = (kind: Kind) => kind === 'caddy' || kind === 'nginx';

// Copies of a database would share one data folder, and copies of a task would run it twice.
export const canReplicate = (kind: Kind) => ['api', 'worker', 'frontend'].includes(kind);

export const maxReplicas = 100;

export const replicaCount = (s: Service) => (canReplicate(s.kind) ? (s.replicas ?? 1) : 1);

export const volumePath: Partial<Record<Kind, string>> = {
  postgres: '/var/lib/postgresql/data',
  mysql: '/var/lib/mysql',
  mongo: '/data/db',
  firebird: '/var/lib/firebird/data',
  redis: '/data',
  rabbitmq: '/var/lib/rabbitmq',
};

export function runtimeVolumePath(s: Service) {
  const tag = /^(?:docker\.io\/library\/|library\/)?postgres:(\d+)(?:[.-]|$)/.exec(s.image)?.[1];
  return s.kind === 'postgres' && Number(tag) >= 18 ? '/var/lib/postgresql' : volumePath[s.kind];
}
