import type { Link, Project, Service } from './model.ts';

export const sides = ['left', 'right', 'top', 'bottom'] as const;
export type AnchorSide = (typeof sides)[number];
export type Endpoint = 'source' | 'target';
export const sideLabels: Record<AnchorSide, string> = {
  left: 'Esquerda', right: 'Direita', top: 'Em cima', bottom: 'Embaixo',
};
export const isSide = (value: unknown): value is AnchorSide => sides.some(s => s === value);
export function sideFromHandle(handle: string | null | undefined): AnchorSide | undefined {
  const side = handle?.split('-')[1];
  return isSide(side) ? side : undefined;
}

export const tileSize = (service: Service) => ({
  width: ({ postgres: 246, migrate: 236, wine: 230, worker: 223 } as Record<string, number>)[service.kind] ?? 220,
  height: 87,
});
export const centerOf = (service: Service) => ({
  x: service.x + tileSize(service).width / 2,
  y: service.y + tileSize(service).height / 2,
});

// Decisions use geometry, never the id/name of a service or example edge.
export function linkSide(link: Link, end: Endpoint, services: Service[] = []): AnchorSide {
  const chosen = end === 'source' ? link.sourceSide : link.targetSide;
  if (isSide(chosen)) return chosen;
  const source = services.find(s => s.id === link.from);
  const target = services.find(s => s.id === link.to);
  if (!source || !target) return end === 'source' ? 'right' : 'left';
  const a = centerOf(source), b = centerOf(target), dx = b.x - a.x, dy = b.y - a.y;
  const horizontal: AnchorSide = dx >= 0 ? 'right' : 'left';
  const oppositeHorizontal: AnchorSide = dx >= 0 ? 'left' : 'right';
  const vertical: AnchorSide = dy >= 0 ? 'bottom' : 'top';
  const oppositeVertical: AnchorSide = dy >= 0 ? 'top' : 'bottom';
  if (Math.abs(dy) <= 105) return end === 'source' ? horizontal : oppositeHorizontal;
  if (Math.abs(dx) <= 130) return end === 'source' ? vertical : oppositeVertical;
  // Diagonal: depart vertically and approach horizontally, keeping clear of both rows.
  return end === 'source' ? vertical : oppositeHorizontal;
}

export type PortLayout = { id: string; end: Endpoint; side: AnchorSide; fraction: number };
export type EdgePorts = { source: PortLayout; target: PortLayout };
export const basePortFraction = (end: Endpoint, side: AnchorSide) =>
  (end === 'source' && side === 'left') || (end === 'target' && side === 'right') ? .66
    : (end === 'source' && side === 'top') || (end === 'target' && side === 'bottom') ? .56 : .5;

export function planPorts(project: Project) {
  const byNode = new Map<string, PortLayout[]>();
  const byEdge = new Map<string, EdgePorts>();
  const serviceMap = new Map(project.services.map(s => [s.id, s]));
  type Entry = { link: Link; end: Endpoint; side: AnchorSide; opposite: Service };
  const groups = new Map<string, Entry[]>();
  for (const link of project.links) {
    for (const end of ['source', 'target'] as const) {
      const node = end === 'source' ? link.from : link.to;
      const opposite = serviceMap.get(end === 'source' ? link.to : link.from);
      if (!opposite || !serviceMap.has(node)) continue;
      const side = linkSide(link, end, project.services);
      const key = node + ':' + end + ':' + side;
      groups.set(key, [...(groups.get(key) ?? []), { link, end, side, opposite }]);
    }
  }
  for (const entries of groups.values()) {
    const { end, side } = entries[0];
    const node = end === 'source' ? entries[0].link.from : entries[0].link.to;
    const verticalSide = side === 'left' || side === 'right';
    entries.sort((a,b) => {
      const ac = centerOf(a.opposite), bc = centerOf(b.opposite);
      return (verticalSide ? ac.y - bc.y : ac.x - bc.x) || a.opposite.id.localeCompare(b.opposite.id);
    });
    entries.forEach((entry,index) => {
      const fraction = entries.length === 1 ? basePortFraction(end,side) : .18 + .64 * (index + 1) / (entries.length + 1);
      const port = { id: end + '-' + side + (index ? '-' + (index+1) : ''), end, side, fraction };
      byNode.set(node, [...(byNode.get(node) ?? []), port]);
      const edge = byEdge.get(entry.link.id) ?? {} as EdgePorts;
      edge[end] = port;
      byEdge.set(entry.link.id,edge);
    });
  }
  return { byNode, byEdge };
}
