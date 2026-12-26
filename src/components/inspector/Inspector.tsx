import { useState } from 'react';
import { InspectorRemoveMenu } from './InspectorRemoveMenu';
import type { Link, LinkKind, Service } from '../../domain/model';
import type { Endpoint, AnchorSide } from '../../domain/anchors';
import { Icon } from '../ui/icons';
import { ServiceInspector, type ServiceInspectorProps } from './ServiceInspector';
import { LinkAnchors, LinkControl, LinkExample } from './ConnectionSettings';
import { PropertyGroup, PropertyPanels } from './PropertyPanels';

type ConnectionProps = {
  conn: Link;
  from: Service;
  to: Service;
  close: () => void;
  remove: () => void;
  changeKind: (kind: LinkKind) => void;
  setAnchor: (end: Endpoint, side: AnchorSide) => void;
  resetRoute: () => void;
  snippet: (name: string | undefined, dependenciesOnly?: boolean) => string;
};
function ConnectionInspector({
  conn,
  from,
  to,
  close,
  remove,
  changeKind,
  setAnchor,
  resetRoute,
  snippet,
}: ConnectionProps) {
  const [menu, setMenu] = useState(false);
  return (
    <>
      <div className="inspector-head">
        <span className="kind line-icon">
          <Icon name="link" />
        </span>
        <h2>Configurar conexão</h2>
        <InspectorRemoveMenu subject="conexão" open={menu} setOpen={setMenu} remove={remove} resetRoute={resetRoute} manualRoute={!!conn.waypoints?.length} />
        <button className="plain" aria-label="Fechar detalhes" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <PropertyPanels>
        <PropertyGroup id="connection-type" title="Relação" icon="link" defaultOpen terms="tipo de conexão usa rota aguarda pronto concluir dependência">
          <LinkControl kind={conn.kind} change={changeKind} />
        </PropertyGroup>
        <PropertyGroup id="connection-anchors" title="Pontas no diagrama" icon="network" defaultOpen terms="origem destino lado borda conector">
          <LinkAnchors link={conn} services={[from,to]} change={setAnchor} />
        </PropertyGroup>
        <PropertyGroup id="connection-routing" title="Traçado" icon="route" summary={conn.waypoints?.length?'Manual':'Automático'} terms="linha caminho traçado dobrar mover trecho automático manual">
          <p>Selecione a linha e arraste uma alça para ajustar o caminho. Apenas o desenho muda, não o Compose.</p>
          <button type="button" disabled={!conn.waypoints?.length} onClick={resetRoute}>Voltar ao traçado automático</button>
        </PropertyGroup>
        <PropertyGroup id="connection-preview" title="Prévia da conexão" icon="file" defaultOpen terms="compose yaml regra acesso diagrama">
        <LinkExample
          from={from}
          to={to}
          kind={conn.kind}
          change={changeKind}
          yaml={
            snippet(from.name)
              ? snippet(from.name, true) || '# Nenhuma dependência ativa para este serviço.'
              : 'Corrija os erros de validação para gerar YAML.'
          }
        />
        </PropertyGroup>
      </PropertyPanels>
    </>
  );
}

type InspectorProps = {
  inspectorCollapsed: boolean;
  toggle: () => void;
  service: ServiceInspectorProps | null;
  connection: ConnectionProps | null;
};
export function Inspector({ inspectorCollapsed, toggle, service, connection }: InspectorProps) {
  return (
    <aside className="inspector" aria-label="Painel direito">
      <div className="inspector-rail">
        <span hidden={inspectorCollapsed}>Detalhes</span>
        <button
          type="button"
          className="plain inspector-toggle"
          aria-label={inspectorCollapsed ? 'Expandir painel direito' : 'Recolher painel direito'}
          title={inspectorCollapsed ? 'Expandir painel direito' : 'Recolher painel direito'}
          aria-expanded={!inspectorCollapsed}
          aria-controls="inspector-content"
          onClick={toggle}
        >
          <span aria-hidden="true">{inspectorCollapsed ? '«' : '»'}</span>
        </button>
      </div>

      <div id="inspector-content" hidden={inspectorCollapsed}>
        {service ? (
          <ServiceInspector {...service} />
        ) : connection ? (
          <ConnectionInspector key={connection.conn.id} {...connection} />
        ) : (
          <div className="inspector-body empty">
            <h2>Detalhes</h2>
            <p>Selecione um serviço ou uma conexão.</p>
          </div>
        )}
      </div>
    </aside>
  );
}
