// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "LastIndex",
    targets: [
        .target(name: "ArchiveCore", path: "Game/Engine"),
        .testTarget(name: "ArchiveCoreTests", dependencies: ["ArchiveCore"], path: "Tests"),
    ]
)
