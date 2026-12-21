import Foundation

// MARK: - Catalogue enums

enum GarmentCategory: String, CaseIterable, Identifiable, Codable, Hashable {
    case lehenga
    case suit
    case abaya
    case gharara
    case sharara
    case patiala
    case palazzo
    case churidar
    case kameez
    case frock
    case top

    var id: String { rawValue }

    var label: String {
        switch self {
        case .lehenga: return "Lehenga"
        case .suit: return "Pakistani suit"
        case .abaya: return "Abaya"
        case .gharara: return "Gharara"
        case .sharara: return "Sharara"
        case .patiala: return "Patiala"
        case .palazzo: return "Palazzo"
        case .churidar: return "Churidar"
        case .kameez: return "Kameez"
        case .frock: return "Frock"
        case .top: return "Top"
        }
    }

    var sizePresets: [String] {
        switch self {
        case .suit, .gharara, .sharara, .patiala, .palazzo, .churidar: return ["Unstitched", "S", "M", "L", "XL", "XXL"]
        case .abaya: return ["52", "54", "56", "58", "60", "Free size"]
        case .lehenga: return ["Semi-stitched", "Unstitched", "S", "M", "L", "XL", "Custom fit"]
        case .kameez: return ["S", "M", "L", "XL", "XXL"]
        case .frock: return ["S", "M", "L", "XL", "XXL", "Free size"]
        case .top: return ["XS", "S", "M", "L", "XL", "XXL"]
        }
    }
}

enum StudioScene: String, CaseIterable, Identifiable, Hashable {
    case studio
    case haveli
    case eid

    var id: String { rawValue }

    var label: String {
        switch self {
        case .studio: return "Studio"
        case .haveli: return "Haveli"
        case .eid: return "Eid evening"
        }
    }
}

// MARK: - API contract: /api/studio/*

struct StudioStatus: Decodable {
    let configured: Bool
}

struct GenerateResponse: Decodable {
    struct Job: Decodable { let id: String }
    let jobs: [Job]
}

enum JobState: String, Decodable {
    case pending
    case generating
    case completed
    case failed

    var isTerminal: Bool { self == .completed || self == .failed }
}

struct StudioJob: Decodable {
    let id: String
    let status: JobState
    let imageURL: String?
    let error: String?

    enum CodingKeys: String, CodingKey {
        case id, status, error
        case imageURL = "image_url"
    }
}

// MARK: - API contract: /api/upload

struct UploadResponse: Decodable {
    let imageURL: String

    enum CodingKeys: String, CodingKey {
        case imageURL = "image_url"
    }
}

// MARK: - API contract: /api/products

struct ProductInput: Encodable {
    var name: String
    var price: Int
    var originalPrice: Int?
    var category: GarmentCategory
    var description: String?
    var imageURL: String?
    var imageURLs: [String]
    var sizes: [String]
    var soldOutSizes: [String] = []
    var featured: Bool
    var soldOut: Bool = false

    enum CodingKeys: String, CodingKey {
        case name, price, category, description, sizes, featured
        case originalPrice = "original_price"
        case imageURL = "image_url"
        case imageURLs = "image_urls"
        case soldOutSizes = "sold_out_sizes"
        case soldOut = "sold_out"
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(price, forKey: .price)
        // Explicit null clears any sale price.
        if let originalPrice { try c.encode(originalPrice, forKey: .originalPrice) } else { try c.encodeNil(forKey: .originalPrice) }
        try c.encode(category, forKey: .category)
        if let description, !description.isEmpty { try c.encode(description, forKey: .description) }
        if let imageURL { try c.encode(imageURL, forKey: .imageURL) }
        try c.encode(imageURLs, forKey: .imageURLs)
        try c.encode(sizes, forKey: .sizes)
        try c.encode(soldOutSizes, forKey: .soldOutSizes)
        try c.encode(featured, forKey: .featured)
        try c.encode(soldOut, forKey: .soldOut)
    }
}

/// Only the id is needed from the created product. Accepts string or numeric ids.
struct CreatedProduct: Decodable {
    let id: String

    enum CodingKeys: String, CodingKey { case id }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        if let s = try? c.decode(String.self, forKey: .id) {
            id = s
        } else if let i = try? c.decode(Int.self, forKey: .id) {
            id = String(i)
        } else {
            throw DecodingError.dataCorruptedError(forKey: .id, in: c, debugDescription: "Product id missing")
        }
    }
}

// MARK: - Error body {"error": string, "code": string}

struct APIErrorBody: Decodable {
    let error: String?
    let code: String?
}

// MARK: - Product description + AI naming (/api/studio/name)

/// The required "About this piece" details. Same questions for every product.
enum PieceDetails {
    static let fabrics = ["Georgette", "Chiffon", "Velvet", "Silk", "Raw silk", "Organza", "Net", "Crepe", "Cotton", "Lawn", "Linen", "Nida", "Jersey"]
    static let work = ["Zari", "Sequins", "Mirror work", "Thread embroidery", "Gota patti", "Stone / beads", "Chikankari", "Lace", "Print", "Plain"]
    static let occasions = ["Bridal", "Wedding guest", "Party", "Festive / Eid", "Casual", "Daily wear"]

    static func pieces(for category: GarmentCategory) -> [String] {
        switch category {
        case .suit: return ["Kameez", "Salwar", "Trousers", "Sharara", "Gharara", "Dupatta"]
        case .lehenga: return ["Lehenga skirt", "Choli / blouse", "Dupatta", "Can-can"]
        case .abaya: return ["Abaya", "Hijab / scarf", "Belt", "Inner slip"]
        case .gharara: return ["Kameez", "Gharara", "Dupatta"]
        case .sharara: return ["Kameez", "Sharara", "Dupatta"]
        case .patiala: return ["Kameez", "Patiala salwar", "Dupatta"]
        case .palazzo: return ["Kameez", "Palazzo", "Dupatta"]
        case .churidar: return ["Kameez / anarkali", "Churidar", "Dupatta"]
        case .kameez: return ["Kameez", "Dupatta"]
        case .frock: return ["Frock", "Bottoms", "Dupatta"]
        case .top: return ["Top", "Shrug / jacket"]
        }
    }
}

struct NameRequest: Encodable {
    let category: GarmentCategory
    let fabric: String
    let colour: String
    let work: String
    let pieces: String
    let occasion: String
    let notes: String?
    let imageURL: String?

    enum CodingKeys: String, CodingKey {
        case category, fabric, colour, work, pieces, occasion, notes
        case imageURL = "image_url"
    }
}

struct NameResponse: Decodable {
    let name: String
}

struct ColourResponse: Decodable {
    let colour: String
    let base: String?
}

// MARK: - API contract: product management (GET/PATCH/DELETE /api/products)

/// A posting as stored on the website. Decoding is lenient: prices may arrive as
/// numbers or numeric strings, and older rows may lack newer fields.
struct Product: Decodable, Identifiable, Hashable {
    let id: String
    var name: String
    var price: Int
    var originalPrice: Int?
    /// Raw category key; `garmentCategory` maps it to the app's enum.
    var category: String
    var description: String
    var imageURLs: [String]
    var sizes: [String]
    var soldOutSizes: [String]
    var featured: Bool
    var soldOut: Bool
    var createdAt: String?
    /// Shown on the website. Hidden pieces stay here in the app.
    var listed: Bool
    /// Stock counts per size, or `Product.unsizedKey` for a piece without sizes. Empty = not counted.
    var stock: [String: Int]

    static let unsizedKey = "_"
    /// At or below this many pieces left, a counted piece shows as low stock.
    static let lowStockLevel = 2

    var isCounted: Bool { !stock.isEmpty }
    /// Keys that are counted, in display order.
    var countedKeys: [String] { sizes.isEmpty ? (stock[Self.unsizedKey] != nil ? [Self.unsizedKey] : []) : sizes.filter { stock[$0] != nil } }
    var totalUnits: Int { countedKeys.reduce(0) { $0 + (stock[$1] ?? 0) } }
    var lowStockKeys: [String] { countedKeys.filter { (1...Self.lowStockLevel).contains(stock[$0] ?? 0) } }
    var isLowStock: Bool { !isOutOfStock && !lowStockKeys.isEmpty }

    var garmentCategory: GarmentCategory? { GarmentCategory(rawValue: category) }
    var cover: URL? { imageURLs.first.flatMap(URL.init(string:)) }
    /// Every size is marked out of stock (the website then treats the piece as sold out).
    var allSizesOut: Bool { !sizes.isEmpty && sizes.allSatisfy(soldOutSizes.contains) }
    var isOutOfStock: Bool { soldOut || allSizesOut }
    var onSale: Bool { (originalPrice ?? 0) > price }

    enum CodingKeys: String, CodingKey {
        case id, name, price, category, description, sizes, featured
        case originalPrice = "original_price"
        case imageURL = "image_url"
        case imageURLs = "image_urls"
        case soldOutSizes = "sold_out_sizes"
        case soldOut = "sold_out"
        case createdAt = "created_at"
        case listed, stock
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        if let s = try? c.decode(String.self, forKey: .id) {
            id = s
        } else {
            id = String(try c.decode(Int.self, forKey: .id))
        }
        name = (try? c.decode(String.self, forKey: .name)) ?? ""
        price = Self.rupees(c, .price) ?? 0
        originalPrice = Self.rupees(c, .originalPrice)
        category = (try? c.decode(String.self, forKey: .category)) ?? ""
        description = (try? c.decodeIfPresent(String.self, forKey: .description)) ?? ""
        var urls = ((try? c.decodeIfPresent([String].self, forKey: .imageURLs)) ?? nil) ?? []
        if urls.isEmpty, let cover = try? c.decodeIfPresent(String.self, forKey: .imageURL), !cover.isEmpty {
            urls = [cover]
        }
        imageURLs = urls
        sizes = ((try? c.decodeIfPresent([String].self, forKey: .sizes)) ?? nil) ?? []
        soldOutSizes = ((try? c.decodeIfPresent([String].self, forKey: .soldOutSizes)) ?? nil) ?? []
        featured = ((try? c.decodeIfPresent(Bool.self, forKey: .featured)) ?? nil) ?? false
        soldOut = ((try? c.decodeIfPresent(Bool.self, forKey: .soldOut)) ?? nil) ?? false
        createdAt = try? c.decodeIfPresent(String.self, forKey: .createdAt)
        listed = ((try? c.decodeIfPresent(Bool.self, forKey: .listed)) ?? nil) ?? true
        if let ints = try? c.decodeIfPresent([String: Int].self, forKey: .stock) {
            stock = ints
        } else if let doubles = try? c.decodeIfPresent([String: Double].self, forKey: .stock) {
            stock = doubles.mapValues { Int($0) }
        } else {
            stock = [:]
        }
    }

    private static func rupees(_ c: KeyedDecodingContainer<CodingKeys>, _ key: CodingKeys) -> Int? {
        if let d = try? c.decodeIfPresent(Double.self, forKey: key) { return Int(d.rounded()) }
        if let s = try? c.decodeIfPresent(String.self, forKey: key), let d = Double(s) { return Int(d.rounded()) }
        return nil
    }
}

/// Full replacement of a posting's editable fields (PATCH /api/products/:id).
/// Every field is sent, so clearing a value (sale price, description) really clears it.
struct ProductUpdate: Encodable {
    var name: String
    var price: Int
    var originalPrice: Int?
    var category: String
    var description: String
    var imageURLs: [String]
    var sizes: [String]
    var soldOutSizes: [String]
    var featured: Bool
    var soldOut: Bool
    var listed: Bool
    /// Sent only when the counts changed: the server then sets sold-out from them.
    var stock: [String: Int]?

    enum CodingKeys: String, CodingKey {
        case name, price, category, description, sizes, featured, listed, stock
        case originalPrice = "original_price"
        case imageURLs = "image_urls"
        case soldOutSizes = "sold_out_sizes"
        case soldOut = "sold_out"
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(price, forKey: .price)
        if let originalPrice { try c.encode(originalPrice, forKey: .originalPrice) } else { try c.encodeNil(forKey: .originalPrice) }
        try c.encode(category, forKey: .category)
        try c.encode(description, forKey: .description)
        try c.encode(imageURLs, forKey: .imageURLs)
        try c.encode(sizes, forKey: .sizes)
        try c.encode(soldOutSizes, forKey: .soldOutSizes)
        try c.encode(featured, forKey: .featured)
        try c.encode(soldOut, forKey: .soldOut)
        try c.encode(listed, forKey: .listed)
        if let stock { try c.encode(stock, forKey: .stock) }
    }
}

extension ProductUpdate {
    init(_ p: Product) {
        self.init(name: p.name, price: p.price, originalPrice: p.originalPrice, category: p.category,
                  description: p.description, imageURLs: p.imageURLs, sizes: p.sizes,
                  soldOutSizes: p.soldOutSizes, featured: p.featured, soldOut: p.soldOut,
                  listed: p.listed, stock: nil)
    }
}

/// Indian-style rupee formatting, e.g. "₹12,500".
enum Rupees {
    private static let formatter: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "en_IN")
        f.maximumFractionDigits = 0
        return f
    }()

    static func format(_ amount: Int) -> String {
        "₹" + (formatter.string(from: NSNumber(value: amount)) ?? String(amount))
    }
}
