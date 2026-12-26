# Contribuindo com o Malhiva

Obrigado por ajudar a tornar o Docker mais acessível! Abra uma issue para relatar um problema ou sugerir uma melhoria. Para mudanças, trabalhe em uma branch, faça alterações pequenas e abra um pull request para `main`.

## Desenvolvimento

- Node.js 24, `npm ci`, `npm run dev`.
- Mantenha as páginas como composição de componentes, sem HTML primitivo nelas. A lógica de geração, validação e modelos pertence ao domínio e não deve importar React nem APIs do navegador.
- Preserve formatos `.malhiva` e `.infracanvas`, atalhos, estados e nomes acessíveis. Novas opções do gerador precisam de validação e testes para o YAML produzido.
- Use exemplos fictícios e valores de referência; nunca comite credenciais, dumps, chaves, diretórios de build ou projetos privados.
- Rode `npm test` e `npm run build`. Alterações visuais: `npm run test:ui` (Edge), e confira claro/escuro e tamanhos de janela. Alterações desktop: `npm run build:desktop` e `npm run test:desktop`.
- Use linguagem simples nos rótulos de interface e mantenha a documentação atualizada. O editor não deve executar comandos de infraestrutura nem enviar arquivos locais ao servidor.

As contribuições ao código original são licenciadas sob MIT. Ao adicionar um recurso de terceiros, documente a origem, a licença e os avisos aplicáveis. Veja [AGENTS.md](AGENTS.md) e [THIRD_PARTY.md](THIRD_PARTY.md).
