# Templates de Ícones (Visão Computacional Sob Demanda — F8)

O pipeline de reconhecimento visual (`src-tauri/src/vision/matcher.rs`) utiliza **Perceptual Hashing (dHash 8×8)** sobre os ícones recortados, tornando a detecção **imune ao idioma do cliente Dota 2**.

## Estrutura de Pastas

Coloque os ícones em `.png` (ou `.jpg`) usando exatamente o mesmo `id` definido nos arquivos em `data/`:

```text
templates/
├── souvenirs/   # Ex.: feast_and_grow.png, captains_wheel.png, training_scope.png
├── antiques/    # Ex.: spell_prism.png, trickster_cloak.png, princes_knife.png
└── items/       # Ex.: aghanims_scepter.png, octarine_core.png, euls_scepter.png
```

## Como extrair os ícones (2 opções)

1. **Via Source 2 Viewer (recomendado):** abra os arquivos `.vpk` do Dota 2 (`game/dota/pak01_dir.vpk`), exporte os ícones dos itens/antiguidades/souvenirs do evento Dark Carnival em PNG e renomeie conforme o `id` de `data/antiques.json`.
2. **Via captura única em jogo:** abra uma partida solo no nível 1 (*Clown*), recorte o ícone da vitrine da loja ou do draft de Souvenirs (sem texto ao redor) e salve na subpasta correspondente.

Se a confiança (`confidence`) de uma detecção ficar abaixo de **75%**, o HUD exibe automaticamente um seletor de correção em **1 clique**.
