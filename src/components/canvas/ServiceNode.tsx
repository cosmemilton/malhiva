import { useLayoutEffect } from 'react';
import { Handle, Position, useConnection, useUpdateNodeInternals } from '@xyflow/react';
import { presets, replicaCount, type Service } from '../../domain/model';
import { imageLabel } from '../../domain/imageCatalog';
import { buildLabel } from '../../domain/appBuild';
import { sides, sideLabels, basePortFraction, type PortLayout } from '../../domain/anchors';
import { Icon, KindIcon } from '../ui/icons';

export function short(s: Service) {
  return s.kind === 'wine'
    ? 'Aplicação Windows'
    : s.kind === 'caddy' || s.kind === 'nginx'
      ? 'Proxy' + (s.publicPort ? ' · ' + s.publicPort + ' → ' + s.port : '')
      : s.kind === 'api'
        ? ((s.mode === 'build' ? buildLabel(s) : imageLabel(s.image)) ?? 'API') +
          (s.port ? ' · ' + s.port : '')
        : presets[s.kind].label + (s.port ? ' · ' + s.port : '');
}

export function Tile({
  data,
  selected,
}: {
  data: {
    s: Service;
    ports?: Record<string, boolean>;
    portLayout?: PortLayout[];
    incomingFrom?: string[];
    reconnecting?: boolean;
    reconnect?: boolean;
    findImage?: () => void;
  };
  selected: boolean;
}) {
  const s = data.s;
  const replicas = replicaCount(s);
  const startId = useConnection((connection) => connection.inProgress ? connection.fromNode.id : null);
  const dragState = !data.reconnecting && startId
    ? startId === s.id ? 'origin' : data.incomingFrom?.includes(startId) ? 'blocked' : 'destination'
    : undefined;
  const portLayout = sides.flatMap(side => (['source','target'] as const).flatMap(end => {
    const planned = data.portLayout?.filter(p => p.side===side && p.end===end) ?? [];
    return planned.length ? planned : [{id:end+'-'+side,end,side,fraction:basePortFraction(end,side)}];
  }));
  const portSignature=portLayout.map(p=>p.id+':'+p.fraction).join('|');
  const updateNodeInternals=useUpdateNodeInternals();
  useLayoutEffect(()=>{updateNodeInternals(s.id);},[s.id,portSignature,updateNodeInternals]);
  const port = (name: string) => (data.ports?.[name] ? 'used-port' : '');
  return (
    <div
      className={
        'tile tile-' +
        s.kind +
        ' ' +
        (selected ? 'picked' : '') +
        (data.reconnect ? ' reconnect-target' : '') + (data.reconnecting ? ' reconnecting-ports' : '')
      }
      data-connection-state={dragState}
    >
      <Handle
        type="target"
        id="target-left-low"
        className={'legacy-port ' + port('target-left-low')}
        position={Position.Left}
        style={{ top: '88%' }}
      />
      {portLayout.map(({id,end,side,fraction}) => (
        <Handle key={id} id={id} type={end}
          position={{left:Position.Left,right:Position.Right,top:Position.Top,bottom:Position.Bottom}[side]}
          title={(end === 'source' ? 'Arraste daqui para conectar' : 'Solte aqui para conectar') + ' · ' + sideLabels[side]}
          isConnectableStart={end === 'source'} className={port(id)}
          style={side === 'left' || side === 'right' ? { top: (fraction*100)+'%' } : { left: (fraction*100)+'%' }}
        />
      ))}
      <KindIcon kind={s.kind} />
      <div className="tile-label">
        <strong>{s.name}</strong>
        <small>{short(s)}</small>
      </div>
      {replicas > 1 && (
        <span className="tile-replicas" title={replicas + ' réplicas'}>
          ×{replicas}
        </span>
      )}
      {selected && data.findImage ? (
        <button
          type="button"
          className="tile-image-search nodrag nopan"
          title="Buscar imagem"
          aria-label={'Buscar imagem no card ' + s.name}
          onClick={(e) => {
            e.stopPropagation();
            data.findImage?.();
          }}
        >
          <Icon name="search" size={16} />
        </button>
      ) : (
        <Icon name="more" size={18} />
      )}
    </div>
  );
}
