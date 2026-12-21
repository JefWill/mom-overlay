use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const GSI_CFG_FILENAME: &str = "gamestate_integration_mom_overlay.cfg";
pub const STEAM_LAUNCH_OPTION: &str = "-gamestateintegration";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GsiInstallResult {
    pub success: bool,
    pub installed_path: Option<String>,
    pub cfg_content: String,
    pub launch_option: String,
    pub message: String,
}

/// Gera o conteúdo oficial do arquivo GSI para o Dota 2 com buffer "0.1".
pub fn build_gsi_cfg_content(port: u16) -> String {
    format!(
        r#""Midway of Madness Overlay"
{{
    "uri"           "http://127.0.0.1:{port}"
    "timeout"       "5.0"
    "buffer"        "0.1"
    "throttle"      "0.1"
    "heartbeat"     "30.0"
    "data"
    {{
        "provider"      "1"
        "map"           "1"
        "player"        "1"
        "hero"          "1"
        "abilities"     "1"
        "items"         "1"
    }}
    "auth"
    {{
        "token"         "mom_overlay_local_v1"
    }}
}}
"#
    )
}

/// Tenta localizar automaticamente a pasta raiz do Dota 2 em caminhos padrão da Steam no Windows.
pub fn detect_dota2_root() -> Option<PathBuf> {
    let candidates = [
        r"C:\Program Files (x86)\Steam\steamapps\common\dota 2 beta",
        r"C:\Program Files\Steam\steamapps\common\dota 2 beta",
        r"D:\SteamLibrary\steamapps\common\dota 2 beta",
        r"E:\SteamLibrary\steamapps\common\dota 2 beta",
        r"F:\SteamLibrary\steamapps\common\dota 2 beta",
    ];

    candidates
        .iter()
        .map(PathBuf::from)
        .find(|p| p.join("game").join("dota").exists())
}

/// Instala o arquivo `gamestate_integration_mom_overlay.cfg` dentro de
/// `<dota_root>/game/dota/cfg/gamestate_integration/`.
pub fn install_gsi_cfg(custom_dota_root: Option<&str>, port: u16) -> GsiInstallResult {
    let cfg_content = build_gsi_cfg_content(port);

    let target_root = match custom_dota_root.map(str::trim).filter(|s| !s.is_empty()) {
        Some(custom) => Some(PathBuf::from(custom)),
        None => detect_dota2_root(),
    };

    let Some(root) = target_root else {
        return GsiInstallResult {
            success: false,
            installed_path: None,
            cfg_content,
            launch_option: STEAM_LAUNCH_OPTION.to_string(),
            message: "Pasta do Dota 2 não encontrada automaticamente. Informe o caminho raiz (ex.: C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta).".to_string(),
        };
    };

    let gsi_dir = resolve_gsi_dir(&root);
    if let Err(err) = fs::create_dir_all(&gsi_dir) {
        return GsiInstallResult {
            success: false,
            installed_path: None,
            cfg_content,
            launch_option: STEAM_LAUNCH_OPTION.to_string(),
            message: format!("Falha ao criar pasta gamestate_integration: {err}"),
        };
    }

    let file_path = gsi_dir.join(GSI_CFG_FILENAME);
    match fs::write(&file_path, &cfg_content) {
        Ok(()) => GsiInstallResult {
            success: true,
            installed_path: Some(file_path.to_string_lossy().to_string()),
            cfg_content,
            launch_option: STEAM_LAUNCH_OPTION.to_string(),
            message: format!(
                "Arquivo GSI instalado com sucesso! Adicione {} nas opções de inicialização do Dota 2 na Steam e reinicie o jogo.",
                STEAM_LAUNCH_OPTION
            ),
        },
        Err(err) => GsiInstallResult {
            success: false,
            installed_path: None,
            cfg_content,
            launch_option: STEAM_LAUNCH_OPTION.to_string(),
            message: format!("Erro ao gravar arquivo .cfg: {err}"),
        },
    }
}

fn resolve_gsi_dir(root: &Path) -> PathBuf {
    // Permite informar tanto a raiz "dota 2 beta" quanto diretamente "gamestate_integration"
    if root.ends_with("gamestate_integration") {
        root.to_path_buf()
    } else if root.ends_with("cfg") {
        root.join("gamestate_integration")
    } else {
        root.join("game")
            .join("dota")
            .join("cfg")
            .join("gamestate_integration")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_valid_gsi_cfg_content() {
        let cfg = build_gsi_cfg_content(4099);
        assert!(cfg.contains("\"http://127.0.0.1:4099\""));
        assert!(cfg.contains("\"buffer\"        \"0.1\""));
        assert!(cfg.contains("\"provider\"      \"1\""));
        assert!(cfg.contains("\"map\"           \"1\""));
        assert!(cfg.contains("\"player\"        \"1\""));
        assert!(cfg.contains("\"hero\"          \"1\""));
        assert!(cfg.contains("\"abilities\"     \"1\""));
        assert!(cfg.contains("\"items\"         \"1\""));
        assert!(cfg.contains("\"token\"         \"mom_overlay_local_v1\""));
    }

    #[test]
    fn resolves_gsi_dir_for_all_supported_roots() {
        let root = Path::new(r"C:\Steam\dota 2 beta");
        assert_eq!(
            resolve_gsi_dir(root),
            root.join("game")
                .join("dota")
                .join("cfg")
                .join("gamestate_integration")
        );

        let cfg_dir = Path::new(r"C:\Steam\dota 2 beta\game\dota\cfg");
        assert_eq!(
            resolve_gsi_dir(cfg_dir),
            cfg_dir.join("gamestate_integration")
        );

        let gsi_dir = Path::new(r"C:\Steam\dota 2 beta\game\dota\cfg\gamestate_integration");
        assert_eq!(resolve_gsi_dir(gsi_dir), gsi_dir.to_path_buf());
    }
}
