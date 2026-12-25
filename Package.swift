// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "LastIndex",
    platforms: [.macOS(.v15)],
    targets: [
        .target(
            name: "ArchiveCore", path: "Game",
            exclude: ["Assets.xcassets", "Interface", "Resources", "Music", "LastIndexApp.swift"],
            sources: ["Engine", "World", "Audio", "Stage", "Session.swift"]),
        .testTarget(name: "ArchiveCoreTests", dependencies: ["ArchiveCore"], path: "Tests"),
    ]
)
