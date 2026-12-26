import type { Project } from '../../domain/model';
import type { Issue } from '../../domain/validation';
import { downloadBlob } from '../../lib/download';
import { EditorSheet } from '../ui/EditorSheet';
import { DockerWorkbench } from './DockerEditor';
import { ComposeExport } from './ComposeExport';

export type EditorPanel = 'checks' | 'files' | 'docker' | null;
type DialogsProps = {
  panel: EditorPanel;
  project: Project;
  issues: Issue[];
  files: Record<string, string>;
  file: string;
  setFile: (file: string) => void;
  showService: (id: string) => void;
  check: () => void;
  close: () => void;
  changeDockerAssets: (assets: Project['dockerAssets']) => void;
};
function ValidationSummary({
  issues,
  project,
  showService,
}: Pick<DialogsProps, 'issues' | 'project' | 'showService'>) {
  return (
    <div className="checks">
      {issues.length ? (
        issues.map(({ level, text, serviceId }, index) => (
          <p key={index} className={level}>
            {level === 'error' ? 'Erro' : 'Aviso'}: {text}
            {serviceId && (
              <>
                {' '}
                <button type="button" className="plain blue" onClick={() => showService(serviceId)}>
                  Abrir{' '}
                  {project.services.find((service) => service.id === serviceId)?.name || 'serviço'}
                </button>
              </>
            )}
          </p>
        ))
      ) : (
        <p>✓ Nenhum erro ou aviso encontrado pelas regras locais.</p>
      )}
      <small>Não executa contêineres nem consulta um cluster.</small>
    </div>
  );
}
export function EditorDialogs({
  panel,
  project,
  issues,
  files,
  file,
  setFile,
  showService,
  check,
  close,
  changeDockerAssets,
}: DialogsProps) {
  if (!panel) return null;
  if (panel === 'docker')
    return (
      <DockerWorkbench
        files={project.dockerAssets ?? []}
        change={changeDockerAssets}
        close={close}
        download={(name, blob) => downloadBlob(name.split('/').pop() ?? name, blob)}
      />
    );
  if (panel === 'checks')
    return (
      <EditorSheet title="Validação Compose" label="Validação" close={close}>
        <ValidationSummary project={project} issues={issues} showService={showService} />
      </EditorSheet>
    );
  return (
    <EditorSheet className="compose-export-sheet" title="Arquivos gerados" label="Arquivos gerados" close={close}>
      <ComposeExport project={project} files={files} file={file} setFile={setFile} check={check} />
    </EditorSheet>
  );
}
