//! 插件市场客户端。只访问固定的 CE 服务端端点，不接受调用方任意 URL；
//! 在内存中有界接收，校验大小与 SHA-256 后才交给安装器。

use super::manifest;
use serde_json::Value;
use sha2::{Digest as _, Sha256};
use std::time::Duration;

type Result<T> = std::result::Result<T, String>;
const MAX_JSON: u64 = 2 * 1024 * 1024;
const MAX_PACKAGE: u64 = manifest::MAX_PACKAGE_BYTES;

fn base(settings: &Value) -> Result<url::Url> {
    let raw = settings
        .get("pluginMarketUrl")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .unwrap_or(match option_env!("CE_SERVER_BASE") {
            Some(value) => value,
            None => "https://hcmcl.johnnyblog.top",
        });
    let url = url::Url::parse(raw.trim()).map_err(|_| "插件市场地址无效".to_string())?;
    let host = url.host_str().ok_or("插件市场地址缺少主机名")?;
    let loopback = host.eq_ignore_ascii_case("localhost")
        || host
            .parse::<std::net::IpAddr>()
            .map(|ip| ip.is_loopback())
            .unwrap_or(false);
    if url.scheme() != "https" && !(url.scheme() == "http" && loopback) {
        return Err("插件市场只允许 HTTPS".into());
    }
    if !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("插件市场地址无效".into());
    }
    Ok(url)
}

fn client() -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .use_rustls_tls()
        .timeout(Duration::from_secs(30))
        .connect_timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!(
            "HungerCatMineCraftLauncher/",
            env!("CARGO_PKG_VERSION")
        ))
        .build()
        .map_err(|_| "无法初始化插件市场客户端".to_string())
}

fn endpoint(settings: &Value, path: &str) -> Result<url::Url> {
    let mut url = base(settings)?;
    if !path.starts_with('/') {
        return Err("插件市场路径无效".into());
    }
    url.set_path(path);
    Ok(url)
}

async fn receive(url: url::Url, limit: u64) -> Result<Vec<u8>> {
    let mut response = client()?
        .get(url)
        .send()
        .await
        .map_err(|_| "插件市场请求失败".to_string())?;
    if !response.status().is_success() {
        return Err(format!("插件市场返回 {}", response.status().as_u16()));
    }
    if response.content_length().unwrap_or(0) > limit {
        return Err("插件市场响应超过大小上限".into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "无法读取插件市场响应")? {
        if bytes.len() + chunk.len() > limit as usize {
            return Err("插件市场响应超过大小上限".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

async fn get_json(url: url::Url) -> Result<Value> {
    let bytes = receive(url, MAX_JSON).await?;
    serde_json::from_slice(&bytes).map_err(|_| "插件市场响应不是有效 JSON".to_string())
}

pub(crate) async fn list(settings: &Value, query: &str, page: u32) -> Result<Value> {
    let mut url = endpoint(settings, "/api/v1/market/plugins")?;
    {
        let mut pairs = url.query_pairs_mut();
        if !query.trim().is_empty() {
            pairs.append_pair("query", query.trim());
        }
        pairs.append_pair("page", &page.max(1).to_string());
    }
    let mut value = get_json(url).await?;
    let items = value["plugins"].as_array_mut().ok_or("插件市场列表无效")?;
    // 旧版市场允许的 ID 可能与主版内置插件冲突。跳过不兼容条目，保留其它结果与服务端分页。
    items.retain(|item| {
        ["name", "summary", "license", "version"]
            .iter()
            .all(|k| item[*k].is_string())
            && item["id"].as_str().is_some_and(manifest::id_ok)
            && item["tags"]
                .as_array()
                .is_some_and(|tags| tags.iter().all(Value::is_string))
    });
    Ok(value)
}

pub(crate) async fn detail(settings: &Value, id: &str) -> Result<Value> {
    if !manifest::id_ok(id) {
        return Err("插件 ID 无效".into());
    }
    let value = get_json(endpoint(settings, &format!("/api/v1/market/plugins/{id}"))?).await?;
    if value["id"] != id
        || !value["latestVersion"].is_string()
        || !value["versions"].as_array().is_some_and(|items| {
            items
                .iter()
                .all(|v| v["version"].as_str().is_some_and(manifest::semver_ok))
        })
        || [
            &value["description"],
            &value["repository"],
            &value["author"]["login"],
        ]
        .iter()
        .any(|v| !v.is_null() && !v.is_string())
    {
        return Err("插件市场详情无效".into());
    }
    Ok(value)
}

fn find_version<'a>(detail: &'a Value, version: &str) -> Option<&'a Value> {
    detail
        .get("versions")?
        .as_array()?
        .iter()
        .find(|item| item.get("version").and_then(Value::as_str) == Some(version))
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// 下载并安装市场插件。`version` 为空时取详情里的最新版本。
pub(crate) async fn download(
    settings: &Value,
    id: &str,
    version: &str,
) -> Result<(String, Vec<u8>)> {
    let detail = detail(settings, id).await?;
    let version = if version.is_empty() {
        detail
            .get("latestVersion")
            .and_then(Value::as_str)
            .or_else(|| {
                detail
                    .get("versions")
                    .and_then(Value::as_array)
                    .and_then(|items| items.first())
                    .and_then(|item| item.get("version"))
                    .and_then(Value::as_str)
            })
            .ok_or("市场插件没有可安装版本")?
    } else {
        version
    };
    let entry = find_version(&detail, version).ok_or("市场插件版本不存在")?;
    let expected = entry
        .get("sha256")
        .and_then(Value::as_str)
        .filter(|value| value.len() == 64)
        .ok_or("市场插件缺少校验值")?
        .to_owned();
    let size = entry["size"]
        .as_u64()
        .filter(|s| (1..=MAX_PACKAGE).contains(s))
        .ok_or("市场包大小无效")?;
    let path = format!(
        "/api/v1/market/plugins/{id}/versions/{}/download",
        version.replace('+', "%2B")
    );
    let bytes = receive(endpoint(settings, &path)?, size).await?;
    if bytes.len() as u64 != size {
        return Err("插件包大小不符".into());
    }
    if sha256_hex(&bytes) != expected.to_ascii_lowercase() {
        return Err("插件包 SHA-256 校验失败".into());
    }
    Ok((version.to_owned(), bytes))
}

/// 仅提交市场安装的 ID 和版本，本地文件不参与联网检查。
pub(crate) async fn updates(settings: &Value, installed: Value) -> Result<Value> {
    let mut out = Vec::new();
    let records = installed
        .as_array()
        .ok_or("插件列表无效")?
        .iter()
        .filter(|r| r["source"] == "market")
        .collect::<Vec<_>>();
    for group in records.chunks(25) {
        let ids = group
            .iter()
            .map(|r| {
                format!(
                    "{}@{}",
                    r["id"].as_str().unwrap_or_default(),
                    r["version"].as_str().unwrap_or_default()
                )
            })
            .collect::<Vec<_>>();
        let mut url = endpoint(settings, "/api/v1/market/updates")?;
        url.query_pairs_mut().append_pair("ids", &ids.join(","));
        let response = get_json(url).await?;
        for update in response["updates"].as_array().ok_or("插件更新列表无效")? {
            if group
                .iter()
                .any(|r| r["id"] == update["id"] && r["version"] == update["current"])
            {
                let current =
                    semver::Version::parse(update["current"].as_str().unwrap_or_default());
                let latest = semver::Version::parse(update["latest"].as_str().unwrap_or_default());
                if matches!((current, latest), (Ok(a), Ok(b)) if b.cmp_precedence(&a).is_gt()) {
                    out.push(update.clone());
                }
            }
        }
    }
    Ok(Value::Array(out))
}

/// 离线测试使用回环 HTTP 服务，不连接线上市场。
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[tokio::test]
    async fn market_checks_download_and_only_queries_market_updates() {
        use tokio::{
            io::{AsyncReadExt, AsyncWriteExt},
            net::TcpListener,
        };
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let settings =
            json!({"pluginMarketUrl":format!("http://{}",listener.local_addr().unwrap())});
        let server = tokio::spawn(async move {
            let item = json!({"id":"org.example.demo","name":"Demo","summary":"demo","license":"MIT","version":"1.1.0","tags":[]});
            let detail = json!({"id":"org.example.demo","latestVersion":"1.1.0","versions":[{"version":"1.1.0","size":3,"sha256":sha256_hex(b"abc")}]}).to_string();
            let updates = json!({"updates":[
                {"id":"org.example.demo","current":"1.0.0","latest":"1.1.0"},
                {"id":"org.example.demo","current":"1.0.0","latest":"0.8.0"},
                {"id":"org.example.local","current":"1.0.0","latest":"1.1.0"}
            ]});
            let download = "plugins/org.example.demo/versions/1.1.0/download";
            for (path, body) in [
                (
                    "plugins?query=Demo&page=1",
                    json!({"plugins":[item],"total":1}).to_string(),
                ),
                ("updates?ids=org.example.demo%401.0.0", updates.to_string()),
                ("plugins/org.example.demo", detail.clone()),
                (download, "abc".into()),
                ("plugins/org.example.demo", detail),
                (download, "xyz".into()),
            ] {
                let (mut stream, _) = listener.accept().await.unwrap();
                let mut req = Vec::new();
                while !req.ends_with(b"\r\n\r\n") {
                    req.push(stream.read_u8().await.unwrap());
                }
                assert!(String::from_utf8(req)
                    .unwrap()
                    .starts_with(&format!("GET /api/v1/market/{path} HTTP/")));
                stream.write_all(format!("HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{body}",body.len()).as_bytes()).await.unwrap();
            }
        });
        assert_eq!(list(&settings, "Demo", 1).await.unwrap()["total"], 1);
        let installed = json!([{"source":"file","id":"org.example.local","version":"1.0.0"},{"source":"market","id":"org.example.demo","version":"1.0.0"}]);
        let result = updates(&settings, installed).await.unwrap();
        assert_eq!(
            result,
            json!([{"id":"org.example.demo","current":"1.0.0","latest":"1.1.0"}])
        );
        let file = download(&settings, "org.example.demo", "").await.unwrap();
        assert_eq!(file, ("1.1.0".to_owned(), b"abc".to_vec()));
        assert!(download(&settings, "org.example.demo", "1.1.0")
            .await
            .unwrap_err()
            .contains("SHA-256"));
        server.await.unwrap();
    }

    #[test]
    fn hashes_and_rejects_insecure_market_urls() {
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        let ok = serde_json::json!({"pluginMarketUrl": "https://ce.example.org"});
        assert!(base(&ok).is_ok());
        let loopback = serde_json::json!({"pluginMarketUrl": "http://127.0.0.1:8787"});
        assert!(base(&loopback).is_ok());
        for value in [
            "http://example.org",
            "https://user:pass@example.org",
            "file:///etc/passwd",
        ] {
            assert!(
                base(&serde_json::json!({"pluginMarketUrl": value})).is_err(),
                "{value}"
            );
        }
    }
}
