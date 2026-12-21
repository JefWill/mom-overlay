# MoM Overlay — Dota 2 Midway of Madness (Patch 7.42a/7.42b)

Overlay desktop leve construído com **Tauri v2 (Rust)** + **React / TypeScript / Tailwind CSS** para o modo PvE *Midway of Madness* (Dark Carnival Act II).

## Desenho Externo e Redução de Risco

Este projeto foi projetado para operar externamente sobre o Dota 2 em modo **Janela sem Bordas**:

- Sem leitura de memória de `dota2.exe` ou DLLs.
- Sem injeção de DLL ou hooks gráficos DirectX/Vulkan.
- Sem modificação de arquivos internos do cliente Dota 2 (usa apenas o `.cfg` oficial de Game State Integration).
- Sem automação de mouse/teclado ou macros.
- Integração exclusivamente via **Game State Integration (GSI)** oficial (`127.0.0.1:4099`) e captura sob demanda (`F8`).

> **Aviso:** nenhuma ferramenta externa pode garantir decisões futuras da Valve ou políticas anti-cheat. Use por sua conta e risco.

## Lacunas de Dados Abertas (Aguardando OCR / Fonte Primária)

Execute `npm run validate:data` para listar automaticamente as inconsistências atuais sem mascará-las:

- **Roster de heróis:** `data/heroes.json` ainda precisa de reconciliação com as *cheat sheets* / fonte primária (12 heróis divergentes por lado na revisão independente).
- **Rotas curadas:** `data/routes.json` cobre atualmente 11 dos 31 heróis (20 heróis sem rota dedicada).
- **Catálogo de itens normais:** 12 itens citados em rotas e 9 itens em `augments.json` (`passive_or_no_cooldown_items`) ainda não estão catalogados em `data/antiques.json`.
- **Proveniência:** os 5 arquivos em `data/` ainda não possuem metadados `provenance` verificados (`verification_status: "verified"`).
- **Templates visuais (`F8`):** `templates/souvenirs`, `templates/antiques` e `templates/items` estão empacotados como recursos Tauri, porém ainda vazios — a visão de ícones permanece inativa até serem populados (OCR nativo e Modo Manual funcionam normalmente).

## Como rodar no Windows

### Pré-requisitos
- Node.js 18+ (`npm`)
- Rust (`rustup`, `cargo`) + Visual Studio Build Tools (Desktop development with C++)
- WebView2 (nativo no Windows 10/11)

### Desenvolvimento, Validação e Build
```bash
npm install
npm run validate:data # Valida integridade e lista lacunas de data/*.json
npm test              # Roda a suíte Vitest (engine, validação de dados e estado efetivo)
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
