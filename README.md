# MoM Overlay — Dota 2 Midway of Madness (Patch 7.42a/7.42b)

Overlay desktop leve e **100% VAC-Safe** construído com **Tauri v2 (Rust)** + **React / TypeScript / Tailwind CSS** para o modo PvE *Midway of Madness* (Dark Carnival Act II).

## Garantias VAC-Safe

- Zero leitura de memória de `dota2.exe` ou DLLs.
- Zero injeção de DLL ou hooks gráficos DirectX/Vulkan.
- Zero modificação de arquivos do cliente Dota 2.
- Zero automação de mouse/teclado ou macros.
- Execução 100% externa sobre o Dota 2 em modo **Janela sem Bordas** + integração oficial **Game State Integration (GSI)** e captura sob demanda (`F8`).

## Como rodar no Windows

### Pré-requisitos
- Node.js 18+ (`npm`)
- Rust (`rustup`, `cargo`) + Visual Studio Build Tools (Desktop development with C++)
- WebView2 (já nativo no Windows 10/11)

### Desenvolvimento e Build
```bash
npm install
npm test            # Roda a suíte Vitest do motor de recomendação
npm run tauri dev   # Abre o overlay em modo desenvolvimento
npm run tauri build # Gera instalador .msi / .exe (NSIS)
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
