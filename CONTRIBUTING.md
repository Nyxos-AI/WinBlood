# Contributing

Follow the Windows app’s behavior and layout. Prefer shared controls over special cases for small visual differences. For a bug fix, include steps to reproduce it, the Windows build and the original app version. Add a regression test for the behavior you changed.

## Build

Use Git and 64-bit Windows PowerShell on Windows 11 x64. Local scripts must be allowed. Install the [Windows toolchain](https://github.com/anomalyco/blood/blob/v0.0.26/docs/windows-bootstrap.md#what-you-need) with Clang, LLD, Visual Studio’s C++ desktop tools and the Windows SDK. Extract the [Blood 0.0.26 Windows x64 archive](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and add its `bin` directory to `PATH`.

From the repository root, build an app or pack the installer.

```powershell
.\wb.ps1 build notepad
.\wb.ps1 build
```

Both commands write to `build/`. The [build script](tools/Build.ps1) targets `x86-64-v2` for CPUs without AVX2.

## Where to work

- [apps](apps/) holds the apps, installer and indexer. Keep app-specific behavior here.
- [pkg](pkg/README.md) holds reusable libraries. [internal/suite](internal/suite/) holds WinBlood settings, identity and launch rules.
- [workspace.blood](workspace.blood) lists the packages. Each `package.blood` declares its dependencies.
- [site](site/) is the website. It takes its numbers, texts and files from this repository. After changing the tables in the [benchmarks](benchmarks/README.md), run `npm install` and `npm run build` there.

If you edit an app’s `icon.svg`, run `bun -i tools/icons.mjs` and include the updated `icon.ico`.

## Verify

```powershell
.\wb.ps1 test           # local changes and affected packages
blood check
blood test              # full suite
```

[CI](.github/workflows/windows.yml) also compiles the desktop tests, validates the [benchmark data](benchmarks/README.md) and builds the installer.

For UI changes, compare the affected behavior in the [Windows lab](tests/README.md#desktop-checks). List the checks you ran in your pull request.
