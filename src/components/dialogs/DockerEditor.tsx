import '../../styles/dockerWorkbench.css';
import { useState } from 'react';
import {
  commonFields,
  dockerArchive,
  dockerInstructions,
  fieldTypes,
  maxDepth,
  newField,
  renderDockerAsset,
  type DockerAsset,
  type DockerFileKind,
  type Field,
  type FieldType,
} from '../../domain/dockerWorkbench';
const kinds = { compose: 'Compose', dockerfile: 'Dockerfile', ignore: '.dockerignore' };
const defaultName = { compose: 'compose.yaml', dockerfile: 'Dockerfile', ignore: '.dockerignore' };
const formatError = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível gerar o arquivo.';
type Update = (fields: Field[]) => void;
function Fields({
  fields,
  change,
  depth = 0,
  scope = 'root',
  list = false,
}: {
  fields: Field[];
  change: Update;
  depth?: number;
  scope?: string;
  list?: boolean;
}) {
  const suggestions = commonFields[scope] ?? [];
  const item = (index: number, patch: Partial<Field>) =>
    change(fields.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  function move(index: number, offset: number) {
    const next = [...fields];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    change(next);
  }
  function nested(name: string) {
    if (scope === 'root' && (name === 'services' || name === 'networks' || name === 'volumes'))
      return name + '-definitions';
    if (scope === 'services-definitions') return 'service';
    if (scope === 'networks-definitions') return 'networks';
    if (scope === 'volumes-definitions') return 'volumes';
    if (scope === 'depends_on') return 'dependency';
    return name;
  }
  return (
    <div className="docker-fields" data-list={list || undefined}>
      {fields.map((field, index) => (
        <div key={field.id} className="docker-field" data-field-id={field.id}>
          <div className="docker-field-row">
            {list ? (
              <small>{index + 1}.</small>
            ) : (
              <input
                aria-label="Nome do campo"
                value={field.name}
                onChange={(e) => item(index, { name: e.target.value })}
                placeholder="Ex.: image"
              />
            )}
            <select
              aria-label="Tipo do campo"
              value={field.type}
              onChange={(e) => item(index, { type: e.target.value as FieldType })}
            >
              {Object.entries(fieldTypes)
                .filter(([value]) => depth < maxDepth - 2 || !['map', 'list'].includes(value))
                .map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
            </select>
            <button
              type="button"
              aria-label="Subir campo"
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label="Descer campo"
              disabled={index + 1 === fields.length}
              onClick={() => move(index, 1)}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label="Remover campo"
              onClick={() => change(fields.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
          {(field.type === 'text' || field.type === 'number' || field.type === 'alias') &&
            (field.type === 'text' ? (
              <textarea
                aria-label="Valor"
                rows={1}
                value={field.value}
                onChange={(e) => item(index, { value: e.target.value })}
                placeholder="Valor"
              />
            ) : (
              <input
                aria-label="Valor"
                value={field.value}
                onChange={(e) => item(index, { value: e.target.value })}
              />
            ))}
          {field.type === 'bool' && (
            <label>
              <input
                type="checkbox"
                aria-label="Valor"
                checked={field.value === 'true'}
                onChange={(e) => item(index, { value: String(e.target.checked) })}
              />{' '}
              Ativado
            </label>
          )}
          <details className="docker-yaml-options">
            <summary>Âncora e etiqueta YAML</summary>
            <label>
              Âncora
              <input
                value={field.anchor}
                onChange={(e) => item(index, { anchor: e.target.value })}
                placeholder="Nome sem &amp;"
              />
            </label>
            <label>
              Etiqueta
              <select
                value={field.tag}
                onChange={(e) => item(index, { tag: e.target.value as Field['tag'] })}
              >
                <option value="">Padrão</option>
                <option value="!reset">!reset</option>
                <option value="!override">!override</option>
              </select>
            </label>
          </details>
          {(field.type === 'map' || field.type === 'list') && (
            <details className="docker-nested" open>
              <summary>
                {field.type === 'map' ? 'Campos' : 'Itens'}
                {field.name && ' · ' + field.name}
              </summary>
              <Fields
                fields={field.children}
                change={(children) => item(index, { children })}
                depth={depth + 1}
                scope={nested(field.name)}
                list={field.type === 'list'}
              />
            </details>
          )}
        </div>
      ))}
      <div className="docker-add-field">
        <button
          type="button"
          onClick={() =>
            change([...fields, newField('', scope.endsWith('-definitions') ? 'map' : 'text')])
          }
        >
          {list ? 'Adicionar item' : 'Adicionar campo'}
        </button>
        {!list && suggestions.some(([name]) => !fields.some((f) => f.name === name)) && (
          <select
            aria-label="Adicionar campo conhecido"
            value=""
            onChange={(e) => {
              const preset = suggestions.find(([key]) => key === e.target.value);
              if (preset) change([...fields, newField(...preset)]);
            }}
          >
            <option value="">Campos comuns…</option>
            {suggestions
              .filter(([name]) => !fields.some((f) => f.name === name))
              .map(([name]) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
          </select>
        )}
      </div>
    </div>
  );
}
function ServiceSummary({ fields }: { fields: Field[] }) {
  const services = fields.find((f) => f.name === 'services' && f.type === 'map')?.children ?? [];
  if (!services.length) return null;
  function refs(service: Field, key: string) {
    const field = service.children.find((f) => f.name === key);
    return field?.type === 'list'
      ? field.children.map((f) => f.value)
      : field?.type === 'map'
        ? field.children.map((f) => f.name)
        : [];
  }
  return (
    <section className="docker-service-summary" aria-label="Mapa de serviços">
      {services.map((s) => (
        <article key={s.id}>
          <strong>{s.name || 'Serviço sem nome'}</strong>
          {refs(s, 'depends_on').length > 0 && (
            <small>Depende de: {refs(s, 'depends_on').join(', ')}</small>
          )}
          {refs(s, 'networks').length > 0 && <small>Redes: {refs(s, 'networks').join(', ')}</small>}
        </article>
      ))}
    </section>
  );
}
export function DockerWorkbench({
  files,
  change,
  close,
  download,
}: {
  files: DockerAsset[];
  change: (files: DockerAsset[]) => void;
  close: () => void;
  download: (name: string, blob: Blob) => Promise<boolean>;
}) {
  const [active, setActive] = useState(files[0]?.id ?? ''),
    [preview, setPreview] = useState(false),
    [error, setError] = useState('');
  const current = files.find((f) => f.id === active) ?? files[0];
  const patch = (value: Partial<DockerAsset>) => {
    if (current) change(files.map((f) => (f.id === current.id ? { ...f, ...value } : f)));
  };
  function add(kind: DockerFileKind) {
    const existing = files.filter((f) => f.kind === kind).length;
    const id = crypto.randomUUID(),
      name =
        existing === 0
          ? defaultName[kind]
          : kind === 'compose'
            ? 'compose.' + (existing + 1) + '.yaml'
            : existing + 1 + '/' + defaultName[kind];
    change([...files, { id, kind, name, fields: [], lines: [] }]);
    setActive(id);
    setPreview(false);
    setError('');
  }
  async function generate(save: boolean) {
    if (!current) return;
    try {
      const output = renderDockerAsset(current);
      setError('');
      if (save) await download(current.name, new Blob([output], { type: 'text/plain;charset=utf-8' }));
      else setPreview(true);
    } catch (e) {
      setPreview(false);
      setError(formatError(e));
    }
  }
  let output = '';
  if (preview && current)
    try {
      output = renderDockerAsset(current);
    } catch (e) {
      output = formatError(e);
    }
  return (
    <div className="overlay docker-overlay" onClick={close}>
      <section
        className="sheet docker-workbench"
        role="dialog"
        aria-modal="true"
        aria-label="Editor Docker"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <h2>Editor Docker</h2>
          <button type="button" autoFocus aria-label="Fechar" onClick={close}>
            ×
          </button>
        </header>
        <p>
          Monte arquivos por campos e instruções. Este editor não executa Docker. Use referências em
          vez de colar segredos.
        </p>
        <button
          type="button"
          disabled={!files.length}
          onClick={() => {
            try {
              void download('arquivos-docker.zip', dockerArchive(files)).catch(e => setError(formatError(e)));
              setError('');
            } catch (e) {
              setError(formatError(e));
            }
          }}
        >
          Baixar todos em ZIP
        </button>
        <div className="docker-workbench-grid">
          <aside aria-label="Arquivos Docker">
            <div className="docker-file-add">
              {Object.entries(kinds).map(([kind, label]) => (
                <button type="button" key={kind} onClick={() => add(kind as DockerFileKind)}>
                  + {label}
                </button>
              ))}
            </div>
            {files.map((f) => (
              <button
                type="button"
                className="docker-file-select"
                aria-pressed={current?.id === f.id}
                key={f.id}
                onClick={() => {
                  setActive(f.id);
                  setPreview(false);
                  setError('');
                }}
              >
                {f.name || kinds[f.kind]}
              </button>
            ))}
          </aside>
          <section className="docker-file-editor">
            {!current ? (
              <p>Adicione um Compose, Dockerfile ou .dockerignore para começar.</p>
            ) : (
              <>
                <div className="docker-file-name">
                  <label>
                    Caminho do arquivo
                    <input value={current.name} onChange={(e) => patch({ name: e.target.value })} />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Remover este arquivo do projeto?')) {
                        change(files.filter((f) => f.id !== current.id));
                        setPreview(false);
                        setError('');
                      }
                    }}
                  >
                    Remover arquivo
                  </button>
                </div>
                {current.kind === 'compose' ? (
                  <>
                    <ServiceSummary fields={current.fields} />
                    <Fields
                      key={current.id}
                      fields={current.fields}
                      change={(fields) => patch({ fields })}
                    />
                  </>
                ) : (
                  <>
                    <div className="docker-lines">
                      {current.lines.map((line, i) => (
                        <div className="docker-line" key={line.id}>
                          {current.kind === 'dockerfile' && (
                            <select
                              aria-label="Instrução"
                              value={line.instruction}
                              onChange={(e) =>
                                patch({
                                  lines: current.lines.map((v, j) =>
                                    j === i ? { ...v, instruction: e.target.value } : v,
                                  ),
                                })
                              }
                            >
                              {dockerInstructions.map((ins) => (
                                <option key={ins}>{ins}</option>
                              ))}
                            </select>
                          )}
                          <textarea
                            aria-label={
                              current.kind === 'dockerfile' ? 'Argumentos' : 'Regra de exclusão'
                            }
                            rows={1}
                            value={line.value}
                            onChange={(e) =>
                              patch({
                                lines: current.lines.map((v, j) =>
                                  j === i ? { ...v, value: e.target.value } : v,
                                ),
                              })
                            }
                          />
                          <button
                            type="button"
                            aria-label="Remover linha"
                            onClick={() =>
                              patch({ lines: current.lines.filter((_, j) => j !== i) })
                            }
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          lines: [
                            ...current.lines,
                            { id: crypto.randomUUID(), instruction: 'FROM', value: '' },
                          ],
                        })
                      }
                    >
                      {current.kind === 'dockerfile' ? 'Adicionar instrução' : 'Adicionar regra'}
                    </button>
                  </>
                )}
                <div className="docker-file-footer">
                  <button type="button" onClick={() => generate(false)}>
                    Prévia do arquivo
                  </button>
                  <button type="button" className="primary" onClick={() => generate(true)}>
                    Baixar arquivo
                  </button>
                </div>
                {error && <p role="alert">{error}</p>}
                {preview && <pre aria-label="Conteúdo gerado">{output}</pre>}
              </>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
