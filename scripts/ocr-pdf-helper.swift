#!/usr/bin/env swift
/**
 * Local macOS PDFKit + Apple Vision OCR & Thumbnail Helper for HK BioAtlas.
 *
 * Uses strictly relative / CLI-provided paths (zero hardcoded user paths).
 *
 * Modes:
 *   1) --batch-ocr <jobs.json>
 *      jobs.json is an array of:
 *      { "id": "...", "pdf": "/path/to/file.pdf", "pages": [1, 2], "out": "/path/to/out.json", "scale": 2.0, "languages": ["zh-Hant", "en-US"], "splitSpread": false }
 *      If "pages" is omitted or empty, OCRs all pages (1-indexed).
 *      If "splitSpread" is true and page width > height * 1.15, splits page into left & right halves before OCR so 2-page spreads read cleanly column-by-column.
 *
 *   2) --batch-thumbs <jobs.json>
 *      jobs.json is an array of:
 *      { "id": "...", "pdf": "/path/to/file.pdf", "page": 1, "maxWidth": 900, "quality": 0.68, "out": "/path/to/out.jpg", "crop": [x, y, w, h] }
 *      Optional "crop" is normalized [0..1] in top-left coordinates (x, y, width, height).
 */

import Foundation
import PDFKit
import Vision
import AppKit
import CoreGraphics

struct OcrJob: Decodable {
    let id: String
    let pdf: String
    let pages: [Int]?
    let out: String
    let scale: Double?
    let languages: [String]?
    let splitSpread: Bool?
    let autoColumns: Bool?
}

struct ThumbJob: Decodable {
    let id: String
    let pdf: String
    let page: Int
    let maxWidth: Double?
    let quality: Double?
    let out: String
    let crop: [Double]?
}

struct OcrPageOutput: Encodable {
    let page: Int
    let width: Double
    let height: Double
    let text: String
    let leftText: String?
    let rightText: String?
}

struct OcrFileOutput: Encodable {
    let id: String
    let pdfName: String
    let pageCount: Int
    let pages: [OcrPageOutput]
}

func renderPageToCGImage(_ page: PDFPage, scale: CGFloat) -> CGImage? {
    let rect = page.bounds(for: .mediaBox)
    let width = max(1, Int(ceil(rect.width * scale)))
    let height = max(1, Int(ceil(rect.height * scale)))
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return nil }

    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    ctx.scaleBy(x: scale, y: scale)
    ctx.translateBy(x: -rect.origin.x, y: -rect.origin.y)
    page.draw(with: .mediaBox, to: ctx)
    return ctx.makeImage()
}

func recognizeText(in cgImage: CGImage, languages: [String], autoColumns: Bool = false) -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = languages

    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    do {
        try handler.perform([request])
    } catch {
        fputs("VISION_ERROR: \(error)\n", stderr)
        return ""
    }
    guard let obs = request.results, !obs.isEmpty else { return "" }

    struct LineItem {
        let midY: CGFloat
        let minX: CGFloat
        let maxX: CGFloat
        let midX: CGFloat
        let height: CGFloat
        let text: String
    }

    let items: [LineItem] = obs.compactMap { o in
        guard let top = o.topCandidates(1).first else { return nil }
        let b = o.boundingBox
        return LineItem(midY: b.midY, minX: b.minX, maxX: b.maxX, midX: b.midX, height: b.height, text: top.string)
    }

    func formatColumn(_ colItems: [LineItem]) -> String {
        let sortedByY = colItems.sorted { $0.midY > $1.midY }
        var rows: [[LineItem]] = []
        for item in sortedByY {
            if let lastIdx = rows.indices.last {
                let refY = rows[lastIdx].map { $0.midY }.reduce(0, +) / CGFloat(rows[lastIdx].count)
                let tol = max(0.008, item.height * 0.55)
                if abs(item.midY - refY) <= tol {
                    rows[lastIdx].append(item)
                    continue
                }
            }
            rows.append([item])
        }
        return rows.map { row in
            row.sorted { $0.minX < $1.minX }.map { $0.text }.joined(separator: " ")
        }.joined(separator: "\n")
    }

    if !autoColumns {
        return formatColumn(items)
    }

    // Detect clean vertical gutters from body observations (width <= 0.42)
    let bins = 100
    var cov = Array(repeating: 0, count: bins)
    for it in items {
        if (it.maxX - it.minX) > 0.42 { continue }
        let b0 = max(0, min(bins - 1, Int(floor(it.minX * CGFloat(bins)))))
        let b1 = max(0, min(bins - 1, Int(ceil(it.maxX * CGFloat(bins))) - 1))
        if b0 <= b1 {
            for b in b0...b1 { cov[b] += 1 }
        }
    }

    // Find zero-coverage gutters of width >= 2 bins inside x in [0.18, 0.82]
    var gutters: [CGFloat] = []
    var i = 18
    while i <= 82 {
        if cov[i] == 0 {
            let start = i
            while i <= 82 && cov[i] == 0 { i += 1 }
            let end = i - 1
            if end - start + 1 >= 2 {
                // Only keep gutter if there is real content on both sides
                let leftSum = cov[0..<start].reduce(0, +)
                let rightSum = cov[(end + 1)..<bins].reduce(0, +)
                if leftSum >= 3 && rightSum >= 3 {
                    gutters.append(CGFloat(start + end + 1) / CGFloat(2 * bins))
                }
            }
        } else {
            i += 1
        }
    }

    if gutters.isEmpty {
        return formatColumn(items)
    }

    var buckets: [[LineItem]] = Array(repeating: [], count: gutters.count + 1)
    for it in items {
        var idx = 0
        for g in gutters {
            if it.midX > g { idx += 1 }
        }
        buckets[idx].append(it)
    }

    return buckets
        .filter { !$0.isEmpty }
        .map { formatColumn($0) }
        .joined(separator: "\n\n")
}

func runBatchOcr(manifestPath: String) throws {
    let data = try Data(contentsOf: URL(fileURLWithPath: manifestPath))
    let jobs = try JSONDecoder().decode([OcrJob].self, from: data)
    let total = jobs.count
    print("Starting batch OCR for \(total) job(s)...")

    let lock = NSLock()
    var doneCount = 0

    // Limit concurrency to 4 to keep memory steady on huge PDFs
    let sem = DispatchSemaphore(value: 4)
    let group = DispatchGroup()
    let queue = DispatchQueue(label: "hk.bioatlas.ocr", attributes: .concurrent)

    for job in jobs {
        sem.wait()
        group.enter()
        queue.async {
            defer {
                sem.signal()
                group.leave()
            }
            autoreleasepool {
                let outURL = URL(fileURLWithPath: job.out)
                if FileManager.default.fileExists(atPath: job.out) {
                    lock.lock()
                    doneCount += 1
                    lock.unlock()
                    return
                }
                let pdfURL = URL(fileURLWithPath: job.pdf)
                guard let doc = PDFDocument(url: pdfURL) else {
                    fputs("ERROR: Failed to open \(job.pdf)\n", stderr)
                    return
                }
                let pageCount = doc.pageCount
                let targetPages: [Int]
                if let p = job.pages, !p.isEmpty {
                    targetPages = p.filter { $0 >= 1 && $0 <= pageCount }
                } else {
                    targetPages = Array(1...pageCount)
                }
                let scale = CGFloat(job.scale ?? 2.0)
                let langs = job.languages ?? ["zh-Hant", "en-US"]
                let splitSpread = job.splitSpread ?? false
                let autoColumns = job.autoColumns ?? false

                var pageOutputs: [OcrPageOutput] = []
                for pNum in targetPages {
                    autoreleasepool {
                        guard let page = doc.page(at: pNum - 1) else { return }
                        let rect = page.bounds(for: .mediaBox)
                        guard let img = renderPageToCGImage(page, scale: scale) else { return }

                        if splitSpread && Double(img.width) > Double(img.height) * 1.15 {
                            let halfW = img.width / 2
                            let leftRect = CGRect(x: 0, y: 0, width: halfW, height: img.height)
                            let rightRect = CGRect(x: halfW, y: 0, width: img.width - halfW, height: img.height)
                            let leftTxt = img.cropping(to: leftRect).map { recognizeText(in: $0, languages: langs, autoColumns: autoColumns) } ?? ""
                            let rightTxt = img.cropping(to: rightRect).map { recognizeText(in: $0, languages: langs, autoColumns: autoColumns) } ?? ""
                            let combined = [leftTxt, rightTxt].filter { !$0.isEmpty }.joined(separator: "\n\n--- [SPREAD RIGHT] ---\n\n")
                            pageOutputs.append(OcrPageOutput(
                                page: pNum,
                                width: Double(rect.width),
                                height: Double(rect.height),
                                text: combined,
                                leftText: leftTxt,
                                rightText: rightTxt
                            ))
                        } else {
                            let txt = recognizeText(in: img, languages: langs, autoColumns: autoColumns)
                            pageOutputs.append(OcrPageOutput(
                                page: pNum,
                                width: Double(rect.width),
                                height: Double(rect.height),
                                text: txt,
                                leftText: nil,
                                rightText: nil
                            ))
                        }
                    }
                }

                let output = OcrFileOutput(
                    id: job.id,
                    pdfName: pdfURL.lastPathComponent,
                    pageCount: pageCount,
                    pages: pageOutputs
                )
                do {
                    try FileManager.default.createDirectory(at: outURL.deletingLastPathComponent(), withIntermediateDirectories: true)
                    let enc = JSONEncoder()
                    enc.outputFormatting = [.prettyPrinted]
                    let jsonData = try enc.encode(output)
                    try jsonData.write(to: outURL)
                } catch {
                    fputs("ERROR writing \(job.out): \(error)\n", stderr)
                }

                lock.lock()
                doneCount += 1
                if doneCount % 10 == 0 || doneCount == total {
                    print("OCR progress: \(doneCount)/\(total) (\(job.id))")
                    fflush(stdout)
                }
                lock.unlock()
            }
        }
    }

    group.wait()
    print("Batch OCR complete: \(doneCount)/\(total)")
}

func runBatchThumbs(manifestPath: String) throws {
    let data = try Data(contentsOf: URL(fileURLWithPath: manifestPath))
    let jobs = try JSONDecoder().decode([ThumbJob].self, from: data)
    let total = jobs.count
    print("Rendering \(total) thumbnail(s)...")

    var done = 0
    // Cache open PDF documents by path to avoid re-opening 100MB PDFs repeatedly
    var docCache: [String: PDFDocument] = [:]

    for job in jobs {
        autoreleasepool {
            let doc: PDFDocument?
            if let cached = docCache[job.pdf] {
                doc = cached
            } else if let opened = PDFDocument(url: URL(fileURLWithPath: job.pdf)) {
                docCache[job.pdf] = opened
                doc = opened
            } else {
                doc = nil
            }
            guard let pdfDoc = doc, let page = pdfDoc.page(at: job.page - 1) else {
                fputs("ERROR: Could not open page \(job.page) of \(job.pdf)\n", stderr)
                return
            }

            let rect = page.bounds(for: .mediaBox)
            let targetMaxW = CGFloat(job.maxWidth ?? 900.0)
            let renderScale: CGFloat
            if let crop = job.crop, crop.count == 4, crop[2] > 0.05 {
                let effectiveW = rect.width * CGFloat(crop[2])
                renderScale = min(3.0, max(1.0, targetMaxW / max(1.0, effectiveW)))
            } else {
                renderScale = min(2.5, max(0.5, targetMaxW / max(1.0, rect.width)))
            }

            guard var cgImg = renderPageToCGImage(page, scale: renderScale) else { return }

            if let crop = job.crop, crop.count == 4 {
                let cx = max(0, Int(Double(cgImg.width) * crop[0]))
                let cy = max(0, Int(Double(cgImg.height) * crop[1]))
                let cw = min(cgImg.width - cx, Int(Double(cgImg.width) * crop[2]))
                let ch = min(cgImg.height - cy, Int(Double(cgImg.height) * crop[3]))
                if cw > 10 && ch > 10, let cropped = cgImg.cropping(to: CGRect(x: cx, y: cy, width: cw, height: ch)) {
                    cgImg = cropped
                }
            }

            // Downscale if still wider than maxWidth
            if CGFloat(cgImg.width) > targetMaxW {
                let ratio = targetMaxW / CGFloat(cgImg.width)
                let newW = Int(round(CGFloat(cgImg.width) * ratio))
                let newH = Int(round(CGFloat(cgImg.height) * ratio))
                let cs = CGColorSpaceCreateDeviceRGB()
                if let ctx = CGContext(data: nil, width: newW, height: newH, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) {
                    ctx.interpolationQuality = .high
                    ctx.draw(cgImg, in: CGRect(x: 0, y: 0, width: newW, height: newH))
                    if let scaled = ctx.makeImage() {
                        cgImg = scaled
                    }
                }
            }

            let rep = NSBitmapImageRep(cgImage: cgImg)
            let q = job.quality ?? 0.68
            guard let jpgData = rep.representation(using: .jpeg, properties: [.compressionFactor: q]) else { return }
            let outURL = URL(fileURLWithPath: job.out)
            do {
                try FileManager.default.createDirectory(at: outURL.deletingLastPathComponent(), withIntermediateDirectories: true)
                try jpgData.write(to: outURL)
                done += 1
            } catch {
                fputs("ERROR saving \(job.out): \(error)\n", stderr)
            }
        }
    }
    print("Thumbnail rendering complete: \(done)/\(total)")
}

let args = CommandLine.arguments
if args.count >= 3 && args[1] == "--batch-ocr" {
    try runBatchOcr(manifestPath: args[2])
} else if args.count >= 3 && args[1] == "--batch-thumbs" {
    try runBatchThumbs(manifestPath: args[2])
} else {
    fputs("Usage: ocr-pdf-helper --batch-ocr <jobs.json> | --batch-thumbs <jobs.json>\n", stderr)
    exit(1)
}
