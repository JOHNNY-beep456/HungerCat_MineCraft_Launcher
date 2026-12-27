//! 主文档专用插件管理入口。文件任务串行执行，网络等待期间不占用注册表锁。
mod assets;
mod manifest;
mod market;
mod registry;

pub(crate) use assets::{protocol_response, Frames};
use serde_json::{json, Value};
use std::{path::Path, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager};

type Result<T> = std::result::Result<T, String>;
static SERIAL: Mutex<()> = Mutex::new(());

fn text(value: &Value, max: usize) -> Result<&str> {
    value
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= max && !s.chars().any(char::is_control))
        .ok_or_else(|| "插件参数无效".into())
}

async fn worker(
    app: &AppHandle,
    work: impl FnOnce(&AppHandle, &Path) -> Result<Value> + Send + 'static,
) -> Result<Value> {
    let app = app.clone();
    let request = app.state::<crate::lifecycle::Gate>().enter()?;
    tauri::async_runtime::spawn_blocking(move || {
        let result = (|| {
            let _lock = SERIAL.lock().map_err(|_| "插件存储不可用")?;
            let root = app
                .state::<crate::storage::Storage>()
                .data_root_for_backend();
            work(&app, &root)
        })();
        request.finish();
        result
    })
    .await
    .map_err(|_| "插件任务异常")?
}

fn changed(app: &AppHandle, kind: &str, id: &str, value: Value) -> Result<Value> {
    app.state::<Frames>().invalidate(id);
    let _ = app.emit_to(
        "main",
        "launcher:event",
        json!({"channel":"plugins:changed", "payload":{"kind":kind,"id":id}}),
    );
    Ok(value)
}

fn local(app: &AppHandle, root: &Path, channel: &str, args: &[Value]) -> Result<Value> {
    match (channel, args) {
        ("plugins:list", []) => registry::list(root),
        ("plugins:read", [id]) => registry::read(root, text(id, 128)?),
        #[cfg(desktop)]
        ("plugins:installFile", [file]) => {
            let path = Path::new(text(file, 32768)?);
            if !path.is_absolute() {
                return Err("插件包必须使用绝对路径".into());
            }
            crate::desktop::require_picked_file(app, path)?;
            let value = registry::install_file(root, path)?;
            let id = text(&value["id"], 128)?.to_owned();
            changed(app, "installed", &id, value)
        }
        ("plugins:remove", [id, revision, keep]) => {
            let id = text(id, 128)?;
            let keep = if keep.is_null() {
                true
            } else {
                keep.as_bool().ok_or("插件卸载选项无效")?
            };
            let removed = registry::remove(root, id, text(revision, 36)?, keep)?;
            changed(app, "removed", id, removed)
        }
        ("plugins:setEnabled", [id, revision, enabled, grants]) => {
            let id = text(id, 128)?;
            let grants = grants
                .as_array()
                .filter(|v| v.len() <= 128)
                .ok_or("插件授权列表无效")?
                .iter()
                .map(|v| text(v, 540).map(str::to_owned))
                .collect::<Result<_>>()?;
            let updated = registry::set_enabled(
                root,
                id,
                text(revision, 36)?,
                enabled.as_bool().ok_or("插件启用状态无效")?,
                grants,
            )?;
            changed(app, "enabled", id, updated)
        }
        ("plugins:openFrame", [id, revision, entry]) => {
            let id = text(id, 128)?;
            let revision = text(revision, 36)?;
            let manifest = registry::enabled_manifest(root, id, revision)?;
            let offline = app
                .state::<crate::storage::Storage>()
                .with_settings_for_backend(|s| s["mode"] == "local")?;
            app.state::<Frames>()
                .issue(&manifest, revision, text(entry, 1024)?, offline)
        }
        ("plugins:closeFrame", [ticket]) => {
            app.state::<Frames>().close(text(ticket, 64)?);
            Ok(Value::Null)
        }
        (
            "plugins:storeGet" | "plugins:storeRemove" | "plugins:storeSet",
            [id, revision, key, rest @ ..],
        ) => {
            let id = text(id, 128)?;
            let key = text(key, 128)?;
            if !registry::enabled_manifest(root, id, text(revision, 36)?)?.allows("storage:own") {
                return Err("插件没有私有存储权限".into());
            }
            match (channel, rest) {
                ("plugins:storeGet", []) => return registry::store_get(root, id, key),
                ("plugins:storeRemove", []) => registry::store_remove(root, id, key)?,
                ("plugins:storeSet", [value]) => registry::store_set(root, id, key, value.clone())?,
                _ => return Err("插件存储参数无效".into()),
            }
            Ok(Value::Null)
        }
        _ => Err("插件操作或参数无效".into()),
    }
}

pub(crate) async fn call(app: &AppHandle, channel: &str, args: &[Value]) -> Result<Value> {
    dispatch(app, channel, args).await.map_err(|error| {
        // 清单错误可能带有第三方文本，仅将可操作的错误原因交给界面。
        let (cn, tw, en) = match error.as_str() {
            "该版本已安装" => ("该插件版本已安装", "該外掛版本已安裝", "This plugin version is already installed"),
            "插件来源不同，请先卸载原插件" => ("插件来源不同，请先卸载原插件", "外掛來源不同，請先解除安裝原外掛", "Uninstall the existing plugin before switching sources"),
            "本地模式下无法使用插件市场" => ("本地模式下无法使用插件市场", "本機模式下無法使用外掛市集", "The marketplace is unavailable in local mode"),
            "插件包大小不符" | "插件包 SHA-256 校验失败" | "市场包与请求的插件或版本不符" => ("插件包校验失败，已取消安装", "外掛套件驗證失敗，已取消安裝", "Plugin verification failed. Installation cancelled"),
            "插件入口文件不存在" => ("插件入口文件不存在", "找不到外掛入口檔案", "Plugin entry file not found"),
            "插件版本或授权已改变，请重新确认" => ("插件版本或权限已改变，请重新确认", "外掛版本或權限已變更，請重新確認", "Plugin version or permissions changed. Review them again"),
            _ if error.starts_with("插件注册表") || channel == "plugins:list" => ("无法读取插件注册表，请检查应用数据目录", "無法讀取外掛登錄檔，請檢查應用程式資料目錄", "Cannot read the plugin registry. Check the app data directory"),
            _ if channel == "plugins:installFile" => ("无法安装插件，请检查文件、清单及目录权限（最大 20 MiB）", "無法安裝外掛，請檢查檔案、清單及目錄權限（上限 20 MiB）", "Cannot install plugin. Check the file, manifest and directory permissions (20 MiB maximum)"),
            _ if channel.starts_with("plugins:market") || channel == "plugins:installMarket" => ("插件市场请求失败，请检查网络或稍后重试", "外掛市集請求失敗，請檢查網路或稍後重試", "Marketplace request failed. Check the connection or try again later"),
            _ => ("插件操作失败，请刷新列表后重试", "外掛操作失敗，請重新整理清單後再試", "Plugin operation failed. Refresh the list and try again"),
        };
        format!("{cn} / {tw} / {en}")
    })
}

async fn dispatch(app: &AppHandle, channel: &str, args: &[Value]) -> Result<Value> {
    if cfg!(mobile) {
        return Err("插件仅适用于桌面版".into());
    }
    if !channel.starts_with("plugins:market") && channel != "plugins:installMarket" {
        let (channel, args) = (channel.to_owned(), args.to_vec());
        return worker(app, move |app, root| local(app, root, &channel, &args)).await;
    }
    let settings = app
        .state::<crate::storage::Storage>()
        .with_settings_for_backend(|s| json!({"mode":s["mode"]}))?;
    if settings["mode"] == "local" {
        return Err("本地模式下无法使用插件市场".into());
    }
    match (channel, args) {
        ("plugins:marketList", [query, page]) => {
            let query = if query.is_null() || query == "" {
                ""
            } else {
                text(query, 512)?
            };
            let page = if page.is_null() {
                1
            } else {
                page.as_u64()
                    .filter(|p| (1..=10000).contains(p))
                    .ok_or("页码无效")?
            };
            market::list(&settings, query, page as u32).await
        }
        ("plugins:marketDetail", [id]) => market::detail(&settings, text(id, 128)?).await,
        ("plugins:marketUpdates", []) => {
            let installed = worker(app, |_, root| registry::list(root)).await?;
            market::updates(&settings, installed).await
        }
        ("plugins:installMarket", [id, version]) => {
            let id = text(id, 128)?.to_owned();
            let version = if version.is_null() {
                ""
            } else {
                text(version, 64)?
            };
            let (version, bytes) = market::download(&settings, &id, version).await?;
            worker(app, move |app, root| {
                let record =
                    registry::install(root, std::io::Cursor::new(bytes), Some((&id, &version)))?;
                changed(app, "installed", &id, record)
            })
            .await
        }
        _ => Err("插件市场参数无效".into()),
    }
}
