//! 本地状态：设置、账号与凭据（凭据放系统 keyring，磁盘状态文件不含 token）。

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
const KEYRING_SERVICE: &str = "HungerCat.HCMCL.CLI.v1";
const STATE_FILE: &str = "cli-state.json";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub game_dir: String,
    pub memory_mb: u32,
    pub java_path: String,
    pub download_mirror: String,
    pub max_concurrent: usize,
    pub selected_version_id: String,
    pub language: String,
}

fn default_game_dir() -> String {
    if let Some(home) = dirs::home_dir() {
        if cfg!(windows) {
            if let Some(appdata) = dirs::data_dir() {
                return appdata.join(".minecraft").to_string_lossy().into_owned();
            }
        }
        return home.join(".minecraft").to_string_lossy().into_owned();
    }
    ".minecraft".to_string()
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            game_dir: default_game_dir(),
            memory_mb: 4096,
            java_path: String::new(),
            download_mirror: "official".into(),
            max_concurrent: 8,
            selected_version_id: String::new(),
            language: "zh-CN".into(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    /// offline / microsoft / yggdrasil
    pub kind: String,
    pub name: String,
    pub uuid: String,
    #[serde(default)]
    pub server: String,
    #[serde(default)]
    pub expires_at: u64,
    #[serde(default, skip_serializing)]
    pub access_token: String,
    #[serde(default, skip_serializing)]
    pub refresh_token: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AppState {
    pub settings: Settings,
    pub accounts: Vec<Account>,
    pub selected_account_id: String,
}

pub fn data_root(arg: Option<String>) -> PathBuf {
    if let Some(dir) = arg {
        return PathBuf::from(dir);
    }
    if let Ok(dir) = std::env::var("HCMCL_CLI_DATA") {
        if !dir.trim().is_empty() {
            return PathBuf::from(dir);
        }
    }
    if let Some(base) = dirs::data_dir() {
        return base.join("hcmcl-cli");
    }
    PathBuf::from(".hcmcl-cli")
}

fn safe(input: &str, max: usize) -> String {
    input
        .chars()
        .filter(|c| !c.is_control() || *c == ' ')
        .take(max)
        .collect::<String>()
        .trim()
        .to_string()
}

pub fn load(root: &Path) -> AppState {
    let _ = fs::create_dir_all(root);
    let path = root.join(STATE_FILE);
    let state_existed = path.is_file();
    let mut state: AppState = fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str::<AppState>(&s).ok())
        .unwrap_or_default();
    // 仅在首次没有 cli-state.json 时导入一次桌面版设置安全子集，之后不覆盖 CLI 自己的设置。
    if !state_existed {
        if let Some(desktop) = fs::read_to_string(root.join("storage-state.json"))
            .ok()
            .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        {
            if let Some(settings) = desktop.get("settings") {
                if let Some(v) = settings.get("gameDir").and_then(|v| v.as_str()) {
                    if !v.is_empty() {
                        state.settings.game_dir = v.to_string();
                    }
                }
                if let Some(v) = settings.get("memoryMb").and_then(|v| v.as_u64()) {
                    state.settings.memory_mb = v.clamp(256, 1_048_576) as u32;
                }
                if let Some(v) = settings.get("javaPath").and_then(|v| v.as_str()) {
                    state.settings.java_path = v.to_string();
                }
                if let Some(v) = settings.get("downloadMirror").and_then(|v| v.as_str()) {
                    if v == "bmclapi" {
                        state.settings.download_mirror = "bmclapi".into();
                    }
                }
            }
        }
    }
    for acc in &mut state.accounts {
        if acc.access_token.is_empty() {
            acc.access_token = keyring_get(&format!("access:{}", acc.id)).unwrap_or_default();
        }
        if acc.refresh_token.is_empty() {
            acc.refresh_token = keyring_get(&format!("refresh:{}", acc.id)).unwrap_or_default();
        }
    }
    if state.settings.game_dir.trim().is_empty() {
        state.settings.game_dir = default_game_dir();
    }
    if state.settings.memory_mb < 256 {
        state.settings.memory_mb = 4096;
    }
    if state.settings.max_concurrent == 0 || state.settings.max_concurrent > 64 {
        state.settings.max_concurrent = 8;
    }
    state
}

pub fn save(root: &Path, state: &AppState) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| format!("无法创建数据目录：{e}"))?;
    for acc in &state.accounts {
        if !acc.access_token.is_empty() {
            let _ = keyring_set(&format!("access:{}", acc.id), &acc.access_token);
        }
        if !acc.refresh_token.is_empty() {
            let _ = keyring_set(&format!("refresh:{}", acc.id), &acc.refresh_token);
        }
    }
    let path = root.join(STATE_FILE);
    let json = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| format!("保存状态失败：{e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

fn keyring_get(key: &str) -> Option<String> {
    keyring::Entry::new(KEYRING_SERVICE, key)
        .ok()?
        .get_password()
        .ok()
        .filter(|v| !v.is_empty())
}

fn keyring_set(key: &str, value: &str) -> Result<(), String> {
    keyring::Entry::new(KEYRING_SERVICE, key)
        .map_err(|_| "无法访问系统安全存储".to_string())?
        .set_password(value)
        .map_err(|_| "写入系统安全存储失败".to_string())
}

pub fn offline_uuid(name: &str) -> String {
    // 与 HCMCL / Java 离线模式一致：md5("OfflinePlayer:<name>") 设 v3 位，32 位十六进制无横线。
    let mut bytes = md5::compute(format!("OfflinePlayer:{name}").as_bytes()).0;
    bytes[6] = (bytes[6] & 0x0f) | 0x30;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

pub fn clean_name(input: &str) -> Result<String, String> {
    let name = safe(input, 16);
    if name.is_empty() {
        return Err("名称不能为空".into());
    }
    if name.chars().count() > 16 || name.chars().any(|c| c.is_whitespace() || c == '/' || c == '\\') {
        return Err("名称需为 1–16 个非空白字符".into());
    }
    Ok(name)
}

pub fn join_uuid(raw: &str) -> String {
    let hex: String = raw.chars().filter(|c| c.is_ascii_hexdigit()).collect();
    if hex.len() == 32 {
        format!(
            "{}-{}-{}-{}-{}",
            &hex[0..8],
            &hex[8..12],
            &hex[12..16],
            &hex[16..20],
            &hex[20..32]
        )
    } else {
        raw.to_string()
    }
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_uuid_matches_hcmcl() {
        assert_eq!(offline_uuid("Notch"), "b50ad385829d3141a2167e7d7539ba7f");
    }

    #[test]
    fn clean_name_rejects_blank_and_too_long() {
        assert!(clean_name("   ").is_err());
        assert!(clean_name("a b").is_err());
        assert!(clean_name("12345678901234567").unwrap().chars().count() <= 16);
        assert_eq!(clean_name("  Steve  ").unwrap(), "Steve");
    }
}

pub fn uuid_dash(raw: &str) -> String {
    let hex: String = raw.chars().filter(|c| c.is_ascii_hexdigit()).collect();
    if hex.len() == 32 {
        format!("{}-{}-{}-{}-{}", &hex[0..8], &hex[8..12], &hex[12..16], &hex[16..20], &hex[20..32])
    } else {
        raw.to_string()
    }
}
