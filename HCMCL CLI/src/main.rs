//! HCMCL CLI —— 纯终端（TUI）的 HungerCat MineCraft Launcher。
//! 无启动器自动更新；通过 npm 分发原生二进制。

mod auth;
mod minecraft;
mod modrinth;
mod mp;
mod net;
mod state;

use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use crossterm::execute;
use crossterm::terminal::{disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen};
use ratatui::backend::CrosstermBackend;
use ratatui::layout::{Constraint, Layout, Rect};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span, Text};
use ratatui::widgets::{Block, Borders, Clear, List, ListItem, Paragraph, Wrap};
use ratatui::{Frame, Terminal};
use state::{Account, AppState, APP_VERSION};
use std::collections::VecDeque;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, Sender, SyncSender};
use std::sync::Arc;
use std::time::Duration;
use tokio::runtime::Handle;

const PAGES: [&str; 9] = ["启动", "实例", "版本下载", "资源下载", "账号", "设置", "关于", "内容", "联机"];

enum AppEvent {
    Status(String),
    Log(String),
    Toast(String),
    Versions(Result<Vec<minecraft::VersionSummary>, String>),
    Installed(Result<String, String>),
    SearchDone(Result<Vec<modrinth::SearchHit>, String>),
    ResourceDone(Result<String, String>),
    DeviceCode { user_code: String, url: String },
    AccountReady(Account),
    AccountRefreshed(Result<Account, String>),
    LaunchPid(u32),
    GameLog(String),
    LaunchExited(i32),
    LaunchFailed(String),
    RefreshInstalled,
    RedirectAsk { from: String, to: String, reply: SyncSender<bool> },
    Announcements(Result<String, String>),
    FeedbackDone(Result<String, String>),
    MpLog(String),
    UpdatesDone(Result<Vec<String>, String>),
    SelectVersion(String),
    JavaInstalled(Result<PathBuf, String>),
}

#[derive(Clone)]
enum ModalAction {
    Offline,
    Yggdrasil,
    Search,
    EditGameDir,
    EditMemory,
    EditJavaPath,
    EditConcurrency,
    EditSearch,
    ImportModpack,
    ImportAccounts,
    FeedbackCode,
    FeedbackSubmit,
    ExportPack,
    MpJoin,
    MpChat,
}

struct InputModal {
    title: String,
    fields: Vec<(String, String, bool)>,
    focus: usize,
    action: ModalAction,
}

#[derive(Clone)]
struct ContentItem {
    kind: &'static str,
    name: String,
    path: PathBuf,
    enabled: bool,
    size: u64,
}

struct RedirectPrompt {
    from: String,
    to: String,
    reply: SyncSender<bool>,
}

struct App {
    data_root: PathBuf,
    state: AppState,
    page: usize,
    should_quit: bool,
    status: String,
    logs: VecDeque<String>,
    modal: Option<InputModal>,
    instances: Vec<minecraft::InstalledVersion>,
    instance_index: usize,
    remote_versions: Vec<minecraft::VersionSummary>,
    remote_filtered: Vec<usize>,
    remote_index: usize,
    remote_loading: bool,
    show_snapshots: bool,
    content_items: Vec<ContentItem>,
    content_index: usize,
    results: Vec<modrinth::SearchHit>,
    result_index: usize,
    search_type: usize,
    search_query: String,
    searching: bool,
    account_index: usize,
    settings_index: usize,
    busy: bool,
    launching: bool,
    running_pid: Option<u32>,
    device_code: Option<(String, String)>,
    login_running: bool,
    redirect_prompt: Option<RedirectPrompt>,
    announcement_text: String,
    mp: Option<mp::Session>,
    mp_log: Vec<String>,
    java_text: String,
}

fn search_type_key(idx: usize) -> &'static str {
    match idx {
        0 => "mod",
        1 => "resourcepack",
        2 => "shader",
        _ => "mod",
    }
}

fn search_type_label(idx: usize) -> &'static str {
    match idx {
        0 => "模组",
        1 => "资源包",
        2 => "光影",
        _ => "模组",
    }
}

fn unix_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

impl App {
    fn new(data_root: PathBuf) -> Self {
        let state = state::load(&data_root);
        let instances = minecraft::scan_installed(Path::new(&state.settings.game_dir));
        let mut app = Self {
            data_root,
            state,
            page: 0,
            should_quit: false,
            status: "就绪".into(),
            logs: VecDeque::new(),
            modal: None,
            instances,
            instance_index: 0,
            remote_versions: Vec::new(),
            remote_filtered: Vec::new(),
            remote_index: 0,
            remote_loading: false,
            show_snapshots: false,
            content_items: Vec::new(),
            content_index: 0,
            results: Vec::new(),
            result_index: 0,
            search_type: 0,
            search_query: String::new(),
            searching: false,
            account_index: 0,
            settings_index: 0,
            busy: false,
            launching: false,
            running_pid: None,
            device_code: None,
            login_running: false,
            redirect_prompt: None,
            announcement_text: String::new(),
            mp: None,
            mp_log: Vec::new(),
            java_text: String::new(),
        };
        if app.state.settings.selected_version_id.is_empty() {
            if let Some(first) = app.instances.first() {
                app.state.settings.selected_version_id = first.id.clone();
            }
        }
        if app.state.selected_account_id.is_empty() {
            if let Some(first) = app.state.accounts.first() {
                app.state.selected_account_id = first.id.clone();
            }
        }
        // 旧版本自动安装 Java 后曾把 java_path 固定为 data_root/java 下的具体路径；
        // 现在自动检测会扫描数据根 java/，清掉它以免切换到其它 Java 版本的实例被误判为不兼容。
        let java_root = app.data_root.join("java");
        if !app.state.settings.java_path.trim().is_empty()
            && Path::new(&app.state.settings.java_path).starts_with(&java_root)
        {
            app.state.settings.java_path.clear();
        }
        app.refresh_java();
        app.reload_content();
        app
    }

    fn refresh_java(&mut self) {
        let game_dir = PathBuf::from(&self.state.settings.game_dir);
        self.java_text = match minecraft::detect_java(
            &self.data_root,
            &game_dir,
            &self.state.settings.java_path,
            None,
        ) {
            Ok((path, major)) => format!("Java {major}（{}）", path.display()),
            Err(_) => "未检测到可用 Java（可在设置页自动下载或填写路径）".into(),
        };
    }

    fn instance_dir(&self) -> PathBuf {
        let base = PathBuf::from(&self.state.settings.game_dir);
        let id = self.state.settings.selected_version_id.trim();
        if !id.is_empty() {
            let dir = base.join("versions").join(id);
            if dir.join(format!("{id}.json")).is_file() {
                return dir;
            }
        }
        base
    }

    fn reload_content(&mut self) {
        let dir = self.instance_dir();
        let mut items = Vec::new();
        for (folder, kind) in [("mods", "模组"), ("resourcepacks", "资源包"), ("shaderpacks", "光影")] {
            let Ok(entries) = std::fs::read_dir(dir.join(folder)) else { continue };
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
                let enabled = !name.ends_with(".disabled");
                let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
                items.push(ContentItem { kind, name: name.to_string(), path, enabled, size });
            }
        }
        items.sort_by(|a, b| a.kind.cmp(b.kind).then(a.name.cmp(&b.name)));
        self.content_items = items;
        if self.content_index >= self.content_items.len() {
            self.content_index = self.content_items.len().saturating_sub(1);
        }
    }

    fn push_log(&mut self, line: String) {
        for part in line.lines() {
            self.logs.push_back(part.to_string());
            while self.logs.len() > 400 {
                self.logs.pop_front();
            }
        }
    }

    fn save(&self) {
        let _ = state::save(&self.data_root, &self.state);
    }

    fn refresh_instances(&mut self) {
        self.instances = minecraft::scan_installed(Path::new(&self.state.settings.game_dir));
        if self.instance_index >= self.instances.len() {
            self.instance_index = self.instances.len().saturating_sub(1);
        }
        if !self.instances.iter().any(|v| v.id == self.state.settings.selected_version_id) {
            self.state.settings.selected_version_id = self
                .instances
                .first()
                .map(|v| v.id.clone())
                .unwrap_or_default();
        }
    }

    fn selected_account(&self) -> Option<&Account> {
        self.state
            .accounts
            .iter()
            .find(|a| a.id == self.state.selected_account_id)
            .or_else(|| self.state.accounts.first())
    }

    fn rebuild_remote_filter(&mut self) {
        self.remote_filtered = self
            .remote_versions
            .iter()
            .enumerate()
            .filter(|(_, v)| self.show_snapshots || v.kind == "release")
            .map(|(i, _)| i)
            .collect();
        if self.remote_index >= self.remote_filtered.len() {
            self.remote_index = 0;
        }
    }

    fn handle_event(&mut self, ev: AppEvent) {
        match ev {
            AppEvent::Status(msg) => {
                self.status = msg.clone();
                self.push_log(msg);
            }
            AppEvent::Log(msg) => {
                self.push_log(msg.clone());
                self.status = msg;
            }
            AppEvent::Toast(msg) => {
                self.status = msg.clone();
                self.push_log(msg);
                self.login_running = false;
            }
            AppEvent::Versions(res) => {
                self.remote_loading = false;
                match res {
                    Ok(list) => {
                        self.remote_versions = list;
                        self.remote_index = 0;
                        self.rebuild_remote_filter();
                        self.status = format!("已获取版本清单（{} 个版本）", self.remote_versions.len());
                    }
                    Err(e) => {
                        self.status = format!("获取版本清单失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::Installed(res) => {
                self.busy = false;
                match res {
                    Ok(msg) => {
                        self.status = msg.clone();
                        self.push_log(msg);
                        self.refresh_instances();
                        self.reload_content();
                    }
                    Err(e) => {
                        self.status = format!("操作失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::SearchDone(res) => {
                self.searching = false;
                match res {
                    Ok(list) => {
                        self.results = list;
                        self.result_index = 0;
                        self.status = format!("找到 {} 个结果", self.results.len());
                    }
                    Err(e) => {
                        self.status = format!("搜索失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::ResourceDone(res) => {
                self.busy = false;
                match res {
                    Ok(msg) => {
                        self.status = msg.clone();
                        self.push_log(msg);
                    }
                    Err(e) => {
                        self.status = format!("安装失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::DeviceCode { user_code, url } => {
                self.status = format!("请在浏览器打开 {url} 并输入代码 {user_code}");
                self.push_log(self.status.clone());
                self.device_code = Some((user_code, url));
            }
            AppEvent::AccountReady(mut account) => {
                self.login_running = false;
                self.device_code = None;
                let msg = format!("账号已登录：{}（{}）", account.name, account.kind);
                // 同一角色重新登录时更新原有账号，避免出现重复条目并丢失 keyring 旧条目对应关系。
                if let Some(existing) = self
                    .state
                    .accounts
                    .iter()
                    .find(|a| a.kind == account.kind && a.uuid == account.uuid)
                {
                    account.id = existing.id.clone();
                }
                let id = account.id.clone();
                self.state.accounts.retain(|a| a.id != id);
                self.state.accounts.push(account);
                self.state.selected_account_id = id;
                self.account_index = self.state.accounts.len().saturating_sub(1);
                self.save();
                self.status = msg.clone();
                self.push_log(msg);
            }
            AppEvent::AccountRefreshed(res) => {
                match res {
                    Ok(account) => {
                        if let Some(slot) = self.state.accounts.iter_mut().find(|a| a.id == account.id) {
                            *slot = account;
                            self.save();
                        }
                    }
                    Err(e) => {
                        self.status = format!("刷新账号令牌失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::LaunchPid(pid) => {
                self.launching = false;
                self.running_pid = Some(pid);
                self.refresh_java();
                self.status = format!("游戏已启动（PID {pid}）");
                self.push_log(self.status.clone());
            }
            AppEvent::GameLog(line) => {
                self.push_log(line);
            }
            AppEvent::LaunchExited(code) => {
                self.launching = false;
                self.running_pid = None;
                self.status = if code == 0 {
                    "游戏已退出（退出码 0）".into()
                } else {
                    format!("游戏已退出（退出码 {code}，请查看日志）")
                };
                self.push_log(self.status.clone());
            }
            AppEvent::LaunchFailed(err) => {
                self.launching = false;
                self.status = format!("启动失败：{err}");
                self.push_log(self.status.clone());
            }
            AppEvent::JavaInstalled(res) => {
                self.busy = false;
                match res {
                    Ok(path) => {
                        // 自动下载的 Java 交给自动检测（扫描数据根 java/），不固定为某一个版本路径。
                        self.state.settings.java_path.clear();
                        self.save();
                        self.refresh_java();
                        self.status = format!("Java 已安装（自动检测）：{}", path.display());
                        self.push_log(self.status.clone());
                    }
                    Err(e) => {
                        self.status = format!("Java 安装失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::RefreshInstalled => {
                self.refresh_instances();
                self.reload_content();
            }
            AppEvent::RedirectAsk { from, to, reply } => {
                self.status = format!("下载需要重定向到 {to}，按 y 继续 / n 取消");
                self.redirect_prompt = Some(RedirectPrompt { from, to, reply });
            }
            AppEvent::UpdatesDone(res) => {
                self.busy = false;
                match res {
                    Ok(list) if list.is_empty() => {
                        self.status = "所有已记录资源均为最新".into();
                        self.push_log(self.status.clone());
                    }
                    Ok(list) => {
                        for line in &list {
                            self.push_log(line.clone());
                        }
                        self.status = format!("资源更新完成：{} 项", list.len());
                        self.reload_content();
                    }
                    Err(e) => {
                        self.status = format!("检查更新失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::MpLog(line) => {
                self.mp_log.push(line.clone());
                if self.mp_log.len() > 200 { self.mp_log.remove(0); }
                self.push_log(format!("[联机] {line}"));
            }
            AppEvent::FeedbackDone(res) => {
                match res {
                    Ok(msg) => {
                        self.status = msg.clone();
                        self.push_log(msg);
                    }
                    Err(e) => {
                        self.status = format!("反馈请求失败：{e}");
                        self.push_log(self.status.clone());
                    }
                }
            }
            AppEvent::Announcements(res) => match res {
                Ok(text) => {
                    self.announcement_text = text.clone();
                    self.status = "公告已刷新".into();
                    self.push_log(format!("公告：{}", text.lines().next().unwrap_or("")));
                }
                Err(e) => {
                    self.status = format!("获取公告失败：{e}");
                    self.push_log(self.status.clone());
                }
            },
            AppEvent::SelectVersion(id) => {
                self.refresh_instances();
                self.state.settings.selected_version_id = id.clone();
                self.reload_content();
                if let Some(pos) = self.instances.iter().position(|v| v.id == id) {
                    self.instance_index = pos;
                }
                self.save();
                self.status = format!("已选择版本：{id}");
            }
        }
    }

    fn start_manifest(&mut self, rt: &Handle, tx: &Sender<AppEvent>) {
        if self.remote_loading {
            return;
        }
        self.remote_loading = true;
        self.status = "正在获取版本清单…".into();
        let tx2 = tx.clone();
        let mirror = self.state.settings.download_mirror.clone();
        rt.spawn(async move {
            let result = match net::client() {
                Ok(client) => minecraft::fetch_manifest(&client, &mirror).await,
                Err(e) => Err(e),
            };
            let _ = tx2.send(AppEvent::Versions(result));
        });
    }

    fn start_install(&mut self, rt: &Handle, tx: &Sender<AppEvent>) {
        if self.busy {
            self.status = "已有安装任务进行中…".into();
            return;
        }
        let Some(&idx) = self.remote_filtered.get(self.remote_index) else {
            return;
        };
        let Some(summary) = self.remote_versions.get(idx).cloned() else {
            return;
        };
        self.busy = true;
        self.status = format!("准备安装 {}…", summary.id);
        let tx2 = tx.clone();
        let mirror = self.state.settings.download_mirror.clone();
        let game_dir = PathBuf::from(&self.state.settings.game_dir);
        let max_concurrent = self.state.settings.max_concurrent;
        let select_id = summary.id.clone();
        rt.spawn(async move {
            let res = async {
                let client = net::client()?;
                let progress_tx = tx2.clone();
                let progress: minecraft::Progress = Arc::new(move |msg| {
                    let _ = progress_tx.send(AppEvent::Status(msg));
                });
                minecraft::install_version(&client, &mirror, &game_dir, &summary, max_concurrent, progress).await?;
                Ok(format!("{} 安装完成", summary.id))
            }
            .await;
            let ok = res.is_ok();
            let _ = tx2.send(AppEvent::Installed(res));
            if ok {
                let _ = tx2.send(AppEvent::SelectVersion(select_id));
            }
        });
    }

    fn start_search(&mut self, rt: &Handle, tx: &Sender<AppEvent>, query: String) {
        if self.searching {
            return;
        }
        let q = query.trim().to_string();
        self.search_query = q.clone();
        self.searching = true;
        self.status = "正在搜索 Modrinth…".into();
        let tx2 = tx.clone();
        let project_type = search_type_key(self.search_type).to_string();
        rt.spawn(async move {
            let res = async {
                let client = net::client()?;
                modrinth::search(&client, &q, &project_type, 20, 0).await
            }
            .await;
            let _ = tx2.send(AppEvent::SearchDone(res));
        });
    }

    fn start_resource_install(&mut self, rt: &Handle, tx: &Sender<AppEvent>) {
        if self.busy {
            self.status = "已有安装任务进行中…".into();
            return;
        }
        let Some(hit) = self.results.get(self.result_index).cloned() else {
            return;
        };
        self.busy = true;
        self.status = format!("下载 {}…", hit.title);
        let tx2 = tx.clone();
        let game_dir = PathBuf::from(&self.state.settings.game_dir);
        let selected_version = self.state.settings.selected_version_id.clone();
        let project_type = search_type_key(self.search_type).to_string();
        rt.spawn(async move {
            let res = modrinth::install_project(&game_dir, &selected_version, &hit.id, &project_type)
                .await
                .map(|file| format!("已安装 {}：{file}", hit.title));
            let _ = tx2.send(AppEvent::ResourceDone(res));
        });
    }

    fn start_launch(&mut self, rt: &Handle, tx: &Sender<AppEvent>) {
        if self.launching {
            self.status = "正在启动中…".into();
            return;
        }
        if self.running_pid.is_some() {
            self.status = "游戏正在运行中，先按 s 停止".into();
            return;
        }
        if self.state.settings.selected_version_id.trim().is_empty() {
            self.status = "请先安装并选择一个版本".into();
            return;
        }
        let Some(account) = self.selected_account().cloned() else {
            self.status = "请先在账号页添加并选择账号".into();
            return;
        };
        self.launching = true;
        self.status = "正在准备启动…".into();
        let settings = self.state.settings.clone();
        let data_root = self.data_root.clone();
        let tx2 = tx.clone();
        rt.spawn(async move {
            let mut account = account;
            if account.kind != "offline"
                && account.expires_at > 0
                && account.expires_at <= unix_ms().saturating_add(60_000)
            {
                let client = match net::client() {
                    Ok(c) => c,
                    Err(e) => {
                        let _ = tx2.send(AppEvent::LaunchFailed(e));
                        return;
                    }
                };
                match auth::refresh_account(&client, &account).await {
                    Ok(updated) => {
                        account = updated.clone();
                        let _ = tx2.send(AppEvent::AccountRefreshed(Ok(updated)));
                    }
                    Err(e) => {
                        let _ = tx2.send(AppEvent::LaunchFailed(format!("账号令牌已过期且刷新失败：{e}")));
                        return;
                    }
                }
            }
            let progress_tx = tx2.clone();
            let progress: minecraft::Progress = Arc::new(move |msg| {
                let _ = progress_tx.send(AppEvent::Status(msg));
            });
            match minecraft::spawn_game(&settings, &data_root, &account, progress).await {
                Ok(mut game) => {
                    let pid = game.pid;
                    let _ = tx2.send(AppEvent::LaunchPid(pid));
                    let (log_tx, mut log_rx) = tokio::sync::mpsc::unbounded_channel::<String>();
                    minecraft::stream_child_logs(&mut game.child, log_tx);
                    let tx3 = tx2.clone();
                    tokio::spawn(async move {
                        while let Some(line) = log_rx.recv().await {
                            let _ = tx3.send(AppEvent::GameLog(line));
                        }
                    });
                    match game.child.wait().await {
                        Ok(status) => {
                            let _ = tx2.send(AppEvent::LaunchExited(status.code().unwrap_or(-1)));
                        }
                        Err(e) => {
                            let _ = tx2.send(AppEvent::LaunchFailed(format!("等待游戏进程失败：{e}")));
                        }
                    }
                }
                Err(e) => {
                    let _ = tx2.send(AppEvent::LaunchFailed(e));
                }
            }
        });
    }

    fn start_microsoft_login(&mut self, rt: &Handle, tx: &Sender<AppEvent>) {
        if self.login_running {
            self.status = "登录流程已在进行中（看账号页顶部代码）".into();
            return;
        }
        self.login_running = true;
        self.status = "正在请求 Microsoft 设备代码…".into();
        let tx2 = tx.clone();
        rt.spawn(async move {
            let result: Result<(), String> = async {
                let client = net::client()?;
                let login = auth::start_microsoft(&client).await?;
                let _ = tx2.send(AppEvent::DeviceCode {
                    user_code: login.user_code.clone(),
                    url: login.verify_url.clone(),
                });
                let tx_wait = tx2.clone();
                let (ms_token, refresh_token) = auth::wait_microsoft_token(&client, &login, move |remain| {
                    let _ = tx_wait.send(AppEvent::Status(format!("等待浏览器授权…剩余 {remain} 秒")));
                })
                .await?;
                let account = auth::exchange_microsoft(&client, &ms_token, &refresh_token).await?;
                let _ = tx2.send(AppEvent::AccountReady(account));
                Ok(())
            }
            .await;
            if let Err(e) = result {
                let _ = tx2.send(AppEvent::Toast(format!("登录失败：{e}")));
            }
        });
    }

    fn submit_modal(&mut self, rt: &Handle, tx: &Sender<AppEvent>) {
        let Some(modal) = self.modal.take() else {
            return;
        };
        match modal.action {
            ModalAction::Offline => {
                let name = modal.fields.first().map(|f| f.1.clone()).unwrap_or_default();
                match state::clean_name(&name) {
                    Ok(name) => {
                        let id = uuid::Uuid::new_v4().to_string();
                        let account = Account {
                            id: id.clone(),
                            kind: "offline".into(),
                            uuid: state::offline_uuid(&name),
                            name: name.clone(),
                            server: String::new(),
                            expires_at: 0,
                            access_token: "0".into(),
                            refresh_token: String::new(),
                        };
                        self.state.accounts.retain(|a| !(a.kind == "offline" && a.name == name));
                        self.state.accounts.push(account);
                        self.state.selected_account_id = id;
                        self.account_index = self.state.accounts.len() - 1;
                        self.save();
                        self.status = format!("已添加离线账号：{name}");
                    }
                    Err(e) => self.status = e,
                }
            }
            ModalAction::Yggdrasil => {
                let server = modal.fields[0].1.trim().to_string();
                let email = modal.fields[1].1.trim().to_string();
                let password = modal.fields[2].1.clone();
                if server.is_empty() || email.is_empty() || password.is_empty() {
                    self.status = "服务器、邮箱与密码均不能为空".into();
                    return;
                }
                if self.login_running {
                    self.status = "已有登录流程进行中…".into();
                    return;
                }
                self.login_running = true;
                self.status = "正在登录外置账号…".into();
                let tx2 = tx.clone();
                rt.spawn(async move {
                    let res = async {
                        let client = net::client()?;
                        let account = auth::login_yggdrasil(&client, &server, &email, &password).await?;
                        Ok::<Account, String>(account)
                    }
                    .await;
                    match res {
                        Ok(acc) => {
                            let _ = tx2.send(AppEvent::AccountReady(acc));
                        }
                        Err(e) => {
                            let _ = tx2.send(AppEvent::Toast(format!("外置登录失败：{e}")));
                        }
                    }
                });
            }
            ModalAction::Search => {
                let query = modal.fields.first().map(|f| f.1.clone()).unwrap_or_default();
                self.start_search(rt, tx, query);
            }
            ModalAction::EditGameDir => {
                let value = modal.fields[0].1.trim().to_string();
                if value.is_empty() {
                    self.status = "游戏目录不能为空".into();
                } else {
                    self.state.settings.game_dir = value;
                    self.save();
                    self.refresh_instances();
                    self.reload_content();
                    self.refresh_java();
                    self.status = "游戏目录已更新".into();
                }
            }
            ModalAction::EditMemory => {
                let value = modal.fields[0].1.trim().parse::<u32>();
                match value {
                    Ok(mb) if (256..=1_048_576).contains(&mb) => {
                        self.state.settings.memory_mb = mb;
                        self.save();
                        self.status = format!("内存已设为 {mb} MB");
                    }
                    _ => self.status = "内存需为 256–1048576 的整数（MB）".into(),
                }
            }
            ModalAction::EditJavaPath => {
                let value = modal.fields[0].1.trim().to_string();
                if value.is_empty() {
                    self.state.settings.java_path.clear();
                    self.save();
                    self.refresh_java();
                    self.status = format!("Java 路径已清空，自动检测：{}", self.java_text);
                } else {
                    let game_dir = PathBuf::from(&self.state.settings.game_dir);
                    match minecraft::detect_java(&self.data_root, &game_dir, &value, None) {
                        Ok((path, major)) => {
                            self.state.settings.java_path = value;
                            self.save();
                            self.refresh_java();
                            self.status = format!("Java 路径已更新：{}（Java {major}）", path.display());
                        }
                        Err(e) => self.status = format!("Java 路径无效：{e}"),
                    }
                }
            }
            ModalAction::EditConcurrency => {
                match modal.fields[0].1.trim().parse::<usize>() {
                    Ok(n) if (1..=64).contains(&n) => {
                        self.state.settings.max_concurrent = n;
                        self.save();
                        self.status = format!("下载并发数已设为 {n}");
                    }
                    _ => self.status = "并发数需为 1–64 的整数".into(),
                }
            }
            ModalAction::EditSearch => {}
            ModalAction::FeedbackCode => {
                let email = modal.fields[0].1.trim().to_string();
                self.status = "正在发送验证码…".into();
                let tx2 = tx.clone();
                rt.spawn(async move {
                    let res: Result<String, String> = async {
                        let client = net::client()?;
                        net::http_post_json(&client, "https://hcmcl.johnnyblog.top/api.php?action=feedback_send_code", &serde_json::json!({"email": email})).await?;
                        Ok(format!("验证码已发送至 {email}"))
                    }.await;
                    let _ = tx2.send(AppEvent::FeedbackDone(res));
                });
            }
            ModalAction::FeedbackSubmit => {
                let email = modal.fields[0].1.trim().to_string();
                let code = modal.fields[1].1.trim().to_string();
                let title = modal.fields[2].1.trim().to_string();
                let description = modal.fields[3].1.trim().to_string();
                if email.is_empty() || code.is_empty() || title.is_empty() || description.is_empty() {
                    self.status = "邮箱、验证码、标题和描述均不能为空".into();
                } else {
                    self.status = "正在提交反馈…".into();
                    let tx2 = tx.clone();
                    rt.spawn(async move {
                        let res: Result<String, String> = async {
                            let client = net::client()?;
                            net::http_post_json(&client, "https://hcmcl.johnnyblog.top/api.php?action=feedback_submit", &serde_json::json!({
                                "title": title, "description": description, "email": email, "code": code,
                                "files": [], "meta": {"launcher": "hcmcl-cli", "version": APP_VERSION}
                            })).await?;
                            Ok("反馈已提交".to_string())
                        }.await;
                        let _ = tx2.send(AppEvent::FeedbackDone(res));
                    });
                }
            }
            ModalAction::MpJoin => {
                if self.mp.is_some() {
                    self.status = "已在联机房间中，先按 s 离开".into();
                } else {
                    let room = modal.fields[0].1.trim().to_string();
                    let user = modal.fields[1].1.trim().to_string();
                    if room.is_empty() || user.is_empty() {
                        self.status = "房间码和昵称不能为空".into();
                    } else {
                        let (ltx, lrx) = mpsc::channel::<String>();
                        let tx2 = tx.clone();
                        std::thread::spawn(move || {
                            while let Ok(line) = lrx.recv() {
                                if tx2.send(AppEvent::MpLog(line)).is_err() { break; }
                            }
                        });
                        match mp::Session::start(&room, &user, ltx) {
                            Ok(session) => {
                                self.status = format!("已加入联机房间 {room}（局域网 UDP 广播，端口 25577）");
                                self.mp_log.clear();
                                self.mp = Some(session);
                            }
                            Err(e) => self.status = e,
                        }
                    }
                }
            }
            ModalAction::MpChat => {
                let text = modal.fields[0].1.trim().to_string();
                if let Some(session) = &self.mp {
                    if text.is_empty() { self.status = "消息不能为空".into(); }
                    else {
                        match session.send(&text) {
                            Ok(()) => { self.mp_log.push(format!("[我] {text}")); self.status = "消息已发送".into(); }
                            Err(e) => self.status = e,
                        }
                    }
                } else { self.status = "尚未加入联机房间".into(); }
            }
            ModalAction::ExportPack => {
                let path = modal.fields[0].1.trim().trim_matches('"').to_string();
                if path.is_empty() {
                    self.status = "导出路径不能为空".into();
                } else {
                    self.busy = true;
                    self.status = "正在导出整合包…".into();
                    let tx2 = tx.clone();
                    let game_dir = PathBuf::from(&self.state.settings.game_dir);
                    let version_id = self.state.settings.selected_version_id.clone();
                    rt.spawn(async move {
                        let ptx = tx2.clone();
                        let progress = move |msg: String| { let _ = ptx.send(AppEvent::Status(msg)); };
                        let res = modrinth::export_mrpack(&game_dir, &version_id, Path::new(&path), progress).await.map(|p| format!("整合包已导出：{p}"));
                        let _ = tx2.send(AppEvent::Installed(res));
                    });
                }
            }
            ModalAction::ImportAccounts => {
                let path = modal.fields[0].1.trim().trim_matches('"').to_string();
                self.import_accounts(Path::new(&path));
            }
            ModalAction::ImportModpack => {
                let path = modal.fields[0].1.trim().trim_matches('"').to_string();
                if path.is_empty() {
                    self.status = "整合包路径不能为空".into();
                } else {
                    self.busy = true;
                    self.status = "正在导入整合包…".into();
                    let tx2 = tx.clone();
                    let mirror = self.state.settings.download_mirror.clone();
                    let game_dir = PathBuf::from(&self.state.settings.game_dir);
                    let max_concurrent = self.state.settings.max_concurrent;
                    rt.spawn(async move {
                        let ptx = tx2.clone();
                        let progress: minecraft::Progress = Arc::new(move |msg| {
                            let _ = ptx.send(AppEvent::Status(msg));
                        });
                        match minecraft::import_mrpack(&mirror, &game_dir, Path::new(&path), max_concurrent, progress).await {
                            Ok(id) => {
                                let _ = tx2.send(AppEvent::Installed(Ok(format!("整合包导入完成：{id}"))));
                                let _ = tx2.send(AppEvent::SelectVersion(id));
                            }
                            Err(e) => {
                                let _ = tx2.send(AppEvent::Installed(Err(e)));
                            }
                        }
                    });
                }
            }
        }
    }

    fn open_modal(&mut self, title: &str, fields: Vec<(&str, String, bool)>, action: ModalAction) {
        self.modal = Some(InputModal {
            title: title.to_string(),
            fields: fields.into_iter().map(|(n, v, p)| (n.to_string(), v, p)).collect(),
            focus: 0,
            action,
        });
    }

    fn import_modrinth_db(&mut self, path: &Path) {
        let conn = match rusqlite::Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY) {
            Ok(c) => c,
            Err(e) => { self.status = format!("打开 Modrinth App 数据库失败：{e}"); return; }
        };
        let mut stmt = match conn.prepare("SELECT * FROM minecraft_users") {
            Ok(s) => s,
            Err(e) => { self.status = format!("读取 minecraft_users 表失败：{e}"); return; }
        };
        let names: Vec<String> = stmt.column_names().into_iter().map(|s| s.to_string()).collect();
        let idx = |keys: &[&str]| names.iter().position(|n| keys.iter().any(|k| n.eq_ignore_ascii_case(k)));
        let id_i = idx(&["id", "uuid"]);
        let name_i = idx(&["username", "name"]);
        let access_i = idx(&["access_token", "accessToken"]);
        let refresh_i = idx(&["refresh_token", "refreshToken"]);
        let rows = stmt.query_map([], |row| {
            let get = |i: Option<usize>| i.and_then(|i| row.get::<_, Option<String>>(i).ok()).flatten();
            Ok((get(id_i), get(name_i), get(access_i), get(refresh_i)))
        });
        let mut added = 0usize;
        if let Ok(rows) = rows {
            for row in rows.flatten() {
                let (id, name, access, refresh) = row;
                let (Some(id), Some(name)) = (id, name) else { continue };
                let uuid = state::uuid_dash(&id);
                if self.state.accounts.iter().any(|a| a.uuid == uuid) { continue; }
                self.state.accounts.push(Account {
                    id: uuid::Uuid::new_v4().to_string(), kind: "microsoft".into(), name, uuid,
                    server: String::new(), expires_at: 0,
                    access_token: access.unwrap_or_default(), refresh_token: refresh.unwrap_or_default(),
                });
                added += 1;
            }
        }
        if added > 0 {
            if self.state.selected_account_id.is_empty() { self.state.selected_account_id = self.state.accounts[0].id.clone(); }
            self.save();
        }
        self.status = format!("已从 Modrinth App 导入账号：{} 个", added);
        self.push_log(self.status.clone());
    }

    fn import_accounts(&mut self, path: &Path) {
        // Modrinth App 的数据库是二进制 SQLite，必须先按文件名分流，不能先按 UTF-8 文本读取。
        if path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.eq_ignore_ascii_case("app.db")) {
            self.import_modrinth_db(path);
            return;
        }
        let text = match std::fs::read_to_string(path) {
            Ok(t) => t,
            Err(e) => {
                self.status = format!("读取账号文件失败：{e}");
                return;
            }
        };
        let value: serde_json::Value = match serde_json::from_str(&text) {
            Ok(v) => v,
            Err(_) => {
                self.status = "账号文件不是有效 JSON".into();
                return;
            }
        };
        let mut added = 0usize;
        let mut push_acc = |state: &mut AppState, acc: Account| {
            if state.accounts.iter().any(|a| a.uuid == acc.uuid) {
                return;
            }
            state.accounts.push(acc);
            added += 1;
        };
        if let Some(name) = value.get("LoginLegacyName").and_then(|v| v.as_str()) {
            if let Ok(name) = state::clean_name(name) {
                let acc = Account { id: uuid::Uuid::new_v4().to_string(), kind: "offline".into(), uuid: state::offline_uuid(&name), name, server: String::new(), expires_at: 0, access_token: "0".into(), refresh_token: String::new() };
                push_acc(&mut self.state, acc);
            }
        }
        let accounts = &value["accounts"];
        if let Some(arr) = accounts.as_array() {
            // HMCL accounts.json
            for item in arr {
                let kind = item["type"].as_str().unwrap_or("");
                let name = item["username"].as_str().or_else(|| item["name"].as_str()).unwrap_or("").to_string();
                let uuid = item["uuid"].as_str().unwrap_or("").to_string();
                if name.is_empty() || uuid.is_empty() {
                    continue;
                }
                let acc = if kind == "offline" {
                    Account {
                        id: uuid::Uuid::new_v4().to_string(),
                        kind: "offline".into(),
                        uuid: state::offline_uuid(&name),
                        name,
                        server: String::new(),
                        expires_at: 0,
                        access_token: "0".into(),
                        refresh_token: String::new(),
                    }
                } else {
                    Account {
                        id: uuid::Uuid::new_v4().to_string(),
                        kind: "microsoft".into(),
                        uuid: state::uuid_dash(&uuid),
                        name,
                        server: String::new(),
                        expires_at: 0,
                        access_token: item["token"].as_str().unwrap_or("").to_string(),
                        refresh_token: String::new(),
                    }
                };
                push_acc(&mut self.state, acc);
            }
        } else if let Some(obj) = accounts.as_object() {
            // 官方启动器 launcher_accounts.json
            for (_key, item) in obj {
                let profile = &item["profile"];
                let name = profile["name"].as_str().unwrap_or("").to_string();
                let uuid = profile["id"].as_str().or_else(|| item["uuid"].as_str()).unwrap_or("").to_string();
                if name.is_empty() || uuid.is_empty() {
                    continue;
                }
                let acc = Account {
                    id: uuid::Uuid::new_v4().to_string(),
                    kind: "microsoft".into(),
                    uuid: state::uuid_dash(&uuid),
                    name,
                    server: String::new(),
                    expires_at: 0,
                    access_token: item["accessToken"].as_str().unwrap_or("").to_string(),
                    refresh_token: String::new(),
                };
                push_acc(&mut self.state, acc);
            }
        }
        if added > 0 {
            if self.state.selected_account_id.is_empty() {
                self.state.selected_account_id = self.state.accounts[0].id.clone();
            }
            self.save();
        }
        self.status = format!("已导入账号：{} 个", added);
        self.push_log(self.status.clone());
    }

    fn selected_java_major(&self) -> Option<u32> {
        let id = self.state.settings.selected_version_id.trim();
        if id.is_empty() {
            return None;
        }
        minecraft::required_java_major(Path::new(&self.state.settings.game_dir), id).ok()
    }

    fn handle_key(&mut self, key: KeyEvent, rt: &Handle, tx: &Sender<AppEvent>) {
        if key.modifiers.contains(KeyModifiers::CONTROL) && key.code == KeyCode::Char('c') {
            self.should_quit = true;
            return;
        }
        if let Some(prompt) = self.redirect_prompt.take() {
            let approve = matches!(key.code, KeyCode::Char('y') | KeyCode::Char('Y') | KeyCode::Enter);
            let deny = matches!(key.code, KeyCode::Char('n') | KeyCode::Char('N') | KeyCode::Esc);
            if approve || deny {
                let _ = prompt.reply.send(approve);
                self.status = if approve { "已允许重定向".into() } else { "已取消重定向下载".into() };
            } else {
                self.redirect_prompt = Some(prompt);
            }
            return;
        }
        if self.modal.is_some() {
            self.handle_modal_key(key, rt, tx);
            return;
        }
        match key.code {
            KeyCode::Char('q') if key.modifiers.is_empty() => self.should_quit = true,
            KeyCode::Tab => self.page = (self.page + 1) % PAGES.len(),
            KeyCode::BackTab => self.page = (self.page + PAGES.len() - 1) % PAGES.len(),
            KeyCode::Char(c @ '1'..='9') => self.page = (c as u8 - b'1') as usize,
            KeyCode::Esc => {
                if self.page != 0 {
                    self.page = 0;
                }
            }
            KeyCode::Up => match self.page {
                1 => self.instance_index = self.instance_index.saturating_sub(1),
                2 => self.remote_index = self.remote_index.saturating_sub(1),
                3 => self.result_index = self.result_index.saturating_sub(1),
                4 => self.account_index = self.account_index.saturating_sub(1),
                5 => self.settings_index = self.settings_index.saturating_sub(1),
                7 => self.content_index = self.content_index.saturating_sub(1),
                _ => {}
            },
            KeyCode::Down => match self.page {
                1 => {
                    if self.instance_index + 1 < self.instances.len() {
                        self.instance_index += 1;
                    }
                }
                2 => {
                    if self.remote_index + 1 < self.remote_filtered.len() {
                        self.remote_index += 1;
                    }
                }
                3 => {
                    if self.result_index + 1 < self.results.len() {
                        self.result_index += 1;
                    }
                }
                4 => {
                    if self.account_index + 1 < self.state.accounts.len() {
                        self.account_index += 1;
                    }
                }
                5 => {
                    if self.settings_index < 5 {
                        self.settings_index += 1;
                    }
                }
                7 => {
                    if self.content_index + 1 < self.content_items.len() {
                        self.content_index += 1;
                    }
                }
                _ => {}
            },
            KeyCode::Char('r') if self.page == 0 || self.page == 1 => {
                self.refresh_instances();
                if self.page == 0 {
                    self.refresh_java();
                }
                self.status = format!("已刷新：{} 个已安装版本", self.instances.len());
            }
            KeyCode::Char('r') if self.page == 2 => self.start_manifest(rt, tx),
            KeyCode::Char('f') if self.page == 2 => {
                self.show_snapshots = !self.show_snapshots;
                self.rebuild_remote_filter();
                self.status = if self.show_snapshots {
                    "版本筛选：全部（含快照）".into()
                } else {
                    "版本筛选：仅正式版".into()
                };
            }
            KeyCode::Char('l') | KeyCode::Enter if self.page == 0 => self.start_launch(rt, tx),
            KeyCode::Char('s') if self.page == 0 => {
                if let Some(pid) = self.running_pid.take() {
                    minecraft::kill_process_tree(pid);
                    self.status = format!("已请求停止游戏（PID {pid}）");
                } else {
                    self.status = "当前没有运行中的游戏".into();
                }
            }
            KeyCode::Char('v') if self.page == 0 => {
                if !self.instances.is_empty() {
                    let cur = self
                        .instances
                        .iter()
                        .position(|v| v.id == self.state.settings.selected_version_id)
                        .unwrap_or(0);
                    let next = (cur + 1) % self.instances.len();
                    self.state.settings.selected_version_id = self.instances[next].id.clone();
                    self.instance_index = next;
                    self.save();
                    self.reload_content();
                    self.status = format!("已选择版本：{}", self.instances[next].id);
                }
            }
            KeyCode::Char('a') if self.page == 0 => {
                if !self.state.accounts.is_empty() {
                    let cur = self
                        .state
                        .accounts
                        .iter()
                        .position(|a| a.id == self.state.selected_account_id)
                        .unwrap_or(0);
                    let next = (cur + 1) % self.state.accounts.len();
                    self.state.selected_account_id = self.state.accounts[next].id.clone();
                    self.account_index = next;
                    self.save();
                    self.status = format!("已选择账号：{}", self.state.accounts[next].name);
                }
            }
            KeyCode::Enter if self.page == 1 => {
                if let Some(id) = self.instances.get(self.instance_index).map(|v| v.id.clone()) {
                    self.state.settings.selected_version_id = id.clone();
                    self.save();
                    self.reload_content();
                    self.status = format!("已选择版本：{id}");
                }
            }
            KeyCode::Char('f') if self.page == 1 => {
                if self.busy {
                    self.status = "已有任务进行中…".into();
                } else if let Some(v) = self.instances.get(self.instance_index).cloned() {
                    self.busy = true;
                    self.status = format!("准备为 {} 安装 Fabric…", v.mc_version);
                    let tx2 = tx.clone();
                    let mirror = self.state.settings.download_mirror.clone();
                    let game_dir = PathBuf::from(&self.state.settings.game_dir);
                    let max_concurrent = self.state.settings.max_concurrent;
                    let mc = v.mc_version.clone();
                    rt.spawn(async move {
                        let res = async {
                            let client = net::client()?;
                            let ptx = tx2.clone();
                            let progress: minecraft::Progress = Arc::new(move |msg| {
                                let _ = ptx.send(AppEvent::Status(msg));
                            });
                            let id = minecraft::install_fabric(&client, &mirror, &game_dir, &mc, max_concurrent, progress).await?;
                            Ok::<String, String>(id)
                        }
                        .await;
                        match res {
                            Ok(id) => {
                                let _ = tx2.send(AppEvent::Installed(Ok(format!("Fabric 安装完成：{id}"))));
                                let _ = tx2.send(AppEvent::SelectVersion(id));
                            }
                            Err(e) => {
                                let _ = tx2.send(AppEvent::Installed(Err(e)));
                            }
                        }
                    });
                }
            }
            KeyCode::Enter if self.page == 2 => self.start_install(rt, tx),
            KeyCode::Char('g') | KeyCode::Char('n') if self.page == 1 => {
                let loader = if key.code == KeyCode::Char('g') { "forge" } else { "neoforge" };
                if self.busy {
                    self.status = "已有任务进行中…".into();
                } else if let Some(v) = self.instances.get(self.instance_index).cloned() {
                    self.busy = true;
                    self.status = format!("准备为 {} 安装 {}…", v.mc_version, loader);
                    let tx2 = tx.clone();
                    let settings = self.state.settings.clone();
                    let data_root = self.data_root.clone();
                    let mc = v.mc_version.clone();
                    let loader = loader.to_string();
                    rt.spawn(async move {
                        let ptx = tx2.clone();
                        let progress: minecraft::Progress = Arc::new(move |msg| {
                            let _ = ptx.send(AppEvent::Status(msg));
                        });
                        match minecraft::install_forge_like(&settings, &data_root, &mc, &loader, progress).await {
                            Ok(id) => {
                                let _ = tx2.send(AppEvent::Installed(Ok(format!("{loader} 安装完成：{id}"))));
                                let _ = tx2.send(AppEvent::SelectVersion(id));
                            }
                            Err(e) => {
                                let _ = tx2.send(AppEvent::Installed(Err(e)));
                            }
                        }
                    });
                }
            }
            KeyCode::Char(' ') if self.page == 7 => {
                if let Some(item) = self.content_items.get(self.content_index).cloned() {
                    let new_name = if item.enabled {
                        format!("{}.disabled", item.name)
                    } else {
                        item.name.trim_end_matches(".disabled").to_string()
                    };
                    let new_path = item.path.with_file_name(&new_name);
                    match std::fs::rename(&item.path, &new_path) {
                        Ok(()) => {
                            self.status = format!("{} {} -> {}", item.kind, item.name, new_name);
                            self.reload_content();
                        }
                        Err(e) => self.status = format!("重命名失败：{e}"),
                    }
                }
            }
            KeyCode::Char('d') if self.page == 7 => {
                if let Some(item) = self.content_items.get(self.content_index).cloned() {
                    match std::fs::remove_file(&item.path) {
                        Ok(()) => {
                            self.status = format!("已删除 {}：{}", item.kind, item.name);
                            self.reload_content();
                        }
                        Err(e) => self.status = format!("删除失败：{e}"),
                    }
                }
            }
            KeyCode::Char('r') if self.page == 7 => {
                self.reload_content();
                self.status = format!("已刷新实例内容：{} 项", self.content_items.len());
            }
            KeyCode::Char('e') if self.page == 7 => {
                self.open_modal("导出整合包（.mrpack 保存路径）", vec![("输出路径", String::new(), false)], ModalAction::ExportPack);
            }
            KeyCode::Char('p') if self.page == 7 => {
                let dir = self.instance_dir();
                match modrinth::pack_source(&dir) {
                    None => self.status = "当前实例没有记录整合包来源，无法更新".into(),
                    Some(src) if !src.is_file() => self.status = format!("整合包源文件不存在：{}", src.display()),
                    Some(src) => {
                        if self.busy { self.status = "已有任务进行中…".into(); }
                        else {
                            self.busy = true;
                            self.status = "正在从源整合包更新（生成新实例）…".into();
                            let tx2 = tx.clone();
                            let mirror = self.state.settings.download_mirror.clone();
                            let game_dir = PathBuf::from(&self.state.settings.game_dir);
                            let max_concurrent = self.state.settings.max_concurrent;
                            rt.spawn(async move {
                                let ptx = tx2.clone();
                                let progress: minecraft::Progress = Arc::new(move |msg| { let _ = ptx.send(AppEvent::Status(msg)); });
                                match minecraft::import_mrpack(&mirror, &game_dir, &src, max_concurrent, progress).await {
                                    Ok(id) => { let _ = tx2.send(AppEvent::Installed(Ok(format!("整合包更新完成：{id}")))); let _ = tx2.send(AppEvent::SelectVersion(id)); }
                                    Err(e) => { let _ = tx2.send(AppEvent::Installed(Err(e))); }
                                }
                            });
                        }
                    }
                }
            }
            KeyCode::Char('u') if self.page == 7 => {
                if self.busy {
                    self.status = "已有任务进行中…".into();
                } else {
                    self.busy = true;
                    self.status = "正在检查已安装资源更新…".into();
                    let tx2 = tx.clone();
                    let game_dir = PathBuf::from(&self.state.settings.game_dir);
                    let version_id = self.state.settings.selected_version_id.clone();
                    rt.spawn(async move {
                        let ptx = tx2.clone();
                        let progress = move |msg: String| {
                            let _ = ptx.send(AppEvent::Status(msg));
                        };
                        let res = modrinth::check_and_apply_updates(&game_dir, &version_id, progress).await;
                        let _ = tx2.send(AppEvent::UpdatesDone(res));
                    });
                }
            }
            KeyCode::Char('i') if self.page == 1 => {
                self.open_modal(
                    "导入 Modrinth 整合包（.mrpack 路径）",
                    vec![("整合包 .mrpack 文件路径", String::new(), false)],
                    ModalAction::ImportModpack,
                );
            }
            KeyCode::Char('t') if self.page == 3 => {
                self.search_type = (self.search_type + 1) % 3;
                self.status = format!("资源类型：{}", search_type_label(self.search_type));
            }
            KeyCode::Char('/') if self.page == 3 => {
                self.open_modal(
                    &format!("搜索资源（{}）", search_type_label(self.search_type)),
                    vec![("关键词", self.search_query.clone(), false)],
                    ModalAction::Search,
                );
            }
            KeyCode::Enter | KeyCode::Char('i') if self.page == 3 => {
                self.start_resource_install(rt, tx)
            }
            KeyCode::Enter if self.page == 4 => {
                if let Some(a) = self.state.accounts.get(self.account_index) {
                    self.state.selected_account_id = a.id.clone();
                    self.save();
                    self.status = format!("已选择账号：{}", a.name);
                }
            }
            KeyCode::Char('a') if self.page == 4 => {
                self.open_modal("添加离线账号", vec![("用户名", String::new(), false)], ModalAction::Offline);
            }
            KeyCode::Char('m') if self.page == 4 => self.start_microsoft_login(rt, tx),
            KeyCode::Char('i') if self.page == 4 => {
                self.open_modal(
                    "导入账号文件（HMCL / 官方 / PCL2 JSON 或 Modrinth app.db）",
                    vec![("文件路径（HMCL/官方/PCL2 JSON 或 Modrinth app.db）", String::new(), false)],
                    ModalAction::ImportAccounts,
                );
            }
            KeyCode::Char('c') if self.page == 6 => {
                self.open_modal("反馈：发送邮箱验证码", vec![("邮箱", String::new(), false)], ModalAction::FeedbackCode);
            }
            KeyCode::Char('f') if self.page == 6 => {
                self.open_modal(
                    "提交反馈",
                    vec![("邮箱", String::new(), false), ("验证码", String::new(), false), ("标题", String::new(), false), ("描述", String::new(), false)],
                    ModalAction::FeedbackSubmit,
                );
            }
            KeyCode::Char('a') if self.page == 6 => {
                self.status = "正在获取公告…".into();
                let tx2 = tx.clone();
                rt.spawn(async move {
                    let res = async {
                        let client = net::client()?;
                        let value = net::http_get_json(
                            &client,
                            "https://hcmcl.johnnyblog.top/api.php?action=announcement",
                        )
                        .await?;
                        let list = value
                            .as_array()
                            .cloned()
                            .or_else(|| value.get("announcements").and_then(serde_json::Value::as_array).cloned())
                            .unwrap_or_default();
                        let mut lines = Vec::new();
                        for item in list {
                            let title = item["title"].as_str().unwrap_or("");
                            let content = item["content"].as_str().unwrap_or("");
                            if !title.is_empty() {
                                lines.push(format!("{}：{}", title, content.replace('\n', " ")));
                            }
                        }
                        if lines.is_empty() {
                            Ok("暂无公告".to_string())
                        } else {
                            Ok(lines.join("\n"))
                        }
                    }
                    .await;
                    let _ = tx2.send(AppEvent::Announcements(res));
                });
            }
            KeyCode::Char('y') if self.page == 4 => {
                self.open_modal(
                    "Yggdrasil 外置登录",
                    vec![
                        ("认证服务器", "https://littleskin.cn/api/yggdrasil".into(), false),
                        ("邮箱", String::new(), false),
                        ("密码", String::new(), true),
                    ],
                    ModalAction::Yggdrasil,
                );
            }
            KeyCode::Char('d') if self.page == 4 => {
                if let Some(a) = self.state.accounts.get(self.account_index).cloned() {
                    let name = a.name.clone();
                    self.state.accounts.retain(|x| x.id != a.id);
                    if self.state.selected_account_id == a.id {
                        self.state.selected_account_id =
                            self.state.accounts.first().map(|x| x.id.clone()).unwrap_or_default();
                    }
                    if self.account_index >= self.state.accounts.len() {
                        self.account_index = self.state.accounts.len().saturating_sub(1);
                    }
                    self.save();
                    self.status = format!("已删除账号：{name}");
                }
            }
            KeyCode::Enter if self.page == 5 => match self.settings_index {
                0 => self.open_modal(
                    "游戏目录",
                    vec![("目录", self.state.settings.game_dir.clone(), false)],
                    ModalAction::EditGameDir,
                ),
                1 => self.open_modal(
                    "内存（MB）",
                    vec![("MB", self.state.settings.memory_mb.to_string(), false)],
                    ModalAction::EditMemory,
                ),
                2 => self.open_modal(
                    "Java 路径（留空自动检测）",
                    vec![("java 可执行文件", self.state.settings.java_path.clone(), false)],
                    ModalAction::EditJavaPath,
                ),
                3 => {
                    self.state.settings.download_mirror = if self.state.settings.download_mirror == "bmclapi" {
                        "official".into()
                    } else {
                        "bmclapi".into()
                    };
                    self.save();
                    self.status = format!(
                        "下载镜像：{}",
                        if self.state.settings.download_mirror == "bmclapi" { "BMCLAPI" } else { "Mojang 官方" }
                    );
                }
                4 => self.open_modal(
                    "最大并发下载数",
                    vec![("并发数", self.state.settings.max_concurrent.to_string(), false)],
                    ModalAction::EditConcurrency,
                ),
                5 => {
                    if self.busy {
                        self.status = "已有任务进行中…".into();
                    } else {
                        let major = self.selected_java_major().unwrap_or(21);
                        self.busy = true;
                        self.status = format!("准备下载安装 Java {major}…");
                        let tx2 = tx.clone();
                        let root = self.data_root.clone();
                        rt.spawn(async move {
                            let ptx = tx2.clone();
                            let progress: minecraft::Progress = Arc::new(move |msg| {
                                let _ = ptx.send(AppEvent::Status(msg));
                            });
                            let res = minecraft::install_java(&root, major, progress).await;
                            let _ = tx2.send(AppEvent::JavaInstalled(res));
                        });
                    }
                }
                _ => {}
            },
            KeyCode::Char('c') | KeyCode::Char('j') if self.page == 8 => {
                if self.mp.is_some() {
                    self.status = "已在联机房间中，先按 s 离开".into();
                } else {
                    self.open_modal(
                        if key.code == KeyCode::Char('c') { "创建联机房间" } else { "加入联机房间" },
                        vec![("房间码", String::new(), false), ("昵称", self.selected_account().map(|a| a.name.clone()).unwrap_or_else(|| "player".into()), false)],
                        ModalAction::MpJoin,
                    );
                }
            }
            KeyCode::Char('s') if self.page == 8 => {
                if let Some(session) = self.mp.take() {
                    session.leave();
                    self.status = format!("已离开联机房间 {}", session.room());
                } else { self.status = "当前不在联机房间".into(); }
            }
            KeyCode::Char('m') if self.page == 8 => {
                if self.mp.is_some() {
                    self.open_modal("发送联机消息", vec![("消息", String::new(), false)], ModalAction::MpChat);
                } else { self.status = "请先创建或加入房间".into(); }
            }
            _ => {}
        }
    }

    fn handle_modal_key(&mut self, key: KeyEvent, rt: &Handle, tx: &Sender<AppEvent>) {
        let Some(modal) = self.modal.as_mut() else {
            return;
        };
        match key.code {
            KeyCode::Esc => {
                self.modal = None;
            }
            KeyCode::Tab | KeyCode::Down => {
                if !modal.fields.is_empty() {
                    modal.focus = (modal.focus + 1) % modal.fields.len();
                }
            }
            KeyCode::BackTab | KeyCode::Up => {
                if !modal.fields.is_empty() {
                    modal.focus = (modal.focus + modal.fields.len() - 1) % modal.fields.len();
                }
            }
            KeyCode::Enter => {
                if modal.focus + 1 < modal.fields.len() {
                    modal.focus += 1;
                } else {
                    self.submit_modal(rt, tx);
                }
            }
            KeyCode::Backspace => {
                if let Some(field) = modal.fields.get_mut(modal.focus) {
                    field.1.pop();
                }
            }
            KeyCode::Char(c) => {
                if let Some(field) = modal.fields.get_mut(modal.focus) {
                    if field.1.chars().count() < 512 {
                        field.1.push(c);
                    }
                }
            }
            _ => {}
        }
    }
}

fn page_title(idx: usize) -> String {
    format!(" {} {} ", idx + 1, PAGES[idx])
}

fn draw(f: &mut Frame, app: &App) {
    let area = f.area();
    let chunks = Layout::vertical([
        Constraint::Length(3),
        Constraint::Min(0),
        Constraint::Length(4),
    ])
    .split(area);
    let tabs: Vec<Line> = PAGES
        .iter()
        .enumerate()
        .map(|(i, _)| Line::from(page_title(i)))
        .collect();
    let tabs_widget = ratatui::widgets::Tabs::new(tabs)
        .select(app.page)
        .divider("|")
        .style(Style::default().fg(Color::Gray))
        .highlight_style(
            Style::default()
                .fg(Color::Cyan)
                .add_modifier(Modifier::BOLD | Modifier::UNDERLINED),
        )
        .block(Block::default().borders(Borders::ALL).title(" HCMCL CLI "));
    f.render_widget(tabs_widget, chunks[0]);

    match app.page {
        0 => draw_home(f, app, chunks[1]),
        1 => draw_instances(f, app, chunks[1]),
        2 => draw_versions(f, app, chunks[1]),
        3 => draw_resources(f, app, chunks[1]),
        4 => draw_accounts(f, app, chunks[1]),
        5 => draw_settings(f, app, chunks[1]),
        6 => draw_about(f, app, chunks[1]),
        7 => draw_content(f, app, chunks[1]),
        _ => draw_mp(f, app, chunks[1]),
    }

    let mut status_lines = vec![Line::from(Span::styled(
        format!(" {} ", app.status),
        Style::default().fg(Color::Yellow),
    ))];
    if let Some(last) = app.logs.back() {
        status_lines.push(Line::from(Span::styled(
            format!(" › {}", last),
            Style::default().fg(Color::DarkGray),
        )));
    }
    let help: &str = match app.page {
        0 => " l/Enter 启动   s 停止   v 切版本   a 切账号   r 刷新   Tab 切页   q 退出",
        1 => " ↑↓ 选择   Enter 设当前版本   f Fabric   g Forge   n NeoForge   i 导入整合包   r 刷新",
        2 => " ↑↓ 选择   Enter 安装   r 拉取清单   f 正式版/全部   Tab 切页   q 退出",
        3 => " / 搜索   t 切类型   ↑↓ 选择   Enter 安装到当前实例   Tab 切页   q 退出",
        4 => " ↑↓ 选择   Enter 选中   a 离线   m 微软   y Yggdrasil   i 导入账号   d 删除   Tab 切页",
        5 => " ↑↓ 选择   Enter 编辑/切换   Tab 切页   q 退出",
        7 => " ↑↓ 选择   空格 启停   d 删除   u 检查更新   e 导出整合包   p 更新整合包   r 刷新   Tab 切页",
        8 => " c/j 创建或加入房间   s 离开   m 发送消息   Tab 切页   q 退出",
        _ => " Tab 切页   a 公告   c 发送反馈验证码   f 提交反馈   q 退出",
    };
    status_lines.push(Line::from(Span::styled(help, Style::default().fg(Color::Gray))));
    let status_block = Paragraph::new(Text::from(status_lines))
        .wrap(Wrap { trim: true })
        .block(Block::default().borders(Borders::ALL));
    f.render_widget(status_block, chunks[2]);

    if let Some(modal) = &app.modal {
        draw_modal(f, modal, area);
    }
    if let Some(prompt) = &app.redirect_prompt {
        let rect = centered_rect(70, 7, area);
        f.render_widget(Clear, rect);
        let p = Paragraph::new(Text::from(vec![
            Line::from(Span::styled("下载请求发生重定向，是否允许继续？", Style::default().fg(Color::Yellow).add_modifier(Modifier::BOLD))),
            Line::from(format!("原地址：{}", prompt.from)),
            Line::from(format!("新地址：{}", prompt.to)),
            Line::from("同一目标主机本次运行只询问一次。按 y / Enter 允许，按 n / Esc 取消。"),
        ]))
        .wrap(Wrap { trim: false })
        .block(Block::default().borders(Borders::ALL).title(" 重定向确认 "));
        f.render_widget(p, rect);
    }
}

fn centered_rect(percent_x: u16, height: u16, area: Rect) -> Rect {
    let width = area.width * percent_x / 100;
    let x = area.x + (area.width.saturating_sub(width)) / 2;
    let h = height.min(area.height);
    let y = area.y + (area.height.saturating_sub(h)) / 2;
    Rect::new(x, y, width, h)
}

fn draw_modal(f: &mut Frame, modal: &InputModal, area: Rect) {
    let height = (modal.fields.len() as u16 + 4).max(6);
    let rect = centered_rect(60, height, area);
    f.render_widget(Clear, rect);
    let mut lines = Vec::new();
    for (i, (label, value, secret)) in modal.fields.iter().enumerate() {
        let shown = if *secret { "•".repeat(value.chars().count()) } else { value.clone() };
        let marker = if i == modal.focus { "▶ " } else { "  " };
        let style = if i == modal.focus {
            Style::default().fg(Color::Cyan).add_modifier(Modifier::BOLD)
        } else {
            Style::default()
        };
        lines.push(Line::from(Span::styled(
            format!("{marker}{label}: {shown}▌"),
            style,
        )));
    }
    lines.push(Line::from(Span::styled(
        "Tab 切换字段   Enter 下一步/提交   Esc 取消",
        Style::default().fg(Color::DarkGray),
    )));
    let block = Paragraph::new(Text::from(lines))
        .wrap(Wrap { trim: false })
        .block(Block::default().borders(Borders::ALL).title(format!(" {} ", modal.title)));
    f.render_widget(block, rect);
}

fn draw_home(f: &mut Frame, app: &App, area: Rect) {
    let chunks = Layout::vertical([Constraint::Length(9), Constraint::Min(0)]).split(area);
    let settings = &app.state.settings;
    let account = app
        .selected_account()
        .map(|a| format!("{}（{}）", a.name, a.kind))
        .unwrap_or_else(|| "未登录".into());
    let selected = app
        .instances
        .iter()
        .find(|v| v.id == settings.selected_version_id)
        .map(|v| format!("{}  [{} / MC {}]", v.id, v.loader, v.mc_version))
        .unwrap_or_else(|| if settings.selected_version_id.is_empty() { "未选择".into() } else { settings.selected_version_id.clone() });
    let java = app.java_text.clone();
    let state_line = if app.running_pid.is_some() {
        "运行中".to_string()
    } else if app.launching {
        "正在启动".to_string()
    } else {
        "空闲".to_string()
    };
    let lines = vec![
        Line::from(vec![Span::styled("账号：", Style::default().fg(Color::Gray)), Span::raw(account)]),
        Line::from(vec![Span::styled("版本：", Style::default().fg(Color::Gray)), Span::raw(selected)]),
        Line::from(vec![Span::styled("目录：", Style::default().fg(Color::Gray)), Span::raw(settings.game_dir.clone())]),
        Line::from(vec![Span::styled("内存：", Style::default().fg(Color::Gray)), Span::raw(format!("{} MB", settings.memory_mb))]),
        Line::from(vec![Span::styled("镜像：", Style::default().fg(Color::Gray)), Span::raw(if settings.download_mirror == "bmclapi" { "BMCLAPI" } else { "Mojang 官方" })]),
        Line::from(vec![Span::styled("Java：", Style::default().fg(Color::Gray)), Span::raw(java)]),
        Line::from(vec![Span::styled("状态：", Style::default().fg(Color::Gray)), Span::raw(state_line)]),
    ];
    let info = Paragraph::new(Text::from(lines))
        .wrap(Wrap { trim: true })
        .block(Block::default().borders(Borders::ALL).title(" 启动面板 "));
    f.render_widget(info, chunks[0]);

    let start = app.logs.len().saturating_sub(chunks[1].height.saturating_sub(2) as usize);
    let log_lines: Vec<Line> = app
        .logs
        .iter()
        .skip(start)
        .map(|l| Line::from(l.clone()))
        .collect();
    let logs = Paragraph::new(Text::from(log_lines))
        .wrap(Wrap { trim: false })
        .block(Block::default().borders(Borders::ALL).title(" 日志 "));
    f.render_widget(logs, chunks[1]);
}

fn list_widget<'a>(items: Vec<ListItem<'a>>, title: &str) -> List<'a> {
    List::new(items)
        .block(Block::default().borders(Borders::ALL).title(title.to_string()))
        .highlight_style(
            Style::default()
                .fg(Color::Black)
                .bg(Color::Cyan)
                .add_modifier(Modifier::BOLD),
        )
        .highlight_symbol("▶ ")
        .highlight_spacing(ratatui::widgets::HighlightSpacing::Always)
}

fn draw_instances(f: &mut Frame, app: &App, area: Rect) {
    let items: Vec<ListItem> = app
        .instances
        .iter()
        .map(|v| {
            let mark = if v.id == app.state.settings.selected_version_id { "● " } else { "  " };
            ListItem::new(format!(
                "{mark}{}  [{}]  MC {}  ({})",
                v.id,
                v.loader,
                v.mc_version,
                v.dir.display()
            ))
        })
        .collect();
    if items.is_empty() {
        let p = Paragraph::new("还没有安装任何版本。请到「版本下载」页按 r 获取清单，Enter 安装原版。")
            .wrap(Wrap { trim: true })
            .block(Block::default().borders(Borders::ALL).title(" 已安装实例 "));
        f.render_widget(p, area);
        return;
    }
    let list = list_widget(items, &format!(" 已安装实例（{}） ", app.instances.len()));
    let mut state = ratatui::widgets::ListState::default();
    state.select(Some(app.instance_index.min(app.instances.len().saturating_sub(1))));
    f.render_stateful_widget(list, area, &mut state);
}

fn draw_versions(f: &mut Frame, app: &App, area: Rect) {
    let chunks = Layout::vertical([Constraint::Length(3), Constraint::Min(0)]).split(area);
    let filter = if app.show_snapshots { "全部" } else { "仅正式版" };
    let head = Paragraph::new(format!(
        "筛选：{filter}　已缓存：{}　{}",
        app.remote_versions.len(),
        if app.remote_loading { "加载中…" } else { "按 r 刷新清单" }
    ))
    .block(Block::default().borders(Borders::ALL).title(" 版本清单 "));
    f.render_widget(head, chunks[0]);
    let items: Vec<ListItem> = app
        .remote_filtered
        .iter()
        .filter_map(|&i| app.remote_versions.get(i))
        .map(|v| {
            let installed = app.instances.iter().any(|x| x.id == v.id);
            let tag = match v.kind.as_str() {
                "release" => "正式版",
                "snapshot" => "快照",
                "old_beta" => "旧 beta",
                "old_alpha" => "旧 alpha",
                _ => "其它",
            };
            ListItem::new(format!(
                "{}{}  [{}]  {}",
                if installed { "● " } else { "  " },
                v.id,
                tag,
                if installed { "已安装" } else { "" }
            ))
        })
        .collect();
    if items.is_empty() {
        let p = Paragraph::new("暂无清单。按 r 从 Mojang / BMCLAPI 获取版本清单。")
            .block(Block::default().borders(Borders::ALL).title(" 版本下载 "));
        f.render_widget(p, chunks[1]);
        return;
    }
    let list = List::new(items)
        .block(Block::default().borders(Borders::ALL).title(" 版本下载 "))
        .highlight_style(Style::default().fg(Color::Black).bg(Color::Cyan).add_modifier(Modifier::BOLD))
        .highlight_symbol("▶ ")
        .highlight_spacing(ratatui::widgets::HighlightSpacing::Always);
    let mut state = ratatui::widgets::ListState::default();
    state.select(Some(app.remote_index.min(app.remote_filtered.len().saturating_sub(1))));
    f.render_stateful_widget(list, chunks[1], &mut state);
}

fn draw_resources(f: &mut Frame, app: &App, area: Rect) {
    let chunks = Layout::vertical([Constraint::Length(3), Constraint::Min(0)]).split(area);
    let head = Paragraph::new(format!(
        "类型：{}　关键词：{}　{}",
        search_type_label(app.search_type),
        if app.search_query.is_empty() { "（按 / 搜索）" } else { &app.search_query },
        if app.searching { "搜索中…" } else { "" }
    ))
    .block(Block::default().borders(Borders::ALL).title(" Modrinth 资源 "));
    f.render_widget(head, chunks[0]);
    let items: Vec<ListItem> = app
        .results
        .iter()
        .map(|h| {
            let desc: String = h.description.chars().take(100).collect();
            ListItem::new(vec![
                Line::from(vec![
                    Span::styled(h.title.clone(), Style::default().fg(Color::White).add_modifier(Modifier::BOLD)),
                    Span::raw(format!("  ↓{}", h.downloads)),
                ]),
                Line::from(Span::styled(format!("    {}", desc.replace('\n', " ")), Style::default().fg(Color::DarkGray))),
            ])
        })
        .collect();
    if items.is_empty() {
        let p = Paragraph::new("按 / 输入关键词搜索 Modrinth（可先按 t 切换 模组 / 资源包 / 光影）。")
            .wrap(Wrap { trim: true })
            .block(Block::default().borders(Borders::ALL).title(" 搜索结果 "));
        f.render_widget(p, chunks[1]);
        return;
    }
    let list = List::new(items)
        .block(Block::default().borders(Borders::ALL).title(" 搜索结果 "))
        .highlight_style(Style::default().bg(Color::Cyan).fg(Color::Black))
        .highlight_symbol("▶ ")
        .highlight_spacing(ratatui::widgets::HighlightSpacing::Always);
    let mut state = ratatui::widgets::ListState::default();
    state.select(Some(app.result_index.min(app.results.len().saturating_sub(1))));
    f.render_stateful_widget(list, chunks[1], &mut state);
}

fn draw_accounts(f: &mut Frame, app: &App, area: Rect) {
    let mut lines: Vec<Line> = Vec::new();
    if let Some((code, url)) = &app.device_code {
        lines.push(Line::from(Span::styled(
            format!("Microsoft 登录：打开 {url} 输入代码 {code}"),
            Style::default().fg(Color::Yellow).add_modifier(Modifier::BOLD),
        )));
    }
    if app.state.accounts.is_empty() {
        lines.push(Line::from("暂无账号。按 a 添加离线账号，m 微软登录，y 外置登录。"));
    }
    for (i, a) in app.state.accounts.iter().enumerate() {
        let selected = if a.id == app.state.selected_account_id { "●" } else { " " };
        let cursor = if i == app.account_index { "▶" } else { " " };
        let kind = match a.kind.as_str() {
            "microsoft" => "微软",
            "yggdrasil" => "外置",
            "offline" => "离线",
            other => other,
        };
        let server = if a.server.is_empty() { String::new() } else { format!(" @ {}", a.server) };
        lines.push(Line::from(format!(
            "{cursor} {selected} {}  [{}]  UUID {}{}",
            a.name, kind, a.uuid, server
        )));
    }
    let p = Paragraph::new(Text::from(lines))
        .wrap(Wrap { trim: true })
        .block(Block::default().borders(Borders::ALL).title(" 账号 "));
    f.render_widget(p, area);
}

fn draw_settings(f: &mut Frame, app: &App, area: Rect) {
    let s = &app.state.settings;
    let rows: [(&str, String); 6] = [
        ("游戏目录", s.game_dir.clone()),
        ("内存（MB）", s.memory_mb.to_string()),
        ("Java 路径", if s.java_path.is_empty() { "（自动检测）".into() } else { s.java_path.clone() }),
        ("下载镜像", if s.download_mirror == "bmclapi" { "BMCLAPI".into() } else { "Mojang 官方".into() }),
        ("最大并发", s.max_concurrent.to_string()),
        ("自动下载 Java", "Enter 安装所选版本所需 Java（Adoptium）".into()),
    ];
    let mut lines = Vec::new();
    for (i, (k, v)) in rows.iter().enumerate() {
        let style = if i == app.settings_index {
            Style::default().fg(Color::Cyan).add_modifier(Modifier::BOLD)
        } else {
            Style::default()
        };
        let marker = if i == app.settings_index { "▶ " } else { "  " };
        lines.push(Line::from(Span::styled(format!("{marker}{k}：{v}"), style)));
    }
    lines.push(Line::from(""));
    lines.push(Line::from(Span::styled(
        "BA 主题、皮肤、3D 模型、HUD/歌词、自定义主页渲染等桌面专属功能不在纯 TUI 中提供。",
        Style::default().fg(Color::DarkGray),
    )));
    lines.push(Line::from(Span::styled(
        "本工具没有启动器自动更新；升级请使用 npm 重新安装。",
        Style::default().fg(Color::DarkGray),
    )));
    let p = Paragraph::new(Text::from(lines))
        .wrap(Wrap { trim: true })
        .block(Block::default().borders(Borders::ALL).title(" 设置 "));
    f.render_widget(p, area);
}

fn draw_content(f: &mut Frame, app: &App, area: Rect) {
    let chunks = Layout::vertical([Constraint::Length(3), Constraint::Min(0)]).split(area);
    let head = Paragraph::new(format!(
        "实例目录：{}　共 {} 项",
        app.instance_dir().display(),
        app.content_items.len()
    ))
    .block(Block::default().borders(Borders::ALL).title(" 实例内容（模组 / 资源包 / 光影） "));
    f.render_widget(head, chunks[0]);
    let items: Vec<ListItem> = app
        .content_items
        .iter()
        .map(|it| {
            let state = if it.enabled { "启用" } else { "禁用" };
            let kb = if it.size >= 1024 * 1024 {
                format!("{:.2} MB", it.size as f64 / 1048576.0)
            } else {
                format!("{} KB", it.size / 1024)
            };
            ListItem::new(format!("[{}] {}  {}  {}", it.kind, state, it.name, kb))
        })
        .collect();
    if items.is_empty() {
        let p = Paragraph::new("当前实例没有模组 / 资源包 / 光影。到「资源下载」页搜索并安装后会出现在这里。")
            .wrap(Wrap { trim: true })
            .block(Block::default().borders(Borders::ALL).title(" 内容 "));
        f.render_widget(p, chunks[1]);
        return;
    }
    let list = List::new(items)
        .block(Block::default().borders(Borders::ALL).title(" 内容 "))
        .highlight_style(Style::default().fg(Color::Black).bg(Color::Cyan).add_modifier(Modifier::BOLD))
        .highlight_symbol("▶ ")
        .highlight_spacing(ratatui::widgets::HighlightSpacing::Always);
    let mut st = ratatui::widgets::ListState::default();
    st.select(Some(app.content_index.min(app.content_items.len().saturating_sub(1))));
    f.render_stateful_widget(list, chunks[1], &mut st);
}

fn draw_mp(f: &mut Frame, app: &App, area: Rect) {
    let chunks = Layout::vertical([Constraint::Length(4), Constraint::Min(0)]).split(area);
    let info = match &app.mp {
        Some(s) => format!("房间：{}　昵称：{}　（局域网 UDP 广播端口 25577；跨公网需端口映射/VPN）", s.room(), s.user()),
        None => "未加入房间。按 c 创建或 j 加入（输入相同房间码即可在同一局域网内互相发现并聊天）。".into(),
    };
    let head = Paragraph::new(info).wrap(Wrap { trim: true }).block(Block::default().borders(Borders::ALL).title(" 联机房间 "));
    f.render_widget(head, chunks[0]);
    let mut lines: Vec<Line> = app.mp_log.iter().map(|l| Line::from(l.clone())).collect();
    if lines.is_empty() { lines.push(Line::from("暂无消息")); }
    let body = Paragraph::new(Text::from(lines)).wrap(Wrap { trim: false }).block(Block::default().borders(Borders::ALL).title(" 聊天 "));
    f.render_widget(body, chunks[1]);
}

fn draw_about(f: &mut Frame, app: &App, area: Rect) {
    let lines = vec![
        Line::from(Span::styled(
            format!("HCMCL CLI v{}", APP_VERSION),
            Style::default().fg(Color::Cyan).add_modifier(Modifier::BOLD),
        )),
        Line::from("HungerCat MineCraft Launcher 的纯终端（TUI）版本。"),
        Line::from("GPL-3.0-or-later · 无启动器自动更新"),
        Line::from(""),
        Line::from("已实现：离线 / 微软设备码 / Yggdrasil 登录、版本清单、原版安装、Fabric / Forge / NeoForge 安装、Java 自动检测与下载、Modrinth 资源下载、整合包导入导出与启动。"),
        Line::from("数据目录：独立默认目录，可用 --data-dir 指向桌面版数据目录读取设置。"),
        Line::from(format!("当前数据根：{}", app.data_root.display())),
        Line::from(""),
        Line::from("桌面专属的皮肤/主题、3D 模型、HUD、弹幕、AI 语音/悬浮球、自定义主页渲染与 Android 不在 TUI 范围。"),
    ];
    let p = Paragraph::new(Text::from(lines))
        .wrap(Wrap { trim: true })
        .block(Block::default().borders(Borders::ALL).title(" 关于 "));
    f.render_widget(p, area);
}

fn print_help() {
    println!(
        "hcmcl-cli {APP_VERSION} — HungerCat MineCraft Launcher (pure TUI)\n\
         \n\
         用法：hcmcl-cli [--data-dir <目录>] [--version]\n\
         \n\
         选项：\n\
           --data-dir <目录>   指定数据目录（默认使用独立 hcmcl-cli 数据目录；\n\
                               也可指向桌面版 HCMCL 数据目录读取设置）\n\
           -V, --version       显示版本号\n\
           -h, --help          显示帮助\n\
         \n\
         说明：纯终端 TUI，按 Tab / 数字键 1–9 切换页面，q 或 Ctrl+C 退出。\n\
         本工具没有启动器自动更新。"
    );
}

fn main() -> io::Result<()> {
    let mut data_dir: Option<String> = None;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--version" | "-V" => {
                println!("hcmcl-cli {APP_VERSION}");
                return Ok(());
            }
            "--help" | "-h" => {
                print_help();
                return Ok(());
            }
            "--data-dir" => {
                data_dir = args.next();
                if data_dir.is_none() {
                    eprintln!("--data-dir 需要一个目录参数");
                    std::process::exit(2);
                }
            }
            other => {
                eprintln!("未知参数：{other}（使用 --help 查看帮助）");
                std::process::exit(2);
            }
        }
    }
    let root = state::data_root(data_dir);
    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()?;
    let (tx, rx): (Sender<AppEvent>, Receiver<AppEvent>) = mpsc::channel();
    let mut app = App::new(root);
    app.push_log(format!("HCMCL CLI {APP_VERSION} 已启动（无启动器自动更新）"));
    let tx_confirm = tx.clone();
    net::set_redirect_approver(Arc::new(move |from, to| {
        let (reply_tx, reply_rx) = mpsc::sync_channel::<bool>(1);
        if tx_confirm.send(AppEvent::RedirectAsk { from, to, reply: reply_tx }).is_err() {
            return false;
        }
        reply_rx.recv_timeout(Duration::from_secs(180)).unwrap_or(false)
    }));

    enable_raw_mode()?;
    let mut stdout = io::stdout();
    execute!(stdout, EnterAlternateScreen)?;
    let backend = CrosstermBackend::new(stdout);
    let mut terminal = Terminal::new(backend)?;
    terminal.clear()?;

    let res = run_loop(&mut terminal, &mut app, rt.handle(), &tx, &rx);
    let _ = disable_raw_mode();
    let _ = execute!(terminal.backend_mut(), LeaveAlternateScreen);
    let _ = terminal.show_cursor();
    if let Some(pid) = app.running_pid {
        let _ = pid;
    }
    res
}

fn run_loop(
    terminal: &mut Terminal<CrosstermBackend<io::Stdout>>,
    app: &mut App,
    rt: &Handle,
    tx: &Sender<AppEvent>,
    rx: &Receiver<AppEvent>,
) -> io::Result<()> {
    loop {
        terminal.draw(|f| draw(f, app))?;
        while let Ok(ev) = rx.try_recv() {
            app.handle_event(ev);
        }
        if event::poll(Duration::from_millis(80))? {
            if let Event::Key(key) = event::read()? {
                if key.kind == KeyEventKind::Press {
                    app.handle_key(key, rt, tx);
                }
            }
        }
        if app.should_quit {
            break;
        }
    }
    Ok(())
}
