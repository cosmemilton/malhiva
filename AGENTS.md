# Malhiva

## Organização da interface
- `src/app/`: entrada da aplicação, provedores e estilos globais.
- `src/pages/`: telas finais são composição de componentes e chamadas aos hooks. **Não use JSX primitivo nem componentes básicos na página final**: nada de `div`, `button`, `input`, `svg` ou controles brutos de bibliotecas. Use componentes com intenção clara vindos de `src/components/`.
- `src/components/`: componentes de interface agrupados por área do editor. Coloque primitivas reutilizáveis em `src/components/ui/`; mantenha os elementos HTML dentro dos componentes que os possuem.
- `src/features/editor/`: estado, histórico, atalhos, ações e integração com o diagrama. Não ponha JSX nesses hooks.
- `src/domain/`: regras, presets, validação, geração Compose, arquivos do projeto e catálogo. Não importe React nem acesse APIs do navegador para decidir regras do projeto.
- `src/styles/` e `public/`: estilos e recursos estáticos, respectivamente.

## Alterações
Preserve nomes acessíveis, formatos de projeto e a chave de rascunho do navegador ao refatorar. Rode `npm run build`, `npm test` e `npm run test:ui` antes de concluir. O teste de arquitetura bloqueia JSX nativo em `src/pages/`.

## Publicação e segurança
- Não coloque credenciais, caminhos de trabalho pessoais ou dados reais em exemplos. O pipeline web só publica os arquivos estáticos; a branch web-release é gerada, não editável manualmente.
- Preserve os limites entre o processo principal Electron, os adaptadores de arquivos e o renderer; mantenha o IPC restrito e valide caminhos/entradas.
- Ao adicionar dependências ou recursos de terceiros, atualize THIRD_PARTY.md e preserve as licenças.
