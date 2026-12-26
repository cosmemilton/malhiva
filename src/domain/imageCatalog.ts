import type { Kind } from './model';
type Entry = {
  name: string;
  repo: string;
  purpose: string;
  tags: readonly string[];
  url: string;
  group: string;
};
const image = (
  name: string,
  repo: string,
  purpose: string,
  tags: string[],
  group: string,
  url = 'https://hub.docker.com/_/' + repo + '?tab=tags',
): Entry => ({ name, repo, purpose, tags, group, url });
const app = 'Linguagens e runtimes',
  web = 'Web e proxies',
  data = 'Bancos de dados',
  queue = 'Cache e filas',
  os = 'Sistemas base';
export const imageCatalog = [
  image(
    'Node.js',
    'node',
    'JavaScript e TypeScript no servidor.',
    ['24-alpine', '22-alpine', '24-bookworm-slim'],
    app,
  ),
  image(
    'Python',
    'python',
    'Base para APIs FastAPI, Flask ou Django.',
    ['3.14-slim', '3.13-slim', '3.12-slim', '3.13-alpine'],
    app,
  ),
  image(
    'PHP',
    'php',
    'Apache serve HTTP, FPM usa um proxy e CLI roda scripts.',
    ['8.4-apache', '8.4-fpm', '8.4-cli', '8.3-apache', '8.3-fpm', '8.3-cli'],
    app,
  ),
  image(
    '.NET',
    'mcr.microsoft.com/dotnet/aspnet',
    'Runtime ASP.NET Core para aplicações publicadas.',
    ['10.0', '8.0'],
    app,
    'https://mcr.microsoft.com/en-us/artifact/mar/dotnet/aspnet/tags',
  ),
  image(
    'Java',
    'eclipse-temurin',
    'JRE para executar arquivos JAR; JDK para compilar.',
    ['21-jre', '25-jre', '21-jdk', '25-jdk'],
    app,
  ),
  image(
    'Go',
    'golang',
    'Imagem com o compilador Go, útil no estágio de build.',
    ['1.26-alpine', '1.25-alpine'],
    app,
  ),
  image('Ruby', 'ruby', 'Base para Rails, Sinatra e tarefas Ruby.', ['3.4-slim', '3.3-slim'], app),
  image(
    'Rust',
    'rust',
    'Imagem com o compilador Rust, útil no estágio de build.',
    ['1-bookworm', '1-slim-bookworm'],
    app,
  ),
  image(
    'Nginx',
    'nginx',
    'Servidor web, arquivos estáticos e proxy reverso.',
    ['alpine', 'stable-alpine', 'stable'],
    web,
  ),
  image(
    'Caddy',
    'caddy',
    'Servidor web e proxy reverso com HTTPS automático.',
    ['2-alpine', '2'],
    web,
  ),
  image(
    'Apache HTTP Server',
    'httpd',
    'Servidor web HTTP independente do PHP.',
    ['2.4-alpine', '2.4'],
    web,
  ),
  image(
    'PostgreSQL',
    'postgres',
    'Banco de dados relacional PostgreSQL.',
    ['18-alpine', '17-alpine', '16-alpine', '15-alpine'],
    data,
  ),
  image('MySQL', 'mysql', 'Banco de dados relacional MySQL.', ['8.4', '8.0'], data),
  image(
    'MariaDB',
    'mariadb',
    'Banco relacional com compatibilidade MySQL.',
    ['11.4', '10.11'],
    data,
  ),
  image(
    'Firebird',
    'firebirdsql/firebird',
    'Imagem publicada pelo projeto Firebird.',
    ['5', '4'],
    data,
    'https://hub.docker.com/r/firebirdsql/firebird/tags',
  ),
  image('MongoDB', 'mongo', 'Banco orientado a documentos.', ['8.0', '7.0'], data),
  image(
    'Redis',
    'redis',
    'Cache em memória e estruturas de dados.',
    ['8-alpine', '7-alpine'],
    queue,
  ),
  image('Memcached', 'memcached', 'Cache simples em memória.', ['1.6-alpine', '1.6'], queue),
  image(
    'RabbitMQ',
    'rabbitmq',
    'Filas de mensagens; management inclui interface web.',
    ['4-alpine', '4-management-alpine'],
    queue,
  ),
  image(
    'Alpine',
    'alpine',
    'Base Linux pequena, com shell e gerenciador apk.',
    ['3.23', '3.22'],
    os,
  ),
  image(
    'Debian',
    'debian',
    'Base Linux; a variante slim traz menos pacotes.',
    ['trixie-slim', 'bookworm-slim'],
    os,
  ),
  image('Ubuntu', 'ubuntu', 'Base Linux com versões LTS.', ['24.04', '22.04'], os),
] as const;
export const variantInfo = (repo: string, tag: string) =>
  repo === 'rabbitmq'
    ? tag.includes('management')
      ? 'Inclui o painel de administração web.'
      : 'Sem painel de administração web.'
    : repo === 'php'
      ? tag.endsWith('-apache')
        ? 'Servidor HTTP Apache integrado.'
        : tag.endsWith('-fpm')
          ? 'Processa PHP via FastCGI; use Nginx ou outro proxy compatível.'
          : 'Linha de comando e workers; não inclui servidor HTTP para produção.'
      : tag.includes('alpine')
        ? 'Variante Linux Alpine.'
        : tag.includes('slim')
          ? 'Variante menor, com menos pacotes.'
          : tag.endsWith('-jre')
            ? 'Ambiente para executar Java.'
            : tag.endsWith('-jdk')
              ? 'Ambiente para desenvolver e compilar Java.'
              : '';
const pinned: Partial<Record<Kind, string>> = {
  caddy: 'caddy',
  nginx: 'nginx',
  postgres: 'postgres',
  mysql: 'mysql',
  firebird: 'firebirdsql/firebird',
  mongo: 'mongo',
  redis: 'redis',
  memcached: 'memcached',
  rabbitmq: 'rabbitmq',
};
const preferred: Partial<Record<Kind, string[]>> = {
  api: ['node', 'python', 'php', 'mcr.microsoft.com/dotnet/aspnet', 'eclipse-temurin', 'golang'],
  frontend: ['nginx', 'httpd', 'node', 'caddy', 'php'],
  worker: ['node', 'python', 'php', 'golang', 'mcr.microsoft.com/dotnet/aspnet'],
  migrate: ['postgres', 'mysql', 'python', 'alpine'],
  scheduled: ['alpine', 'debian', 'ubuntu', 'node', 'python', 'php'],
};
export function imagesFor(kind: Kind, build: boolean) {
  const only = build ? 'node' : pinned[kind];
  if (only) return imageCatalog.filter((i) => i.repo === only);
  const order = preferred[kind] ?? [];
  const priority = (repo: string) => (order.indexOf(repo) < 0 ? order.length : order.indexOf(repo));
  return [...imageCatalog].sort((a, b) => priority(a.repo) - priority(b.repo));
}
export function imageLabel(ref: string) {
  return imageCatalog.find(
    (i) => ref === i.repo || ref.startsWith(i.repo + ':') || ref.startsWith(i.repo + '@'),
  )?.name;
}
