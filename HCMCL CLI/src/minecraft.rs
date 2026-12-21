//! Minecraft 版本清单、安装、Java 探测与自动安装、加载器与启动。

use crate::net::{self, download, download_hashed, download_hashed_once, get_json, get_text, mirror_url, Hashes};
use crate::state::{Account, Settings, APP_VERSION};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::io::{AsyncBufReadExt, BufReader as AsyncBufReader};
use tokio::process::Command as TokioCommand;
use tokio::task::JoinSet;

const MANIFEST_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const JAVA_MIRROR_PREFIXES: [&str; 2] = ["https://ghfast.top/", "https://gh-proxy.com/"];

pub type Progress = Arc<dyn Fn(String) + Send + Sync>;

#[derive(Clone, Debug)]
pub struct VersionSummary {
    pub id: String,
    pub kind: String,
    pub url: String,
}

#[derive(Clone, Debug)]
pub struct InstalledVersion {
    pub id: String,
    pub mc_version: String,
    pub loader: String,
    pub dir: PathBuf,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

pub async fn fetch_manifest(client: &reqwest::Client, mirror: &str) -> Result<Vec<VersionSummary>, String> {
    let url = mirror_url(mirror, MANIFEST_URL);
    let value = get_json(client, &url).await?;
    let mut out = Vec::new();
    if let Some(list) = value["versions"].as_array() {
        for item in list {
            let id = item["id"].as_str().unwrap_or("").to_string();
            let kind = item["type"].as_str().unwrap_or("").to_string();
            let url = item["url"].as_str().unwrap_or("").to_string();
            if !id.is_empty() && !url.is_empty() {
                out.push(VersionSummary { id, kind, url });
            }
        }
    }
    if out.is_empty() {
        return Err("版本清单为空".into());
    }
    Ok(out)
}

fn read_version_json(game_dir: &Path, id: &str) -> Result<Value, String> {
    let path = game_dir.join("versions").join(id).join(format!("{id}.json"));
    let text = fs::read_to_string(&path)
        .map_err(|_| format!("缺少版本配置 {id}.json，请先安装好版本"))?;
    serde_json::from_str(&text).map_err(|_| "版本配置 JSON 无效".to_string())
}

/// 从子版本一路沿 `inheritsFrom` 读到最底层原版，返回 子 → 父 顺序。
fn version_chain(game_dir: &Path, id: &str) -> Result<Vec<(String, Value)>, String> {
    let mut chain = Vec::new();
    let mut seen = BTreeSet::new();
    let mut current = id.to_string();
    for _ in 0..16 {
        if !seen.insert(current.clone()) {
            return Err("版本继承关系出现循环".into());
        }
        let value = read_version_json(game_dir, &current)?;
        let parent = value["inheritsFrom"].as_str().unwrap_or("").to_string();
        chain.push((current.clone(), value));
        if parent.is_empty() || parent == current {
            return Ok(chain);
        }
        current = parent;
    }
    Err("版本继承层级过深".into())
}

fn loader_from_libraries(libs: &[Value]) -> Option<&'static str> {
    let mut fabric = false;
    let mut quilt = false;
    let mut neoforge = false;
    let mut forge = false;
    for lib in libs {
        let Some(name) = lib["name"].as_str() else { continue };
        let low = name.to_ascii_lowercase();
        if low.starts_with("net.fabricmc:") {
            fabric = true;
        } else if low.starts_with("org.quiltmc:") {
            quilt = true;
        } else if low.starts_with("net.neoforged:") {
            neoforge = true;
        } else if low.starts_with("net.minecraftforge:") {
            forge = true;
        }
    }
    if fabric {
        Some("fabric")
    } else if quilt {
        Some("quilt")
    } else if neoforge {
        Some("neoforge")
    } else if forge {
        Some("forge")
    } else {
        None
    }
}

fn loader_label(loader: Option<&str>, inherited: bool) -> String {
    match loader {
        Some("fabric") => "Fabric".into(),
        Some("quilt") => "Quilt".into(),
        Some("neoforge") => "NeoForge".into(),
        Some("forge") => "Forge".into(),
        _ if inherited => "继承".into(),
        _ => "原版".into(),
    }
}

fn loader_hint_from_ids(chain: &[(String, Value)]) -> Option<&'static str> {
    for (_, value) in chain.iter().rev() {
        let id = value["id"].as_str().unwrap_or("").to_ascii_lowercase();
        if id.contains("neoforge") {
            return Some("neoforge");
        }
        if id.contains("fabric") {
            return Some("fabric");
        }
        if id.contains("quilt") {
            return Some("quilt");
        }
        if id.contains("forge") {
            return Some("forge");
        }
    }
    None
}

pub fn scan_installed(game_dir: &Path) -> Vec<InstalledVersion> {
    let mut out = Vec::new();
    let versions = game_dir.join("versions");
    let Ok(entries) = fs::read_dir(&versions) else {
        return out;
    };
    for entry in entries.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let Some(name) = dir.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let Ok(value) = read_version_json(game_dir, name) else {
            continue;
        };
        let direct_id = value["id"].as_str().unwrap_or(name).to_string();
        let chain = version_chain(game_dir, name).unwrap_or_else(|_| vec![(name.to_string(), value.clone())]);
        let root_id = chain
            .last()
            .map(|(id, v)| v["id"].as_str().filter(|s| !s.is_empty()).unwrap_or(id).to_string())
            .unwrap_or_else(|| direct_id.clone());
        let mut all_libs = Vec::new();
        for (_, item) in &chain {
            if let Some(list) = item["libraries"].as_array() {
                all_libs.extend(list.iter().cloned());
            }
        }
        let loader = loader_from_libraries(&all_libs).or_else(|| loader_hint_from_ids(&chain));
        let inherited = !value["inheritsFrom"].as_str().unwrap_or("").is_empty();
        out.push(InstalledVersion {
            id: direct_id,
            mc_version: root_id,
            loader: loader_label(loader, inherited),
            dir,
        });
    }
    out.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()));
    out
}

/// 给其它模块（Modrinth 兼容筛选 / 导出 / Java 需求）使用的实例上下文：
/// (实例目录, 实际 Minecraft 版本, 小写加载器名或空串)
pub fn version_context(game_dir: &Path, version_id: &str) -> (PathBuf, String, String) {
    if version_id.trim().is_empty() {
        return (game_dir.to_path_buf(), String::new(), String::new());
    }
    let dir = game_dir.join("versions").join(version_id);
    let base = if dir.is_dir() { dir } else { game_dir.to_path_buf() };
    match resolve_version(game_dir, version_id) {
        Ok((merged, base_id)) => {
            let libs = merged["libraries"].as_array().cloned().unwrap_or_default();
            let loader = loader_from_libraries(&libs)
                .or_else(|| loader_hint_from_ids(&[(version_id.to_string(), merged.clone())]))
                .unwrap_or("")
                .to_string();
            (base, base_id, loader)
        }
        Err(_) => (base, String::new(), String::new()),
    }
}

fn os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

fn arch_bits() -> &'static str {
    if cfg!(target_pointer_width = "64") { "64" } else { "32" }
}

fn arch_matches(expected: &str) -> bool {
    let actual = std::env::consts::ARCH;
    expected == actual
        || (actual == "x86" && matches!(expected, "x86" | "i386" | "i686"))
        || (actual == "x86_64" && matches!(expected, "x86_64" | "amd64" | "x64"))
        || (actual == "aarch64" && matches!(expected, "aarch64" | "arm64"))
}

fn rule_matches(rule: &Value) -> bool {
    // CLI 不启用 demo / 自定义分辨率 / QuickPlay；所有 feature 均为 false。
    if let Some(features) = rule.get("features").and_then(Value::as_object) {
        for expected in features.values() {
            if expected.as_bool().unwrap_or(false) {
                return false;
            }
        }
    }
    if let Some(os) = rule.get("os").and_then(Value::as_object) {
        if let Some(name) = os.get("name").and_then(Value::as_str) {
            if !name.is_empty() && name != os_name() {
                return false;
            }
        }
        if let Some(arch) = os.get("arch").and_then(Value::as_str) {
            if !arch.is_empty() && !arch_matches(arch) {
                return false;
            }
        }
    }
    true
}

fn rules_allow(rules: Option<&Value>) -> bool {
    let Some(rules) = rules.and_then(Value::as_array) else {
        return true;
    };
    if rules.is_empty() {
        return true;
    }
    let mut allowed = false;
    for rule in rules {
        if !rule_matches(rule) {
            continue;
        }
        match rule["action"].as_str().unwrap_or("allow") {
            "allow" => allowed = true,
            "disallow" => allowed = false,
            _ => {}
        }
    }
    allowed
}

fn lib_allowed(lib: &Value) -> bool {
    rules_allow(lib.get("rules"))
}

fn maven_path(name: &str) -> Option<String> {
    let (coord, ext) = match name.split_once('@') {
        Some((coord, ext)) => (coord, ext),
        None => (name, "jar"),
    };
    let parts: Vec<&str> = coord.split(':').collect();
    if parts.len() < 3 {
        return None;
    }
    let group = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let classifier = if parts.len() >= 4 { format!("-{}", parts[3]) } else { String::new() };
    Some(format!(
        "{group}/{artifact}/{version}/{artifact}-{version}{classifier}.{ext}"
    ))
}

fn maven_url(path: &str) -> String {
    format!("https://libraries.minecraft.net/{path}")
}

fn native_classifier_matches_arch(classifier: &str) -> bool {
    let arch = if cfg!(target_arch = "x86") {
        "x86"
    } else if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x64"
    };
    if arch == "x64" {
        !classifier.ends_with("-x86") && !classifier.ends_with("-arm64")
    } else if arch == "x86" {
        classifier.ends_with("-x86")
    } else {
        classifier.ends_with("-arm64")
    }
}

/// 合并继承后的库列表：按 group:artifact:classifier 去重，子版本覆盖父版本同坐标，
/// 并保留该坐标首次出现的位置（与桌面端依赖选择行为一致）。
/// 现代版本的原生库按操作系统规则放行但带 `natives-<os>-<arch>` 分类器，这里再按当前架构筛掉其它架构。
fn select_libraries(version: &Value) -> Vec<&Value> {
    let mut order: Vec<String> = Vec::new();
    let mut map: BTreeMap<String, &Value> = BTreeMap::new();
    if let Some(libs) = version["libraries"].as_array() {
        for lib in libs {
            if !lib_allowed(lib) {
                continue;
            }
            let Some(name) = lib["name"].as_str() else { continue };
            let coord = name.split_once('@').map(|(c, _)| c).unwrap_or(name);
            let parts: Vec<&str> = coord.split(':').collect();
            if parts.len() < 3 {
                continue;
            }
            let classifier = parts.get(3).copied().unwrap_or("");
            if classifier.starts_with("natives-") && !native_classifier_matches_arch(classifier) {
                continue;
            }
            let key = format!("{}:{}:{}", parts[0], parts[1], classifier);
            if !map.contains_key(&key) {
                order.push(key.clone());
            }
            map.insert(key, lib);
        }
    }
    order.into_iter().filter_map(|key| map.get(&key).copied()).collect()
}

fn library_path(lib: &Value) -> Option<PathBuf> {
    let downloads = lib.get("downloads");
    let classifier_only = downloads.and_then(|d| d.get("classifiers")).is_some()
        && downloads.and_then(|d| d.get("artifact")).is_none();
    if classifier_only {
        return None;
    }
    if let Some(path) = downloads
        .and_then(|d| d.get("artifact"))
        .and_then(|a| a["path"].as_str())
        .filter(|p| !p.is_empty())
    {
        return Some(PathBuf::from(path));
    }
    let name = lib["name"].as_str()?;
    if name.split(':').count() == 3 {
        maven_path(name).map(PathBuf::from)
    } else {
        None
    }
}

/// 合并版本继承链（原版 → Fabric/Forge/NeoForge → 整合包实例），返回 (合并后的 JSON, 最底层原版 id)。
fn resolve_version(game_dir: &Path, id: &str) -> Result<(Value, String), String> {
    let mut chain = version_chain(game_dir, id)?;
    let base_id = chain.last().map(|(id, _)| id.clone()).unwrap_or_else(|| id.to_string());
    chain.reverse();
    let (_, root) = chain.first().ok_or_else(|| "版本继承链为空".to_string())?;
    let mut merged = root.clone();
    let mut args_obj: Option<Value> = if root.get("arguments").and_then(Value::as_object).is_some() {
        let mut base = root["arguments"].clone();
        if base.get("jvm").and_then(Value::as_array).is_none() {
            base["jvm"] = json!([]);
        }
        if base.get("game").and_then(Value::as_array).is_none() {
            base["game"] = json!([]);
        }
        Some(base)
    } else if let Some(raw) = root["minecraftArguments"].as_str().filter(|s| !s.is_empty()) {
        Some(json!({"jvm": [], "game": raw.split_whitespace().collect::<Vec<_>>()}))
    } else {
        None
    };
    if let Some(args) = &args_obj {
        merged["arguments"] = args.clone();
    }
    for (child_id, child) in chain.iter().skip(1) {
        if let Some(obj) = child.as_object() {
            for (k, v) in obj {
                if matches!(k.as_str(), "libraries" | "arguments" | "downloads" | "minecraftArguments" | "inheritsFrom") {
                    continue;
                }
                if matches!(k.as_str(), "mainClass" | "assetIndex" | "assets" | "javaVersion" | "logging")
                    && (v.is_null() || v.as_str() == Some(""))
                {
                    continue;
                }
                merged[k] = v.clone();
            }
        }
        let mut downloads = merged
            .get("downloads")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        if let Some(extra) = child.get("downloads").and_then(Value::as_object) {
            for (k, v) in extra {
                downloads.insert(k.clone(), v.clone());
            }
        }
        if !downloads.is_empty() {
            merged["downloads"] = Value::Object(downloads);
        }
        let mut libs = merged
            .get("libraries")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        if let Some(child_libs) = child.get("libraries").and_then(Value::as_array) {
            libs.extend(child_libs.iter().cloned());
        }
        merged["libraries"] = Value::Array(libs);
        if let Some(child_args) = child.get("arguments").and_then(Value::as_object) {
            let mut base = args_obj.take().unwrap_or_else(|| json!({"jvm": [], "game": []}));
            if base.get("jvm").and_then(Value::as_array).is_none() {
                base["jvm"] = json!([]);
            }
            if base.get("game").and_then(Value::as_array).is_none() {
                base["game"] = json!([]);
            }
            for key in ["jvm", "game"] {
                if let Some(list) = child_args.get(key).and_then(Value::as_array) {
                    if let Some(arr) = base[key].as_array_mut() {
                        arr.extend(list.iter().cloned());
                    }
                }
            }
            args_obj = Some(base);
        } else if let Some(raw) = child.get("minecraftArguments").and_then(Value::as_str).filter(|s| !s.is_empty()) {
            if args_obj.is_none() {
                args_obj = Some(json!({"jvm": [], "game": raw.split_whitespace().collect::<Vec<_>>()}));
            } else if let Some(game) = args_obj
                .as_mut()
                .and_then(|a| a.get_mut("game"))
                .and_then(Value::as_array_mut)
            {
                game.extend(raw.split_whitespace().map(|s| Value::String(s.to_string())));
            }
        }
        merged["id"] = json!(child_id);
    }
    if let Some(args) = args_obj {
        merged["arguments"] = args;
    }
    if let Some(obj) = merged.as_object_mut() {
        obj.remove("inheritsFrom");
    }
    Ok((merged, base_id))
}

fn push_job(
    list: &mut Vec<(String, PathBuf, Option<String>)>,
    seen: &mut BTreeSet<PathBuf>,
    url: String,
    dest: PathBuf,
    sha1: Option<String>,
) {
    if url.starts_with("https://") && seen.insert(dest.clone()) {
        list.push((url, dest, sha1));
    }
}

fn collect_download_jobs(
    version: &Value,
    base_id: &str,
    game_dir: &Path,
) -> Result<(Vec<(String, PathBuf, Option<String>)>, Vec<(String, PathBuf, Option<String>)>), String> {
    let mut files = Vec::new();
    let mut natives = Vec::new();
    let mut seen = BTreeSet::new();
    if let Some(client) = version.get("downloads").and_then(|d| d.get("client")) {
        if let Some(url) = client["url"].as_str() {
            let dest = game_dir.join("versions").join(base_id).join(format!("{base_id}.jar"));
            push_job(&mut files, &mut seen, url.to_string(), dest, client["sha1"].as_str().map(str::to_string));
        }
    }
    for lib in select_libraries(version) {
        let downloads = lib.get("downloads");
        let classifier_only = downloads.and_then(|d| d.get("classifiers")).is_some()
            && downloads.and_then(|d| d.get("artifact")).is_none();
        if let Some(artifact) = downloads.and_then(|d| d.get("artifact")) {
            let url = artifact["url"].as_str().unwrap_or("").to_string();
            let path = artifact["path"].as_str().unwrap_or("");
            if !url.is_empty() && !path.is_empty() {
                push_job(
                    &mut files,
                    &mut seen,
                    url,
                    game_dir.join("libraries").join(path),
                    artifact["sha1"].as_str().map(str::to_string),
                );
            }
        } else if !classifier_only {
            if let Some(name) = lib["name"].as_str() {
                if let Some(path) = maven_path(name) {
                    push_job(
                        &mut files,
                        &mut seen,
                        maven_url(&path),
                        game_dir.join("libraries").join(&path),
                        None,
                    );
                }
            }
        }
        if let Some(native_map) = lib.get("natives").and_then(Value::as_object) {
            if let Some(classifier) = native_map.get(os_name()).and_then(Value::as_str) {
                let classifier = classifier.replace("${arch}", arch_bits());
                let entry = lib
                    .get("downloads")
                    .and_then(|d| d.get("classifiers"))
                    .and_then(|c| c.get(&classifier));
                let (url, path, sha1) = if let Some(entry) = entry {
                    let url = entry["url"].as_str().unwrap_or("").to_string();
                    let path = entry["path"].as_str().unwrap_or("").to_string();
                    let sha1 = entry["sha1"].as_str().map(str::to_string);
                    let dest = if path.is_empty() {
                        game_dir.join("libraries").join(format!("{classifier}.jar"))
                    } else {
                        game_dir.join("libraries").join(&path)
                    };
                    (url, dest, sha1)
                } else if let Some(name) = lib["name"].as_str() {
                    match maven_path(&format!("{name}:{classifier}")) {
                        Some(rel) => {
                            (maven_url(&rel), game_dir.join("libraries").join(&rel), None)
                        }
                        None => (String::new(), PathBuf::new(), None),
                    }
                } else {
                    (String::new(), PathBuf::new(), None)
                };
                if !url.is_empty() {
                    push_job(&mut natives, &mut seen, url, path, sha1);
                }
            }
        }
    }
    if let Some(file) = version.get("logging").and_then(|l| l.get("client")).and_then(|c| c.get("file")) {
        if let (Some(id), Some(url)) = (
            file["id"].as_str().filter(|s| !s.is_empty() && !s.contains(['/', '\\']) && *s != ".." && *s != "."),
            file["url"].as_str(),
        ) {
            push_job(
                &mut files,
                &mut seen,
                url.to_string(),
                game_dir.join("assets").join("log_configs").join(id),
                file["sha1"].as_str().map(str::to_string),
            );
        }
    }
    Ok((files, natives))
}

async fn download_many(
    client: reqwest::Client,
    mirror: String,
    items: Vec<(String, PathBuf, Option<String>)>,
    limit: usize,
    label: &'static str,
    progress: Progress,
) -> Result<(), String> {
    let total = items.len();
    if total == 0 {
        return Ok(());
    }
    let limit = limit.clamp(1, 64);
    progress(format!("{label}：共 {total} 个文件"));
    let mut set: JoinSet<Result<(), String>> = JoinSet::new();
    let mut iter = items.into_iter();
    let mut done = 0usize;
    loop {
        while set.len() < limit {
            match iter.next() {
                Some((url, dest, sha1)) => {
                    let client = client.clone();
                    let mirror = mirror.clone();
                    set.spawn(async move {
                        download(&client, &mirror, &url, &dest, sha1.as_deref()).await.map(|_| ())
                    });
                }
                None => break,
            }
        }
        if set.is_empty() {
            break;
        }
        match set.join_next().await {
            Some(Ok(Ok(()))) => {
                done += 1;
                if done == total || done % 25 == 0 {
                    progress(format!("{label}：{done}/{total}"));
                }
            }
            Some(Ok(Err(e))) => {
                set.abort_all();
                while set.join_next().await.is_some() {}
                return Err(e);
            }
            Some(Err(e)) => {
                set.abort_all();
                while set.join_next().await.is_some() {}
                return Err(format!("下载任务异常：{e}"));
            }
            None => break,
        }
    }
    progress(format!("{label}：完成 {done}/{total}"));
    Ok(())
}

pub async fn install_version(
    client: &reqwest::Client,
    mirror: &str,
    game_dir: &Path,
    summary: &VersionSummary,
    max_concurrent: usize,
    progress: Progress,
) -> Result<(), String> {
    progress(format!("读取版本 {} 的清单…", summary.id));
    let version_url = mirror_url(mirror, &summary.url);
    let version = get_json(client, &version_url).await?;
    let id = version["id"].as_str().unwrap_or(&summary.id).to_string();
    let version_dir = game_dir.join("versions").join(&id);
    fs::create_dir_all(&version_dir).map_err(|e| format!("创建版本目录失败：{e}"))?;
    let (files, natives) = collect_download_jobs(&version, &id, game_dir)?;
    let mut all_files = files;
    all_files.extend(natives);
    download_many(
        client.clone(),
        mirror.to_string(),
        all_files,
        max_concurrent,
        "下载库与客户端",
        progress.clone(),
    )
    .await?;

    if let Some(asset_index) = version.get("assetIndex") {
        if let Some(url) = asset_index["url"].as_str().filter(|u| u.starts_with("https://")) {
            let raw_id = asset_index["id"].as_str().unwrap_or("legacy");
            let index_id: String = raw_id
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
                .collect();
            if index_id.is_empty() {
                return Err("资源索引 id 无效".into());
            }
            let index_path = game_dir.join("assets").join("indexes").join(format!("{index_id}.json"));
            progress("下载资源索引…".into());
            if let Some(parent) = index_path.parent() {
                fs::create_dir_all(parent).map_err(|e| format!("创建资源目录失败：{e}"))?;
            }
            download(client, mirror, url, &index_path, asset_index["sha1"].as_str()).await?;
            let bytes = fs::read(&index_path).map_err(|e| format!("读取资源索引失败：{e}"))?;
            let index: Value = serde_json::from_slice(&bytes).map_err(|_| "资源索引 JSON 无效".to_string())?;
            if let Some(objects) = index["objects"].as_object() {
                let mut jobs = Vec::new();
                for (_name, obj) in objects {
                    let hash = obj["hash"].as_str().unwrap_or("");
                    if hash.len() < 40 || !hash.bytes().all(|b| b.is_ascii_hexdigit()) {
                        continue;
                    }
                    let dest = game_dir.join("assets").join("objects").join(&hash[..2]).join(hash);
                    let url = format!("https://resources.download.minecraft.net/{}/{}", &hash[..2], hash);
                    jobs.push((url, dest, Some(hash.to_string())));
                }
                let count = jobs.len();
                let batch = jobs.into_iter().take(40000).collect::<Vec<_>>();
                progress(format!("下载游戏资源（{} 个对象，约需几分钟）…", count));
                download_many(
                    client.clone(),
                    mirror.to_string(),
                    batch,
                    max_concurrent,
                    "下载资源",
                    progress.clone(),
                )
                .await?;
                let virtual_assets = index["virtual"].as_bool().unwrap_or(false);
                let map_resources = index["map_to_resources"].as_bool().unwrap_or(false);
                if virtual_assets || map_resources {
                    for (name, obj) in objects {
                        let hash = obj["hash"].as_str().unwrap_or("");
                        if hash.len() < 40 {
                            continue;
                        }
                        let src = game_dir.join("assets").join("objects").join(&hash[..2]).join(hash);
                        if !src.is_file() {
                            continue;
                        }
                        let Some(rel) = Path::new(name)
                            .components()
                            .all(|c| matches!(c, std::path::Component::Normal(_)))
                            .then(|| PathBuf::from(name))
                        else {
                            continue;
                        };
                        if virtual_assets {
                            let dest = game_dir.join("assets").join("virtual").join(&index_id).join(&rel);
                            if !dest.is_file() {
                                if let Some(parent) = dest.parent() {
                                    let _ = fs::create_dir_all(parent);
                                }
                                let _ = fs::copy(&src, &dest);
                            }
                        }
                        if map_resources {
                            let dest = game_dir.join("resources").join(&rel);
                            if !dest.is_file() {
                                if let Some(parent) = dest.parent() {
                                    let _ = fs::create_dir_all(parent);
                                }
                                let _ = fs::copy(&src, &dest);
                            }
                        }
                    }
                }
            }
        }
    }
    fs::write(
        version_dir.join(format!("{id}.json")),
        serde_json::to_vec_pretty(&version).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("写入版本 JSON 失败：{e}"))?;
    progress(format!("版本 {} 安装完成", id));
    Ok(())
}

async fn fabric_get_json(client: &reqwest::Client, mirror: &str, path: &str) -> Result<Value, String> {
    let mut urls = Vec::new();
    if mirror == "bmclapi" {
        urls.push(format!("https://bmclapi2.bangbang93.com/fabric-meta{path}"));
    }
    urls.push(format!("https://meta.fabricmc.net{path}"));
    let mut last = String::new();
    for url in urls {
        match get_json(client, &url).await {
            Ok(v) => return Ok(v),
            Err(e) => last = format!("{url}：{e}"),
        }
    }
    Err(format!("获取 Fabric 元数据失败（{last}）"))
}

/// 为已安装的原版版本安装最新稳定版 Fabric 加载器，返回生成的版本 id。
pub async fn install_fabric(
    client: &reqwest::Client,
    mirror: &str,
    game_dir: &Path,
    mc_id: &str,
    max_concurrent: usize,
    progress: Progress,
) -> Result<String, String> {
    install_fabric_at(client, mirror, game_dir, mc_id, None, max_concurrent, progress).await
}

/// 指定 Fabric 加载器版本（如整合包 dependencies 里的 `fabric-loader`）；None 表示最新稳定版。
pub async fn install_fabric_at(
    client: &reqwest::Client,
    mirror: &str,
    game_dir: &Path,
    mc_id: &str,
    requested_loader: Option<&str>,
    max_concurrent: usize,
    progress: Progress,
) -> Result<String, String> {
    let base_json = game_dir.join("versions").join(mc_id).join(format!("{mc_id}.json"));
    if !base_json.is_file() {
        return Err(format!("请先安装原版 {mc_id}"));
    }
    progress(format!("查询 {mc_id} 的 Fabric 加载器…"));
    let loader = match requested_loader.map(str::trim).filter(|s| !s.is_empty()) {
        Some(version) => version.to_string(),
        None => {
            let loaders = fabric_get_json(client, mirror, &format!("/v2/versions/loader/{mc_id}")).await?;
            loaders
                .as_array()
                .and_then(|arr| {
                    arr.iter()
                        .find(|x| x["loader"]["stable"].as_bool().unwrap_or(false))
                        .or_else(|| arr.first())
                })
                .and_then(|x| x["loader"]["version"].as_str())
                .ok_or_else(|| format!("没有找到 {mc_id} 可用的 Fabric 加载器"))?
                .to_string()
        }
    };
    let profile = fabric_get_json(
        client,
        mirror,
        &format!("/v2/versions/loader/{mc_id}/{loader}/profile/json"),
    )
    .await?;
    let id = profile["id"]
        .as_str()
        .map(str::to_string)
        .unwrap_or_else(|| format!("fabric-loader-{loader}-{mc_id}"));
    let mut jobs: Vec<(String, PathBuf, Option<String>)> = Vec::new();
    let mut seen = BTreeSet::new();
    if let Some(libs) = profile["libraries"].as_array() {
        for lib in libs {
            if !lib_allowed(lib) {
                continue;
            }
            let (url, rel, sha1) = if let Some(artifact) = lib.get("downloads").and_then(|d| d.get("artifact")) {
                let url = artifact["url"].as_str().unwrap_or("").to_string();
                let rel = artifact["path"].as_str().unwrap_or("").to_string();
                let sha1 = artifact["sha1"].as_str().map(str::to_string);
                (url, rel, sha1)
            } else if let Some(name) = lib["name"].as_str() {
                match maven_path(name) {
                    Some(rel) => {
                        let base = lib["url"]
                            .as_str()
                            .unwrap_or("https://maven.fabricmc.net/")
                            .trim_end_matches('/');
                        (format!("{base}/{rel}"), rel, lib["sha1"].as_str().map(str::to_string))
                    }
                    None => continue,
                }
            } else {
                continue;
            };
            if url.starts_with("https://") && !rel.is_empty() {
                let dest = game_dir.join("libraries").join(&rel);
                if seen.insert(dest.clone()) {
                    jobs.push((url, dest, sha1));
                }
            }
        }
    }
    download_many(
        client.clone(),
        mirror.to_string(),
        jobs,
        max_concurrent,
        "下载 Fabric 库",
        progress.clone(),
    )
    .await?;
    let version_dir = game_dir.join("versions").join(&id);
    fs::create_dir_all(&version_dir).map_err(|e| format!("创建 Fabric 版本目录失败：{e}"))?;
    fs::write(
        version_dir.join(format!("{id}.json")),
        serde_json::to_vec_pretty(&profile).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("写入 Fabric 配置失败：{e}"))?;
    progress(format!("Fabric 加载器安装完成：{id}"));
    Ok(id)
}

fn go_arch() -> &'static str {
    if cfg!(target_arch = "aarch64") {
        "aarch64"
    } else if cfg!(target_arch = "x86") {
        "x86"
    } else {
        "x64"
    }
}

fn find_java_in_dir(dir: &Path) -> Option<PathBuf> {
    fn walk(dir: &Path, depth: usize, budget: &mut usize) -> Option<PathBuf> {
        if depth > 6 || *budget == 0 {
            return None;
        }
        *budget -= 1;
        let candidate = java_executable(dir);
        if candidate.is_file() {
            return Some(candidate);
        }
        let mac_java = java_executable(&dir.join("Contents").join("Home"));
        if mac_java.is_file() {
            return Some(mac_java);
        }
        let entries = fs::read_dir(dir).ok()?;
        for entry in entries.flatten().take(64) {
            let path = entry.path();
            if path.is_dir() {
                if let Some(found) = walk(&path, depth + 1, budget) {
                    return Some(found);
                }
            }
        }
        None
    }
    let mut budget = 400usize;
    walk(dir, 0, &mut budget)
}

async fn download_java_archive(archive: &Path, link: &str, checksum: &str) -> Result<(), String> {
    if archive.is_file() {
        if let Ok(actual) = net::file_sha256(archive) {
            if actual.eq_ignore_ascii_case(checksum) {
                return Ok(());
            }
        }
        let _ = fs::remove_file(archive);
    }
    let client = net::client()?;
    // GitHub 直连在国内网络常超时/证书受阻，先尝试镜像前缀，最后再直连官方地址。
    let mut candidates: Vec<String> = JAVA_MIRROR_PREFIXES
        .iter()
        .map(|prefix| format!("{prefix}{link}"))
        .collect();
    candidates.push(link.to_string());
    let mut errors = Vec::new();
    for candidate in candidates {
        if !candidate.starts_with("https://") {
            continue;
        }
        match download_hashed_once(
            &client,
            "official",
            &candidate,
            archive,
            Hashes { sha256: Some(checksum), ..Default::default() },
        )
        .await
        {
            Ok(_) => return Ok(()),
            Err(e) => {
                if e.contains("已取消重定向下载") {
                    return Err(e);
                }
                errors.push(format!("{candidate}：{e}"));
            }
        }
    }
    Err(format!("下载 Java 归档失败：{}", errors.join("；")))
}

/// 通过 Adoptium API 自动下载并解压 JRE；返回 java 可执行文件路径。
pub async fn install_java(data_root: &Path, major: u32, progress: Progress) -> Result<PathBuf, String> {
    let os = if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "mac"
    } else {
        "linux"
    };
    let arch = go_arch();
    let client = net::client()?;
    let cache = data_root.join(".hcmcl-cache").join("java");
    fs::create_dir_all(&cache).map_err(|e| format!("创建缓存目录失败：{e}"))?;
    let meta_cache = cache.join(format!("{major}-{os}-{arch}.json"));
    progress(format!("查询 Adoptium Temurin {major} JRE（{os}-{arch}）…"));
    let meta_url = format!(
        "https://api.adoptium.net/v3/assets/latest/{major}/hotspot?architecture={arch}&image_type=jre&os={os}&vendor=eclipse"
    );
    let meta = match get_json(&client, &meta_url).await {
        Ok(v) => {
            let _ = fs::write(&meta_cache, serde_json::to_vec_pretty(&v).unwrap_or_default());
            v
        }
        Err(e) => {
            let cached = fs::read(&meta_cache)
                .ok()
                .and_then(|b| serde_json::from_slice::<Value>(&b).ok());
            match cached {
                Some(v) => {
                    progress(format!("Adoptium 元数据不可达，使用缓存：{e}"));
                    v
                }
                None => return Err(format!("获取 Adoptium 元数据失败：{e}")),
            }
        }
    };
    let pkg = meta
        .as_array()
        .and_then(|arr| {
            arr.iter().find_map(|item| {
                let package = item.get("binary")?.get("package")?;
                let link = package["link"].as_str()?;
                let checksum = package["checksum"].as_str()?;
                let name = package["name"].as_str()?;
                if link.starts_with("https://") && checksum.len() == 64 && !name.is_empty() {
                    Some(package.clone())
                } else {
                    None
                }
            })
        })
        .ok_or_else(|| format!("Adoptium 没有当前平台可用的 Java {major} 包"))?;
    let link = pkg["link"].as_str().unwrap_or("");
    let checksum = pkg["checksum"].as_str().unwrap_or("").to_ascii_lowercase();
    let name = pkg["name"].as_str().unwrap_or("jre");
    let safe_name: String = name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || ".-_".contains(*c))
        .collect();
    let lower_name = safe_name.to_ascii_lowercase();
    if !(lower_name.ends_with(".zip") || lower_name.ends_with(".tar.gz") || lower_name.ends_with(".tgz")) {
        return Err("Adoptium 返回了不支持的 Java 归档格式".into());
    }
    let archive = cache.join(&safe_name);
    if !archive.is_file() || net::file_sha256(&archive).map(|h| !h.eq_ignore_ascii_case(&checksum)).unwrap_or(true) {
        progress(format!("下载 Java {major}：{name}"));
        download_java_archive(&archive, link, &checksum).await?;
    }
    let java_root = data_root.join("java");
    fs::create_dir_all(&java_root).map_err(|e| format!("创建 Java 目录失败：{e}"))?;
    let base = java_root.join(format!("jre-{major}"));
    let stage = java_root.join(format!(".jre-{major}.staging-{}", uuid::Uuid::new_v4()));
    let extracted: Result<PathBuf, String> = (|| {
        fs::create_dir_all(&stage).map_err(|e| format!("创建 Java 解压目录失败：{e}"))?;
        progress(format!("解压 Java {major}…"));
        if lower_name.ends_with(".zip") {
            let file = fs::File::open(&archive).map_err(|e| format!("打开 Java 压缩包失败：{e}"))?;
            let mut zip = zip::ZipArchive::new(file).map_err(|e| format!("Java 压缩包无效：{e}"))?;
            for i in 0..zip.len() {
                let mut entry = zip.by_index(i).map_err(|e| format!("读取 Java 压缩包失败：{e}"))?;
                let Some(enclosed) = entry.enclosed_name() else { continue };
                let out = stage.join(enclosed);
                if entry.is_dir() {
                    let _ = fs::create_dir_all(&out);
                    continue;
                }
                if let Some(parent) = out.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                let mut file = fs::File::create(&out).map_err(|e| format!("解压 Java 失败：{e}"))?;
                std::io::copy(&mut entry, &mut file).map_err(|e| format!("解压 Java 失败：{e}"))?;
            }
        } else {
            let file = fs::File::open(&archive).map_err(|e| format!("打开 Java 压缩包失败：{e}"))?;
            let gz = flate2::read::GzDecoder::new(file);
            let mut tar = tar::Archive::new(gz);
            tar.unpack(&stage).map_err(|e| format!("解压 Java 失败：{e}"))?;
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fn fix(dir: &Path) {
                let Ok(entries) = fs::read_dir(dir) else { return };
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_dir() {
                        fix(&path);
                    } else if path.file_name().and_then(|n| n.to_str()) == Some("jspawnhelper") {
                        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o755));
                    }
                }
            }
            let bin = stage.join("bin");
            if let Ok(entries) = fs::read_dir(&bin) {
                for entry in entries.flatten() {
                    if entry.path().is_file() {
                        let _ = fs::set_permissions(entry.path(), fs::Permissions::from_mode(0o755));
                    }
                }
            }
            fix(&stage);
        }
        let java = find_java_in_dir(&stage).ok_or_else(|| "解压后未找到 java 可执行文件".to_string())?;
        if java_major(&java).is_none() {
            return Err("解压后的 Java 无法启动（java -version 失败）".into());
        }
        let rel = java.strip_prefix(&stage).map_err(|_| "Java 路径无效".to_string())?.to_path_buf();
        if base.exists() {
            fs::remove_dir_all(&base).map_err(|e| format!("替换旧 Java 失败（可能正在运行）：{e}"))?;
        }
        fs::rename(&stage, &base).map_err(|e| format!("保存 Java 运行时失败：{e}"))?;
        Ok(base.join(rel))
    })();
    if extracted.is_err() {
        let _ = fs::remove_dir_all(&stage);
    }
    let java = extracted?;
    progress(format!("Java {major} 安装完成：{}", java.display()));
    Ok(java)
}

fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    fn chunks(s: &str) -> Vec<String> {
        let mut out = Vec::new();
        let mut cur = String::new();
        let mut digit: Option<bool> = None;
        for c in s.chars() {
            let d = c.is_ascii_digit();
            if digit.is_some_and(|old| old != d) {
                out.push(std::mem::take(&mut cur));
            }
            digit = Some(d);
            cur.push(c);
        }
        if !cur.is_empty() {
            out.push(cur);
        }
        out
    }
    let aa = chunks(a);
    let bb = chunks(b);
    for i in 0..aa.len().max(bb.len()) {
        let x = aa.get(i).map(String::as_str).unwrap_or("");
        let y = bb.get(i).map(String::as_str).unwrap_or("");
        let order = if !x.is_empty()
            && !y.is_empty()
            && x.bytes().all(|c| c.is_ascii_digit())
            && y.bytes().all(|c| c.is_ascii_digit())
        {
            let x = x.trim_start_matches('0');
            let y = y.trim_start_matches('0');
            x.len().cmp(&y.len()).then_with(|| x.cmp(y))
        } else {
            x.cmp(y)
        };
        if order != std::cmp::Ordering::Equal {
            return order;
        }
    }
    std::cmp::Ordering::Equal
}

fn parse_neoforge_versions(xml: &str, mc_version: &str) -> Vec<String> {
    let parts: Vec<&str> = mc_version.split('.').collect();
    if parts.len() < 2 || parts[0] != "1" {
        return Vec::new();
    }
    let prefix = if parts.len() >= 3 {
        format!("{}.{}.", parts[1], parts[2])
    } else {
        format!("{}.0.", parts[1])
    };
    let mut versions = Vec::new();
    let mut rest = xml;
    while let Some(start) = rest.find("<version>") {
        let after = &rest[start + 9..];
        let Some(end) = after.find("</version>") else { break };
        let v = after[..end].trim();
        let low = v.to_ascii_lowercase();
        if v.starts_with(&prefix)
            && !["alpha", "beta", "pre", "rc", "snapshot"].iter().any(|w| low.contains(w))
            && !versions.iter().any(|old| old == v)
        {
            versions.push(v.to_string());
        }
        rest = &after[end + 10..];
    }
    versions.sort_by(|a, b| natural_cmp(a, b));
    versions
}

async fn fetch_text_first(client: &reqwest::Client, urls: &[String]) -> Result<String, String> {
    let mut errors = Vec::new();
    for url in urls {
        match get_text(client, url).await {
            Ok(text) => return Ok(text),
            Err(e) => errors.push(format!("{url}：{e}")),
        }
    }
    Err(errors.join("；"))
}

async fn fetch_text_mirror_preferred(
    client: &reqwest::Client,
    mirror: &str,
    official: &str,
    mirrored: &str,
) -> Result<String, String> {
    if mirror == "bmclapi" {
        fetch_text_first(client, &[mirrored.to_string(), official.to_string()]).await
    } else {
        fetch_text_first(client, &[official.to_string(), mirrored.to_string()]).await
    }
}

fn ensure_launcher_profiles(game_dir: &Path) -> Result<(), String> {
    fs::create_dir_all(game_dir).map_err(|e| format!("创建游戏目录失败：{e}"))?;
    let path = game_dir.join("launcher_profiles.json");
    if path.is_file() {
        if let Ok(text) = fs::read_to_string(&path) {
            if serde_json::from_str::<Value>(&text).is_ok() {
                return Ok(());
            }
        }
    }
    let body = json!({
        "profiles": {},
        "selectedProfile": "",
        "clientToken": "",
        "authenticationDatabase": {},
        "selectedUser": {}
    });
    fs::write(&path, serde_json::to_vec_pretty(&body).map_err(|e| e.to_string())?)
        .map_err(|e| format!("写入 launcher_profiles.json 失败：{e}"))
}

/// 安装 Forge 或 NeoForge（调用官方安装器 `--installClient`），返回生成的版本 id。
pub async fn install_forge_like(
    settings: &Settings,
    data_root: &Path,
    mc_version: &str,
    loader: &str,
    progress: Progress,
) -> Result<String, String> {
    let game_dir = PathBuf::from(&settings.game_dir);
    if !game_dir.join("versions").join(mc_version).join(format!("{mc_version}.json")).is_file() {
        return Err(format!("请先安装原版 {mc_version}"));
    }
    let client = net::client()?;
    let (version, official_url, mirror_url_str) = if loader == "neoforge" {
        if mc_version == "1.20.1" {
            return Err("NeoForge 不支持 Minecraft 1.20.1（请使用 Forge）".into());
        }
        progress("查询 NeoForge 版本列表…".into());
        let xml = fetch_text_mirror_preferred(
            &client,
            &settings.download_mirror,
            "https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml",
            "https://bmclapi2.bangbang93.com/maven/net/neoforged/neoforge/maven-metadata.xml",
        )
        .await
        .map_err(|e| format!("获取 NeoForge 元数据失败：{e}"))?;
        let versions = parse_neoforge_versions(&xml, mc_version);
        let version = versions
            .last()
            .cloned()
            .ok_or_else(|| format!("没有找到匹配 {mc_version} 的 NeoForge 稳定版本"))?;
        let official = format!(
            "https://maven.neoforged.net/releases/net/neoforged/neoforge/{version}/neoforge-{version}-installer.jar"
        );
        let mirrored = format!(
            "https://bmclapi2.bangbang93.com/maven/net/neoforged/neoforge/{version}/neoforge-{version}-installer.jar"
        );
        (version, official, mirrored)
    } else {
        progress("查询 Forge 推荐版本…".into());
        let promos = get_json(&client, "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json").await?;
        let promos_obj = promos["promos"].as_object().ok_or("Forge 版本元数据无效")?;
        let version = promos_obj
            .get(&format!("{mc_version}-recommended"))
            .and_then(Value::as_str)
            .or_else(|| promos_obj.get(&format!("{mc_version}-latest")).and_then(Value::as_str))
            .ok_or_else(|| format!("没有找到 {mc_version} 的 Forge 版本"))?
            .to_string();
        let rel = format!(
            "net/minecraftforge/forge/{mc_version}-{version}/forge-{mc_version}-{version}-installer.jar"
        );
        let official = format!("https://maven.minecraftforge.net/{rel}");
        let mirrored = format!("https://bmclapi2.bangbang93.com/maven/{rel}");
        (version, official, mirrored)
    };
    let installer_dir = data_root.join("cache");
    fs::create_dir_all(&installer_dir).map_err(|e| format!("创建缓存目录失败：{e}"))?;
    let installer = installer_dir.join(format!("{loader}-{mc_version}-{version}-installer.jar"));
    if !installer.is_file() {
        progress(format!("下载 {loader} {version} 安装器…"));
        let sha1 = fetch_text_first(
            &client,
            &[
                format!("{official_url}.sha1"),
                format!("{mirror_url_str}.sha1"),
            ],
        )
        .await
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| s.len() == 40 && s.bytes().all(|b| b.is_ascii_hexdigit()));
        let candidates = if settings.download_mirror == "bmclapi" {
            [mirror_url_str.clone(), official_url.clone()]
        } else {
            [official_url.clone(), mirror_url_str.clone()]
        };
        let mut errors = Vec::new();
        for url in candidates {
            match download_hashed_once(
                &client,
                "official",
                &url,
                &installer,
                Hashes { sha1: sha1.as_deref(), ..Default::default() },
            )
            .await
            {
                Ok(_) => break,
                Err(e) => {
                    if e.contains("已取消重定向下载") {
                        return Err(e);
                    }
                    errors.push(format!("{url}：{e}"));
                }
            }
        }
        if !installer.is_file() {
            return Err(format!("下载安装器失败：{}", errors.join("；")));
        }
    }
    ensure_launcher_profiles(&game_dir)?;
    let required = required_java_major(&game_dir, mc_version).unwrap_or(17);
    let (java, _) = resolve_java(settings, data_root, &game_dir, required, progress.clone()).await?;
    let before = scan_installed(&game_dir);
    progress(format!("运行 {loader} 安装器（可能需要几分钟，请耐心等待）…"));
    let mut cmd = TokioCommand::new(&java);
    cmd.arg("-Djava.awt.headless=true")
        .arg("-jar")
        .arg(&installer)
        .arg("--installClient")
        .arg(&game_dir)
        .current_dir(&game_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let child = cmd.spawn().map_err(|e| format!("启动安装器失败：{e}"))?;
    let output = tokio::time::timeout(std::time::Duration::from_secs(600), child.wait_with_output())
        .await
        .map_err(|_| "安装器超时（10 分钟），请检查网络后重试".to_string())?
        .map_err(|e| format!("等待安装器失败：{e}"))?;
    if !output.status.success() {
        let mut text = String::from_utf8_lossy(&output.stdout).into_owned();
        text.push('\n');
        text.push_str(&String::from_utf8_lossy(&output.stderr));
        let lines: Vec<&str> = text.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
        let tail = lines.iter().rev().take(6).cloned().collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join(" | ");
        return Err(format!("安装器退出码 {}：{tail}", output.status.code().unwrap_or(-1)));
    }
    let after = scan_installed(&game_dir);
    let created = after
        .iter()
        .find(|v| !before.iter().any(|b| b.id == v.id))
        .or_else(|| {
            after.iter().find(|v| {
                let id = v.id.to_ascii_lowercase();
                id.contains(loader) && v.mc_version == mc_version
            })
        })
        .cloned();
    if let Some(v) = created {
        progress(format!("{loader} 安装完成：{}", v.id));
        Ok(v.id)
    } else {
        Err("安装器执行完成，但未找到生成的新版本配置".into())
    }
}

/// 导入 Modrinth `.mrpack` 整合包：确保原版与 Fabric，按索引下载文件、解压 overrides，
/// 生成继承自基础版本的实例配置，返回实例版本 id。
pub async fn import_mrpack(
    mirror: &str,
    game_dir: &Path,
    archive_path: &Path,
    max_concurrent: usize,
    progress: Progress,
) -> Result<String, String> {
    let file = fs::File::open(archive_path).map_err(|e| format!("无法打开整合包：{e}"))?;
    let mut zip = zip::ZipArchive::new(file).map_err(|e| format!("整合包不是有效 zip：{e}"))?;
    let mut index_text = String::new();
    {
        let mut index = zip
            .by_name("modrinth.index.json")
            .map_err(|_| "缺少 modrinth.index.json，不是有效的 Modrinth 整合包".to_string())?;
        use std::io::Read;
        index.read_to_string(&mut index_text).map_err(|e| format!("读取整合包索引失败：{e}"))?;
    }
    let index: Value = serde_json::from_str(&index_text).map_err(|e| format!("整合包索引 JSON 无效：{e}"))?;
    let raw_name = index["name"].as_str().unwrap_or("modpack");
    let safe_name: String = raw_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' })
        .collect();
    let base_name = if safe_name.trim_matches('_').is_empty() { "modpack".to_string() } else { safe_name };
    let deps = &index["dependencies"];
    let mc = deps["minecraft"].as_str().ok_or("整合包缺少 minecraft 依赖")?.to_string();
    let client = net::client()?;
    if !game_dir.join("versions").join(&mc).join(format!("{mc}.json")).is_file() {
        progress(format!("安装整合包所需原版 {mc}…"));
        let manifest = fetch_manifest(&client, mirror).await?;
        let summary = manifest
            .into_iter()
            .find(|v| v.id == mc)
            .ok_or_else(|| format!("版本清单中没有 {mc}"))?;
        install_version(&client, mirror, game_dir, &summary, max_concurrent, progress.clone()).await?;
    }
    let loader_base = if let Some(loader) = deps.get("fabric-loader") {
        progress(format!("安装 Fabric 加载器（{mc}）…"));
        install_fabric_at(
            &client,
            mirror,
            game_dir,
            &mc,
            loader.as_str(),
            max_concurrent,
            progress.clone(),
        )
        .await?
    } else if deps.get("quilt-loader").is_some() {
        return Err("暂不支持 Quilt 整合包自动安装".into());
    } else if deps.get("forge").is_some() || deps.get("neoforge").is_some() {
        return Err("该整合包需要 Forge / NeoForge 加载器，CLI 暂不支持自动安装".into());
    } else {
        mc.clone()
    };
    let mut instance_id = base_name.clone();
    let mut suffix = 2;
    while game_dir.join("versions").join(&instance_id).exists() {
        instance_id = format!("{base_name}-{suffix}");
        suffix += 1;
    }
    let instance_dir = game_dir.join("versions").join(&instance_id);
    fs::create_dir_all(&instance_dir).map_err(|e| format!("创建实例目录失败：{e}"))?;
    let files = index["files"].as_array().cloned().unwrap_or_default();
    progress(format!("下载整合包文件（{} 个）…", files.len()));
    for item in files {
        let rel = item["path"].as_str().unwrap_or("");
        let Some(rel_path) = Path::new(rel).components().all(|c| matches!(c, std::path::Component::Normal(_))).then(|| PathBuf::from(rel)) else {
            continue;
        };
        if item.get("env").and_then(|e| e.get("client")).and_then(Value::as_str) == Some("unsupported") {
            continue;
        }
        let url = item["downloads"].as_array().and_then(|a| a.first()).and_then(Value::as_str).unwrap_or("");
        if !url.starts_with("https://") {
            return Err(format!("整合包文件缺少有效下载地址：{rel}"));
        }
        let dest = instance_dir.join(&rel_path);
        let sha1 = item["hashes"]["sha1"].as_str().map(str::to_string);
        let sha512 = item["hashes"]["sha512"].as_str().map(str::to_string);
        if sha1.is_none() && sha512.is_none() {
            return Err(format!("整合包文件缺少哈希校验值：{rel}"));
        }
        download_hashed(
            &client,
            "official",
            url,
            &dest,
            Hashes { sha1: sha1.as_deref(), sha512: sha512.as_deref(), ..Default::default() },
        )
        .await?;
    }
    let overrides: Vec<String> = zip
        .file_names()
        .filter(|n| n.starts_with("overrides/") || n.starts_with("client-overrides/"))
        .map(str::to_string)
        .collect();
    for name in overrides {
        let rel = name
            .strip_prefix("overrides/")
            .or_else(|| name.strip_prefix("client-overrides/"))
            .unwrap_or("");
        if rel.is_empty() {
            continue;
        }
        let Some(rel_path) = Path::new(rel).components().all(|c| matches!(c, std::path::Component::Normal(_))).then(|| PathBuf::from(rel)) else {
            continue;
        };
        let mut entry = zip.by_name(&name).map_err(|e| e.to_string())?;
        let dest = instance_dir.join(&rel_path);
        if entry.is_dir() {
            let _ = fs::create_dir_all(&dest);
            continue;
        }
        if let Some(parent) = dest.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let mut out = Vec::new();
        use std::io::Read;
        entry.read_to_end(&mut out).map_err(|e| format!("解压 overrides 失败：{e}"))?;
        fs::write(&dest, out).map_err(|e| format!("写入 overrides 失败：{e}"))?;
    }
    let instance_json = serde_json::json!({
        "id": instance_id,
        "inheritsFrom": loader_base,
        "type": "release"
    });
    fs::write(
        instance_dir.join(format!("{instance_id}.json")),
        serde_json::to_vec_pretty(&instance_json).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("写入实例配置失败：{e}"))?;
    let source = std::fs::canonicalize(archive_path).unwrap_or_else(|_| archive_path.to_path_buf());
    let _ = fs::write(instance_dir.join(".hcmcl-pack.json"), serde_json::to_vec_pretty(&json!({
        "source": source.to_string_lossy(), "name": raw_name
    })).unwrap_or_default());
    progress(format!("整合包导入完成：{instance_id}"));
    Ok(instance_id)
}

fn java_major(java: &Path) -> Option<u32> {
    let mut cmd = Command::new(java);
    cmd.arg("-version").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().ok()?;
    let text = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    for line in text.lines() {
        if let Some(start) = line.find('"') {
            if let Some(end) = line[start + 1..].find('"') {
                let ver = &line[start + 1..start + 1 + end];
                let mut parts = ver.split('.');
                let first = parts.next().unwrap_or("");
                if first == "1" {
                    if let Some(second) = parts.next() {
                        if let Ok(n) = second.parse::<u32>() {
                            return Some(n);
                        }
                    }
                }
                let n = first
                    .split(|c: char| !c.is_ascii_digit())
                    .next()
                    .unwrap_or("")
                    .parse::<u32>()
                    .ok()?;
                return Some(n);
            }
        }
    }
    None
}

fn java_executable(dir: &Path) -> PathBuf {
    if cfg!(windows) {
        dir.join("bin").join("java.exe")
    } else {
        dir.join("bin").join("java")
    }
}

fn scan_java_dir(dir: &Path, depth: usize, budget: &mut usize, out: &mut BTreeSet<PathBuf>) {
    if *budget == 0 || depth > 5 {
        return;
    }
    if fs::symlink_metadata(dir).map(|m| m.file_type().is_symlink()).unwrap_or(true) {
        return;
    }
    *budget -= 1;
    for candidate in [dir.to_path_buf(), dir.join("Contents").join("Home")] {
        let exe = java_executable(&candidate);
        if exe.is_file() {
            if let Ok(real) = fs::canonicalize(&exe) {
                out.insert(real);
            }
        }
    }
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.take(512).flatten() {
        if entry.file_type().map(|t| t.is_dir() && !t.is_symlink()).unwrap_or(false) {
            scan_java_dir(&entry.path(), depth + 1, budget, out);
        }
    }
}

fn collect_java_candidates(data_root: &Path, game_dir: &Path) -> BTreeSet<PathBuf> {
    let mut out = BTreeSet::new();
    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        if !java_home.trim().is_empty() {
            let exe = java_executable(Path::new(java_home.trim()));
            if exe.is_file() {
                if let Ok(real) = fs::canonicalize(&exe) {
                    out.insert(real);
                }
            }
        }
    }
    if let Ok(path) = std::env::var("PATH") {
        for part in std::env::split_paths(&path) {
            let exe = part.join(if cfg!(windows) { "java.exe" } else { "java" });
            if exe.is_file() {
                if let Ok(real) = fs::canonicalize(&exe) {
                    out.insert(real);
                }
            }
        }
    }
    let mut roots: Vec<PathBuf> = vec![data_root.join("java"), game_dir.join("java")];
    if let Some(home) = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }) {
        roots.push(PathBuf::from(home).join(".jdks"));
    }
    if cfg!(windows) {
        for var in ["ProgramFiles", "ProgramFiles(x86)"] {
            if let Some(base) = std::env::var_os(var) {
                let base = PathBuf::from(base);
                for vendor in ["Java", "Eclipse Adoptium", "Microsoft", "Zulu", "BellSoft", "Amazon Corretto"] {
                    roots.push(base.join(vendor));
                }
            }
        }
        if let Some(local) = dirs::data_local_dir() {
            roots.push(local.join("Programs").join("Eclipse Adoptium"));
        }
    } else if cfg!(target_os = "macos") {
        roots.push(PathBuf::from("/Library/Java/JavaVirtualMachines"));
        if let Some(home) = dirs::home_dir() {
            roots.push(home.join("Library/Java/JavaVirtualMachines"));
        }
    } else {
        roots.push(PathBuf::from("/usr/lib/jvm"));
        roots.push(PathBuf::from("/opt/java"));
        if let Some(home) = dirs::home_dir() {
            roots.push(home.join(".jdks"));
        }
    }
    let mut budget = 3000usize;
    for root in roots {
        scan_java_dir(&root, 0, &mut budget, &mut out);
    }
    out
}

fn java_suitable(major: u32, required: u32) -> bool {
    major == required || (required >= 16 && major > required)
}

/// 返回 (java 路径, 主版本号)。`preferred` 非空时视为用户显式指定并校验兼容性；
/// 否则扫描数据根 `java/`、游戏目录 `java/`、JAVA_HOME / PATH / 系统常见安装位置。
pub fn detect_java(
    data_root: &Path,
    game_dir: &Path,
    preferred: &str,
    required_major: Option<u32>,
) -> Result<(PathBuf, u32), String> {
    if !preferred.trim().is_empty() {
        let raw = PathBuf::from(preferred.trim());
        let exe = if raw.is_file() {
            raw
        } else {
            let candidate = java_executable(&raw);
            if candidate.is_file() {
                candidate
            } else {
                return Err(format!("指定的 Java 路径无效：{}", raw.display()));
            }
        };
        let major = java_major(&exe)
            .ok_or_else(|| format!("无法运行指定的 Java：{}", exe.display()))?;
        if let Some(req) = required_major {
            if !java_suitable(major, req) {
                return Err(format!(
                    "指定的 Java 版本不兼容：检测到 Java {major}，当前实例需要 Java {req}"
                ));
            }
        }
        return Ok((exe, major));
    }
    let candidates = collect_java_candidates(data_root, game_dir);
    let mut found: Vec<(PathBuf, u32)> = Vec::new();
    for exe in candidates {
        if let Some(major) = java_major(&exe) {
            found.push((exe, major));
        }
    }
    if found.is_empty() {
        return Err("未找到可用的 Java，可在设置中自动下载或填写 javaPath".into());
    }
    if let Some(req) = required_major {
        let mut compatible: Vec<(PathBuf, u32)> = found
            .iter()
            .filter(|(_, major)| java_suitable(*major, req))
            .cloned()
            .collect();
        if compatible.is_empty() {
            let mut seen = BTreeSet::new();
            let majors: Vec<String> = found
                .iter()
                .map(|(_, m)| m.to_string())
                .filter(|m| seen.insert(m.clone()))
                .collect();
            return Err(format!(
                "未找到兼容的 Java {req}（已检测到 Java：{}）",
                majors.join(" / ")
            ));
        }
        compatible.sort_by(|a, b| {
            let ka = (a.1 != req, a.1);
            let kb = (b.1 != req, b.1);
            ka.cmp(&kb).then_with(|| a.0.cmp(&b.0))
        });
        return Ok(compatible[0].clone());
    }
    found.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    Ok(found[0].clone())
}

/// 启动/安装加载器时的统一 Java 解析：自动模式下缺失兼容版本时自动从 Adoptium 下载安装。
pub async fn resolve_java(
    settings: &Settings,
    data_root: &Path,
    game_dir: &Path,
    required_major: u32,
    progress: Progress,
) -> Result<(PathBuf, u32), String> {
    match detect_java(data_root, game_dir, &settings.java_path, Some(required_major)) {
        Ok(v) => Ok(v),
        Err(e) => {
            if !settings.java_path.trim().is_empty() {
                return Err(e);
            }
            progress(format!("未找到兼容的 Java {required_major}，正在自动下载安装 Adoptium JRE…"));
            match install_java(data_root, required_major, progress).await {
                Ok(path) => {
                    let major = java_major(&path).unwrap_or(required_major);
                    Ok((path, major))
                }
                Err(download_err) => Err(format!("{e}；自动下载 Java 失败：{download_err}")),
            }
        }
    }
}

/// 解析版本继承链后返回该实例需要的 Java 主版本；旧版本未声明时按 Java 8 处理。
pub fn required_java_major(game_dir: &Path, id: &str) -> Result<u32, String> {
    let (version, _) = resolve_version(game_dir, id)?;
    Ok(version["javaVersion"]["majorVersion"]
        .as_u64()
        .filter(|n| (8..=99).contains(n))
        .map(|n| n as u32)
        .unwrap_or(8))
}

/// 读取已安装实例的加载器版本（用于 `.mrpack` 导出依赖）；未知返回 None。
pub fn loader_version(game_dir: &Path, id: &str, loader: &str) -> Option<String> {
    let (version, _) = resolve_version(game_dir, id).ok()?;
    let libs = version["libraries"].as_array()?;
    for lib in libs {
        let name = lib["name"].as_str()?;
        let low = name.to_ascii_lowercase();
        let value = match loader {
            "fabric" if low.starts_with("net.fabricmc:fabric-loader:") => name.split(':').nth(2),
            "quilt" if low.starts_with("org.quiltmc:quilt-loader:") => name.split(':').nth(2),
            "forge" if low.starts_with("net.minecraftforge:forge:") => name.split(':').nth(2),
            "neoforge" if low.starts_with("net.neoforged:neoforge:") => name.split(':').nth(2),
            _ => None,
        };
        if let Some(v) = value {
            if loader == "forge" {
                if let Some((_, suffix)) = v.split_once('-') {
                    return Some(suffix.to_string());
                }
            }
            return Some(v.to_string());
        }
    }
    None
}

fn substitute(template: &str, map: &BTreeMap<&'static str, String>) -> String {
    let mut out = template.to_string();
    for (key, value) in map {
        out = out.replace(&format!("${{{key}}}"), value);
    }
    out
}

fn native_extract(version: &Value, game_dir: &Path, natives_dir: &Path) -> Result<(), String> {
    if natives_dir.exists() {
        fs::remove_dir_all(natives_dir).map_err(|e| format!("清理 natives 目录失败：{e}"))?;
    }
    fs::create_dir_all(natives_dir).map_err(|e| format!("创建 natives 目录失败：{e}"))?;
    let mut archives: Vec<(PathBuf, Vec<String>)> = Vec::new();
    for lib in select_libraries(version) {
        let excludes = lib
            .get("extract")
            .and_then(|e| e.get("exclude"))
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(|v| v.as_str().map(str::to_string)).collect::<Vec<_>>())
            .unwrap_or_default();
        if let Some(classifier) = lib.get("natives").and_then(|n| n.get(os_name())).and_then(Value::as_str) {
            let classifier = classifier.replace("${arch}", arch_bits());
            let entry = lib
                .get("downloads")
                .and_then(|d| d.get("classifiers"))
                .and_then(|c| c.get(&classifier));
            let rel = entry
                .and_then(|e| e["path"].as_str())
                .map(PathBuf::from)
                .or_else(|| lib["name"].as_str().and_then(|n| maven_path(&format!("{n}:{classifier}"))).map(PathBuf::from));
            if let Some(rel) = rel {
                archives.push((game_dir.join("libraries").join(rel), excludes.clone()));
            }
            continue;
        }
        let is_native = lib["name"]
            .as_str()
            .map(|n| n.split(':').nth(3).map(|c| c.starts_with("natives-")).unwrap_or(false))
            .unwrap_or(false);
        if is_native {
            if let Some(rel) = library_path(lib) {
                archives.push((game_dir.join("libraries").join(rel), excludes));
            }
        }
    }
    for (jar, excludes) in archives {
        let file = fs::File::open(&jar)
            .map_err(|_| format!("缺少原生库：{}，请重新安装版本", jar.display()))?;
        let mut zip = zip::ZipArchive::new(file)
            .map_err(|e| format!("原生库压缩包无效（{}）：{e}", jar.display()))?;
        for i in 0..zip.len() {
            let Ok(mut entry) = zip.by_index(i) else { continue };
            let name = entry.name().to_string();
            if name.starts_with("META-INF/") || name.ends_with('/') {
                continue;
            }
            if excludes.iter().any(|x| x == &name) {
                continue;
            }
            let Some(name_only) = Path::new(&name).file_name() else { continue };
            if entry.size() > 64 * 1024 * 1024 {
                continue;
            }
            let mut out = Vec::new();
            use std::io::Read;
            if entry.read_to_end(&mut out).is_err() {
                continue;
            }
            let dest = natives_dir.join(name_only);
            fs::write(&dest, out).map_err(|e| format!("写入原生库失败：{e}"))?;
        }
    }
    Ok(())
}

async fn ensure_authlib_injector(data_root: &Path) -> Result<PathBuf, String> {
    let dest = data_root.join("authlib-injector.jar");
    if dest.is_file() && dest.metadata().map(|m| m.len() > 10000).unwrap_or(false) {
        return Ok(dest);
    }
    let client = net::client()?;
    let meta = match get_json(
        &client,
        "https://bmclapi2.bangbang93.com/mirrors/authlib-injector/artifact/latest.json",
    )
    .await
    {
        Ok(v) => v,
        Err(_) => {
            get_json(&client, "https://authlib-injector.yushi.moe/artifact/latest.json").await?
        }
    };
    let url = meta["downloadUrl"]
        .as_str()
        .or_else(|| meta["url"].as_str())
        .ok_or_else(|| "无法获取 authlib-injector 下载地址".to_string())?
        .to_string();
    let sha1 = meta["checksums"]["sha1"].as_str();
    download(&client, "official", &url, &dest, sha1).await?;
    Ok(dest)
}

fn build_classpath(version: &Value, base_id: &str, game_dir: &Path) -> Result<String, String> {
    let mut entries: Vec<String> = Vec::new();
    let mut seen = BTreeSet::new();
    let mut missing = Vec::new();
    for lib in select_libraries(version) {
        let Some(rel) = library_path(lib) else { continue };
        let full = game_dir.join("libraries").join(&rel);
        if !full.is_file() {
            missing.push(rel.to_string_lossy().into_owned());
            continue;
        }
        if seen.insert(full.clone()) {
            entries.push(full.to_string_lossy().into_owned());
        }
    }
    if !missing.is_empty() {
        return Err(format!(
            "缺少依赖库（{}），请重新安装该版本（首个缺失：{}）",
            missing.len(),
            missing[0]
        ));
    }
    // Forge / NeoForge 1.17+ 的 BootstrapLauncher 会自行从 libraries 定位并加载打补丁后的
    // `minecraft` 模块；若再把原版 client jar 放进 -cp，会与 `minecraft` 模块产生包冲突
    // （java.lang.module.ResolutionException: Module minecraft contains package ...）。
    let bootstraplauncher = version["mainClass"].as_str() == Some("cpw.mods.bootstraplauncher.BootstrapLauncher");
    if !bootstraplauncher {
        let client_jar = game_dir.join("versions").join(base_id).join(format!("{base_id}.jar"));
        if !client_jar.is_file() {
            return Err(format!("缺少客户端 jar：{}，请重新安装该版本", client_jar.display()));
        }
        if seen.insert(client_jar.clone()) {
            entries.push(client_jar.to_string_lossy().into_owned());
        }
    }
    Ok(entries.join(if cfg!(windows) { ";" } else { ":" }))
}

fn strip_verbatim(path: &Path) -> String {
    let text = path.to_string_lossy();
    #[cfg(windows)]
    {
        if let Some(rest) = text.strip_prefix("\\\\?\\UNC\\") {
            return format!("\\\\{rest}");
        }
        if let Some(rest) = text.strip_prefix("\\\\?\\") {
            return rest.to_string();
        }
    }
    text.into_owned()
}

fn push_arg(item: &Value, map: &BTreeMap<&'static str, String>, out: &mut Vec<String>) {
    match item {
        Value::String(s) => out.push(substitute(s, map)),
        Value::Object(obj) => {
            if !rules_allow(obj.get("rules")) {
                return;
            }
            if let Some(values) = obj.get("value") {
                match values {
                    Value::String(s) => out.push(substitute(s, map)),
                    Value::Array(list) => {
                        for v in list {
                            if let Some(s) = v.as_str() {
                                out.push(substitute(s, map));
                            }
                        }
                    }
                    _ => {}
                }
            }
        }
        _ => {}
    }
}

fn build_launch_args(
    version: &Value,
    settings: &Settings,
    account: &Account,
    game_dir: &Path,
    id: &str,
    classpath: &str,
    natives_dir: &Path,
    assets_index: &str,
    authlib_agent: Option<&Path>,
) -> Result<Vec<String>, String> {
    let main_class = version["mainClass"].as_str().unwrap_or("").to_string();
    if main_class.is_empty() {
        return Err("版本配置缺少 mainClass".into());
    }
    let assets_root = game_dir.join("assets");
    let index_path = assets_root.join("indexes").join(format!("{assets_index}.json"));
    let game_assets = fs::read_to_string(&index_path)
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        .and_then(|v| v["virtual"].as_bool())
        .unwrap_or(false)
        .then(|| assets_root.join("virtual").join(assets_index))
        .unwrap_or_else(|| assets_root.clone());
    let uuid_clean = account.uuid.replace('-', "");
    let offline = account.kind == "offline";
    let token = if offline || account.access_token.is_empty() {
        "0".to_string()
    } else {
        account.access_token.clone()
    };
    let mut map: BTreeMap<&'static str, String> = BTreeMap::new();
    map.insert("auth_player_name", account.name.clone());
    map.insert("version_name", id.to_string());
    map.insert("game_directory", strip_verbatim(game_dir));
    map.insert("assets_root", strip_verbatim(&assets_root));
    map.insert("game_assets", strip_verbatim(&game_assets));
    map.insert("assets_index_name", assets_index.to_string());
    map.insert("auth_access_token", token.clone());
    map.insert(
        "auth_session",
        if offline { "0".into() } else { format!("token:{token}") },
    );
    map.insert("auth_uuid", uuid_clean.clone());
    map.insert("uuid", uuid_clean);
    map.insert(
        "user_type",
        if account.kind == "microsoft" { "msa".into() } else { "legacy".into() },
    );
    map.insert(
        "version_type",
        version["type"].as_str().filter(|s| !s.is_empty()).unwrap_or("release").to_string(),
    );
    map.insert("user_properties", "{}".into());
    map.insert("natives_directory", strip_verbatim(natives_dir));
    map.insert("launcher_name", "hcmcl-cli".into());
    map.insert("launcher_version", APP_VERSION.into());
    map.insert("classpath", classpath.to_string());
    map.insert("classpath_separator", if cfg!(windows) { ";".into() } else { ":".into() });
    map.insert("library_directory", strip_verbatim(&game_dir.join("libraries")));
    map.insert("resolution_width", "854".into());
    map.insert("resolution_height", "480".into());
    map.insert("auth_xuid", "0".into());
    map.insert("clientid", "0".into());

    let mut jvm_args: Vec<String> = Vec::new();
    let mut game_args: Vec<String> = Vec::new();
    if let Some(args) = version.get("arguments") {
        if let Some(list) = args["jvm"].as_array() {
            for item in list {
                push_arg(item, &map, &mut jvm_args);
            }
        }
        if let Some(list) = args["game"].as_array() {
            for item in list {
                push_arg(item, &map, &mut game_args);
            }
        }
    }
    if game_args.is_empty() {
        if let Some(raw) = version["minecraftArguments"].as_str() {
            for part in raw.split_whitespace() {
                game_args.push(substitute(part, &map));
            }
        }
    }
    if game_args.is_empty() {
        return Err("版本配置缺少游戏启动参数".into());
    }
    // 日志配置：只有本地文件存在时才传 -Dlog4j.configurationFile，避免旧安装因缺文件无法启动。
    if let Some(arg) = version
        .get("logging")
        .and_then(|l| l.get("client"))
        .and_then(|c| c.get("argument"))
        .and_then(Value::as_str)
    {
        if let Some(file_id) = version
            .get("logging")
            .and_then(|l| l.get("client"))
            .and_then(|c| c.get("file"))
            .and_then(|f| f["id"].as_str())
        {
            let log_path = assets_root.join("log_configs").join(file_id);
            if log_path.is_file() {
                map.insert("path", strip_verbatim(&log_path));
                jvm_args.push(substitute(arg, &map));
            }
        }
    }
    if !jvm_args.iter().any(|a| matches!(a.as_str(), "-cp" | "-classpath" | "--class-path")) {
        jvm_args.push("-cp".into());
        jvm_args.push(classpath.to_string());
    }
    if !jvm_args.iter().any(|a| a.starts_with("-Djava.library.path=")) {
        jvm_args.push(format!("-Djava.library.path={}", strip_verbatim(natives_dir)));
    }
    for arg in &mut jvm_args {
        if let Some(value) = arg.strip_prefix("-DFabricMcEmu=") {
            *arg = format!("-DFabricMcEmu={}", value.trim());
        }
    }
    #[cfg(target_os = "macos")]
    if !jvm_args.iter().any(|a| a == "-XstartOnFirstThread") {
        jvm_args.insert(0, "-XstartOnFirstThread".into());
    }

    let mut args: Vec<String> = vec![format!("-Xmx{}M", settings.memory_mb.max(256))];
    if let Some(jar) = authlib_agent {
        args.push(format!("-javaagent:{}={}", strip_verbatim(jar), account.server));
    }
    args.extend(jvm_args);
    args.push(main_class);
    args.extend(game_args);
    Ok(args)
}

pub struct LaunchedGame {
    pub pid: u32,
    pub child: tokio::process::Child,
}

/// 准备并启动游戏；由后台任务持有 child 并用 `wait` 等待退出。
pub async fn spawn_game(
    settings: &Settings,
    data_root: &Path,
    account: &Account,
    progress: Progress,
) -> Result<LaunchedGame, String> {
    let game_dir = PathBuf::from(&settings.game_dir);
    let id = settings.selected_version_id.trim();
    if id.is_empty() {
        return Err("请先选择一个已安装版本".into());
    }
    if !game_dir.join("versions").join(id).join(format!("{id}.json")).is_file() {
        return Err(format!("版本 {id} 尚未安装"));
    }
    if account.name.trim().is_empty() {
        return Err("账号名称不能为空".into());
    }
    let uuid_clean = account.uuid.replace('-', "");
    if uuid_clean.len() != 32 || !uuid_clean.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("账号 UUID 无效，请重新添加账号".into());
    }
    if account.kind != "offline" {
        if account.access_token.trim().is_empty() {
            return Err("在线账号缺少令牌，请重新登录".into());
        }
        if account.expires_at > 0 && account.expires_at <= now_ms().saturating_add(60_000) {
            return Err("账号令牌已过期，请重新登录后再启动".into());
        }
    }
    let (version, base_id) = resolve_version(&game_dir, id)?;
    let required = version["javaVersion"]["majorVersion"]
        .as_u64()
        .filter(|n| (8..=99).contains(n))
        .map(|n| n as u32)
        .unwrap_or(8);
    let (java, major) = resolve_java(settings, data_root, &game_dir, required, progress.clone()).await?;
    progress(format!("使用 Java {major}：{}", java.display()));
    let id = version["id"].as_str().filter(|s| !s.is_empty()).unwrap_or(id).to_string();
    let version_dir = game_dir.join("versions").join(&id);
    let natives_dir = version_dir.join("natives");
    native_extract(&version, &game_dir, &natives_dir)?;
    let classpath = build_classpath(&version, &base_id, &game_dir)?;
    let assets_index = version["assetIndex"]["id"]
        .as_str()
        .or_else(|| version["assets"].as_str())
        .unwrap_or("legacy")
        .to_string();
    let authlib = if account.kind == "yggdrasil" && !account.server.is_empty() {
        if account.access_token.is_empty() {
            return Err("外置账号缺少 accessToken，请重新登录".into());
        }
        Some(ensure_authlib_injector(data_root).await?)
    } else {
        None
    };
    let args = build_launch_args(
        &version,
        settings,
        account,
        &game_dir,
        &id,
        &classpath,
        &natives_dir,
        &assets_index,
        authlib.as_deref(),
    )?;
    let mut cmd = TokioCommand::new(&java);
    cmd.args(&args)
        .current_dir(&game_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd.spawn().map_err(|e| format!("启动 Java 失败：{e}"))?;
    let pid = child.id().unwrap_or(0);
    Ok(LaunchedGame { pid, child })
}

pub fn stream_child_logs(
    child: &mut tokio::process::Child,
    tx: tokio::sync::mpsc::UnboundedSender<String>,
) {
    if let Some(stdout) = child.stdout.take() {
        let tx = tx.clone();
        tokio::spawn(async move {
            let mut reader = AsyncBufReader::new(stdout).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let _ = tx.send(line);
            }
        });
    }
    if let Some(stderr) = child.stderr.take() {
        let tx = tx.clone();
        tokio::spawn(async move {
            let mut reader = AsyncBufReader::new(stderr).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let _ = tx.send(line);
            }
        });
    }
}

pub fn kill_process_tree(pid: u32) {
    if pid == 0 {
        return;
    }
    #[cfg(windows)]
    {
        let _ = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("kill").args(["-TERM", &pid.to_string()]).status();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    struct TempDir(PathBuf);
    impl TempDir {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("hcmcl-cli-test-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn write_version(root: &Path, id: &str, value: &Value) {
        let dir = root.join("versions").join(id);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(format!("{id}.json")), serde_json::to_vec_pretty(value).unwrap()).unwrap();
    }

    #[test]
    fn maven_paths_are_standard() {
        assert_eq!(
            maven_path("com.mojang:brigadier:1.0.18").unwrap(),
            "com/mojang/brigadier/1.0.18/brigadier-1.0.18.jar"
        );
        assert_eq!(
            maven_path("org.lwjgl:lwjgl:3.3.1:natives-windows").unwrap(),
            "org/lwjgl/lwjgl/3.3.1/lwjgl-3.3.1-natives-windows.jar"
        );
    }

    #[test]
    fn mirror_rewrites_only_known_hosts() {
        assert_eq!(
            net::mirror_url("bmclapi", "https://libraries.minecraft.net/a/b.jar"),
            "https://bmclapi2.bangbang93.com/maven/a/b.jar"
        );
        assert_eq!(
            net::mirror_url("official", "https://libraries.minecraft.net/a/b.jar"),
            "https://libraries.minecraft.net/a/b.jar"
        );
        assert_eq!(
            net::mirror_url("bmclapi", "https://maven.fabricmc.net/a/b.jar"),
            "https://bmclapi2.bangbang93.com/maven/a/b.jar"
        );
        assert_eq!(
            net::mirror_url("bmclapi", "https://maven.neoforged.net/releases/net/neoforged/a.jar"),
            "https://bmclapi2.bangbang93.com/maven/net/neoforged/a.jar"
        );
        assert_eq!(
            net::mirror_url("bmclapi", "https://example.com/x.jar"),
            "https://example.com/x.jar"
        );
    }

    #[test]
    fn resolve_merges_arguments_libraries_and_overrides() {
        let temp = TempDir::new();
        write_version(
            &temp.0,
            "1.21.8",
            &json!({
                "id": "1.21.8",
                "mainClass": "net.minecraft.client.main.Main",
                "type": "release",
                "javaVersion": {"majorVersion": 21},
                "assetIndex": {"id": "26", "url": "https://example.com/26.json"},
                "downloads": {"client": {"url": "https://example.com/client.jar", "sha1": "a"}},
                "arguments": {
                    "jvm": ["-Djava.library.path=${natives_directory}", "-cp", "${classpath}"],
                    "game": ["--username", "${auth_player_name}"]
                },
                "libraries": [
                    {"name": "org.ow2.asm:asm:9.6", "downloads": {"artifact": {"path": "org/ow2/asm/asm/9.6/asm-9.6.jar", "url": "https://example.com/asm.jar"}}},
                    {"name": "org.lwjgl:lwjgl:3.3.3:natives-windows", "rules": [{"action": "allow", "os": {"name": "windows"}}], "downloads": {"artifact": {"path": "org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar", "url": "https://example.com/lwjgl-natives.jar"}}}
                ]
            }),
        );
        write_version(
            &temp.0,
            "fabric-loader-0.20.1-1.21.8",
            &json!({
                "id": "fabric-loader-0.20.1-1.21.8",
                "inheritsFrom": "1.21.8",
                "mainClass": "net.fabricmc.loader.impl.launch.knot.KnotClient",
                "arguments": {"jvm": ["-DFabricMcEmu= net.minecraft.client.main.Main "], "game": []},
                "libraries": [
                    {"name": "org.ow2.asm:asm:9.10.1", "url": "https://maven.fabricmc.net/", "sha1": "b"},
                    {"name": "net.fabricmc:fabric-loader:0.20.1", "url": "https://maven.fabricmc.net/", "sha1": "c"}
                ]
            }),
        );
        let (merged, base) = resolve_version(&temp.0, "fabric-loader-0.20.1-1.21.8").unwrap();
        assert_eq!(base, "1.21.8");
        assert_eq!(merged["id"], "fabric-loader-0.20.1-1.21.8");
        assert_eq!(merged["mainClass"], "net.fabricmc.loader.impl.launch.knot.KnotClient");
        assert_eq!(merged["javaVersion"]["majorVersion"], 21);
        assert_eq!(merged["assetIndex"]["id"], "26");
        let libs = select_libraries(&merged);
        let asm: Vec<_> = libs.iter().filter(|l| l["name"].as_str().unwrap().starts_with("org.ow2.asm:asm:")).collect();
        assert_eq!(asm.len(), 1);
        assert_eq!(asm[0]["name"], "org.ow2.asm:asm:9.10.1");
        let jvm = merged["arguments"]["jvm"].as_array().unwrap();
        assert!(jvm.iter().any(|v| v.as_str() == Some("-cp")));
        assert!(jvm.iter().any(|v| v.as_str().unwrap_or("").starts_with("-DFabricMcEmu=")));
        let game = merged["arguments"]["game"].as_array().unwrap();
        assert!(game.iter().any(|v| v.as_str() == Some("--username")));
    }

    #[test]
    fn legacy_minecraft_arguments_merge_into_arguments_game() {
        let temp = TempDir::new();
        write_version(
            &temp.0,
            "1.12.2",
            &json!({
                "id": "1.12.2",
                "mainClass": "net.minecraft.client.main.Main",
                "minecraftArguments": "--username ${auth_player_name} --version ${version_name}",
                "libraries": []
            }),
        );
        write_version(
            &temp.0,
            "1.12.2-forge-14.23.5.2860",
            &json!({
                "id": "1.12.2-forge-14.23.5.2860",
                "inheritsFrom": "1.12.2",
                "mainClass": "net.minecraft.launchwrapper.Launch",
                "minecraftArguments": "--tweakClass net.minecraftforge.fml.common.launcher.FMLTweaker",
                "libraries": []
            }),
        );
        let (merged, base) = resolve_version(&temp.0, "1.12.2-forge-14.23.5.2860").unwrap();
        assert_eq!(base, "1.12.2");
        let game = merged["arguments"]["game"].as_array().unwrap();
        assert!(game.iter().any(|v| v.as_str() == Some("--username")));
        assert!(game.iter().any(|v| v.as_str() == Some("net.minecraftforge.fml.common.launcher.FMLTweaker")));
    }

    #[test]
    fn modern_native_libraries_are_extracted_and_excluded_entries_skipped() {
        let temp = TempDir::new();
        let native_rel = "com/example/demo/1.0/demo-1.0-natives-windows.jar";
        let native_path = temp.0.join("libraries").join(native_rel);
        fs::create_dir_all(native_path.parent().unwrap()).unwrap();
        {
            let file = fs::File::create(&native_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let opt = zip::write::FileOptions::default();
            zip.start_file("demo.dll", opt).unwrap();
            zip.write_all(b"dll-bytes").unwrap();
            zip.start_file("META-INF/MANIFEST.MF", opt).unwrap();
            zip.write_all(b"manifest").unwrap();
            zip.start_file("excluded.dll", opt).unwrap();
            zip.write_all(b"no").unwrap();
            zip.finish().unwrap();
        }
        let version = json!({
            "libraries": [
                {"name": "com.example:demo:1.0:natives-windows", "extract": {"exclude": ["excluded.dll"]}, "downloads": {"artifact": {"path": native_rel, "url": "https://example.com/demo.jar"}}}
            ]
        });
        if cfg!(target_os = "windows") {
            let out = temp.0.join("out-natives");
            native_extract(&version, &temp.0, &out).unwrap();
            assert_eq!(fs::read(out.join("demo.dll")).unwrap(), b"dll-bytes");
            assert!(!out.join("excluded.dll").exists());
            assert!(!out.join("META-INF/MANIFEST.MF").exists());
        }
    }

    #[test]
    fn scan_detects_neoforge_before_forge_and_resolves_modpack_chain() {
        let temp = TempDir::new();
        write_version(
            &temp.0,
            "1.21.1",
            &json!({"id": "1.21.1", "libraries": [{"name": "com.mojang:brigadier:1.0.18"}]}),
        );
        write_version(
            &temp.0,
            "1.21.1-fabric-loader-0.16.10",
            &json!({"id": "1.21.1-fabric-loader-0.16.10", "inheritsFrom": "1.21.1", "libraries": [{"name": "net.fabricmc:fabric-loader:0.16.10"}]}),
        );
        write_version(
            &temp.0,
            "neoforge-21.1.190",
            &json!({"id": "neoforge-21.1.190", "inheritsFrom": "1.21.1", "libraries": [{"name": "net.neoforged:neoforge:21.1.190"}]}),
        );
        write_version(
            &temp.0,
            "My Pack",
            &json!({"id": "My Pack", "inheritsFrom": "1.21.1-fabric-loader-0.16.10"}),
        );
        let installed = scan_installed(&temp.0);
        let find = |id: &str| installed.iter().find(|v| v.id == id).unwrap();
        assert_eq!(find("neoforge-21.1.190").loader, "NeoForge");
        assert_eq!(find("neoforge-21.1.190").mc_version, "1.21.1");
        assert_eq!(find("My Pack").loader, "Fabric");
        assert_eq!(find("My Pack").mc_version, "1.21.1");
        let (_, mc, loader) = version_context(&temp.0, "My Pack");
        assert_eq!(mc, "1.21.1");
        assert_eq!(loader, "fabric");
    }

    #[test]
    fn launcher_profiles_created_and_preserved() {
        let temp = TempDir::new();
        ensure_launcher_profiles(&temp.0).unwrap();
        let path = temp.0.join("launcher_profiles.json");
        let v: Value = serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert!(v["profiles"].is_object());
        fs::write(&path, "{\"profiles\":{\"custom\":{}}}").unwrap();
        ensure_launcher_profiles(&temp.0).unwrap();
        assert!(fs::read_to_string(&path).unwrap().contains("custom"));
    }

    #[test]
    fn java_suitability_matches_desktop_policy() {
        assert!(java_suitable(17, 17));
        assert!(java_suitable(21, 17));
        assert!(!java_suitable(8, 17));
        assert!(java_suitable(8, 8));
        assert!(!java_suitable(17, 8));
        assert!(!java_suitable(17, 21));
    }

    #[test]
    fn launch_args_fill_missing_classpath_natives_and_trim_fabric_flag() {
        let temp = TempDir::new();
        let game_dir = temp.0.join("game");
        fs::create_dir_all(game_dir.join("assets").join("log_configs")).unwrap();
        fs::write(game_dir.join("assets").join("log_configs").join("log.xml"), "<xml/>").unwrap();
        let lib_jar = game_dir.join("libraries").join("a").join("b").join("1").join("b-1.jar");
        fs::create_dir_all(lib_jar.parent().unwrap()).unwrap();
        fs::write(&lib_jar, b"jar").unwrap();
        let client = game_dir.join("versions").join("1.21.8").join("1.21.8.jar");
        fs::create_dir_all(client.parent().unwrap()).unwrap();
        fs::write(&client, b"client").unwrap();
        let version = json!({
            "id": "1.21.8",
            "mainClass": "net.fabricmc.loader.impl.launch.knot.KnotClient",
            "type": "release",
            "arguments": {
                "jvm": ["-DFabricMcEmu= net.minecraft.client.main.Main "],
                "game": ["--username", "${auth_player_name}", "--accessToken", "${auth_access_token}", "--session", "${auth_session}"]
            },
            "libraries": [{"name": "a:b:1"}],
            "logging": {"client": {"argument": "-Dlog4j.configurationFile=${path}", "file": {"id": "log.xml"}}}
        });
        let cp = build_classpath(&version, "1.21.8", &game_dir).unwrap();
        assert!(cp.contains("b-1.jar"));
        assert!(cp.contains("1.21.8.jar"));
        let settings = Settings {
            game_dir: game_dir.to_string_lossy().into_owned(),
            memory_mb: 2048,
            ..Settings::default()
        };
        let account = Account {
            id: "id".into(),
            kind: "offline".into(),
            name: "Steve".into(),
            uuid: "b50ad385-829d-3141-a216-7e7d7539ba7f".into(),
            server: String::new(),
            expires_at: 0,
            access_token: "0".into(),
            refresh_token: String::new(),
        };
        let natives = temp.0.join("natives");
        let args = build_launch_args(
            &version,
            &settings,
            &account,
            &game_dir,
            "1.21.8",
            &cp,
            &natives,
            "26",
            None,
        )
        .unwrap();
        assert!(args.windows(2).any(|w| w[0] == "-cp" && w[1] == cp));
        assert!(args.iter().any(|a| a.starts_with("-Djava.library.path=")));
        assert!(args.iter().any(|a| a == "-DFabricMcEmu=net.minecraft.client.main.Main"));
        assert!(args.iter().any(|a| a.starts_with("-Dlog4j.configurationFile=")));
        let session = args.iter().position(|a| a == "--session").unwrap();
        assert_eq!(args[session + 1], "0");
        let token = args.iter().position(|a| a == "--accessToken").unwrap();
        assert_eq!(args[token + 1], "0");
    }

    #[test]
    fn find_java_in_dir_finds_nested_archive_root() {
        let temp = TempDir::new();
        let nested = temp.0.join("jdk-17.0.1+2-jre").join("bin");
        fs::create_dir_all(&nested).unwrap();
        let exe = nested.join(if cfg!(windows) { "java.exe" } else { "java" });
        fs::write(&exe, b"fake").unwrap();
        let found = find_java_in_dir(&temp.0).unwrap();
        assert_eq!(fs::canonicalize(found).unwrap(), fs::canonicalize(exe).unwrap());
    }

    #[test]
    fn neoforge_versions_filter_prefix_unstable_and_sort_naturally() {
        let xml = "<metadata><versioning><versions>\
            <version>21.1.9</version>\
            <version>21.1.190</version>\
            <version>21.1.200-beta</version>\
            <version>21.2.1</version>\
            <version>20.4.237</version>\
            </versions></versioning></metadata>";
        let versions = parse_neoforge_versions(xml, "1.21.1");
        assert_eq!(versions, vec!["21.1.9".to_string(), "21.1.190".to_string()]);
        assert!(parse_neoforge_versions(xml, "1.21").is_empty());
        let only_20 = parse_neoforge_versions(xml, "1.20.4");
        assert_eq!(only_20, vec!["20.4.237".to_string()]);
    }

    #[test]
    fn bootstraplauncher_classpath_omits_vanilla_client_jar() {
        let temp = TempDir::new();
        let game_dir = temp.0.join("game");
        let lib = game_dir.join("libraries").join("a").join("b").join("1").join("b-1.jar");
        fs::create_dir_all(lib.parent().unwrap()).unwrap();
        fs::write(&lib, b"jar").unwrap();
        let client = game_dir.join("versions/1.20.1/1.20.1.jar");
        fs::create_dir_all(client.parent().unwrap()).unwrap();
        fs::write(&client, b"client").unwrap();
        let forge_like = json!({
            "id": "1.20.1-forge-47.2.0",
            "mainClass": "cpw.mods.bootstraplauncher.BootstrapLauncher",
            "libraries": [{"name": "a:b:1"}]
        });
        let cp = build_classpath(&forge_like, "1.20.1", &game_dir).unwrap();
        assert!(cp.contains("b-1.jar"));
        assert!(!cp.contains("1.20.1.jar"));
        let vanilla = json!({
            "id": "1.20.1",
            "mainClass": "net.minecraft.client.main.Main",
            "libraries": [{"name": "a:b:1"}]
        });
        let cp = build_classpath(&vanilla, "1.20.1", &game_dir).unwrap();
        assert!(cp.contains("b-1.jar"));
        assert!(cp.contains("1.20.1.jar"));
    }

    #[test]
    fn native_classifier_arch_filter_selects_one_arch() {
        match std::env::consts::ARCH {
            "x86" => {
                assert!(native_classifier_matches_arch("natives-windows-x86"));
                assert!(!native_classifier_matches_arch("natives-windows"));
                assert!(!native_classifier_matches_arch("natives-windows-arm64"));
            }
            "aarch64" => {
                assert!(native_classifier_matches_arch("natives-windows-arm64"));
                assert!(!native_classifier_matches_arch("natives-windows"));
                assert!(!native_classifier_matches_arch("natives-windows-x86"));
            }
            _ => {
                assert!(native_classifier_matches_arch("natives-windows"));
                assert!(!native_classifier_matches_arch("natives-windows-x86"));
                assert!(!native_classifier_matches_arch("natives-windows-arm64"));
            }
        }
    }
}


