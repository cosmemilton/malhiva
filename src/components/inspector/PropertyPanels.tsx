import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { Icon } from '../ui/icons';

type PanelState = {
  filter: string;
  all: boolean | null;
  changed: Record<string, boolean>;
  toggle: (id: string, open: boolean) => void;
};
const PanelContext = createContext<PanelState | null>(null);
const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function PropertyPanels({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState('');
  const [all, setAll] = useState<boolean | null>(null);
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  function expand(open: boolean) {
    setAll(open);
    setChanged({});
  }
  return (
    <PanelContext.Provider value={{ filter, all, changed,
      toggle: (id, open) => setChanged(previous => ({ ...previous, [id]: open })) }}>
      <div className="property-finder">
        <label className="property-search">
          <Icon name="search" size={16} />
          <input type="search" aria-label="Filtrar propriedades" placeholder="Filtrar propriedades"
            value={filter} onChange={event => setFilter(event.target.value)} />
        </label>
        <button type="button" title="Expandir todos os grupos" aria-label="Expandir todos os grupos"
          disabled={!!filter.trim()} onClick={() => expand(true)}><Icon name="expandGroups" size={17} /></button>
        <button type="button" title="Recolher todos os grupos" aria-label="Recolher todos os grupos"
          disabled={!!filter.trim()} onClick={() => expand(false)}><Icon name="collapseGroups" size={17} /></button>
      </div>
      <div className="inspector-body property-list">{children}
        <p className="property-no-results" role="status">Nenhuma propriedade encontrada nesta aba.</p>
      </div>
    </PanelContext.Provider>
  );
}

type GroupProps = {
  id: string;
  title: string;
  icon: string;
  terms?: string;
  summary?: ReactNode;
  summaryType?: 'count' | 'active';
  defaultOpen?: boolean;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function PropertyGroup({ id, title, icon, terms = '', summary, summaryType,
  defaultOpen = false, action, className, children }: GroupProps) {
  const state = useContext(PanelContext);
  const contentId = useId();
  if (!state) throw new Error('PropertyGroup requires PropertyPanels');
  const query = normalize(state.filter);
  const match = !query || query.split(/\s+/).every(word => normalize(title + ' ' + terms).includes(word));
  const open = !!query || (state.changed[id] ?? state.all ?? defaultOpen);
  return (
    <section className={'property-group' + (className ? ' ' + className : '')} hidden={!match} data-property={id}>
      <div className={'property-row' + (open ? ' property-open' : '')}>
        <button type="button" className="property-trigger" aria-label={title}
          aria-expanded={open} aria-controls={contentId}
          onClick={() => state.toggle(id, !open)} disabled={!!query}>
          <Icon name="chevron" size={14} />
          <Icon name={icon} size={17} />
          <span className="property-title">{title}</span>
          {!open && summary != null && <span className={'property-summary ' + (summaryType ? 'is-' + summaryType : '')}>{summary}</span>}
        </button>
        {action}
      </div>
      <div className="property-content" id={contentId} hidden={!open}>{children}</div>
    </section>
  );
}
