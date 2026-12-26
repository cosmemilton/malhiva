import { useRef } from 'react';
import type { Kind, Service } from '../../domain/model';
import { ImagePicker } from '../dialogs/ImagePicker';
import { Icon } from '../ui/icons';

export const versions: Record<Kind, string[]> = {
  api: ['node:24-alpine', 'node:22-alpine', 'node:20-alpine'],
  frontend: ['nginx:alpine', 'nginx:stable-alpine'],
  worker: ['node:24-alpine', 'node:22-alpine', 'postgres:17-alpine'],
  migrate: ['postgres:17-alpine', 'postgres:16-alpine', 'node:24-alpine'],
  postgres: [
    'postgres:17-alpine',
    'postgres:18-alpine',
    'postgres:16-alpine',
    'postgres:15-alpine',
  ],
  mysql: ['mysql:8.4', 'mysql:8.0'],
  firebird: ['firebirdsql/firebird:5', 'firebirdsql/firebird:4'],
  mongo: ['mongo:8.0', 'mongo:7.0'],
  redis: ['redis:7-alpine', 'redis:8-alpine', 'redis:7.4-alpine'],
  memcached: ['memcached:1.6-alpine', 'memcached:1.6'],
  rabbitmq: ['rabbitmq:4-alpine', 'rabbitmq:4-management-alpine'],
  caddy: ['caddy:2-alpine', 'caddy:2'],
  nginx: ['nginx:alpine', 'nginx:stable-alpine'],
  scheduled: ['alpine:3.23', 'node:24-alpine', 'postgres:17-alpine'],
  wine: [],
  generic: [],
};

export function Images({
  service,
  edit,
  open,
  toggle,
}: {
  service: Service;
  edit: (s: Partial<Service>) => void;
  open: boolean;
  toggle: (open: boolean) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    toggle(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const build = service.mode === 'build';
  const list = build ? versions.api : versions[service.kind];
  const current = build ? (service.baseImage ?? 'node:24-alpine') : service.image;
  return (
    <>
      <div className="property-image-row">
      <label>
        {build ? 'Imagem base' : 'Imagem'}
        <span className="image-field">
          <Icon name="docker" size={21} />
          <input
            aria-label={build ? 'Imagem base e versão' : 'Imagem e versão'}
            list="image-options"
            value={current}
            onChange={(e) =>
              edit(build ? { baseImage: e.target.value } : { image: e.target.value })
            }
            placeholder={build ? 'node:24-alpine' : 'repositório:tag'}
          />
          <datalist id="image-options">
            {list.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </span>
      </label>
      <button
        type="button"
        className="image-search-toggle"
        ref={trigger}
        aria-label="Buscar imagem"
        title="Buscar imagem"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Icon name="search" size={16} />
        <span>Buscar imagem</span>
      </button>
      </div>
      {list.length > 0 && (
        <label className="version-picker">
          Versão
          <select
            aria-label="Selecionar versão"
            value={list.includes(current) ? current : ''}
            onChange={(e) => {
              if (e.target.value)
                edit(build ? { baseImage: e.target.value } : { image: e.target.value });
            }}
          >
            <option value="">Personalizada: informe a tag acima</option>
            {list.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      {open && (
        <ImagePicker
          key={service.id + (build ? '-base' : '-image')}
          kind={service.kind}
          build={build}
          close={close}
          apply={(value) => {
            edit(build ? { baseImage: value } : { image: value });
            close();
          }}
        />
      )}
    </>
  );
}
