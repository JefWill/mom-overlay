# Handoff — MoM Overlay (`JefWill/mom-overlay`)

Documento de continuidade técnica para que outra IA (ou desenvolvedor) retome o projeto imediatamente sem perder contexto.

**Última atualização:** `2026-12-21`
**Repositório local:** `D:\dota2overlay\mom-overlay`
**Remoto privado:** `https://github.com/JefWill/mom-overlay`
**Branch ativa:** `feat/visual-hud-v2-alpha-ux` (sem merge na `main` e sem PR ainda)

---

## 1. Regras inegociáveis

1. **Operação 100% externa (redução de risco):** zero leitura de memória de `dota2.exe`, zero injeção de DLL, zero hooks DirectX/Vulkan, zero modificação do cliente (apenas o `.cfg` oficial GSI) e zero automação de mouse/teclado/macros. Não usar garantia absoluta "100% VAC-Safe" na documentação.
2. **Zero dados inventados:** onde não houver fonte primária ou evidência visual inequívoca, manter `null`, `"unknown"` ou `"unverified"` (nunca preencher custos, slots, roles, pools ou receitas por memória do Dota normal).
3. **Separação estrita:** catálogos determinísticos (`heroes.json`, `souvenirs.json`, `items.json`, `antiques.json`) **nunca** contêm win rate, delta, sample runs ou pares — essas métricas ficam apenas em `routes.json`.
4. **3 camadas nas mecânicas:** separar sempre `L1 regra` (mecânica determinística), `L2 empírico` (regressão do vídeo *thewondercow* 18/12/2026) e `L3 recomendação` (heurística opt-in/explicável na UI).
5. **Privacidade / git limpo:** nunca commitar screenshots, crops, `catalog.json` bruto baixado, binários, instaladores, `.cfg` com token ou payloads GSI brutos.
6. **Ambiente Windows no disco `D:`:** PowerShell 5.1 (sem `&&`/`||`, usar `;` e checar `$LASTEXITCODE`) e usar **`npm.cmd`** (ExecutionPolicy bloqueia `npm.ps1`). Sempre configurar antes de rodar `node`/`npm`/`cargo`:
   ```powershell
   $env:RUSTUP_HOME = "D:\Ferramentas\Rust\.rustup"
   $env:CARGO_HOME = "D:\Ferramentas\Rust\.cargo"
   $env:npm_config_cache = "D:\Ferramentas\npm-cache"
   $env:npm_config_prefix = "D:\Ferramentas\npm-global"
   $env:PATH = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";D:\Ferramentas\Rust\.cargo\bin;D:\Ferramentas\nodejs"
   ```

---

## 2. Histórico de branches

| Branch | Base / Topo | Resumo |
|---|---|---|
| `main` | `d9d4fd0` | Build inicial Windows (Tauri v2 + Rust) |
| `fix/p0-data-gsi-vision-hardening` | `915d2d8..efc3f8e` | Validação unificada, GSI endurecida (token/timeout/redação), `templates/` como recurso Tauri, Vision v2 coordinator, override manual × GSI, trava de ouro/reserva na loja, CI |
| `feat/data-v2-vertical-slice` | `c3e40a7..00b7c68` | Schema v2, 31 heróis canônicos (12 fantasmas removidos), catálogos mínimos `souvenirs.json`/`items.json`, vertical slice (Kunkka, LC, Sniper), `unknown_pool` |
| `feat/data-v2-antiques-reconciliation` | `1f657c8..321bcea` | Snapshot legado `data/legacy/antiques-7.42a.snapshot.json`, `antiques.json` v2 (24 reconciliadas + 6 `unverified`), pools `allowed_antiques` verificados (Kunkka `15`, LC `17`, Sniper `18` — grade de 8 colunas no Slide 2) |
| **`feat/visual-hud-v2-alpha-ux`** | `a5d0ad4..HEAD` | **HUD Visual v2**, fechamento dos 2 `unverified_icon` (`watchers_gaze`, `treads_of_ermacor`), modo compacto `1366×768`, normalização de aliases GSI, preservação do último JSON GSI *in-game*, **18 builds dinâmicas por Souvenir**, **19 itens com custos verificados**, **3 mecânicas reconciliadas em 3 camadas** (`8×8`, Reroll/Pin, Eldritch/Encore) |

---

## 3. Baseline verificado (atual)

- **`npm.cmd run validate:data`:** **0 `hardErrors`**, `95 knownGaps`
  - Roster: `31` heróis canônicos (`kunkka`, `legion_commander`, `sniper` verificados; `28` `unverified`).
  - Pools `allowed_antiques` verificados: `kunkka` (`15`), `legion_commander` (`17`), `sniper` (`18`).
  - Antiguidades reconciliadas: `24` (`augment_slots: null`, `roles: null`); fora do slice: `6` `unverified` (`book_of_the_dead`, `devils_will`, `force_boots`, `princes_knife`, `trickster_cloak`, `trident`).
  - Itens normais com `cost: null`: **`0`** (`19` itens verificados em `data/items.json`).
  - Itens passivos de `augments.json` fora do catálogo: **`0`** (`kaya_and_yasha` renomeado para `yasha_and_kaya`).
  - `unverified_icon` nas rotas principais: **`0`** (2 slots em `souvenir_builds`: `item_armlet` em Kunkka linha 4 e `item_hurricane_pike` em Sniper linha 3).
- **`npm.cmd test` (Vitest):** `8/8` arquivos, **`45/45` testes passando**.
- **`npm.cmd run build` (`tsc && vite build`):** verde (`dist/assets/index-*.js` ~`382 kB`).
- **`cargo check` / `cargo test` (`src-tauri/`):** `0` warnings, **`23/23` testes passando** (última execução antes dos commits apenas de frontend/dados).

---

## 4. Fontes externas locais (fora do git)

- **Pacote das 93 cheat sheets (1920×1080):** `D:\dota2overlay\pacote-ia-midway-of-madness\pacote-ia-midway\`
  - `01-resumo-tecnico-mecanicas.md`: resumo do vídeo *thewondercow* (18/12/2026, patch 09/12/2026)
  - `02-indice-herois.csv`: lista canônica dos 31 heróis
  - `imagens/NN-heroi-slideN.jpg`: 3 slides por herói (Slide 2 = `Available Antiques` com **8 colunas/linha**; Slide 3 = top 12 starting souvenirs + core items + augment to chase)
- **Catálogo público do Antique Tracker:** `https://mom.thewondercow.workers.dev/assets/catalog.json` (`ver: 20261220150815`, `built: 2026-12-20`) — já usado como fonte pública para pools, receitas e custos (não commitar o JSON bruto).

---

## 5. Playtest real concluído (Dota 2 em inglês, `1366×768` @ `100%`, **VITÓRIA Puppet King Tier 5**)

- **GSI ao vivo comprovada:** `CONECTADO` → atualização de ouro e inventário em tempo real → auto-check **`2/4`** (`Watcher's Gaze` + `Satanic`) na barra fixa → `Vambrace` marcado e `Treads of Ermacor (1/2)` / `Apex (1/2)` destacados automaticamente → transição para **`EXPIRADO`** após `45s` sem heartbeat.
- **Esquema real confirmado no payload GSI redigido (`dark_carnival`):**
  - `hero.name`: `"npc_dota_hero_legion_commander"`
  - `player.gold` / `gold_unreliable`: valor numérico exato
  - `items.slot0..8`, `stash0..5`, `neutral0`: aliases confirmados (`item_boots`, `item_dc_vambrace`, `item_lifesteal`, `item_reaver`)
  - `items.neutral0`: `"item_dark_carnival_souvenir_activator"` (**souvenir individual NÃO vem no GSI** — manter seletor manual + futuro `F8`)
  - `map.customgamename`: termina em `game\dota_addons\dark_carnival`
  - `auth.token`, `player.accountid`, `player.steamid`: `"[REDACTED]"`
  - **Bug menor descoberto:** `player.name` **ainda não está sendo redigido** no debug JSON.
- **Decisão do usuário:** Dota 2 será usado em **inglês** (não investir em OCR/tradução PT-BR).
- **Logging atual:** apenas `tracing_subscriber::fmt()` no terminal (`src-tauri/src/lib.rs:437`). `AppData\Roaming\com.momoverlay.dota2\` salva `config.json` (e `rois.json` quando calibrado).

---

## 6. Próximos passos priorizados para a próxima IA

### Prioridade 1 — Polimentos rápidos (15–30 min)
1. Corrigir `getMonogram("Arcanist's Armor")` em `src/lib/icons.ts` (hoje retorna `AS` por separar no apóstrofo; deve retornar `AA`).
2. Redigir `player.name` em `src-tauri/src/gsi/models.rs` (`redact_gsi_value`) e adicionar teste unitário Rust.
3. Adicionar log leve em arquivo em `AppData\Roaming\com.momoverlay.dota2\logs\` (`session.log` + `last_gsi_ingame_redacted.json`, sempre redigido) e botão **"Abrir pasta de logs"** na aba `Config`.
4. Adicionar `armlet` (`item_armlet`) e `hurricane_pike` (`item_hurricane_pike`) em `data/items.json` a partir de `catalog.json` para fechar os últimos 2 `unverified_icon` dentro de `souvenir_builds` (Kunkka linha 4 `skeletal_grimoire` e Sniper linha 3 `gatling_core`).
5. Em `src/components/PinnedBuildStrip.tsx` / `RunAdvisorTab.tsx`, mostrar custo dos core items usando `getItemCost(id)` (`src/engine/itemCosts.ts`).

### Prioridade 2 — Expandir roster de 3 → 31 heróis
1. Reconciliar as **6 antiguidades fora do slice** em `data/antiques.json` (`book_of_the_dead`, `devils_will`, `force_boots`, `princes_knife`, `trickster_cloak`, `trident`) + `wand_of_the_brine` via `catalog.json`.
2. Migrar os **28 heróis restantes** em 4 lotes de 7 (pode usar subagentes em paralelo com ownership separado):
   - `allowed_antiques` nominal conferindo `catalog.json` **e** o recorte ampliado do Slide 2 (grade de 8 colunas/linha!).
   - Souvenirs em `data/souvenirs.json`, itens normais faltantes em `data/items.json` e `souvenir_builds` em `data/routes.json`.
   - Sempre rodar `npm.cmd run validate:data` após cada lote (`hardErrors: 0`).
3. Confirmar via captura GSI real: `gsi_name` de `bex_and_bogg` e `largo`.
4. Confirmar no jogo (sem chute): `augment_slots` e `roles` das antiguidades, lista dos 9 heróis `starter` vs `100` Cogs.

### Prioridade 3 — Visão Computacional (`F8`) *(depende de prints limpos em inglês)*
- Coletar ~15–20 capturas limpas em `1366×768` @ `100%` (Dota em inglês, overlay oculto com `Alt + H`).
- Evoluir `src-tauri/src/vision/mod.rs` de `full_roi` para recorte individual por slot da loja e das 3 cartas de souvenir.
- Recortar templates para `templates/{souvenirs,antiques,items}/` e medir precisão offline (Top-1 ≥ 90%, falso positivo auto-aceito ≤ 2%).

### Prioridade 4 — Merge, CI e Instalador Windows v1.0
- Revisar e fazer merge das branches na `main`, confirmar CI verde (`.github/workflows/ci.yml`).
- Gerar instalador atualizado via `npm.cmd run tauri build` (`.exe` NSIS / `.msi`).

---

## 7. Checklist de validação antes de cada commit/push

```powershell
Set-Location "D:\dota2overlay\mom-overlay"
npm.cmd run validate:data
npm.cmd test
npm.cmd run build
Set-Location "D:\dota2overlay\mom-overlay\src-tauri"
cargo check
cargo test
```
