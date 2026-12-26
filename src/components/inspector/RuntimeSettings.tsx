import { PropertyGroup } from './PropertyPanels';
import {
  emptyRuntime,
  sensitiveRuntimeName,
  type RuntimeConfig,
  type RuntimeMount,
  type RuntimeEnv,
  type Service,
} from '../../domain/model';
import { PostgresInitSettings } from './PostgresInitSettings';

export function RuntimeSettings({
  service,
  edit,
}: {
  service: Service;
  edit: (patch: Partial<Service>) => void;
}) {
  const settings = service.runtime ?? emptyRuntime;
  const update = (patch: Partial<RuntimeConfig>) => edit({ runtime: { ...settings, ...patch } });
  const mount = (index: number, patch: Partial<RuntimeMount>) =>
    update({ mounts: settings.mounts.map((m, i) => (i === index ? { ...m, ...patch } : m)) });
  const variable = (index: number, patch: Partial<RuntimeEnv>) =>
    update({ env: settings.env.map((e, i) => (i === index ? { ...e, ...patch } : e)) });
  function addMount(kind: RuntimeMount['kind']) {
    update({
      mounts: [...settings.mounts, { kind, source: '', target: '', readOnly: kind !== 'volume' }],
    });
  }
  function addVariable(mode: RuntimeEnv['mode']) {
    update({ env: [...settings.env, { name: '', mode, value: '' }] });
  }
  return (
    <>
      <PropertyGroup id="mounts" title="Volumes e arquivos" icon="folder" summary={settings.mounts.length} summaryType="count"
        terms="pasta montar volume caminho origem destino arquivo segredo">
          <div className="runtime-content">
            <p>
              Informe onde o arquivo está e onde o aplicativo espera encontrá-lo. O editor não lê
              nem envia o conteúdo.
            </p>
            <details className="runtime-path-help">
              <summary>Como preencher os caminhos?</summary>
              <p>
                Se o Compose estiver em <code>C:\MinhaDemo\compose.yaml</code>, use <code>./</code>{' '}
                para indicar algo ao lado dele.
              </p>
              <dl>
                <dt>+ Pasta</dt>
                <dd>
                  <code>./config</code> aponta para <code>C:\MinhaDemo\config</code>. Exemplo de
                  destino no contêiner: <code>/app/config</code>.
                </dd>
                <dt>+ Arquivo</dt>
                <dd>
                  <code>./config/app.ini</code> aponta para <code>C:\MinhaDemo\config\app.ini</code>
                  . Exemplo de destino: <code>/app/config.ini</code>.
                </dd>
              </dl>
              <p>
                Você também pode indicar um caminho absoluto no computador. Para levar o Compose a
                outra máquina, prefira um caminho relativo. Crie a pasta ou o arquivo de origem
                antes de subir.
              </p>
              <p>
                O destino deve começar com <code>/</code> e seguir o caminho que a aplicação espera
                dentro do contêiner Linux. Para configuração, deixe <strong>Somente leitura</strong>{' '}
                ligado. Para uma pasta que recebe dados, desligue se a aplicação precisar gravar.
              </p>
            </details>
            <div className="runtime-actions">
              <button type="button" onClick={() => addMount('bind')}>
                + Pasta
              </button>
              <button type="button" onClick={() => addMount('file')}>
                + Arquivo
              </button>
              <button type="button" onClick={() => addMount('volume')}>
                + Volume
              </button>
              <button type="button" onClick={() => addMount('secret')}>
                + Arquivo secreto
              </button>
            </div>
            {settings.mounts.map((m, i) => (
              <fieldset key={i}>
                <legend>
                  {m.kind === 'bind'
                    ? 'Pasta'
                    : m.kind === 'file'
                      ? 'Arquivo'
                      : m.kind === 'volume'
                        ? 'Volume Docker'
                        : 'Arquivo secreto'}{' '}
                  {i + 1}
                </legend>
                <label>
                  {m.kind === 'volume' ? 'Nome do volume' : 'Caminho no computador'}
                  <input
                    aria-label={'Origem ' + (i + 1)}
                    value={m.source}
                    onChange={(e) => mount(i, { source: e.target.value })}
                    placeholder={
                      m.kind === 'volume'
                        ? 'meus-dados'
                        : m.kind === 'secret'
                          ? './segredos/app.ini'
                          : m.kind === 'file'
                            ? './config/app.ini'
                            : './minha-pasta'
                    }
                  />
                </label>
                <label>
                  Destino no contêiner
                  <input
                    aria-label={'Destino ' + (i + 1)}
                    value={m.target}
                    onChange={(e) => mount(i, { target: e.target.value })}
                    placeholder={
                      m.kind === 'secret'
                        ? '/run/secrets/app.ini'
                        : m.kind === 'file'
                          ? '/app/config/app.ini'
                          : '/data'
                    }
                  />
                </label>
                {m.kind === 'secret' ? (
                  <p>Somente leitura. Só o caminho vai para o Compose.</p>
                ) : (
                  <label className="volume">
                    <input
                      type="checkbox"
                      checked={m.readOnly}
                      onChange={(e) => mount(i, { readOnly: e.target.checked })}
                    />{' '}
                    Somente leitura
                  </label>
                )}
                <button
                  className="runtime-remove"
                  type="button"
                  aria-label={'Remover montagem ' + (i + 1)}
                  onClick={() => update({ mounts: settings.mounts.filter((_, n) => n !== i) })}
                >
                  Remover
                </button>
              </fieldset>
            ))}
          </div>
      </PropertyGroup>
      <PropertyGroup id="env" title="Variáveis e segredos" icon="shield" summary={settings.env.length} summaryType="count"
        terms="ambiente env chave nome valor variável segredo credencial">
          <div className="runtime-content">
            <p>
              Use valores comuns para opções como fuso horário. Para credenciais, informe apenas o
              nome da variável externa e defina seu valor no host ou no arquivo .env.
            </p>
            <div className="runtime-actions">
              <button type="button" onClick={() => addVariable('literal')}>
                + Valor comum
              </button>
              <button type="button" onClick={() => addVariable('reference')}>
                + Referência externa
              </button>
            </div>
            {settings.env.map((e, i) => (
              <fieldset key={i}>
                <legend>Variável {i + 1}</legend>
                <label>
                  Nome na aplicação
                  <input
                    aria-label={'Nome da variável ' + (i + 1)}
                    value={e.name}
                    onChange={(ev) => {
                      const name = ev.target.value.toUpperCase().trim();
                      variable(
                        i,
                        sensitiveRuntimeName(name) && e.mode === 'literal'
                          ? { name, mode: 'reference', value: name }
                          : { name },
                      );
                    }}
                    placeholder="TZ"
                  />
                </label>
                <label>
                  Origem do valor
                  <select
                    aria-label={'Tipo de variável ' + (i + 1)}
                    value={e.mode}
                    onChange={(ev) =>
                      variable(i, {
                        mode: ev.target.value as RuntimeEnv['mode'],
                        value: ev.target.value === 'reference' ? e.name : '',
                      })
                    }
                  >
                    <option value="literal" disabled={sensitiveRuntimeName(e.name)}>
                      Valor comum
                    </option>
                    <option value="reference">Variável externa (sem valor aqui)</option>
                  </select>
                </label>
                <label>
                  {e.mode === 'reference' ? 'Nome no .env ou no host' : 'Valor não confidencial'}
                  <input
                    aria-label={(e.mode === 'reference' ? 'Referência ' : 'Valor comum ') + (i + 1)}
                    value={e.value}
                    onChange={(ev) => variable(i, { value: ev.target.value })}
                    placeholder={e.mode === 'reference' ? 'APP_DATABASE_URL' : 'America/Recife'}
                  />
                </label>
                <button
                  className="runtime-remove"
                  type="button"
                  aria-label={'Remover variável ' + (i + 1)}
                  onClick={() => update({ env: settings.env.filter((_, n) => n !== i) })}
                >
                  Remover
                </button>
              </fieldset>
            ))}
          </div>
      </PropertyGroup>
      {service.kind === 'postgres' && (
        <PropertyGroup id="init" title="Scripts de inicialização" icon="terminal" summary={service.postgresInitScripts?.length ?? 0}
          summaryType="count" terms="sql script inicialização postgres banco migration migração">
          <PostgresInitSettings service={service} edit={edit} />
        </PropertyGroup>
      )}
    </>
  );
}
