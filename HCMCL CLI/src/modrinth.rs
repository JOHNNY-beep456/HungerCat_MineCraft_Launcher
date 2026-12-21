//! Modrinth 资源检索与安装（模组 / 资源包 / 光影 / 整合包）。

use crate::net::{client, download_hashed, get_json, Hashes};
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug)]
pub struct SearchHit {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub project_type: String,
    pub downloads: u64,
}

pub async fn search(
    http: &reqwest::Client,
    query: &str,
    project_type: &str,
    limit: usize,
    offset: usize,
) -> Result<Vec<SearchHit>, String> {
    let facets = format!("[[\"project_type:{project_type}\"]]");
    let resp = http
        .get("https://api.modrinth.com/v2/search")
        .query(&[
            ("query", query.to_string()),
            ("limit", limit.to_string()),
            ("offset", offset.to_string()),
            ("facets", facets),
            ("index", "relevance".to_string()),
        ])
        .send()
        .await
        .map_err(|e| format!("Modrinth 搜索失败：{e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Modrinth 搜索失败：HTTP {}", resp.status().as_u16()));
    }
    let value: Value = resp.json().await.map_err(|e| format!("Modrinth 响应无效：{e}"))?;
    let mut hits = Vec::new();
    if let Some(list) = value["hits"].as_array() {
        for item in list {
            let id = item["project_id"].as_str().unwrap_or("").to_string();
            let slug = item["slug"].as_str().unwrap_or("").to_string();
            if id.is_empty() && slug.is_empty() {
                continue;
            }
            hits.push(SearchHit {
                id: if id.is_empty() { slug.clone() } else { id },
                slug,
                title: item["title"].as_str().unwrap_or("").to_string(),
                description: item["description"].as_str().unwrap_or("").to_string(),
                project_type: item["project_type"].as_str().unwrap_or(project_type).to_string(),
                downloads: item["downloads"].as_u64().unwrap_or(0),
            });
        }
    }
    Ok(hits)
}

fn instance_context(game_dir: &Path, version_id: &str) -> (PathBuf, String, String) {
    crate::minecraft::version_context(game_dir, version_id)
}

fn version_compatible(v: &Value, project_type: &str, mc_version: &str, loader: &str) -> bool {
    let loaders_ok = if project_type == "mod" {
        !loader.is_empty()
            && v["loaders"]
                .as_array()
                .map(|l| l.iter().any(|x| x.as_str() == Some(loader)))
                .unwrap_or(false)
    } else {
        true
    };
    let mc_ok = mc_version.is_empty()
        || v["game_versions"]
            .as_array()
            .map(|g| g.iter().any(|x| x.as_str() == Some(mc_version)))
            .unwrap_or(false);
    loaders_ok && mc_ok
}

fn safe_filename(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty()
        || name.len() > 200
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || name.contains('\0')
    {
        return Err("下载文件名无效".into());
    }
    Ok(name.to_string())
}

/// 安装项目到当前选中实例；返回下载的文件名。
pub async fn install_project(
    game_dir: &Path,
    version_id: &str,
    project_id: &str,
    project_type: &str,
) -> Result<String, String> {
    let http = client()?;
    let (instance_dir, mc_version, loader) = instance_context(game_dir, version_id);
    if project_type == "mod" {
        if !matches!(loader.as_str(), "fabric" | "quilt" | "forge" | "neoforge") {
            return Err("当前实例未安装模组加载器（Fabric / Forge / NeoForge），无法安装模组".into());
        }
        if mc_version.is_empty() {
            return Err("无法确定当前实例的 Minecraft 版本，请先选择已安装的实例".into());
        }
    }
    let url = format!("https://api.modrinth.com/v2/project/{project_id}/version");
    let versions = get_json(&http, &url).await?;
    let arr = versions.as_array().ok_or("版本列表无效")?;
    if arr.is_empty() {
        return Err("该项目没有可用版本".into());
    }
    let version = arr
        .iter()
        .find(|v| version_compatible(v, project_type, &mc_version, &loader))
        .ok_or_else(|| {
            format!(
                "没有兼容当前实例（MC {} / {}）的可用版本",
                if mc_version.is_empty() { "未知" } else { &mc_version },
                if loader.is_empty() { "原版" } else { &loader }
            )
        })?;
    let files = version["files"].as_array().ok_or("版本缺少文件列表")?;
    let file = files
        .iter()
        .find(|f| f["primary"].as_bool().unwrap_or(false))
        .or_else(|| files.first())
        .ok_or("版本没有文件")?;
    let file_url = file["url"].as_str().unwrap_or("");
    if !file_url.starts_with("https://") {
        return Err("下载地址必须是 HTTPS".into());
    }
    let filename = safe_filename(file["filename"].as_str().unwrap_or(""))?;
    let sha1 = file["hashes"]["sha1"].as_str().map(str::to_string);
    let sha512 = file["hashes"]["sha512"].as_str().map(str::to_string);
    if sha1.is_none() && sha512.is_none() {
        return Err("下载文件缺少哈希校验值".into());
    }
    let subdir = match project_type {
        "mod" => "mods",
        "resourcepack" => "resourcepacks",
        "shader" => "shaderpacks",
        "modpack" => "modpacks",
        _ => return Err("不支持的资源类型".into()),
    };
    let dir = instance_dir.join(subdir);
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建目录失败：{e}"))?;
    let dest = dir.join(&filename);
    // Modrinth 文件地址为 CDN，不使用 BMCLAPI 镜像
    download_hashed(
        &http,
        "official",
        file_url,
        &dest,
        Hashes { sha1: sha1.as_deref(), sha512: sha512.as_deref(), ..Default::default() },
    )
    .await?;
    let previous = read_installed(&instance_dir)
        .into_iter()
        .find(|e| e.project_id == project_id && e.subdir == subdir);
    if let Some(prev) = previous {
        if prev.filename != filename {
            let old = dir.join(&prev.filename);
            if old.is_file() {
                let _ = std::fs::remove_file(old);
            }
        }
    }
    let version_id = version["id"].as_str().unwrap_or("").to_string();
    let version_number = version["version_number"].as_str().unwrap_or("").to_string();
    record_installed(&instance_dir, project_id, project_type, &filename, subdir, &version_id, &version_number)?;
    Ok(filename)
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
struct InstalledEntry {
    project_id: String,
    project_type: String,
    filename: String,
    subdir: String,
    version_id: String,
    version_number: String,
}

fn state_path(instance_dir: &Path) -> PathBuf {
    instance_dir.join(".hcmcl-modrinth.json")
}

fn read_installed(instance_dir: &Path) -> Vec<InstalledEntry> {
    std::fs::read_to_string(state_path(instance_dir))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn record_installed(instance_dir: &Path, project_id: &str, project_type: &str, filename: &str, subdir: &str, version_id: &str, version_number: &str) -> Result<(), String> {
    let mut list = read_installed(instance_dir);
    list.retain(|e| !(e.project_id == project_id && e.subdir == subdir));
    list.push(InstalledEntry {
        project_id: project_id.to_string(), project_type: project_type.to_string(),
        filename: filename.to_string(), subdir: subdir.to_string(),
        version_id: version_id.to_string(), version_number: version_number.to_string(),
    });
    let _ = std::fs::create_dir_all(instance_dir);
    std::fs::write(state_path(instance_dir), serde_json::to_string_pretty(&list).unwrap_or_default())
        .map_err(|e| format!("写入安装记录失败：{e}"))
}

pub async fn installed_entries(game_dir: &Path, version_id: &str) -> Vec<(String, String, String)> {
    let (instance_dir, _, _) = instance_context(game_dir, version_id);
    read_installed(&instance_dir).into_iter().map(|e| (e.project_type, e.filename, e.version_number)).collect()
}

/// 检查已记录资源的更新；返回 (项目标题, 旧版本, 新版本)，并在需要时下载新版本。
pub async fn check_and_apply_updates(game_dir: &Path, version_id: &str, progress: impl Fn(String) + Send + Sync) -> Result<Vec<String>, String> {
    let http = client()?;
    let (instance_dir, mc_version, loader) = instance_context(game_dir, version_id);
    let entries = read_installed(&instance_dir);
    let mut messages = Vec::new();
    for entry in entries {
        progress(format!("检查 {} 更新…", entry.filename));
        let url = format!("https://api.modrinth.com/v2/project/{}/version", entry.project_id);
        let Ok(versions) = get_json(&http, &url).await else { continue };
        let Some(arr) = versions.as_array() else { continue };
        let latest = arr.iter().find(|v| version_compatible(v, &entry.project_type, &mc_version, &loader));
        let Some(v) = latest else { continue };
        let new_id = v["id"].as_str().unwrap_or("");
        if new_id == entry.version_id || new_id.is_empty() { continue; }
        let new_num = v["version_number"].as_str().unwrap_or("").to_string();
        let Some(file) = v["files"].as_array().and_then(|f| f.iter().find(|f| f["primary"].as_bool().unwrap_or(false)).or_else(|| f.first())) else { continue };
        let Some(file_url) = file["url"].as_str().filter(|u| u.starts_with("https://")) else { continue };
        let Some(filename) = file["filename"].as_str().and_then(|n| safe_filename(n).ok()) else { continue };
        let dir = instance_dir.join(&entry.subdir);
        let _ = std::fs::create_dir_all(&dir);
        let sha1 = file["hashes"]["sha1"].as_str().map(str::to_string);
        let sha512 = file["hashes"]["sha512"].as_str().map(str::to_string);
        if sha1.is_none() && sha512.is_none() { continue; }
        download_hashed(
            &http,
            "official",
            file_url,
            &dir.join(&filename),
            Hashes { sha1: sha1.as_deref(), sha512: sha512.as_deref(), ..Default::default() },
        )
        .await?;
        if filename != entry.filename {
            let _ = std::fs::remove_file(dir.join(&entry.filename));
        }
        record_installed(&instance_dir, &entry.project_id, &entry.project_type, &filename, &entry.subdir, new_id, &new_num)?;
        messages.push(format!("已更新 {}：{} → {}", entry.filename, entry.version_number, new_num));
    }
    Ok(messages)
}


/// 将当前实例已记录来源的 Modrinth 资源 + 常用配置导出为 `.mrpack`。
pub async fn export_mrpack(game_dir: &Path, version_id: &str, out_path: &Path, progress: impl Fn(String) + Send + Sync) -> Result<String, String> {
    let http = client()?;
    let (instance_dir, mc_version, loader) = instance_context(game_dir, version_id);
    let entries = read_installed(&instance_dir);
    let mut files = Vec::new();
    for entry in &entries {
        progress(format!("读取 {} 的版本信息…", entry.filename));
        let url = format!("https://api.modrinth.com/v2/version/{}", entry.version_id);
        let Ok(version) = get_json(&http, &url).await else { continue };
        let Some(file) = version["files"].as_array().and_then(|a| a.iter().find(|f| f["filename"].as_str() == Some(entry.filename.as_str())).or_else(|| a.first())) else { continue };
        let Some(file_url) = file["url"].as_str().filter(|u| u.starts_with("https://")) else { continue };
        let sha1 = file["hashes"]["sha1"].as_str().unwrap_or("");
        let sha512 = file["hashes"]["sha512"].as_str().unwrap_or("");
        if sha1.is_empty() || sha512.is_empty() { continue; }
        files.push(serde_json::json!({
            "path": format!("{}/{}", entry.subdir, entry.filename),
            "hashes": {"sha1": sha1, "sha512": sha512},
            "env": {"client": "required", "server": "required"},
            "downloads": [file_url],
            "fileSize": file["size"].as_u64().unwrap_or(0)
        }));
    }
    if mc_version.is_empty() {
        return Err("无法确定当前实例的 Minecraft 版本，无法导出整合包".into());
    }
    let mut deps = serde_json::Map::new();
    deps.insert("minecraft".into(), serde_json::json!(mc_version));
    if !loader.is_empty() {
        let key = match loader.as_str() {
            "fabric" => "fabric-loader",
            "quilt" => "quilt-loader",
            "forge" => "forge",
            "neoforge" => "neoforge",
            _ => "",
        };
        if !key.is_empty() {
            let ver = crate::minecraft::loader_version(game_dir, version_id, &loader)
                .unwrap_or_else(|| "*".to_string());
            deps.insert(key.into(), serde_json::json!(ver));
        }
    }
    let index = serde_json::json!({
        "formatVersion": 1, "game": "minecraft",
        "versionId": format!("{}-export", version_id), "name": format!("{} 导出", version_id),
        "files": files, "dependencies": deps
    });
    if let Some(parent) = out_path.parent() { let _ = std::fs::create_dir_all(parent); }
    let file = std::fs::File::create(out_path).map_err(|e| format!("创建整合包失败：{e}"))?;
    let mut zip = zip::ZipWriter::new(file);
    let opt = zip::write::FileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    use std::io::Write;
    zip.start_file("modrinth.index.json", opt).map_err(|e| e.to_string())?;
    zip.write_all(serde_json::to_string_pretty(&index).unwrap_or_default().as_bytes()).map_err(|e| e.to_string())?;
    // 导出常用配置与服务器列表作为 overrides
    for rel in ["config", "options.txt", "optionsof.txt", "servers.dat"] {
        let src = instance_dir.join(rel);
        if !src.exists() { continue; }
        collect_overrides(&src, Path::new(rel), &mut zip, opt)?;
    }
    zip.finish().map_err(|e| format!("写入整合包失败：{e}"))?;
    progress(format!("已导出整合包：{}（{} 个资源）", out_path.display(), entries.len()));
    Ok(out_path.to_string_lossy().into_owned())
}

fn collect_overrides(src: &Path, rel: &Path, zip: &mut zip::ZipWriter<std::fs::File>, opt: zip::write::FileOptions) -> Result<(), String> {
    use std::io::Write;
    if src.is_dir() {
        for entry in std::fs::read_dir(src).map_err(|e| e.to_string())?.flatten() {
            let child_rel = rel.join(entry.file_name());
            collect_overrides(&entry.path(), &child_rel, zip, opt)?;
        }
    } else if src.is_file() {
        let name = format!("overrides/{}", rel.to_string_lossy().replace('\\', "/"));
        zip.start_file(name, opt).map_err(|e| e.to_string())?;
        let bytes = std::fs::read(src).map_err(|e| e.to_string())?;
        zip.write_all(&bytes).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 读取导入时记录的源 `.mrpack` 路径。
pub fn pack_source(instance_dir: &Path) -> Option<std::path::PathBuf> {
    let text = std::fs::read_to_string(instance_dir.join(".hcmcl-pack.json")).ok()?;
    let value: Value = serde_json::from_str(&text).ok()?;
    value["source"].as_str().map(std::path::PathBuf::from)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn compatibility_requires_matching_mc_and_loader_for_mods() {
        let v = json!({"game_versions": ["1.20.1"], "loaders": ["fabric"]});
        assert!(version_compatible(&v, "mod", "1.20.1", "fabric"));
        assert!(!version_compatible(&v, "mod", "1.20.1", "forge"));
        assert!(!version_compatible(&v, "mod", "1.21.1", "fabric"));
        assert!(!version_compatible(&v, "mod", "1.20.1", ""));
        // 资源包 / 光影只要求游戏版本匹配，不要求加载器。
        assert!(version_compatible(&v, "resourcepack", "1.20.1", ""));
        assert!(version_compatible(&v, "shader", "1.20.1", "forge"));
        assert!(!version_compatible(&v, "resourcepack", "1.21.1", ""));
        // 未知实例（版本为空）不做限制，但模组仍要求有加载器。
        assert!(version_compatible(&v, "resourcepack", "", ""));
        assert!(!version_compatible(&v, "mod", "", ""));
    }
}
