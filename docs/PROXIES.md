# Caddy e Nginx no Malhiva

Este mapa cobre as famílias de recursos de proxy. Disponibilidade depende da
imagem, versão, build e módulos; não existe uma lista fechada de extensões.
O editor não consulta o servidor, não solicita certificados e não executa
reload. Gerar configuração e operar um proxy são etapas distintas.

## O que já está disponível

1. Selecione o Caddy ou Nginx e vá a **Geral → Proxy e HTTPS**.
2. Escolha **Destino HTTP**. Isso cria a ligação **Roteia para**, ou converte
   a ligação **Usa** que já existir entre os dois cards. Os serviços precisam
   compartilhar a rede. Nesta versão o destino é único por proxy.
3. Escolha o modo de certificado:

| Modo | Caddy | Nginx |
| --- | --- | --- |
| HTTP local | Escuta na porta interna; publica só em 127.0.0.1, se houver porta local | Igual |
| HTTPS automático público | Domínio no Caddyfile, portas 80/443 e volume de dados. Emissão e renovação no Caddy em execução | Ainda não gerado; ACME nativo exige imagem com módulo compatível |
| HTTPS com certificado fornecido | Lê cadeia/chave do volume local somente leitura | Igual; usa ssl_certificate e ssl_certificate_key |

Exemplo: Caddy → API, domínio app.exemplo.com, HTTPS automático, redirecionamento
ligado. O tráfego externo chega no proxy; ele usa api:3000 se a porta interna da
API for 3000. A API pode continuar sem porta publicada. O Caddy emite e renova
em execução, após a validação do domínio. O volume persistente em /data mantém
o estado de certificados e contas. Não use uma porta de desenvolvimento como
substituta de 80/443 públicas no desafio padrão. A abertura de portas do host
é explícita nesses modos HTTPS. Confira DNS, firewall e processo concorrente.
A validação no browser é local; ela não comprova DNS, alcance ou emissão.

Para certificado fornecido, coloque fullchain.pem e privkey.pem em
tls/<nome-do-proxy>/ ao lado do Compose. Não inclua arquivos reais no Git.
O Compose não criará o certificado. Renove com o emissor/cliente ACME escolhido,
substitua o par válido na pasta e recarregue o proxy. Para o Nginx, valide com
nginx -t antes de nginx -s reload. No Caddy com arquivos estáticos, use
caddy reload --force com o Caddyfile montado, para reler mesmo sem mudanças no
texto. Execute esses comandos no container correspondente. Use conta de serviço
e permissões que permitam leitura somente aos processos necessários. O editor
não recebe token DNS, arquivo de chave ou senha.

## Réplicas

API, Worker e Frontend têm o campo **Réplicas**, na aba **Geral**: quantas cópias
iguais do serviço o Docker mantém rodando. Com 1, nada muda no Compose. Acima
disso, o Malhiva escreve `deploy.replicas` e o cartão mostra a quantidade (×3).

Quando o destino do proxy tem mais de uma réplica, a rota gerada consulta o DNS
do Docker e escolhe uma cópia a cada acesso. Sem isso, a mesma cópia poderia
responder tudo. A consulta se renova a cada 10 segundos, então mudar a quantidade
com `docker compose up -d --scale api=5` não exige reiniciar o proxy. No próximo
`docker compose up -d`, volta a valer o número do cartão.

- Deixe vazia a **Porta local** do serviço com réplicas. Só uma cópia consegue
  usar uma porta do computador, e a validação avisa quando isso acontece.
- As cópias não dividem memória. Guarde sessões em um serviço comum, como o Redis,
  e arquivos em um volume.
- Bancos, caches, filas, proxies e tarefas não têm o campo: cópias deles não
  funcionam só com um número maior.

## Mapa de recursos e proposta de controles

| Área | Caddy | Nginx | Como aparece na interface / estado |
| --- | --- | --- | --- |
| Sites, domínios, portas | Sites e listeners | server, listen, server_name | Uma publicação por proxy já; lista de sites, aliases, HTTP/3 e múltiplos listeners depois |
| Rotas HTTP | Matchers e handlers, handle/route, rewrite, redir, respond | location, map, rewrite, return, try_files, error_page | Destino único e redirect HTTP→HTTPS já; regras ordenadas por host, path, método, cabeçalhos e respostas depois |
| Destino, balanceamento e falhas | reverse_proxy, seleção, health checks e retry | upstream, proxy_pass, health checks/recursos por edição e módulo, proxy_next_upstream | Destino único já, com divisão entre as réplicas dele; destinos múltiplos, algoritmos, afinidade, fallback, timeouts, buffering e retry depois. Limitar retry de métodos não idempotentes |
| Protocolos e conteúdo | HTTP, WebSocket via proxy, gRPC via transporte compatível, file_server, templates, encode | HTTP, WebSocket, gRPC, FastCGI/uWSGI/SCGI, estáticos, gzip e módulos adicionais | Presets com pré-requisitos; SPA, compressão, arquivos e erros ficam avançados; HTTP ao destino já |
| Cache | Cabeçalhos/cache de browser; cache de proxy normalmente precisa de módulo adicional | proxy_cache, FastCGI cache, regras de validade, stale e bypass | Política de cache visual depois; nunca ativar cache de dados autenticados por padrão |
| TLS no cliente e no upstream | ACME, emissores, PKI interna, SNI, mTLS, validação do upstream, On-Demand TLS, ECH conforme versão | certificados, SNI, mTLS, SSL upstream, OCSP e ACME conforme módulo | Caddy automático e PEM nos dois já; perfis de certificados, CA interna, staging, DNS-01/wildcard, mTLS e verificação do upstream depois |
| Segurança e controle de acesso | basic_auth, matchers, forward_auth, trusted proxies; limites/WAF conforme módulo | allow/deny, auth_basic, auth_request, rate/connection limits, real IP e WAF conforme edição/módulo | Referência a segredos sem armazenar valores; políticas de IP, autenticação, cabeçalhos, limites e proxies confiáveis depois; não equivalem a firewall |
| TCP/UDP e mail | Camada 4 via extensão apropriada, não parte do proxy HTTP padrão | stream e mail dependem da compilação/módulo | Categoria independente, com suporte detectado ou declarado; fora da UI atual |
| Telemetria e diagnóstico | access logs, métricas, tracing, API, profiling | access/error log, stub_status, métricas via exporter/edição/módulo, tracing | Logs estruturados, rotação, filtros, métricas e diagnóstico em paineis próprios; nada administrativo publicado por padrão |
| Processo e desempenho | Opções globais, timeouts/limites HTTP, config adapters, armazenamento | workers, events, buffers/limites, temporários, includes e módulos | Configuração avançada por versão e compatibilidade; recarregar sem interromper tráfego precisa de validação |
| Extensibilidade | Módulos Caddy/xcaddy e JSON nativo além do Caddyfile | Módulos estáticos/dinâmicos, Plus, njs e outras distribuições | Catálogo por engine, versão e imagem; configuração nativa preservada quando houver importação/edição; não inventar equivalência |

## Certificados: próximos fluxos

- Nginx ACME nativo: só oferecer implantação automática após verificar o módulo
  na imagem selecionada e testar emissão/renovação da combinação suportada.
  Não inferir disponibilidade apenas pela tag do Nginx.
- Nginx mais Certbot: alternativa com webroot dedicado, armazenamento persistente
  fora da imagem, agendamento no host e reload após renovação bem-sucedida.
  Validar com dry-run e testar o reload separadamente. Não montar docker.sock
  em um container Certbot. Esse fluxo ainda não é gerado.
- DNS-01: necessário para wildcard em Let's Encrypt; selecionar provedor,
  compatibilidade do módulo e variável/segredo de menor privilégio. Nunca incluir
  token DNS em Compose exportado ou armazená-lo no navegador.
- CA interna: o cliente precisa confiar na raiz da organização; não se confunde
  com certificado público. O editor atual não gera fluxo de distribuição.
- Status futuro: separar Configurado, Validado localmente, Emitido, Em renovação,
  Expirando. Os três últimos exigem consulta real ao ambiente; não mostrar como
  confirmados no editor offline. Se o proxy estiver atrás de outro terminador
  TLS, modelar o TLS no ponto que de fato responde ao cliente.

## Fontes oficiais

- [Diretivas Caddyfile](https://caddyserver.com/docs/caddyfile/directives)
- [Módulos Caddy](https://caddyserver.com/docs/modules/)
- [HTTPS automático no Caddy](https://caddyserver.com/docs/automatic-https)
- [Operação e volumes do Caddy](https://caddyserver.com/docs/running)
- [Índice de diretivas Nginx](https://nginx.org/en/docs/dirindex.html)
- [Módulo ACME Nginx](https://nginx.org/en/docs/http/ngx_http_acme_module.html)
- [Certbot: renovação e hooks](https://eff-certbot.readthedocs.io/en/stable/using.html)
- [Desafios ACME no Let's Encrypt](https://letsencrypt.org/docs/challenge-types/)
