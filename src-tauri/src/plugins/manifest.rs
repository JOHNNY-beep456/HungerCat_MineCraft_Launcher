//! 插件 manifest 的解析与校验。规则与 `packages/plugin-manifest` 保持一致，
//! 外部插件不能占用内置命名空间、数据目录与 Windows 保留文件名。

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub(crate) const API_VERSION: u32 = 1;
pub(crate) const MAX_PACKAGE_BYTES: u64 = 20 * 1024 * 1024;
pub(crate) const MAX_ENTRY_BYTES: u64 = 20 * 1024 * 1024;
pub(crate) const MAX_UNCOMPRESSED_BYTES: u64 = 64 * 1024 * 1024;
pub(crate) const MAX_ARCHIVE_ENTRIES: usize = 2000;
pub(crate) const MAX_PERMISSIONS: usize = 64;

const ALLOWED_PERMISSIONS: &[&str] = &[
    "accounts:read",
    "accounts:write",
    "versions:read",
    "versions:install",
    "versions:launch",
    "instances:manage",
    "resources:search",
    "modpack:import",
    "modpack:export",
    "files:gameDir",
    "files:pick",
    "storage:own",
    "storage:secret",
    "ui:toast",
    "ui:openExternal",
    "system:read",
];

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Author {
    pub name: String,
    #[serde(default)]
    pub url: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Entry {
    #[serde(rename = "type")]
    pub kind: String,
    pub page: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Page {
    pub id: String,
    pub title_key: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub order: Option<i64>,
    pub entry: String,
    #[serde(default)]
    pub r#protected: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Home {
    pub id: String,
    pub entry: String,
    #[serde(default)]
    pub priority: Option<i64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Settings {
    pub id: String,
    pub title_key: String,
    #[serde(default)]
    pub schema: Vec<Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Command {
    pub id: String,
    pub title_key: String,
    #[serde(default)]
    pub capability: Option<String>,
    #[serde(default)]
    pub args: Value,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Theme {
    pub id: String,
    pub name: String,
    pub entry: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Contributions {
    pub pages: Vec<Page>,
    pub home: Vec<Home>,
    pub settings: Vec<Settings>,
    pub commands: Vec<Command>,
    pub themes: Vec<Theme>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Network {
    pub origins: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Engines {
    #[serde(default)]
    pub launcher: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Manifest {
    pub schema_version: u32,
    pub id: String,
    pub name: String,
    pub version: String,
    pub api_version: u32,
    pub description: String,
    pub author: Author,
    pub license: String,
    #[serde(default)]
    pub repository: Option<String>,
    #[serde(default)]
    pub homepage: Option<String>,
    #[serde(default)]
    pub engines: Option<Engines>,
    pub entry: Entry,
    #[serde(default)]
    pub contributes: Contributions,
    #[serde(default)]
    pub permissions: Vec<String>,
    #[serde(default)]
    pub network: Network,
}

impl Manifest {
    pub(crate) fn allows(&self, permission: &str) -> bool {
        self.permissions.iter().any(|item| item == permission)
            || permission.starts_with("net:origins:")
                && self
                    .network
                    .origins
                    .iter()
                    .any(|origin| permission == format!("net:origins:{origin}"))
    }
}

pub(super) fn id_ok(value: &str) -> bool {
    let bytes = value.as_bytes();
    (3..=128).contains(&bytes.len())
        && !value.contains("..")
        && !value.starts_with("hcmcl.")
        && !matches!(value, "data" | "registry.json")
        && relative_path_ok(value)
        && bytes
            .first()
            .is_some_and(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        && bytes
            .last()
            .is_some_and(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        && bytes
            .iter()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'.' || *b == b'-')
}

pub(super) fn semver_ok(value: &str) -> bool {
    value.len() <= 64 && semver::Version::parse(value).is_ok()
}

pub(crate) fn relative_path_ok(value: &str) -> bool {
    if value.is_empty()
        || value.len() > 1024
        || value.starts_with('/')
        || value.contains('\\')
        || value.contains(':')
    {
        return false;
    }
    let parts = value.split('/').collect::<Vec<_>>();
    parts.len() <= 64
        && parts.iter().all(|part| {
            let stem = part
                .split('.')
                .next()
                .unwrap_or("")
                .trim_end()
                .to_ascii_uppercase();
            !part.is_empty()
                && !part.ends_with([' ', '.'])
                && part.len() <= 255
                && !part.chars().any(char::is_control)
                && !part.contains(['<', '>', '"', '|', '?', '*', '#', '%'])
                && !matches!(
                    stem.as_str(),
                    "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
                )
                && !["COM", "LPT"].iter().any(|prefix| {
                    stem.strip_prefix(prefix)
                        .is_some_and(|n| n.chars().count() == 1 && "0123456789¹²³".contains(n))
                })
        })
}

fn origin_ok(value: &str) -> bool {
    // 来源将直接写入 CSP。URL 解析器也接受通配符等字符，这里只接受精确主机。
    value.len() <= 512
        && value.starts_with("https://")
        && url::Url::parse(value).is_ok_and(|url| {
            url.origin().ascii_serialization() == value
                && url.host_str().is_some_and(|host| {
                    !host.ends_with('.')
                        && host != "localhost"
                        && !host.ends_with(".localhost")
                        && host
                            .bytes()
                            .all(|b| b.is_ascii_alphanumeric() || b".-:[]".contains(&b))
                })
        })
}

fn permission_ok(value: &str) -> bool {
    if value.len() > 512 {
        return false;
    }
    if let Some(origin) = value.strip_prefix("net:origins:") {
        return origin_ok(origin);
    }
    ALLOWED_PERMISSIONS.contains(&value)
}

fn url_ok(value: &str) -> bool {
    value.starts_with("https://") && value.len() <= 512 && !value.chars().any(char::is_whitespace)
}

/// 校验一个 JSON 文档；成功时返回强类型 manifest。
pub(crate) fn parse(value: &Value) -> Result<Manifest, Vec<String>> {
    let mut errors = Vec::new();
    let mut manifest: Manifest = match serde_json::from_value(value.clone()) {
        Ok(manifest) => manifest,
        Err(error) => return Err(vec![format!("manifest 结构无效: {error}")]),
    };
    if manifest.schema_version != 1 {
        errors.push("schemaVersion 必须为 1".into());
    }
    if !id_ok(&manifest.id) {
        errors.push("id 必须是反域名格式".into());
    }
    if manifest.name.trim().is_empty()
        || manifest.name.len() > 128
        || manifest.name.chars().any(char::is_control)
    {
        errors.push("name 无效".into());
    }
    if !semver_ok(&manifest.version) {
        errors.push("version 必须是 semver".into());
    }
    if manifest.api_version != API_VERSION {
        errors.push(format!("apiVersion 必须为 {API_VERSION}"));
    }
    if manifest.description.is_empty() || manifest.description.len() > 4096 {
        errors.push("description 无效".into());
    }
    if manifest.license.is_empty() || manifest.license.len() > 128 {
        errors.push("license 必填".into());
    }
    if manifest.author.name.is_empty() || manifest.author.name.len() > 128 {
        errors.push("author.name 无效".into());
    }
    if manifest
        .engines
        .as_ref()
        .and_then(|e| e.launcher.as_ref())
        .is_some_and(|s| s.is_empty() || s.len() > 64)
    {
        errors.push("engines.launcher 无效".into());
    }
    if manifest
        .repository
        .as_deref()
        .is_some_and(|value| !url_ok(value))
    {
        errors.push("repository 必须是 https".into());
    }
    if manifest
        .homepage
        .as_deref()
        .is_some_and(|value| !url_ok(value))
    {
        errors.push("homepage 必须是 https".into());
    }
    if manifest.entry.kind != "web" || !relative_path_ok(&manifest.entry.page) {
        errors.push("entry 必须是 web 相对入口".into());
    }
    if manifest.permissions.len() > MAX_PERMISSIONS {
        errors.push("permissions 超过上限".into());
    }
    for permission in &manifest.permissions {
        if !permission_ok(permission) {
            errors.push(format!("权限无效: {permission}"));
        } else if let Some(origin) = permission.strip_prefix("net:origins:") {
            // CE v1 也允许直接在权限数组里声明来源。合并后授权对话框和 CSP 共用这份清单。
            if !manifest.network.origins.iter().any(|o| o == origin) {
                manifest.network.origins.push(origin.into());
            }
        }
    }
    if manifest.network.origins.len() > 32 {
        errors.push("网络源超过上限".into());
    }
    for origin in &manifest.network.origins {
        if !origin_ok(origin) {
            errors.push(format!("网络源无效: {origin}"));
        }
    }
    if manifest.contributes.pages.len() + manifest.contributes.home.len() > 64
        || manifest.contributes.home.len() > 8
    {
        errors.push("插件页面过多".into());
    }
    if manifest.contributes.settings.len() > 32
        || manifest.contributes.commands.len() > 64
        || manifest.contributes.themes.len() > 32
    {
        errors.push("插件扩展项过多".into());
    }
    for entry in manifest.entries() {
        if !matches!(
            std::path::Path::new(entry)
                .extension()
                .and_then(|e| e.to_str()),
            Some("html" | "htm")
        ) {
            errors.push("插件入口必须为 HTML".into());
        }
    }
    let mut ids = std::collections::BTreeSet::new();
    let mut unique = |id: &str, label: &str, errors: &mut Vec<String>| {
        if !id.as_bytes().first().is_some_and(u8::is_ascii_alphanumeric)
            || id.len() > 128
            || !id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-')
        {
            errors.push(format!("{label} id 无效"));
        } else if !ids.insert(id.to_owned()) {
            errors.push(format!("{label} id 重复: {id}"));
        }
    };
    for page in &manifest.contributes.pages {
        unique(&page.id, "pages", &mut errors);
        if page.r#protected
            || page.title_key.is_empty()
            || page.title_key.len() > 128
            || page
                .icon
                .as_deref()
                .is_some_and(|icon| icon.is_empty() || icon.len() > 64)
            || !relative_path_ok(&page.entry)
        {
            errors.push(format!("页面 {} 字段无效", page.id));
        }
    }
    for home in &manifest.contributes.home {
        unique(&home.id, "home", &mut errors);
        if !relative_path_ok(&home.entry) {
            errors.push(format!("主页 {} 入口无效", home.id));
        }
    }
    for settings in &manifest.contributes.settings {
        unique(&settings.id, "settings", &mut errors);
        if settings.title_key.is_empty()
            || settings.title_key.len() > 128
            || settings.schema.len() > 128
        {
            errors.push(format!("设置 {} 字段无效", settings.id));
        }
    }
    for command in &manifest.contributes.commands {
        unique(&command.id, "commands", &mut errors);
        if command.title_key.is_empty() || command.title_key.len() > 128 {
            errors.push(format!("命令 {} 标题无效", command.id));
        }
    }
    for theme in &manifest.contributes.themes {
        unique(&theme.id, "themes", &mut errors);
        if theme.name.is_empty() || theme.name.len() > 128 || !relative_path_ok(&theme.entry) {
            errors.push(format!("主题 {} 字段无效", theme.id));
        }
    }
    if errors.is_empty() {
        Ok(manifest)
    } else {
        Err(errors)
    }
}

impl Manifest {
    pub(super) fn entries(&self) -> impl Iterator<Item = &str> {
        std::iter::once(self.entry.page.as_str())
            .chain(self.contributes.pages.iter().map(|p| p.entry.as_str()))
            .chain(self.contributes.home.iter().map(|p| p.entry.as_str()))
    }

    pub(super) fn required(&self) -> std::collections::BTreeSet<String> {
        self.permissions
            .iter()
            .cloned()
            .chain(
                self.network
                    .origins
                    .iter()
                    .map(|o| format!("net:origins:{o}")),
            )
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn base() -> Value {
        json!({
            "schemaVersion": 1,
            "id": "org.example.hello",
            "name": "Hello",
            "version": "1.0.0",
            "apiVersion": 1,
            "description": "Example",
            "author": {"name": "Example"},
            "license": "GPL-3.0-or-later",
            "entry": {"type": "web", "page": "dist/index.html"},
            "contributes": {"pages": [{"id": "hello", "titleKey": "page.title", "entry": "dist/index.html"}]},
            "permissions": ["storage:own", "ui:toast"],
            "network": {"origins": ["https://api.example.org"]}
        })
    }

    #[test]
    fn accepts_minimal_manifest_and_network_permission() {
        let manifest = parse(&base()).unwrap();
        assert_eq!(manifest.id, "org.example.hello");
        assert!(manifest.allows("net:origins:https://api.example.org"));
        assert!(!manifest.allows("net:origins:https://evil.example"));
        let mut legacy = base();
        legacy["permissions"] = json!([
            "net:origins:https://api.example.org",
            "net:origins:https://cdn.example.org"
        ]);
        let legacy = parse(&legacy).unwrap();
        assert_eq!(
            legacy.network.origins,
            ["https://api.example.org", "https://cdn.example.org"]
        );
        assert_eq!(legacy.required().len(), 2);
        for bad in [
            "https://*.example.org",
            "https://example.org/",
            "https://user@example.org",
            "https://ipc.localhost",
            "https://example.org;",
            "http://example.org",
        ] {
            assert!(!origin_ok(bad));
        }
    }

    #[test]
    fn rejects_unsafe_paths_permissions_and_duplicate_contributions() {
        let mut value = base();
        value["entry"]["page"] = json!("../escape.html");
        assert!(parse(&value).unwrap_err().join(" ").contains("entry"));
        let mut value = base();
        value["permissions"] = json!(["root:everything"]);
        assert!(parse(&value).unwrap_err().join(" ").contains("权限"));
        let mut value = base();
        value["network"]["origins"] = json!(["http://insecure.example"]);
        assert!(parse(&value).unwrap_err().join(" ").contains("网络源"));
        let mut value = base();
        value["contributes"]["pages"] = json!([
            {"id": "same", "titleKey": "a", "entry": "dist/a.html"},
            {"id": "same", "titleKey": "b", "entry": "dist/b.html"}
        ]);
        assert!(parse(&value).unwrap_err().join(" ").contains("重复"));
    }

    #[test]
    fn rejects_absolute_backslash_and_parent_paths() {
        for value in [
            "", "/abs", "a\\b", "../x", "a/../b", "./x", "aux.txt", "a. ", "COM1",
        ] {
            assert!(!relative_path_ok(value), "{value}");
        }
        for value in ["dist/index.html", "a/b/c.js", "__hcm/sdk.js"] {
            assert!(relative_path_ok(value), "{value}");
        }
    }
}
