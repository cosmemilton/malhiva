import { PropertyGroup } from './PropertyPanels';
import { useState } from 'react';
import {
  activeBuild,
  drivers,
  languageName,
  renderRecipe,
  withDrivers,
  type Recipe,
} from '../../domain/appBuild';
import { presets, type Kind, type Service } from '../../domain/model';

export function DriverSettings({
  service,
  edit,
}: {
  service: Service;
  edit: (update: Partial<Service>) => void;
}) {
  // Tied to the recipe that failed, so the message leaves once the recipe changes.
  const [failure, setFailure] = useState<{ recipe: Recipe; message: string }>();
  const plan = activeBuild(service);
  const recipe = plan?.recipe;
  const options = recipe && drivers[recipe.profile];
  if (!recipe || !options) return null;
  const chosen = recipe.drivers ?? [];
  function toggle(kind: Kind, checked: boolean) {
    try {
      const next = withDrivers(
        recipe!,
        checked ? [...chosen, kind] : chosen.filter((other) => other !== kind),
      );
      edit({ appBuild: { ...plan!, recipe: next, content: renderRecipe(next) } });
    } catch (e) {
      setFailure({ recipe: recipe!, message: (e as Error).message });
    }
  }
  return (
    <PropertyGroup className="driver-settings" id="drivers" title="Drivers" icon="db" terms="driver biblioteca dependência postgres mysql firebird mongodb" summary={chosen.length} summaryType="count">
      <p>
        Em {languageName(recipe.profile)}, estes serviços podem precisar de um driver na imagem.
        Marque os que o aplicativo usa e o Dockerfile passa a instalá-los.
      </p>
      {(Object.keys(options) as Kind[]).map((kind) => (
        <label key={kind} className="volume">
          <input
            type="checkbox"
            checked={chosen.includes(kind)}
            onChange={(e) => toggle(kind, e.target.checked)}
          />
          <span>
            {presets[kind].label} <small>{options[kind]!.libs ?? options[kind]!.install}</small>
          </span>
        </label>
      ))}
      {failure && failure.recipe === recipe && <p role="alert">{failure.message}</p>}
    </PropertyGroup>
  );
}
