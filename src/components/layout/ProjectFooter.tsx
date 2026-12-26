import { Icon } from '../ui/icons';
import type { Project } from '../../domain/model';
import type { Issue } from '../../domain/validation';

export function ProjectFooter({
  project,
  issues,
  openFile,
  check,
}: {
  project: Project;
  issues: Issue[];
  openFile: (name: string) => void;
  check: () => void;
}) {
  return (
    <footer className="footer">
      <div>
        <button onClick={() => openFile('compose.yaml')}>
          <Icon name="file" size={17} />
          compose.yaml
        </button>
        <button onClick={() => openFile('.env.example')}>
          <Icon name="file" size={17} />
          .env.example <Icon name="chevron" size={13} />
        </button>
      </div>
      <span>
        {project.services.length} serviços <i>·</i> {project.links.length} conexões
      </span>
      <button className={issues.length ? 'status warn' : 'status'} onClick={check}>
        <span>
          <Icon name={issues.length ? 'clock' : 'check'} size={16} />
        </span>
        {issues.length ? issues.length + (issues.length === 1 ? ' observação' : ' observações') : 'Sem pendências'}
      </button>
    </footer>
  );
}
