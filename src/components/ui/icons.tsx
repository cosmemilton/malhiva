import type { Kind } from '../../domain/model';
const paths: Record<string, string> = {
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon: 'M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z',
  logo: 'M4 19V5l8 8 8-8v14M4 5h.01M12 13h.01M20 5h.01',
  api: 'M9 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h2m6-16h2a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-2',
  frontend: 'M3 4h18v12H3zM8 21h8m-4-5v5',
  worker:
    'm10 2-1 3-3 1-3-1-2 4 2 2v2l-2 2 2 4 3-1 3 1 1 3h4l1-3 3-1 3 1 2-4-2-2v-2l2-2-2-4-3 1-3-1-1-3zm2 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  migrate: 'm4 5 8 7-8 7m11 0h6',
  caddy: 'M5 10h14v11H5zm3 0V6a4 4 0 0 1 8 0v4',
  nginx: 'M12 2 3 7v10l9 5 9-5V7zm-4 15V7l8 10V7',
  db: 'M4 5c0-4 16-4 16 0s-16 4-16 0Zm0 0v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0',
  mongo: 'M12 2c8 7 9 13 0 18-9-5-8-11 0-18Zm0 8v12',
  firebird: 'M12 2c5 7-2 8 2 12 1-3 3-4 4-5 5 7 1 13-6 13-9 0-10-8-6-12 0 4 3 4 4 2 1-2-1-6 2-10Z',
  queue: 'M3 4h4v7h6V6h4v7h4v7H3z',
  stack: 'm12 3-10 5 10 5 10-5-10-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',
  expandGroups: 'm7 5 5-3 5 3M7 19l5 3 5-3M4 9h16M4 15h16',
  collapseGroups: 'm7 2 5 3 5-3M7 22l5-3 5 3M4 9h16M4 15h16',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 6 6',
  route: 'M3 12h17m-5-5 5 5-5 5',
  network:
    'M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm14 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10 9l-4 6m8-6 4 6M8 18h8',
  activity: 'M2 12h4l3-8 4 16 3-8h6',
  file: 'M5 2h8l6 6v14H5zM13 2v6h6',
  check: 'm4 12 5 5L20 5',
  cloud: 'M5 19h14a4 4 0 0 0 0-8h-1a6 6 0 0 0-11 0H5a4 4 0 0 0 0 8zm4-4 2 2 4-4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  folder: 'M3 7V5h6l2 2h10v12H3Z',
  plus: 'M12 5v14M5 12h14',
  save: 'M4 4h13l3 3v13H4zM8 4v5h8V4M8 20v-7h8v7',
  chevron: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-7 3v7m2-7v7',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  cursor: 'm5 3 14 10-7 1-3 7z',
  hand: 'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v8c0 4-3 7-6 7-4 0-6-3-9-6-2-2 0-5 3-2z',
  undo: 'M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-3',
  redo: 'm15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h3',
  fit: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  link: 'm9 15 6-6m-8 9-2 2a4 4 0 0 1-5-5l5-5a4 4 0 0 1 5 0m7-4 2-2a4 4 0 0 1 5 5l-5 5a4 4 0 0 1-5 0',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4v6h5',
  shield: 'M12 2l8 4v6c0 5-8 10-8 10s-8-5-8-10V6z',
  calendar: 'M3 5h18v16H3zM3 10h18M7 2v6m10-6v6',
  docker:
    'M3 14h13c3 0 4-2 4-4 1 0 2 1 2 2 0 2-2 3-4 3-2 4-6 6-10 5-3 0-5-3-5-6zm3-3h2m2 0h2m2 0h2M8 8h2m2 0h2m0-3h2',
  copy: 'M8 7V4h12v13h-3M4 8h12v13H4z',
  pencil: 'M4 20l4-.8L20 7l-4-4L4 15zM13 6l4 4',
  sliders: 'M3 5h6m4 0h8M3 12h11m4 0h3M3 19h3m4 0h11M9 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm5 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm-8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  codeFolder: 'M3 6h6l2 2h10v12H3zM10 12l-2 2 2 2m4-4 2 2-2 2',
  folderSearch: 'M13 18H3V5h7l2 2h9v5m-1 7 3 3m-2-6a4 4 0 1 0-8 0 4 4 0 1 0 8 0Z',
  codefile: 'M5 2h8l6 6v14H5zM13 2v6h6m-9 4-2 2 2 2m4-4 2 2-2 2',
  fileOff: 'M12 22H5V2h8l6 6v3M13 2v6h6m-7 9a5 5 0 1 0 10 0 5 5 0 1 0-10 0Zm2 3 6-6',
  terminal: 'M3 4h18v16H3zM7 8l4 4-4 4m7 0h3',
  flask: 'M9 3h6m-5 0v7l-4 7c-1 2 0 4 2 4h8c2 0 3-2 2-4l-4-7V3M8 15h8',
  info: 'M12 11v5m0-9v.1',
  kube: 'M12 2 4 6l-2 9 6 7h8l6-7-2-9zm0 4v12M6 9l12 6m0-6L6 15',
};
export const styleFor: Record<Kind, [string, string, string]> = {
  api: ['api', 'var(--kind-api, #193bfa)', 'var(--kind-api-bg, #d7e7ff)'],
  frontend: ['frontend', 'var(--kind-frontend, #2046ef)', 'var(--kind-frontend-bg, #e3eaff)'],
  worker: ['worker', 'var(--kind-worker, #722ed1)', 'var(--kind-worker-bg, #eee0fc)'],
  migrate: ['migrate', 'var(--kind-migrate, #ee690c)', 'var(--kind-migrate-bg, #ffe6d5)'],
  postgres: ['db', 'var(--kind-postgres, #076db1)', 'var(--kind-postgres-bg, #dbeafa)'],
  mysql: ['db', 'var(--kind-mysql, #207cad)', 'var(--kind-mysql-bg, #dceef9)'],
  mongo: ['mongo', 'var(--kind-mongo, #198748)', 'var(--kind-mongo-bg, #ddf4e4)'],
  firebird: ['firebird', 'var(--kind-firebird, #f4800c)', 'var(--kind-firebird-bg, #ffedda)'],
  redis: ['stack', 'var(--kind-redis, #d5251c)', 'var(--kind-redis-bg, #fbe5e4)'],
  memcached: ['stack', 'var(--kind-memcached, #64748b)', 'var(--kind-memcached-bg, #edecf4)'],
  rabbitmq: ['queue', 'var(--kind-rabbitmq, #ea6912)', 'var(--kind-rabbitmq-bg, #fee7d7)'],
  caddy: ['caddy', 'var(--kind-caddy, #07858c)', 'var(--kind-caddy-bg, #d5f2ef)'],
  nginx: ['nginx', 'var(--kind-nginx, #158f4c)', 'var(--kind-nginx-bg, #ddf1e2)'],
  wine: ['frontend', 'var(--kind-wine, #6048b9)', 'var(--kind-wine-bg, #ede5ff)'],
  scheduled: ['calendar', 'var(--blue)', 'var(--layer-active)'],
  generic: ['logo', 'var(--kind-generic, #4f5d86)', 'var(--kind-generic-bg, #e8ecf6)'],
};
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] ?? paths.logo} />
    </svg>
  );
}
export function KindIcon({ kind, small = false }: { kind: Kind; small?: boolean }) {
  const [name, fg, bg] = styleFor[kind];
  return (
    <span
      className={small ? 'kind small' : 'kind'}
      style={{ color: fg, background: small ? 'transparent' : bg }}
    >
      <Icon name={name} size={small ? 21 : 30} />
    </span>
  );
}
