import { parse, stringify } from 'yaml';

export function composeSnippet(
  files: Record<string, string>,
  name: string | undefined,
  dependenciesOnly = false,
) {
  if (!name || !files['compose.yaml']) return '';
  const contents = parse(files['compose.yaml']);
  const value = contents.services?.[name];
  return value
    ? dependenciesOnly && !value.depends_on
      ? ''
      : stringify({
          services: { [name]: dependenciesOnly ? { depends_on: value.depends_on } : value },
        })
    : '';
}
