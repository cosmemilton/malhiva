import { normalizeRuntimePath, type RuntimeMount, type Service } from './model.ts';

export const postgresInitDirectory = '/docker-entrypoint-initdb.d';
export const postgresScriptExtension = /\.sql(?:\.gz)?$/i;

export function supportsPostgresInit(service: Service) {
  return service.kind === 'postgres' && service.mode === 'image' &&
    /^(?:(?:docker\.io\/)?library\/)?postgres(?::[\w.-]+)?(?:@sha256:[a-f0-9]{64})?$/i.test(service.image.trim());
}

export function postgresInitMounts(sources: string[]): RuntimeMount[] {
  const digits = Math.max(2, String((sources.length - 1) * 10).length);
  return sources.map((value, index) => {
    const source = normalizeRuntimePath(value);
    const basename = source.split('/').at(-1) ?? '';
    const extension = basename.match(postgresScriptExtension)?.[0] ?? '';
    const name = basename.slice(0, basename.length - extension.length)
      .replace(/^\d+[-_. ]+/, '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_.-]+/g, '-').replace(/^[._-]+|[._-]+$/g, '');
    const prefix = String(index * 10).padStart(digits, '0');
    return {
      kind: 'file', source, readOnly: true,
      target: postgresInitDirectory + '/' + prefix + '-' + (name || 'script') + extension.toLowerCase(),
    };
  });
}

export function runtimeMounts(service: Service): RuntimeMount[] {
  return [...(service.runtime?.mounts ?? []),
    ...(supportsPostgresInit(service) ? postgresInitMounts(service.postgresInitScripts ?? []) : [])];
}
