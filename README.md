# Malhiva

**Modele sua infraestrutura. Gere o YAML.**

Editor visual gratuito e de código aberto para criar ambientes Docker Compose. Arraste serviços, configure dependências e gere arquivos de infraestrutura sem precisar começar pelo YAML. Ideal para aprender Docker, documentar uma arquitetura e preparar ambientes locais ou para uma VPS.

[Experimentar na web](https://malhiva.com.br/editor/) · [Página oficial](https://malhiva.com.br/) · [Downloads Windows e Linux](https://github.com/cosmemilton/malhiva/releases) · [Licença MIT](LICENSE)

![Editor visual Malhiva em tema claro, com proxy, API, tarefa pontual, worker e PostgreSQL](docs/imagens/editor-claro.png)

## O que você pode fazer

- Montar APIs, frontends, workers, tarefas pontuais e agendadas, bancos, caches, filas, proxies e contêineres genéricos.
- Configurar portas, imagens, comandos, réplicas, healthchecks, redes, variáveis, referências a segredos, volumes, arquivos, scripts de inicialização do PostgreSQL e painel web do RabbitMQ. Os bancos e o Redis com volume persistente já saem com até 30 segundos para encerrar, antes de o Docker forçar a parada.
- Modelar conexões de uso, roteamento e ordem de inicialização; escolher o lado dos conectores e ajustar o traçado sem alterar a configuração gerada. O caminho automático evita cartões e separa as conexões quando há espaço disponível. Quem se liga a um PostgreSQL, MySQL ou Firebird já recebe a senha do banco, e quem se liga a uma tarefa pontual já espera que ela conclua.
- Preparar código local com um assistente de Dockerfile, reutilizar builds, usar um Dockerfile existente, escolher uma imagem pronta ou personalizar a receita.
- Validar o projeto, consultar a prévia dos arquivos, salvar `.malhiva` para retomar depois e exportar um ZIP com a estrutura gerada.
- Usar o mesmo editor na web ou no aplicativo Electron para Windows e Linux, nos temas claro e escuro.

**RabbitMQ existente:** novos cartões definem um hostname estável para preservar a identidade do nó ao recriar o contêiner. Projetos antigos não recebem um novo hostname automaticamente. Se já houver filas persistidas, confira o hostname real do contêiner em execução e preencha o campo Nome do nó RabbitMQ com esse mesmo valor antes de recriar; não exclua o volume.

**Redis existente:** ao trocar o `compose.yaml`, o Docker recria o contêiner e ainda para o antigo com o limite anterior. Se esse Redis já guarda dados no volume, rode `docker compose stop -t 30` antes da troca.

## Catálogo de imagens e versões

Escolha uma imagem em dois passos: tecnologia e versão. O catálogo local inclui runtimes, bancos, caches, filas, proxies e sistemas base; também é possível informar uma imagem de outro registro com tag ou digest. O Malhiva não baixa a imagem nem autentica no registro.

![Catálogo visual de imagens Docker, incluindo diversas linguagens, bancos e infraestrutura](docs/imagens/catalogo-imagens.png)

![Seleção da versão de uma imagem Python](docs/imagens/versoes-imagem.png)

## Assistente de contêiner

Para quem tem o código-fonte, o assistente cria a receita de build conforme a linguagem/framework. Há perfis para Python, Node.js/TypeScript, frontend estático, PHP, Java, .NET, Go, Ruby, Rust e Kotlin. Em PHP, Python, Ruby e Rust, marque no cartão os drivers de banco que o aplicativo usa. São pontos de partida: ajuste o contexto, imagem base, dependências, comandos e artefatos para a sua aplicação.

![Assistente de contêiner configurando uma aplicação Python Flask](docs/imagens/assistente-dockerfile.png)

![Seletor de linguagem com ícones no tema claro](docs/imagens/assistente-linguagens-claro.png)

![Seletor de linguagem com ícones no tema escuro](docs/imagens/assistente-linguagens-escuro.png)

**Personalizado:** monte o Dockerfile com campos ou edite as instruções diretamente. Você não fica limitado aos perfis disponíveis. Para aplicações Windows de console, use o modo Wine, com as respectivas limitações.

![Assistente com Dockerfile personalizado e editável](docs/imagens/dockerfile-personalizado.png)

Veja o [guia completo do assistente](docs/ASSISTENTE-DOCKERFILE.md) e o [guia Wine](docs/WINE.md).

## Primeiros passos

1. Abra o [editor web](https://malhiva.com.br/editor/). A Loja Demo já inclui Caddy, API de demonstração, PostgreSQL, migração e worker.
2. Adicione os blocos; selecione os cartões e conecte os pontos destacados. Também pode usar o botão de conexão no painel de propriedades.
3. Ajuste as propriedades de cada serviço. Por exemplo, uma API pode aguardar uma migração concluída e um banco saudável. Conexões são instruções de modelagem, não regras de firewall.
4. Clique em **Validar**. Em **Projeto → Exportar**, baixe o ZIP do projeto. Extraia-o, siga `LEIA-ME-MALHIVA.txt` e coloque o código e arquivos locais nos caminhos indicados. Se necessário, copie `.env.example` para `.env` e preencha as variáveis com valores próprios.
5. No terminal, na pasta do `compose.yaml`, com Docker e Compose instalados:

```sh
docker compose config -q
docker compose up -d --build
```

A Loja Demo usa `http://127.0.0.1:8080`. O ZIP contém os arquivos gerados e os caminhos de entrada esperados, mas não coleta código, executáveis, DLLs, SQLs externos ou segredos da máquina. Use um ambiente de teste antes de implantar.

## Editor e projetos

**Projeto → Salvar projeto** grava um arquivo `.malhiva` editável, diferente do ZIP de exportação. Use **Novo projeto** e **Abrir projeto** para alternar entre trabalhos. O rascunho atual é salvo automaticamente no navegador. Arquivos legados `.infracanvas` continuam compatíveis.

No inspetor de propriedades, recolha ou expanda cada grupo de configuração individualmente ou use os botões para abrir/fechar todos. O filtro encontra os grupos por assunto. Selecione uma conexão para arrastar os pequenos quadrados do traçado horizontal/vertical; o desenho fica salvo no projeto, sem mudar o Compose. Em **Opções da conexão**, restaure o traçado automático quando desejar. **Projeto → Reabrir exemplo** abre uma demonstração independente, sem manter o arquivo desktop anterior como destino de salvamento.

Em **Projeto → Editor Docker**, monte arquivos Compose adicionais com campos, listas e mapas e escreva Dockerfiles por instruções, incluindo `.dockerignore`. Essa área é separada do canvas. Preserve os arquivos editáveis antes de exportar.

| Atalho | Ação |
| --- | --- |
| `V` | Selecionar |
| `H` | Mover tela |
| Espaço + arraste | Mover tela temporariamente |
| Setas com cartão em foco | Ajustar posição |
| `Ctrl/Cmd+Z` | Desfazer |
| `Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+O` (desktop) | Salvar, Salvar como, Abrir |

![Mesmo projeto no tema escuro](docs/imagens/editor-escuro.png)

## Instalar e desenvolver

O aplicativo desktop é distribuído para Windows x64 (NSIS) e Linux x64 (AppImage e DEB) pela página de [releases](https://github.com/cosmemilton/malhiva/releases). O EXE não tem assinatura Authenticode na ausência de certificado; confira o SHA-256 publicado. Em sistemas Linux com restrições de sandbox/AppArmor, prefira o DEB. Não há atualização automática nesta versão.

Para desenvolver, use Git e Node.js 24 (com npm):

```sh
git clone https://github.com/cosmemilton/malhiva.git
cd malhiva
npm ci
npm run dev
```

O Vite informa o endereço local. Os demais comandos são:

```sh
npm test                 # testes de domínio e arquitetura
npm run test:ui          # testes da interface com Microsoft Edge
npm run build            # TypeScript + build web
npm run desktop          # executar o editor Electron
npm run build:desktop    # gerar o renderer Electron
npm run test:desktop     # smoke test Electron após build:desktop
npm run package:win      # instalador no Windows
npm run package:linux    # AppImage/DEB no Linux
```

O CI gera os instaladores e checksums; consulte [Actions](https://github.com/cosmemilton/malhiva/actions) e [Releases](https://github.com/cosmemilton/malhiva/releases).

## Organização do código

TypeScript, React, React Flow, Vite e Electron. As regras de infraestrutura não dependem da interface.

```text
src/
  app/                 entrada e composição global
  pages/               composição das telas (sem primitivos JSX)
  components/          interface organizada por responsabilidade
  features/editor/     estado, ações, atalhos e histórico
  domain/              modelo, validação, catálogos e geração de arquivos
  lib/                 adaptação a browser/desktop e downloads
  styles/              estilos compartilhados
  main.tsx             entrada Vite
desktop/               processo principal e IPC do Electron
site/                  página institucional estática
docs/                  documentação e imagens
tests/                 testes unitários e de arquitetura
e2e/                   testes Playwright
.github/workflows/     automação CI/CD
```

Veja [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) e os testes de arquitetura para manter o Clean Code e a separação de responsabilidades.

## Documentação

- [Assistente de Dockerfile](docs/ASSISTENTE-DOCKERFILE.md)
- [Proxy e HTTPS com Caddy/Nginx](docs/PROXIES.md)
- [Executáveis Windows com Wine](docs/WINE.md)
- [Publicação da versão web](docs/PUBLICACAO-WEB.md)

## Limites e próximos passos

O Malhiva é um editor local, não um orquestrador. Não executa Docker, não conecta ao servidor ou cluster, não implanta aplicações e não verifica DNS, TLS ou conectividade real. O Docker Compose é suportado; Kubernetes fica indicado como **Em breve**. A importação geral de YAML e a operação de firewall não estão disponíveis. Os presets não são homologação de todas as versões ou aplicações: valide os arquivos com o Docker Compose instalado no seu ambiente.

Os scripts de inicialização PostgreSQL são montados em `/docker-entrypoint-initdb.d` em ordem automática e executados pela imagem oficial em um banco novo. Volumes existentes exigem migração explícita. Para tarefas agendadas, o container precisa estar rodando; não há garantia de recuperar disparos perdidos. Nunca inclua credenciais, arquivos de clientes ou chaves no projeto compartilhado.

## Licença

O código original do Malhiva é distribuído sob a [licença MIT](LICENSE): gratuito, livre para uso, estudo, modificação e redistribuição, inclusive comercial, preservando os avisos de licença e autoria. Dependências, ícones e marcas mantêm suas respectivas licenças; veja [THIRD_PARTY.md](THIRD_PARTY.md).
