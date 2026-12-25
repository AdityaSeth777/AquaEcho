// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "AquaMotion",
    platforms: [.iOS(.v16), .watchOS(.v10), .macOS(.v13)],
    products: [.library(name: "AquaMotion", targets: ["AquaMotion"])],
    targets: [
        .target(name: "AquaMotion"),
        .testTarget(name: "AquaMotionTests", dependencies: ["AquaMotion"]),
    ]
)
