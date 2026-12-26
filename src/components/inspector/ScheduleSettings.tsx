import { PropertyGroup } from './PropertyPanels';
import { defaultSchedule, type Service } from '../../domain/model';

export function ScheduleSettings({
  service,
  edit,
}: {
  service: Service;
  edit: (patch: Partial<Service>) => void;
}) {
  const settings = service.schedule ?? defaultSchedule;
  const presets = [
    ['0 * * * *', 'Toda hora'],
    ['*/5 * * * *', 'A cada 5 minutos'],
    ['0 2 * * *', 'Todos os dias às 02:00'],
    ['0 9 * * 1-5', 'Segunda a sexta às 09:00'],
  ] as const;
  const update = (patch: Partial<typeof defaultSchedule>) =>
    edit({ schedule: { ...settings, ...patch } });
  return (
    <PropertyGroup className="schedule-settings" id="schedule" title="Horário e comando" icon="calendar" terms="cron expressão frequência tarefa agendada comando" summary={settings.expression}>
      <label>
        Frequência
        <select
          aria-label="Frequência"
          value={presets.some((p) => p[0] === settings.expression) ? settings.expression : ''}
          onChange={(e) => update({ expression: e.target.value })}
        >
          <option value="">Cron personalizado</option>
          {presets.map(([expression, label]) => (
            <option value={expression} key={expression}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Expressão cron
        <input
          aria-label="Expressão cron"
          value={settings.expression}
          onChange={(e) => update({ expression: e.target.value })}
          placeholder="0 2 * * *"
          spellCheck={false}
        />
      </label>
      <label>
        Fuso horário
        <input
          aria-label="Fuso horário"
          value={settings.timezone}
          onChange={(e) => update({ timezone: e.target.value })}
          list="schedule-timezones"
          placeholder="UTC"
        />
      </label>
      <datalist id="schedule-timezones">
        <option value="UTC" />
        <option value="America/Recife" />
        <option value="America/Sao_Paulo" />
        <option value="Europe/Lisbon" />
      </datalist>
      <label>
        Comando agendado
        <input
          aria-label="Comando agendado"
          value={service.command}
          onChange={(e) => edit({ command: e.target.value })}
          placeholder="node tarefa.js"
        />
      </label>
      <details className="runtime-path-help">
        <summary>Como funciona?</summary>
        <p>
          Cron usa cinco campos: minuto, hora, dia do mês, mês e dia da semana (0 = domingo).
          Exemplo: <code>0 2 * * *</code> executa diariamente às 02:00 no fuso escolhido.
        </p>
        <p>
          Use uma imagem Linux com /bin/sh e o programa que você quer executar. A tarefa não exige
          porta e só roda nos horários programados enquanto seu agendador estiver ligado.
        </p>
      </details>
    </PropertyGroup>
  );
}
