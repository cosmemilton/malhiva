import { PropertyGroup } from './PropertyPanels';
import {
  presets,
  defaultProxy,
  type ProxyConfig,
  type ProxyMode,
  type Service,
  type Link,
} from '../../domain/model';

export function ProxySettings({
  service,
  services,
  links,
  edit,
  route,
}: {
  service: Service;
  services: Service[];
  links: Link[];
  edit: (patch: Partial<Service>) => void;
  route: (target: string) => void;
}) {
  const settings = service.proxyConfig ?? defaultProxy;
  const caddy = service.kind === 'caddy';
  const change = (patch: Partial<ProxyConfig>) => edit({ proxyConfig: { ...settings, ...patch } });
  const target = links.find((link) => link.from === service.id && link.kind === 'route')?.to ?? '';
  const targets = services.filter(
    (s) =>
      s.id !== service.id &&
      s.port > 0 &&
      s.network === service.network &&
      !presets[s.kind].database &&
      !['redis', 'memcached', 'rabbitmq', 'migrate'].includes(s.kind),
  );
  return (
    <PropertyGroup className="proxy-settings" id="proxy" title="Proxy e HTTPS" icon="shield" terms="destino http certificado ssl domínio redirecionamento caddy nginx" summary={settings.mode}>
      <label>
        Destino HTTP
        <select value={target} onChange={(e) => route(e.target.value)}>
          <option value="">Selecione um serviço</option>
          {targets.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}:{s.port}
            </option>
          ))}
        </select>
      </label>
      {!targets.length && <p>Adicione uma API ou um frontend com porta interna na mesma rede.</p>}
      <label>
        Modo de certificado
        <select
          value={settings.mode}
          onChange={(e) => change({ mode: e.target.value as ProxyMode })}
        >
          <option value="local">HTTP local, sem certificado</option>
          {caddy && <option value="automatic">HTTPS automático (Caddy)</option>}
          <option value="provided">HTTPS com certificado fornecido</option>
        </select>
      </label>
      {settings.mode === 'local' ? (
        <p>Modo local: a porta publicada só responde nesta máquina.</p>
      ) : (
        <>
          <label>
            Domínio
            <input
              value={settings.domain}
              placeholder="app.exemplo.com"
              onChange={(e) => change({ domain: e.target.value.trim().toLowerCase() })}
            />
          </label>
          <label className="volume">
            <input
              type="checkbox"
              checked={settings.redirect}
              onChange={(e) => change({ redirect: e.target.checked })}
            />{' '}
            Redirecionar HTTP para HTTPS
          </label>
          <p>
            Publica {settings.mode === 'automatic' || settings.redirect ? '80 e 443' : '443'} no
            host. A API não precisa de porta publicada.
          </p>
          {settings.mode === 'automatic' ? (
            <p>
              O Caddy emite e renova após a subida, com DNS e portas acessíveis. O Compose mantém o
              volume de certificados em <code>/data</code>. Para este modo, use a imagem oficial do
              Caddy.
            </p>
          ) : (
            <>
              <p>
                Coloque <code>fullchain.pem</code> e <code>privkey.pem</code> em{' '}
                <code>tls/{service.name}/</code> ao lado do Compose. A chave fica no servidor, não
                no projeto.
              </p>
              <p>
                Renove com seu emissor, substitua os arquivos e recarregue o proxy. O Malhiva
                não renova certificados fornecidos.
              </p>
            </>
          )}
        </>
      )}
    </PropertyGroup>
  );
}
