import { defaultWine, wineFolder, type WineConfig, type Service } from '../../domain/model';

export function WineSettings({
  service,
  edit,
}: {
  service: Service;
  edit: (patch: Partial<Service>) => void;
}) {
  const settings = service.wineConfig ?? defaultWine;
  const change = (patch: Partial<WineConfig>) => edit({ wineConfig: { ...settings, ...patch } });
  return (
    <section className="rule-section proxy-settings">
      <h3>Executar com Wine</h3>
      <label>
        Origem Windows
        <select
          value={service.mode}
          onChange={(e) => edit({ mode: e.target.value as Service['mode'] })}
        >
          <option value="build">Gerar imagem a partir de um EXE</option>
          <option value="image">Usar imagem Linux com Wine pronta</option>
        </select>
      </label>
      {service.mode === 'image' ? (
        <>
          <label>
            Imagem Wine pronta
            <input
              value={service.image}
              onChange={(e) => edit({ image: e.target.value })}
              placeholder="registro/minha-api:tag"
            />
          </label>
          <p>A imagem deve iniciar o programa por conta própria.</p>
        </>
      ) : (
        <>
          <label>
            Arquitetura do programa
            <select
              value={settings.arch}
              onChange={(e) => change({ arch: e.target.value as WineConfig['arch'] })}
            >
              <option value="win32">Windows 32 bits (Win32)</option>
              <option value="win64">Windows 64 bits (Win64)</option>
            </select>
          </label>
          <label>
            Executável relativo a bin/
            <input
              value={settings.executable}
              onChange={(e) => change({ executable: e.target.value })}
              placeholder="MinhaAPI.exe"
            />
          </label>
          <label>
            Argumentos (um por linha)
            <textarea
              value={settings.args}
              onChange={(e) => change({ args: e.target.value })}
              placeholder={'--port\n8080'}
            />
          </label>
          <label className="volume">
            <input
              type="checkbox"
              checked={settings.virtualDisplay}
              onChange={(e) => change({ virtualDisplay: e.target.checked })}
            />{' '}
            Tela virtual (Xvfb)
          </label>
          <p>
            Ao lado do Compose, ponha o EXE, as DLLs e os arquivos de apoio em{' '}
            <code>{wineFolder(service.name)}/bin/</code>. A tela virtual não abre uma janela no seu
            computador.
          </p>
        </>
      )}
      <label className="volume">
        <input
          type="checkbox"
          checked={settings.persistData}
          onChange={(e) => change({ persistData: e.target.checked })}
        />{' '}
        Criar volume de dados em /data
      </label>
      <p>
        Configure o programa para gravar em /data se precisar manter arquivos. O editor não verifica
        a compatibilidade do executável.
      </p>
    </section>
  );
}
