import { Icon } from '../ui/icons';

type Controls = {
  zoom: number;
  panning: boolean;
  connecting: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoomOut: () => void;
  zoomIn: () => void;
  fit: () => void;
  place: () => void;
  selectCursor: () => void;
  selectHand: () => void;
  toggleConnecting: () => void;
  undo: () => void;
  redo: () => void;
};
export function DiagramControls({
  zoom,
  panning,
  connecting,
  canUndo,
  canRedo,
  zoomOut,
  zoomIn,
  fit,
  place,
  selectCursor,
  selectHand,
  toggleConnecting,
  undo,
  redo,
}: Controls) {
  return (
    <>
      <div className="zoom-control">
        <button aria-label="Diminuir zoom" onClick={zoomOut}>
          −
        </button>
        <button aria-label="Restaurar zoom" onClick={place}>
          {Math.round(zoom * 100)}%
        </button>
        <button aria-label="Aumentar zoom" onClick={zoomIn}>
          +
        </button>
        <button aria-label="Enquadrar diagrama" onClick={fit}>
          <Icon name="fit" size={18} />
        </button>
      </div>
      <div className="canvas-tools">
        <button
          aria-label="Selecionar"
          title="Selecionar (V)"
          aria-keyshortcuts="V"
          aria-pressed={!panning && !connecting}
          onClick={selectCursor}
        >
          <Icon name="cursor" />
        </button>
        <button
          aria-label="Mover tela"
          title="Mover tela (H) ou segure Espaço"
          aria-keyshortcuts="H Space"
          aria-pressed={panning}
          onClick={selectHand}
        >
          <Icon name="hand" />
        </button>
        <button
          aria-label="Conectar serviços"
          aria-pressed={connecting && !panning}
          onClick={toggleConnecting}
        >
          <Icon name="link" />
        </button>
        <i />
        <button aria-label="Desfazer" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button aria-label="Refazer" disabled={!canRedo} onClick={redo}>
          <Icon name="redo" />
        </button>
        <i />
        <button aria-label="Recentrar" onClick={place}>
          <Icon name="fit" />
        </button>
      </div>
    </>
  );
}
