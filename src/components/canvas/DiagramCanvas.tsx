import type { ComponentProps, DragEvent, RefObject } from 'react';
import { ReactFlow, Background, SelectionMode, useConnection, type ReactFlowProps } from '@xyflow/react';
import { Tile } from './ServiceNode';
import { FlowEdge } from './ConnectionEdge';
import { Overview } from './Overview';
import { DiagramControls } from './DiagramControls';
import { DiagramLayers } from './DiagramLayers';
import { Icon } from '../ui/icons';
import type { Project } from '../../domain/model';
import '../../styles/connection-ports.css';
import '../../styles/edge-routing.css';

function ConnectionDragHint({ hide }: { hide: boolean }) {
  const dragging = useConnection((connection) => connection.inProgress);
  const reconnecting = useConnection((connection) => Boolean(connection.fromNode?.data.reconnecting));
  return dragging && !reconnecting && !hide
    ? <div className="connection-drag-hint" role="status">Solte em um dos pontos destacados para conectar.</div>
    : null;
}

const nodeTypes = { tile: Tile },
  edgeTypes = { semantic: FlowEdge };
type DiagramCanvasProps = {
  frame: RefObject<HTMLElement | null>;
  project: Project;
  layer: number;
  setLayer: (layer: number) => void;
  projectError: string;
  clearError: () => void;
  flow: ReactFlowProps;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  controls: ComponentProps<typeof DiagramControls>;
  center: (x: number, y: number) => void;
};
export function DiagramCanvas({
  frame,
  project,
  layer,
  setLayer,
  projectError,
  clearError,
  flow,
  onDragOver,
  onDrop,
  controls,
  center,
}: DiagramCanvasProps) {
  const { panning, connecting } = controls;
  return (
    <section
      className={'diagram' + (panning ? ' is-panning' : '')}
      ref={frame}
      aria-label="Diagrama"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <DiagramLayers layer={layer} setLayer={setLayer} />
      {projectError && (
        <div className="project-error" role="alert">
          <span>{projectError}</span>
          <button type="button" className="plain" aria-label="Dispensar aviso" onClick={clearError}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {connecting && !panning && (
        <div className="notice">Selecione a origem e depois o destino.</div>
      )}
      <ReactFlow
        {...flow}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        minZoom={0.25}
        maxZoom={2}
        panActivationKeyCode={null}
        panOnDrag={panning ? [0, 1, 2] : [1, 2]}
        selectionOnDrag={!panning}
        selectionMode={SelectionMode.Partial}
        nodesDraggable={!panning}
        nodesConnectable={!panning}
        edgesReconnectable={!panning}
        connectOnClick={!panning}
        reconnectRadius={13}
        deleteKeyCode={null}
        nodesFocusable
        edgesFocusable
      >
        <Background gap={18} size={1.2} color="var(--dots)" />
        <ConnectionDragHint hide={panning || connecting} />
      </ReactFlow>
      <Overview services={project.services} links={project.links} center={center} />
      <DiagramControls {...controls} />
    </section>
  );
}
