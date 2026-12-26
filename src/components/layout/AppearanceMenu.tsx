import { useEffect, useRef, useState } from 'react';
import { chooseTheme, currentTheme, type Theme } from '../../lib/theme';
import { Icon } from '../ui/icons';

export function AppearanceMenu() {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(currentTheme);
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
  return (
    <div
      className="appearance-menu"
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
        type="button"
        ref={trigger}
        aria-label="Opções do projeto"
        title="Opções do projeto"
        className="plain appearance-trigger"
        aria-expanded={open}
        aria-controls="appearance-options"
        onClick={() => {
          setTheme(currentTheme());
          setOpen((x) => !x);
        }}
      >
        <Icon name="chevron" size={15} />
      </button>
      <div
        id="appearance-options"
        className="appearance-popover"
        role="group"
        aria-label="Aparência"
        hidden={!open}
      >
        <b>Aparência</b>
        {(['light', 'dark'] as const).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={theme === value}
            onClick={() => {
              chooseTheme(value);
              setTheme(value);
              setOpen(false);
              trigger.current?.focus();
            }}
          >
            <Icon name={value === 'light' ? 'sun' : 'moon'} size={17} />
            {value === 'light' ? 'Claro' : 'Escuro'}
            {theme === value && <Icon name="check" size={15} />}
          </button>
        ))}
      </div>
    </div>
  );
}
