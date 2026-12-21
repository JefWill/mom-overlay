# MoM Overlay — Dota 2 Midway of Madness

Overlay desktop leve construído com **Tauri v2 (Rust)** + **React / TypeScript / Tailwind CSS** para o modo PvE *Midway of Madness* (Dark Carnival Act II).

## Desenho Externo e Redução de Risco

Este projeto foi projetado para operar externamente sobre o Dota 2 em modo **Janela sem Bordas**:

- Sem leitura de memória de `dota2.exe` ou DLLs.
- Sem injeção de DLL ou hooks gráficos DirectX/Vulkan.
- Sem modificação de arquivos internos do cliente Dota 2 (usa apenas o `.cfg` oficial de Game State Integration).
- Sem automação de mouse/teclado ou macros.
- Integração exclusivamente via **Game State Integration (GSI)** oficial (`127.0.0.1:4099`) e captura sob demanda (`F8`).

> **Aviso:** nenhuma ferramenta externa pode garantir decisões futuras da Valve ou políticas anti-cheat. Use por sua conta e risco.

## Schema v2 e Vertical Slice Atual

Os dados foram migrados para **Schema v2** separando catálogo determinístico (`heroes.json`, `souvenirs.json`, `items.json`, `antiques.json`) de estatísticas empíricas e recomendações (`routes.json`):

- **Roster canônico:** `data/heroes.json` contém exatamente os **31 heróis canônicos** do pacote `pacote-ia-midway-of-madness` (12 heróis fantasmas removidos; `bex_and_bogg` e `windranger` preservados com aliases `Bex` e `Windrunner`).
- **Vertical slice verificado (Schema v2 + Fase A+B):** **Kunkka**, **Legion Commander** e **Sniper** (Slide 2 e Slide 3 conferidos visualmente + catálogo público `mom.thewondercow.workers.dev/assets/catalog.json`, `ver: 20261220150815`).
  - Pools nominais `allowed_antiques` **verificados** (grade ampliada do Slide 2 tem **8 colunas/linha**, corrigindo a contagem anterior não ampliada de 14/15/16): **Kunkka (`15` = 12 finais + 3 sub-antiguidades)**, **Legion Commander (`17` = 14 finais + 3 sub-antiguidades)** e **Sniper (`18` = 12 finais + 6 sub-antiguidades)**.
  - `data/antiques.json` (Schema v2): **24 antiguidades** da união do slice reconciliadas com receitas, custos e `base_items` (42 componentes), mantendo `augment_slots: null` e `roles: null` (não publicados na fonte pública); **6 antiguidades** reais fora do slice preservadas como `unverified`. Snapshot integral do legado `7.42a` arquivado em `data/legacy/antiques-7.42a.snapshot.json`.
  - `data/souvenirs.json`: souvenirs observados nos 3 heróis (`scope: "unknown"`).
  - `data/items.json`: 14 itens normais visualmente inequívocos (`cost: null`, `has_active_cooldown: null`, `gsi_name: null`).
  - `data/routes.json`: 3 builds empíricas (`Captain's Wheel`, `Stonehall Gauntlet`, `Training Scope`), com **4/4 core items verificados** em cada uma (`watchers_gaze` na LC, `treads_of_ermacor` e `Concussive Grenade` no Sniper), preservando amostras arredondadas como texto aproximado (`"1.2k runs"`, `"1.3k runs"`, `"2.2k runs"` com `souvenir_runs_exact: null`).
- **HUD Visual v2 (alpha UX):** faixa fixa sempre visível com retrato do herói, ouro, reserva de Vida Extra e ícones dos 4 core items + progresso `X/4`, receita visual inline em 1 clique, grade visual compacta de antiguidades e faixa **"Componentes Úteis Agora"** na aba `Loja`, janela redimensionada para `1366×768` (`344×670`) + **Modo Compacto** (`316×176`), normalização de aliases GSI reais (`item_vladmir`, `item_greater_crit`, `item_ultimate_scepter`, `item_dc_*`), preservação do último JSON GSI *in-game* redigido com botão **Copiar JSON** em `Config`, e limpeza do prefixo `\\?\` em caminhos exibidos.
- **Demais 28 heróis:** mantidos em `heroes.json` de forma mínima e explícita como `unverified`, sem souvenirs, atributos, custos de desbloqueio ou antiguidades inventadas.

## Lacunas de Dados Abertas

Execute `npm run validate:data` para listar automaticamente as inconsistências e lacunas atuais:

- **Pool nominal `allowed_antiques`:** `null` (`allowed_antiques_status: "unverified"`) para os **28 heróis fora do slice**. Engine e UI exibem aviso **"Pool de Antiguidades não verificado"** em vez de bloquear itens silenciosamente.
- **Antiguidades fora do slice e atributos pendentes:** 6 antiguidades em `data/antiques.json` seguem `unverified` (`princes_knife`, `trickster_cloak`, `trident`, `book_of_the_dead`, `devils_will`, `force_boots`), e as 24 reconciliadas mantêm `augment_slots: null` e `roles: null`.
- **Heróis fora do slice:** 28 heróis sem souvenirs, sem build empírica e sem atributos verificados.
- **`gsi_name` desconhecido:** `bex_and_bogg` e `largo` aguardam captura GSI ao vivo.
- **Custos de itens normais:** todos os 14 itens em `data/items.json` estão com `cost: null` (sem fonte primária de preço no pacote).
- **Ícones não verificados (`unverified_icon`):** `0` restantes nos 3 heróis do slice (`watchers_gaze` e `treads_of_ermacor` fechados contra Slide 2 + `catalog.json`).
- **Arquivos legados não reconciliados:** `augments.json` e `strange_exchange.json` continuam marcados como patch `"7.42a"` enquanto os arquivos v2 (`heroes`, `souvenirs`, `items`, `routes`, `antiques`) usam `"2026-12-09"`.
- **Templates visuais (`F8`):** `templates/souvenirs`, `templates/antiques` e `templates/items` estão empacotados como recursos Tauri, porém ainda vazios.

## Divergências de Mecânica (Reconciliadas em 3 Camadas)

As três divergências registradas no pacote `01-resumo-tecnico-mecanicas.md` (vídeo *thewondercow*, 18/12/2026, patch 09/12/2026) foram reconciliadas separando explicitamente: **(L1) regra determinística do jogo**, **(L2) estatística empírica** e **(L3) recomendação estratégica**:

| Mecânica | Módulo | L1 — Regra determinística | L2 — Estatística empírica (vídeo 18/12/2026) | L3 — Recomendação |
|---|---|---|---|---|
| **Strange Exchange** | `src/engine/strangeExchange.ts` + `StrangeExchangeTab.tsx` | Custos por nó em `data/strange_exchange.json` (inalterados), fórmula de Cogs `20 + 2p` (ex.: `27 → 28 = 74`), Capstones R8 travados `< 30` pts. | Ordem dos primeiros 24 pts (regressão do autor): `Power 1–3 → Shop 1–4 → Power 4–7 → Resources 1–2 → Fortune 1–4 + Spells 1–4`; `Fortune 5–8` vence ~3% menos; `Survival 1–4` e `Shop 5+` piores espaços. | Aplicar ordem empírica; além dela, sobra sem gastar por padrão ou fallback opcional (`Attack` / `Resources` até R8). |
| **Rerolls & Pin** | `src/engine/reroll.ts` + `src/engine/shopAdvisor.ts` | Preço-base `50g` no Ato 1, `+75g` por ato seguinte (`125g` no 2, `200g` no 3); escala com uso (incremento exato desconhecido → `null`). | Pinar remove ~`1/3` dos slots do contador progressivo de lendários (`+0,2 p.p.` por augment não-lendário visto); reserva de vida ≥`500g` em tiers altos. | Evitar reroll nos Capítulos 1–2; janela de pesca = Capítulo 3 antes do boss com reserva segura; evitar *pin* salvo desconto pesado ou raridade alta necessária e ainda inacessível. |
| **Eldritch / Encore** | `src/engine/eldritchAndBoss.ts` + `BossMinigamesTab.tsx` | Fase Encore (sem Shrine) ativa a partir de Harlequin (tier 4); `evaluateEldritchModifier` retorna `null` quando `damageProfile === "unknown"`. | Eldritch misto: sem penalidade detectável na WR. Eldritch puro: `< 1%` WR por item. Encore `< 5` vidas: `90%+` derrota. Bosses estágio 1–2 com `≥ 3` vidas: ~`85%` sobrevivência. Trade-off de mortes difere entre Harlequin/Puppet King e Insanity. | Misto: comprável se o bônus positivo compensar. Puro: evitar ou contornar via componentes limpos / Cleanser. Controlar vidas do time para entrar no Encore com `≥ 5`. |

## Como rodar no Windows

### Pré-requisitos
- Node.js 18+ (`npm`)
- Rust (`rustup`, `cargo`) + Visual Studio Build Tools (Desktop development with C++)
- WebView2 (nativo no Windows 10/11)

### Desenvolvimento, Validação e Build
```bash
npm install
npm run validate:data # Valida integridade v2 e lista lacunas de data/*.json
npm test              # Roda a suíte Vitest (engine, validação v2 e estado efetivo)
npm run build         # Verifica TypeScript e gera bundle frontend
npm run tauri dev     # Abre o overlay em modo desenvolvimento
npm run tauri build   # Gera instalador .msi / .exe (NSIS)
```

Testes do backend Rust (dentro de `src-tauri/`):
```bash
cargo check
cargo test
```

### Ativando a GSI oficial no Dota 2
1. Abra a aba **Config** no overlay e clique em **Copiar `gamestate_integration_mom_overlay.cfg`**.
2. Na Steam, clique com o botão direito em **Dota 2 → Propriedades → Opções de inicialização** e adicione:
   ```text
   -gamestateintegration
   ```
3. Configure o Dota 2 em **Janela sem Bordas** e use:
   - `Alt + O`: alterna **Modo Combate** (*click-through*) e **Modo Interativo**.
   - `Alt + H`: oculta/exibe o overlay pausando redesenhos.
   - `F8`: captura sob demanda da janela do Dota 2 (template matching + Windows Native OCR).
