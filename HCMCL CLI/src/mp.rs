//! 局域网联机房间（UDP 广播）与文本聊天。
use serde::{Deserialize, Serialize};
use std::net::UdpSocket;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::Arc;
use std::time::{Duration, Instant};

const PORT: u16 = 25577;

#[derive(Clone, Serialize, Deserialize)]
struct Msg {
    room: String,
    user: String,
    kind: String,
    text: String,
}

pub struct Session {
    room: String,
    user: String,
    socket: Arc<UdpSocket>,
    stop: Arc<AtomicBool>,
}

impl Session {
    pub fn start(room: &str, user: &str, tx: Sender<String>) -> Result<Self, String> {
        let sock = UdpSocket::bind(("0.0.0.0", PORT)).map_err(|e| format!("无法绑定联机端口 {PORT}：{e}"))?;
        sock.set_broadcast(true).map_err(|e| format!("无法开启 UDP 广播：{e}"))?;
        sock.set_read_timeout(Some(Duration::from_millis(200))).map_err(|e| e.to_string())?;
        let socket = Arc::new(sock);
        let stop = Arc::new(AtomicBool::new(false));
        let s2 = socket.clone();
        let stop2 = stop.clone();
        let room2 = room.to_string();
        let user2 = user.to_string();
        std::thread::spawn(move || {
            let mut last = Instant::now() - Duration::from_secs(10);
            while !stop2.load(Ordering::Relaxed) {
                if last.elapsed() >= Duration::from_secs(3) {
                    let msg = Msg { room: room2.clone(), user: user2.clone(), kind: "join".into(), text: String::new() };
                    if let Ok(bytes) = serde_json::to_vec(&msg) {
                        let _ = s2.send_to(&bytes, ("255.255.255.255", PORT));
                    }
                    last = Instant::now();
                }
                let mut buf = [0u8; 2048];
                if let Ok((n, _)) = s2.recv_from(&mut buf) {
                    if let Ok(m) = serde_json::from_slice::<Msg>(&buf[..n]) {
                        if m.room == room2 && m.user != user2 {
                            let what = match m.kind.as_str() {
                                "join" => "加入房间",
                                "leave" => "离开房间",
                                _ => "",
                            };
                            let line = if m.text.is_empty() {
                                format!("[{}] {}", m.user, what)
                            } else {
                                format!("[{}] {}", m.user, m.text)
                            };
                            let _ = tx.send(line);
                        }
                    }
                }
            }
        });
        Ok(Self { room: room.to_string(), user: user.to_string(), socket, stop })
    }

    pub fn room(&self) -> &str { &self.room }
    pub fn user(&self) -> &str { &self.user }

    pub fn send(&self, text: &str) -> Result<(), String> {
        let msg = Msg { room: self.room.clone(), user: self.user.clone(), kind: "chat".into(), text: text.to_string() };
        let bytes = serde_json::to_vec(&msg).map_err(|e| e.to_string())?;
        self.socket.send_to(&bytes, ("255.255.255.255", PORT)).map_err(|e| format!("发送失败：{e}"))?;
        Ok(())
    }

    pub fn leave(&self) {
        let msg = Msg { room: self.room.clone(), user: self.user.clone(), kind: "leave".into(), text: String::new() };
        if let Ok(bytes) = serde_json::to_vec(&msg) {
            let _ = self.socket.send_to(&bytes, ("255.255.255.255", PORT));
        }
        self.stop.store(true, Ordering::Relaxed);
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        if !self.stop.swap(true, Ordering::Relaxed) {
            let msg = Msg { room: self.room.clone(), user: self.user.clone(), kind: "leave".into(), text: String::new() };
            if let Ok(bytes) = serde_json::to_vec(&msg) {
                let _ = self.socket.send_to(&bytes, ("255.255.255.255", PORT));
            }
        }
    }
}
