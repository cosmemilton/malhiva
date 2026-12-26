import { zipArchive } from '../lib/zip.ts';
import { Alias, Document, isMap, isSeq, Scalar, YAMLMap, YAMLSeq } from 'yaml';

export type FieldType = 'map' | 'list' | 'text' | 'number' | 'bool' | 'nil' | 'alias';
export const fieldTypes: Record<FieldType, string> = {
  map: 'Grupo de campos',
  list: 'Lista',
  text: 'Texto',
  number: 'Número',
  bool: 'Sim / Não',
  nil: 'Nulo',
  alias: 'Referência a âncora',
};
export type Field = {
  id: string;
  name: string;
  type: FieldType;
  value: string;
  children: Field[];
  anchor: string;
  tag: '' | '!reset' | '!override';
};
export type DockerFileKind = 'compose' | 'dockerfile' | 'ignore';
export type DockerLine = { id: string; instruction: string; value: string };
export type DockerAsset = {
  id: string;
  name: string;
  kind: DockerFileKind;
  fields: Field[];
  lines: DockerLine[];
};
export const maxDepth = 30;
export const dockerInstructions = [
  'FROM',
  'ARG',
  'RUN',
  'ENV',
  'WORKDIR',
  'COPY',
  'ADD',
  'USER',
  'EXPOSE',
  'VOLUME',
  'LABEL',
  'ENTRYPOINT',
  'CMD',
  'HEALTHCHECK',
  'SHELL',
  'STOPSIGNAL',
  'ONBUILD',
  'MAINTAINER',
  '#',
  '(linha livre)',
];
export const newField = (name = '', type: FieldType = 'text'): Field => ({
  id: crypto.randomUUID(),
  name,
  type,
  value: '',
  children: [],
  anchor: '',
  tag: '',
});
export const commonFields: Record<string, readonly [string, FieldType][]> = {
  root: [
    ['services', 'map'],
    ['name', 'text'],
    ['version', 'text'],
    ['networks', 'map'],
    ['volumes', 'map'],
    ['secrets', 'map'],
    ['configs', 'map'],
    ['include', 'list'],
    ['jobs', 'map'],
    ['models', 'map'],
  ],
  service: [
    ['image', 'text'],
    ['build', 'map'],
    ['command', 'list'],
    ['entrypoint', 'list'],
    ['ports', 'list'],
    ['expose', 'list'],
    ['volumes', 'list'],
    ['depends_on', 'map'],
    ['networks', 'list'],
    ['environment', 'map'],
    ['env_file', 'list'],
    ['healthcheck', 'map'],
    ['restart', 'text'],
    ['deploy', 'map'],
    ['profiles', 'list'],
    ['labels', 'map'],
    ['cpus', 'text'],
    ['mem_limit', 'text'],
    ['user', 'text'],
    ['working_dir', 'text'],
    ['extra_hosts', 'list'],
    ['hostname', 'text'],
    ['container_name', 'text'],
    ['security_opt', 'list'],
    ['cap_drop', 'list'],
    ['cap_add', 'list'],
    ['logging', 'map'],
    ['ulimits', 'map'],
    ['sysctls', 'map'],
    ['tmpfs', 'list'],
    ['privileged', 'bool'],
  ],
  build: [
    ['context', 'text'],
    ['dockerfile', 'text'],
    ['dockerfile_inline', 'text'],
    ['args', 'map'],
    ['target', 'text'],
    ['platforms', 'list'],
    ['additional_contexts', 'map'],
    ['secrets', 'list'],
    ['ssh', 'list'],
  ],
  healthcheck: [
    ['test', 'list'],
    ['interval', 'text'],
    ['timeout', 'text'],
    ['retries', 'number'],
    ['start_period', 'text'],
    ['disable', 'bool'],
  ],
  deploy: [
    ['replicas', 'number'],
    ['resources', 'map'],
    ['restart_policy', 'map'],
    ['placement', 'map'],
    ['update_config', 'map'],
  ],
  resources: [
    ['limits', 'map'],
    ['reservations', 'map'],
  ],
  networks: [
    ['driver', 'text'],
    ['external', 'bool'],
    ['name', 'text'],
    ['internal', 'bool'],
    ['attachable', 'bool'],
    ['ipam', 'map'],
    ['driver_opts', 'map'],
  ],
  volumes: [
    ['driver', 'text'],
    ['external', 'bool'],
    ['name', 'text'],
    ['driver_opts', 'map'],
  ],
  dependency: [
    ['condition', 'text'],
    ['restart', 'bool'],
    ['required', 'bool'],
  ],
};
export const isDockerPath = (value: string) =>
  value.length <= 240 &&
  value
    .split('/')
    .every(
      (part) =>
        !!part &&
        part !== '.' &&
        part !== '..' &&
        !/[\\\x00-\x1f:$*?"<>|]/.test(part) &&
        !/[. ]$/.test(part),
    );

export function isDockerAssets(value: unknown): value is DockerAsset[] {
  if (!Array.isArray(value) || value.length > 250) return false;
  let count = 0;
  type Obj = Record<string, unknown>;
  const obj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
  const strings = (v: Obj, keys: string[]) => keys.every((k) => typeof v[k] === 'string');
  const fields = (array: unknown, depth: number): boolean =>
    Array.isArray(array) &&
    depth <= maxDepth &&
    array.every(
      (v) =>
        ++count <= 50000 &&
        obj(v) &&
        strings(v, ['id', 'name', 'value', 'anchor']) &&
        typeof v.type === 'string' &&
        Object.hasOwn(fieldTypes, v.type) &&
        ['', '!reset', '!override'].includes(String(v.tag)) &&
        fields(v.children, depth + 1),
    );
  return value.every(
    (v) =>
      obj(v) &&
      strings(v, ['id', 'name']) &&
      ['compose', 'dockerfile', 'ignore'].includes(String(v.kind)) &&
      fields(v.fields, 0) &&
      Array.isArray(v.lines) &&
      v.lines.length <= 10000 &&
      v.lines.every((l) => obj(l) && strings(l, ['id', 'instruction', 'value'])),
  );
}

export function renderCompose(fields: Field[]): string {
  const doc = new Document();
  const seen = new Set<string>();
  function tree(entries: Field[], map: boolean): YAMLMap | YAMLSeq {
    const collection = map ? new YAMLMap(doc.schema) : new YAMLSeq(doc.schema);
    const names = new Set<string>();
    for (const field of entries) {
      const { name, value, type, children, anchor, tag } = field;
      if (map && (!name.trim() || names.has(name)))
        throw Error('Preencha os nomes e elimine campos duplicados no mesmo grupo.');
      names.add(name);
      let child;
      if (type === 'map' || type === 'list') child = tree(children, type === 'map');
      else if (type === 'alias') {
        if (!seen.has(value))
          throw Error('A referência deve apontar para uma âncora anterior: ' + value);
        if (anchor || tag) throw Error('Uma referência não recebe outra âncora nem uma etiqueta.');
        child = new Alias(value);
      } else if (type === 'number') {
        if (
          !/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ||
          !Number.isFinite(Number(value))
        )
          throw Error('Número inválido: ' + name);
        const decimal = /[.e]/i.test(value);
        child = decimal ? new Scalar(Number(value)) : new Scalar(BigInt(value));
        if (decimal && Number.isInteger(Number(value))) child.minFractionDigits = 1;
      } else if (type === 'nil') child = new Scalar(null);
      else if (type === 'bool') child = new Scalar(value === 'true');
      else child = new Scalar(value);
      if (anchor) {
        if (!/^[\w.-]+$/.test(anchor) || seen.has(anchor))
          throw Error('Nome de âncora inválido ou duplicado: ' + anchor);
        if (!(child instanceof Alias)) child.anchor = anchor;
        seen.add(anchor);
      }
      if (tag && !(child instanceof Alias)) child.tag = tag;
      if (isMap(collection)) {
        const key = new Scalar(name);
        if (name === '<<') key.type = Scalar.PLAIN;
        collection.set(key, child);
      } else if (isSeq(collection)) collection.add(child);
    }
    return collection;
  }
  doc.contents = tree(fields, true);
  return doc.toString({ lineWidth: 0 });
}

export function renderDockerAsset(file: DockerAsset): string {
  if (!isDockerPath(file.name))
    throw Error('Use um caminho relativo válido, como docker/app.Dockerfile.');
  if (file.kind === 'compose') return renderCompose(file.fields);
  return (
    file.lines
      .map(({ instruction, value }) => {
        if (file.kind === 'ignore' || instruction === '(linha livre)') return value;
        if (instruction === '#') return '#' + (value ? ' ' + value : '');
        if (!dockerInstructions.includes(instruction) || !value.trim())
          throw Error('Preencha os argumentos de ' + instruction + '.');
        return instruction + ' ' + value;
      })
      .join('\n') + '\n'
  );
}

export function dockerArchive(files: DockerAsset[]): Blob {
  return zipArchive(files.map((file) => ({ path: file.name, text: renderDockerAsset(file) })));
}