import { useEffect, useRef, useState } from 'react';
import { demo, type Project } from '../../domain/model';
import { projectFileLimit, projectFileName, readProjectFile, writeProjectFile } from '../../domain/projectFile';
import { desktopBridge, fileError, type DesktopProject } from '../../lib/desktop';
import { downloadBlob } from '../../lib/download';

type Pending = { project: Project; file: DesktopProject | null };
export const blankProject: Project = { title: 'Novo projeto', services: [], links: [] };

export function useProjectFiles(project: Project, replace: (next: Project) => void) {
  const [pending, setPendingProject] = useState<Pending | null>(null);
  const [projectError, setProjectError] = useState('');
  const [activeFile, setActiveFile] = useState<DesktopProject | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const activeProject = useRef(project);
  const [initialBaseline] = useState(() => {
    const serialized = JSON.stringify(project);
    return serialized === JSON.stringify(demo()) || serialized === JSON.stringify(blankProject)
      ? serialized : null;
  });
  const fileBaseline = useRef<string | null>(initialBaseline);
  const desktop = desktopBridge();
  activeProject.current = project;

  function acceptProject(next: Pending) {
    setPendingProject(null);
    setProjectError('');
    setActiveFile(next.file);
    fileBaseline.current = JSON.stringify(next.project);
    replace(next.project);
  }

  async function saveProject(saveAs = false) {
    if (busy) return false;
    setBusy(true);
    try {
      const current = activeProject.current;
      const content = writeProjectFile(current);
      const name = projectFileName(current.title);
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      if (blob.size > projectFileLimit) throw new Error('O projeto excede o limite de 5 MB para arquivo.');
      if (desktop) {
        const savedFile = await desktop.saveProject({ id: saveAs ? null : activeFile?.id ?? null, name, content });
        if (!savedFile) return false;
        setActiveFile(savedFile);
      } else await downloadBlob(name, blob);
      fileBaseline.current = JSON.stringify(current);
      setProjectError('');
      return true;
    } catch (error) {
      setProjectError(fileError(error, 'Não foi possível salvar o projeto.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function requestProject(next: Project, file: DesktopProject | null = null) {
    const request = { project: next, file };
    if (JSON.stringify(activeProject.current) === fileBaseline.current) acceptProject(request);
    else setPendingProject(request);
  }

  async function loadProject(selection: File) {
    try {
      setProjectError('');
      if (selection.size > projectFileLimit) throw new Error('O arquivo de projeto excede o limite de 5 MB.');
      requestProject(readProjectFile(await selection.text()));
    } catch (error) {
      setProjectError(fileError(error, 'Não foi possível abrir o arquivo.'));
    }
  }

  async function openProject() {
    if (busy || pending) return;
    if (!desktop) {
      input.current?.click();
      return;
    }
    setBusy(true);
    try {
      const file = await desktop.openProject();
      if (file) requestProject(readProjectFile(file.content), { id: file.id, name: file.name });
    } catch (error) {
      setProjectError(fileError(error, 'Não foi possível abrir o arquivo.'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!desktop) return;
    const fileShortcuts = (event: KeyboardEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.repeat || event.isComposing) return;
      const key = event.key.toLowerCase();
      if (key !== 's' && key !== 'o') return;
      event.preventDefault();
      if (pending || busy) return;
      if (key === 's') void saveProject(event.shiftKey);
      else void openProject();
    };
    window.addEventListener('keydown', fileShortcuts);
    return () => window.removeEventListener('keydown', fileShortcuts);
  });

  return {
    pendingProject: pending?.project ?? null,
    projectError,
    input,
    saveProject,
    loadProject,
    openProject,
    desktop: !!desktop,
    busy,
    activeFileName: activeFile?.name,
    fileSaved: !!activeFile && fileBaseline.current === JSON.stringify(project),
    requestProject,
    acceptProject: () => { if (pending) acceptProject(pending); },
    clearError: () => setProjectError(''),
    cancelSwitch: () => setPendingProject(null),
  };
}
