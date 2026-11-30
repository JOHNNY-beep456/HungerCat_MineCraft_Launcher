//! 从官方启动器与 Modrinth App 导入 Java 版账号与实例。
//!
//! 边界：
//! - 只读取本机固定默认位置（官方 `.minecraft`、`ModrinthApp`）或用户在页面明确点击的来源；
//!   不接受页面传入任意来源路径，不修改来源启动器的数据。
//! - Modrinth 的 `app.db` 只以只读方式打开；账号令牌只交给既有账号导入会话，
//!   不写日志、不返回页面。实例导入复用现有加载器安装与归档复制能力。
//! - 移动端没有桌面启动器目录，统一返回明确平台边界。

use serde_json::{json, Map, Value};
use std::{
    fs,
    io::Read,
    path::{Component, Path, PathBuf},
    sync::Arc,
};
use tauri::Emitter;

type Result<T> = std::result::Result<T, String>;

const MAX_ENTRIES: usize = 2000;
const MAX_PROFILE_NODES: usize = 200_000;
const MAX_PROFILE_FILE: u64 = 16 * 1024 * 1024 * 1024;
const MAX_PROFILE_TOTAL: u64 = 128 * 1024 * 1024 * 1024;
const MAX_PROFILE_DEPTH: usize = 64;

/// 官方启动器账号文件与 Modrinth 数据目录均为公开固定位置；
/// 找不到时返回空值，由页面提示用户改用文件选择器。
fn data_home() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        std::env::var_os("APPDATA").map(PathBuf::from)
    }
    #[cfg(target_os = "macos")]
    {
        std::env::var_os("HOME").map(|home| PathBuf::from(home).join("Library/Application Support"))
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "android", target_os = "ios")))]
    {
        std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .filter(|path| path.is_absolute())
            .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")))
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        None
    }
}

fn official_candidates() -> Vec<PathBuf> {
    let mut out = Vec::new();
    #[cfg(target_os = "windows")]
    if let Some(home) = data_home() { out.push(home.join(".minecraft")); }
    #[cfg(target_os = "macos")]
    if let Some(home) = data_home() { out.push(home.join("minecraft")); }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "android", target_os = "ios")))]
    if let Some(home) = std::env::var_os("HOME") { out.push(PathBuf::from(home).join(".minecraft")); }
    out
}

fn modrinth_candidates() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(home) = data_home() { out.push(home.join("ModrinthApp")); }
    // Flatpak 与部分发行版把数据目录放进应用私有路径。
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "android", target_os = "ios")))]
    if let Some(home) = std::env::var_os("HOME") {
        out.push(PathBuf::from(home).join(".var/app/com.modrinth.ModrinthApp/data/ModrinthApp"));
    }
    out
}

fn existing_directory(candidates: Vec<PathBuf>) -> Option<PathBuf> {
    candidates.into_iter().find(|path| path.is_absolute() && fs::symlink_metadata(path).map(|meta| meta.is_dir()).unwrap_or(false))
        .and_then(|path| fs::canonicalize(path).ok())
}

fn official_dir() -> Option<PathBuf> { existing_directory(official_candidates()) }
fn modrinth_dir() -> Option<PathBuf> { existing_directory(modrinth_candidates()) }

fn official_accounts_file(dir: &Path) -> Option<PathBuf> {
    ["launcher_accounts.json", "launcher_profiles.json"].into_iter()
        .map(|name| dir.join(name))
        .find(|path| fs::symlink_metadata(path).map(|meta| meta.is_file() && !meta.file_type().is_symlink()).unwrap_or(false))
}

/// 供账号导入读取官方启动器默认账号文件；没有可信默认文件时返回 None。
pub(crate) fn official_accounts_document() -> Result<Option<Value>> {
    let Some(dir) = official_dir() else { return Ok(None) };
    let Some(path) = official_accounts_file(&dir) else { return Ok(None) };
    let mut file = fs::File::open(&path).map_err(|_| "无法读取官方启动器账号文件".to_string())?;
    let mut bytes = Vec::new();
    file.by_ref().take(32 * 1024 * 1024 + 1).read_to_end(&mut bytes).map_err(|_| "无法读取官方启动器账号文件".to_string())?;
    if bytes.len() > 32 * 1024 * 1024 { return Err("官方启动器账号文件超过大小上限".into()); }
    let value: Value = serde_json::from_slice(&bytes).map_err(|_| "官方启动器账号文件不是有效 JSON".to_string())?;
    Ok(Some(value))
}

// ---------------------------------------------------------------------------
// Modrinth App app.db（只读）
// ---------------------------------------------------------------------------

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn open_database(path: &Path) -> Result<rusqlite::Connection> {
    use rusqlite::OpenFlags;
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    rusqlite::Connection::open_with_flags(path, flags).map_err(|_| {
        "无法以只读方式打开 Modrinth App 数据库；请先完全退出 Modrinth App 后重试".to_string()
    })
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn table_columns(connection: &rusqlite::Connection, table: &str) -> Result<Vec<String>> {
    let mut statement = connection.prepare(&format!("PRAGMA table_info(\"{table}\")")).map_err(|_| "无法读取 Modrinth App 数据库结构".to_string())?;
    let mut rows = statement.query([]).map_err(|_| "无法读取 Modrinth App 数据库结构".to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|_| "无法读取 Modrinth App 数据库结构".to_string())? {
        if let Ok(name) = row.get::<_, String>(1) { out.push(name); }
    }
    Ok(out)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn query_objects(connection: &rusqlite::Connection, sql: &str) -> Result<Vec<Map<String, Value>>> {
    use rusqlite::types::ValueRef;
    let mut statement = connection.prepare(sql).map_err(|_| "无法查询 Modrinth App 数据库".to_string())?;
    let names = statement.column_names().map(|name| name.to_string()).collect::<Vec<_>>();
    let mut rows = statement.query([]).map_err(|_| "无法查询 Modrinth App 数据库".to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|_| "无法查询 Modrinth App 数据库".to_string())? {
        let mut object = Map::new();
        for (index, name) in names.iter().enumerate() {
            let value = match row.get_ref(index) {
                Ok(ValueRef::Null) | Err(_) => Value::Null,
                Ok(ValueRef::Integer(number)) => json!(number),
                Ok(ValueRef::Real(number)) => json!(number),
                Ok(ValueRef::Text(text)) => Value::String(String::from_utf8_lossy(text).into_owned()),
                Ok(ValueRef::Blob(_)) => Value::Null,
            };
            object.insert(name.clone(), value);
        }
        out.push(object);
        if out.len() > MAX_ENTRIES { break; }
    }
    Ok(out)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn text_of(object: &Map<String, Value>, key: &str) -> String {
    object.get(key).and_then(Value::as_str).unwrap_or("").trim().to_owned()
}

fn accounts_document(objects: Vec<Map<String, Value>>) -> Value {
    let users = objects.into_iter().map(|object| {
        json!({
            "uuid": object.get("uuid").cloned().unwrap_or(Value::Null),
            "username": object.get("username").cloned().unwrap_or(Value::Null),
            "accessToken": object.get("access_token").cloned().unwrap_or(Value::Null),
            "refreshToken": object.get("refresh_token").cloned().unwrap_or(Value::Null),
            // 上游为 Unix 秒；解析器会把小于 1e12 的数字视为秒。
            "expires": object.get("expires").cloned().unwrap_or(Value::Null),
        })
    }).collect::<Vec<_>>();
    json!({ "minecraftUsers": users })
}

/// 读取 Modrinth App 已保存的全部微软账号。返回结构与官方账号文档同级，
/// 由纯解析器统一生成候选并去重。
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub(crate) fn modrinth_accounts() -> Result<Value> {
    let Some(dir) = modrinth_dir() else { return Err("未找到 Modrinth App 数据目录".into()) };
    let path = dir.join("app.db");
    if !fs::symlink_metadata(&path).map(|meta| meta.is_file() && !meta.file_type().is_symlink()).unwrap_or(false) {
        return Err("未找到 Modrinth App 数据库 app.db".into());
    }
    let connection = open_database(&path)?;
    if table_columns(&connection, "minecraft_users")?.is_empty() {
        return Err("Modrinth App 数据库缺少 minecraft_users 表".into());
    }
    Ok(accounts_document(query_objects(&connection, "SELECT * FROM minecraft_users LIMIT 2001")?))
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub(crate) fn modrinth_accounts() -> Result<Value> { Err("当前移动平台不支持从桌面 Modrinth App 导入".into()) }

#[derive(Clone, Debug, PartialEq, Eq)]
struct Profile {
    id: String,
    name: String,
    path: String,
    game_version: String,
    loader: Option<String>,
    loader_version: Option<String>,
}

fn profile_from(object: &Map<String, Value>, content: Option<&Map<String, Value>>) -> Option<Profile> {
    let field = |source: &Map<String, Value>, key: &str| source.get(key).and_then(Value::as_str).unwrap_or("").trim().to_owned();
    let path = field(object, "path");
    if path.is_empty() { return None; }
    let name = {
        let value = field(object, "name");
        if !value.is_empty() { value } else { content.map(|row| field(row, "name")).unwrap_or_default() }
    };
    let game_version = {
        let value = field(object, "game_version");
        if !value.is_empty() { value } else { content.map(|row| field(row, "game_version")).unwrap_or_default() }
    };
    // 没有游戏版本的 Modrinth 实例尚未完成安装，导入没有可依据的启动元数据。
    if game_version.is_empty() { return None; }
    let loader = {
        let value = field(object, "mod_loader");
        if !value.is_empty() { value } else { content.map(|row| field(row, "loader")).unwrap_or_default() }
    };
    let loader_version = {
        let value = field(object, "mod_loader_version");
        if !value.is_empty() { value } else { content.map(|row| field(row, "loader_version")).unwrap_or_default() }
    };
    let id = {
        let value = field(object, "id");
        if !value.is_empty() { value } else { path.clone() }
    };
    let loader = match loader.to_ascii_lowercase().as_str() {
        "" | "vanilla" | "minecraft" | "none" => None,
        "fabric" => Some("fabric".to_owned()),
        "quilt" => Some("quilt".to_owned()),
        "forge" => Some("forge".to_owned()),
        "neoforge" => Some("neoforge".to_owned()),
        _ => return None,
    };
    Some(Profile {
        id,
        name,
        path,
        game_version,
        loader,
        loader_version: if loader_version.is_empty() { None } else { Some(loader_version) },
    })
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn read_profiles(dir: &Path) -> Result<Vec<Profile>> {
    let path = dir.join("app.db");
    if !fs::symlink_metadata(&path).map(|meta| meta.is_file() && !meta.file_type().is_symlink()).unwrap_or(false) {
        return Err("未找到 Modrinth App 数据库 app.db".into());
    }
    let connection = open_database(&path)?;
    let instances = table_columns(&connection, "instances")?;
    if !instances.is_empty() {
        let contents = if table_columns(&connection, "instance_content_sets")?.is_empty() {
            Vec::new()
        } else {
            query_objects(&connection, "SELECT * FROM instance_content_sets LIMIT 2001")?
        };
        let rows = query_objects(&connection, "SELECT * FROM instances LIMIT 2001")?;
        return Ok(rows.iter().filter_map(|row| {
            let id = text_of(row, "applied_content_set_id");
            let content = contents.iter().find(|content| text_of(content, "id") == id);
            profile_from(row, content)
        }).collect());
    }
    if !table_columns(&connection, "profiles")?.is_empty() {
        let rows = query_objects(&connection, "SELECT * FROM profiles LIMIT 2001")?;
        return Ok(rows.iter().filter_map(|row| profile_from(row, None)).collect());
    }
    Err("Modrinth App 数据库缺少实例表；该版本可能尚未创建任何实例".into())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn read_profiles(_: &Path) -> Result<Vec<Profile>> { Err("当前移动平台不支持从桌面 Modrinth App 导入".into()) }

fn profile_json(profile: &Profile) -> Value {
    json!({
        "id": profile.id,
        "name": if profile.name.is_empty() { &profile.id } else { &profile.name },
        "gameVersion": profile.game_version,
        "loader": profile.loader,
        "loaderVersion": profile.loader_version,
    })
}

fn list_instances() -> Result<Value> {
    let Some(dir) = modrinth_dir() else { return Err("未找到 Modrinth App 数据目录".into()) };
    Ok(Value::Array(read_profiles(&dir)?.iter().map(profile_json).collect()))
}

// ---------------------------------------------------------------------------
// 实例导入
// ---------------------------------------------------------------------------

/// 目标实例名沿用 Modrinth 实例名；仅替换宿主文件系统拒绝的字符，不猜测语义。
fn safe_instance_name(name: &str, fallback: &str) -> String {
    let mut out = String::new();
    for ch in name.trim().chars() {
        if out.chars().count() >= 120 { break; }
        out.push(if ch.is_control() || "<>:\"/\\|?*".contains(ch) { '-' } else { ch });
    }
    let out = out.trim().trim_end_matches(['.', ' ']).to_owned();
    if out.is_empty() || out == "." || out == ".." { fallback.to_owned() } else { out }
}

fn unique_name(root: &Path, base: &str, mc: &str) -> String {
    let taken = |name: &str| name == mc || root.join("versions").join(name).exists();
    if !taken(base) { return base.to_owned(); }
    for index in 2..10_000 {
        let candidate = format!("{base}-{index}");
        if !taken(&candidate) { return candidate; }
    }
    format!("{base}-{}", uuid::Uuid::new_v4())
}

fn source_profile_root(dir: &Path) -> PathBuf { dir.join("profiles") }

fn relative_profile_path(raw: &str) -> Result<PathBuf> {
    let path = Path::new(raw);
    if path.is_absolute() || raw.len() > 1024 || raw.chars().any(char::is_control) { return Err("Modrinth 实例目录不是安全的相对路径".into()); }
    let mut out = PathBuf::new();
    for part in path.components() {
        match part {
            Component::Normal(value) => {
                let text = value.to_str().ok_or("Modrinth 实例目录不是 UTF-8")?;
                if text.is_empty() || text == "." || text == ".." || text.len() > 255 || text.chars().any(char::is_control) {
                    return Err("Modrinth 实例目录包含不安全名称".into());
                }
                out.push(text);
            }
            _ => return Err("Modrinth 实例目录不能包含跳转或前缀".into()),
        }
    }
    if out.as_os_str().is_empty() { return Err("Modrinth 实例目录为空".into()); }
    Ok(out)
}

fn normalized(path: &Path) -> Result<String> {
    let text = fs::canonicalize(path).map_err(|_| "无法规范化导入目录".to_string())?.to_string_lossy().replace('\\', "/").trim_end_matches('/').to_owned();
    Ok(if cfg!(windows) { text.to_lowercase() } else { text })
}

fn inside(base: &Path, candidate: &Path) -> Result<()> {
    let base = normalized(base)?;
    let candidate = normalized(candidate)?;
    if candidate == base || candidate.starts_with(&(base.clone() + "/")) { Ok(()) } else { Err("Modrinth 实例目录越界".into()) }
}

fn is_link(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        meta.file_type().is_symlink() || meta.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    {
        meta.file_type().is_symlink()
    }
}

/// 复制 Modrinth 实例内容。跳过宿主的实例标记与版本 JSON，避免覆盖导入事务生成的文件。
fn copy_profile(source: &Path, target: &Path, target_id: &str, cancel: &crate::downloads::Cancel) -> Result<()> {
    let mut budget = MAX_PROFILE_NODES;
    let mut total = 0u64;
    copy_directory(source, target, "", target_id, &mut budget, &mut total, cancel)
}

fn copy_directory(source: &Path, target: &Path, relative: &str, target_id: &str, budget: &mut usize, total: &mut u64, cancel: &crate::downloads::Cancel) -> Result<()> {
    cancel.check()?;
    if relative.split('/').filter(|part| !part.is_empty()).count() > MAX_PROFILE_DEPTH { return Err("Modrinth 实例目录层级超过限制".into()); }
    let entries = fs::read_dir(source).map_err(|_| "无法读取 Modrinth 实例目录".to_string())?;
    for entry in entries {
        cancel.check()?;
        if *budget == 0 { return Err("Modrinth 实例文件数量超过限制".into()); }
        *budget -= 1;
        let entry = entry.map_err(|_| "无法读取 Modrinth 实例目录".to_string())?;
        let name = entry.file_name().to_str().ok_or("Modrinth 实例文件名不是 UTF-8")?.to_owned();
        let child_relative = if relative.is_empty() { name.clone() } else { format!("{relative}/{name}") };
        // 宿主生成的版本 JSON、隔离标记与加载器工作目录不能被来源内容覆盖。
        if relative.is_empty() && (name == format!("{target_id}.json") || name == "instance.json" || name == "natives" || name.starts_with(".hcmcl-")) { continue; }
        let meta = fs::symlink_metadata(entry.path()).map_err(|_| "无法读取 Modrinth 实例内容".to_string())?;
        if is_link(&meta) { return Err("Modrinth 实例包含符号链接，拒绝复制".into()); }
        let destination = target.join(&name);
        if meta.is_dir() {
            fs::create_dir_all(&destination).map_err(|_| "无法创建导入实例目录".to_string())?;
            copy_directory(&entry.path(), &destination, &child_relative, target_id, budget, total, cancel)?;
        } else if meta.is_file() {
            if meta.len() > MAX_PROFILE_FILE { return Err("Modrinth 实例单文件超过 16 GiB 限制".into()); }
            *total = total.checked_add(meta.len()).filter(|value| *value <= MAX_PROFILE_TOTAL).ok_or("Modrinth 实例内容超过 128 GiB 限制")?;
            fs::copy(entry.path(), &destination).map_err(|_| "无法复制 Modrinth 实例文件".to_string())?;
        }
    }
    Ok(())
}

struct OwnedInstance { path: PathBuf, committed: bool }
impl OwnedInstance {
    fn new(path: PathBuf) -> Self { Self { path, committed: false } }
    fn commit(&mut self) { self.committed = true; }
}
impl Drop for OwnedInstance {
    fn drop(&mut self) {
        if self.committed { return; }
        // 只清理本次新建的实例目录；父目录必须仍是 versions。
        if self.path.parent().and_then(Path::file_name).and_then(|name| name.to_str()) == Some("versions") {
            let _ = fs::remove_dir_all(&self.path);
        }
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
async fn install_one(
    app: &tauri::AppHandle,
    root: &Path,
    dir_id: &str,
    profile: &Profile,
    name: &str,
    settings: &Value,
    cancel: Arc<crate::downloads::Cancel>,
) -> Result<()> {
    use crate::downloads::Progress;
    let sink: Arc<dyn Fn(Value) + Send + Sync> = {
        let app = app.clone();
        Arc::new(move |payload| {
            let _ = app.emit_to("main", "launcher:event", json!({"channel":"download:progress","payload":payload}));
        })
    };
    let progress = Progress::new(format!("modrinth-import:{name}"), name.to_owned(), sink);
    let mc = profile.game_version.trim();
    crate::downloads::identifier(mc)?;
    let versions = root.join("versions");
    let base_json = versions.join(mc).join(format!("{mc}.json"));

    match profile.loader.as_deref() {
        None | Some("vanilla") => {
            if !base_json.is_file() {
                // 原版实例需要基础版本；仍走既有下载/安装管线，不在这里伪造版本元数据。
                let arguments = [json!(mc), json!(dir_id)];
                crate::downloads::call(app, "download:install", &arguments, settings, root).await?;
            }
            if !base_json.is_file() { return Err(format!("原版 {mc} 未安装完成，无法创建实例")); }
            let value = json!({"id": name, "inheritsFrom": mc});
            let bytes = serde_json::to_vec_pretty(&value).map_err(|_| "实例 JSON 序列化失败".to_string())?;
            fs::create_dir_all(versions.join(name)).map_err(|_| "无法创建实例目录".to_string())?;
            crate::downloads::write_new_bytes(&versions.join(name).join(format!("{name}.json")), &bytes, &cancel)?;
        }
        Some(kind @ ("fabric" | "quilt")) => {
            let loader = profile.loader_version.as_deref().ok_or("Modrinth 实例缺少加载器版本")?;
            crate::loaders::install_instance(root, kind, mc, loader, name, settings, cancel.clone(), &progress).await?;
        }
        Some(kind @ ("forge" | "neoforge")) => {
            let loader = profile.loader_version.as_deref().ok_or("Modrinth 实例缺少加载器版本")?;
            // Modrinth 保存 Forge 版本时通常省略 Minecraft 前缀，按上游约定补全后再交给安装器校验。
            let version = if kind == "forge" && !loader.contains('-') { format!("{mc}-{loader}") } else { loader.to_owned() };
            let log: Arc<dyn Fn(String) + Send + Sync> = {
                let app = app.clone();
                Arc::new(move |line| {
                    let _ = app.emit_to("main", "launcher:event", json!({"channel":"forge:log","payload":line}));
                })
            };
            crate::forge::install_instance(root, kind, mc, &version, name, settings, cancel.clone(), &progress, log).await?;
        }
        Some(_) => return Err("不支持的 Modrinth 加载器".into()),
    }
    Ok(())
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
async fn import_instances(
    app: &tauri::AppHandle,
    root: &Path,
    dir_id: &str,
    ids: &[String],
    settings: &Value,
) -> Result<Value> {
    let dir = modrinth_dir().ok_or("未找到 Modrinth App 数据目录")?;
    let profiles = read_profiles(&dir)?;
    let source_root = source_profile_root(&dir);
    let mut imported = Vec::new();
    let mut failed = Vec::new();
    for id in ids {
        let Some(profile) = profiles.iter().find(|profile| &profile.id == id) else {
            failed.push(json!({"name": id, "error": "Modrinth 实例已不存在"}));
            continue;
        };
        let cancel = Arc::new(crate::downloads::Cancel::default());
        let task = format!("modrinth-import:{}", profile.id);
        let registration = match crate::downloads::JobGuard::register(root, &task) {
            Ok(registration) => registration,
            Err(error) => { failed.push(json!({"name": profile.name, "error": error})); continue; }
        };
        let result = async {
            let relative = relative_profile_path(&profile.path)?;
            let source = source_root.join(&relative);
            let meta = fs::symlink_metadata(&source).map_err(|_| "Modrinth 实例目录不存在".to_string())?;
            if !meta.is_dir() || is_link(&meta) { return Err("Modrinth 实例目录不是普通目录".into()); }
            inside(&source_root, &source)?;
            crate::downloads::identifier(&profile.game_version)?;
            let name = unique_name(root, &safe_instance_name(&profile.name, &profile.id), &profile.game_version);
            let mut owned = OwnedInstance::new(root.join("versions").join(&name));
            install_one(app, root, dir_id, profile, &name, settings, cancel.clone()).await?;
            cancel.check()?;
            let copy_source = source.clone();
            let copy_target = root.join("versions").join(&name);
            let copy_name = name.clone();
            let copy_cancel = cancel.clone();
            tauri::async_runtime::spawn_blocking(move || copy_profile(&copy_source, &copy_target, &copy_name, &copy_cancel))
                .await
                .map_err(|_| "Modrinth 实例复制任务异常".to_string())??;
            let marker = json!({"isolation": true, "name": if profile.name.is_empty() { name.clone() } else { profile.name.clone() }});
            crate::downloads::write_bytes(
                &root.join("versions").join(&name).join("instance.json"),
                serde_json::to_vec(&marker).map_err(|_| "实例标记序列化失败")?.as_slice(),
                &cancel,
            )?;
            owned.commit();
            Ok::<_, String>(name)
        }.await;
        match result {
            Ok(name) => {
                registration.complete(Ok(()));
                imported.push(name);
            }
            Err(error) => {
                cancel.stop();
                registration.complete(Err(error.clone()));
                failed.push(json!({"name": profile.name, "error": error}));
            }
        }
    }
    Ok(json!({"imported": imported, "failed": failed}))
}

#[cfg(any(target_os = "android", target_os = "ios"))]
async fn import_instances(_: &tauri::AppHandle, _: &Path, _: &str, _: &[String], _: &Value) -> Result<Value> {
    Err("当前移动平台不支持从桌面 Modrinth App 导入实例".into())
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

/// 官方启动器：登记可信目录授权后复用既有外部版本扫描，避免第二条复制实现。
async fn scan_official(app: &tauri::AppHandle, root: &Path, settings: &Value) -> Result<Value> {
    let dir = official_dir().ok_or("未找到官方启动器 .minecraft 目录")?;
    crate::desktop::grant_directory(app, &dir)?;
    let path = dir.to_string_lossy().into_owned();
    let versions = crate::external_versions::call(app, "versions:scanExternal", &[json!(path)], settings, root).await?
        .ok_or("外部版本扫描未执行")?;
    Ok(json!({"path": path, "versions": versions}))
}

pub(crate) async fn call(
    app: &tauri::AppHandle,
    channel: &str,
    args: &[Value],
    settings: &Value,
    game_dir: &Path,
) -> Result<Option<Value>> {
    if !matches!(channel, "launcher:sources" | "launcher:scanOfficial" | "launcher:modrinthInstances" | "launcher:importModrinth") {
        return Ok(None);
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, args, settings, game_dir);
        return Err("当前移动平台不提供桌面启动器导入".into());
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        match channel {
            "launcher:sources" => {
                if !args.is_empty() { return Err("来源查询不需要参数".into()); }
                let official = official_dir();
                let modrinth = modrinth_dir();
                Ok(Some(json!({
                    "official": {"path": official.as_ref().map(|path| path.to_string_lossy().into_owned()), "available": official.is_some()},
                    "modrinth": {"path": modrinth.as_ref().map(|path| path.to_string_lossy().into_owned()), "available": modrinth.is_some()},
                })))
            }
            "launcher:scanOfficial" => {
                if args.len() > 1 { return Err("官方启动器扫描参数数量不符".into()); }
                scan_official(app, game_dir, settings).await.map(Some)
            }
            "launcher:modrinthInstances" => {
                if !args.is_empty() { return Err("Modrinth 实例查询不需要参数".into()); }
                let value = tauri::async_runtime::spawn_blocking(list_instances).await.map_err(|_| "Modrinth 实例查询任务异常".to_string())??;
                Ok(Some(value))
            }
            "launcher:importModrinth" => {
                if args.is_empty() || args.len() > 2 { return Err("Modrinth 导入参数数量不符".into()); }
                let ids = args[0].as_array().filter(|ids| ids.len() <= 200).ok_or("Modrinth 导入选择无效")?.iter()
                    .map(|value| value.as_str().filter(|id| !id.is_empty() && id.len() <= 128).map(str::to_owned).ok_or_else(|| "Modrinth 导入选择无效".to_string()))
                    .collect::<Result<Vec<_>>>()?;
                let dir_id = match args.get(1) {
                    None | Some(Value::Null) => String::new(),
                    Some(Value::String(value)) if value.len() <= 128 && !value.chars().any(char::is_control) => value.clone(),
                    _ => return Err("版本目录标识必须是字符串".into()),
                };
                import_instances(app, game_dir, &dir_id, &ids, settings).await.map(Some)
            }
            _ => unreachable!(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::{fs, path::PathBuf};

    struct Temporary(PathBuf);
    impl Temporary {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("hcmcl-launcher-sources-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(&path).unwrap();
            Self(fs::canonicalize(path).unwrap())
        }
    }
    impl Drop for Temporary { fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); } }

    #[test]
    fn profile_relative_paths_reject_escape_and_absolute_forms() {
        assert_eq!(relative_profile_path("alpha/beta").unwrap(), PathBuf::from("alpha/beta"));
        for value in ["", ".", "..", "../x", "a/../b", "/abs", "a/\u{0}b"] {
            assert!(relative_profile_path(value).is_err(), "{value}");
        }
    }

    #[test]
    fn safe_instance_names_replace_host_reserved_characters_only() {
        assert_eq!(safe_instance_name("Fabulously Optimized", "fallback"), "Fabulously Optimized");
        assert_eq!(safe_instance_name("a<b>c:d\"e|f?g*h", "fallback"), "a-b-c-d-e-f-g-h");
        assert_eq!(safe_instance_name("   ", "fallback"), "fallback");
        assert_eq!(safe_instance_name("..", "fallback"), "fallback");
    }

    #[test]
    fn copy_profile_skips_host_owned_files_and_preserves_nested_content() {
        let temp = Temporary::new();
        let source = temp.0.join("source");
        let target = temp.0.join("target");
        fs::create_dir_all(source.join("config")).unwrap();
        fs::write(source.join("options.txt"), b"lang:zh_CN").unwrap();
        fs::write(source.join("config/a.toml"), b"value").unwrap();
        fs::write(source.join("instance.json"), b"{\"isolation\":false}").unwrap();
        fs::write(source.join("named.json"), b"{\"id\":\"attacker\"}").unwrap();
        fs::create_dir_all(target.join("natives")).unwrap();
        let cancel = crate::downloads::Cancel::default();
        copy_profile(&source, &target, "named", &cancel).unwrap();
        assert_eq!(fs::read(target.join("options.txt")).unwrap(), b"lang:zh_CN");
        assert_eq!(fs::read(target.join("config/a.toml")).unwrap(), b"value");
        assert!(!target.join("instance.json").exists());
        assert!(!target.join("named.json").exists());
        assert!(target.join("natives").is_dir());
    }

    #[test]
    fn accounts_document_maps_snake_case_rows_to_import_contract() {
        let value = accounts_document(vec![Map::from_iter([
            ("uuid".to_string(), json!("123456781234123412341234567890ab")),
            ("username".to_string(), json!("Fixture")),
            ("access_token".to_string(), json!("FAKE_ACCESS")),
            ("refresh_token".to_string(), json!("FAKE_REFRESH")),
            ("expires".to_string(), json!(1_800_000_000i64)),
        ])]);
        assert_eq!(value["minecraftUsers"][0]["username"], "Fixture");
        assert_eq!(value["minecraftUsers"][0]["accessToken"], "FAKE_ACCESS");
        assert_eq!(value["minecraftUsers"][0]["expires"], 1_800_000_000i64);
    }

    #[test]
    fn profile_rows_merge_instance_and_content_set_with_legacy_fallback() {
        let instance = Map::from_iter([
            ("id".to_string(), json!("one")),
            ("name".to_string(), json!("Named")),
            ("path".to_string(), json!("profiles/named")),
            ("applied_content_set_id".to_string(), json!("set")),
        ]);
        let content = Map::from_iter([
            ("id".to_string(), json!("set")),
            ("game_version".to_string(), json!("1.20.1")),
            ("loader".to_string(), json!("fabric")),
            ("loader_version".to_string(), json!("0.15.11")),
        ]);
        let profile = profile_from(&instance, Some(&content)).unwrap();
        assert_eq!(profile.game_version, "1.20.1");
        assert_eq!(profile.loader.as_deref(), Some("fabric"));
        assert_eq!(profile.loader_version.as_deref(), Some("0.15.11"));
        let legacy = Map::from_iter([
            ("path".to_string(), json!("old")),
            ("name".to_string(), json!("Old")),
            ("game_version".to_string(), json!("1.19.2")),
            ("mod_loader".to_string(), json!("forge")),
            ("mod_loader_version".to_string(), json!("43.2.0")),
        ]);
        let profile = profile_from(&legacy, None).unwrap();
        assert_eq!(profile.id, "old");
        assert_eq!(profile.loader.as_deref(), Some("forge"));
        let unknown = Map::from_iter([("path".to_string(), json!("x")), ("mod_loader".to_string(), json!("liteloader"))]);
        assert!(profile_from(&unknown, None).is_none());
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    #[test]
    fn sqlite_row_reader_keeps_missing_columns_as_null() {
        let connection = rusqlite::Connection::open_in_memory().unwrap();
        connection.execute_batch("CREATE TABLE minecraft_users(id INTEGER PRIMARY KEY, uuid TEXT, username TEXT, access_token TEXT, refresh_token TEXT, expires INTEGER); INSERT INTO minecraft_users(uuid,username,access_token,refresh_token,expires) VALUES('123456781234123412341234567890ab','Fixture','FAKE_ACCESS','FAKE_REFRESH',1800000000);").unwrap();
        let value = accounts_document(query_objects(&connection, "SELECT * FROM minecraft_users").unwrap());
        assert_eq!(value["minecraftUsers"][0]["uuid"], "123456781234123412341234567890ab");
        assert_eq!(value["minecraftUsers"][0]["refreshToken"], "FAKE_REFRESH");
        assert!(table_columns(&connection, "missing").unwrap().is_empty());
    }
}
