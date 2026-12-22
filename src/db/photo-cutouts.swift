// The product in a photo, by the Mac's own Vision (macOS 14): a picture on stdin, the product's shape
// as a grey PNG of the same size on stdout, nothing when it sees none. Any failure is an exit code.
// src/db/photo-cutouts.ts runs it.
import CoreImage
import Foundation
import Vision

// Not `VNImageRequestHandler(data:)`: it reads the colours differently and draws another shape.
let photo = CIImage(data: FileHandle.standardInput.readDataToEndOfFile())!
let handler = VNImageRequestHandler(ciImage: photo)
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
if let found = request.results?.first {
  let shape = try found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler)
  let png = CIContext().pngRepresentation(
    of: CIImage(cvPixelBuffer: shape), format: .L8,
    colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!)!
  FileHandle.standardOutput.write(png)
}
