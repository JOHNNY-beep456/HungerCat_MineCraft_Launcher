//! 插件注册表、安装、启用/禁用、卸载与私有存储。
//! 所有写入都落在应用数据目录的 `plugins/` 下；来源只读，失败只清理本次 staging。

use super::manifest::{
    self, Manifest, MAX_ARCHIVE_ENTRIES, MAX_ENTRY_BYTES, MAX_PACKAGE_BYTES, MAX_UNCOMPRESSED_BYTES,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    collections::BTreeSet,
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

type Result<T> = std::result::Result<T, String>;
const REGISTRY: &str = "registry.json";
const STORE_LIMIT: u64 = 512 * 1024;
const KEY_LIMIT: usize = 128;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Record {
    pub id: String,
    pub version: String,
    pub revision: String,
    pub enabled: bool,
    pub installed_at: u64,
    pub source: String,
    pub manifest: Value,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Registry {
    schema_version: u32,
    plugins: Vec<Record>,
}

impl Default for Registry {
    fn default() -> Self {
        Self {
            schema_version: 1,
            plugins: Vec::new(),
        }
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64
}

fn plugins_dir(data_root: &Path) -> PathBuf {
    data_root.join("plugins")
}

// 拒绝数据根以下的链接与 Windows 目录联接；不存在的后缀仅供创建新文件使用。
pub(super) fn check_path(data_root: &Path, path: &Path) -> Result<()> {
    let mut current = data_root.to_path_buf();
    for part in path
        .strip_prefix(data_root)
        .map_err(|_| "插件路径越界")?
        .components()
    {
        let std::path::Component::Normal(name) = part else {
            return Err("插件路径无效".into());
        };
        current.push(name);
        let meta = match fs::symlink_metadata(&current) {
            Ok(meta) => meta,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(_) => return Err("无法检查插件路径".into()),
        };
        if meta.file_type().is_symlink() {
            return Err("插件路径包含链接".into());
        }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & 0x400 != 0 {
                return Err("插件路径包含重解析点".into());
            }
        }
    }
    Ok(())
}

fn replace(path: &Path, bytes: &[u8]) -> Result<()> {
    let parent = path.parent().ok_or("插件目录无效")?;
    fs::create_dir_all(parent).map_err(|_| "无法创建插件目录")?;
    let temp = parent.join(format!(".{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| -> std::io::Result<()> {
        let mut file = File::options().write(true).create_new(true).open(&temp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
        return Err("无法保存插件数据".into());
    }
    Ok(())
}

fn registry_path(data_root: &Path) -> PathBuf {
    plugins_dir(data_root).join(REGISTRY)
}

fn read_registry(data_root: &Path) -> Result<Registry> {
    let path = registry_path(data_root);
    check_path(data_root, &path)?;
    if !path.exists() {
        return Ok(Registry::default());
    }
    if path.metadata().map_err(|_| "无法读取插件注册表")?.len() > 4 * 1024 * 1024 {
        return Err("插件注册表过大".into());
    }
    let bytes = fs::read(&path).map_err(|_| "无法读取插件注册表".to_string())?;
    if bytes.len() > 4 * 1024 * 1024 {
        return Err("插件注册表超过大小上限".into());
    }
    let mut registry: Registry =
        serde_json::from_slice(&bytes).map_err(|_| "插件注册表格式无效".to_string())?;
    if registry.schema_version != 1 {
        return Err("插件注册表版本不受支持".into());
    }
    let mut seen = BTreeSet::new();
    for record in &registry.plugins {
        let parsed = manifest_of_record(record)?;
        if parsed.id != record.id
            || parsed.version != record.version
            || !seen.insert(&record.id)
            || uuid::Uuid::parse_str(&record.revision).is_err()
        {
            return Err("插件注册表记录无效".into());
        }
    }
    registry
        .plugins
        .sort_by(|left, right| left.id.cmp(&right.id));
    Ok(registry)
}

fn write_registry(data_root: &Path, registry: &Registry) -> Result<()> {
    let path = registry_path(data_root);
    check_path(data_root, &path)?;
    let bytes = serde_json::to_vec(registry).map_err(|_| "插件注册表序列化失败")?;
    if bytes.len() > 4 * 1024 * 1024 {
        return Err("插件注册表超过大小上限".into());
    }
    replace(&path, &bytes)
}

fn record_of(record: &Record) -> Value {
    json!({
        "id": record.id,
        "version": record.version,
        "revision": record.revision,
        "enabled": record.enabled,
        "installedAt": record.installed_at,
        "source": record.source,
        "protected": false,
        "manifest": record.manifest,
    })
}

pub(crate) fn list(data_root: &Path) -> Result<Value> {
    let registry = read_registry(data_root)?;
    Ok(Value::Array(
        registry.plugins.iter().map(record_of).collect(),
    ))
}

pub(crate) fn read(data_root: &Path, id: &str) -> Result<Value> {
    let registry = read_registry(data_root)?;
    registry
        .plugins
        .iter()
        .find(|record| record.id == id)
        .map(record_of)
        .ok_or_else(|| "插件未安装".into())
}

fn manifest_of_record(record: &Record) -> Result<Manifest> {
    manifest::parse(&record.manifest).map_err(|errors| errors.join("; "))
}

/// 校验 ZIP 并解包到 staging；返回 manifest 与 staging 路径。
fn extract_staging(
    data_root: &Path,
    file: impl Read + std::io::Seek,
) -> Result<(Manifest, PathBuf)> {
    let mut archive = zip::ZipArchive::new(file).map_err(|_| "插件包不是有效 ZIP".to_string())?;
    if archive.len() > MAX_ARCHIVE_ENTRIES {
        return Err("插件包条目超过上限".into());
    }
    let staging = plugins_dir(data_root)
        .join(".staging")
        .join(uuid::Uuid::new_v4().to_string());
    check_path(data_root, &staging)?;
    fs::create_dir_all(&staging).map_err(|_| "无法创建插件 staging".to_string())?;
    let result = (|| -> Result<(Manifest, PathBuf)> {
        let mut total = 0u64;
        for index in 0..archive.len() {
            let mut entry = archive
                .by_index(index)
                .map_err(|_| "无法读取插件包条目".to_string())?;
            let name = entry
                .name()
                .strip_suffix('/')
                .unwrap_or(entry.name())
                .to_owned();
            if !manifest::relative_path_ok(&name) {
                return Err(format!("插件包包含不安全路径: {name}"));
            }
            if let Some(mode) = entry.unix_mode() {
                if mode & 0o170000 == 0o120000 {
                    return Err("插件包包含符号链接".into());
                }
            }
            let size = entry.size();
            if size > MAX_ENTRY_BYTES {
                return Err("插件包单文件超过 20 MiB".into());
            }
            total = total
                .checked_add(size)
                .filter(|value| *value <= MAX_UNCOMPRESSED_BYTES)
                .ok_or("插件包解压后超过 64 MiB")?;
            let destination = staging.join(&name);
            if entry.is_dir() {
                fs::create_dir_all(&destination).map_err(|_| "无法创建插件目录".to_string())?;
            } else {
                if let Some(parent) = destination.parent() {
                    fs::create_dir_all(parent).map_err(|_| "无法创建插件目录".to_string())?;
                }
                let mut out = File::options()
                    .create_new(true)
                    .write(true)
                    .open(&destination)
                    .map_err(|_| "插件文件重复或无法写入")?;
                let mut taken = 0u64;
                let mut buffer = [0u8; 64 * 1024];
                loop {
                    let read = entry
                        .read(&mut buffer)
                        .map_err(|_| "插件包条目无法解压".to_string())?;
                    if read == 0 {
                        break;
                    }
                    taken = taken.saturating_add(read as u64);
                    if taken > size {
                        return Err("插件包单文件解压超过声明大小".into());
                    }
                    out.write_all(&buffer[..read])
                        .map_err(|_| "无法写入插件文件".to_string())?;
                }
                if taken != size {
                    return Err("插件包解压大小不符".into());
                }
            }
        }
        let manifest_path = staging.join("plugin.json");
        let bytes =
            fs::read(&manifest_path).map_err(|_| "插件包根目录缺少 plugin.json".to_string())?;
        if bytes.len() > 256 * 1024 {
            return Err("plugin.json 超过大小上限".into());
        }
        let value: Value =
            serde_json::from_slice(&bytes).map_err(|_| "plugin.json 不是有效 JSON".to_string())?;
        let parsed = manifest::parse(&value).map_err(|errors| errors.join("; "))?;
        if parsed.entries().any(|entry| !staging.join(entry).is_file()) {
            return Err("插件入口文件不存在".into());
        }
        Ok((parsed, staging.clone()))
    })();
    match result {
        Ok(pair) => Ok(pair),
        Err(error) => {
            let _ = fs::remove_dir_all(&staging);
            Err(error)
        }
    }
}

/// 从本地 `.hcmplug` 安装。调用方必须已完成文件选择器授权。
pub(crate) fn install_file(data_root: &Path, archive_path: &Path) -> Result<Value> {
    let meta = fs::symlink_metadata(archive_path).map_err(|_| "插件包不存在")?;
    if !meta.is_file()
        || meta.len() > MAX_PACKAGE_BYTES
        || !archive_path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("hcmplug"))
    {
        return Err("请选择不超过 20 MiB 的 .hcmplug 文件".into());
    }
    let file = File::open(archive_path).map_err(|_| "无法打开插件包")?;
    install(data_root, file, None)
}

pub(super) fn install(
    data_root: &Path,
    file: impl Read + std::io::Seek,
    expected: Option<(&str, &str)>,
) -> Result<Value> {
    let (manifest, staging) = extract_staging(data_root, file)?;
    let result = if expected.is_some_and(|(id, v)| manifest.id != id || manifest.version != v) {
        Err("市场包与请求的插件或版本不符".into())
    } else {
        install_staged(
            data_root,
            &manifest,
            &staging,
            if expected.is_some() { "market" } else { "file" },
        )
    };
    if result.is_err() {
        let _ = fs::remove_dir_all(&staging);
    }
    result
}

fn install_staged(
    data_root: &Path,
    manifest: &Manifest,
    staging: &Path,
    source: &str,
) -> Result<Value> {
    let mut registry = read_registry(data_root)?;
    let old = registry
        .plugins
        .iter()
        .find(|record| record.id == manifest.id)
        .cloned();
    if let Some(previous) = &old {
        if previous.source != source {
            return Err("插件来源不同，请先卸载原插件".into());
        }
        if previous.version == manifest.version {
            return Err("该版本已安装".into());
        }
        registry.plugins.retain(|r| r.id != previous.id);
    }
    let target = plugins_dir(data_root)
        .join(&manifest.id)
        .join(&manifest.version);
    check_path(data_root, &target)?;
    if target.exists() {
        return Err("插件版本目录已存在".into());
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|_| "无法创建插件版本目录".to_string())?;
    }
    fs::rename(staging, &target).map_err(|_| "无法提交插件版本目录".to_string())?;
    let manifest_value =
        serde_json::to_value(manifest).map_err(|_| "插件 manifest 序列化失败".to_string())?;
    let record = Record {
        id: manifest.id.clone(),
        version: manifest.version.clone(),
        enabled: false,
        revision: uuid::Uuid::new_v4().to_string(),
        installed_at: now_ms(),
        source: source.to_owned(),
        manifest: manifest_value,
    };
    registry.plugins.push(record.clone());
    registry
        .plugins
        .sort_by(|left, right| left.id.cmp(&right.id));
    if let Err(error) = write_registry(data_root, &registry) {
        let _ = fs::remove_dir_all(&target);
        return Err(error);
    }
    if let Some(previous) = old {
        let path = plugins_dir(data_root)
            .join(previous.id)
            .join(previous.version);
        if check_path(data_root, &path).is_ok() {
            let _ = fs::remove_dir_all(path);
        }
    }
    Ok(record_of(&record))
}

pub(crate) fn remove(data_root: &Path, id: &str, revision: &str, keep_data: bool) -> Result<Value> {
    let mut registry = read_registry(data_root)?;
    let Some(index) = registry.plugins.iter().position(|record| record.id == id) else {
        return Err("插件未安装".into());
    };
    if registry.plugins[index].revision != revision {
        return Err("插件版本或授权已改变，请重新确认".into());
    }
    let record = registry.plugins.remove(index);
    let parent = plugins_dir(data_root).join(id);
    let dir = parent.join(record.version);
    check_path(data_root, &dir)?;
    let store = store_path(data_root, id);
    if !keep_data {
        check_path(data_root, &store)?;
    }
    write_registry(data_root, &registry)?;
    if dir.exists() {
        fs::remove_dir_all(dir).map_err(|_| "无法删除插件目录")?;
    }
    let _ = fs::remove_dir(parent);
    if !keep_data && store.exists() {
        fs::remove_file(store).map_err(|_| "无法删除插件数据")?;
    }
    Ok(json!({"removed": id, "keptData": keep_data}))
}

pub(crate) fn set_enabled(
    data_root: &Path,
    id: &str,
    revision: &str,
    enabled: bool,
    grants: BTreeSet<String>,
) -> Result<Value> {
    let mut registry = read_registry(data_root)?;
    {
        let record = registry
            .plugins
            .iter_mut()
            .find(|record| record.id == id)
            .ok_or("插件未安装")?;
        if record.revision != revision
            || (enabled && grants != manifest_of_record(record)?.required())
        {
            return Err("插件版本或授权已改变，请重新确认".into());
        }
        record.enabled = enabled;
    }
    let updated = registry
        .plugins
        .iter()
        .find(|record| record.id == id)
        .cloned()
        .ok_or("插件未安装")?;
    write_registry(data_root, &registry)?;
    Ok(record_of(&updated))
}

/// 直接复用本次已核对修订号的清单，避免为同一个资源重新读取整份注册表。
pub(super) fn active_dir(data_root: &Path, manifest: &Manifest) -> Result<PathBuf> {
    let dir = plugins_dir(data_root)
        .join(&manifest.id)
        .join(&manifest.version);
    check_path(data_root, &dir)?;
    if !dir.is_dir() {
        return Err("插件目录不存在".into());
    }
    Ok(dir)
}

pub(crate) fn enabled_manifest(data_root: &Path, id: &str, revision: &str) -> Result<Manifest> {
    let registry = read_registry(data_root)?;
    let record = registry
        .plugins
        .iter()
        .find(|record| record.id == id)
        .ok_or("插件未安装")?;
    if !record.enabled || record.revision != revision {
        return Err("插件已禁用或更新".into());
    }
    manifest_of_record(record)
}

fn store_path(data_root: &Path, id: &str) -> PathBuf {
    plugins_dir(data_root)
        .join("data")
        .join(format!("{id}.json"))
}

fn read_store(data_root: &Path, id: &str) -> Result<Map<String, Value>> {
    let path = store_path(data_root, id);
    check_path(data_root, &path)?;
    if !path.exists() {
        return Ok(Map::new());
    }
    if path.metadata().map_err(|_| "无法读取插件数据")?.len() > STORE_LIMIT {
        return Err("插件数据超过上限".into());
    }
    let bytes = fs::read(&path).map_err(|_| "无法读取插件数据".to_string())?;
    if bytes.len() as u64 > STORE_LIMIT {
        return Err("插件数据超过 512 KiB 限制".into());
    }
    let value: Value =
        serde_json::from_slice(&bytes).map_err(|_| "插件数据格式无效".to_string())?;
    value
        .as_object()
        .cloned()
        .ok_or_else(|| "插件数据必须是对象".into())
}

fn write_store(data_root: &Path, id: &str, data: &Map<String, Value>) -> Result<()> {
    let bytes = serde_json::to_vec(data).map_err(|_| "插件数据序列化失败".to_string())?;
    if bytes.len() as u64 > STORE_LIMIT {
        return Err("插件数据超过 512 KiB 限制".into());
    }
    let path = store_path(data_root, id);
    check_path(data_root, &path)?;
    replace(&path, &bytes)
}

fn key_ok(key: &str) -> bool {
    !key.is_empty() && key.len() <= KEY_LIMIT && !key.chars().any(char::is_control)
}

pub(crate) fn store_get(data_root: &Path, id: &str, key: &str) -> Result<Value> {
    if !key_ok(key) {
        return Err("插件数据键无效".into());
    }
    Ok(read_store(data_root, id)?
        .get(key)
        .cloned()
        .unwrap_or(Value::Null))
}

pub(crate) fn store_set(data_root: &Path, id: &str, key: &str, value: Value) -> Result<()> {
    if !key_ok(key) {
        return Err("插件数据键无效".into());
    }
    let mut data = read_store(data_root, id)?;
    data.insert(key.to_owned(), value);
    write_store(data_root, id, &data)
}

pub(crate) fn store_remove(data_root: &Path, id: &str, key: &str) -> Result<()> {
    if !key_ok(key) {
        return Err("插件数据键无效".into());
    }
    let mut data = read_store(data_root, id)?;
    data.remove(key);
    write_store(data_root, id, &data)
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::write::FileOptions;

    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            let path =
                std::env::temp_dir().join(format!("hcmcl-ce-plugins-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(&path).unwrap();
            Self(fs::canonicalize(path).unwrap())
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn manifest_json(id: &str, version: &str) -> Value {
        json!({
            "schemaVersion": 1, "id": id, "name": "Fixture", "version": version,
            "apiVersion": 1, "description": "fixture", "author": {"name": "fixture"},
            "license": "GPL-3.0-or-later", "entry": {"type": "web", "page": "dist/index.html"},
            "contributes": {"pages": [{"id": "fixture", "titleKey": "page.title", "entry": "dist/index.html"}]},
            "permissions": ["storage:own"]
        })
    }

    fn archive(path: &Path, entries: &[(&str, &[u8], bool)]) {
        let file = File::create(path).unwrap();
        let mut zip = zip::ZipWriter::new(file);
        for (name, bytes, symlink) in entries {
            let mut options = FileOptions::default();
            if *symlink {
                options = options.unix_permissions(0o120777);
            } else {
                options = options.unix_permissions(0o644);
            }
            zip.start_file(*name, options).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap();
    }

    #[test]
    fn installs_lists_toggles_stores_and_removes() {
        let temp = Temp::new();
        let package = temp.0.join("fixture.hcmplug");
        let manifest = serde_json::to_vec(&manifest_json("org.example.fixture", "1.0.0")).unwrap();
        archive(
            &package,
            &[
                ("plugin.json", &manifest, false),
                (
                    "dist/index.html",
                    b"<html><body>fixture</body></html>",
                    false,
                ),
            ],
        );
        let installed = install_file(&temp.0, &package).unwrap();
        assert_eq!(installed["id"], "org.example.fixture");
        assert_eq!(list(&temp.0).unwrap().as_array().unwrap().len(), 1);
        let rev = installed["revision"].as_str().unwrap();
        assert!(enabled_manifest(&temp.0, "org.example.fixture", rev).is_err());
        assert!(set_enabled(&temp.0, "org.example.fixture", rev, true, BTreeSet::new()).is_err());
        set_enabled(
            &temp.0,
            "org.example.fixture",
            rev,
            true,
            BTreeSet::from(["storage:own".into()]),
        )
        .unwrap();
        let active = enabled_manifest(&temp.0, "org.example.fixture", rev).unwrap();
        assert!(active_dir(&temp.0, &active).unwrap().is_dir());
        assert!(install_file(&temp.0, &package).is_err());
        set_enabled(&temp.0, "org.example.fixture", rev, false, BTreeSet::new()).unwrap();
        assert!(enabled_manifest(&temp.0, "org.example.fixture", rev).is_err());
        store_set(&temp.0, "org.example.fixture", "greeting", json!("hi")).unwrap();
        assert!(store_set(
            &temp.0,
            "org.example.fixture",
            "oversize",
            json!("a".repeat(STORE_LIMIT as usize))
        )
        .is_err());
        assert!(store_get(&temp.0, "org.example.other", "greeting")
            .unwrap()
            .is_null());
        let next = serde_json::to_vec(&manifest_json("org.example.fixture", "2.0.0")).unwrap();
        archive(
            &package,
            &[
                ("plugin.json", &next, false),
                ("dist/index.html", b"hello", false),
            ],
        );
        assert!(install(
            &temp.0,
            File::open(&package).unwrap(),
            Some(("org.example.other", "2.0.0"))
        )
        .is_err());
        let updated = install_file(&temp.0, &package).unwrap();
        assert_eq!(updated["enabled"], false);
        assert!(remove(&temp.0, "org.example.fixture", rev, false).is_err());
        assert!(set_enabled(
            &temp.0,
            "org.example.fixture",
            rev,
            true,
            BTreeSet::from(["storage:own".into()])
        )
        .is_err());
        assert_eq!(
            store_get(&temp.0, "org.example.fixture", "greeting").unwrap(),
            json!("hi")
        );
        store_remove(&temp.0, "org.example.fixture", "greeting").unwrap();
        remove(
            &temp.0,
            "org.example.fixture",
            updated["revision"].as_str().unwrap(),
            false,
        )
        .unwrap();
        assert!(list(&temp.0).unwrap().as_array().unwrap().is_empty());
    }

    #[test]
    fn rejects_zip_slip_symlinks_and_missing_entry() {
        let temp = Temp::new();
        let manifest = serde_json::to_vec(&manifest_json("org.example.fixture", "1.0.0")).unwrap();
        let slip = temp.0.join("slip.hcmplug");
        archive(
            &slip,
            &[
                ("plugin.json", &manifest, false),
                ("../escape.txt", b"x", false),
            ],
        );
        assert!(install_file(&temp.0, &slip).is_err());
        let link = temp.0.join("link.hcmplug");
        {
            let file = File::create(&link).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            zip.start_file("plugin.json", FileOptions::default())
                .unwrap();
            zip.write_all(&manifest).unwrap();
            zip.add_symlink("dist/link", "index.html", FileOptions::default())
                .unwrap();
            zip.finish().unwrap();
        }
        assert!(install_file(&temp.0, &link).is_err());
        let missing = temp.0.join("missing.hcmplug");
        archive(&missing, &[("plugin.json", &manifest, false)]);
        assert!(install_file(&temp.0, &missing).is_err());
    }
}
