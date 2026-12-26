import { useState } from 'react';
import { maxReplicas, type Service } from '../../domain/model';

export function ReplicasField({
  service,
  edit,
}: {
  service: Service;
  edit: (update: Partial<Service>) => void;
}) {
  // What is being typed, so the field can stay empty for a moment instead of jumping back to 1.
  const [draft, setDraft] = useState<string>();
  return (
    <label title="Quantas cópias iguais deste serviço ficam rodando ao mesmo tempo">
      Réplicas
      <input
        type="number"
        min="1"
        max={maxReplicas}
        value={draft ?? service.replicas ?? 1}
        onChange={(e) => {
          const amount = Math.trunc(e.target.valueAsNumber);
          setDraft(e.target.value);
          edit({ replicas: amount > 1 ? amount : undefined });
        }}
        onBlur={() => setDraft(undefined)}
      />
    </label>
  );
}
