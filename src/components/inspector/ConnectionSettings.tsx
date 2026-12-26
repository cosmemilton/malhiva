import { PropertyGroup } from './PropertyPanels';
import { useState } from 'react';
import { linkLabels, type Service, type LinkKind, type Link } from '../../domain/model';
import { sides, sideLabels, linkSide, type Endpoint, type AnchorSide } from '../../domain/anchors';
import { appearance } from '../canvas/ConnectionEdge';
import { Icon, KindIcon } from '../ui/icons';

export function ConnectionList({
  id,
  services,
  links,
  choose,
  connect,
}: {
  id: string;
  services: Service[];
  links: { id: string; from: string; to: string; kind: LinkKind }[];
  choose: (s: string) => void;
  connect: (s: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <PropertyGroup id="links" title="Conexões" icon="link" terms="conexão ligar usa roteia para aguarda concluir pronto" summary={links.filter(l => l.from === id || l.to === id).length} summaryType="count" action={
        <button type="button" className="plain blue property-group-action" aria-label="Adicionar conexão"
          onClick={() => setAdding(value => !value)}>+</button>
      }>
      {links
        .filter((l) => l.from === id || l.to === id)
        .map((l) => {
          const other = services.find((s) => s.id === (l.from === id ? l.to : l.from));
          return (
            other && (
              <button className="connection-row" key={l.id} onClick={() => choose(l.id)}>
                <span style={{ color: appearance[l.kind][0] }}>
                  <Icon
                    name={l.kind === 'uses' ? 'route' : l.kind === 'route' ? 'route' : 'clock'}
                    size={19}
                  />
                </span>
                {appearance[l.kind][1]}
                <b>
                  <KindIcon kind={other.kind} small />
                  {other.name}
                </b>
              </button>
            )
          );
        })}
      {adding && (
        <select
          aria-label="Ligar a outro serviço"
          value=""
          onChange={(e) => {
            connect(e.target.value);
            setAdding(false);
          }}
        >
          <option value="">Selecione o destino</option>
          {services
            .filter((s) => s.id !== id)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      )}
    </PropertyGroup>
  );
}

export function LinkExample({
  from,
  to,
  kind,
  change,
  yaml,
}: {
  from: Service;
  to: Service;
  kind: LinkKind;
  change: (k: LinkKind) => void;
  yaml: string;
}) {
  return (
    <div className="link-example">
      <div className="example-head">
        <b>
          <Icon name="link" size={16} /> Tipo de conexão
        </b>
        <div className="mini-switch">
          {(['uses', to.kind === 'migrate' ? 'completed' : 'healthy'] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => change(k)}>
              <Icon name={k === 'uses' ? 'route' : 'clock'} size={16} />
              {appearance[k][1]}
            </button>
          ))}
        </div>
      </div>
      <div className="example-graph">
        <div>
          <KindIcon kind={from.kind} />
          <b>{from.name}</b>
        </div>
        <span style={{ color: appearance[kind][0] }}>{appearance[kind][1]} →</span>
        <div>
          <KindIcon kind={to.kind} />
          <b>{to.name}</b>
        </div>
      </div>
      <div className="example-note">
        <Icon name="shield" size={15} /> Nenhuma regra de acesso criada.
      </div>
      <b className="example-code-title">
        <Icon name="file" size={15} /> compose.yaml · {from.name}
      </b>
      <pre>{yaml}</pre>
    </div>
  );
}

export function LinkControl({ kind, change }: { kind: LinkKind; change: (k: LinkKind) => void }) {
  return (
    <label>
      Tipo de conexão
      <select
        aria-label="Tipo de conexão"
        value={kind}
        onChange={(e) => change(e.target.value as LinkKind)}
      >
        {Object.keys(linkLabels).map((k) => (
          <option key={k} value={k}>
            {appearance[k as LinkKind][1]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function LinkAnchors({
  link,
  services,
  change,
}: {
  link: Link;
  services: Service[];
  change: (end: Endpoint, side: AnchorSide) => void;
}) {
  return (
    <section className="link-anchors">
      <div className="fields">
        {(['source', 'target'] as const).map((end) => (
          <label key={end}>
            {end === 'source' ? 'Ponta de origem' : 'Ponta de destino'}
            <select
              aria-label={end === 'source' ? 'Ponta de origem' : 'Ponta de destino'}
              value={linkSide(link, end, services)}
              onChange={(e) => change(end, e.target.value as AnchorSide)}
            >
              {sides.map((side) => (
                <option key={side} value={side}>
                  {sideLabels[side]}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <small>Também dá para arrastar a ponta da linha até outra borda do mesmo cartão.</small>
    </section>
  );
}
