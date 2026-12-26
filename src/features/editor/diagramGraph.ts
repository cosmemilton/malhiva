import { MarkerType, type Node, type Edge } from '@xyflow/react';
import { presets, type Project, type Service } from '../../domain/model';
import { planProjectRoutes, type Point } from '../../domain/edgeRouting';
import { appearance } from '../../components/canvas/ConnectionEdge';

type DiagramOptions = {
  project: Project;
  selected: string | null;
  link: string | null;
  layer: number;
  reconnectNode: string | null;
  openImage: (id: string) => void;
  onRoute: (id: string, points: Point[]) => void;
  panning: boolean;
  layout: ReturnType<typeof planProjectRoutes>;
};
export function createDiagramGraph({
  project,
  selected,
  link,
  layer,
  reconnectNode,
  openImage,
  onRoute,
  panning,
  layout,
}: DiagramOptions) {
  const emph = (s: Service) =>
    layer === 0 ||
    (layer === 1 && (s.kind === 'caddy' || s.kind === 'nginx')) ||
    (layer === 2 && (presets[s.kind].database || s.volume)) ||
    (layer === 3 &&
      (s.kind === 'migrate' || s.kind === 'scheduled' || s.kind === 'worker' || !!s.health));
  const nodes: Node[] = project.services.map((s) => {
    const ports: Record<string, boolean> = {};
    const incomingFrom: string[] = [];
    for (const l of project.links) {
      const planned = layout.byEdge.get(l.id);
      if (l.from === s.id && planned?.source) ports[planned.source.id] = true;
      if (l.to === s.id) {
        if (planned?.target) ports[planned.target.id] = true;
        incomingFrom.push(l.from);
      }
    }
    return {
      id: s.id,
      type: 'tile',
      position: { x: s.x, y: s.y },
      data: {
        s,
        ports,
        portLayout: layout.byNode.get(s.id) ?? [],
        incomingFrom,
        reconnecting: reconnectNode !== null,
        reconnect: s.id === reconnectNode,
        findImage: s.kind === 'wine' ? undefined : () => openImage(s.id),
      },
      selected: s.id === selected,
      style: { opacity: emph(s) || s.id === selected ? 1 : 0.43 },
    };
  });

  const edges: Edge[] = project.links.map((e) => ({
    id: e.id,
    type: 'semantic',
    source: e.from,
    target: e.to,
    sourceHandle: layout.byEdge.get(e.id)?.source.id,
    targetHandle: layout.byEdge.get(e.id)?.target.id,
    selected: e.id === link,
    reconnectable: e.id === link,
    data: { kind: e.kind, route: layout.routes.get(e.id), obstacles: layout.obstacles, onRoute, editable: !panning },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: appearance[e.kind][0],
      width: 14,
      height: 14,
    },
  }));
  return { nodes, edges };
}
