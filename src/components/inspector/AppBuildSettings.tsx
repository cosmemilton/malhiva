import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  activeBuild, buildError, canPrepare, commandExample, defaultIgnore, defaults, detectFolder, drivers, emptyBuild, profiles, renderRecipe,
  sharedWorkerCommand, withDrivers, type AppBuild, type Recipe,
} from '../../domain/appBuild';
import type { Project, Service } from '../../domain/model';
import { Icon } from '../ui/icons';
import { DockerfilePreview, WizardAccordion, WizardField, WizardNotice, WizardStart, WizardSteps } from './BuildWizardVisuals';
import { presets } from '../../domain/model';
import { ProjectLanguageSelect } from './ProjectLanguageSelect';
import '../../styles/app-build.css';

type Props = { service: Service; project: Project; edit: (update: Partial<Service>) => void };
type Choice = 'image' | AppBuild['source'];
const choiceIcons:Record<Choice,string>={guided:'codeFolder',existing:'codefile',image:'stack',custom:'sliders',shared:'link'};
const choices: { id: Choice; title: string; detail: string }[] = [
  { id:'guided', title:'Só tenho o código', detail:'Escolha a linguagem e prepare um Dockerfile.' },
  { id:'existing', title:'Já tenho um Dockerfile', detail:'Use o Dockerfile do seu projeto, sem copiá-lo para o Malhiva.' },
  { id:'image', title:'Já tenho uma imagem', detail:'Use uma imagem do Docker local ou de um registro.' },
  { id:'custom', title:'Personalizado', detail:'Monte e edite seu próprio Dockerfile.' },
  { id:'shared', title:'Reutilizar o build de outro cartão', detail:'Use o mesmo código e mude só o comando deste serviço.' },
];
const entryLabel = ({profile,variant}: Recipe) => profile==='python' && /FastAPI|Django/.test(variant)
  ? 'Módulo da aplicação' : profile==='dotnet' ? 'Arquivo .csproj' : profile==='go' ? 'Pacote Go (pasta)'
    : profile==='rust' ? 'Nome do binário Cargo' : 'Arquivo que inicia a aplicação';
const outputLabel = ({profile}: Recipe) => profile==='static'?'Pasta dos arquivos prontos':profile==='dotnet'?'DLL publicada':'Caminho do JAR gerado';

// The list follows the language until someone edits it. Lists saved with the project stay as they are.
const editedIgnore = (plan?: AppBuild) => plan?.source==='custom' ||
  (plan?.source==='guided' && plan.ignore!==(plan.recipe && defaultIgnore(plan.recipe.profile))) ? plan.ignore : undefined;

function RecipeFields({recipe, update, worker, contextField}: {recipe:Recipe; update:(r:Recipe)=>void; worker:boolean;contextField:ReactNode}) {
  const r=recipe;
  const set=(key:keyof Recipe,value:string|number)=>update({...r,[key]:value});
  return <>
    <div className="wizard-fields">
      <ProjectLanguageSelect value={r.profile} onChange={profile=>update(defaults(profile,undefined,worker))}/>
      <WizardField label="Framework" icon={r.profile==='python'?'flask':'stack'}><select value={r.variant} onChange={e=>update(defaults(r.profile,e.target.value,worker))}>
        {profiles[r.profile].variants.map(v=><option key={v}>{v}</option>)}
      </select></WizardField>
      {contextField}
      {r.builder && <WizardField label="Imagem base" icon="docker" help="A tag informa a versão usada no build."><input value={r.builder} onChange={e=>set('builder',e.target.value)} /></WizardField>}
      {['static','php','java','dotnet','go','rust','kotlin'].includes(r.profile) &&
        <WizardField label="Imagem de execução" icon="docker"><input value={r.runtime} onChange={e=>set('runtime',e.target.value)} /></WizardField>}
      {['python','dotnet','go','rust'].includes(r.profile) &&
        <WizardField label={entryLabel(r)} icon="codefile"><input value={r.entry} onChange={e=>update({...r,entry:e.target.value,
          ...(r.profile==='rust' ? {build:'cargo build --locked --release --bin '+e.target.value} : {})})} /></WizardField>}
      {['static','java','kotlin','dotnet'].includes(r.profile) &&
        <WizardField label={outputLabel(r)} icon="folder"><input value={r.output} onChange={e=>set('output',e.target.value)} /></WizardField>}
      {!worker && r.profile!=='static' && r.profile!=='php' &&
        <WizardField label="Porta na aplicação" icon="network"><input type="number" min="0" max="65535" value={r.port} onChange={e=>set('port',Number(e.target.value))} /></WizardField>}
    </div>
    <WizardAccordion label="Dependências e comandos" icon="terminal">
      <p className="build-hint">{profiles[r.profile].hint}. {r.profile==='python'?'Confirme a escuta em 0.0.0.0 e a porta. Para FastAPI ou Django, inclua Uvicorn ou Gunicorn nas dependências.':''}</p>
      <label>Instalar dependências<input value={r.install} onChange={e=>set('install',e.target.value)} /></label>
      <label>Comando de build<input value={r.build} onChange={e=>set('build',e.target.value)} /></label>
      <label>Comando de início (opcional)<input value={r.start} onChange={e=>set('start',e.target.value)} /></label>
    </WizardAccordion>
    {drivers[r.profile] && <p className="build-hint">Os drivers de banco são marcados no cartão, em Drivers.</p>}
    {r.profile==='php' && <p className="build-hint">FPM usa FastCGI. Para servir HTTP diretamente, escolha Apache. Se o projeto pedir outras extensões PHP, personalize o Dockerfile. Se usa Vite, rode <code>npm run build</code> antes de subir.</p>}
    {r.profile==='static' && <p className="build-hint">O perfil estático usa a porta 80. Use Nginx ou Caddy. Next.js com servidor pertence ao perfil Node.js.</p>}
  </>;
}

function CustomStarter({ apply }: { apply:(dockerfile:string)=>void }) {
  const [base,setBase]=useState('debian:bookworm-slim');
  const [folder,setFolder]=useState('/app');
  const [source,setSource]=useState('.');
  const [install,setInstall]=useState('');
  const [build,setBuild]=useState('');
  const [start,setStart]=useState('');
  const [error,setError]=useState('');
  function create() {
    if (!/^[\w][\w.:/@-]*$/.test(base) || !/^\/[\w/.-]+$/.test(folder) || !source.trim() ||
        [source,install,build,start].some(value => /[\n\r\0]/.test(value))) {
      setError('Confira a imagem, a pasta de trabalho e os comandos de uma linha.');
      return;
    }
    setError('');
    apply(['FROM '+base,'WORKDIR '+folder,'COPY '+JSON.stringify([source,'.']),
      install?'RUN '+install:'', build?'RUN '+build:'',start?'CMD '+JSON.stringify(['sh','-c','exec '+start]):''].filter(Boolean).join('\n')+'\n');
  }
  return <details className="build-advanced"><summary>Montar um Dockerfile com campos</summary>
    <label>Imagem base<input value={base} onChange={e=>setBase(e.target.value)} /></label>
    <label>Pasta de trabalho interna<input value={folder} onChange={e=>setFolder(e.target.value)} /></label>
    <label>Arquivos ou pasta para copiar<input value={source} onChange={e=>setSource(e.target.value)} /></label>
    <label>Instalar dependências<input value={install} onChange={e=>setInstall(e.target.value)} /></label>
    <label>Comando de build<input value={build} onChange={e=>setBuild(e.target.value)} /></label>
    <label>Comando de início<input value={start} onChange={e=>setStart(e.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={create}>Preencher editor</button>
  </details>;
}

function BuildWizard({ service, project, edit, close }: Props & {close:()=>void}) {
  const saved=activeBuild(service);
  const dialog=useRef<HTMLDialogElement>(null);
  const folderInput=useRef<HTMLInputElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const worker=service.kind==='worker';
  const [choice,setChoice]=useState<Choice>(saved?.source ?? (service.mode==='build' || service.image===presets[service.kind].image ? 'guided':'image'));
  const [step,setStep]=useState(0);
  const [context,setContext]=useState(service.context || '.');
  const [filename,setFilename]=useState(saved?.dockerfile || 'Dockerfile');
  const [sourceId,setSourceId]=useState(saved?.serviceId || '');
  const [recipe,changeRecipe]=useState<Recipe>(saved?.recipe ?? defaults(service.kind==='frontend'?'static':service.mode==='build'&&!saved?'node':'python',undefined,worker));
  // Drivers are chosen on the card, so changing the recipe here keeps them.
  const setRecipe=(next:Recipe)=>changeRecipe(withDrivers(next,saved?.recipe?.drivers));
  const [raw,setRaw]=useState(saved?.content || '');
  const [ownIgnore,setOwnIgnore]=useState(editedIgnore(saved));
  const ignore=ownIgnore ?? defaultIgnore(recipe.profile);
  const [workerCommand,setWorkerCommand]=useState(service.command || '');
  const [workerEntry,setWorkerEntry]=useState('');

  const [picked,setPicked]=useState('');
  const [customPort,setCustomPort]=useState(service.port);
  const [error,setError]=useState('');
  const candidates=project.services.filter(s=>s.id!==service.id && activeBuild(s) && s.appBuild?.source!=='shared');
  const sharedProfile=candidates.find(s=>s.id===sourceId)?.appBuild?.recipe?.profile;
  const hasWorkerEntry=worker && (sharedProfile==='python' || sharedProfile==='node');
  useEffect(()=>{dialog.current?.showModal();},[]);
  let preview='',recipeError='';
  if (choice==='guided') {
    try { preview=renderRecipe(recipe); }
    catch (e) {recipeError=(e as Error).message;}
  }
  if (choice==='custom') preview=raw;
  function folderSelected(e:ChangeEvent<HTMLInputElement>) {
    const paths=Array.from(e.target.files ?? []).map(file=>file.webkitRelativePath || file.name);
    if (!paths.length) return;
    const folder=paths[0].includes('/')?paths[0].split('/')[0]:'';
    setPicked(folder);
    const hints=detectFolder(paths.map(p=>folder?p.slice(folder.length+1):p));
    if (hints.profile) {
      const next=defaults(hints.profile,hints.variant,worker);
      if (hints.entry==='.' && next.profile==='static') next.output='.';
      else if (hints.entry) next.entry=hints.entry;
      if (hints.lock && ['static','node'].includes(next.profile)) {
        next.install=hints.lock;
        const runner=hints.lock.includes('pnpm')?'pnpm':hints.lock.includes('yarn')?'yarn':'npm';
        next.build=next.build.replace(/^npm /,runner+' ');
        if (runner!=='npm') next.start=next.start.replace(/^npm start( --)?/,runner+' run start');
      }
      setRecipe(next);
    }
    if (hints.dockerfile) setFilename(hints.dockerfile);
  }
  function save() {
    if (recipeError) return setError(recipeError);
    if (choice==='image') {
      edit({mode:'image',appBuild:undefined});
      close();
      return;
    }
    const appBuild:AppBuild={...emptyBuild,source:choice,dockerfile:filename.trim().replace(/\\/g,'/'),
      content:preview,ignore,serviceId:sourceId,...(choice==='guided'?{recipe}:{})};
    const settings:Partial<Service>={mode:'build',context:context.trim().replace(/\\/g,'/'),appBuild};
    if (choice==='guided') {
      settings.port=worker?0:recipe.port;
      settings.publicPort=settings.port ? service.publicPort : 0;
      settings.command='';
    }
    if (choice==='custom' && !worker) {
      if (!Number.isInteger(customPort) || customPort<0 || customPort>65535) return setError('Informe uma porta de 0 a 65535.');
      settings.port=customPort;
      settings.publicPort=customPort?service.publicPort:0;
    }
    if (choice==='custom' || choice==='existing') settings.command='';
    if (choice==='shared') {
      try {
        settings.command=workerCommand.trim() || (hasWorkerEntry && workerEntry.trim()?sharedWorkerCommand(sharedProfile,workerEntry):'');
      } catch(e) {return setError((e as Error).message);}
    }
    const problem=buildError(project,{...service,...settings});
    if (problem) return setError(problem);
    edit(settings);
    close();
  }
  const contextField=<WizardField label="Pasta do código" icon="folder" help="O caminho é relativo ao arquivo Compose. Use . para a pasta ao lado do Compose.">
    <input aria-label="Pasta do código (relativa ao Compose)" value={context} onChange={e=>setContext(e.target.value)} placeholder="./app" />
  </WizardField>;
  function go(index:number) {
    setStep(index);setError('');
    body.current?.scrollTo(0,0);
  }
  return <dialog ref={dialog} className="build-dialog" aria-label="Preparar meu código" onCancel={e=>{e.preventDefault();close();}}>
    <header className="wizard-hero">
      <div><small>Assistente de container</small><h2>Preparar meu código</h2></div>
      <img src={import.meta.env.BASE_URL+'wizard-container.svg'} alt="" />
      <button type="button" aria-label="Fechar assistente" title="Fechar" onClick={close}><Icon name="close" size={23}/></button>
    </header>
    <WizardSteps step={step}/>
    <div className="build-body" ref={body}>
      {step===0 && <><h3>O que você tem hoje?</h3><div className="build-choices">
        {choices.filter(c=>c.id!=='shared'||candidates.length>0).map(c=><button key={c.id} type="button" data-origin={c.id}
          aria-pressed={choice===c.id} onClick={()=>{setChoice(c.id);setError('');if(c.id==='custom'&&preview) setRaw(preview);}}>
          <span className="wizard-badge" aria-hidden="true"><Icon name={choiceIcons[c.id]} size={32}/></span>
          <span className="wizard-choice-text"><strong>{c.title}</strong><span>{c.detail}</span></span>
          <span className="wizard-choice-mark" aria-hidden="true">{choice===c.id && <Icon name="check" size={17}/>}</span>
        </button>)}
      </div></>}
      {step===1 && <>
        {choice==='image' && <WizardNotice title="Imagem pronta">{service.kind==='migrate'
          ? 'Informe no cartão a imagem e, na aba Avançado, o comando que esta tarefa executa.'
          : 'Informe a imagem no cartão. Com o comando vazio, o Docker usa o comando padrão dessa imagem.'}</WizardNotice>}
        {choice==='shared' ? <div className="wizard-fields">
          <WizardField label="Cartão com o build" icon="link"><select value={sourceId} onChange={e=>setSourceId(e.target.value)}>
            <option value="">Escolha um cartão</option>
            {candidates.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
          </select></WizardField>
          {hasWorkerEntry && <WizardField label="Arquivo que inicia o Worker" icon="codefile"><input value={workerEntry}
              onChange={e=>setWorkerEntry(e.target.value)} placeholder={sharedProfile==='python'?'pythonping/worker.py':'dist/worker.js'} /></WizardField>}
          <WizardField label="Comando deste contêiner" icon="terminal" help={hasWorkerEntry?'Opcional se informou um arquivo.':undefined}><input value={workerCommand}
            onChange={e=>setWorkerCommand(e.target.value)} placeholder={commandExample(sharedProfile,service.kind==='migrate')} /></WizardField>
        </div> : choice!=='image' && <>
          {choice!=='custom' && <div className="wizard-folder">
            <span className="wizard-badge" aria-hidden="true"><Icon name="folderSearch" size={33}/></span>
            <div><strong>Inspecionar pasta local <small>(opcional)</small></strong>
              <p>{picked?('Pasta selecionada: '+picked+'. '):''}Só os nomes são lidos. Nenhum arquivo é enviado.</p>
            </div>
            <input ref={folderInput} type="file" aria-label="Inspecionar pasta local" hidden {...{webkitdirectory:'',directory:''}} onChange={folderSelected} />
            <button type="button" className="wizard-secondary" onClick={()=>folderInput.current?.click()}>Escolher pasta</button>
          </div>}
          {choice==='existing' && <div className="wizard-fields">{contextField}
            <WizardField label="Dockerfile (relativo à pasta do código)" icon="codefile"><input value={filename} onChange={e=>setFilename(e.target.value)} /></WizardField>
          </div>}
          {choice==='guided' && <RecipeFields recipe={recipe} update={setRecipe} worker={worker} contextField={contextField}/>}
          {choice==='custom' && <>
            <div className="wizard-fields">{contextField}{!worker && <WizardField label="Porta na aplicação" icon="network">
              <input type="number" min="0" max="65535" value={customPort} onChange={e=>setCustomPort(Number(e.target.value))} />
            </WizardField>}</div>
            <CustomStarter apply={setRaw} />
            <label>Dockerfile editável<textarea value={raw} onChange={e=>setRaw(e.target.value)} rows={9} /></label>
          </>}
          {(choice==='custom'||choice==='guided') && <WizardAccordion label="Arquivos ignorados no build" icon="fileOff">
            <label>Lista .dockerignore<textarea value={ignore} onChange={e=>setOwnIgnore(e.target.value)} rows={8} /></label>
          </WizardAccordion>}
        </>}
      </>}
      {step===2 && <>
        {recipeError && <p role="alert" className="build-error">{recipeError}</p>}
        {preview && <DockerfilePreview value={preview} customize={choice==='guided'?()=>{
          setRaw(preview);setCustomPort(worker?0:recipe.port);setChoice('custom');go(1);
        }:undefined}/>}
        {(choice==='guided'||choice==='custom') && <WizardNotice title="O ZIP inclui o Dockerfile e o .dockerignore.">
          O código fica fora do ZIP. Coloque-o {context==='.'?'na pasta do Compose':<>em <code>{context}</code>, relativo ao Compose</>}.
        </WizardNotice>}
        {choice==='image' && <WizardNotice title="Imagem pronta">O Compose vai usar a imagem indicada no cartão.</WizardNotice>}
        {choice==='existing' && <WizardNotice title="Seu Dockerfile será usado diretamente.">Coloque o código e o Dockerfile em <code>{context}</code>, relativo ao Compose.</WizardNotice>}
        {choice==='shared' && <WizardNotice title="Este cartão reutiliza um build.">O Compose usa o Dockerfile de <strong>{candidates.find(s=>s.id===sourceId)?.name || 'outro cartão'}</strong>.</WizardNotice>}
        <WizardStart build={choice!=='image'}/>
      </>}
      {error && <p className="build-error" role="alert">{error}</p>}
    </div>
    <footer><button className="wizard-secondary" type="button" onClick={()=>step===0?close():go(step-1)}>
      {step>0 && <span className="wizard-back"><Icon name="route" size={19}/></span>}{step===0?'Cancelar':'Voltar'}</button>
      <button className="primary" type="button" onClick={()=>step===2?save():go(step+1)}>
        {step===2 && <Icon name="check" size={19}/>} {step===2?'Aplicar ao cartão':'Continuar'} {step!==2 && <Icon name="route" size={19}/>}
      </button>
    </footer>
  </dialog>;
}

export function AppBuildSettings(props:Props) {
  const trigger=useRef<HTMLButtonElement>(null);
  const [openedFor,setOpenedFor]=useState<string|null>(null);
  const open=openedFor===props.service.id;
  if (!canPrepare(props.service.kind)) {
    if (props.service.kind === 'wine' || props.service.kind === 'scheduled') return null;
    return (
      <label>
        Origem
        <select value={props.service.mode}
          onChange={(e) => props.edit({ mode: e.target.value as Service['mode'] })}>
          <option value="image">Imagem pronta</option>
          <option value="build">Código local (Node.js)</option>
        </select>
      </label>
    );
  }
  const plan=activeBuild(props.service);
  const text=plan?.source==='guided'&&plan.recipe?profiles[plan.recipe.profile].label+'/'+plan.recipe.variant:
    plan?.source==='existing'?'Dockerfile do projeto':plan?.source==='custom'?'Dockerfile personalizado':
    plan?.source==='shared'?'Build reutilizado':null;
  const origin=text || (props.service.mode==='build'?'Código local (Node.js)':'Imagem pronta');
  return <section className="app-build">
    <button ref={trigger} className="app-build-trigger" type="button" aria-haspopup="dialog" aria-expanded={open}
      aria-label="Configurar origem do contêiner" onClick={()=>setOpenedFor(props.service.id)}>
      <Icon name={props.service.mode==='build'?'codefile':'stack'} size={17}/>
      <span><span>Origem</span><strong>{origin}</strong></span>
      <Icon name="pencil" size={16}/>
    </button>
    {open && <BuildWizard {...props} close={()=>{setOpenedFor(null);requestAnimationFrame(()=>trigger.current?.focus());}} />}
  </section>;
}
