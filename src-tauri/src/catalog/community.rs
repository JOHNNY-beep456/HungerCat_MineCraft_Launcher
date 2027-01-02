//! 只派生已知公共 CDN 的文件地址；API、密钥、带查询参数的链接不交给镜像。
use reqwest::Url;
use serde_json::Value;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum CommunitySource {
    MirrorFirst,
    Auto,
    Official,
}

impl CommunitySource {
    pub(crate) fn from_settings(settings: &Value) -> Self {
        match settings.get("communitySource").and_then(Value::as_str) {
            Some("mirror-first") => Self::MirrorFirst,
            Some("official-first") => Self::Official,
            _ => Self::Auto,
        }
    }

    /// 保留清单原有的地址及相对顺序。同一文件在多个 ForgeCDN 域名上的 MCIM 地址只试一次。
    pub(crate) fn candidates(self, originals: &[String]) -> Vec<String> {
        let mut urls = Vec::new();
        let mut add = |url: String| {
            if !urls.contains(&url) { urls.push(url); }
        };
        if self == Self::MirrorFirst {
            originals.iter().filter_map(|url| mirror(url)).for_each(&mut add);
        }
        originals.iter().cloned().for_each(&mut add);
        if self == Self::Auto {
            originals.iter().filter_map(|url| mirror(url)).for_each(&mut add);
        }
        urls
    }
}

fn mirror(raw: &str) -> Option<String> {
    let mut url = Url::parse(raw).ok()?;
    if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty()
        || url.password().is_some() || url.query().is_some() || url.fragment().is_some() {
        return None;
    }
    let parts: Vec<_> = url.path_segments()?.collect();
    if parts.iter().any(|part| part.is_empty()) { return None; }
    match (url.host_str()?, parts.as_slice()) {
        ("cdn.modrinth.com", ["data", _, "versions", _, _]) => {}
        ("edge.forgecdn.net" | "mediafilez.forgecdn.net" | "media.forgecdn.net", ["files", high, low, _])
            if high.bytes().chain(low.bytes()).all(|byte| byte.is_ascii_digit()) => {}
        _ => return None,
    }
    url.set_host(Some("mod.mcimirror.top")).ok()?;
    Some(url.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn ordering_keeps_manifest_fallbacks_and_encoded_paths() {
        let forge = "https://mediafilez.forgecdn.net/files/1234/5/mod%2b1.jar";
        let edge = "https://edge.forgecdn.net/files/1234/5/mod%2b1.jar";
        let mr = "https://cdn.modrinth.com/data/p/versions/v/%E5%8C%85%20%2B.zip";
        let cf_mirror = "https://mod.mcimirror.top/files/1234/5/mod%2b1.jar";
        let mr_mirror = "https://mod.mcimirror.top/data/p/versions/v/%E5%8C%85%20%2B.zip";
        let urls = [forge, edge, mr, mr].map(String::from);
        let ordered = |settings| CommunitySource::from_settings(&settings).candidates(&urls);
        assert_eq!(ordered(json!({"communitySource":"mirror-first"})), [cf_mirror, mr_mirror, forge, edge, mr]);
        assert_eq!(ordered(json!({"downloadSource":"mirror-first"})), [forge, edge, mr, cf_mirror, mr_mirror]);
        assert_eq!(ordered(json!({"communitySource":"official-first"})), [forge, edge, mr]);
    }

    #[test]
    fn private_and_unrelated_links_never_generate_mirrors() {
        for url in ["https://api.curseforge.com/v1/mods/1/files/2", "https://cdn.modrinth.com.e.invalid/data/p/versions/v/x",
                    "https://cdn.modrinth.com/data/p/versions/v/x?token=secret", "https://edge.forgecdn.net:444/files/1/2/x",
                    "https://user@mediafilez.forgecdn.net/files/1/2/x", "http://edge.forgecdn.net/files/1/2/x"] {
            assert_eq!(mirror(url), None);
        }
    }
}
