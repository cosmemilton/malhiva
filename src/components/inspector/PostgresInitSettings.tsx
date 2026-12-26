import { postgresInitMounts, supportsPostgresInit } from '../../domain/postgresInit';
import type { Service } from '../../domain/model';

type Props = { service: Service; edit: (patch: Partial<Service>) => void };

export function PostgresInitSettings({ service, edit }: Props) {
  const scripts = service.postgresInitScripts ?? [];
  const mounts = postgresInitMounts(scripts);
  const supported = supportsPostgresInit(service);
  const update = (postgresInitScripts: string[]) => edit({ postgresInitScripts });

  function move(from: number, to: number) {
    if (to < 0 || to >= scripts.length) return;
    const next = [...scripts];
    [next[from], next[to]] = [next[to], next[from]];
    update(next);
  }

  return <div className="runtime-content">
    <p>A imagem oficial do PostgreSQL executa estes scripts na ordem da lista,
      apenas ao inicializar um banco novo. Para um banco existente, use uma migração.</p>
    <p>Informe só o caminho de origem de cada <code>.sql</code> ou <code>.sql.gz</code>.
      O Malhiva calcula o destino e numera o nome no contêiner; não renomeia o arquivo
      no computador nem inclui seu conteúdo no ZIP.</p>
    {!supported && <p>Selecione a imagem oficial <code>postgres</code> para usar este recurso.</p>}
    <div className="runtime-actions">
      <button type="button" onClick={() => update([...scripts, ''])} disabled={!supported}>
        + Script SQL
      </button>
    </div>
    {scripts.map((source, index) => <fieldset key={index}>
      <legend>Script {index + 1}</legend>
      <label>
        Caminho do script {index + 1}
        <input value={source} placeholder="./sql/setup.sql"
          onChange={(event) => update(scripts.map((value, i) => i === index ? event.target.value : value))} />
      </label>
      {source.trim() && <p>Nome no contêiner: <code>{mounts[index].target.split('/').at(-1)}</code></p>}
      <div className="runtime-actions">
        <button type="button" disabled={index === 0} aria-label={'Subir script ' + (index + 1)}
          onClick={() => move(index, index - 1)}>↑</button>
        <button type="button" disabled={index === scripts.length - 1}
          aria-label={'Descer script ' + (index + 1)}
          onClick={() => move(index, index + 1)}>↓</button>
        <button type="button" aria-label={'Remover script ' + (index + 1)}
          onClick={() => update(scripts.filter((_, i) => i !== index))}>Remover</button>
      </div>
    </fieldset>)}
  </div>;
}
