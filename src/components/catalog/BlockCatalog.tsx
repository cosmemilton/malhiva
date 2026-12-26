import { useState, type DragEvent } from 'react';
import { presets, shortLabel, type Kind } from '../../domain/model';
import { Icon, KindIcon } from '../ui/icons';

const groups: [string, Kind[]][] = [
  ['Aplicações', ['api', 'frontend', 'worker', 'migrate', 'scheduled', 'wine']],
  ['Dados e filas', ['postgres', 'mysql', 'firebird', 'redis', 'rabbitmq', 'mongo', 'memcached']],
  ['Rede e acesso', ['caddy', 'nginx']],
  ['Outros', ['generic']],
];

export function Catalog({
  activeKind,
  query,
  change,
  add,
  start,
  end,
  collapsed,
  toggle,
}: {
  activeKind?: Kind;
  query: string;
  change: (s: string) => void;
  add: (k: Kind) => void;
  start: (e: DragEvent<HTMLButtonElement>, k: Kind) => void;
  end: () => void;
  collapsed: boolean;
  toggle: () => void;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  return (
    <aside className="catalog">
      <div className="catalog-head">
        <h2>Blocos</h2>
        <button
          className="plain"
          aria-label={collapsed ? 'Expandir catálogo' : 'Recolher catálogo'}
          onClick={toggle}
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>
      {!collapsed && (
        <>
          <label className="search">
            <Icon name="search" size={18} />
            <input
              id="block-search"
              aria-label="Buscar bloco"
              placeholder="Buscar bloco"
              value={query}
              onChange={(e) => change(e.target.value)}
            />
            <kbd>/</kbd>
          </label>
          {groups.map(([group, kinds]) => {
            const items = kinds.filter((k) =>
              presets[k].label.toLowerCase().includes(query.toLowerCase()),
            );
            return (
              items.length > 0 && (
                <section key={group}>
                  <button
                    className="group"
                    aria-expanded={!hidden.includes(group)}
                    onClick={() =>
                      setHidden((h) =>
                        h.includes(group) ? h.filter((x) => x !== group) : [...h, group],
                      )
                    }
                  >
                    {group}
                    <Icon name="chevron" size={15} />
                  </button>
                  {!hidden.includes(group) &&
                    items.map((kind) => (
                      <button
                        className={'catalog-item' + (activeKind === kind ? ' catalog-active' : '')}
                        title={presets[kind].label}
                        aria-label={'Adicionar ' + presets[kind].label}
                        key={kind}
                        draggable
                        onDragStart={(e) => start(e, kind)}
                        onDragEnd={end}
                        onClick={() => add(kind)}
                      >
                        <span className="grip">⠿</span>
                        <KindIcon kind={kind} small />
                        <span className="catalog-label">{shortLabel(kind)}</span>
                        <b aria-hidden="true">+</b>
                      </button>
                    ))}
                </section>
              )
            );
          })}
        </>
      )}
    </aside>
  );
}
