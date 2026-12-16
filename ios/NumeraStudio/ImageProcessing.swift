import UIKit
import ImageIO

/// Prepared upload: a JPEG plus a preview image. Both are immutable, so passing them
/// back from a background task is safe.
struct PreparedPhoto: @unchecked Sendable {
    let jpeg: Data
    let preview: UIImage
}

enum ImageProcessing {
    /// Downscales so the long edge is at most `maxEdge` pixels, bakes in the orientation
    /// (camera photos are often rotated via EXIF) and encodes as JPEG. Works for HEIC input
    /// because UIImage has already decoded it. Safe to call off the main thread.
    static func preparedJPEG(from image: UIImage,
                             maxEdge: CGFloat = Config.maxImageEdge,
                             quality: CGFloat = Config.jpegQuality) -> PreparedPhoto? {
        let pixelSize = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
        guard pixelSize.width > 0, pixelSize.height > 0 else { return nil }

        let longEdge = max(pixelSize.width, pixelSize.height)
        let factor = min(1, maxEdge / longEdge)
        // Never let a very thin image round down to a zero-sized canvas.
        let target = CGSize(width: max(1, floor(pixelSize.width * factor)),
                            height: max(1, floor(pixelSize.height * factor)))

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: target, format: format)
        let rendered = renderer.image { context in
            UIColor.white.setFill()
            context.fill(CGRect(origin: .zero, size: target))
            image.draw(in: CGRect(origin: .zero, size: target))
        }
        guard let data = rendered.jpegData(compressionQuality: quality) else { return nil }
        return PreparedPhoto(jpeg: data, preview: rendered)
    }

    /// Same as above, but decodes straight from file data with ImageIO so a 48 MP library
    /// photo is never fully decoded into memory. Applies the EXIF orientation.
    static func preparedJPEG(from data: Data,
                             maxEdge: CGFloat = Config.maxImageEdge,
                             quality: CGFloat = Config.jpegQuality) -> PreparedPhoto? {
        let sourceOptions = [kCGImageSourceShouldCache: false] as CFDictionary
        if let source = CGImageSourceCreateWithData(data as CFData, sourceOptions) {
            let thumbOptions = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceShouldCacheImmediately: true,
                kCGImageSourceThumbnailMaxPixelSize: Int(maxEdge),
            ] as CFDictionary
            if let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOptions) {
                return preparedJPEG(from: UIImage(cgImage: cgImage), maxEdge: maxEdge, quality: quality)
            }
        }
        guard let image = UIImage(data: data) else { return nil }
        return preparedJPEG(from: image, maxEdge: maxEdge, quality: quality)
    }
}
