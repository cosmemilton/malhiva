import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../ui/icons';
import { imagesFor, variantInfo } from '../../domain/imageCatalog';
import type { Kind } from '../../domain/model';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
const columns = [
  ['Linguagens e runtimes', 'Web e proxies'],
  ['Bancos de dados', 'Cache e filas', 'Sistemas base'],
];
const brands: Record<string, string> = {
  node: 'node',
  python: 'python',
  php: 'php',
  'mcr.microsoft.com/dotnet/aspnet': 'dotnet',
  'eclipse-temurin': 'java',
  golang: 'go',
  ruby: 'ruby',
  rust: 'rust',
  nginx: 'nginx',
  caddy: 'caddy',
  httpd: 'apache',
  postgres: 'postgres',
  mysql: 'mysql',
  mariadb: 'mariadb',
  'firebirdsql/firebird': 'firebird',
  mongo: 'mongo',
  redis: 'redis',
  memcached: 'memcached',
  rabbitmq: 'rabbitmq',
  alpine: 'alpine',
  debian: 'debian',
  ubuntu: 'ubuntu',
};
function Glyph({
  name,
  size = 20,
}: {
  name: 'box' | 'copy' | 'back' | 'next' | 'external';
  size?: number;
}) {
  const paths = {
    box: 'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 10 9-5M12 12 3 7m9 5v10',
    copy: 'M8 8h12v13H8zM4 16V3h12',
    back: 'M19 12H5m6-6-6 6 6 6',
    next: 'm9 5 7 7-7 7',
    external: 'M13 4h7v7m0-7-9 9m7 0v7H4V6h7',
  };
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
function Brand({ repo, big = false }: { repo: string; big?: boolean }) {
  const slug = brands[repo];
  return (
    <span className={'image-brand' + (big ? ' image-brand-large' : '')} data-brand={slug}>
      {slug ? (
        <img
          src={import.meta.env.BASE_URL + 'image-brands/' + slug + '.svg'}
          alt=""
          width={big ? 59 : 34}
          height={big ? 59 : 34}
        />
      ) : (
        <Glyph name="box" size={34} />
      )}
    </span>
  );
}
function customRef(value: string, build: boolean) {
  if (build) return /^node:[\w][\w.-]{0,127}$/.test(value) ? value : '';
  const valid =
    /^(?:(?:[a-z0-9.-]+)(?::\d+)?\/)?(?:[a-z0-9]+(?:[._-]+[a-z0-9]+)*\/)*[a-z0-9]+(?:[._-]+[a-z0-9]+)*(?::[\w][\w.-]{0,127})?(?:@sha256:[a-fA-F0-9]{64})?$/;
  return value.length <= 255 && /[/:@]/.test(value) && valid.test(value) ? value : '';
}
export function ImagePicker({
  kind,
  build,
  apply,
  close,
}: {
  kind: Kind;
  build: boolean;
  apply: (image: string) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState(''),
    [repo, setRepo] = useState(''),
    [tag, setTag] = useState(''),
    [custom, setCustom] = useState(''),
    [copyState, setCopyState] = useState('');
  const dialog = useRef<HTMLDialogElement>(null),
    search = useRef<HTMLInputElement>(null),
    stepTitle = useRef<HTMLHeadingElement>(null);
  const radio = useId();
  const entries = imagesFor(kind, build),
    current = entries.find((i) => i.repo === repo);
  const matches = entries.filter((i) =>
    fold([i.name, i.repo, i.group, ...i.tags].join(' ')).includes(fold(query.trim())),
  );
  const direct = customRef(query.trim(), build);
  const grouped = columns
    .map((groups) =>
      groups
        .map((name) => ({ name, items: matches.filter((i) => i.group === name) }))
        .filter((x) => x.items.length),
    )
    .filter((x) => x.length);
  const second = !!(current || custom),
    value = custom || (current && tag ? current.repo + ':' + tag : '');
  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    if (!modal.open) modal.showModal();
    return () => {
      if (modal.open) modal.close();
    };
  }, []);
  useEffect(() => {
    if (second) stepTitle.current?.focus();
    else search.current?.focus();
  }, [second]);
  const back = () => {
    setRepo('');
    setTag('');
    setCustom('');
    setCopyState('');
  };
  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopyState('Imagem copiada');
    } catch {
      setCopyState('Não foi possível copiar. Selecione a referência e copie manualmente.');
    }
  }
  return createPortal(
    <dialog
      ref={dialog}
      className={'image-catalog' + (second ? ' image-catalog-versions' : '')}
      aria-label="Busca de imagens"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.currentTarget !== e.target) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          close();
      }}
    >
      <div className="image-modal-shell">
        <header className="image-modal-header">
          <span className="image-modal-docker">
            <Icon name="docker" size={35} />
          </span>
          <h2>Imagem Docker</h2>
          <button
            type="button"
            className="plain image-modal-close"
            aria-label="Fechar busca de imagens"
            onClick={close}
          >
            <Icon name="close" size={22} />
          </button>
        </header>
        <ol className="image-steps" aria-label="Etapas da busca">
          <li
            className={second ? 'complete' : 'is-current'}
            aria-current={second ? undefined : 'step'}
          >
            <span>{second ? <Icon name="check" size={16} /> : 1}</span>Escolher imagem
          </li>
          <li className={'image-step-line' + (second ? ' complete' : '')} aria-hidden="true" />
          <li className={second ? 'is-current' : ''} aria-current={second ? 'step' : undefined}>
            <span>2</span>Escolher versão
          </li>
        </ol>
        {!second ? (
          <>
            <div className="image-modal-search">
              <Icon name="search" size={21} />
              <input
                ref={search}
                type="search"
                aria-label="Pesquisar imagem"
                placeholder="Buscar no catálogo ou digitar uma imagem própria"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="image-modal-body image-catalog-body">
              {build && (
                <p className="image-catalog-note">
                  Este Dockerfile automático aceita apenas Node.js.
                </p>
              )}
              {direct && (
                <button
                  type="button"
                  className="image-custom-option"
                  onClick={() => {
                    setCustom(direct);
                    setCopyState('');
                  }}
                >
                  <Glyph name="box" />
                  <span>
                    <strong>Usar imagem informada</strong>
                    <small>{direct}</small>
                  </span>
                  <Glyph name="next" size={15} />
                </button>
              )}
              {grouped.length ? (
                <div
                  className={'image-catalog-columns' + (grouped.length === 1 ? ' one-column' : '')}
                  aria-label="Imagens do catálogo"
                >
                  {grouped.map((groups) => (
                    <div className="image-catalog-column" key={groups[0].name}>
                      {groups.map(({ name, items }) => (
                        <section key={name} className="image-catalog-group">
                          <h3>{name}</h3>
                          {items.map((i) => (
                            <button
                              key={i.repo}
                              className="image-catalog-option"
                              type="button"
                              onClick={() => {
                                setRepo(i.repo);
                                setTag('');
                                setCopyState('');
                              }}
                            >
                              <Brand repo={i.repo} />
                              <span>
                                <strong>{i.name}</strong>
                                <small>{i.repo}</small>
                              </span>
                              <Glyph name="next" size={15} />
                            </button>
                          ))}
                        </section>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <p role="status" className="image-catalog-note">
                  Nenhuma imagem encontrada no catálogo. Para usar uma imagem própria, informe uma
                  referência como <code>meu-registro/minha-api:1.0</code>.
                </p>
              )}
            </div>
            <footer className="image-modal-footer">
              <span>
                <Glyph name="box" size={24} />
                Catálogo offline · {entries.length} {entries.length === 1 ? 'imagem' : 'imagens'}
              </span>
              <button type="button" onClick={close}>
                Cancelar
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="image-modal-body image-version-body">
              <div className="image-version-heading">
                <Brand repo={repo} big />
                <div>
                  <h3 ref={stepTitle} tabIndex={-1}>
                    {current?.name ?? 'Imagem própria'}
                  </h3>
                  <p>{current?.purpose ?? 'Referência informada manualmente.'}</p>
                </div>
              </div>
              {current && (
                <fieldset className="image-tag-group">
                  <legend>Versão e variante</legend>
                  <div className="image-tag-grid">
                    {current.tags.map((option) => (
                      <label className="image-tag-card" key={option} data-selected={tag === option}>
                        <input
                          type="radio"
                          name={radio}
                          value={option}
                          checked={tag === option}
                          onChange={() => {
                            setTag(option);
                            setCopyState('');
                          }}
                        />
                        <span>
                          <strong>{option}</strong>
                          {variantInfo(repo, option) && <small>{variantInfo(repo, option)}</small>}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className="image-reference">
                <h4>Imagem selecionada</h4>
                <div className="image-reference-box">
                  <Glyph name="box" size={29} />
                  <code>{value || 'Escolha uma versão acima'}</code>
                  <button
                    type="button"
                    className="plain"
                    aria-label="Copiar referência da imagem"
                    title="Copiar referência"
                    disabled={!value}
                    onClick={() => void copy()}
                  >
                    <Glyph name="copy" size={24} />
                  </button>
                </div>
              </div>
              <div className="image-version-note">
                <p>
                  {copyState ? (
                    <span role="status">{copyState}</span>
                  ) : build ? (
                    'Altera só a imagem base do Dockerfile.'
                  ) : (
                    'Confira as portas, o comando e o healthcheck após trocar a imagem.'
                  )}
                </p>
                {current && (
                  <a href={current.url} target="_blank" rel="noopener noreferrer">
                    Ver mais versões no registro <Glyph name="external" size={14} />
                  </a>
                )}
              </div>
            </div>
            <footer className="image-modal-footer image-version-footer">
              <button type="button" onClick={back}>
                <Glyph name="back" size={20} />
                Voltar
              </button>
              <button
                type="button"
                className="primary"
                disabled={!value}
                onClick={() => apply(value)}
              >
                <Icon name="check" size={21} />
                Usar imagem
              </button>
            </footer>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
