import { PropertyGroup } from './PropertyPanels';
import { rabbitImage, rabbitPanelPort } from '../../domain/rabbitPanel';
import type { Service } from '../../domain/model';

export function RabbitPanelSettings({
  service,
  edit,
}: {
  service: Service;
  edit: (update: Partial<Service>) => void;
}) {
  if (service.kind !== 'rabbitmq') return null;
  const open = service.panelPort !== undefined;
  return (
    <PropertyGroup className="panel-settings" id="rabbit-panel" title="Painel web" icon="frontend" terms="rabbitmq painel web porta hostname nome nó" summary={open ? "Ativo" : "Inativo"} summaryType={open ? "active" : undefined}>
      <div className="property-health">
        <span>Painel de administração</span>
        <button
          type="button"
          className="toggle"
          role="switch"
          aria-label="Ativar painel web"
          aria-checked={open}
          onClick={() =>
            edit({
              panelPort: open ? undefined : rabbitPanelPort,
              image: rabbitImage(service.image, !open),
            })
          }
        >
          <span />
        </button>
      </div>
      <p>Mostra as filas e as mensagens no navegador.</p>
      <label>
        Nome do nó RabbitMQ
        <input value={service.rabbitHostname ?? ''} maxLength={63} placeholder="Automático (projeto antigo)"
          onChange={(e) => edit({ rabbitHostname: e.target.value || undefined })} />
      </label>
      <p>Em um ambiente já existente, mantenha o hostname do contêiner atual para não perder acesso às filas do volume.</p>
      {open && (
        <>
          <label>
            Porta local do painel
            <input
              type="number"
              min="1"
              max="65535"
              value={service.panelPort || ''}
              onChange={(e) => edit({ panelPort: +e.target.value })}
            />
          </label>
          <p>
            Depois de subir, abra <code>http://localhost:{service.panelPort || rabbitPanelPort}</code>.
            O usuário e a senha são <code>guest</code>, se você não definiu outros.
          </p>
        </>
      )}
    </PropertyGroup>
  );
}
