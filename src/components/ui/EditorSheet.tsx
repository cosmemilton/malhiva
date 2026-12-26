import type { ReactNode } from 'react';

type SheetProps = { title: string; label: string; close: () => void; children: ReactNode; className?: string };
export function EditorSheet({ title, label, close, children, className = '' }: SheetProps) {
  return (
    <div className="overlay" onClick={close}>
      <section
        className={className ? 'sheet ' + className : 'sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" aria-label="Fechar" onClick={close}>
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
