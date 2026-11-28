// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "tauri-plugin-mitsumori-ios",
    platforms: [.iOS(.v16)],
    products: [
        .library(name: "tauri-plugin-mitsumori-ios", type: .static, targets: ["MitsumoriIos"])
    ],
    dependencies: [.package(name: "Tauri", path: "../.tauri/tauri-api")],
    targets: [
        .target(name: "MitsumoriIos", dependencies: [.byName(name: "Tauri")], path: "Sources")
    ]
)
