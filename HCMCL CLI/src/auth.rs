//! 账号认证：微软设备代码流、Yggdrasil 外置登录、离线账号。

use crate::state::{join_uuid, Account};
use reqwest::Client;
use serde_json::{json, Value};
use std::time::{SystemTime, UNIX_EPOCH};

const CLIENT_ID: &str = "00000000441cc96b";
const SCOPE: &str = "service::user.auth.xboxlive.com::MBI_SSL";
const DEVICE: &str = "https://login.live.com/oauth20_connect.srf";
const TOKEN: &str = "https://login.live.com/oauth20_token.srf";
const XBL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const MC_LOGIN: &str = "https://api.minecraftservices.com/authentication/login_with_xbox";
const MC_PROFILE: &str = "https://api.minecraftservices.com/minecraft/profile";

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

pub struct DeviceLogin {
    pub device_code: String,
    pub user_code: String,
    pub verify_url: String,
    pub expires_in: u64,
    pub interval: u64,
}

pub async fn start_microsoft(client: &Client) -> Result<DeviceLogin, String> {
    let resp = client
        .post(DEVICE)
        .form(&[
            ("client_id", CLIENT_ID),
            ("scope", SCOPE),
            ("response_type", "device_code"),
        ])
        .send()
        .await
        .map_err(|e| format!("获取登录代码失败：{e}"))?;
    let status = resp.status();
    let value: Value = resp.json().await.map_err(|e| format!("登录响应无效：{e}"))?;
    if !status.is_success() {
        return Err(format!("获取登录代码失败：HTTP {}", status.as_u16()));
    }
    let device_code = value["device_code"].as_str().unwrap_or("").to_string();
    let user_code = value["user_code"].as_str().unwrap_or("").to_string();
    if device_code.is_empty() || user_code.is_empty() {
        return Err("登录响应缺少设备代码".into());
    }
    let verify_url = value
        .get("verification_uri_complete")
        .or_else(|| value.get("verification_uri"))
        .and_then(Value::as_str)
        .map(str::to_string)
        .filter(|u| u.starts_with("https://"))
        .unwrap_or_else(|| format!("https://microsoft.com/link?otc={user_code}"));
    let expires_in = value["expires_in"].as_u64().unwrap_or(900).clamp(60, 86400);
    let interval = value["interval"].as_u64().unwrap_or(5).clamp(1, 60);
    Ok(DeviceLogin {
        device_code,
        user_code,
        verify_url,
        expires_in,
        interval,
    })
}

/// 轮询设备代码直到拿到 Microsoft access_token；`on_wait` 用于刷新剩余时间。
pub async fn wait_microsoft_token(
    client: &Client,
    login: &DeviceLogin,
    mut on_wait: impl FnMut(u64),
) -> Result<(String, String), String> {
    let started = now_ms();
    let mut interval = login.interval;
    loop {
        tokio::time::sleep(std::time::Duration::from_secs(interval)).await;
        if now_ms().saturating_sub(started) > login.expires_in * 1000 {
            return Err("登录代码已过期，请重新发起登录".into());
        }
        on_wait(login.expires_in.saturating_sub(now_ms().saturating_sub(started) / 1000));
        let resp = client
            .post(TOKEN)
            .form(&[
                ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
                ("client_id", CLIENT_ID),
                ("device_code", &login.device_code),
            ])
            .send()
            .await
            .map_err(|e| format!("登录轮询失败：{e}"))?;
        let status = resp.status();
        let value: Value = resp.json().await.map_err(|e| format!("登录响应无效：{e}"))?;
        if status.is_success() {
            let token = value["access_token"].as_str().unwrap_or("").to_string();
            let refresh = value["refresh_token"].as_str().unwrap_or("").to_string();
            if token.is_empty() {
                return Err("登录响应缺少 access_token".into());
            }
            return Ok((token, refresh));
        }
        match value["error"].as_str().unwrap_or("") {
            "authorization_pending" => {}
            "slow_down" => interval = (interval + 5).min(120),
            "authorization_declined" | "access_denied" => return Err("用户取消了登录授权".into()),
            "expired_token" => return Err("登录代码已过期，请重新发起登录".into()),
            "bad_verification_code" => return Err("登录代码无效".into()),
            _ => return Err(format!("Microsoft 登录失败：HTTP {}", status.as_u16())),
        }
    }
}

pub async fn exchange_microsoft(
    client: &Client,
    ms_token: &str,
    refresh_token: &str,
) -> Result<Account, String> {
    let xbl_resp = client
        .post(XBL)
        .json(&json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("t={ms_token}")
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| format!("Xbox Live 认证失败：{e}"))?;
    if !xbl_resp.status().is_success() {
        return Err(format!("Xbox Live 认证失败：HTTP {}", xbl_resp.status().as_u16()));
    }
    let xbl: Value = xbl_resp.json().await.map_err(|_| "Xbox Live 响应无效".to_string())?;
    let xbl_token = xbl["Token"].as_str().unwrap_or("").to_string();
    let uhs = xbl["DisplayClaims"]["xui"][0]["uhs"]
        .as_str()
        .unwrap_or("")
        .to_string();
    if xbl_token.is_empty() || uhs.is_empty() {
        return Err("Xbox Live 响应缺少令牌".into());
    }

    let xsts_resp = client
        .post(XSTS)
        .json(&json!({
            "Properties": { "SandboxId": "RETAIL", "UserTokens": [xbl_token] },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| format!("XSTS 认证失败：{e}"))?;
    let xsts_status = xsts_resp.status();
    let xsts: Value = xsts_resp.json().await.unwrap_or(json!({}));
    if !xsts_status.is_success() {
        let code = xsts["XErr"].as_u64().unwrap_or(0);
        return Err(match code {
            2148916233 => "该微软账号没有 Xbox 账户，请先在 xbox.com 创建".into(),
            2148916238 => "该账号是儿童账号，需要家长授权".into(),
            2148916235 => "Xbox Live 在该地区不可用".into(),
            _ => format!("XSTS 认证失败：XErr {code}"),
        });
    }
    let xsts_token = xsts["Token"].as_str().unwrap_or("").to_string();
    if xsts_token.is_empty() {
        return Err("XSTS 响应缺少令牌".into());
    }

    let mc_resp = client
        .post(MC_LOGIN)
        .json(&json!({ "identityToken": format!("XBL3.0 x={uhs};{xsts_token}") }))
        .send()
        .await
        .map_err(|e| format!("Minecraft 登录失败：{e}"))?;
    if !mc_resp.status().is_success() {
        return Err(format!("Minecraft 登录失败：HTTP {}", mc_resp.status().as_u16()));
    }
    let mc: Value = mc_resp.json().await.map_err(|_| "Minecraft 登录响应无效".to_string())?;
    let access = mc["access_token"].as_str().unwrap_or("").to_string();
    let expires_in = mc["expires_in"].as_u64().unwrap_or(86400).clamp(60, 31 * 86400);
    if access.is_empty() {
        return Err("Minecraft 登录响应缺少 access_token".into());
    }

    let profile_resp = client
        .get(MC_PROFILE)
        .bearer_auth(&access)
        .send()
        .await
        .map_err(|e| format!("获取 Minecraft 档案失败：{e}"))?;
    if profile_resp.status().as_u16() == 404 {
        return Err("该账号没有 Minecraft Java 版档案（需已购买并创建角色）".into());
    }
    if !profile_resp.status().is_success() {
        return Err(format!("获取 Minecraft 档案失败：HTTP {}", profile_resp.status().as_u16()));
    }
    let profile: Value = profile_resp.json().await.map_err(|_| "Minecraft 档案无效".to_string())?;
    let id = join_uuid(profile["id"].as_str().unwrap_or(""));
    let name = profile["name"].as_str().unwrap_or("").to_string();
    if id.is_empty() || name.is_empty() {
        return Err("Minecraft 档案缺少名称或 UUID".into());
    }
    Ok(Account {
        id: uuid::Uuid::new_v4().to_string(),
        kind: "microsoft".into(),
        name,
        uuid: id,
        server: String::new(),
        expires_at: now_ms() + expires_in * 1000,
        access_token: access,
        refresh_token: refresh_token.to_string(),
    })
}

/// Yggdrasil 外置登录。成功后返回带 accessToken 的账号（authlib-injector 在启动时按 server 注入）。
pub async fn login_yggdrasil(
    client: &Client,
    server: &str,
    email: &str,
    password: &str,
) -> Result<Account, String> {
    let server = server.trim().trim_end_matches('/');
    if !server.starts_with("https://") && !server.starts_with("http://") {
        return Err("认证服务器地址需以 https:// 或 http:// 开头".into());
    }
    if let Ok(parsed) = url::Url::parse(server) {
        if parsed.host_str().is_none() {
            return Err("认证服务器地址无效".into());
        }
    } else {
        return Err("认证服务器地址无效".into());
    }
    let url = format!("{server}/authserver/authenticate");
    let client_token = uuid::Uuid::new_v4().simple().to_string();
    let resp = client
        .post(&url)
        .json(&json!({
            "username": email,
            "password": password,
            "clientToken": client_token,
            "requestUser": true,
            "agent": { "name": "Minecraft", "version": 1 }
        }))
        .send()
        .await
        .map_err(|e| format!("连接认证服务器失败：{e}"))?;
    let status = resp.status();
    let value: Value = resp.json().await.unwrap_or(json!({}));
    if !status.is_success() {
        let msg = value["errorMessage"].as_str().unwrap_or("账号或密码错误");
        return Err(format!("Yggdrasil 登录失败：{msg}"));
    }
    let access = value["accessToken"].as_str().unwrap_or("").to_string();
    let profile = value["selectedProfile"].clone();
    let name = profile["name"].as_str().unwrap_or("").to_string();
    let id = join_uuid(profile["id"].as_str().unwrap_or(""));
    if access.is_empty() || name.is_empty() || id.is_empty() {
        return Err("认证服务器未返回有效角色档案".into());
    }
    Ok(Account {
        id: uuid::Uuid::new_v4().to_string(),
        kind: "yggdrasil".into(),
        name,
        uuid: id,
        server: server.to_string(),
        expires_at: now_ms() + 24 * 3600 * 1000,
        access_token: access,
        refresh_token: client_token,
    })
}

async fn refresh_microsoft_token(client: &Client, refresh: &str) -> Result<(String, String), String> {
    if refresh.trim().is_empty() {
        return Err("该账号缺少刷新令牌，请重新登录微软账号".into());
    }
    let resp = client
        .post(TOKEN)
        .form(&[
            ("client_id", CLIENT_ID),
            ("scope", SCOPE),
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh),
        ])
        .send()
        .await
        .map_err(|e| format!("刷新微软令牌失败：{e}"))?;
    let status = resp.status();
    let value: Value = resp.json().await.unwrap_or_else(|_| json!({}));
    if !status.is_success() {
        let code = value["error"].as_str().unwrap_or("");
        return Err(match code {
            "invalid_grant" => "微软刷新令牌已失效，请重新登录".into(),
            _ => format!("微软令牌刷新失败：HTTP {}", status.as_u16()),
        });
    }
    let access = value["access_token"].as_str().unwrap_or("").to_string();
    if access.is_empty() {
        return Err("微软令牌刷新响应缺少 access_token".into());
    }
    let rotated = value["refresh_token"].as_str().filter(|s| !s.is_empty()).unwrap_or(refresh).to_string();
    Ok((access, rotated))
}

/// 刷新即将过期的微软 / 外置账号凭据；离线账号原样返回。
pub async fn refresh_account(client: &Client, account: &Account) -> Result<Account, String> {
    match account.kind.as_str() {
        "microsoft" => {
            let (ms_token, refresh_token) = refresh_microsoft_token(client, &account.refresh_token).await?;
            let mut updated = exchange_microsoft(client, &ms_token, &refresh_token).await?;
            updated.id = account.id.clone();
            Ok(updated)
        }
        "yggdrasil" => {
            let server = account.server.trim().trim_end_matches('/');
            if server.is_empty() {
                return Err("外置账号缺少认证服务器地址，请重新登录".into());
            }
            let client_token = if account.refresh_token.trim().is_empty() {
                account.id.clone()
            } else {
                account.refresh_token.clone()
            };
            let resp = client
                .post(format!("{server}/authserver/refresh"))
                .json(&json!({
                    "accessToken": account.access_token,
                    "clientToken": client_token,
                    "requestUser": true
                }))
                .send()
                .await
                .map_err(|e| format!("刷新外置账号失败：{e}"))?;
            let status = resp.status();
            let value: Value = resp.json().await.unwrap_or_else(|_| json!({}));
            if !status.is_success() {
                let msg = value["errorMessage"].as_str().unwrap_or("刷新令牌无效");
                return Err(format!("外置账号刷新失败：{msg}"));
            }
            let access = value["accessToken"].as_str().unwrap_or("").to_string();
            if access.is_empty() {
                return Err("外置账号刷新响应缺少 accessToken".into());
            }
            let rotated = value["clientToken"]
                .as_str()
                .filter(|s| !s.is_empty())
                .unwrap_or(&client_token)
                .to_string();
            let mut updated = account.clone();
            updated.access_token = access;
            updated.refresh_token = rotated;
            updated.expires_at = now_ms() + 23 * 3600 * 1000;
            if let Some(profile) = value.get("selectedProfile").filter(|p| p.is_object()) {
                let new_id = profile["id"].as_str().map(join_uuid).unwrap_or_default();
                if !new_id.is_empty() && !updated.uuid.is_empty() {
                    let a = updated.uuid.replace('-', "").to_ascii_lowercase();
                    let b = new_id.replace('-', "").to_ascii_lowercase();
                    if a != b {
                        return Err("外置账号刷新返回了不匹配的角色 UUID".into());
                    }
                }
                if let Some(name) = profile["name"].as_str().filter(|s| !s.is_empty()) {
                    updated.name = name.to_string();
                }
            }
            Ok(updated)
        }
        _ => Ok(account.clone()),
    }
}
