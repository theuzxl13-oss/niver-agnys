# Convocação Mágica — convite de aniversário interativo

Convite de aniversário em forma de aventura dentro de um castelo de magia: fachada ao luar, portões que se abrem,
escolha entre dois caminhos, queda no calabouço para quem recusa e pergaminho de confirmação para quem aceita.

- **Sem build**: HTML, CSS e JavaScript puro (ES modules). Funciona igual no GitHub Pages e no Cloudflare Pages.
- Cenários gerados em SVG pelo código (castelo, montanhas, portões, salão, calabouço, biblioteca).
- **Escudo** (`assets/img/crest.webp`) e **trilha** (`assets/audio/trilha.mp3`, 128 kbps, em loop) fornecidos pelo anfitrião.
  Atenção: são obras protegidas por direitos autorais de terceiros; publicá-las num site público é responsabilidade
  do anfitrião e pode gerar pedido de remoção. Para voltar à valsa original sintetizada, apague `TRACK_URL` em
  `assets/js/audio.js` (se o arquivo falhar ao carregar, a valsa sintetizada entra sozinha).
- Efeitos sonoros sintetizados ao vivo com Web Audio.

## Estrutura

```
index.html               convite (todas as cenas)
admin/index.html         painel do anfitrião (protegido por senha)
assets/css/              base.css · scenes.css · admin.css
assets/js/
  main.js                diretor de cenas e transições
  art.js                 arte SVG procedural
  audio.js               trilha (arquivo + fallback sintetizado) e efeitos sonoros
  particles.js           partículas mágicas (canvas)
  form.js                formulário, revisão e envio
  validation.js          regras de validação (compartilhadas com a API)
  store.js               dados: modo demonstração (localStorage) ou API real
  config.js              detalhes do evento e detecção de modo
functions/api/[[path]].js  API (Cloudflare Pages Functions = runtime Workers) + D1
db/schema.sql            tabelas do D1
db/queries.sql           consultas de totais
wrangler.toml            configuração Cloudflare
```

## Modo demonstração x modo real

`assets/js/config.js` decide automaticamente:

| Onde roda | Modo | Onde ficam os cadastros |
|---|---|---|
| GitHub Pages, arquivo local, prévias | **Demonstração** | Somente no navegador de quem testou (localStorage). Nada vai para servidor. |
| `*.pages.dev` ou domínio listado em `LIVE_HOSTS` | **Real** | Banco Cloudflare D1, via API. |

Forçar um modo para teste: `?modo=demo` ou `?modo=live`.
Atalhos da demonstração: `?cena=salao`, `?cena=calabouco`, `?cena=formulario`.
Senha do painel na demonstração: `hogwarts`.

Detalhes da festa (aniversariante, data, horário, local) são preenchidos em `EVENT`, em `assets/js/config.js`,
e aparecem na tela final de confirmação.

## Visualizar no GitHub Pages (etapa de prévia)

1. Settings → Pages → *Build and deployment* → Source: **Deploy from a branch**.
2. Branch: `claude/hogwarts-birthday-invitation-v595zv` · pasta `/ (root)` → Save.
3. Em ~1 minuto o endereço aparece no topo da mesma página (`https://<usuario>.github.io/niver-agnys/`).

> No plano gratuito do GitHub, o Pages só publica repositórios **públicos**.

## Hospedagem definitiva na Cloudflare (somente após aprovação da prévia)

```bash
npx wrangler login
npx wrangler d1 create convite-hogwarts          # copie o database_id para o wrangler.toml
npx wrangler d1 execute convite-hogwarts --remote --file=db/schema.sql
npx wrangler pages project create convite-hogwarts
npx wrangler pages secret put ADMIN_PASSWORD --project-name convite-hogwarts
npx wrangler pages secret put SESSION_SECRET --project-name convite-hogwarts   # texto longo e aleatório
npx wrangler pages deploy . --project-name convite-hogwarts
```

No painel da Cloudflare, em Pages → Settings → Bindings, confirme o binding **DB** apontando para o D1.
Se usar domínio próprio, adicione-o em `LIVE_HOSTS` (`assets/js/config.js`).

### Segurança implementada na API

- O navegador nunca fala com o banco; só com `/api`. Nenhuma credencial no frontend.
- Toda entrada é validada novamente no servidor (mesmas regras do formulário) e o corpo é limitado a 4 KB.
- Duplicidade bloqueada por nome normalizado (sem acentos/maiúsculas), inclusive entre convidado e acompanhante.
  Quem recusou e depois aceita tem o mesmo registro atualizado.
- Anti-spam: campo isca invisível, tempo mínimo de preenchimento, checagem de origem e limite de
  6 envios por IP a cada 10 minutos (IP guardado só como hash).
- Painel: senha em segredo da Cloudflare, comparação em tempo constante, bloqueio após 5 tentativas erradas
  em 15 minutos, token assinado (HMAC-SHA256) válido por 8 horas. Todas as rotas `/api/admin/*` exigem o token.
- CSV protegido contra injeção de fórmulas em planilhas.

### Teste local da API

```bash
printf 'ADMIN_PASSWORD=teste\nSESSION_SECRET=um-segredo-longo\n' > .dev.vars
npx wrangler d1 execute convite-hogwarts --local --file=db/schema.sql
npx wrangler pages dev .            # abra http://localhost:8788/?modo=live
```
