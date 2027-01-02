//! 整合包远程成员：先绑定完整计划，再通过有界私有暂存写入未发布实例。
//! 调用者必须在整个 apply 期间持有实例 Stage；本模块不发布实例，也不输出下载路径。
use super::{access::leaf, download_store, install_stage, network, plan::{mod_jar_key, ArchivePhase, DeclaredHash, EnvironmentStatus, FullPackPlan, RemoteFile, SourceFormat}, Result};
use crate::{catalog::{self, BoundDownload, CommunitySource, PackBoundMetadata}, downloads::{concurrency, Cancel, SMALL_MEMBER_LIMIT}};
use futures_util::stream::{FuturesOrdered, FuturesUnordered, StreamExt};
use serde_json::Value;
use sha1::Sha1;
use sha2::{Digest, Sha256, Sha512};
use std::{collections::{BTreeMap, BTreeSet}, fs::File, io::{Cursor, Read, Seek, SeekFrom}, path::Path, sync::{Arc, Mutex}, time::{Duration,Instant}};
use tokio::io::AsyncWriteExt;

const MAX_FILE: u64 = 256 * 1024 * 1024;
const MAX_TOTAL: u64 = 2 * 1024 * 1024 * 1024;
const MAX_FILES: usize = 50_000;
const MAX_LOOKUPS: usize = 4;
const MAX_TRANSFERS: usize = 8;
type Holder = Arc<Mutex<Option<install_stage::Stage>>>;
type Progress = Arc<dyn Fn(u64,Option<u64>)+Send+Sync>;
type BatchProgress = Arc<dyn Fn(usize,u64,u64,u64)+Send+Sync>;

#[derive(Clone)]
enum Transport { Official(BoundDownload, CommunitySource), Mirrors(Vec<String>) }
#[derive(Clone)]
pub(super) struct Prepared {
    target: String,
    size: Option<u64>,
    hashes: Vec<DeclaredHash>,
    transport: Transport,
}
impl Prepared {
    fn small(&self) -> bool { self.size.is_some_and(|size| (1..=SMALL_MEMBER_LIMIT).contains(&size)) }
}

fn checked_path(path: &str, target_id: &str) -> Result<String> {
    if path.is_empty() || path.len() > 4096 || path.split('/').count() > 64 { return Err("整合包远程目标路径超过限制".into()); }
    let parts = path.split('/').collect::<Vec<_>>();
    for part in &parts { leaf(part)?; }
    let first = parts[0].to_ascii_lowercase();
    if first == "natives" || parts.iter().any(|part| part.eq_ignore_ascii_case(".hcmcl-modpack-stage-owner") || part.to_ascii_lowercase().starts_with(".hcmcl-modpack-write-"))
        || parts.len() == 1 && (parts[0].eq_ignore_ascii_case("instance.json") || parts[0].eq_ignore_ascii_case(&format!("{target_id}.json"))) {
        return Err("远程成员不能写入宿主保留路径".into());
    }
    Ok(path.to_owned())
}
fn checked_hashes(values: &[DeclaredHash]) -> Result<Vec<DeclaredHash>> {
    let mut hashes = BTreeMap::new();
    for value in values {
        let len = match value.algorithm.as_str() { "sha1" => 40, "sha256" => 64, "sha512" => 128, "md5" => 32, _ => return Err("整合包声明未知摘要算法".into()) };
        if value.value.len() != len || !value.value.bytes().all(|byte| byte.is_ascii_hexdigit()) { return Err("整合包成员摘要格式无效".into()); }
        let normalized = value.value.to_ascii_lowercase();
        if hashes.insert(value.algorithm.clone(), normalized.clone()).is_some_and(|old| old != normalized) { return Err("整合包成员同一摘要算法存在冲突".into()); }
    }
    Ok(hashes.into_iter().map(|(algorithm,value)| DeclaredHash { algorithm,value }).collect())
}
fn with_official_hashes(file: &RemoteFile, meta: &PackBoundMetadata) -> Result<Vec<DeclaredHash>> {
    if file.size.is_some_and(|size| size != meta.size) { return Err("整合包大小与官方成员元数据不一致".into()); }
    let mut all = file.hashes.clone();
    for (algorithm,value) in [("sha1",&meta.sha1),("sha512",&meta.sha512)] { if let Some(value)=value { all.push(DeclaredHash { algorithm:algorithm.into(),value:value.clone() }); } }
    checked_hashes(&all)
}
fn curse_target(file: &RemoteFile, meta: &PackBoundMetadata, target: &str) -> Result<String> {
    let folder = match meta.kind { "mod" => "mods", "resourcepack" => "resourcepacks", "shader" => "shaderpacks", _ => return Err("整合包不支持该官方成员类型".into()) };
    leaf(&meta.filename)?;
    let path = file.path.as_deref().or(file.filename.as_deref());
    let path = match path {
        Some(path) if path.contains('/') => path.to_owned(),
        Some(name) => { if name != meta.filename { return Err("整合包声明文件名与官方不一致".into()); } format!("{folder}/{name}") },
        None => format!("{folder}/{}",meta.filename),
    };
    if path.split('/').next() != Some(folder) || path.rsplit('/').next() != Some(meta.filename.as_str()) { return Err("官方成员类型、文件名与目标目录不一致".into()); }
    checked_path(&path,target)
}
fn member_urls(file: &RemoteFile, path: &str) -> Result<Vec<String>> {
    let mut values = file.urls.clone();
    if values.is_empty() {
        if let Some(base)=&file.file_api_template {
            // MCBBS 的固定 fileApi/overrides/path 协议；不执行模板或脚本。
            if base.contains('{') || base.contains('}') { return Err("fileApi 不支持动态模板".into()); }
            network::validate_url(base)?;
            let mut url=reqwest::Url::parse(base).map_err(|_| "fileApi 地址无效")?;
            if url.query().is_some() { return Err("fileApi 基址不能带查询参数".into()); }
            { let mut segments=url.path_segments_mut().map_err(|_| "fileApi 基址无效")?; segments.pop_if_empty().push("overrides"); for part in path.split('/') { segments.push(part); } }
            values.push(url.to_string());
        }
    }
    if values.len()>32 { return Err("整合包成员备用地址超过限制".into()); }
    for value in &values { network::validate_url(value)?; }
    Ok(values)
}

fn reserve_path(nodes: &mut BTreeMap<String,(String,bool)>, path: &str) -> Result<()> {
    let parts=path.split('/').collect::<Vec<_>>();
    for index in 0..parts.len() {
        let current=parts[..=index].join("/"); let directory=index+1<parts.len(); let key=current.to_lowercase();
        if let Some((prior,is_dir))=nodes.get(&key) {
            if prior!=&current || *is_dir!=directory || !directory { return Err("整合包远程目标有父目录大小写别名或文件目录冲突".into()); }
        } else { nodes.insert(key,(current,directory)); }
    }
    Ok(())
}

/// 同目标的包内 JAR 最终会覆盖下载结果，直接交给后续覆盖阶段提取。
/// 保留原计划供授权复核和 MCBBS 本地摘要校验，只为仍需下载的成员绑定来源。
pub(super) async fn prepare(plan: &FullPackPlan, settings: &Value, cancel: Arc<Cancel>) -> Result<Vec<Prepared>> {
    if plan.remote_files.len()>MAX_FILES { return Err("整合包远程成员数量超过限制".into()); }
    let mut local_jars = BTreeSet::new();
    for member in &plan.members {
        cancel.check()?;
        if matches!(member.phase, ArchivePhase::Overrides | ArchivePhase::ClientOverrides) {
            if let Some(key) = member.target_path.as_deref().and_then(mod_jar_key) {
                local_jars.insert(key);
            }
        }
    }
    // 官方元数据只读查询允许重叠；按清单次序核算配额和路径冲突，全部通过后才开始下载。
    let width = concurrency(settings)?.min(MAX_LOOKUPS);
    let mut prepared=Vec::new(); let mut paths=BTreeSet::new(); let mut nodes=BTreeMap::new(); let mut total=0u64;
    let mut files = plan.remote_files.iter();
    let mut lookups = FuturesOrdered::new();
    loop {
        cancel.check()?;
        while lookups.len() < width {
            let Some(file) = files.next() else { break; };
            lookups.push_back(prepare_member(file,plan,settings,&cancel,&local_jars));
        }
        let item = tokio::select! {
            biased;
            _ = cancel.cancelled() => return Err("下载已取消".into()),
            item = lookups.next() => item,
        };
        let Some(result) = item else { break; };
        let Some(member) = result? else { continue; };
        total=total.checked_add(member.size.unwrap_or(MAX_FILE)).ok_or("整合包远程预算溢出")?;
        if total>MAX_TOTAL { return Err("整合包远程成员预留容量超过 2 GiB".into()); }
        if !paths.insert(member.target.to_lowercase()) { return Err("整合包远程成员目标重复或大小写冲突".into()); }
        reserve_path(&mut nodes,&member.target)?;
        prepared.push(member);
    }
    cancel.check()?; Ok(prepared)
}

async fn prepare_member(
    file: &RemoteFile, plan: &FullPackPlan, settings: &Value, cancel: &Cancel, local_jars: &BTreeSet<String>,
) -> Result<Option<Prepared>> {
    cancel.check()?;
    if file.environment.client == EnvironmentStatus::Unsupported { return Ok(None); }
    if settings.get("mode").and_then(Value::as_str) == Some("local") || settings.get("metadataOnlyMods").and_then(Value::as_bool) == Some(true) {
        return Err("当前模式禁止下载整合包成员".into());
    }
    let covered = |path: &str| mod_jar_key(path).is_some_and(|key| local_jars.contains(&key));
    let source = CommunitySource::from_settings(settings);
    let curse = file.curse_project_id.is_some() || file.curse_file_id.is_some() || plan.format == SourceFormat::CurseForge
        || file.file_type.as_deref().is_some_and(|kind| kind.eq_ignore_ascii_case("curse"));
    let (target, size, hashes, transport) = if curse {
        let project = file.curse_project_id.ok_or("CurseForge 成员缺少项目 ID")?;
        let id = file.curse_file_id.ok_or("CurseForge 成员缺少文件 ID")?;
        // 清单明确给出完整目标时无需联网；只有 ID 或裸文件名时由官方类别确定目录。
        if let Some(path) = file.path.as_deref().or(file.filename.as_deref()).filter(|path| covered(path)) {
            catalog::pack_curseforge_ids(project, id)?;
            checked_path(path, &plan.target_id)?;
            return Ok(None);
        }
        let bound = catalog::prepare_pack_curseforge(project, id, settings).await?;
        cancel.check()?;
        let meta = catalog::pack_bound_metadata(&bound);
        let target = curse_target(file, &meta, &plan.target_id)?;
        if covered(&target) { return Ok(None); }
        (target, Some(meta.size), with_official_hashes(file, &meta)?, Transport::Official(bound, source))
    } else {
        let path = file.path.as_deref().ok_or("整合包远程成员缺少路径")?;
        let target = checked_path(path, &plan.target_id)?;
        if covered(&target) { return Ok(None); }
        let mut hashes = checked_hashes(&file.hashes)?;
        let mut urls = member_urls(file, path)?;
        if urls.is_empty() {
            // 没有远程地址的 MCBBS addon 只能由清单中同名本地覆盖成员提供。
            if plan.format == SourceFormat::Mcbbs && plan.members.iter().any(|member| {
                member.target_path.as_deref() == Some(path) && matches!(member.phase, ArchivePhase::Overrides | ArchivePhase::ClientOverrides)
            }) { return Ok(None); }
            return Err("整合包成员没有可用下载地址或本地覆盖文件".into());
        }
        if !hashes.iter().any(|hash| matches!(hash.algorithm.as_str(), "sha1" | "sha256" | "sha512")) {
            return Err("远程成员缺少可校验摘要".into());
        }
        // 官方元数据约束下载内容；清单里的其它地址也必须满足相同约束，安装名始终取 path。
        if plan.format == SourceFormat::Modrinth {
            let sha1 = hashes.iter().find(|hash| hash.algorithm == "sha1").map(|hash| hash.value.as_str());
            let sha512 = hashes.iter().find(|hash| hash.algorithm == "sha512").map(|hash| hash.value.as_str());
            let size = file.size.filter(|_| sha1.is_some() || sha512.is_some()).ok_or("Modrinth 成员必须声明大小和 SHA-1 或 SHA-512")?;
            for (index, url) in urls.iter().enumerate() {
                let parsed = reqwest::Url::parse(url).map_err(|_| "Modrinth 成员地址无效")?;
                if !matches!(parsed.host_str(), Some("cdn.modrinth.com" | "api.modrinth.com")) { continue; }
                let filename = path.rsplit('/').next().ok_or("Modrinth 成员文件名无效")?;
                let bound = catalog::prepare_pack_modrinth(url, filename, size, sha1, sha512, settings).await
                    .map_err(|error| format!("{filename}：{error}"))?;
                cancel.check()?;
                hashes = with_official_hashes(file, &catalog::pack_bound_metadata(&bound))?;
                // 保持原先的官方首选，其余声明地址按原顺序兜底。全部走整合包的逐跳公网检查。
                urls[..=index].rotate_right(1);
                break;
            }
        }
        (target, file.size, hashes, Transport::Mirrors(source.candidates(&urls)))
    };
    if size.is_some_and(|size| size == 0 || size > MAX_FILE) { return Err("整合包成员大小超过 256 MiB 或为零".into()); }
    Ok(Some(Prepared { target, size, hashes, transport }))
}

fn verify_payload(file: &mut (impl Read + Seek), prepared: &Prepared, bytes: u64, cancel: &Cancel) -> Result<()> {
    if bytes==0 || bytes>MAX_FILE || prepared.size.is_some_and(|size| size!=bytes) { return Err("整合包成员实际大小不匹配".into()); }
    file.seek(SeekFrom::Start(0)).map_err(|_| "无法定位成员暂存")?;
    let required = |name: &str| prepared.hashes.iter().any(|h| h.algorithm == name);
    let mut h1 = required("sha1").then(Sha1::new);
    let mut h256 = required("sha256").then(Sha256::new);
    let mut h512 = required("sha512").then(Sha512::new);
    let mut md5 = required("md5").then(md5::Context::new);
    let mut count = 0u64;
    let mut buffer = [0u8;64*1024];
    loop {
        cancel.check()?;
        let n = file.read(&mut buffer).map_err(|_| "读取成员暂存失败")?;
        if n==0 { break; }
        count = count.checked_add(n as u64).filter(|value| *value<=bytes).ok_or("成员暂存在校验期间增大")?;
        if let Some(h) = &mut h1 { h.update(&buffer[..n]); }
        if let Some(h) = &mut h256 { h.update(&buffer[..n]); }
        if let Some(h) = &mut h512 { h.update(&buffer[..n]); }
        if let Some(h) = &mut md5 { h.consume(&buffer[..n]); }
    }
    if count!=bytes { return Err("成员暂存大小改变".into()); }
    for hash in &prepared.hashes {
        let actual = match hash.algorithm.as_str() {
            "sha1" => h1.take().map(|h| format!("{:x}",h.finalize())),
            "sha256" => h256.take().map(|h| format!("{:x}",h.finalize())),
            "sha512" => h512.take().map(|h| format!("{:x}",h.finalize())),
            "md5" => md5.take().map(|h| format!("{:x}",h.compute())),
            _ => None,
        };
        if actual.as_ref()!=Some(&hash.value) { return Err(format!("整合包成员 {} 校验失败",hash.algorithm)); }
    }
    file.seek(SeekFrom::Start(0)).map_err(|_| "无法重新定位成员暂存")?; cancel.check()
}

// 重试时以该成员的新读数替换旧读数。只有校验、写入和清理均完成才增加完成计数。
struct Totals {
    members: Vec<u64>,
    received: u64,
    total: u64,
    done: usize,
    last: Option<(Instant,u64)>,
    report: BatchProgress,
}
impl Totals {
    fn update(&mut self, index: usize, bytes: Option<u64>) {
        if let Some(bytes) = bytes {
            self.received = self.received - self.members[index] + bytes;
            self.members[index] = bytes;
        } else {
            self.done += 1;
        }
        let finished = self.done == self.members.len();
        let now = Instant::now();
        let speed = if let Some((previous,bytes)) = self.last {
            let elapsed = now.duration_since(previous);
            if !finished && elapsed < Duration::from_millis(100) { return; }
            // 重试会回退当前字节数；短于采样窗口的结束通知不外推瞬时速度。
            if elapsed < Duration::from_millis(100) { 0 } else {
                (self.received.saturating_sub(bytes) as f64 / elapsed.as_secs_f64()) as u64
            }
        } else { 0 };
        self.last = Some((now,self.received));
        let total = if finished { self.received } else { self.total };
        (self.report)(self.done,self.received,total,speed);
    }
}

pub(super) struct Session {
    spool: Arc<Mutex<Option<download_store::Stage>>>,
    pool: network::ClientPool,
}
impl Session {
    pub(super) fn new() -> Self { Self { spool:Arc::new(Mutex::new(None)), pool:network::ClientPool::default() } }

    /// 小成员各用独立的有界缓冲；大文件及未知大小的成员共用唯一磁盘暂存，最多一个在途。
    /// 所有实例写入仍在原 Stage 锁内进行。任何失败只停止本批，等在途写入收尾后再返回首个错误。
    pub(super) async fn apply_all(&self, files:&[Prepared], cache:&Path, instance:Holder, settings:&Value, cancel:Arc<Cancel>, report:BatchProgress) -> Result<()> {
        let width = concurrency(settings)?.min(MAX_TRANSFERS);
        let mut serial = (0..files.len()).filter(|&i| width == 1 || !files[i].small());
        let mut small = (0..files.len()).filter(|&i| width > 1 && files[i].small());
        let connections = crate::downloads::download_connections(settings).min(width).max(1);
        let slots = Arc::new(tokio::sync::Semaphore::new(connections));
        let totals = Arc::new(Mutex::new(Totals {
            members: vec![0;files.len()], received:0, done:0, last:None, report,
            total:files.iter().map(|f| f.size).sum::<Option<u64>>().unwrap_or(0),
        }));
        let batch = Arc::new(Cancel::default());
        let mut running = FuturesUnordered::new();
        let mut disk_busy = false;
        let mut failure = None;
        loop {
            while running.len() < width && failure.is_none() && cancel.check().is_ok() && batch.check().is_ok() {
                let next = if disk_busy { small.next() } else { serial.next().or_else(|| small.next()) };
                let Some(index) = next else { break; };
                let file = &files[index];
                disk_busy |= !file.small();
                let state = totals.clone();
                let progress:Progress = Arc::new(move |bytes,_| {
                    if let Ok(mut totals) = state.lock() { totals.update(index,Some(bytes)); }
                });
                let stage = instance.clone(); let token = batch.clone();
                let permits = slots.clone();
                running.push(async move { (index, self.apply(file,cache,stage,token,progress,connections,permits).await) });
            }
            if running.is_empty() { break; }
            let next = tokio::select! {
                biased;
                _ = cancel.cancelled(), if failure.is_none() => {
                    batch.stop();
                    failure = Some("下载已取消".to_owned());
                    continue;
                }
                item = running.next() => item,
            };
            let Some((index,result)) = next else { break; };
            if !files[index].small() { disk_busy = false; }
            match result {
                Ok(()) => if let Ok(mut totals) = totals.lock() { totals.update(index,None); },
                Err(error) => {
                    failure.get_or_insert(error);
                    batch.stop();
                }
            }
        }
        if let Some(error) = failure { return Err(error); }
        cancel.check()?;
        batch.check()
    }
    pub(super) async fn cleanup(&self) -> Result<()> {
        let holder=self.spool.clone(); tokio::task::spawn_blocking(move || {
            let mut guard=holder.lock().map_err(|_| "成员暂存状态不可用")?;
            if let Some(stage)=guard.as_mut() { stage.cleanup()?; } *guard=None; Ok(())
        }).await.map_err(|_| "成员暂存清理后台异常".to_owned())?
    }
    async fn open_writer(&self, cache:&Path) -> Result<File> {
        let holder=self.spool.clone(); let cache=cache.to_path_buf(); tokio::task::spawn_blocking(move || {
            let mut guard=holder.lock().map_err(|_| "成员暂存状态不可用")?;
            if guard.is_some() { return Err("上个成员暂存尚未清理".into()); }
            *guard=Some(download_store::Stage::create(&cache)?);
            guard.as_mut().ok_or("成员暂存未登记")?.take_file()
        }).await.map_err(|_| "成员暂存建立后台异常".to_owned())?
    }
    /// 必须由不被 IPC drop 中断的 owned import worker 调用；取消也等 writer/校验/清理真正结束。
    async fn apply(&self, prepared:&Prepared, cache:&Path, instance:Holder, cancel:Arc<Cancel>, progress:Progress, lanes:usize, slots:Arc<tokio::sync::Semaphore>) -> Result<()> {
        let attempts = match &prepared.transport {
            Transport::Official(..) => 1,
            Transport::Mirrors(urls) => urls.len(),
        };
        let mut first = None;
        let mut last = "成员没有备用下载地址".to_owned();
        for index in 0..attempts {
            cancel.check()?;
            let outcome = if prepared.small() {
                self.small_attempt(prepared,index,instance.clone(),cancel.clone(),progress.clone(),slots.clone()).await?
            } else {
                let outcome = self.attempt(prepared, index, cache, instance.clone(), cancel.clone(), progress.clone(), lanes, slots.clone()).await;
                // 小文件绝不碰共享磁盘暂存。只有持有它的任务能在一次尝试后清理。
                if let Err(cleanup) = self.cleanup().await {
                    return Err(format!("{}；成员缓存清理失败：{cleanup}", outcome.err().unwrap_or_else(|| "成员下载已结束".into())));
                }
                outcome?
            };
            match outcome {
                Ok(()) => return Ok(()),
                Err(error) => {
                    // 无窗口时备用镜像可能需要确认重定向，保留最先失败的原因方便定位。
                    if index == 0 && attempts > 1 { first = Some(error.clone()); }
                    last = error;
                }
            }
        }
        cancel.check()?;
        let name = prepared.target.rsplit('/').next().unwrap_or("整合包成员");
        match first {
            Some(reason) if reason != last => Err(format!("{name}：{reason}\n{last}")),
            _ => Err(format!("{name}：{last}")),
        }
    }

    // 两种暂存共用错误语义：传输或内容不合格可换源（内层）；实例写入失败必须停止（外层）。
    async fn small_attempt(&self, prepared:&Prepared, index:usize, instance:Holder, cancel:Arc<Cancel>, progress:Progress, slots:Arc<tokio::sync::Semaphore>) -> Result<Result<()>> {
        let size = prepared.size.ok_or("整合包成员没有声明大小 / 整合包成員未宣告大小 / Modpack file size is missing")?;
        let bytes = match &prepared.transport {
            Transport::Official(bound,source) => {
                let _slot = network::acquire_slot(&slots,&cancel).await?;
                let reporter = Arc::new(move |bytes,total| progress(bytes,Some(total)));
                catalog::read_small_pack_member(bound,cancel.clone(),reporter,*source).await?
            }
            Transport::Mirrors(urls) => {
                let _slot = network::acquire_slot(&slots,&cancel).await?;
                let mut bytes = Vec::new();
                if let Err(error) = network::download_limited(&urls[index],network::Output::Memory(&mut bytes),cancel.clone(),progress,size,&self.pool).await {
                    return Ok(Err(error));
                }
                bytes
            }
        };
        cancel.check()?;
        let expected = prepared.clone();
        tokio::task::spawn_blocking(move || {
            let received = bytes.len() as u64;
            let mut input = Cursor::new(bytes);
            if let Err(error) = verify_payload(&mut input,&expected,received,&cancel) { return Ok(Err(error)); }
            instance.lock().map_err(|_| "实例暂存状态不可用")?.as_mut().ok_or("实例暂存丢失")?.write(&expected.target,input,size,false,&cancel)?;
            Ok(Ok(()))
        }).await.map_err(|_| "成员校验物化后台异常".to_owned())?
    }

    async fn attempt(&self, prepared:&Prepared, index:usize, cache:&Path, instance:Holder, cancel:Arc<Cancel>, progress:Progress, lanes:usize, slots:Arc<tokio::sync::Semaphore>) -> Result<Result<()>> {
        cancel.check()?;
        let raw=self.open_writer(cache).await?;
        let (bytes,digest)=match &prepared.transport {
            Transport::Official(bound,source)=>{
                let _slot=network::acquire_slot(&slots,&cancel).await?;
                let reporter=Arc::new(move |bytes,total| progress(bytes,Some(total)));
                let count=catalog::write_export_download(bound.clone(),raw,cancel.clone(),reporter,*source).await?;
                (count,None)
            },
            Transport::Mirrors(urls)=>{
                let mut file=tokio::fs::File::from_std(raw);
                let result = match prepared.size {
                    Some(size) => network::download_member(&urls[index], &mut file, cancel.clone(), progress, size, lanes, &self.pool, slots.clone()).await,
                    _ => {
                        let _slot=network::acquire_slot(&slots,&cancel).await?;
                        network::download_limited(&urls[index], network::Output::File(&mut file), cancel.clone(), progress, MAX_FILE, &self.pool).await
                    }
                };
                let flushed=file.flush().await.map_err(|_| "成员暂存刷新失败".to_owned());
                drop(file.into_std().await);
                flushed?;
                match result {
                    Ok((bytes,digest)) => (bytes,Some(digest)),
                    Err(error) => return Ok(Err(error)),
                }
            }
        };
        cancel.check()?;
        if bytes == 0 || prepared.size.is_some_and(|n| n != bytes) { return Ok(Err("整合包成员实际大小不匹配".into())); }
        let holder=self.spool.clone(); let expected=prepared.clone();
        tokio::task::spawn_blocking(move || {
            let mut guard=holder.lock().map_err(|_| "成员暂存状态不可用")?;
            let stage=guard.as_mut().ok_or("成员暂存丢失")?;
            let digest=match digest { Some(value)=>value, None=>stage.payload_sha256(&cancel)? };
            stage.seal(bytes,&digest)?;
            stage.read_archive(&cancel,|file| {
                if let Err(error)=verify_payload(file,&expected,bytes,&cancel) { return Ok(Err(error)); }
                instance.lock().map_err(|_| "实例暂存状态不可用")?.as_mut().ok_or("实例暂存丢失")?.write(&expected.target,file,bytes,false,&cancel)?;
                Ok(Ok(()))
            })
        }).await.map_err(|_| "成员校验物化后台异常".to_owned())?
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs,io::Write,path::PathBuf};
    struct Fixture(PathBuf);
    impl Fixture { fn new()->Self { let path=std::env::temp_dir().join(format!("hcmcl-pack-remote-{}",uuid::Uuid::new_v4()));fs::create_dir(&path).unwrap();Self(fs::canonicalize(path).unwrap()) } }
    impl Drop for Fixture { fn drop(&mut self){let _=fs::remove_dir_all(&self.0);} }
    fn hash(algorithm:&str,value:String)->DeclaredHash { DeclaredHash{algorithm:algorithm.into(),value} }
    fn test_member(port:u16, name:&str, size:Option<u64>, expected:&[u8]) -> Prepared {
        Prepared {
            target:format!("mods/{name}.jar"), size,
            hashes:vec![hash("sha1",format!("{:x}",Sha1::digest(expected)))],
            transport:Transport::Mirrors(vec![format!("http://fixture.invalid:{port}/{name}")]),
        }
    }

    #[test]
    fn batch_progress_replaces_retry_bytes_and_never_underflows_speed() {
        let events = Arc::new(Mutex::new(Vec::new()));
        let captured = events.clone();
        let previous = || Instant::now() - Duration::from_secs(1);
        let mut state = Totals {
            members: vec![0,0], received:0, total:6144, done:0, last:Some((previous(),0)),
            report:Arc::new(move |done,bytes,total,speed| captured.lock().unwrap().push((done,bytes,total,speed))),
        };
        state.update(0,Some(4096));
        state.update(1,Some(2048));
        state.last = Some((previous(),6144));
        state.update(0,Some(0));
        assert_eq!(events.lock().unwrap().last(),Some(&(0,2048,6144,0)));
        state.update(0,Some(4096));
        state.update(1,None);
        state.update(0,None);
        let events = events.lock().unwrap();
        assert!(events[0].3 > 0);
        let &(done,bytes,total,_) = events.last().unwrap();
        assert_eq!((done,bytes,total),(2,6144,6144));
    }

    #[tokio::test]
    async fn mixed_batch_uses_one_spool_and_finishes_with_verified_totals() {
        let fixture = Fixture::new();
        let cancel = Arc::new(Cancel::default());
        let stage = install_stage::Stage::create(&fixture.0,"pack",&cancel).unwrap();
        let holder = Arc::new(Mutex::new(Some(stage)));
        let cache = fixture.0.join("cache");
        let session = Session::new();
        let events = Arc::new(Mutex::new(Vec::new()));
        let captured = events.clone();
        let report: BatchProgress = Arc::new(move |done,bytes,total,_| captured.lock().unwrap().push((done,bytes,total)));
        // 两个未声明长度的成员必须依次使用同一磁盘槽；小成员可同时写入独立缓冲。
        let data = b"verified";
        let large = vec![7;SMALL_MEMBER_LIMIT as usize+1];
        let responses = vec![data.to_vec(),data.to_vec(),data.to_vec(),large.clone()];
        let writer = holder.clone();
        let token = cancel.clone();
        let batch = &session;
        let large_payload = &large;
        let requests = network::tests::with_member_responses(responses, |port| async move {
            let files = [
                test_member(port,"first",None,data),
                test_member(port,"second",None,data),
                test_member(port,"small",Some(data.len() as u64),data),
                test_member(port,"large",Some(large_payload.len() as u64),large_payload),
            ];
            assert!(files[2].small());
            assert!(!files[3].small());
            batch.apply_all(&files,&cache,writer,&serde_json::json!({"maxDownloadConcurrency":2}),token,report).await.unwrap();
        }).await;
        assert_eq!(requests.len(),4);
        assert!(session.spool.lock().unwrap().is_none());
        let total = (data.len()*3+large.len()) as u64;
        assert_eq!(events.lock().unwrap().last(), Some(&(4,total,total)));
        let mut stage = holder.lock().unwrap().take().unwrap();
        assert!(!fixture.0.join("versions/pack").exists());
        stage.finish(&cancel).unwrap();
        let path = stage.publish(&cancel).unwrap();
        for name in ["first","second","small"] {
            assert_eq!(fs::read(path.join(format!("mods/{name}.jar"))).unwrap(),data);
        }
        assert_eq!(fs::read(path.join("mods/large.jar")).unwrap(),large);
    }

    #[tokio::test]
    async fn batch_stops_on_cancel_or_bad_hash_and_drains_the_other_member() {
        use tokio::io::{AsyncBufReadExt, BufReader};
        for user_cancel in [false,true] {
            let fixture = Fixture::new();
            let cancel = Arc::new(Cancel::default());
            let stage = install_stage::Stage::create(&fixture.0,"pack",&cancel).unwrap();
            let holder = Arc::new(Mutex::new(Some(stage)));
            let cache = fixture.0.join("cache");
            let session = Session::new();
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let port = listener.local_addr().unwrap().port();
            let files = [test_member(port,"disk",None,b"ok"),test_member(port,"small",Some(2),b"ok"),test_member(port,"queued",Some(2),b"ok")];
            let settings = serde_json::json!({"maxDownloadConcurrency":2});
            // 等两个真实请求同时在途再回应，保持磁盘成员的连接直到下载器返回。
            let serve = async {
                let mut streams = BTreeMap::new();
                for _ in 0..2 {
                    let (socket,_) = listener.accept().await.unwrap();
                    let mut reader = BufReader::new(socket);
                    let mut first = String::new();
                    reader.read_line(&mut first).await.unwrap();
                    streams.insert(first.split_whitespace().nth(1).unwrap().to_owned(),reader.into_inner());
                }
                assert!(streams.contains_key("/disk"));
                let small = streams.get_mut("/small").unwrap();
                if user_cancel { cancel.stop(); } else {
                    small.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nno").await.unwrap();
                }
                streams
            };
            let work = async {
                let batch = session.apply_all(&files,&cache,holder.clone(),&settings,cancel.clone(),Arc::new(|_,_,_,_|{}));
                let (_,result) = tokio::join!(serve,batch);
                let error = result.unwrap_err();
                assert!(error.contains(if user_cancel { "取消" } else { "sha1 校验失败" }),"{error}");
                assert_eq!(cancel.check().is_err(),user_cancel);
            };
            let resolutions = tokio::time::timeout(Duration::from_secs(10),network::tests::with_member_resolver(port,work)).await.unwrap();
            assert_eq!(resolutions,2,"停止后不能派发排队中的第三个请求");
            assert!(session.spool.lock().unwrap().is_none());
            let mut stage = holder.lock().unwrap().take().unwrap();
            assert!(!stage.path().join("mods/small.jar").exists());
            stage.cleanup().unwrap();
            assert!(!fixture.0.join("versions/pack").exists());
        }
    }

    #[tokio::test]
    async fn failed_candidates_keep_filename_and_first_and_last_errors() {
        let bodies = vec![b"x".to_vec(), b"no".to_vec()];
        let requests = network::tests::with_member_responses(bodies, |port| async move {
            let fixture = Fixture::new();
            let cancel = Arc::new(Cancel::default());
            let stage = install_stage::Stage::create(&fixture.0,"pack",&cancel).unwrap();
            let holder = Arc::new(Mutex::new(Some(stage)));
            let mut member = test_member(port,"示例",Some(2),b"ok");
            member.transport = Transport::Mirrors(["short", "wrong"].map(|path| format!("http://fixture.invalid:{port}/{path}")).into());
            let session = Session::new();
            let error = session.apply_all(&[member],&fixture.0.join("cache"),holder.clone(),&serde_json::json!({}),cancel,Arc::new(|_,_,_,_|{})).await.unwrap_err();
            assert!(error.starts_with("示例.jar："),"{error}");
            let (first,last) = error.split_once('\n').expect("首个和末个来源错误都应保留");
            assert!(first.contains("大小"),"{first}");
            assert!(last.contains("sha1"),"{last}");
            let mut stage = holder.lock().unwrap().take().unwrap();
            assert!(!stage.path().join("mods/示例.jar").exists());
            stage.cleanup().unwrap();
        }).await;
        assert_eq!(requests.len(),2);
    }

    #[tokio::test]
    async fn renamed_member_retries_short_and_corrupt_sources_before_writing() {
        let payload = b"verified";
        let bodies = vec![b"cut".to_vec(), b"corrupt!".to_vec(), payload.to_vec()];
        let requests = network::tests::with_member_responses(bodies, |port| async move {
            let fixture = Fixture::new();
            let cancel = Arc::new(Cancel::default());
            let stage = install_stage::Stage::create(&fixture.0,"pack",&cancel).unwrap();
            let holder = Arc::new(Mutex::new(Some(stage)));
            let urls = ["short", "bad", "ok"].map(|source| format!("http://fixture.invalid:{port}/{source}/original.jar"));
            let member = Prepared {
                target: "mods/[地图] original - 副本.jar".into(),
                size: Some(payload.len() as u64),
                hashes: vec![hash("sha1",format!("{:x}",Sha1::digest(payload))),hash("sha512",format!("{:x}",Sha512::digest(payload)))],
                transport: Transport::Mirrors(urls.into()),
            };
            let session = Session::new();
            session.apply(&member,&fixture.0.join("cache"),holder.clone(),cancel.clone(),Arc::new(|_,_|{}),1,Arc::new(tokio::sync::Semaphore::new(1))).await.unwrap();
            assert!(session.spool.lock().unwrap().is_none());
            let mut stage = holder.lock().unwrap().take().unwrap();
            stage.finish(&cancel).unwrap();
            stage.publish(&cancel).unwrap();
            assert_eq!(fs::read(fixture.0.join("versions/pack").join(member.target)).unwrap(),payload);
        }).await;
        assert_eq!(requests, ["GET /short/original.jar HTTP/1.1", "GET /bad/original.jar HTTP/1.1", "GET /ok/original.jar HTTP/1.1"]);
    }
    #[test] fn all_declared_hashes_are_required_and_conflicts_rejected() {
        let bytes=b"verified payload"; let fixture=Fixture::new(); let path=fixture.0.join("payload");fs::write(&path,bytes).unwrap();
        let mut prepared=Prepared{target:"mods/a.jar".into(),size:Some(bytes.len()as u64),hashes:vec![hash("sha1",format!("{:x}",Sha1::digest(bytes))),hash("sha512",format!("{:x}",Sha512::digest(bytes)))],transport:Transport::Mirrors(vec![])};
        verify_payload(&mut File::open(&path).unwrap(),&prepared,bytes.len()as u64,&Cancel::default()).unwrap();
        prepared.hashes[1].value="0".repeat(128);assert!(verify_payload(&mut File::open(&path).unwrap(),&prepared,bytes.len()as u64,&Cancel::default()).is_err());
        assert!(checked_hashes(&[hash("sha1","a".repeat(40)),hash("sha1","b".repeat(40))]).is_err());
        assert!(checked_hashes(&[hash("md5","x".repeat(32))]).is_err());
    }
    #[test] fn remote_paths_reject_host_files_aliases_and_untrusted_file_api() {
        for path in ["../x","/x","mods//x","natives/a.dll","instance.json","pack.json","mods/a:b","mods/CON"] { assert!(checked_path(path,"pack").is_err(),"{path}"); }
        assert_eq!(checked_path("config/你好.txt","pack").unwrap(),"config/你好.txt");
        let file=RemoteFile{path:Some("config/a b.txt".into()),filename:None,file_type:Some("addon".into()),size:None,hashes:vec![],urls:vec![],file_api_template:Some("https://example.invalid/base".into()),curse_project_id:None,curse_file_id:None,required:true,environment:super::super::plan::Environment{client:EnvironmentStatus::Unspecified,server:EnvironmentStatus::Unspecified},source_index:0};
        assert_eq!(member_urls(&file,"config/a b.txt").unwrap(),vec!["https://example.invalid/base/overrides/config/a%20b.txt"]);
        let mut bad=file;bad.file_api_template=Some("https://127.0.0.1/base".into());assert!(member_urls(&bad,"config/x").is_err());
    }
    #[test] fn remote_preflight_rejects_parent_alias_and_file_directory_conflicts() {
        let mut nodes=BTreeMap::new();reserve_path(&mut nodes,"config/a").unwrap();
        assert!(reserve_path(&mut nodes,"CONFIG/b").is_err());
        assert!(reserve_path(&mut nodes,"config/a/b").is_err());
        let mut nodes=BTreeMap::new();reserve_path(&mut nodes,"config/a").unwrap();reserve_path(&mut nodes,"config/b").unwrap();
        assert!(reserve_path(&mut nodes,"config").is_err());
    }
    #[test] fn curse_targets_follow_official_category_and_filename() {
        let file=RemoteFile{path:None,filename:None,file_type:Some("curse".into()),size:None,hashes:vec![],urls:vec![],file_api_template:None,curse_project_id:Some(1),curse_file_id:Some(2),required:true,environment:super::super::plan::Environment{client:EnvironmentStatus::Unspecified,server:EnvironmentStatus::Unspecified},source_index:0};
        for (kind,folder) in [("mod","mods"),("resourcepack","resourcepacks"),("shader","shaderpacks")] {
            let metadata=PackBoundMetadata{kind,filename:"official.zip".into(),size:3,sha1:Some("a".repeat(40)),sha512:None};
            assert_eq!(curse_target(&file,&metadata,"pack").unwrap(),format!("{folder}/official.zip"));
            let mut bad=file.clone();bad.path=Some("mods/other.zip".into());assert!(curse_target(&bad,&metadata,"pack").is_err());
        }
    }
    #[tokio::test] async fn curse_type_case_variants_cannot_bypass_official_ids_via_local_fallback() {
        use super::super::plan::{ArchiveMember, ApplyPhase, Environment};
        for kind in ["curse", "CURSE", "Curse"] {
            let plan=FullPackPlan {
                format:SourceFormat::Mcbbs,name:"pack".into(),mc_version:"1.20.1".into(),target_id:"pack".into(),loader:None,summary:String::new(),manifest_prefix:String::new(),sources:vec![],declarations:vec![],
                remote_files:vec![RemoteFile { path:Some("config/addon.bin".into()),filename:None,file_type:Some(kind.into()),size:Some(99),hashes:vec![hash("sha1","0".repeat(40))],urls:vec![],file_api_template:None,curse_project_id:None,curse_file_id:None,required:true,environment:Environment { client:EnvironmentStatus::Unspecified,server:EnvironmentStatus::Unspecified },source_index:0 }],
                members:vec![ArchiveMember { archive_path:"overrides/config/addon.bin".into(),target_path:Some("config/addon.bin".into()),size:5,phase:ArchivePhase::Overrides }],
                apply_order:vec![ApplyPhase::Remote,ApplyPhase::Overrides,ApplyPhase::ClientOverrides],
            };
            let error=prepare(&plan,&serde_json::json!({"mode":"normal"}),Arc::new(Cancel::default())).await.err().expect("缺少官方 ID 必须拒绝");
            assert!(error.contains("项目 ID"),"{kind}: {error}");
        }
    }
    #[test] fn private_spool_verifies_before_unpublished_instance_write() {
        let fixture=Fixture::new();let bytes=b"remote configuration";let mut spool=download_store::Stage::create(&fixture.0.join("cache")).unwrap();
        let mut writer=spool.take_file().unwrap();writer.write_all(bytes).unwrap();writer.sync_all().unwrap();drop(writer);spool.seal(bytes.len()as u64,&format!("{:x}",Sha256::digest(bytes))).unwrap();
        let mut instance=install_stage::Stage::create(&fixture.0,"instance",&Cancel::default()).unwrap();
        let expected=Prepared{target:"config/a.txt".into(),size:Some(bytes.len()as u64),hashes:vec![hash("sha256",format!("{:x}",Sha256::digest(bytes)))],transport:Transport::Mirrors(vec![])};
        spool.read_archive(&Cancel::default(),|file|{verify_payload(file,&expected,bytes.len()as u64,&Cancel::default())?;instance.write(&expected.target,file,bytes.len()as u64,false,&Cancel::default())}).unwrap();
        assert!(!fixture.0.join("versions/instance").exists());instance.finish(&Cancel::default()).unwrap();instance.publish(&Cancel::default()).unwrap();assert_eq!(fs::read(fixture.0.join("versions/instance/config/a.txt")).unwrap(),bytes);spool.cleanup().unwrap();
    }
}
