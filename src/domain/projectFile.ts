import { linkLabels, presets, type Project } from './model.ts';
import { isRecipe } from './appBuild.ts';
import { sides } from './anchors.ts';
import { validWaypoints } from './edgeRouting.ts';
import { isDockerAssets } from './dockerWorkbench.ts';

export const projectFileLimit = 5 * 1024 * 1024;
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: Record<string, unknown>, keys: string[]) =>
  keys.every((key) => typeof value[key] === 'string');
const bools = (value: Record<string, unknown>, keys: string[]) =>
  keys.every((key) => typeof value[key] === 'boolean');
const optional = (value: unknown, check: (value: Record<string, unknown>) => boolean) =>
  value === undefined || (object(value) && check(value));
const oneOf = (value: unknown, allowed: readonly string[]) =>
  typeof value === 'string' && allowed.includes(value);
const port = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value);
const coordinate = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const graphId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(value);

// Check document structure, not Compose deployability: unfinished projects are valid files.
function isProject(value: unknown): value is Project {
  if (
    !object(value) ||
    typeof value.title !== 'string' ||
    !Array.isArray(value.services) ||
    !Array.isArray(value.links) ||
    (value.dockerAssets !== undefined && !isDockerAssets(value.dockerAssets))
  )
    return false;
  const nodeIds = new Set<string>(),
    edgeIds = new Set<string>();
  for (const s of value.services as unknown[]) {
    if (
      !object(s) ||
      !graphId(s.id) ||
      nodeIds.has(s.id) ||
      !oneOf(s.kind, Object.keys(presets)) ||
      !strings(s, ['name', 'image', 'command', 'health', 'network', 'context']) ||
      !bools(s, ['volume']) ||
      !optional(
        s.appBuild,
        (b) => oneOf(b.source, ['existing','guided','custom','shared']) &&
          strings(b, ['dockerfile','content','ignore','serviceId']) &&
          (b.recipe === undefined || isRecipe(b.recipe)),
      ) ||
      !coordinate(s.x) ||
      !coordinate(s.y) ||
      !port(s.port) ||
      !port(s.publicPort) ||
      !oneOf(s.mode, ['image', 'build']) ||
      (s.baseImage !== undefined && typeof s.baseImage !== 'string') ||
      (s.replicas !== undefined && !coordinate(s.replicas)) ||
      (s.panelPort !== undefined && !coordinate(s.panelPort)) ||
      (s.rabbitHostname !== undefined && typeof s.rabbitHostname !== 'string') ||
      !optional(
        s.proxyConfig,
        (p) =>
          oneOf(p.mode, ['local', 'automatic', 'provided']) &&
          strings(p, ['domain']) &&
          bools(p, ['redirect']),
      ) ||
      !optional(
        s.wineConfig,
        (w) =>
          oneOf(w.arch, ['win32', 'win64']) &&
          strings(w, ['executable', 'args']) &&
          bools(w, ['virtualDisplay', 'persistData']),
      ) ||
      !optional(s.schedule, (c) => strings(c, ['expression', 'timezone'])) ||
      (s.postgresInitScripts !== undefined &&
        (!Array.isArray(s.postgresInitScripts) ||
          !s.postgresInitScripts.every((source) => typeof source === 'string'))) ||
      !optional(
        s.runtime,
        (r) =>
          Array.isArray(r.mounts) &&
          r.mounts.every(
            (m) =>
              object(m) &&
              oneOf(m.kind, ['bind', 'file', 'volume', 'secret']) &&
              strings(m, ['source', 'target']) &&
              bools(m, ['readOnly']),
          ) &&
          Array.isArray(r.env) &&
          r.env.every(
            (e) =>
              object(e) && oneOf(e.mode, ['literal', 'reference']) && strings(e, ['name', 'value']),
          ),
      )
    )
      return false;
    nodeIds.add(s.id);
  }
  for (const e of value.links as unknown[]) {
    if (
      !object(e) ||
      !graphId(e.id) ||
      edgeIds.has(e.id) ||
      !graphId(e.from) ||
      !graphId(e.to) ||
      e.from === e.to ||
      !nodeIds.has(e.from) ||
      !nodeIds.has(e.to) ||
      !oneOf(e.kind, Object.keys(linkLabels)) ||
      (e.sourceSide !== undefined && !oneOf(e.sourceSide, sides)) ||
      (e.targetSide !== undefined && !oneOf(e.targetSide, sides)) ||
      (e.waypoints !== undefined && !validWaypoints(e.waypoints))
    )
      return false;
    edgeIds.add(e.id);
  }
  return true;
}
// The on-disk format identifier stays stable for projects saved before the rename.
export function writeProjectFile(project: Project) {
  return JSON.stringify({ format: 'infracanvas', version: 1, project }, null, 2) + '\n';
}
export function readProjectFile(content: string): Project {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Error('O arquivo não é um projeto do Malhiva.');
  }
  if (!object(data) || data.format !== 'infracanvas')
    throw new Error(
      'Escolha um arquivo .malhiva ou .infracanvas salvo pelo editor. O Compose não é um projeto editável.',
    );
  if (data.version !== 1) throw new Error('Esta versão do arquivo não é compatível com o editor.');
  if (!isProject(data.project)) throw new Error('O arquivo tem dados de projeto inválidos.');
  return data.project;
}
export function projectFileName(title: string) {
  const name = title
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${name && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? name : 'projeto'}.malhiva`;
}
