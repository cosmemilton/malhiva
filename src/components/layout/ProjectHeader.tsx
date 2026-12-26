import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/icons';
import { AppearanceMenu } from './AppearanceMenu';

function ProjectMenu({
  newProject,
  saveProject,
  saveAs,
  openProject,
  exportFiles,
  dockerEditor,
  resetExample,
}: {
  dockerEditor: () => void;
  resetExample: () => void;
  newProject: () => void;
  saveProject: () => void;
  saveAs?: () => void;
  openProject: () => void;
  exportFiles: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  function action(run: () => void) {
    setOpen(false);
    trigger.current?.focus();
    run();
  }
  return (
    <div
      className="project-menu"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        className="primary project-action"
        type="button"
        title="Projeto"
        aria-label="Projeto"
        aria-expanded={open}
        aria-controls="project-actions"
        ref={trigger}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="folder" size={16} />
        <span>Projeto</span>
        <Icon name="chevron" size={13} />
      </button>
      <div
        id="project-actions"
        className="project-popover"
        role="group"
        aria-label="Ações do projeto"
        hidden={!open}
      >
        <button type="button" onClick={() => action(resetExample)}>
          <Icon name="undo" size={16} />
          Reabrir exemplo
        </button>
        <div className="project-menu-divider" role="separator" />
        <button type="button" onClick={() => action(newProject)}>
          <Icon name="plus" size={16} />
          Novo projeto
        </button>
        <button type="button" onClick={() => action(saveProject)}>
          <Icon name="save" size={16} />
          Salvar projeto
        </button>
        {saveAs && <button type="button" onClick={() => action(saveAs)}>
          <Icon name="save" size={16} />
          Salvar como…
        </button>}
        <button type="button" onClick={() => action(openProject)}>
          <Icon name="folder" size={16} />
          Abrir projeto
        </button>
        <button type="button" onClick={() => action(dockerEditor)}>
          <Icon name="docker" size={16} />
          Editor Docker
        </button>
        <div className="project-menu-divider" role="separator" />
        <button type="button" onClick={() => action(exportFiles)}>
          <Icon name="download" size={16} />
          Exportar
        </button>
      </div>
    </div>
  );
}

export function Header({
  name,
  rename,
  check,
  exportFiles,
  saved,
  activeFileName,
  newProject,
  saveProject,
  saveAs,
  openProject,
  dockerEditor,
  resetExample,
}: {
  dockerEditor: () => void;
  resetExample: () => void;
  name: string;
  rename: (s: string) => void;
  check: () => void;
  exportFiles: () => void;
  saved: boolean;
  activeFileName?: string;
  newProject: () => void;
  saveProject: () => void;
  saveAs?: () => void;
  openProject: () => void;
}) {
  return (
    <header className="top">
      <div className="branding">
        <div className="brand">
          <Icon name="logo" size={30} />
          Malhiva
        </div>
        <div className="project-name">
          <input
            aria-label="Nome do projeto"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <AppearanceMenu />
        </div>
        <span className="saved" title={activeFileName}>
          <Icon name="cloud" size={23} />
          {saved ? 'Salvo' : 'Não salvo'}
        </span>
      </div>
      <div className="switch">
        <span className="format active">
          <Icon name="docker" size={24} /> Compose
        </span>
        <span className="format upcoming">
          <Icon name="kube" size={22} /> Kubernetes <small>Em breve</small>
        </span>
      </div>
      <div className="actions">
        <button
          className="validate-action"
          type="button"
          title="Validar projeto"
          aria-label="Validar"
          onClick={check}
        >
          <Icon name="check" size={18} />
        </button>
        <ProjectMenu
          newProject={newProject}
          saveProject={saveProject}
          saveAs={saveAs}
          openProject={openProject}
          exportFiles={exportFiles}
          dockerEditor={dockerEditor}
          resetExample={resetExample}
        />
      </div>
    </header>
  );
}
