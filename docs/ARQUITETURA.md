# Arquitetura

Guia rápido para quem vai ler ou mexer no código.

## Visão geral

O site começou como um único `index.html` (ficha + mapa). Com o tempo, a interface
nova (HUD, temas, páginas repaginadas) foi construída **em camadas por cima** dessa
base, em arquivos separados dentro de `assets/`. A base continua sendo a dona do
estado e do save; as camadas só leem/alteram `state` e chamam funções da base.

```
index.html  (base)                       assets/  (camadas, carregadas no fim do <body>)
┌──────────────────────────────┐         ┌────────────────────────────────────┐
│ <style>  visual base         │         │ core/   hud.js monta a casca HUD   │
│ <body>   marcação das abas   │  ◀────  │         e liga body.hud            │
│ <script> state, save,        │         │ sheet/  repagina cada aba          │
│          cálculos, render*() │         │ map/    câmera, pistas, distritos  │
└──────────────────────────────┘         │ pc/ player-chat/  extras           │
                                         └────────────────────────────────────┘
```

Enquanto `body.hud` não existe, a página mostra só a tela de carregamento
(`#bootSplash`, no começo do `<body>`), para o visual base não aparecer piscando.

## A base (`index.html`)

| Parte | Onde | O quê |
|---|---|---|
| Estilos base | `<style>` no `<head>` | Visual original ("Character Magazine"), mapa, calendário, modais |
| Marcação | `<body>` | Abas da ficha (`#sheet-panel-*`), mapa (`#mapPage`), páginas Guia/Agenda/Notas |
| Estado padrão | `const DEFAULT` | Formato completo do save (`state`) |
| Save | `loadState()` / `saveState()` | IndexedDB `PersonaPhobiaLargeSave/saves/main` + espelho `localStorage.phobiaTokyoV2` |
| Cálculos | `calculateSheet()` | PV/PM (curvas por arquétipo), atributos efetivos, crítico, carga etc. |
| Dados do sistema | `const` em MAIÚSCULAS | Arcanas, Dissonantes, Tiers sociais, Grimório (`PERSONA_SPELL_LIBRARY`), Vantagens/Defeitos |
| Renderização | `render*()`, `hydrateCharacterSheet()` | Desenha cada aba a partir de `state` |
| Navegação | `switchWorkspace(mode)`, `setSheetSection(id)` | Troca entre mapa/ficha e entre abas |

Regras do sistema que mais aparecem no código:
- **PV/PM**: `RESOURCE_CURVES` + `ARCANA_CURVE` (Padrão / Sacrificial / Conjurador).
- **Dados de magia**: `spellDiceCap(tier)` limita os dados-base; dano soma MAG (físicas: FOR).
- **Tipos mágicos**: `chosenMagicTypes()` / `magicTypeAllowed()` (4 escolhidos + Miscelânea, Defesa, Passivas).
- **Vantagens/Defeitos**: `traitBudget()` e `traitRequirementMissing()`; sem teto de Defeitos.

## Camadas (`assets/`)

### `core/` — casca da interface
| Arquivo | Função |
|---|---|
| `hud.js` / `hud.css` | Monta o HUD sobre a base (move controles existentes para painéis), transições de página |
| `hud-pages.*`, `hud-sheet.css` | Visual HUD do Guia, Agenda, topo da ficha |
| `sheet-style.*` | Botão VISUAL: temas (inclusive os especiais de protagonista) e fundos animados |
| `theme-fx.*` | Transições e efeitos próprios de cada tema especial |
| `motion-punch.js` | Animações com GSAP (`assets/vendor/gsap`): dossiê entrando inclinado, hover/clique com "soco" nos botões |
| `ui-sfx.*` | Sons de interface sintetizados (WebAudio) e botão de volume |
| `deck-p5.css`, `deck-file.js` | Barra inferior (player, data, área) e menu Arquivo/Notas |
| `fichas.*` | Várias fichas no mesmo navegador (slots no IndexedDB, à prova de perda) |
| `attr-formulas.js` | Troca "MAGd8" etc. por números do personagem nos textos |
| `sheet-editorial.css`, `sheet-fixes.css` | Ajustes de layout da ficha |

### `sheet/` — abas da ficha
| Arquivo | Aba |
|---|---|
| `integrity-bar.*` | Barra de Integridade (Ficha Base) |
| `persona-page.*`, `persona-types.js`, `dissonant-look.*` | Persona: elementos, 4 tipos mágicos, Arcana Dissonante |
| `magic-cd.*` | Magias: deck em forma de CDs |
| `social-fame.*` | Social: disco de fama e Tiers |
| `awaken-deck.*` | Despertares |
| `equip-rig.*` | Equipamentos |
| `traits-cards.*`, `traits-deck.*` | Vantagens & Defeitos |
| `bonds-net.*` | Vínculos (rede de confidentes) |
| `dossie.*` | Dossiê |
| `instrument-skills*` | Habilidades básicas de instrumento (catálogo + UI) |
| `combat-mode.*` | Modo de Combate |
| `dice3d.*` | Rolador de dados 3D (Margem Crítica só em ataques/magias) |

### `map/` — Tokyo e distritos
| Arquivo | Função |
|---|---|
| `map-camera.js` | Câmera (pan/zoom) compartilhada; testável em Node |
| `map-explorer.*` | Apresentação do mapa, busca, painel do distrito |
| `map-roads.*` | Pistas, linhas de metrô, rios, parques e fundo do mapa de Tokyo |
| `map-motion.*` | Animações do mapa (voo da câmera, entrada das pistas) |
| `map-photos.js` | Fotos dos locais com fonte e licença |
| `district-badges.*` | Ilustrações dos distritos recoloridas para o tema |
| `district-local.*` | Mapa interno de cada distrito (SVG gerado) |
| `district-life.*` | Vida no mapa interno: trânsito em canvas, clima por estação, dia/noite |
| `map-3d.*` | Modo 3D de Tokyo (seletor 2D/3D sob a busca, transição e câmera). Three.js em `assets/vendor/three/`, carregado só ao ligar |
| (3D) visual | Cel-shading (`MeshToonMaterial`, 3 degraus) e bloom (`UnrealBloomPass`, só à noite e na Cognição); placas dos distritos são desenhadas por cima, fora do bloom |
| `map-3d-metro.js` | Trilhos 3D (módulo ES), inspirados na Tokyo real: M1–M4 e M6 são metrô subterrâneo (entradas na rua + faixa "raio-x"); M5 Circular faz o papel da JR Yamanote, em viaduto baixo de altura constante, estações na borda dos bairros e nunca por cima de um distrito; escala pela Tokyo Tower (333 m = 15) |
| `map-3d-life.js` | Vida no mapa 3D (módulo ES): multidões (cruzamento de Shibuya com sinal), pássaros, dirigível com telão, avião com luzes piscando, holofotes à noite |
| `map-3d-traffic.js` | Veículos e barcos (módulo ES): carros, táxis com andon, kei vans, ônibus verdes, caminhões em 2 faixas por sentido, faróis à noite; yakatabune e barco-ônibus nos rios; balsas, cargueiro e lanchas com rastro na baía |
| `map-3d-kit.js` | Módulo ES com as peças da cidade 3D: prédios por estilo de bairro, marcos de cada distrito (Tokyo de ~2000), céu, Fuji |

### `pc/` — o PC do personagem
`net-os.*` (NET//TRACE como "Phobia OS"), `case-board.*` (Quadro de Investigação e atalhos dos sites).

### `player-chat/`
`phobia-deck.*` (player com playlist), `phobia-chat.*` (Phobia Messenger, Supabase).

## Outras páginas

- `gm.html` — Portal do Narrador: jogadores, PINs, NPCs, pontos de Vantagem extras.
- `livro/` — Livro de Regras em estilo revista. Os capítulos de regra são texto em `livro/index.html`; os compêndios (Arcanas, Dissonantes, magias, Vantagens/Defeitos, Integridade, curvas) vêm de `livro/livro-data.js`, **gerado** a partir das tabelas do `index.html` com `node tools/build-livro-data.cjs`. Rode o script sempre que mudar essas tabelas na ficha.
- `rewind/` — Rewind (rede social estilo 2000). Usa as RPCs `rw_*` do Supabase.

## Backend (Supabase)

> **Em pausa:** o projeto do Supabase está pausado até a mesa começar. `assets/core/online.js` (`PHOBIA_ONLINE = false`) desliga Messenger, Rewind e o Portal do Narrador. Para religar, retome o projeto no painel do Supabase e troque para `true`.

Tudo passa por funções `security definer` (`phobia_*`, `rw_*`) que validam o token
de sessão do jogador; ações de mestre checam `tanaka_is_admin()`. O front só usa a
chave pública. Uploads de mídia do Rewind passam pela edge function `rewind-media`.

## Como adicionar uma funcionalidade

1. Crie `assets/<pasta>/nome.js` (+ `.css`) com o cabeçalho padrão e uma IIFE.
2. Inclua no `index.html` com `?v=1`, **depois** dos scripts da base.
3. Leia/escreva em `state` e chame `saveState(true)`; não mude o formato do save.
4. Se precisar reagir a uma função da base, embrulhe-a (`var o = window.f; window.f = function(){ var r = o.apply(this, arguments); …; return r; }`).
5. Rode `node --test tests/*.test.cjs`.

## Online (desde 30/12/2026)

Messenger, Rewind, Portal do Narrador e a loja da Tanaka usam o **phobia-api** (`server/phobia-api/`), na Vercel, com banco Postgres no **Neon** e imagens no **Vercel Blob**. Ele fala o mesmo protocolo do Supabase, então os sites usam a biblioteca `supabase-js` normalmente, só apontando para `https://phobia-api.vercel.app`. O Supabase antigo (projeto `mmkpszyxoenchajdhrof`) ficou pausado e não é mais usado.

## Mesa (desde 30/12/2026)

O botão **MESA** (`assets/mesa/mesa.js`) reúne o grupo: o mestre cria a mesa, manda o link (`?mesa=CÓDIGO`) e cada jogador entra com um nome. Banco e regras em `server/phobia-api/sql/mesa.sql` (pode rodar de novo sem apagar dados).

- **Tempo quase real:** `mesa_sync` devolve só o que mudou desde o `rev` conhecido. Pergunta a cada 1,5 s com a mesa ou um quadro da mesa aberto e a cada 4 s no resto; para sozinho em aba escondida (3 min) ou sem uso (30 min), para o Neon poder dormir.
- **Ficha:** continua salva no navegador e a mesa fica presa a uma ficha (`saveMeta.fichaId`). Vai uma cópia para o mestre, sem notas, notas do mapa e quadros particulares. Imagens sobem uma vez, pelo hash, e viram `img:<hash>` na cópia.
- **Ver ficha:** `?verficha=<membro>`. `ver-ficha.js` roda primeiro no `<head>` e troca `localStorage`/IndexedDB por um armazenamento isolado, para nunca encostar nas fichas do mestre.
- **Dinheiro e itens:** saldo no servidor. Item enviado fica em `charSheet.mesaFila` até o servidor confirmar, e o id do envio impede que chegue duas vezes.
- **Quadros da mesa:** viram quadros comuns do Quadro de Investigação com `mesa: <id>`; cada pista ou fio é uma linha no banco e vale a última mudança.
- **Messenger e Rewind:** `mesa_ligar` exige o login do Portal do Narrador. Depois disso cada jogador recebe a própria conta ao abrir a mesa.

## Mapa 2D (desde 30/12/2026)

`assets/map/map-atlas.js` + `map-atlas.css` desenham o mapa 2D no espírito do mapa da cidade de Persona 5 Royal, na cor do tema. O SVG antigo continua por baixo (invisível) porque o resto do site usa as funções dele (`renderDistricts`, `selectDistrict`, `redrawCognitiveMarkers`, `applyMapAppearance`); o atlas re-desenha junto.

- **Espaçamento:** `solveSpacing` parte de lat/lon reais e estica cada eixo até nenhum selo encostar em outro. Rios, trilhos e baía passam pela mesma projeção (`P(lat, lon)`), e a ordem norte/sul e leste/oeste nunca se inverte.
- **Tinta dos selos:** `paint` converte a arte em preto e branco para a cor do tema uma vez por tema. A cor vem de `--theme-accent` (`--theme-accent-3` na Cognição), que o `sheet-style.js` grava em `#sheetStyleVars`.
- **Rota:** ao trocar de distrito, `findRoute` procura o caminho mais rápido pelas linhas. O tempo é uma estimativa para o jogo.
- **Sinais cognitivos:** guardam `lat`/`lon` além do `x`/`y` antigo; sinais velhos são convertidos na hora de desenhar.

**Região nova:** distrito em `DEFAULT.districts` (+ `places`), `[lat, lon]` em `ATLAS_GEO` e a arte em `assets/district-badges/<id>.webp` (e em `DISTRICT_BADGE_IMAGES`). O 3D continua só com os 12 distritos originais.
