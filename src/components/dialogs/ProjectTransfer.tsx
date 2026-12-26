import { useEffect, useRef, type RefObject } from 'react';
import type { Project } from '../../domain/model';

type TransferProps = {
  input: RefObject<HTMLInputElement | null>;
  pendingProject: Project | null;
  projectError: string;
  loadProject: (file: File) => void;
  cancelSwitch: () => void;
  acceptProject: () => void;
  saveProject: () => Promise<boolean>;
  desktop: boolean;
  busy: boolean;
};
export function ProjectTransfer({
  input,
  pendingProject,
  projectError,
  loadProject,
  cancelSwitch,
  acceptProject,
  saveProject,
  desktop,
  busy,
}: TransferProps) {
  const switchDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = switchDialog.current;
    if (pendingProject && !dialog?.open) dialog?.showModal();
    else if (!pendingProject && dialog?.open) dialog.close();
  }, [pendingProject]);
  return (
    <>
      <input
        type="file"
        accept=".malhiva,.infracanvas"
        aria-label="Arquivo de projeto"
        ref={input}
        hidden
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) void loadProject(f);
        }}
      />
      <dialog
        className="sheet project-switch"
        ref={switchDialog}
        aria-labelledby="project-switch-title"
        onCancel={(event) => { if (busy) event.preventDefault(); else cancelSwitch(); }}
      >
        <h2 id="project-switch-title">Trocar de projeto?</h2>
        <p>
          O rascunho atual ainda não foi salvo em arquivo. {desktop ? 'Salve antes de abrir outro projeto.' : 'Baixe uma cópia para poder voltar a ele depois.'}
        </p>
        {projectError && <p role="alert">{projectError}</p>}
        <div>
          <button type="button" autoFocus disabled={busy} onClick={cancelSwitch}>
            Cancelar
          </button>
          <button type="button" disabled={busy} onClick={acceptProject}>
            Continuar sem salvar
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              if (pendingProject && await saveProject()) acceptProject();
            }}
          >
            Salvar e continuar
          </button>
        </div>
      </dialog>
    </>
  );
}
