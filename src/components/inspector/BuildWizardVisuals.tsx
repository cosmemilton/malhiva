import { useState, type ReactNode } from 'react';
import { Icon } from '../ui/icons';

export function WizardField({ label, icon, help, children }: {
  label:string; icon:string|ReactNode; help?:string; children:ReactNode;
}) {
  return <label className="wizard-field">
    <span className="wizard-field-title">{label}{help && <span className="wizard-field-help" title={help} aria-hidden="true">?</span>}</span>
    <span className="wizard-input">
      <span className="wizard-input-icon" aria-hidden="true">{typeof icon==='string'?<Icon name={icon} size={19}/>:icon}</span>
      {children}
    </span>
  </label>;
}

export function WizardAccordion({ label,icon,children }: {label:string;icon:string;children:ReactNode}) {
  return <details className="build-advanced">
    <summary><Icon name={icon} size={23}/><span>{label}</span><Icon name="chevron" size={19}/></summary>
    <div>{children}</div>
  </details>;
}

export function WizardSteps({step}:{step:number}) {
  return <ol className="build-steps" aria-label="Etapas">
    {['Origem','Configuração','Revisão'].map((label,index)=>
      <li key={label} aria-current={step===index?'step':undefined} data-complete={index<step}>
        <span aria-hidden="true" className="wizard-step-number">{index<step?<Icon name="check" size={18}/>:index+1}</span>
        <span>{label}</span>
      </li>)}
  </ol>;
}

export function CopyAction({value, label, iconOnly=false}: {value:string;label:string;iconOnly?:boolean}) {
  const [state,setState]=useState<'idle'|'done'|'error'>('idle');
  return <button type="button" className="wizard-copy" aria-label={state==='done'?'Copiado: '+label:label}
    title={state==='done'?'Copiado':state==='error'?'Cópia indisponível. Selecione o texto e copie.':label} onClick={async()=>{
      try { await navigator.clipboard.writeText(value);setState('done'); }
      catch {setState('error');}
    }}>
    <Icon name={state==='done'?'check':'copy'} size={20}/>
    {!iconOnly && <span>{state==='done'?'Copiado':state==='error'?'Copie manualmente':'Copiar'}</span>}
    <span className="wizard-sr" role="status">{state==='done'?'Copiado.':state==='error'?'Não foi possível copiar automaticamente. Selecione o texto e copie.':''}</span>
  </button>;
}
const tokenPattern = /("(?:[^"\\]|\\.)*"|'[^']*'|\b\d+\b)/g;
function highlight(line:string) {
  if (line.trimStart().startsWith('#')) return <span className="wizard-token-comment">{line}</span>;
  const instruction=/^(\s*)([A-Z]+)(?=\s)/.exec(line);
  const rest=instruction?line.slice(instruction[0].length):line;
  return <>{instruction?.[1]}{instruction && <span className="wizard-token-instruction">{instruction[2]}</span>}
    {rest.split(tokenPattern).map((part,i)=>i%2?<span key={i} className={/^\d/.test(part)?'wizard-token-number':'wizard-token-string'}>{part}</span>:part)}</>;
}

export function DockerfilePreview({value,customize}: {value:string;customize?:()=>void}) {
  return <>
    <div className="wizard-preview-heading">
      <h3>Prévia do Dockerfile</h3>
      {customize && <button type="button" className="wizard-secondary" aria-label="Personalizar este Dockerfile" onClick={customize}><Icon name="pencil" size={19}/>Personalizar</button>}
    </div>
    <div className="wizard-code">
      <div className="wizard-code-toolbar"><span><Icon name="docker" size={24}/>Dockerfile</span><CopyAction value={value} label="Copiar Dockerfile"/></div>
      <pre tabIndex={0} aria-label="Conteúdo do Dockerfile">
        <code>{value.trimEnd().split('\n').map((line,index)=><span key={index} className="wizard-code-line">
          <span className="wizard-line-number" aria-hidden="true">{index+1}</span>{highlight(line)}{'\n'}
        </span>)}</code>
      </pre>
    </div>
  </>;
}

export function WizardNotice({title,children}: {title:string;children:ReactNode}) {
  return <div className="wizard-notice"><span className="wizard-notice-icon"><Icon name="info" size={22}/></span>
    <div><strong>{title}</strong><p>{children}</p></div>
  </div>;
}

export function WizardStart({build}: {build:boolean}) {
  const command='docker compose up -d'+(build?' --build':'');
  return <div className="wizard-start"><p>Para iniciar a aplicação, execute</p>
    <div><Icon name="migrate" size={20}/><code>{command}</code><CopyAction key={command} iconOnly value={command} label="Copiar comando Docker"/></div>
  </div>;
}
