import type { ProfileId } from '../../domain/appBuild';
import { profiles } from '../../domain/appBuild';
import { WizardField } from './BuildWizardVisuals';

const label = 'Linguagem ou tipo de projeto';

function LanguageIcon({ profile }: { profile: ProfileId }) {
  return <img className="wizard-language-icon" src={import.meta.env.BASE_URL + 'image-brands/' + profile + '.svg'} alt="" />;
}

export function ProjectLanguageSelect({ value, onChange }: {
  value: ProfileId; onChange: (profile: ProfileId) => void;
}) {
  const rich = CSS.supports('appearance', 'base-select');
  return <WizardField label={label} icon={<LanguageIcon profile={value}/>}>
    <select className="wizard-language-select" data-rich={rich} aria-label={label} value={value}
      onChange={e => onChange(e.target.value as ProfileId)}>
      {rich && <button type="button"><LanguageIcon profile={value}/><span>{profiles[value].label}</span></button>}
      {Object.entries(profiles).map(([id, profile]) =>
        <option key={id} value={id}>
          {rich ? <><LanguageIcon profile={id as ProfileId}/><span>{profile.label}</span></> : profile.label}
        </option>)}
    </select>
  </WizardField>;
}
