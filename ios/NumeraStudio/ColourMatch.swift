import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import Vision

/// Brings the garment in an AI photo back to the colours of the owner's own photo.
///
/// The image model redraws the dress, so its shade drifts from one result to the next. Here:
///  1. the garment is found in both photos on the phone (background, face and hands left out);
///  2. each garment is summed up as a small palette of colours with their amounts;
///  3. the AI palette is paired with the real one (optimal transport), which gives, for every
///     garment colour, how far it is off. A colour with no counterpart is left alone;
///  4. garment pixels are moved by that amount. Folds, print and texture stay, because a
///     whole colour moves together rather than each pixel being repainted.
/// A result is only used when it measures closer to the original than the AI photo did.
enum ColourMatch {
    struct Output: @unchecked Sendable {
        let jpeg: Data
        let image: CGImage
        /// Average garment colour difference from the owner's photo (CIELAB distance).
        let before: Double
        let after: Double
        /// Share of the garment (0...1) whose colour isn't in the owner's photo at all, such as a
        /// dupatta that wasn't photographed. It is left as the AI made it.
        let unmatched: Double
        /// False when the AI photo was already as close as it gets and is returned unchanged.
        let changed: Bool
    }

    enum Failure: Error { case unreadable, noGarment }

    /// Above this a customer would notice the colour is different.
    static let noticeable = 6.0
    /// The AI drifts by a shade. A colour this close to a real one is a drifted copy of it and is
    /// corrected in full; past `different` it is another colour, and moving it would repaint it.
    private static let sameColour: Float = 17, different: Float = 21

    /// Safe to call off the main thread. `references` are the owner's photos, main one first.
    static func match(generated: Data, references: [Data]) throws -> Output {
        guard let photo = Bitmap(data: generated, maxEdge: 2048) else { throw Failure.unreadable }
        guard let garment = garmentWeights(photo) else { throw Failure.noGarment }

        // The first photo with a clear garment sets the colours. The others only add colours the
        // first one doesn't show (they may be lit differently), so they count for less.
        var target: [Sample] = []
        for data in references {
            guard let reference = Bitmap(data: data, maxEdge: 768),
                  let weights = garmentWeights(reference, allowCloseUp: true) else { continue }
            target += samples(reference, weights, share: target.isEmpty ? 1 : 0.25)
        }
        guard !target.isEmpty else { throw Failure.noGarment }
        let real = palette(target)

        let first = palette(samples(photo, garment, share: 1))
        let (before, unmatched) = difference(first, real)
        var best = photo, bestDifference = before, current = photo
        // Mostly unknown colours: the photo shows something else, so there is nothing to go by.
        if unmatched < 0.5 {
            for pass in 0..<3 {
                let now = palette(samples(current, garment, share: 1))
                // The first pass corrects; later ones only fine-tune what is already close, so a
                // colour that was left alone can't creep towards a wrong one step by step.
                let moves = offsets(now, real).map { o -> Lab in
                    pass == 0 || (o.move * o.move).sum() < 100 ? o.move * o.trust : .zero
                }
                current = shifted(current, garment, by: moves, palette: now)
                let d = difference(palette(samples(current, garment, share: 1)), real).average
                if d < bestDifference - 0.1 { best = current; bestDifference = d } else { break }
            }
        }
        let changed = bestDifference < before
        guard let image = best.cgImage() else { throw Failure.unreadable }
        guard let jpeg = changed ? encode(image) : generated else { throw Failure.unreadable }
        return Output(jpeg: jpeg, image: image, before: before, after: bestDifference,
                      unmatched: max(0, unmatched), changed: changed)
    }

    // MARK: Palette

    typealias Lab = SIMD3<Float>
    struct Sample { var lab: Lab; var weight: Float }
    typealias Palette = [Sample]

    private static let paletteSize = 12
    /// Lightness counts less than hue when pairing colours: folds and shadows aren't new colours.
    private static let pairing = Lab(0.6, 1, 1)

    private static func distance2(_ a: Lab, _ b: Lab) -> Float {
        let d = (a - b) * pairing
        return (d * d).sum()
    }

    /// About 12,000 garment pixels, with weights adding up to `share`.
    private static func samples(_ image: Bitmap, _ weights: [Float], share: Float) -> [Sample] {
        let step = max(1, Int((Double(weights.count) / 40_000).squareRoot()))
        var out: [Sample] = []
        for y in stride(from: 0, to: image.height, by: step) {
            for x in stride(from: 0, to: image.width, by: step) {
                let i = y * image.width + x
                if weights[i] > 0.6 { out.append(Sample(lab: image.lab(at: i), weight: 1)) }
            }
        }
        let each = share / Float(max(out.count, 1))
        for i in out.indices { out[i].weight = each }
        return out
    }

    /// Weighted k-means with a fixed starting point, so the same photo always gives the same result.
    private static func palette(_ points: [Sample]) -> Palette {
        guard let start = points.first else { return [] }
        var centres = [start.lab]
        var nearest = points.map { distance2($0.lab, start.lab) }
        while centres.count < paletteSize {
            // Far from every centre so far, but not a lone odd pixel: take a high percentile.
            let order = nearest.indices.sorted { nearest[$0] < nearest[$1] }
            let pick = order[Int(Double(order.count - 1) * 0.985)]
            if nearest[pick] < 4 { break }
            let c = points[pick].lab
            centres.append(c)
            for i in points.indices { nearest[i] = min(nearest[i], distance2(points[i].lab, c)) }
        }
        var mass = [Float](repeating: 0, count: centres.count)
        for _ in 0..<12 {
            var sum = [Lab](repeating: .zero, count: centres.count)
            mass = [Float](repeating: 0, count: centres.count)
            for p in points {
                var k = 0, bestD = Float.greatestFiniteMagnitude
                for (j, c) in centres.enumerated() {
                    let d = distance2(p.lab, c)
                    if d < bestD { bestD = d; k = j }
                }
                sum[k] += p.lab * p.weight
                mass[k] += p.weight
            }
            for k in centres.indices where mass[k] > 0 { centres[k] = sum[k] / mass[k] }
        }
        let total = mass.reduce(0, +)
        return zip(centres, mass).filter { $0.1 > total * 0.004 }.map { Sample(lab: $0.0, weight: $0.1 / total) }
    }

    // MARK: Pairing

    /// Unbalanced optimal transport (Sinkhorn): pairs colours by closeness and amount, but may
    /// leave some unpaired, since the AI pose shows more or less of the dupatta than the photo.
    private static func plan(_ from: Palette, _ to: Palette) -> [[Float]] {
        let blur: Float = 12, reach: Float = 15 * 15
        let kernel = from.map { a in to.map { b in max(exp(-distance2(a.lab, b.lab) / blur), 1e-30) } }
        let power = reach / (reach + blur)
        var u = [Float](repeating: 1, count: from.count), v = [Float](repeating: 1, count: to.count)
        for _ in 0..<300 {
            for i in from.indices {
                var s: Float = 0
                for j in to.indices { s += kernel[i][j] * v[j] }
                u[i] = pow(from[i].weight / max(s, 1e-30), power)
            }
            for j in to.indices {
                var s: Float = 0
                for i in from.indices { s += kernel[i][j] * u[i] }
                v[j] = pow(to[j].weight / max(s, 1e-30), power)
            }
        }
        return from.indices.map { i in to.indices.map { j in u[i] * kernel[i][j] * v[j] } }
    }

    /// For each AI garment colour: how far off it is, and how sure we are that it is a drifted copy
    /// of a real one (1 = correct it, 0 = a different colour, leave it alone).
    private static func offsets(_ from: Palette, _ to: Palette) -> [(move: Lab, trust: Float)] {
        let pairs = plan(from, to)
        return from.indices.map { i in
            let mass = pairs[i].reduce(0, +)
            guard mass > 1e-12 else { return (.zero, 0) }
            var goal = Lab.zero
            for j in to.indices { goal += to[j].lab * (pairs[i][j] / mass) }
            let distance = distance2(goal, from[i].lab).squareRoot()
            // A big area paired with a mere speck (a dupatta with a bit of embroidery) isn't a match.
            let amount = min(1, 2 * mass / from[i].weight)
            let trust = amount * max(0, min(1, (different - distance) / (different - sameColour)))
            return (goal - from[i].lab, trust)
        }
    }

    /// Average distance over the colours that have a counterpart, and the share that have none.
    private static func difference(_ a: Palette, _ b: Palette) -> (average: Double, unmatched: Double) {
        var sum: Float = 0, matched: Float = 0
        for (o, p) in zip(offsets(a, b), a) {
            sum += (o.move * o.move).sum().squareRoot() * p.weight * o.trust
            matched += p.weight * o.trust
        }
        return (matched > 0 ? Double(sum / matched) : 0, Double(1 - matched))
    }

    // MARK: Applying

    /// Moves garment pixels by the shift of the palette colours they are close to. The shift is
    /// tabulated over all colours first, so it is smooth (no banding) and quick.
    private static func shifted(_ image: Bitmap, _ weights: [Float], by moves: [Lab], palette: Palette) -> Bitmap {
        let n = 33
        var table = [Lab](repeating: .zero, count: n * n * n)
        for r in 0..<n { for g in 0..<n { for b in 0..<n {
            let lab = Bitmap.lab(Float(r) / Float(n - 1), Float(g) / Float(n - 1), Float(b) / Float(n - 1))
            let near = palette.map { distance2(lab, $0.lab) }
            let closest = near.min() ?? 0
            var sum = Lab.zero, total: Float = 0
            for k in palette.indices {
                let w = exp(-(near[k] - closest) / 128)
                sum += moves[k] * w
                total += w
            }
            table[(r * n + g) * n + b] = sum / total
        } } }

        var out = image
        let top = Float(n - 1) / 255
        for i in weights.indices where weights[i] > 0.01 {
            let p = i * 4
            let c = SIMD3<Float>(Float(image.pixels[p]), Float(image.pixels[p + 1]), Float(image.pixels[p + 2])) * top
            let lo = SIMD3<Int>(min(Int(c.x), n - 2), min(Int(c.y), n - 2), min(Int(c.z), n - 2))
            let f = c - SIMD3<Float>(Float(lo.x), Float(lo.y), Float(lo.z))
            var move = Lab.zero
            for corner in 0..<8 {
                let dr = corner & 1, dg = (corner >> 1) & 1, db = corner >> 2
                let w = (dr == 1 ? f.x : 1 - f.x) * (dg == 1 ? f.y : 1 - f.y) * (db == 1 ? f.z : 1 - f.z)
                move += table[((lo.x + dr) * n + lo.y + dg) * n + lo.z + db] * w
            }
            let rgb = Bitmap.rgb(image.lab(at: i) + move * weights[i])
            out.pixels[p] = rgb.x
            out.pixels[p + 1] = rgb.y
            out.pixels[p + 2] = rgb.z
        }
        return out
    }

    // MARK: Finding the garment

    /// 1 on the garment, 0 on the background, face and hands, soft at the outline.
    private static func garmentWeights(_ image: Bitmap, allowCloseUp: Bool = false) -> [Float]? {
        guard let cg = image.cgImage() else { return nil }
        let handler = VNImageRequestHandler(cgImage: cg, options: [:])
        let subject = VNGenerateForegroundInstanceMaskRequest()
        let faces = VNDetectFaceRectanglesRequest()
        let hands = VNDetectHumanHandPoseRequest()
        hands.maximumHandCount = 4
        let body = VNDetectHumanBodyPoseRequest()
        try? handler.perform([subject])
        try? handler.perform([faces])
        try? handler.perform([hands])
        try? handler.perform([body])

        var weights: [Float]
        if let found = subject.results?.first, !found.allInstances.isEmpty,
           let buffer = try? found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler),
           let mask = floats(buffer, width: image.width, height: image.height) {
            weights = mask.map { min(1, max(0, ($0 - 0.15) / 0.7)) }
            let coverage = weights.reduce(0, +) / Float(weights.count)
            if coverage < 0.03 { return nil }
        } else if allowCloseUp {
            // Nothing stands out: a close-up of the cloth. Its middle is all garment.
            weights = [Float](repeating: 0, count: image.width * image.height)
            for y in image.height / 5..<image.height * 4 / 5 {
                for x in image.width / 5..<image.width * 4 / 5 { weights[y * image.width + x] = 1 }
            }
            return weights
        } else {
            return nil
        }

        // Skin: its colour comes from the middle of the face; it is only looked for around the
        // face, hands and feet, so a beige or champagne dress is never mistaken for skin.
        let w = Float(image.width), h = Float(image.height)
        guard let face = (faces.results ?? []).max(by: { $0.boundingBox.width < $1.boundingBox.width })?.boundingBox
        else {
            // No face, but a hand holding or wearing the piece: never read cloth colour from skin.
            guard allowCloseUp, !(hands.results ?? []).isEmpty else { return weights }
            for hand in hands.results ?? [] {
                let points = ((try? hand.recognizedPoints(.all)) ?? [:]).values.filter { $0.confidence > 0.3 }
                guard let x0 = points.map(\.location.x).min(), let x1 = points.map(\.location.x).max(),
                      let y0 = points.map(\.location.y).min(), let y1 = points.map(\.location.y).max() else { continue }
                let pad = max(x1 - x0, y1 - y0) * 0.35
                let left = max(0, Int(Float(x0 - pad) * w)), right = min(image.width, Int(Float(x1 + pad) * w))
                let top = max(0, Int((1 - Float(y1 + pad)) * h)), bottom = min(image.height, Int((1 - Float(y0 - pad)) * h))
                guard left < right, top < bottom else { continue }
                for y in top..<bottom { for x in left..<right { weights[y * image.width + x] = 0 } }
            }
            return weights.reduce(0, +) / Float(weights.count) > 0.03 ? weights : nil
        }
        let faceBox = CGRect(x: face.minX * CGFloat(w), y: (1 - face.maxY) * CGFloat(h),
                             width: face.width * CGFloat(w), height: face.height * CGFloat(h))
        let size = Float(max(faceBox.width, faceBox.height))
        guard let skin = medianLab(image, in: faceBox.insetBy(dx: faceBox.width * 0.25, dy: faceBox.height * 0.25))
        else { return weights }

        var spots: [(x: Float, y: Float, radius: Float)] = [
            (Float(faceBox.midX), Float(faceBox.midY) + size * 0.25, size * 1.15),
        ]
        for hand in hands.results ?? [] {
            let points = ((try? hand.recognizedPoints(.all)) ?? [:]).values.filter { $0.confidence > 0.3 }
            for p in points { spots.append((Float(p.location.x) * w, (1 - Float(p.location.y)) * h, size * 0.3)) }
        }
        for person in body.results ?? [] {
            for joint in [VNHumanBodyPoseObservation.JointName.leftAnkle, .rightAnkle, .leftWrist, .rightWrist] {
                guard let p = try? person.recognizedPoint(joint), p.confidence > 0.3 else { continue }
                spots.append((Float(p.location.x) * w, (1 - Float(p.location.y)) * h, size * 0.8))
            }
        }
        for spot in spots {
            let x0 = max(0, Int(spot.x - spot.radius)), x1 = min(image.width - 1, Int(spot.x + spot.radius))
            let y0 = max(0, Int(spot.y - spot.radius)), y1 = min(image.height - 1, Int(spot.y + spot.radius))
            guard x0 <= x1, y0 <= y1 else { continue }
            for y in y0...y1 {
                for x in x0...x1 {
                    let i = y * image.width + x
                    guard weights[i] > 0 else { continue }
                    let dx = Float(x) - spot.x, dy = Float(y) - spot.y
                    guard dx * dx + dy * dy < spot.radius * spot.radius else { continue }
                    // Chroma decides; shaded and lit skin differ mostly in lightness.
                    let d = (image.lab(at: i) - skin) * Lab(0.35, 1, 1)
                    let off = (d * d).sum().squareRoot()
                    weights[i] = min(weights[i], max(0, min(1, (off - 10) / 6)))
                }
            }
        }
        // The middle of the face is never garment, whatever its colour (eyes, lips, make-up).
        let cx = Float(faceBox.midX), cy = Float(faceBox.midY)
        let rx = Float(faceBox.width) * 0.45, ry = Float(faceBox.height) * 0.5
        for y in max(0, Int(cy - ry))..<min(image.height, Int(cy + ry) + 1) {
            for x in max(0, Int(cx - rx))..<min(image.width, Int(cx + rx) + 1) {
                let dx = (Float(x) - cx) / rx, dy = (Float(y) - cy) / ry
                if dx * dx + dy * dy < 1 { weights[y * image.width + x] = 0 }
            }
        }
        return weights
    }

    private static func medianLab(_ image: Bitmap, in rect: CGRect) -> Lab? {
        var values: [Lab] = []
        for y in max(0, Int(rect.minY))..<max(0, min(image.height, Int(rect.maxY))) {
            for x in max(0, Int(rect.minX))..<max(0, min(image.width, Int(rect.maxX))) {
                values.append(image.lab(at: y * image.width + x))
            }
        }
        guard values.count > 20 else { return nil }
        let mid = values.count / 2
        return Lab(values.map(\.x).sorted()[mid], values.map(\.y).sorted()[mid], values.map(\.z).sorted()[mid])
    }

    private static func floats(_ buffer: CVPixelBuffer, width: Int, height: Int) -> [Float]? {
        guard CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_OneComponent32Float else { return nil }
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
        let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer)
        let rowBytes = CVPixelBufferGetBytesPerRow(buffer)
        var out = [Float](repeating: 0, count: width * height)
        for y in 0..<height {
            let row = base.advanced(by: min(h - 1, y * h / height) * rowBytes)
            for x in 0..<width {
                out[y * width + x] = row.load(fromByteOffset: min(w - 1, x * w / width) * 4, as: Float.self)
            }
        }
        return out
    }

    private static func encode(_ image: CGImage) -> Data? {
        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dest, image, [kCGImageDestinationLossyCompressionQuality: 0.95] as CFDictionary)
        return CGImageDestinationFinalize(dest) ? data as Data : nil
    }

    // MARK: Pixels

    /// 8-bit sRGB pixels. iPhone photos are Display P3, so everything is converted to one colour
    /// space first; comparing raw numbers across the two would itself look like a colour error.
    struct Bitmap {
        let width: Int
        let height: Int
        var pixels: [UInt8]

        init?(data: Data, maxEdge: Int) {
            let options = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: maxEdge,
            ] as CFDictionary
            guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                  let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options) else { return nil }
            width = image.width
            height = image.height
            pixels = [UInt8](repeating: 0, count: width * height * 4)
            let (w, h) = (width, height)
            let drawn = pixels.withUnsafeMutableBytes { bytes -> Bool in
                guard let context = Self.context(bytes.baseAddress, w, h) else { return false }
                context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
                return true
            }
            if !drawn { return nil }
        }

        func cgImage() -> CGImage? {
            var copy = pixels
            return copy.withUnsafeMutableBytes { Self.context($0.baseAddress, width, height)?.makeImage() }
        }

        private static func context(_ data: UnsafeMutableRawPointer?, _ width: Int, _ height: Int) -> CGContext? {
            CGContext(data: data, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                      space: CGColorSpace(name: CGColorSpace.sRGB)!,
                      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        }

        func lab(at i: Int) -> Lab {
            let p = i * 4
            return Self.lab(linear: SIMD3(Self.linear[Int(pixels[p])], Self.linear[Int(pixels[p + 1])], Self.linear[Int(pixels[p + 2])]))
        }

        static func lab(_ r: Float, _ g: Float, _ b: Float) -> Lab {
            lab(linear: SIMD3(toLinear(r), toLinear(g), toLinear(b)))
        }

        private static let linear: [Float] = (0..<256).map { toLinear(Float($0) / 255) }
        private static func toLinear(_ c: Float) -> Float { c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
        private static func toSRGB(_ c: Float) -> Float { c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1 / 2.4) - 0.055 }

        private static func lab(linear c: SIMD3<Float>) -> Lab {
            func f(_ t: Float) -> Float { t > 0.008856 ? cbrt(t) : 7.787 * t + 16 / 116 }
            let x = f((0.4124564 * c.x + 0.3575761 * c.y + 0.1804375 * c.z) / 0.95047)
            let y = f(0.2126729 * c.x + 0.7151522 * c.y + 0.0721750 * c.z)
            let z = f((0.0193339 * c.x + 0.1191920 * c.y + 0.9503041 * c.z) / 1.08883)
            return Lab(116 * y - 16, 500 * (x - y), 200 * (y - z))
        }

        static func rgb(_ lab: Lab) -> SIMD3<UInt8> {
            func f(_ t: Float) -> Float { t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787 }
            let fy = (lab.x + 16) / 116
            let x = f(fy + lab.y / 500) * 0.95047, y = f(fy), z = f(fy - lab.z / 200) * 1.08883
            let c = SIMD3<Float>(3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
                                 -0.9692660 * x + 1.8760108 * y + 0.0415560 * z,
                                 0.0556434 * x - 0.2040259 * y + 1.0572252 * z)
            func byte(_ v: Float) -> UInt8 { UInt8(max(0, min(255, (toSRGB(max(0, min(1, v))) * 255).rounded()))) }
            return SIMD3(byte(c.x), byte(c.y), byte(c.z))
        }
    }
}
