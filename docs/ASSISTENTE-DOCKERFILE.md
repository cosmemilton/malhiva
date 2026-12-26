# Assistente de Dockerfile

Selecione um cartão **API**, **Worker**, **Frontend** ou **Tarefa pontual** e clique na linha **Origem** para abrir **Preparar meu código**. O assistente tem três etapas: origem, configuração e revisão. Ele só gera arquivos; não executa Docker no navegador.

## Escolher a origem

- **Só tenho o código**: selecione a linguagem e o framework. Informe, conforme o projeto, o arquivo de início, comandos de dependências/build, artefato de saída e porta. A tag da imagem base é editável.
- **Já tenho um Dockerfile**: informe a pasta relativa ao Compose e o caminho do Dockerfile relativo a essa pasta. O arquivo continua sob seu controle e não vai no ZIP.
- **Já tenho uma imagem**: informe sua referência no cartão. Um comando vazio herda o comando da imagem, menos na **Tarefa pontual**, que sempre pede um comando.
- **Personalizado**: preencha os campos para montar uma base ou edite diretamente o Dockerfile. A prévia de qualquer perfil pode virar um Dockerfile editável sem remontar a receita.
- **Reutilizar o build**: escolha um cartão com Dockerfile próprio. O Worker ou a Tarefa pontual usa o mesmo Dockerfile e pode informar seu próprio comando, sem depender de a API estar no ar. O Compose atribui um nome de imagem por projeto e serviço; o Docker pode reaproveitar o cache do build.

A seleção de uma pasta tenta reconhecer a família **pelos nomes dos arquivos**. É uma sugestão: confirme linguagem, framework e a posição do Compose. O editor não lê nem inclui o conteúdo dos arquivos selecionados.

## Perfis

| Família | Variantes | Confira antes de exportar |
| --- | --- | --- |
| Python | Flask, FastAPI, Django, Script | requirements.txt e módulo/arquivo de início; Flask deve escutar em 0.0.0.0; FastAPI/Django precisam de Uvicorn/Gunicorn nas dependências |
| Node.js / TypeScript | Express, NestJS, Next.js e Node.js | package.json, lockfile e scripts; sem lockfile, troque npm ci por npm install |
| Frontend estático | React/Vite, Vue/Vite, Angular, HTML/CSS | caminho dos arquivos prontos; imagem de execução Nginx ou Caddy, porta 80 |
| PHP | Laravel e Symfony, Apache ou FPM | Composer; drivers de banco no cartão e outras extensões no Dockerfile personalizado; com Vite, rode `npm run build` antes, porque a receita não compila os arquivos de front-end; FPM usa FastCGI, não HTTP |
| Java | Spring Boot com Maven ou Gradle | nome exato do JAR produzido |
| .NET / C# | ASP.NET Core, Worker Service | arquivo .csproj e nome da DLL publicada |
| Go | net/http, Gin, Fiber | pasta do pacote main; build padrão desativa CGO |
| Ruby | Rails/Puma, Sidekiq | Gemfile, dependências nativas e configuração do Rails |
| Rust | Axum, Actix Web, Sem framework | nome do binário e Cargo.lock |
| Kotlin | Ktor com Gradle | tarefa buildFatJar ou equivalente e nome exato do JAR |

No cartão **Worker**, que não abre site, o assistente já sugere a opção de segundo plano: Script Python, Node.js, Worker Service (.NET), Sidekiq (Ruby) ou Sem framework (Rust). As outras continuam na lista. Django, PHP e Go não têm essa opção: informe o comando do Worker em **Dependências e comandos → Comando de início**.

Os perfis são pontos de partida para projetos existentes. Não criam código de aplicação, migrações de framework, arquivos de dependências nem configuração específica de produção. Se um projeto usar extensões do sistema, monorepo, build privado ou script diferente, ajuste os comandos ou personalize o Dockerfile antes de rodar.

## Drivers de banco

Algumas linguagens só conversam com um banco, cache ou fila depois que um driver é instalado na imagem. Com um perfil dessas linguagens aplicado, o cartão mostra a lista **Drivers**, na aba **Geral**. Marque os serviços que o aplicativo usa e o Dockerfile gerado passa a instalar o que falta.

| Linguagem | Serviços na lista | Quando marcar |
| --- | --- | --- |
| PHP | MySQL, PostgreSQL, MongoDB, Firebird, Redis, Memcached, RabbitMQ | sempre que o aplicativo usar o serviço; no Redis, só com PhpRedis (Predis não precisa) |
| Python | PostgreSQL, MySQL, Firebird | com psycopg2, psycopg, mysqlclient, firebird-driver ou fdb; psycopg2-binary, asyncpg, PyMySQL e semelhantes não precisam |
| Ruby | MySQL, Firebird | com mysql2 ou fb; o PostgreSQL já vem no perfil |
| Rust | PostgreSQL, MySQL | com Diesel; SQLx não precisa |

Node.js, Java, Kotlin, .NET e Go não têm a lista, porque seus drivers vêm com as dependências do projeto.

Marcar é opcional. Se o cartão estiver ligado a um serviço da lista sem o driver marcado, a validação mostra um aviso, que não impede exportar. Em um build reutilizado, o aviso aponta para o cartão dono do Dockerfile. Em um Dockerfile personalizado, a lista não aparece: instale o driver no próprio arquivo. Em Python, Ruby e Rust, os drivers usam pacotes do Debian, então não funcionam com imagens Alpine.

## Arquivos que ficam fora da imagem

Em **Arquivos ignorados no build**, o assistente sugere uma lista `.dockerignore`, que acompanha a linguagem escolhida até alguém editar. Além de segredos e dependências locais, ela deixa de fora:

- **O que o Malhiva põe na pasta**: Dockerfiles e seus `.dockerignore`, `compose.yaml`, `LEIA-ME-MALHIVA.txt`, o projeto `.malhiva` e os certificados em `tls/`. A aplicação não usa esses arquivos. Em uma página HTML na raiz da pasta, eles ficariam públicos no site, inclusive a chave do certificado.
- **O que foi compilado no seu computador**: `target` (Rust), `target`, `build` e `.gradle` (Java), `build` e `.gradle` (Kotlin), `bin` e `obj` (.NET). A imagem compila o código de novo, então copiar essas pastas só deixa o build mais lento.

Projetos salvos mantêm a lista que já tinham. Para proteger um projeto antigo, acrescente as linhas que faltam nessa mesma lista.

## Exportar e rodar

Em **Projeto → Exportar**, o ZIP inclui o Compose, arquivos gerados de build e a lista de entradas locais. O Dockerfile gerado se chama `Dockerfile.malhiva.<serviço>`, para não substituir o arquivo original. As regras de exclusão ficam no `.dockerignore` específico desse Dockerfile.

Extraia o ZIP, coloque o código no contexto indicado, copie outros arquivos de entrada (SQL, por exemplo) e preencha o `.env`, se solicitado. Com o Docker Desktop rodando:

```powershell
docker compose config -q
docker compose up -d --build
```

Use `--build` sempre que mudar o código ou o Dockerfile. Se a mudança foi só no Compose, como o número de réplicas, `docker compose up -d` basta: ele aproveita as imagens prontas e preserva os contêineres que continuam iguais, salvo quando o Docker precisar recriá-los por outra alteração. Tarefas pontuais podem ser executadas novamente ao subir o projeto; escreva-as de forma segura para reexecução.

Ao reexportar um projeto das versões anteriores com build compartilhado, execute a primeira subida com `--build`: a troca dos nomes das imagens pode recriar os contêineres desses serviços uma vez. Nenhum volume precisa ser apagado.

Não é necessário executar `docker build` antes. Em uma aplicação Python, por exemplo, informe `app.py` ou o módulo de entrada e reutilize o build da API no Worker; configure o comando específico do Worker.
