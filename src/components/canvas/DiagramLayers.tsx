import { Icon } from '../ui/icons';

const layerList = [
  ['Aplicações', 'logo'],
  ['Rede e acesso', 'network'],
  ['Dados e volumes', 'db'],
  ['Operação', 'activity'],
] as const;
export function DiagramLayers({
  layer,
  setLayer,
}: {
  layer: number;
  setLayer: (value: number) => void;
}) {
  return (
    <div className="layers" aria-label="Camadas do diagrama">
      {layerList.map(([name, icon], i) => (
        <button key={name} aria-pressed={i === layer} onClick={() => setLayer(i)}>
          <Icon name={icon} size={23} />
          {name}
        </button>
      ))}
    </div>
  );
}
