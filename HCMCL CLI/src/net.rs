//! HTTP 与镜像地址辅助（只允许 https；下载按摘要校验，不覆盖无关文件）。

use reqwest::Client;
use sha1::{Digest, Sha1};
use std::collections::HashSet;
use std::ffi::OsString;
use std::path::Path;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

pub type RedirectApprover = Arc<dyn Fn(String, String) -> bool + Send + Sync>;

static REDIRECT_APPROVER: OnceLock<RedirectApprover> = OnceLock::new();
static APPROVED_HOSTS: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
static NO_REDIRECT: OnceLock<Client> = OnceLock::new();

pub fn set_redirect_approver(f: RedirectApprover) {
    let _ = REDIRECT_APPROVER.set(f);
}

fn no_redirect_client() -> &'static Client {
    NO_REDIRECT.get_or_init(|| {
        Client::builder()
            .user_agent(USER_AGENT)
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(15))
            .timeout(Duration::from_secs(300))
            .build()
            .unwrap_or_else(|_| Client::new())
    })
}

fn redirect_allowed(from: &str, target: &str) -> Result<url::Url, String> {
    let url = url::Url::parse(target).map_err(|_| "重定向地址无效".to_string())?;
    if url.scheme() != "https" || url.host_str().is_none() || !url.username().is_empty() || url.password().is_some()
        || url.fragment().is_some() || (url.port().is_some() && url.port() != Some(443))
    {
        return Err("重定向目标必须是标准 HTTPS 地址".into());
    }
    let host = url.host_str().unwrap_or("").to_string();
    let approved = APPROVED_HOSTS.get_or_init(|| Mutex::new(HashSet::new()));
    if approved.lock().map(|s| s.contains(&host)).unwrap_or(false) {
        return Ok(url);
    }
    let ok = REDIRECT_APPROVER
        .get()
        .map(|f| f(from.to_string(), url.to_string()))
        .unwrap_or(false);
    if !ok {
        return Err("已取消重定向下载".into());
    }
    if let Ok(mut set) = approved.lock() {
        set.insert(host);
    }
    Ok(url)
}

pub const USER_AGENT: &str = concat!("HungerCatMineCraftLauncherCLI/", env!("CARGO_PKG_VERSION"));

pub fn client() -> Result<Client, String> {
    Client::builder()
        .user_agent(USER_AGENT)
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| format!("无法初始化网络客户端：{e}"))
}

pub fn mirror_url(mirror: &str, url: &str) -> String {
    if mirror != "bmclapi" {
        return url.to_string();
    }
    const MAP: [(&str, &str); 8] = [
        ("https://piston-meta.mojang.com", "https://bmclapi2.bangbang93.com"),
        ("https://launchermeta.mojang.com", "https://bmclapi2.bangbang93.com"),
        ("https://launcher.mojang.com", "https://bmclapi2.bangbang93.com"),
        ("https://resources.download.minecraft.net", "https://bmclapi2.bangbang93.com/assets"),
        ("https://libraries.minecraft.net", "https://bmclapi2.bangbang93.com/maven"),
        ("https://maven.fabricmc.net", "https://bmclapi2.bangbang93.com/maven"),
        ("https://maven.minecraftforge.net", "https://bmclapi2.bangbang93.com/maven"),
        ("https://maven.neoforged.net/releases", "https://bmclapi2.bangbang93.com/maven"),
    ];
    for (from, to) in MAP {
        if let Some(rest) = url.strip_prefix(from) {
            return format!("{to}{rest}");
        }
    }
    url.to_string()
}

pub async fn get_text(client: &Client, url: &str) -> Result<String, String> {
    if !url.starts_with("https://") {
        return Err("只允许 HTTPS 地址".into());
    }
    let resp = client.get(url).send().await.map_err(|e| format!("请求失败：{e}"))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    resp.text().await.map_err(|e| format!("读取响应失败：{e}"))
}

pub async fn get_json(client: &Client, url: &str) -> Result<serde_json::Value, String> {
    if !url.starts_with("https://") {
        return Err("只允许 HTTPS 地址".into());
    }
    let resp = client.get(url).send().await.map_err(|e| format!("请求失败：{e}"))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    resp.json().await.map_err(|e| format!("响应 JSON 无效：{e}"))
}

pub async fn http_get_json(client: &Client, url: &str) -> Result<serde_json::Value, String> {
    get_json(client, url).await
}

pub async fn http_post_json(client: &Client, url: &str, body: &serde_json::Value) -> Result<serde_json::Value, String> {
    if !url.starts_with("https://") {
        return Err("只允许 HTTPS 地址".into());
    }
    let resp = client.post(url).json(body).send().await.map_err(|e| format!("请求失败：{e}"))?;
    let status = resp.status();
    let value: serde_json::Value = resp.json().await.unwrap_or(serde_json::json!({}));
    if !status.is_success() || value.get("ok").and_then(|v| v.as_bool()) == Some(false) {
        let msg = value.get("error").and_then(|v| v.as_str()).unwrap_or("服务器拒绝请求");
        return Err(format!("{msg}（HTTP {}）", status.as_u16()));
    }
    Ok(value)
}

pub fn sha1_hex(data: &[u8]) -> String {
    format!("{:x}", Sha1::digest(data))
}

pub fn file_sha1(path: &Path) -> Result<String, String> {
    let data = std::fs::read(path).map_err(|e| format!("读取文件失败：{e}"))?;
    Ok(sha1_hex(&data))
}

pub fn file_sha256(path: &Path) -> Result<String, String> {
    use sha2::{Digest, Sha256};
    let data = std::fs::read(path).map_err(|e| format!("读取文件失败：{e}"))?;
    Ok(format!("{:x}", Sha256::digest(&data)))
}

pub fn file_sha512(path: &Path) -> Result<String, String> {
    use sha2::{Digest, Sha512};
    let data = std::fs::read(path).map_err(|e| format!("读取文件失败：{e}"))?;
    Ok(format!("{:x}", Sha512::digest(&data)))
}

async fn fetch_bytes_no_redirect(client: &Client, start_url: &str) -> Result<Vec<u8>, String> {
    let mut target = start_url.to_string();
    let mut redirects = 0;
    loop {
        let resp = client
            .get(&target)
            .send()
            .await
            .map_err(|e| format!("下载失败 {target}：{e}"))?;
        let status = resp.status();
        if status.is_redirection() {
            redirects += 1;
            if redirects > 5 {
                return Err("重定向次数超过 5 次已停止".into());
            }
            let loc = resp
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|v| v.to_str().ok())
                .ok_or("重定向响应缺少 Location")?;
            let base = url::Url::parse(&target).map_err(|_| "重定向基准地址无效".to_string())?;
            let next = base.join(loc).map_err(|_| "重定向地址无效".to_string())?.to_string();
            let checked = redirect_allowed(&target, &next)?;
            target = checked.to_string();
            continue;
        }
        if !status.is_success() {
            return Err(format!("下载失败 {target}：HTTP {}", status.as_u16()));
        }
        return resp
            .bytes()
            .await
            .map(|b| b.to_vec())
            .map_err(|e| format!("读取下载内容失败 {target}：{e}"));
    }
}

#[derive(Clone, Copy, Default)]
pub struct Hashes<'a> {
    pub sha1: Option<&'a str>,
    pub sha256: Option<&'a str>,
    pub sha512: Option<&'a str>,
}

impl<'a> Hashes<'a> {
    pub fn any(&self) -> bool {
        self.sha1.is_some() || self.sha256.is_some() || self.sha512.is_some()
    }
}

/// 下载到目标文件；若已存在且摘要匹配则跳过。先写 `<文件名>.part` 再重命名。
/// 不自动跟随重定向：3xx 只接受标准 HTTPS，且目标主机需经 TUI 确认（同一主机本次运行只问一次）。
/// 同时支持 SHA-1 / SHA-256 / SHA-512 校验，校验失败不留下目标文件。
pub async fn download_hashed(
    client: &Client,
    mirror: &str,
    url: &str,
    dest: &Path,
    hashes: Hashes<'_>,
) -> Result<u64, String> {
    download_hashed_impl(client, mirror, url, dest, hashes, 3).await
}

/// 与 `download_hashed` 相同，但单个候选地址只尝试一次（供 Java 下载在多个镜像候选间快速切换）。
pub async fn download_hashed_once(
    client: &Client,
    mirror: &str,
    url: &str,
    dest: &Path,
    hashes: Hashes<'_>,
) -> Result<u64, String> {
    download_hashed_impl(client, mirror, url, dest, hashes, 1).await
}

async fn download_hashed_impl(
    _client: &Client,
    mirror: &str,
    url: &str,
    dest: &Path,
    hashes: Hashes<'_>,
    max_attempts: usize,
) -> Result<u64, String> {
    if dest.is_file() {
        if hashes.any() {
            let ok1 = hashes.sha1.map(|h| file_sha1(dest).map(|v| v.eq_ignore_ascii_case(h)).unwrap_or(false)).unwrap_or(true);
            let ok256 = hashes.sha256.map(|h| file_sha256(dest).map(|v| v.eq_ignore_ascii_case(h)).unwrap_or(false)).unwrap_or(true);
            let ok512 = hashes.sha512.map(|h| file_sha512(dest).map(|v| v.eq_ignore_ascii_case(h)).unwrap_or(false)).unwrap_or(true);
            if ok1 && ok256 && ok512 {
                return Ok(0);
            }
        } else if dest.metadata().map(|m| m.len() > 0).unwrap_or(false) {
            return Ok(0);
        }
    }
    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("创建目录失败：{e}"))?;
    }
    let start_url = mirror_url(mirror, url);
    if !start_url.starts_with("https://") {
        return Err("下载地址必须是 HTTPS".into());
    }
    let client = no_redirect_client();
    let mut attempts = 0usize;
    let bytes = loop {
        attempts += 1;
        match fetch_bytes_no_redirect(client, &start_url).await {
            Ok(bytes) => break bytes,
            Err(e) => {
                let permanent = e.contains("已取消重定向下载")
                    || e.contains("重定向")
                    || (e.contains("HTTP 4") && !e.contains("HTTP 408") && !e.contains("HTTP 429"));
                if permanent || attempts >= max_attempts {
                    return Err(if attempts >= max_attempts && !permanent && max_attempts > 1 {
                        format!("{e}（已重试 {max_attempts} 次）")
                    } else {
                        e
                    });
                }
                tokio::time::sleep(Duration::from_millis(350 * attempts as u64)).await;
            }
        }
    };
    if let Some(sha) = hashes.sha1 {
        if !sha1_hex(&bytes).eq_ignore_ascii_case(sha) {
            return Err(format!("SHA-1 校验失败：{start_url}"));
        }
    }
    if let Some(sha) = hashes.sha256 {
        use sha2::{Digest, Sha256};
        if !format!("{:x}", Sha256::digest(&bytes)).eq_ignore_ascii_case(sha) {
            return Err(format!("SHA-256 校验失败：{start_url}"));
        }
    }
    if let Some(sha) = hashes.sha512 {
        use sha2::{Digest, Sha512};
        if !format!("{:x}", Sha512::digest(&bytes)).eq_ignore_ascii_case(sha) {
            return Err(format!("SHA-512 校验失败：{start_url}"));
        }
    }
    let len = bytes.len() as u64;
    let mut part_name: OsString = dest
        .file_name()
        .ok_or_else(|| "目标文件名无效".to_string())?
        .to_os_string();
    part_name.push(".part");
    let part = dest.with_file_name(part_name);
    tokio::fs::write(&part, &bytes)
        .await
        .map_err(|e| format!("写入文件失败：{e}"))?;
    if dest.exists() {
        tokio::fs::remove_file(dest)
            .await
            .map_err(|e| format!("替换旧文件失败：{e}"))?;
    }
    if let Err(e) = tokio::fs::rename(&part, dest).await {
        let _ = tokio::fs::remove_file(&part).await;
        return Err(format!("保存文件失败：{e}"));
    }
    Ok(len)
}

/// 下载到目标文件（SHA-1 校验；无摘要时沿用“已存在且非空则跳过”的旧行为）。
pub async fn download(
    client: &Client,
    mirror: &str,
    url: &str,
    dest: &Path,
    expected_sha1: Option<&str>,
) -> Result<u64, String> {
    download_hashed(client, mirror, url, dest, Hashes { sha1: expected_sha1, ..Default::default() }).await
}
