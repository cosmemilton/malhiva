import { useId } from 'react';
import { Icon } from '../ui/icons';
import { PropertyGroup } from './PropertyPanels';
import { canReplicate, presets, type Project, type Service } from '../../domain/model';
import { ReplicasField } from './ReplicasField';
import { AppBuildSettings } from './AppBuildSettings';
import { Images } from './ImageSettings';
import { activeBuild } from '../../domain/appBuild';
import { WineSettings } from './WineSettings';

type Props = { current: Service; project: Project; edit: (update: Partial<Service>) => void };

export function IdentityGroup({ current, project, edit, imageSearch, setImageSearch }: Props & {
  imageSearch: boolean; setImageSearch: (open: boolean) => void;
}) {
  return <PropertyGroup id="service" title="Serviço" icon="stack" defaultOpen
    summary={current.kind === 'wine' ? current.wineConfig?.executable : current.image}
    terms="nome origem imagem versão tag Dockerfile build contexto contêiner windows wine executável arquitetura argumentos">
    <label>Nome<input aria-label="Nome do serviço" value={current.name} onChange={e => edit({ name: e.target.value })} /></label>
    <AppBuildSettings service={current} project={project} edit={edit} />
    {current.kind !== 'wine' && current.mode === 'build' && !activeBuild(current) &&
      <label>Contexto relativo do build<input value={current.context} onChange={e => edit({ context: e.target.value })} /></label>}
    {current.kind !== 'wine' && !activeBuild(current) &&
      <Images service={current} edit={edit} open={imageSearch} toggle={setImageSearch} />}
    {current.kind === 'wine' && <WineSettings service={current} edit={edit} />}
  </PropertyGroup>;
}

export function NetworkGroup({ current, project, edit }: Props) {
  const networkListId = useId();
  const proxyTls = ['caddy', 'nginx'].includes(current.kind) && current.proxyConfig && current.proxyConfig.mode !== 'local';
  return <PropertyGroup id="network" title="Rede e portas" icon="network" defaultOpen
    summary={current.network + (current.port ? ' · ' + current.port : '')} terms="porta interna local publicação publicar rede réplicas pods">
    {current.kind !== 'scheduled' && !proxyTls &&
      <div className="fields">
        <label>Porta interna<input type="number" min="0" max="65535" placeholder="Nenhuma"
          value={current.port || ''} onChange={e => edit({ port: +e.target.value })} /></label>
        <label>Porta local<input type="number" min="0" max="65535" placeholder="Não publicada"
          value={current.publicPort || ''} onChange={e => edit({ publicPort: +e.target.value })} /></label>
      </div>}
    <div className={canReplicate(current.kind) ? 'fields' : undefined}>
      <label>Rede<input list={networkListId} value={current.network} onChange={e => edit({ network: e.target.value })} />
        <datalist id={networkListId}>{[...new Set(project.services.map(service => service.network))].map(network =>
          <option key={network} value={network} />)}</datalist>
      </label>
      {canReplicate(current.kind) && <ReplicasField key={current.id} service={current} edit={edit} />}
    </div>
  </PropertyGroup>;
}

const stockHealth = (s: Service) =>
  s.kind === 'api' && s.port
    ? `wget -qO- http://127.0.0.1:${s.port}/health >/dev/null`
    : presets[s.kind].health;
function healthRoute(value: string) {
  return /http:\/\/127\.0\.0\.1:\d+(\/[A-Za-z0-9_/-]*)\s/.exec(value)?.[1];
}

export function HealthGroup({ current, edit, openAdvanced, defaultOpen = false }: Pick<Props, 'current' | 'edit'> & {
  openAdvanced: () => void; defaultOpen?: boolean;
}) {
  const route = healthRoute(current.health);
  return <PropertyGroup id="health" title="Healthcheck" icon="activity" defaultOpen={defaultOpen} summary={current.health ? (route ? 'GET ' + route : 'Ativo') : 'Inativo'}
    summaryType={current.health ? 'active' : undefined}
    terms="saúde verificação teste http endpoint rota caminho comando">
    {!defaultOpen && <div className="property-health">
      <span>Verificar disponibilidade</span>
      <button type="button" className="toggle" role="switch" aria-label="Ativar healthcheck"
        aria-checked={!!current.health} onClick={() => {
          if (current.health) edit({ health: '' });
          else if (stockHealth(current)) edit({ health: stockHealth(current) });
          else openAdvanced();
        }}><span /></button>
    </div>}
    {current.health && !defaultOpen && <button type="button" className="health-display" onClick={openAdvanced}>
      {route ? <><b>GET</b><code>{route}</code></> : <code>{current.health}</code>}
    </button>}
    <label>Comando do healthcheck<input value={current.health}
      onChange={e => edit({ health: e.target.value })} placeholder="Sem verificação" /></label>
  </PropertyGroup>;
}

export function ExecutionGroup({ current, edit }: Pick<Props, 'current' | 'edit'>) {
  const helpId = useId();
  if (current.kind === 'scheduled') return null;
  return <PropertyGroup id="execution" title="Execução" icon="terminal" defaultOpen
    summary={current.command ? 'Personalizado' : 'Padrão'}
    terms="comando contêiner entrypoint cmd execução">
    <label>Comando do contêiner<textarea aria-label="Comando do contêiner" aria-describedby={helpId}
      value={current.command} onChange={e => edit({ command: e.target.value })} />
      <small className="inspector-field-hint" id={helpId}>
        {current.kind === 'wine' && current.mode === 'build'
          ? 'Para Windows (Wine), o executável e os argumentos são definidos na aba Geral.'
          : current.kind === 'migrate' ? 'Informe o comando que esta tarefa executa.'
          : activeBuild(current)?.source === 'shared' && current.kind === 'worker'
          ? 'Informe o comando que inicia este Worker.'
          : 'Deixe vazio para usar o comando padrão da imagem.'}
      </small>
    </label>
  </PropertyGroup>;
}

export function PersistenceGroup({ current, edit }: Pick<Props, 'current' | 'edit'>) {
  if (!presets[current.kind].database && !['redis', 'rabbitmq'].includes(current.kind)) return null;
  return <PropertyGroup id="persistent" title="Persistência" icon="db" defaultOpen
    summary={current.volume ? 'Ativa' : 'Inativa'} terms="volume persistente dados armazenamento">
    <label className="volume"><input type="checkbox" checked={current.volume}
      onChange={e => edit({ volume: e.target.checked })} /> Volume persistente</label>
  </PropertyGroup>;
}
