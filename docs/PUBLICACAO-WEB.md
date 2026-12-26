# Publicação da versão web do Malhiva

A página institucional está em `site/`; o editor é servido em `/editor/` no domínio público [malhiva.com.br](https://malhiva.com.br/).

## CI/CD

- Em pull requests e pushes para `main`, o workflow [Malhiva Web](../.github/workflows/web.yml) instala as dependências, testa o domínio e gera o build Vite com base `/editor/`.
- O workflow monta e valida um artefato estático (página, editor, licenças). Em um push de `main` aprovado pelos testes, publica somente esses arquivos em uma branch gerada, `web-release`.
- O servidor de hospedagem consulta a branch pública a cada minuto com uma conta de serviço dedicada sem login interativo. Nenhuma chave de SSH ou credencial de VPS fica no repositório ou nas Actions. O servidor não executa código do repositório: o sincronizador instalado e protegido aceita apenas arquivos estáticos, valida a estrutura e testa a publicação em HTTPS antes de confirmar a troca.
- A versão anterior permanece disponível para reversão automática em caso de erro. Nginx e TLS não são alterados pelo pipeline.
- `deploy/web/` contém a referência do sincronizador e das unidades systemd. A instalação e mudanças no próprio sincronizador exigem manutenção pelo administrador do host, separada da publicação de conteúdo. Não altere `web-release` manualmente.

## Build local para testar

```sh
npm ci
npm test
npm run build -- --base=/editor/
```

Monte uma pasta de teste com `site/` na raiz e `dist/` na subpasta `editor/`, copie os avisos de licença e execute `python3 deploy/web/sync.py --check <pasta>`. Confira a página, o editor, o download do Compose e os links do GitHub em ambos os temas. Não publique o repositório, dependências, arquivos `.env` ou dados locais.

## Desktop

O workflow [Malhiva Desktop](../.github/workflows/desktop.yml) compila e testa no Windows e Linux. Uma tag estável no formato `vX.Y.Z`, correspondente à versão em `package.json`, publica o instalador NSIS, o AppImage, o DEB e os checksums SHA-256 nas [releases](https://github.com/cosmemilton/malhiva/releases). A página institucional consulta a última release pública para identificar os downloads, com fallback para a lista de versões.
