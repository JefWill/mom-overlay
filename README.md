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
- **Vertical slice verificado por imagem:** **Kunkka**, **Legion Commander** e **Sniper** (Slide 2 e Slide 3 conferidos visualmente).
  - Contagens observadas de `Available Antiques` (Slide 2): Kunkka (`14`), Legion Commander (`15`), Sniper (`16`).
  - `data/souvenirs.json`: souvenirs observados nos 3 heróis (`scope: "unknown"`).
  - `data/items.json`: 14 itens normais visualmente inequívocos (`cost: null`, `has_active_cooldown: null`, `gsi_name: null`).
  - `data/routes.json`: 3 builds empíricas (`Captain's Wheel`, `Stonehall Gauntlet`, `Training Scope`), preservando amostras arredondadas como texto aproximado (`"1.2k runs"`, `"1.3k runs"`, `"2.2k runs"` com `souvenir_runs_exact: null`).
- **Demais 28 heróis:** mantidos em `heroes.json` de forma mínima e explícita como `unverified`, sem souvenirs, atributos, custos de desbloqueio ou antiguidades inventadas.

## Lacunas de Dados Abertas

Execute `npm run validate:data` para listar automaticamente as inconsistências e lacunas atuais:

- **Pool nominal `allowed_antiques`:** `null` (`allowed_antiques_status: "unverified"`) para todos os 31 heróis. Engine e UI exibem aviso **"Pool de Antiguidades não verificado"** em vez de bloquear itens silenciosamente.
- **Heróis fora do slice:** 28 heróis sem souvenirs, sem build empírica e sem atributos verificados.
- **`gsi_name` desconhecido:** `bex_and_bogg` e `largo` aguardam captura GSI ao vivo.
- **Custos de itens normais:** todos os 14 itens em `data/items.json` estão com `cost: null` (sem fonte primária de preço no pacote).
- **Ícones não verificados (`unverified_icon`):**
  - `15-legion-commander-slide3.jpg row 2 (Stonehall Gauntlet), core item #1`
  - `24-sniper-slide3.jpg row 4 (Training Scope), core item #2`
- **Arquivos legados não reconciliados:** `antiques.json`, `augments.json` e `strange_exchange.json` continuam marcados como patch `"7.42a"` enquanto os arquivos v2 usam `"2026-12-09"`.
- **Templates visuais (`F8`):** `templates/souvenirs`, `templates/antiques` e `templates/items` estão empacotados como recursos Tauri, porém ainda vazios.

## Divergências de Mecânica Documentadas (Próxima Rodada)

As lógicas abaixo **não** foram alteradas nesta rodada do vertical slice; ficam registradas para reconciliação dedicada com fonte primária:

1. **Strange Exchange (`src/engine/strangeExchange.ts`):** `01-resumo-tecnico-mecanicas.md` aponta ordem ótima até 24 pts como `Power → Shop 4 → Power 7 → Resources 2 → Fortune 4 + Spells 4` (evitando `Survival 1–4`, `Fortune 5–8` e `Shop 5+`), divergindo da heurística atual (`Power 1–3 → Shop 1–4 → stylePrimary`).
2. **Rerolls (`src/engine/shopAdvisor.ts`):** o resumo técnico relata custo base `50` no Ato 1, `+75` por ato e penalidade indireta do *pin* na progressão de lendárias (`+0.2 p.p.` por augment não-lendário visto).
3. **Eldritch / Encore (`src/engine/eldritchAndBoss.ts` / `difficulty.ts`):** o resumo técnico relata ausência de penalidade detectável de win rate em Eldritch misto (positivo + Eldritch) e `90%+` de derrota ao entrar na Fase Encore com `< 5` vidas do time.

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
