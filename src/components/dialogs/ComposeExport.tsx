import { useId, useState, type KeyboardEvent } from 'react';
import { composePackage } from '../../domain/composePackage';
import type { Project } from '../../domain/model';
import { downloadBlob } from '../../lib/download';
import { desktopBridge, fileError } from '../../lib/desktop';
import { Icon } from '../ui/icons';
import '../../styles/compose-export.css';

type Props = { project: Project; files: Record<string, string>; file: string;
  setFile: (file: string) => void; check: () => void };

const tabs = [
  { id: 'guide', label: 'Instruções' },
  { id: 'files', label: 'Arquivos' },
] as const;
type ExportTab = typeof tabs[number]['id'];

function PathList({ title, paths }: { title: string; paths: string[] }) {
  if (!paths.length) return null;
  return <div><strong>{title}</strong>
    <ul>{paths.map((path) => <li key={path}><code>{path}</code></li>)}</ul>
  </div>;
}

export function ComposeExport({ project, files, file, setFile, check }: Props) {
  const [error, setError] = useState('');
  const [tab, setTab] = useState<ExportTab>('guide');
  const id = useId();
  const names = Object.keys(files);
  const selectedFile = names.includes(file) ? file : names[0];
  const packet = composePackage(project, files);

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    const first = event.key === 'Home';
    const last = event.key === 'End';
    if (!first && !last && event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    event.stopPropagation();
    // With two tabs, both arrows move to the other tab.
    const next = first ? tabs[0] : last ? tabs[1] : tab === 'guide' ? tabs[1] : tabs[0];
    setTab(next.id);
    event.currentTarget.querySelector<HTMLButtonElement>('[data-export-tab="' + next.id + '"]')?.focus();
  }

  const desktop = desktopBridge();
  async function saveExport(name: string, makeBlob: () => Blob) {
    try {
      setError('');
      await downloadBlob(name, makeBlob());
    } catch (err) {
      setError(fileError(err, 'Não foi possível salvar a exportação.'));
    }
  }

  if (!names.length) return <div className="checks">
    <p>Corrija os erros antes de exportar.</p>
    <button type="button" onClick={check}>Ver erros</button>
  </div>;

  return <>
    <div className="compose-export-actions">
      <button type="button" className="primary" onClick={() => void saveExport(packet.name, () => packet.makeZip())}>
        <Icon name="download" size={17} /> {desktop ? 'Salvar projeto em ZIP' : 'Baixar projeto em ZIP'}
      </button>
      <small>{desktop ? 'Um arquivo com a estrutura de pastas. Escolha onde salvar.' : 'Um download, com os arquivos gerados e a estrutura de pastas.'}</small>
    </div>
    {error && <p role="alert" className="compose-export-error">{error}</p>}
    <div className="tabs compose-export-tabs" role="tablist" aria-label="Exportação" onKeyDown={navigateTabs}>
      {tabs.map(({ id: key, label }) => <button key={key} type="button" role="tab"
        id={id + '-' + key} data-export-tab={key} aria-controls={id + '-panel-' + key}
        aria-selected={tab === key} tabIndex={tab === key ? 0 : -1}
        className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    <div className="compose-export-panel compose-export-guide-panel" role="tabpanel"
      id={id + '-panel-guide'} aria-labelledby={id + '-guide'} hidden={tab !== 'guide'} tabIndex={0}>
    <section className="compose-export-guide" aria-label="Como usar a exportação">
      <h3>{desktop ? 'Depois de salvar' : 'Depois de baixar'}</h3>
      <ol>
        <li>Extraia o ZIP inteiro em uma pasta.</li>
        <li>
          {packet.buildInputs.length || packet.runtimeInputs.length || packet.environment.length
            ? 'Confira o que você precisa fornecer antes de rodar.'
            : 'Abra o terminal na pasta que contém o compose.yaml.'}
        </li>
        <li>
          Com o Docker aberto, execute na pasta extraída:
          <dl className="compose-export-commands">
            <div><dt>Validar a configuração</dt><dd><code>docker compose config -q</code></dd></div>
            <div><dt>Subir os serviços</dt><dd><code>docker compose up -d{packet.buildFlag ? ' --build' : ''}</code></dd></div>
          </dl>
        </li>
      </ol>
      <PathList title="Copiar para compilar" paths={packet.buildInputs} />
      {project.services.some((s) => s.kind === 'wine' && s.mode === 'build') &&
        <p>Coloque as DLLs e demais dependências junto do respectivo EXE.</p>}
      <PathList title="Fornecer antes de subir" paths={packet.runtimeInputs} />
      {!!packet.environment.length && <p>Copie <code>.env.example</code> para <code>.env</code> e preencha{' '}
        <code>{packet.environment.join(', ')}</code>.</p>}
      <small>O ZIP não inclui seus arquivos locais. Estas instruções também vão no pacote.</small>
    </section>
    </div>
    <div className="compose-export-panel" role="tabpanel" id={id + '-panel-files'}
      aria-labelledby={id + '-files'} hidden={tab !== 'files'}>
      <label className="compose-export-file-picker">
        Arquivo para visualizar
        <select value={selectedFile} onChange={(event) => setFile(event.target.value)}>
          {names.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <pre tabIndex={0} aria-label={'Conteúdo de ' + selectedFile}>{files[selectedFile]}</pre>
      <button type="button" onClick={() => void saveExport(selectedFile.split('/').pop() ?? selectedFile,
        () => new Blob([files[selectedFile]], { type: 'text/plain;charset=utf-8' }))}>
        {desktop ? 'Salvar' : 'Baixar'} {selectedFile}
      </button>
    </div>
  </>;
}
