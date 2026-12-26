import { useEffect, useId, useRef } from 'react';
import { Icon } from '../ui/icons';

type Props = { subject: 'serviço' | 'conexão'; open: boolean;
  setOpen: (value: boolean) => void; remove: () => void; resetRoute?: () => void; manualRoute?: boolean };

export function InspectorRemoveMenu({ subject, open, setOpen, remove, resetRoute, manualRoute }: Props) {
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !anchor.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open, setOpen]);

  const article = subject === 'serviço' ? 'do' : 'da';
  return <div className={'service-menu-anchor' + (subject === 'conexão' ? ' push' : '')} ref={anchor}
    onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button type="button" className="plain" ref={trigger}
      aria-label={'Opções ' + article + ' ' + subject} aria-expanded={open}
      aria-controls={id} onClick={() => setOpen(!open)}>
      <Icon name="more" />
    </button>
    <div id={id} className="service-menu" role="group"
      aria-label={'Ações ' + article + ' ' + subject} hidden={!open}>
      {resetRoute && <button type="button" disabled={!manualRoute} className="route-reset-menu" onClick={() => {setOpen(false);resetRoute();}}>
        <Icon name="undo" size={16} /> Restaurar traçado automático
      </button>}
      <button type="button" className="danger" onClick={() => { setOpen(false); remove(); }}>
        <Icon name="trash" size={16} /> Remover {subject}
      </button>
    </div>
  </div>;
}
