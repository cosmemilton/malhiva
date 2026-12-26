import { InspectorRemoveMenu } from './InspectorRemoveMenu';
import { shortLabel, type Project, type Service } from '../../domain/model';
import { Icon, KindIcon } from '../ui/icons';
import { ConnectionList } from './ConnectionSettings';
import { ProxySettings } from './ProxySettings';
import { ScheduleSettings } from './ScheduleSettings';
import { RuntimeSettings } from './RuntimeSettings';
import { DriverSettings } from './DriverSettings';
import { RabbitPanelSettings } from './RabbitPanelSettings';


import { PropertyPanels } from './PropertyPanels';
import { IdentityGroup, NetworkGroup, HealthGroup, ExecutionGroup, PersistenceGroup } from './ServicePropertyGroups';

export type InspectorTab = 'Geral' | 'Avançado' | 'YAML';
export type ServiceInspectorProps = {
  current: Service;
  project: Project;
  tab: InspectorTab;
  setTab: (tab: InspectorTab) => void;
  close: () => void;
  menu: boolean;
  setMenu: (value: boolean | ((value: boolean) => boolean)) => void;
  remove: () => void;
  imageSearch: boolean;
  setImageSearch: (value: boolean) => void;
  edit: (update: Partial<Service>) => void;
  configureProxyRoute: (id: string) => void;
  focusLink: (id: string) => void;
  connect: (source: string, destination: string) => void;
  snippet: (name: string | undefined, dependenciesOnly?: boolean) => string;
  openFile: (name: string) => void;
};
export function ServiceInspector({
  current,
  project,
  tab,
  setTab,
  close,
  menu,
  setMenu,
  remove,
  imageSearch,
  setImageSearch,
  edit,
  configureProxyRoute,
  focusLink,
  connect,
  snippet,
  openFile,
}: ServiceInspectorProps) {
  return (
    <>
      <div className="inspector-head">
        <KindIcon kind={current.kind} />
        <div className="inspector-title">
          <h2>
            Configurar <span title={current.name}>{current.name}</span>
          </h2>
          <b>{shortLabel(current.kind)}</b>
        </div>
        <InspectorRemoveMenu subject="serviço" open={menu} setOpen={setMenu} remove={remove} />
        <button className="plain" aria-label="Fechar detalhes" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <nav className="inspector-tabs" aria-label="Configuração do serviço">
        {(['Geral', 'Avançado', 'YAML'] as const).map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'YAML' ? (
        <div className="inspector-body inspector-yaml">
            <pre className="yaml-snippet">
              {snippet(current.name) || 'Corrija os erros de validação para gerar YAML.'}
            </pre>
            <button onClick={() => openFile('compose.yaml')}>Abrir Compose completo</button>
        </div>
      ) : (
        <PropertyPanels key={current.id + ':' + tab}>
          {tab === 'Geral' ? (
            <>
              <IdentityGroup current={current} project={project} edit={edit}
                imageSearch={imageSearch} setImageSearch={setImageSearch} />
              <NetworkGroup current={current} project={project} edit={edit} />
              {(current.kind === 'caddy' || current.kind === 'nginx') && (
                <ProxySettings service={current} services={project.services} links={project.links}
                  edit={edit} route={configureProxyRoute} />
              )}
              {current.kind === 'scheduled' && <ScheduleSettings service={current} edit={edit} />}
              <DriverSettings key={'drivers-' + current.id} service={current} edit={edit} />
              <RabbitPanelSettings service={current} edit={edit} />
              <RuntimeSettings key={'runtime-' + current.id} service={current} edit={edit} />
              <ConnectionList key={current.id} id={current.id} links={project.links}
                services={project.services} choose={focusLink} connect={x => connect(current.id, x)} />
              <HealthGroup current={current} edit={edit} openAdvanced={() => setTab('Avançado')} />
            </>
          ) : (
            <>
              <HealthGroup current={current} edit={edit} openAdvanced={() => {}} defaultOpen />
              <ExecutionGroup current={current} edit={edit} />
              <PersistenceGroup current={current} edit={edit} />
            </>
          )}
        </PropertyPanels>
      )}
    </>
  );
}
