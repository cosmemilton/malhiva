import type { ReactNode } from 'react';

type EditorShellProps = {
  catalogCollapsed: boolean;
  inspectorCollapsed: boolean;
  children: ReactNode;
};
export function EditorShell({ catalogCollapsed, inspectorCollapsed, children }: EditorShellProps) {
  return (
    <main
      className={
        'shell ' +
        (catalogCollapsed ? 'catalog-collapsed ' : '') +
        (inspectorCollapsed ? 'inspector-collapsed' : '')
      }
    >
      {children}
    </main>
  );
}
