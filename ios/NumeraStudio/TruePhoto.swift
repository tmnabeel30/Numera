import Foundation
import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins
import ImageIO
import UniformTypeIdentifiers
import Vision

/// "True photo": the owner's own photo of the garment, lifted off its background on the phone
/// and placed on a clean studio backdrop.
///
/// Nothing inside the garment is redrawn, recoloured, sharpened or retouched. Wherever the
/// cut-out mask is solid, the output pixel IS the input pixel (only scaled down, never up),
/// in the photo's own colour space. Only the backdrop and a soft floor shadow are new.
/// No server, no AI credits, and the same photo always gives the same result.
enum TruePhoto {
    enum Backdrop: String, CaseIterable, Identifiable, Hashable, Sendable {
        case ivory
        case white

        var id: String { rawValue }
        var label: String {
            switch self {
            case .ivory: return "Ivory studio"
            case .white: return "White"
            }
        }

        /// Top and bottom of a gentle vertical gradient, in sRGB.
        fileprivate var colours: (top: (CGFloat, CGFloat, CGFloat), bottom: (CGFloat, CGFloat, CGFloat)) {
            switch self {
            case .ivory: return ((0.980, 0.969, 0.949), (0.933, 0.914, 0.882))
            case .white: return ((1.000, 1.000, 1.000), (0.957, 0.957, 0.957))
            }
        }
    }

    enum Failure: Error, Equatable {
        case unreadable
        /// The phone couldn't find a garment to lift (busy background, or nothing stands out).
        case noSubject
        /// The garment fills the whole photo (a close-up): there is no background to replace.
        case fillsFrame
        /// What was found is too small to be the garment.
        case subjectTooSmall

        var message: String {
            switch self {
            case .unreadable: return "Couldn't read this photo."
            case .noSubject: return "Couldn't find the garment in this photo. A plain wall behind it helps."
            case .fillsFrame: return "This is a close-up, so it's kept as taken."
            case .subjectTooSmall: return "The garment is too small in this photo. Stand closer."
            }
        }
    }

    struct Output: @unchecked Sendable {
        let jpeg: Data
        let image: CGImage
        /// Share of the original photo the garment covered (0...1).
        let coverage: Double
        /// Where the garment came from (photo pixels, top-left origin), how much it was scaled,
        /// and where it landed on the canvas (top-left origin). For checks and tests.
        let sourceRect: CGRect
        let scale: CGFloat
        let offset: CGPoint
    }

    /// Finished photos are 3:4 portrait, like the website's product cards.
    static let aspect: CGFloat = 3.0 / 4.0
    /// Space left around the garment, as a share of each side.
    static let margin: CGFloat = 0.06
    static let maxLongEdge: CGFloat = 2048

    /// No colour management inside the pipeline: the photo's own values pass straight through
    /// (a working-space round trip would nudge some pixels by a level). Output is tagged with
    /// the photo's own colour profile, so browsers show it exactly as the camera saved it.
    private static let context = CIContext(options: [
        .cacheIntermediates: false,
        .workingColorSpace: NSNull(),
        .workingFormat: CIFormat.RGBAh,
    ])

    /// Safe to call off the main thread. Throws `Failure`.
    static func make(from data: Data, backdrop: Backdrop, quality: CGFloat = 0.92) throws -> Output {
        // Decode with ImageIO (the system's standard decoder) and hand Core Image those exact
        // pixels; Core Image's own JPEG path can rebuild colour detail slightly differently.
        guard let decoder = CGImageSourceCreateWithData(data as CFData, nil),
              let decoded = CGImageSourceCreateImageAtIndex(decoder, 0, [kCGImageSourceShouldCache: true] as CFDictionary)
        else { throw Failure.unreadable }
        let props = CGImageSourceCopyPropertiesAtIndex(decoder, 0, nil) as? [CFString: Any]
        let orientation = (props?[kCGImagePropertyOrientation] as? NSNumber)?.int32Value ?? 1
        let colourSpace = decoded.colorSpace ?? CGColorSpace(name: CGColorSpace.sRGB)!
        guard let pixels = plainBitmap(decoded, space: colourSpace) else { throw Failure.unreadable }
        var source = CIImage(cgImage: pixels).oriented(forExifOrientation: orientation)
        source = source.transformed(by: CGAffineTransform(translationX: -source.extent.minX, y: -source.extent.minY))
        let full = source.extent

        // 1. Find the garment (the same on-device feature as "lift subject" in Photos).
        let handler = VNImageRequestHandler(ciImage: source, options: [:])
        let request = VNGenerateForegroundInstanceMaskRequest()
        do { try handler.perform([request]) } catch { throw Failure.noSubject }
        guard let observation = request.results?.first, !observation.allInstances.isEmpty,
              let maskBuffer = try? observation.generateScaledMaskForImage(forInstances: observation.allInstances, from: handler)
        else { throw Failure.noSubject }

        // 2. Where is it, and how much of the photo does it cover?
        guard let box = maskBounds(maskBuffer) else { throw Failure.noSubject }
        if box.coverage > 0.9 || (box.rect.width >= full.width * 0.98 && box.rect.height >= full.height * 0.98) {
            throw Failure.fillsFrame
        }
        if box.coverage < 0.02 { throw Failure.subjectTooSmall }

        let toPhoto = full.width / CGFloat(CVPixelBufferGetWidth(maskBuffer))
        let found = CGRect(x: (box.rect.minX * toPhoto).rounded(.down), y: (box.rect.minY * toPhoto).rounded(.down),
                           width: (box.rect.width * toPhoto).rounded(.up), height: (box.rect.height * toPhoto).rounded(.up))
            .intersection(full)
        var mask = CIImage(cvPixelBuffer: maskBuffer)
        mask = mask.transformed(by: CGAffineTransform(scaleX: full.width / mask.extent.width,
                                                      y: full.height / mask.extent.height))
        // Pixel rows run top-down; Core Image runs bottom-up.
        let r = CGRect(x: found.minX, y: full.height - found.maxY, width: found.width, height: found.height)

        // 3. Canvas: 3:4 portrait around the garment. Never enlarge the photo (that would blur it).
        //    A side where the photo itself cut the garment off sits flush with the frame, so the
        //    cut edge reads as the photo's border rather than a straight line floating in space.
        let edge: CGFloat = 2
        let flushLeft = found.minX <= edge, flushRight = found.maxX >= full.width - edge
        let flushTop = found.minY <= edge, flushBottom = found.maxY >= full.height - edge
        let needW = r.width / (1 - (flushLeft ? 0 : margin) - (flushRight ? 0 : margin))
        let needH = r.height / (1 - (flushTop ? 0 : margin) - (flushBottom ? 0 : margin))
        let canvasH = max(needH, needW / aspect)
        let canvasW = canvasH * aspect
        let scale = min(1, maxLongEdge / canvasH)
        let size = CGSize(width: (canvasW * scale).rounded(), height: (canvasH * scale).rounded())
        let canvas = CGRect(origin: .zero, size: size)
        let placedW = (r.width * scale).rounded(), placedH = (r.height * scale).rounded()

        // Core Image's y runs bottom-up: dy = 0 is the bottom of the frame.
        let dx: CGFloat = flushLeft == flushRight ? ((size.width - placedW) / 2).rounded()
            : flushLeft ? 0 : size.width - placedW
        let dy: CGFloat = flushTop == flushBottom ? ((size.height - placedH) / 2).rounded()
            : flushBottom ? 0 : size.height - placedH
        func place(_ image: CIImage) -> CIImage {
            var out = image.cropped(to: r).transformed(by: CGAffineTransform(translationX: -r.minX, y: -r.minY))
            if scale < 1 {
                let lanczos = CIFilter.lanczosScaleTransform()
                lanczos.inputImage = out
                lanczos.scale = Float(scale)
                lanczos.aspectRatio = 1
                out = lanczos.outputImage ?? out.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
            }
            return out.transformed(by: CGAffineTransform(translationX: dx, y: dy))
        }
        let placedPhoto = place(source)
        let placedMask = clamp01(place(mask))

        // 4. Backdrop: soft studio gradient, plus a faint floor shadow under the piece.
        let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
        let (top, bottom) = backdrop.colours
        let gradient = CIFilter.linearGradient()
        gradient.point0 = CGPoint(x: 0, y: size.height)
        gradient.point1 = CGPoint(x: 0, y: 0)
        gradient.color0 = CIColor(red: top.0, green: top.1, blue: top.2, alpha: 1, colorSpace: sRGB)!
        gradient.color1 = CIColor(red: bottom.0, green: bottom.1, blue: bottom.2, alpha: 1, colorSpace: sRGB)!
        var background = gradient.outputImage!.cropped(to: canvas)

        if !flushBottom {
            let centre = CGPoint(x: dx + placedW / 2, y: dy)
            let floor = CIFilter.radialGradient()
            floor.center = centre
            floor.radius0 = 0
            floor.radius1 = Float(placedW * 0.5)
            floor.color0 = CIColor(red: 0.16, green: 0.13, blue: 0.10, alpha: 0.22)
            floor.color1 = CIColor(red: 0.16, green: 0.13, blue: 0.10, alpha: 0)
            let squash = CGAffineTransform(translationX: -centre.x, y: -centre.y)
                .concatenating(CGAffineTransform(scaleX: 1, y: 0.09))
                .concatenating(CGAffineTransform(translationX: centre.x, y: centre.y))
            if let shadow = floor.outputImage?.transformed(by: squash).cropped(to: canvas) {
                background = shadow.composited(over: background)
            }
        }

        // 5. The garment on top: where the mask is 1, these are the photo's own pixels.
        let blend = CIFilter.blendWithMask()
        blend.inputImage = placedPhoto
        blend.backgroundImage = background
        blend.maskImage = placedMask
        guard let final = blend.outputImage?.cropped(to: canvas),
              let cg = context.createCGImage(final, from: canvas, format: .RGBA8, colorSpace: colourSpace)
        else { throw Failure.unreadable }

        guard let jpeg = encodeJPEG(cg, quality: quality) else { throw Failure.unreadable }
        return Output(jpeg: jpeg, image: cg, coverage: box.coverage, sourceRect: found, scale: scale,
                      offset: CGPoint(x: dx, y: size.height - dy - placedH))
    }

    // MARK: Helpers

    /// Makes the mask fully solid inside the garment and keeps it in 0...1.
    /// Vision's mask is soft (often 0.97-0.99 well inside the garment, which would let a trace of
    /// the backdrop through); stretching 0.15...0.85 to 0...1 keeps a soft edge only at the outline.
    private static func clamp01(_ image: CIImage) -> CIImage {
        let stretch = CIFilter.colorMatrix()
        stretch.inputImage = image
        let k: CGFloat = 1 / 0.7, b: CGFloat = -0.15 / 0.7
        stretch.rVector = CIVector(x: k, y: 0, z: 0, w: 0)
        stretch.gVector = CIVector(x: 0, y: k, z: 0, w: 0)
        stretch.bVector = CIVector(x: 0, y: 0, z: k, w: 0)
        stretch.aVector = CIVector(x: 0, y: 0, z: 0, w: 1)
        stretch.biasVector = CIVector(x: b, y: b, z: b, w: 0)
        let clamp = CIFilter.colorClamp()
        clamp.inputImage = stretch.outputImage ?? image
        clamp.minComponents = CIVector(x: 0, y: 0, z: 0, w: 0)
        clamp.maxComponents = CIVector(x: 1, y: 1, z: 1, w: 1)
        return clamp.outputImage ?? image
    }

    /// Bounding box (top-left origin, in mask pixels scaled to the photo) and coverage of mask > 0.5.
    private static func maskBounds(_ buffer: CVPixelBuffer) -> (rect: CGRect, coverage: Double)? {
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
        let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer)
        let rowBytes = CVPixelBufferGetBytesPerRow(buffer)
        let format = CVPixelBufferGetPixelFormatType(buffer)

        let value: (UnsafeRawPointer, Int) -> Float
        switch format {
        case kCVPixelFormatType_OneComponent32Float:
            value = { row, x in row.load(fromByteOffset: x * 4, as: Float.self) }
        case kCVPixelFormatType_OneComponent16Half:
            value = { row, x in Float(row.load(fromByteOffset: x * 2, as: Float16.self)) }
        case kCVPixelFormatType_OneComponent8:
            value = { row, x in Float(row.load(fromByteOffset: x, as: UInt8.self)) / 255 }
        default:
            return nil
        }

        var minX = w, minY = h, maxX = -1, maxY = -1, count = 0
        for y in 0..<h {
            let row = UnsafeRawPointer(base.advanced(by: y * rowBytes))
            for x in 0..<w where value(row, x) > 0.5 {
                count += 1
                if x < minX { minX = x }
                if x > maxX { maxX = x }
                if y < minY { minY = y }
                if y > maxY { maxY = y }
            }
        }
        guard count > 0 else { return nil }
        return (CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1),
                Double(count) / Double(w * h))
    }

    /// Copies the decoded photo into a plain in-memory bitmap. Handed a lazily decoded JPEG,
    /// Core Image decodes it again its own way, and about 1 pixel in 6 then differs by a level;
    /// from a plain bitmap every pixel passes through unchanged (checked on the shop's photos).
    private static func plainBitmap(_ image: CGImage, space: CGColorSpace) -> CGImage? {
        guard let ctx = CGContext(data: nil, width: image.width, height: image.height, bitsPerComponent: 8,
                                  bytesPerRow: 0, space: space,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
        return ctx.makeImage()
    }

    private static func encodeJPEG(_ image: CGImage, quality: CGFloat) -> Data? {
        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dest, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { return nil }
        return data as Data
    }
}
