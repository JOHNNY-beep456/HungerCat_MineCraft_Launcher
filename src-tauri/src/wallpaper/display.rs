//! 只为显示缩小静态壁纸。原始私有文件、动图、带方向元数据的照片都保持原样。
use super::{image_format, Prepared, MAX_SIZE};
use image::{
    io::{Limits, Reader},
    ImageFormat,
};
use std::io::Cursor;

// 与前端的尺寸分档一致；始终向上取整，避免全屏切换后用偏小的图。
fn target((w, h): (u32, u32), (vw, vh): (u32, u32)) -> Option<(u32, u32)> {
    if [w, h, vw, vh].contains(&0) || u64::from(w) * u64::from(h) > 32 * 1024 * 1024 {
        return None;
    }
    let bucket = |n: u32| f64::from(n.div_ceil(128)) * 128.0;
    let scale = (bucket(vw) / f64::from(w)).max(bucket(vh) / f64::from(h));
    // CSS background-size:cover 必须同时铺满两轴；收益太小则直接传原文件。
    if scale >= 0.9 {
        return None;
    }
    Some((
        (f64::from(w) * scale).ceil() as u32,
        (f64::from(h) * scale).ceil() as u32,
    ))
}

fn scaled(image: &Prepared, size: (u32, u32)) -> Option<Vec<u8>> {
    let bytes = &image.bytes;
    let format = image_format(&image.ext).ok()?;
    // 保守跳过 APNG、动画 WebP 及 EXIF。特征误命中只会回退原图。
    if format == ImageFormat::Gif
        || bytes
            .windows(4)
            .any(|b| matches!(b, b"acTL" | b"ANIM" | b"Exif" | b"EXIF" | b"eXIf"))
    {
        return None;
    }
    let reader = || Reader::with_format(Cursor::new(bytes), format);
    let dimensions = reader().into_dimensions().ok()?;
    let (w, h) = target(dimensions, size)?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(dimensions.0);
    limits.max_image_height = Some(dimensions.1);
    limits.max_alloc = Some(160 * 1024 * 1024);
    let mut decoder = reader();
    decoder.limits(limits);
    let decoded = decoder.decode().ok()?;
    let preview = decoded.thumbnail_exact(w, h);
    drop(decoded);
    let mut output = Cursor::new(Vec::new());
    if format == ImageFormat::Jpeg {
        preview
            .write_to(&mut output, image::ImageOutputFormat::Jpeg(92))
            .ok()?;
    } else {
        preview.write_to(&mut output, ImageFormat::Png).ok()?;
    }
    (output.position() <= MAX_SIZE).then(|| output.into_inner())
}

pub(super) fn for_window(image: Prepared, size: Option<(u32, u32)>) -> Vec<u8> {
    size.and_then(|s| scaled(&image, s)).unwrap_or(image.bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cover_never_upscales_or_undershoots_the_viewport() {
        let (w, h) = target((3840, 2160), (1200, 800)).unwrap();
        assert!(w >= 1280 && h >= 896 && w < 1600 && h < 900);
        assert_eq!(target((3840, 2160), (3840, 1600)), None);
        assert_eq!(target((1024, 1024), (0, 0)), None);
        assert_eq!(target((16384, 16384), (1200, 800)), None);
        assert_eq!(target((1920, 1080), (1080, 1920)), None);
    }

    #[test]
    fn transparent_preview_and_animation_fallback() {
        let mut output = Cursor::new(Vec::new());
        image::DynamicImage::new_rgba8(512, 384)
            .write_to(&mut output, ImageFormat::Png)
            .unwrap();
        let bytes = output.into_inner();
        let reduced = for_window(
            Prepared {
                bytes: bytes.clone(),
                ext: "png".into(),
            },
            Some((128, 128)),
        );
        let decoded = image::load_from_memory(&reduced).unwrap();
        assert_eq!(decoded.height(), 128);
        assert!(decoded.color().has_alpha());
        for (ext, tag) in [
            ("gif", b"GIF8"),
            ("webp", b"ANIM"),
            ("png", b"acTL"),
            ("png", b"eXIf"),
        ] {
            let mut original = bytes.clone();
            original.extend_from_slice(tag);
            assert_eq!(
                for_window(
                    Prepared {
                        bytes: original.clone(),
                        ext: ext.into()
                    },
                    Some((128, 128))
                ),
                original
            );
        }
    }
}
