<p align="center">
  <img src=".github/wordmark.svg" width="320" alt="WinBlood">
</p>

<p align="center">
  Familiar apps for Windows 11 x64, rebuilt in <a href="https://blood-lang.org/">Blood</a>.
</p>

<p align="center">
  <a href="https://github.com/Nyxos-AI/WinBlood/releases">Download</a> ·
  <a href="apps/README.md">Apps &amp; compatibility</a> ·
  <a href="benchmarks/README.md">Benchmarks</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Choose from File Explorer, Search, Task Manager, Notepad, Calculator, Clock, Photos, Media Player, Snipping Tool, Camera and Sound Recorder.

## Install

1. Save your work and close the apps you want to replace.
2. Run `WinBloodSetup.exe`, choose your apps and select **Install**. Setup requires [administrator approval](SECURITY.md).
3. If prompted, select **Set as default** and choose the file types in Windows Settings.

## Update or switch back

- **Update** — Open the new installer and select **Update**.
- **Restore one app** — Go to **Settings → Apps → Installed apps → WinBlood → Modify**. Turn the app off and select **Apply**.
- **Restore all apps** — Choose **Uninstall** in the same menu.

Save drafts before switching back. Keep the Store app backups in `%LOCALAPPDATA%\WinBlood\Originals` until the restore finishes. If a restore fails, close the app and select **Retry**.

## Build

Install the [build tools](CONTRIBUTING.md#build) and run Windows PowerShell from the repository root.

```powershell
.\wb.ps1 build          # build\WinBloodSetup.exe
.\wb.ps1 build notepad  # build\notepad.exe
.\wb.ps1 test -All
```

[Packages](pkg/README.md) · [Tests](tests/README.md) · [MIT license](LICENSE) · [Third-party notices](internal/suite/notices.blood)
