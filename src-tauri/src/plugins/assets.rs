//! 每个 iframe 有独立的随机资源前缀；首个文档必须是已登记的入口，不能再次导航。
use super::{
    manifest::{self, Manifest},
    registry, Result, SERIAL,
};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::Read,
    path::Path,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{http::Response, Manager};
use url::Url;

const SDK: &str = include_str!("../../../packages/plugin-sdk/src/sdk.js");
const BASE: &str = if cfg!(windows) {
    "http://hcmplug.localhost"
} else {
    "hcmplug://localhost"
};

#[derive(Clone)]
struct Frame {
    id: String,
    revision: String,
    entry: String,
    issued: Instant,
    navigating: bool,
    loaded: bool,
    offline: bool,
}

#[derive(Default)]
pub(crate) struct Frames(Mutex<HashMap<String, Frame>>);

// Wry 在 Windows 上把 HTTP 形式映射回自定义协议，两个地址使用相同的路径结构。
fn target(url: &Url) -> Option<(&str, String)> {
    if !matches!(
        (url.scheme(), url.host_str()),
        ("http", Some("hcmplug.localhost")) | ("hcmplug", Some("localhost"))
    ) || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return None;
    }
    let (ticket, raw) = url.path().strip_prefix('/')?.split_once('/')?;
    if ticket.len() != 32 || !ticket.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let relative = percent_encoding::percent_decode_str(raw)
        .decode_utf8()
        .ok()?;
    manifest::relative_path_ok(&relative).then(|| (ticket, relative.into_owned()))
}

impl Frames {
    pub(super) fn issue(
        &self,
        manifest: &Manifest,
        revision: &str,
        entry: &str,
        offline: bool,
    ) -> Result<Value> {
        if !manifest.entries().any(|e| e == entry) {
            return Err("插件入口未登记".into());
        }
        let mut frames = self.0.lock().map_err(|_| "插件页面状态异常")?;
        frames.retain(|_, f| f.loaded || f.issued.elapsed() < Duration::from_secs(30));
        if frames.len() >= 64 {
            return Err("打开的插件页过多".into());
        }
        let ticket = uuid::Uuid::new_v4().simple().to_string();
        let url = Url::parse(&format!("{BASE}/{ticket}/{entry}")).map_err(|_| "插件入口无效")?;
        frames.insert(
            ticket.clone(),
            Frame {
                id: manifest.id.clone(),
                revision: revision.into(),
                entry: entry.into(),
                issued: Instant::now(),
                navigating: false,
                loaded: false,
                offline,
            },
        );
        Ok(json!({"ticket":ticket,"url":url.as_str()}))
    }

    /// 全局检查和单帧事件的顺序不固定；只有单帧事件能绑定这张票。
    #[cfg(any(windows, test))]
    pub(crate) fn navigation(&self, url: &Url, bind: bool) -> bool {
        let Some((ticket, relative)) = target(url) else {
            return false;
        };
        let Ok(mut frames) = self.0.lock() else {
            return false;
        };
        let Some(f) = frames.get_mut(ticket) else {
            return false;
        };
        if f.entry != relative
            || f.loaded
            || f.issued.elapsed() > Duration::from_secs(30)
            || bind && f.navigating
        {
            return false;
        }
        if bind {
            f.navigating = true;
        }
        true
    }

    fn take(&self, ticket: &str, relative: &str) -> Result<Frame> {
        let mut frames = self.0.lock().map_err(|_| "插件页面状态异常")?;
        let frame = frames.get_mut(ticket).ok_or("插件页面已失效")?;
        if !frame.loaded {
            if frame.entry != relative
                || (cfg!(windows) && !frame.navigating)
                || frame.issued.elapsed() > Duration::from_secs(30)
            {
                return Err("插件入口未授权".into());
            }
            frame.loaded = true;
        } else if content_type(Path::new(relative)).starts_with("text/html") {
            return Err("插件页面不能重复加载".into());
        }
        Ok(frame.clone())
    }

    pub(super) fn invalidate(&self, id: &str) {
        if let Ok(mut frames) = self.0.lock() {
            frames.retain(|_, f| f.id != id);
        }
    }
    pub(crate) fn clear(&self) {
        if let Ok(mut frames) = self.0.lock() {
            frames.clear();
        }
    }
    pub(super) fn close(&self, ticket: &str) {
        if let Ok(mut frames) = self.0.lock() {
            frames.remove(ticket);
        }
    }
}

fn content_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "wasm" => "application/wasm",
        "mp3" => "audio/mpeg",
        "mp4" => "video/mp4",
        _ => "application/octet-stream",
    }
}

fn policy(manifest: &Manifest, ticket: &str, offline: bool) -> String {
    let own = format!("{BASE}/{ticket}/");
    let origins = if offline {
        String::new()
    } else {
        manifest.network.origins.join(" ")
    };
    let net = if origins.is_empty() {
        "'none'"
    } else {
        &origins
    };
    format!("default-src 'none'; script-src 'unsafe-inline' {own}; style-src 'unsafe-inline' {own}; img-src data: blob: {own} {origins}; font-src data: {own}; media-src data: blob: {own} {origins}; connect-src {net}; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; sandbox allow-scripts")
}

fn serve(app: &tauri::AppHandle, uri: &str) -> Result<Response<Vec<u8>>> {
    let url = Url::parse(uri).map_err(|_| "插件地址无效")?;
    let (ticket, relative) = target(&url).ok_or("插件地址无效")?;
    let _lock = SERIAL.lock().map_err(|_| "插件存储不可用")?;
    let frame = app.state::<Frames>().take(ticket, &relative)?;
    let root = app
        .state::<crate::storage::Storage>()
        .data_root_for_backend();
    let manifest = registry::enabled_manifest(&root, &frame.id, &frame.revision)?;
    let path = registry::active_dir(&root, &manifest)?.join(relative);
    registry::check_path(&root, &path)?;
    if !path.is_file() {
        return Err("插件文件不存在".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(&path)
        .map_err(|_| "无法打开插件文件")?
        .take(manifest::MAX_ENTRY_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "无法读取插件文件")?;
    if bytes.len() as u64 > manifest::MAX_ENTRY_BYTES {
        return Err("插件文件过大".into());
    }
    let mime = content_type(&path);
    if mime.starts_with("text/html") {
        let html = String::from_utf8(bytes).map_err(|_| "插件入口不是 UTF-8")?;
        bytes=format!("<!doctype html><meta charset=utf-8><script data-ticket=\"{ticket}\">{SDK}\n</script>{html}").into_bytes();
    }
    Response::builder()
        .header("Content-Type", mime)
        .header(
            "Content-Security-Policy",
            policy(&manifest, ticket, frame.offline),
        )
        .header("Access-Control-Allow-Origin", "null")
        .header("Cache-Control", "no-store")
        .header("Referrer-Policy", "no-referrer")
        .header("X-Content-Type-Options", "nosniff")
        .body(bytes)
        .map_err(|_| "插件响应无效".into())
}

pub(crate) fn protocol_response(
    context: tauri::UriSchemeContext<'_, tauri::Wry>,
    request: tauri::http::Request<Vec<u8>>,
    responder: tauri::UriSchemeResponder,
) {
    let app = context.app_handle().clone();
    let main = context.webview_label() == "main";
    tauri::async_runtime::spawn_blocking(move || {
        let result = (|| -> Result<_> {
            if !main || request.method() != tauri::http::Method::GET || !request.body().is_empty() {
                return Err("插件请求无效".into());
            }
            let guard = app.state::<crate::lifecycle::Gate>().enter()?;
            let result = serve(&app, &request.uri().to_string());
            guard.finish();
            result
        })();
        responder.respond(result.unwrap_or_else(|_| {
            Response::builder()
                .status(403)
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .body(Vec::new())
                .unwrap()
        }));
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn frame_is_bound_to_entry_revision_and_one_document() {
        let frames = Frames::default();
        let manifest=manifest::parse(&json!({"schemaVersion":1,"apiVersion":1,"id":"org.example.test","name":"test","version":"1.0.0","license":"MIT","author":{"name":"a"},"description":"test","entry":{"type":"web","page":"dist/a b.html"}})).unwrap();
        assert!(frames.issue(&manifest, "1", "other.html", false).is_err());
        let data = frames
            .issue(&manifest, "1", "dist/a b.html", false)
            .unwrap();
        let t = data["ticket"].as_str().unwrap();
        let u = Url::parse(data["url"].as_str().unwrap()).unwrap();
        assert!(!frames.navigation(&u.join("other.html").unwrap(), true));
        assert!(frames.navigation(&u, true));
        assert!(!frames.navigation(&u, true));
        assert!(frames.take(t, "a.js").is_err());
        assert_eq!(frames.take(t, "dist/a b.html").unwrap().id, manifest.id);
        assert!(frames.take(t, "dist/a b.html").is_err());
        assert!(frames.take("other", "dist/app.js").is_err());
        assert_eq!(frames.take(t, "dist/app.js").unwrap().revision, "1");
        assert!(policy(&manifest, t, false).contains("connect-src 'none'"));
        let mut online = manifest.clone();
        online.network.origins.push("https://example.org".into());
        assert!(policy(&online, t, false).contains("connect-src https://example.org;"));
        assert!(!policy(&online, t, true).contains("example.org"));
        frames.invalidate(&manifest.id);
        assert!(frames.take(t, "dist/app.js").is_err());
    }
}
