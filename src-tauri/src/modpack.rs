//! 整合包受控下载、探测、清单、导出与单任务导入。
//! 探测和清单只读；导出源也只读，输出由 owned worker 无覆盖发布。

use serde_json::{json, Value};
use std::{io::Read, path::Path};
use tauri::AppHandle;

mod access;
mod inventory;
mod parser;
mod export;
mod output;
mod download;
mod download_store;
mod network;
mod isolation;
mod plan;
mod install_stage;
mod materialize;
mod import_source;
mod remote;
mod import;

pub(crate) use isolation::Snapshot as InstanceIsolation;

pub(crate) fn instance_isolation(root: &Path, id: &str, settings: &Value) -> Result<InstanceIsolation> {
    isolation::read(root, id, settings)
}

pub(crate) fn instance_isolated(root: &Path, id: &str, settings: &Value) -> Result<bool> {
    Ok(instance_isolation(root, id, settings)?.isolated)
}

pub(crate) fn cancel_for_window() { download::cancel_for_window(); export::cancel_for_window(); import::cancel_for_window(); }
pub(crate) fn cancel_download(task_id:Option<&str>)->std::result::Result<(),String> { let download_result=download::cancel_download(task_id); let export_result=export::cancel_download(task_id); let import_result=import::cancel_download(task_id); download_result?; export_result?; import_result }
pub(crate) fn relaunch_ready() -> std::result::Result<(), String> {
    download::relaunch_ready()?;
    export::relaunch_ready()?;
    import::relaunch_ready()
}

type Result<T> = std::result::Result<T, String>;

fn one_string(args: &[Value]) -> Result<&str> {
    if args.len() != 1 { return Err("整合包操作需要一个参数".into()); }
    args[0].as_str().filter(|value| !value.is_empty() && value.len() <= 32768 && !value.chars().any(char::is_control))
        .ok_or_else(|| "整合包参数必须是有效文本".into())
}

fn download_arguments<'a>(args: &'a [Value], settings: &Value) -> Result<(&'a str, &'a str)> {
    // 模式守卫必须先于任务登记、缓存目录创建、DNS 和 HTTP 请求。
    if settings.get("mode").and_then(Value::as_str) == Some("local") {
        return Err("本地模式禁止联网下载整合包；未创建下载任务".into());
    }
    if args.len()!=2 { return Err("整合包下载需要地址和文件名两个参数".into()); }
    Ok((one_string(&args[..1])?, one_string(&args[1..])?))
}

fn import_arguments(args: &[Value]) -> Result<(&str, Option<&str>, Option<PackOrigin>)> {
    if args.is_empty() || args.len() > 4 { return Err("整合包导入需要来源以及可选的实例名、目录标识与来源信息".into()); }
    let source = one_string(&args[..1])?;
    let custom = match args.get(1) {
        None | Some(Value::Null) => None,
        Some(Value::String(value)) if value.len() <= 32768 && !value.chars().any(char::is_control) => Some(value.as_str()),
        _ => return Err("整合包实例名必须是有效文本".into()),
    };
    if args.get(2).is_some_and(|value| !value.is_null() && !value.is_string()) { return Err("版本目录标识必须是字符串".into()); }
    Ok((source, custom, parse_origin(args.get(3))?))
}

fn import_url_arguments(args: &[Value]) -> Result<(&str, &str, Option<&str>, Option<PackOrigin>)> {
    if args.len() < 2 || args.len() > 5 { return Err("URL 导入需要地址、文件名以及可选的实例名、目录标识与来源信息".into()); }
    let url = one_string(&args[..1])?;
    let (filename, custom, origin) = import_arguments(&args[1..])?;
    Ok((url, filename, custom, origin))
}

/// 资源下载安装整合包时记录的项目与版本来源；仅接受这四个键。
#[derive(Clone, Debug, PartialEq, Eq)]
struct PackOrigin { source: String, slug: String, version_id: String, version_number: String }
impl PackOrigin {
    fn to_json(&self) -> Value {
        json!({"source":self.source,"slug":self.slug,"versionId":self.version_id,"versionNumber":self.version_number})
    }
}
fn valid_origin(value: &Value) -> Option<PackOrigin> {
    let object = value.as_object()?;
    if object.len() != 4 { return None; }
    let field = |key: &str| object.get(key).and_then(Value::as_str)
        .filter(|text| !text.is_empty() && text.len() <= 240 && !text.chars().any(char::is_control))
        .map(str::to_owned);
    let source = field("source")?;
    if !matches!(source.as_str(), "modrinth" | "curseforge") { return None; }
    let slug = field("slug")?;
    let version_id = field("versionId")?;
    let version_number = field("versionNumber")?;
    if access::leaf(&slug).is_err() || access::leaf(&version_id).is_err() { return None; }
    Some(PackOrigin { source, slug, version_id, version_number })
}
fn parse_origin(value: Option<&Value>) -> Result<Option<PackOrigin>> {
    match value {
        None | Some(Value::Null) => Ok(None),
        Some(value) => valid_origin(value).map(Some).ok_or_else(|| "整合包来源字段无效".to_string()),
    }
}

const PACK_MARKER_CAP: u64 = 64 * 1024;
/// 只读实例标记中的来源；缺失、损坏或字段非法都当作「无来源」，让界面静默不显示更新。
fn instance_pack(root: &Path, id: &str) -> Result<Value> {
    access::leaf(id)?;
    let root = access::Directory::open(root)?;
    let Some(versions) = root.child("versions")? else { return Ok(Value::Null) };
    let versions = root.directory(versions)?;
    let Some(node) = versions.child(id)? else { return Ok(Value::Null) };
    if !node.meta.is_dir() { return Ok(Value::Null); }
    let version = versions.directory(node)?;
    let Some(marker) = version.child("instance.json")? else { return Ok(Value::Null) };
    if !marker.meta.is_file() { return Ok(Value::Null); }
    let source = version.source("instance.json")?;
    if source.len() > PACK_MARKER_CAP { return Ok(Value::Null); }
    let mut opened = source.open()?;
    let mut bytes = Vec::new();
    (&mut opened.file).take(PACK_MARKER_CAP + 1).read_to_end(&mut bytes).map_err(|_| "无法读取实例来源标记")?;
    opened.verify()?;
    if bytes.len() as u64 != source.len() { return Ok(Value::Null); }
    let Ok(value) = serde_json::from_slice::<Value>(&bytes) else { return Ok(Value::Null) };
    Ok(value.get("pack").and_then(valid_origin).map(|origin| origin.to_json()).unwrap_or(Value::Null))
}

pub(crate) async fn call(app: &AppHandle, channel: &str, args: &[Value], settings: &Value, game_dir: &Path) -> Result<Option<Value>> {
    match channel {
        "modpack:import" => {
            let (source, custom, origin) = import_arguments(args)?;
            import::start(app, game_dir, source, custom, settings, origin.map(|origin| origin.to_json())).await.map(Some)
        }
        "modpack:importFromUrl" => {
            let (url, filename, custom, origin) = import_url_arguments(args)?;
            import::start_from_url(app, game_dir, url, filename, custom, settings, origin.map(|origin| origin.to_json())).await.map(Some)
        }
        "modpack:source" => {
            if args.is_empty() || args.len() > 2 { return Err("整合包来源查询参数数量不符".into()); }
            let id = one_string(&args[..1])?;
            if args.get(1).is_some_and(|value| !value.is_null() && !value.is_string()) { return Err("版本目录标识必须是字符串".into()); }
            instance_pack(game_dir, id).map(Some)
        }
        "modpack:download" => {
            let (url, filename)=download_arguments(args,settings)?;
            download::start(app,url,filename).await.map(Some)
        }
        "modpack:export" => {
            if args.len()!=2 { return Err("整合包导出需要实例名和完整选项两个参数".into()); }
            let id=one_string(&args[..1])?;
            let options=export::Options::parse(&args[1])?;
            export::start(app,game_dir,id,options,settings).await.map(Some)
        }
        "modpack:probe" => {
            let path = one_string(args)?.to_owned();
            if let Some(value)=download::probe(&path).await? { return Ok(Some(value)); }
            let app = app.clone();
            tokio::task::spawn_blocking(move || {
                let path = Path::new(&path);
                crate::desktop::require_picked_file(&app, path)?;
                let mut opened = access::OpenedFile::open(path)?;
                // 授权检查与实际打开之间可能被换绑，持有句柄必须仍是获准文件。
                crate::desktop::require_picked_file(&app, path)?;
                opened.verify()?;
                let result = parser::probe(&mut opened.file, path)?;
                opened.verify()?;
                crate::desktop::require_picked_file(&app, path)?;
                Ok(Some(result))
            }).await.map_err(|_| "整合包探测后台任务异常".to_owned())?
        }
        "modpack:exportInventory" => {
            let id = one_string(args)?.to_owned();
            let root = game_dir.to_path_buf();
            let settings = settings.clone();
            tokio::task::spawn_blocking(move || inventory::collect(&root, &id, &settings).map(Some))
                .await.map_err(|_| "整合包清单后台任务异常".to_owned())?
        }
        _ => Ok(None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn local_download_is_rejected_before_url_validation_or_task_registration() {
        let args=vec![json!("https://fixture.invalid/archive.zip"),json!("archive.zip")];
        let error=download_arguments(&args,&json!({"mode":"local"})).unwrap_err();
        assert!(error.contains("本地模式"));
        assert!(download_arguments(&[],&json!({"mode":"local"})).unwrap_err().contains("本地模式"));
        assert_eq!(download_arguments(&args,&json!({"mode":"normal"})).unwrap(),("https://fixture.invalid/archive.zip","archive.zip"));
        assert!(download_arguments(&args,&json!({"mode":"minimal","metadataOnlyMods":true})).is_ok());
        for args in [vec![],vec![json!("url")],vec![json!("url"),Value::Null],vec![json!("url"),json!("")],vec![json!("url"),json!("a"),json!("extra")]] {
            assert!(download_arguments(&args,&json!({"mode":"normal"})).is_err());
        }
    }
    #[test]
    fn import_preserves_optional_name_and_directory_positions_without_coercion() {
        assert_eq!(import_arguments(&[json!("source.zip")]).unwrap(), ("source.zip", None, None));
        assert_eq!(import_arguments(&[json!("source.zip"), Value::Null, json!("default")]).unwrap(), ("source.zip", None, None));
        assert_eq!(import_arguments(&[json!("source.zip"), json!(" 名称 "), json!("other")]).unwrap(), ("source.zip", Some(" 名称 "), None));
        assert_eq!(import_arguments(&[json!("source.zip"), json!("")]).unwrap(), ("source.zip", Some(""), None));
        for args in [vec![], vec![Value::Null], vec![json!("source.zip"), json!(false)], vec![json!("source.zip"), json!("bad\nname")], vec![json!("source.zip"), Value::Null, json!(1)], vec![json!("source.zip"), Value::Null, Value::Null, json!("extra")], vec![json!("source.zip"), Value::Null, Value::Null, Value::Null, json!("extra")]] {
            assert!(import_arguments(&args).is_err());
        }
    }

    fn origin_args() -> Value {
        json!({"source":"modrinth","slug":"fixture-pack","versionId":"abc123","versionNumber":"1.2.3"})
    }
    #[test]
    fn pack_origin_accepts_only_whitelisted_source_fields() {
        let (_, _, origin) = import_arguments(&[json!("source.zip"), Value::Null, json!("other"), origin_args()]).unwrap();
        let origin = origin.unwrap();
        assert_eq!(origin.source, "modrinth");
        assert_eq!(origin.version_id, "abc123");
        assert_eq!(origin.to_json(), origin_args());
        // CurseForge 来源同样合法。
        assert!(parse_origin(Some(&json!({"source":"curseforge","slug":"pack","versionId":"34","versionNumber":"Fixture 1"}))).unwrap().is_some());
        for bad in [
            json!({"source":"modrinth","slug":"pack","versionId":"1"}),
            json!({"source":"github","slug":"pack","versionId":"1","versionNumber":"1"}),
            json!({"source":"modrinth","slug":"../escape","versionId":"1","versionNumber":"1"}),
            json!({"source":"modrinth","slug":"pack","versionId":"1","versionNumber":"1","extra":true}),
            json!({"source":"modrinth","slug":"","versionId":"1","versionNumber":"1"}),
            json!({"source":"modrinth","slug":"pack","versionId":"1","versionNumber":"1\n2"}),
            json!("modrinth"),
        ] { assert!(parse_origin(Some(&bad)).is_err(), "{bad}"); }
        assert!(parse_origin(None).unwrap().is_none());
        assert!(parse_origin(Some(&Value::Null)).unwrap().is_none());
    }

    #[test]
    fn url_import_preserves_filename_name_and_directory_without_coercion() {
        let url = "https://fixture.invalid/source.mrpack";
        assert_eq!(import_url_arguments(&[json!(url), json!("source.mrpack")]).unwrap(), (url, "source.mrpack", None, None));
        assert_eq!(import_url_arguments(&[json!(url), json!("source.mrpack"), Value::Null, json!("other")]).unwrap(), (url, "source.mrpack", None, None));
        assert_eq!(import_url_arguments(&[json!(url), json!("source.mrpack"), json!("自定义"), json!("default")]).unwrap(), (url, "source.mrpack", Some("自定义"), None));
        let (_, _, _, origin) = import_url_arguments(&[json!(url), json!("source.mrpack"), Value::Null, json!("default"), origin_args()]).unwrap();
        assert_eq!(origin.unwrap().slug, "fixture-pack");
        for args in [vec![], vec![json!(url)], vec![json!(url), Value::Null], vec![json!(url), json!("source.mrpack"), json!(false)], vec![json!(url), json!("source.mrpack"), Value::Null, json!(5)], vec![json!(url), json!("source.mrpack"), Value::Null, Value::Null, json!("extra")], vec![json!(url), json!("source.mrpack"), Value::Null, Value::Null, Value::Null, json!("extra")]] {
            assert!(import_url_arguments(&args).is_err());
        }
    }

    #[test]
    fn instance_pack_reads_only_valid_source_marker() {
        struct Temp(std::path::PathBuf);
        impl Drop for Temp { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); } }
        let fixture = Temp(std::env::temp_dir().join(format!("hcmcl-pack-source-{}", uuid::Uuid::new_v4())));
        let version = fixture.0.join("versions/demo");
        std::fs::create_dir_all(&version).unwrap();
        let write = |value: Value| std::fs::write(version.join("instance.json"), serde_json::to_vec(&value).unwrap()).unwrap();
        write(json!({"isolation":true}));
        assert_eq!(instance_pack(&fixture.0, "demo").unwrap(), Value::Null);
        write(json!({"isolation":true,"pack":origin_args()}));
        assert_eq!(instance_pack(&fixture.0, "demo").unwrap(), origin_args());
        write(json!({"isolation":true,"pack":{"source":"github","slug":"x","versionId":"1","versionNumber":"1"}}));
        assert_eq!(instance_pack(&fixture.0, "demo").unwrap(), Value::Null);
        assert_eq!(instance_pack(&fixture.0, "missing").unwrap(), Value::Null);
        assert!(instance_pack(&fixture.0, "../escape").is_err());
    }

    #[test]
    fn original_single_argument_contract_is_strict() {
        assert_eq!(one_string(&[json!("fixture.zip")]).unwrap(), "fixture.zip");
        for args in [vec![], vec![Value::Null], vec![json!("")], vec![json!(1)], vec![json!("x"), json!("y")], vec![json!("x\ny")]] {
            assert!(one_string(&args).is_err());
        }
    }
}
