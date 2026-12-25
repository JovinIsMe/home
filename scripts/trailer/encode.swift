// Turns a folder of numbered pictures and a WAV into an MP4 (H.264 and AAC).
// encode <pictures> <sound.wav> <film.mp4> <frames a second> <megabits a second>
import AVFoundation
import ImageIO

let arguments = CommandLine.arguments
let folder = URL(fileURLWithPath: arguments[1])
let film = URL(fileURLWithPath: arguments[3])
let rate = Int32(arguments[4])!
let megabits = Double(arguments[5])!
let pictures = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
  .filter { $0.pathExtension == "jpg" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
let first = CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(pictures[0] as CFURL, nil)!, 0, nil)!
let (width, height) = (first.width, first.height)

try? FileManager.default.removeItem(at: film)
let writer = try AVAssetWriter(outputURL: film, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
    AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
    AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: Int(megabits * 1_000_000), AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoExpectedSourceFrameRateKey: Int(rate), AVVideoMaxKeyFrameIntervalKey: Int(rate) * 2,
  ],
])
let frames = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
  kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
])
let audio = AVAssetWriterInput(mediaType: .audio, outputSettings: [
  AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48_000, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 256_000,
])
writer.add(video)
writer.add(audio)

let sound = AVURLAsset(url: URL(fileURLWithPath: arguments[2]))
let reader = try AVAssetReader(asset: sound)
let samples = AVAssetReaderTrackOutput(track: try await sound.loadTracks(withMediaType: .audio)[0], outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
reader.add(samples)
reader.startReading()
guard writer.startWriting() else { fatalError("\(String(describing: writer.error))") }
writer.startSession(atSourceTime: .zero)

func paint(_ picture: URL) -> CVPixelBuffer {
  var buffer: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, frames.pixelBufferPool!, &buffer)
  let source = CGImageSourceCreateWithURL(picture as CFURL, nil)!
  let image = CGImageSourceCreateImageAtIndex(source, 0, nil)!
  CVPixelBufferLockBaseAddress(buffer!, [])
  // The picture's own colour space, so its values are kept as they are.
  let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer!), width: width, height: height, bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(buffer!), space: image.colorSpace!,
    bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(buffer!, [])
  return buffer!
}

let done = DispatchGroup()
done.enter()
audio.requestMediaDataWhenReady(on: DispatchQueue(label: "sound")) {
  while audio.isReadyForMoreMediaData {
    guard let next = samples.copyNextSampleBuffer() else {
      audio.markAsFinished()
      done.leave()
      return
    }
    audio.append(next)
  }
}
let batch = 16
for start in stride(from: 0, to: pictures.count, by: batch) {
  let group = Array(pictures[start..<min(start + batch, pictures.count)])
  var painted = [CVPixelBuffer?](repeating: nil, count: group.count)
  painted.withUnsafeMutableBufferPointer { slots in
    let slots = UncheckedSendableBox(slots)
    DispatchQueue.concurrentPerform(iterations: group.count) { slots.value[$0] = paint(group[$0]) }
  }
  for (offset, buffer) in painted.enumerated() {
    while !video.isReadyForMoreMediaData { try await Task.sleep(nanoseconds: 1_000_000) }
    if !frames.append(buffer!, withPresentationTime: CMTime(value: Int64(start + offset), timescale: rate)) {
      fatalError("\(String(describing: writer.error))")
    }
  }
}
video.markAsFinished()
await withCheckedContinuation { next in done.notify(queue: .global()) { next.resume() } }
await writer.finishWriting()
guard writer.status == .completed else { fatalError("\(String(describing: writer.error))") }

struct UncheckedSendableBox<Value>: @unchecked Sendable {
  let value: Value
  init(_ value: Value) { self.value = value }
}
