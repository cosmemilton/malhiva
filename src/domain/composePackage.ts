import { defaultWine, normalizeRuntimePath, wineExe, type Project } from './model.ts';
import { runtimeMounts } from './postgresInit.ts';
import { isSafeZipPath, zipArchive, type ZipEntry } from '../lib/zip.ts';

import { buildSpec } from './appBuild.ts';

export const guideName = 'LEIA-ME-MALHIVA.txt';
const parent = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));

export function composePackage(project: Project, files: Record<string, string>) {
  const generated = Object.entries(files).map(([path, text]) => ({
    path: path.replace(/^\.\//, ''),
    text,
  }));
  const buildInputs: string[] = [];
  const runtimeInputs = new Set<string>();
  const folders = new Set<string>();

  for (const service of project.services) {
    if (service.kind === 'wine' && service.mode === 'build') {
      const dockerfile = generated.find(
        ({ path }) => path === 'wine/' + service.name + '/Dockerfile.' + service.name + '.wine',
      );
      if (dockerfile) {
        const bin = parent(dockerfile.path) + '/bin/';
        const executable = bin + wineExe((service.wineConfig ?? defaultWine).executable);
        buildInputs.push(executable);
        folders.add(bin.slice(0, -1));
        folders.add(parent(executable));
      }
    } else if (service.mode === 'build' && service.kind !== 'scheduled') {
      const spec = buildSpec(project, service);
      if (spec?.owner === service || !spec) {
        const source = normalizeRuntimePath(spec?.context ?? service.context);
        buildInputs.push((source === '.' ? './' : source + '/') + ' (código do projeto)');
        if (source.startsWith('./')) folders.add(source.slice(2));
        if (spec && !spec.generated) {
          buildInputs.push('./' + spec.output + ' (Dockerfile existente)');
          folders.add(parent(spec.output));
        }
      }
    }
    if ((service.kind === 'caddy' || service.kind === 'nginx') &&
        service.proxyConfig?.mode === 'provided' &&
        project.links.some((link) => link.from === service.id && link.kind === 'route')) {
      const tls = 'tls/' + service.name;
      folders.add(tls);
      runtimeInputs.add('./' + tls + '/fullchain.pem');
      runtimeInputs.add('./' + tls + '/privkey.pem');
    }
    for (const mount of runtimeMounts(service)) {
      if (mount.kind === 'volume') continue;
      const source = normalizeRuntimePath(mount.source);
      runtimeInputs.add(source + (mount.kind === 'bind' ? '/' : ''));
      if (source.startsWith('./')) {
        const path = source.slice(2);
        folders.add(mount.kind === 'bind' ? path : parent(path));
      }
    }
  }

  const environment = (files['.env.example'] ?? '').split('\n').map((line) => line.trim())
    .filter(Boolean).map((line) => line.split('=')[0]);
  const occupied = new Set([...generated.map(({path}) => path.toLowerCase()), guideName.toLowerCase()]);
  const directories = [...folders].filter((path) => path && isSafeZipPath(path) &&
    !path.split('/').some((_, i, parts) => occupied.has(parts.slice(0, i + 1).join('/').toLowerCase())));
  const guide = [
    'Malhiva | Antes de subir',
    '',
    '1. Extraia o ZIP inteiro em uma pasta.',
    ...(buildInputs.length ? ['2. Forneça os arquivos para compilar:', ...buildInputs.map((p) => '   - ' + p),
      ...(project.services.some((s) => s.kind === 'wine' && s.mode === 'build')
        ? ['   Coloque as DLLs e demais dependências do EXE junto dele.'] : [])] : []),
    ...(runtimeInputs.size ? ['Antes de subir, forneça os arquivos ou pastas montados:',
      ...[...runtimeInputs].map((p) => '   - ' + p)] : []),
    ...(environment.length ? ['Copie .env.example para .env e preencha: ' + environment.join(', ') + '.'] : []),
    'O ZIP não inclui binários, código local nem o conteúdo dos caminhos referenciados.',
    '',
    'No terminal, na pasta do compose.yaml, com o Docker aberto:',
    'docker compose config -q',
    'docker compose up -d' + (project.services.some((s) => s.mode === 'build' || s.kind === 'scheduled') ? ' --build' : ''),
    '',
  ].join('\n');
  const entries: ZipEntry[] = [
    ...generated,
    { path: guideName, text: guide },
    ...[...new Map(directories.map((p) => [p.toLowerCase(), p])).values()].sort()
      .map((path) => ({ path: path + '/', directory: true })),
  ];
  return {
    buildInputs, runtimeInputs: [...runtimeInputs], environment, guide,
    makeZip: () => zipArchive(entries),
    name: (project.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'malhiva') + '-compose.zip',
    buildFlag: project.services.some((s) => s.mode === 'build' || s.kind === 'scheduled'),
  };
}
