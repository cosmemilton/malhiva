# Publicação web em Kubernetes

O workflow Malhiva Web valida e compila o site/editor, constrói a imagem Nginx sem root e testa as seis rotas. A imagem é publicada no GHCR com tag do commit, e o digest imutável é registrado em `web-release:k3s/production-values.json`. O Argo CD usa esse digest para atualizar o Deployment; a branch `web-release` continua contendo somente os arquivos estáticos e metadados públicos da imagem. O fluxo de instaladores por tag `v*` não muda. Nenhum segredo de infraestrutura deve entrar no repositório público.

O modo antigo de sincronização estática permanece somente para contingência. Depois da migração validada, o timer antigo deve ficar desabilitado. A imagem não utiliza banco, porta privilegiada, root ou volume persistente.

SEO: mantenha robots.txt, sitemap.xml, URLs canônicas e metadados das seis páginas. Os arquivos e a metatag de verificação Google/Bing são públicos e precisam continuar no artefato após a verificação. A CI executa check_seo.py antes de publicar.
