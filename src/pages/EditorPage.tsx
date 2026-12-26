import { DiagramCanvas } from '../components/canvas/DiagramCanvas';
import { Catalog } from '../components/catalog/BlockCatalog';
import { EditorDialogs } from '../components/dialogs/EditorDialogs';
import { ProjectTransfer } from '../components/dialogs/ProjectTransfer';
import { Inspector } from '../components/inspector/Inspector';
import { EditorShell } from '../components/layout/EditorShell';
import { ProjectFooter } from '../components/layout/ProjectFooter';
import { Header } from '../components/layout/ProjectHeader';
import { useEditorController } from '../features/editor/useEditorController';

export function EditorPage() {
  const editor = useEditorController();
  return (
    <EditorShell {...editor.shell}>
      <Header {...editor.header} />
      <ProjectTransfer {...editor.transfer} />
      <Catalog {...editor.catalog} />
      <DiagramCanvas {...editor.canvas} />
      <Inspector {...editor.inspector} />
      <ProjectFooter {...editor.footer} />
      <EditorDialogs {...editor.dialogs} />
    </EditorShell>
  );
}
