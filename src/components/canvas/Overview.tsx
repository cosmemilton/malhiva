import { appearance } from './ConnectionEdge';
import type { LinkKind, Service } from '../../domain/model';
import { Icon, styleFor } from '../ui/icons';

export function Overview({
  services,
  links,
  center,
}: {
  services: Service[];
  links: { from: string; to: string; kind: LinkKind }[];
  center: (x: number, y: number) => void;
}) {
  const left = services.length ? Math.min(...services.map((s) => s.x)) - 65 : 0,
    top = services.length ? Math.min(...services.map((s) => s.y)) - 65 : 0;
  const w = services.length ? Math.max(...services.map((s) => s.x + 260)) + 65 - left : 1102,
    h = services.length ? Math.max(...services.map((s) => s.y + 90)) + 65 - top : 790;
  return (
    <button
      className="overview"
      aria-label="Recentrar pelo minimapa"
      onClick={() => center(left + w / 2, top + h / 2)}
    >
      <svg viewBox={left + ' ' + top + ' ' + w + ' ' + h} aria-hidden="true">
        {links.map((l, i) => {
          const f = services.find((s) => s.id === l.from),
            t = services.find((s) => s.id === l.to);
          return (
            f &&
            t && (
              <path
                key={i}
                d={'M ' + (f.x + 115) + ' ' + (f.y + 48) + ' H ' + (t.x + 115) + ' V ' + (t.y + 48)}
                fill="none"
                stroke={appearance[l.kind][0]}
                strokeWidth="8"
                strokeDasharray={appearance[l.kind][2] ? '20 12' : undefined}
              />
            )
          );
        })}
        {services.map((s) => (
          <rect
            key={s.id}
            x={s.x}
            y={s.y}
            width={233}
            height={96}
            rx={16}
            fill={styleFor[s.kind][2]}
            stroke={styleFor[s.kind][1]}
            strokeWidth="7"
          />
        ))}
      </svg>
    </button>
  );
}
