//! 已声明长度且有完整摘要的整合包成员。分段只在内存里重试，按顺序写到同一个暂存文件。
use super::{acquire_slot, download_limited, open_response, retryable, Cancel, ClientPool, Output, Resolver, Result, READ_TIMEOUT};
use futures_util::{stream, StreamExt};
use reqwest::{header, StatusCode};
use sha2::{Digest, Sha256};
use std::{sync::Arc, time::Duration};
use tokio::{fs::File, io::AsyncWriteExt, time::{timeout, Instant}};

const BLOCK: u64 = 1024 * 1024;
const ATTEMPTS: usize = 5;
const INVALID_RANGE: &str = "整合包下载分段范围不符 / 整合包下載分段範圍不符 / Invalid modpack download range";
const SHORT_RANGE: &str = "整合包分段读取失败 / 整合包分段讀取失敗 / Incomplete modpack download range";

struct Request<'a> {
    url: &'a str,
    size: u64,
    resolver: Resolver,
    pool: &'a ClientPool,
    cancel: &'a Cancel,
    slots: Arc<tokio::sync::Semaphore>,
}

impl Request<'_> {
    async fn fetch(&self, start: u64, end: u64, bytes: &mut Vec<u8>) -> Result<bool> {
        let len = end + 1 - start;
        let expected_len = bytes.len() + len as usize;
        let _slot = acquire_slot(&self.slots, self.cancel).await?;
        let deadline = Instant::now() + Duration::from_secs(90);
        let mut response = open_response(self.url, self.cancel, &self.resolver, self.pool, deadline, Some((start, end))).await?;
        match response.status() {
            StatusCode::PARTIAL_CONTENT => {}
            // 只允许首段探测回落；已写入任何数据后绝不拼接 200 或不同来源的响应体。
            StatusCode::OK | StatusCode::RANGE_NOT_SATISFIABLE | StatusCode::BAD_REQUEST if start == 0 => return Ok(false),
            status => return Err(format!("整合包下载 HTTP {}", status.as_u16())),
        }
        let expected = format!("bytes {start}-{end}/{}", self.size);
        if response.headers().get(header::CONTENT_RANGE).and_then(|v| v.to_str().ok()) != Some(&expected)
            || response.content_length().is_some_and(|n| n != len) {
            return Err(INVALID_RANGE.into());
        }
        loop {
            let chunk = tokio::select! {
                biased;
                _ = self.cancel.cancelled() => return Err("整合包下载已取消".into()),
                chunk = timeout(READ_TIMEOUT, response.chunk()) => chunk
                    .map_err(|_| "整合包下载读取超过 20 秒")?.map_err(|_| SHORT_RANGE)?,
            };
            let Some(chunk) = chunk else { break; };
            if chunk.len() > expected_len - bytes.len() { return Err(INVALID_RANGE.into()); }
            bytes.extend_from_slice(&chunk);
        }
        if bytes.len() != expected_len { return Err(SHORT_RANGE.into()); }
        Ok(true)
    }

    async fn block(&self, start: u64) -> Result<Option<Vec<u8>>> {
        let end = (start + BLOCK).min(self.size) - 1;
        let len = (end + 1 - start) as usize;
        let mut bytes = Vec::with_capacity(len);
        for attempt in 1..=ATTEMPTS {
            self.cancel.check()?;
            // 同一候选的有效 206 中途断流时，仅重取缺少的尾部。换源会丢弃整份暂存。
            match self.fetch(start + bytes.len() as u64, end, &mut bytes).await {
                Err(error) if attempt < ATTEMPTS && retryable(&error) => {
                    if bytes.len() == len { bytes.clear(); }
                    tokio::select! {
                        _ = self.cancel.cancelled() => return Err("整合包下载已取消".into()),
                        _ = tokio::time::sleep(Duration::from_millis(400 * attempt as u64)) => {}
                    }
                }
                Ok(supported) => return Ok(supported.then_some(bytes)),
                Err(error) => return Err(error),
            }
        }
        unreachable!()
    }
}

/// 调用方只传入全新文件；最终仍由 `remote` 对落盘文件逐项核验清单和官方摘要。
pub(in crate::modpack) async fn download_member(
    url: &str, file: &mut File, cancel: Arc<Cancel>, progress: Arc<dyn Fn(u64, Option<u64>) + Send + Sync>,
    size: u64, lanes: usize, pool: &ClientPool, slots: Arc<tokio::sync::Semaphore>,
) -> Result<(u64, String)> {
    if !(2 * BLOCK..=256 * BLOCK).contains(&size) {
        let _slot = acquire_slot(&slots, &cancel).await?;
        return download_limited(url, Output::File(file), cancel, progress, size, pool).await;
    }
    let resolver = Resolver::production();
    #[cfg(test)]
    let resolver = super::TEST_RESOLVER.try_with(Clone::clone).unwrap_or(resolver);
    let request = Request { url, size, resolver, pool, cancel: &cancel, slots: slots.clone() };
    progress(0, Some(size));
    let Some(first) = request.block(0).await? else {
        let _slot = acquire_slot(&slots, &cancel).await?;
        return download_limited(url, Output::File(file), cancel, progress, size, pool).await;
    };
    // buffered 保持次序，同时限制排队中的完整分段数。丢弃的 future 不持有文件或后台写入任务。
    let rest = stream::iter(1..size.div_ceil(BLOCK)).map(|i| request.block(i * BLOCK)).buffered(lanes.clamp(1, 8));
    let chunks = stream::once(async { Ok(Some(first)) }).chain(rest);
    tokio::pin!(chunks);
    let mut written = 0;
    let mut digest = Sha256::new();
    while let Some(chunk) = chunks.next().await {
        let data = chunk?.ok_or(INVALID_RANGE)?;
        cancel.check()?;
        file.write_all(&data).await.map_err(|_| "整合包下载写入失败")?;
        digest.update(&data);
        written += data.len() as u64;
        progress(written, Some(size));
    }
    cancel.check()?;
    file.flush().await.map_err(|_| "整合包下载刷新落盘失败")?;
    file.sync_all().await.map_err(|_| "整合包下载文件同步失败")?;
    Ok((written, format!("{:x}", digest.finalize())))
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::tests::with_member_resolver;
    use tokio::{io::{AsyncBufReadExt, BufReader}, net::TcpListener};

    const SIZE: u64 = 4 * BLOCK + 37;

    // 对照真实请求头生成每一段。服务端在下载结束时被丢弃，失败路径不等待多余的 accept。
    async fn exercise(
        mut respond: impl FnMut(Option<(u64, u64)>) -> (u16, String, Vec<u8>),
        cancel: Arc<Cancel>,
        progress: impl Fn(u64, Option<u64>) + Send + Sync + 'static,
    ) -> (Result<(u64, String)>, Vec<u8>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let path = std::env::temp_dir().join(format!("hcmcl-range-{}.part", uuid::Uuid::new_v4()));
        let mut file = File::create_new(&path).await.unwrap();
        let mut result = None;
        let serve = async {
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut headers = BufReader::new(&mut socket).lines();
                let mut range = None;
                let mut identity = false;
                while let Some(line) = headers.next_line().await.unwrap() {
                    if line.is_empty() { break; }
                    let line = line.to_ascii_lowercase();
                    if let Some(pair) = line.strip_prefix("range: bytes=") {
                        let (start, end) = pair.split_once('-').unwrap();
                        range = Some((start.parse().unwrap(), end.parse().unwrap()));
                    }
                    identity |= line == "accept-encoding: identity";
                }
                assert!(range.is_none() || identity);
                let (status, extra, body) = respond(range);
                let length = if extra.contains("Transfer-Encoding:") { String::new() } else { format!("Content-Length: {}\r\n", body.len()) };
                let reply = format!("HTTP/1.1 {status} Test\r\nConnection: close\r\n{length}{extra}\r\n");
                socket.write_all(reply.as_bytes()).await.unwrap();
                socket.write_all(&body).await.unwrap();
            }
        };
        let download = with_member_resolver(port, async {
            result = Some(download_member(&format!("http://fixture.invalid:{port}/pack.jar"),
                &mut file, cancel, Arc::new(progress), SIZE, 3, &ClientPool::default(), Arc::new(tokio::sync::Semaphore::new(3))).await);
        });
        let resolutions = tokio::select! {
            _ = serve => unreachable!(),
            count = timeout(Duration::from_secs(10), download) => count.unwrap(),
        };
        assert!(resolutions > 0);
        drop(file.into_std().await);
        let bytes = std::fs::read(&path).unwrap();
        std::fs::remove_file(path).unwrap();
        (result.unwrap(), bytes)
    }

    fn part(range: Option<(u64, u64)>) -> (u16, String, Vec<u8>) {
        let (start, end) = range.unwrap();
        assert_eq!(start % BLOCK, 0);
        assert_eq!(end, SIZE.min(start + BLOCK) - 1);
        (206, format!("Content-Range: bytes {start}-{end}/{SIZE}\r\n"), vec![(start / BLOCK) as u8; (end - start + 1) as usize])
    }

    #[tokio::test]
    async fn retries_only_failed_block_and_writes_in_order_including_short_tail() {
        let mut counts = [0; 5];
        let (result, bytes) = exercise(|range| {
            let i = (range.unwrap().0 / BLOCK) as usize;
            counts[i] += 1;
            if i == 1 && counts[i] == 1 { return (503, String::new(), vec![]); }
            part(range)
        }, Arc::new(Cancel::default()), |_, _| {}).await;
        assert_eq!(counts, [1, 2, 1, 1, 1]);
        assert_eq!(bytes.len() as u64, SIZE);
        for (i, block) in bytes.chunks(BLOCK as usize).enumerate() { assert!(block.iter().all(|b| *b == i as u8)); }
        assert_eq!(result.unwrap(), (SIZE, format!("{:x}", Sha256::digest(bytes))));
    }

    #[tokio::test]
    async fn interrupted_range_resumes_from_correct_byte_with_same_end() {
        let mut resumed = false;
        let (result, bytes) = exercise(|range| {
            let (start, end) = range.unwrap();
            if start == 0 {
                // 伪造连接中断：分块传输仅发出一部分正文，没有结尾的零长 chunk。
                return (206, format!("Content-Range: bytes 0-{end}/{SIZE}\r\nTransfer-Encoding: chunked\r\n"), b"3\r\nabc\r\n".to_vec());
            }
            if start == 3 {
                assert_eq!(end, BLOCK - 1);
                resumed = true;
                return (206, format!("Content-Range: bytes 3-{end}/{SIZE}\r\n"), vec![7; BLOCK as usize - 3]);
            }
            part(range)
        }, Arc::new(Cancel::default()), |_, _| {}).await;
        assert_eq!(result.unwrap().0, SIZE);
        assert!(resumed);
        assert_eq!(&bytes[..4], b"abc\x07");
    }

    #[tokio::test]
    async fn ignored_first_range_restarts_without_appending_probe_body() {
        let mut requests = Vec::new();
        let (result, bytes) = exercise(|range| {
            requests.push(range);
            (200, String::new(), if range.is_some() { vec![1] } else { vec![9; SIZE as usize] })
        }, Arc::new(Cancel::default()), |_, _| {}).await;
        assert_eq!(requests, [Some((0, BLOCK - 1)), None]);
        assert_eq!(result.unwrap().0, SIZE);
        assert_eq!(bytes, vec![9; SIZE as usize]);
    }

    #[tokio::test]
    async fn full_response_after_a_valid_range_is_never_appended() {
        let (result, bytes) = exercise(|range| {
            if range == Some((0, BLOCK - 1)) { part(range) }
            else { (200, String::new(), vec![9]) }
        }, Arc::new(Cancel::default()), |_, _| {}).await;
        assert!(result.is_err());
        assert_eq!(bytes, vec![0; BLOCK as usize]);
    }

    #[tokio::test]
    async fn cancelling_while_waiting_for_a_shared_slot_does_not_start_a_request() {
        let slots = Arc::new(tokio::sync::Semaphore::new(1));
        let cancel = Cancel::default();
        let other = acquire_slot(&slots, &cancel).await.unwrap();
        let pool = ClientPool::default();
        let request = Request {
            url: "http://fixture.invalid/pack.jar", size: SIZE, resolver: Resolver::production(),
            pool: &pool, cancel: &cancel, slots: slots.clone(),
        };
        let download = request.block(0);
        tokio::pin!(download);
        tokio::select! {
            biased;
            result = &mut download => panic!("等待许可期间提前启动请求：{result:?}"),
            _ = std::future::ready(()) => cancel.stop(),
        }
        let error = timeout(Duration::from_secs(1), download).await.unwrap().unwrap_err();
        assert!(error.contains("取消"));
        drop(other);
        assert_eq!(slots.available_permits(), 1);
    }

    #[tokio::test]
    async fn mismatched_content_range_or_length_never_reaches_disk() {
        for extra in [format!("Content-Range: bytes 1-{BLOCK}/{SIZE}\r\n"),
                      format!("Content-Range: bytes 0-{}/{SIZE}\r\n", BLOCK - 1)] {
            let (result, bytes) = exercise(|_| (206, extra.clone(), vec![0]), Arc::new(Cancel::default()), |_, _| {}).await;
            assert_eq!(result.unwrap_err(), INVALID_RANGE);
            assert!(bytes.is_empty());
        }
    }

    #[tokio::test]
    async fn cancellation_after_first_block_stops_further_requests() {
        let cancel = Arc::new(Cancel::default());
        let token = cancel.clone();
        let mut requests = 0;
        let (result, bytes) = exercise(|range| { requests += 1; part(range) }, cancel, move |bytes, _| {
            if bytes > 0 { token.stop(); }
        }).await;
        assert!(result.unwrap_err().contains("取消"));
        assert_eq!(requests, 1);
        assert_eq!(bytes.len() as u64, BLOCK);
    }
}
