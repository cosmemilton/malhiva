import { useEffect } from 'react';

type Shortcuts = {
  dismiss: () => void;
  pendingSwitch: boolean;
  modalOpen: boolean;
  undo: () => void;
  redo: () => void;
  setSpacePan: (value: boolean) => void;
  selectTool: (move: boolean) => void;
  panning: boolean;
  hasService: (id: string) => boolean;
  nudge: (id: string, dx: number, dy: number) => void;
};
export function useEditorShortcuts({
  dismiss,
  pendingSwitch,
  modalOpen,
  undo,
  redo,
  setSpacePan,
  selectTool,
  panning,
  hasService,
  nudge,
}: Shortcuts) {
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.key === 'Escape') dismiss();
      if (pendingSwitch) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as Element)?.tagName ?? '')) return;
      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('block-search')?.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  });
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSpacePan(false);
        return;
      }
      if (modalOpen || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey)
        return;
      const focused = e.target instanceof Element ? e.target : null;
      if (
        focused?.closest(
          'input,textarea,select,[contenteditable],[role="textbox"],.project-menu,.image-catalog,.tile-image-search,.image-search-toggle',
        )
      )
        return;
      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === ' ') {
        if (
          focused?.closest('button,a,summary,[role="button"],[role="switch"]') &&
          !focused.closest('.react-flow__node')
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) setSpacePan(true);
        return;
      }
      if (key === 'v' || key === 'h') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) selectTool(key === 'h');
        return;
      }
      const id = focused?.closest<HTMLElement>('.react-flow__node[data-id]')?.dataset.id;
      const dx = key === 'arrowleft' ? -4 : key === 'arrowright' ? 4 : 0;
      const dy = key === 'arrowup' ? -4 : key === 'arrowdown' ? 4 : 0;
      if (id && (dx || dy) && !panning && hasService(id)) {
        e.preventDefault();
        e.stopPropagation();
        nudge(id, dx, dy);
      }
    }
    const release = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') setSpacePan(false);
    };
    const clear = () => setSpacePan(false);
    window.addEventListener('keydown', shortcuts, true);
    window.addEventListener('keyup', release, true);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.removeEventListener('keydown', shortcuts, true);
      window.removeEventListener('keyup', release, true);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  });
}
