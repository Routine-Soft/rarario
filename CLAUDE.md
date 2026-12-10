# Projeto: Comunhão RARA RIO (rarario)

Site institucional estático da igreja. Produção: **https://rarario.vercel.app/** — push na `main` publica sozinho na Vercel, sem passo de build manual.

## Estrutura

Sem framework, sem bundler, sem `package.json`: só HTML + CSS puro.

- `index.html` — página inicial, com "cards de passo" (Conversão, Avançai, Cura da Alma, Atuação...), cada um linkando pra `/pages/<nome>.html`.
- `pages/<nome>.html` + `css/<nome>.css` — uma página por passo/assunto, sempre em pares (cada página tem seu próprio CSS, exceto as de QR Code, que dividem `css/qrcode.css`).
- `img/` — logo e assets.

## App parado (decidido em 2026-12-10)

O aplicativo (`raraapp`) está **paralisado até segunda ordem**: não atualizar, não corrigir e não espelhar mudanças nele. O trabalho é só no **site (`rarario`)** e no **backend (`rara-backend`)**. As menções ao app abaixo servem apenas de referência de comportamento.

Está nos planos um backend novo na Vercel, só com o que o site usa: levantamento em `../rara-backend/docs/levantamento-site.md`. Rota nova usada pelo site entra nessa lista.

## Padrão de cada página de passo

Toda página nova segue o molde de `pages/curadaalma.html` / `css/curadaalma.css`:

- Fonte **Poppins** (Google Fonts), tema escuro, cartões em "vidro fosco" (`--glass-bg` / `--glass-border`), badge do passo com degradê, animações `slideUp` / `fadeIn`.
- Cada página define sua própria cor de destaque numa variável `--*-grad` no topo do CSS (ex.: vermelho em Cura da Alma e Christian Group, cinza em Atuação). Ao criar página nova, usar uma cor ainda não usada por outra página, a menos que o Stanley peça pra repetir alguma.
- A logo do site (`img/logo-rarario-transparente.png`/`.webp`) é **branca/clara com fundo transparente**, feita pra ficar em cima de fundo escuro — em fundo branco ela some. Se precisar dela num fundo claro, dar um fundo colorido/escuro por trás (foi o que resolveu no selo do QR Code).
- Botões de contato usam **WhatsApp** (`https://wa.me/55<DDD><número>?text=...`), nunca `tel:`, com mensagem pré-pronta em português (texto URL-encoded) e `target="_blank" rel="noopener"`.
- Números de telefone: copiar exatamente os dígitos que o Stanley manda. Nunca completar/arredondar um número que pareça "faltando um dígito" — pode ser assim mesmo (já aconteceu de eu inventar um dígito a mais por engano).

## Painéis do Aluno e do Professor (`pages/painel-aluno.html`, `pages/painel-professor.html`)

- Sem backend próprio: consomem a API do **rara-backend** (a mesma do raraapp, `https://rara.cestsegtrabalho.com.br/api`, definida em `js/shared/httpClient.js`). Login com a conta do app; nenhum segredo do `.env` vai para cá (o site é público).
- JavaScript puro em ES modules, sem build: `js/shared/` (httpClient, sessão, tema, topo em `topo.js`, estrutura do painel em `painel.js`, caminho login→painel em `auth.js`, botão do Google em `google.js`, peças de tela em `ui.js`), `js/user/user.api.js`, `js/lesson/` (`lesson.api.js`, `lesson.utils.js`), `js/gift/` (Testes dos Dons) e um arquivo por página (`js/painel-*.js`, `js/entrar.js`, `js/login.js`, `js/criar-conta.js`). Todas dividem `css/painel.css`.
- Acesso (espelha o app): painel sem login manda para `pages/entrar.html?voltar=<painel>` (Entrar / Continuar com Google / Criar conta), que volta para o painel depois. Conta sem igreja (nova pelo Google) passa antes por `criar-conta.html?completar=1`.
- Google: Google Identity Services com o client ID "Aplicativo da Web" do raraapp (o backend já aceita em `GOOGLE_CLIENT_IDS`). Cada domínio do site precisa estar em "Origens JavaScript autorizadas" desse client no Google Cloud.
- Trilha do aluno = aulas + os 2 Testes dos Dons (por último, contam no total). Batizado vê o RESET esmaecido: abre a aula (professores dão aula por ele), mas não responde o questionário; o módulo conta no total dos dois grupos e, para o batizado, já vem como feito (`isDispensed` em `lesson.utils.js`), e um card avisa que ele começa pelo START (`firstStartLesson`).
- O site é só da **Comunhão RARA Rio**: a igreja é fixa (`CHURCH` em `js/user/user.api.js`), sem seletor no painel nem no cadastro.
- **Membro conta como concluído** (muitos fizeram o Avançai no papel): 100% nos dois painéis, sem notas do que não foi feito no sistema; a aba Membros do professor não tem filtro de progresso.
- Cor de destaque: verde (o mesmo do Avançai, `#16a34a`). Temas escuro (padrão), claro, rosa e "sistema", escolhidos no topo.
- Professor = cargos do "Avançai Liderança" do app (`super_admin`, `pastor_local`, `secretaria_igreja`, `avancai_lider`, `avancai_equipe`). As regras de verdade ficam no backend; o site só espelha o que o app faz (`lib/components/lesson/` no raraapp).
- Quem está na equipe do Avançai (`avancai_equipe`) tem poder total no sistema de aulas, igual ao líder: editar aulas (`js/lesson/lesson.admin.js`), editar status/facilitador/convite/batizado, excluir cadastro e tornar membro. Montar a equipe continua só do líder, pastor local, secretaria e super_admin.
- Em `localhost` o site usa o rara-backend local (porta 8081), não o de produção.

## QR Codes (`pages/qrcode.html` e `pages/qrcode-christiangroup.html`)

- Gerados por um script Python (lib `qrcode` + `Pillow`, roda fora do repo, não fica versionado) com **correção de erro alta** (`ERROR_CORRECT_H`), exportado como **SVG vetorial** (não pixeliza ao imprimir grande), salvo em `img/qrcode-*.svg`. A logo da RARA fica num selo com degradê vermelho no centro, ocupando só uma fração pequena da área (dentro do orçamento de ~30% que o nível H tolera).
- Página de impressão (CSS compartilhado em `css/qrcode.css`): folha **A4 paisagem**, QR gigante (200mm) quase encostando na borda, com marcas de corte nos 4 cantos desenhadas **dentro da margem branca do próprio QR** — nunca para fora dele, senão somem/são cortadas quando o QR já está perto da borda da folha.
- Pra gerar um QR Code novo, reaproveitar essa mesma lógica (pedir pra recriar o script), em vez de usar ferramenta online — assim fica tudo versionado e no mesmo padrão visual.
- Antes de entregar um QR novo: decodificar de volta (ex. `pyzbar`) pra confirmar que a logo não quebrou a leitura, e renderizar o PDF de impressão (`google-chrome --headless --print-to-pdf`) pra conferir que sai numa página A4 só, no tamanho certo.

## Git

Regra geral do Stanley vale aqui também: só commit/push quando ele pedir, mensagens em português.
