# Copains

Copains is a Windows desktop launcher and Xbox Series compatibility layer for running a supported title from files you provide.

## Download

Get **copains-setup.exe** from the [latest release](https://github.com/yigitscopain/copains/releases/latest). The release also includes **copains-source.zip** for developers.

The installer runs per user and creates a Copains shortcut. Launch Copains, select your game folder, and follow the setup checks. The launcher can prepare shaders before play.

## Requirements

- Windows 10 or 11, 64-bit
- An x86-64-v3 CPU with AVX2
- NVIDIA RTX or AMD Radeon RX 6000 or newer, with at least 8 GB of VRAM
- Your own supported game files

AMD support is experimental. Driver and hardware behavior may vary. Start with Series S and conservative graphics settings if needed.

## Using the launcher

- Choose **Series S** or **Series X** on the home screen.
- Use **Play** to start, or open its arrow menu for shader preparation and launch options.
- Open **Settings** to adjust graphics, display, controls, and launcher preferences.
- In the game, press **F9** for performance information and **F10** for settings.

## Build from source

Install the Rust toolchain specified by `rust-toolchain.toml`, Node.js, pnpm, the Windows SDK with DXC, and NSIS for installer packaging.

```powershell
cd launcher
pnpm install --frozen-lockfile
pnpm build
cd ..
cargo build --release --locked -p larp
```

For a packaged Windows release, run `scripts/build-release.ps1` from a clean Git checkout. See [development documentation](docs/development/architecture.md) for the project structure.

## Credits and license

Copains is based on [VODKA](https://github.com/skuza-oss/vodka) and its upstream contributors. The source is distributed under GPL-3.0-or-later, with third-party notices retained in the repository. See [LICENSE](LICENSE).

This project is independent of the game's developer and publisher. Game files are not included.

## Community

[Copains community](https://discord.gg/NdkdTAxNDG) · [Report an issue](https://github.com/yigitscopain/copains/issues)
