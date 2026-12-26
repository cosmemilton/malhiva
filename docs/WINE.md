# Aplicação Windows com Wine

Em **Aplicações**, adicione **Aplicação Windows (Wine)**. Esta opção gera um
container Linux amd64 para testar executáveis Windows de console. Não é um
container Windows, um desktop remoto ou um conversor de aplicativos.

## A partir de um executável

1. Renomeie o bloco (por exemplo, api-pascal) e escolha a arquitetura do EXE
   (Win32 ou Win64). Informe o caminho relativo a bin/, como Minha API.exe
   ou servidor/MinhaAPI.exe. Insira cada argumento em uma linha, sem
   colocar aspas só para proteger espaços. Acentos funcionam nos argumentos
   e nos nomes de pastas e arquivos.
2. Se for uma API, informe a porta na qual o processo escuta dentro do
   container. O programa precisa escutar em todas as interfaces para
   o proxy acessá-lo. Conecte Caddy/Nginx pela relação Roteia para se desejar.
3. Exporte compose.yaml, Dockerfile.<nome>.wine e o arquivo .dockerignore
   específico desse Dockerfile. Na pasta onde ficou compose.yaml, crie
   wine/<nome>/. Coloque os dois arquivos do Docker nessa pasta e o EXE,
   DLLs, schemas e demais dependências redistribuíveis em wine/<nome>/bin/.
   O conteúdo de bin/ é copiado para /opt/app. Não coloque senhas ou bases
   reais nessa pasta: ela entra na imagem.
4. Rode docker compose config -q e depois docker compose up -d --build no
   host de teste. Confira o log e teste o endpoint da aplicação (via proxy
   ou porta local configurada). O navegador não inicia esses comandos.

O Dockerfile usa Debian Bookworm, configura Wine de 32 ou 64 bits e roda como
usuário não-root. O Wine já fica preparado na imagem: ela cresce e a primeira
montagem demora um pouco mais, mas cada contêiner novo abre em segundos. Os
avisos dessa preparação aparecem na montagem, e não no log do programa. A tela
virtual opcional (Xvfb) funciona sem desktop visível; não dá acesso interativo. O
volume opcional em /data persiste somente arquivos gravados ali pelo programa.
Configure, por exemplo, um caminho Z:\data no executável conforme sua versão do
Wine. Nenhum diretório do host é montado automaticamente.

## Se já tem uma imagem com Wine

Em **Origem Windows**, escolha **Usar imagem Linux com Wine pronta** e preencha a
imagem com tag ou digest. Ela já precisa saber como iniciar o programa e, para
aceitar acentos, definir LANG=C.UTF-8. O Malhiva não injeta DLLs nem muda a
arquitetura dessa imagem.

Compatibilidade deve ser confirmada com uma amostra. Uma DLL ISAPI não é um
EXE e não inicia sozinha pelo Wine; para este preset, use o executável de
console apropriado. Serviços Windows, drivers, hardware e dependências como
COM ou runtimes de terceiros exigem avaliação separada. Não use binários
desconhecidos nem inclua credenciais, bancos de clientes ou certificados na imagem.

Referência: https://wiki.debian.org/Wine

## Pastas, arquivos INI e dados

No cartão, abra **Arquivos e variáveis → Volumes e arquivos**:

- **+ Pasta** monta um diretório. Indique o caminho no host, como ./dados,
  e o destino Linux no contêiner, como /data. Desmarque somente leitura
  se o aplicativo precisa gravar ali.
- **+ Arquivo** monta um arquivo específico. Exemplo: ./config/app.ini
  para /app/config/app.ini. O padrão é somente leitura.
- **+ Volume** usa um volume com nome gerenciado pelo Docker.
- **+ Arquivo secreto** referencia um arquivo confidencial no host; o editor
  não lê, não faz upload e não exporta o conteúdo do arquivo.

Caminhos com ./ são relativos à pasta do compose.yaml. Um caminho absoluto
do Windows, como C:\Testes\config\app.ini, vale para aquele host; prefira
relativos para levar os arquivos a outro computador. Prepare as origens
antes de subir o Compose: o Docker não criará caminhos ausentes.

Use **Variáveis e segredos → Referência externa** para o nome de uma
variável do host ou do arquivo .env. O editor gera .env.example sem os
valores. Nunca digite credenciais em um campo de valor comum.