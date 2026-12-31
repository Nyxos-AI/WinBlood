# Windows 11 lab

[Desktop checks](../../tests/README.md#desktop-checks) and [benchmarks](../../benchmarks/METHOD.md)
use disposable Hyper-V guests with a local test account. Keep the lab outside the checkout.

| Guest | Purpose |
| --- | --- |
| Stable | All eleven apps |
| Insider | Windows Search preview |
| Installation | Setup, restore and system benchmarks |

## Create a guest

Use 64-bit Windows PowerShell as administrator on a Windows 11 PC with Hyper-V.
Set `WINBLOOD_LAB` to an existing directory. Add these files under it.

- `Media\install.wim` from `sources\` on the English (US) [Windows 11 Enterprise Evaluation](https://www.microsoft.com/en-us/evalcenter/download-windows-11-enterprise) 26H2 x64 ISO, build 26300.9457.
- The updates listed in [Media.psd1](Media.psd1) under `Media\Stable\` or `Media\Insider\`. Installation uses Stable media.

```powershell
$root = $env:WINBLOOD_LAB
$role = 'Stable'  # or Insider, Installation
.\tools\lab\Lab.ps1 New $role $root
```

Setup connects the guest for activation and Store updates, then disconnects it
and checks the Windows build, apps and search index before saving the `Clean` checkpoint.
Keep `Lab.xml` private. Run tests from the Windows account that created the guest.

Only Insider sets the undocumented [Search preview](https://blogs.windows.com/windows-insider/2026/10/07/from-searching-to-doing-building-a-faster-more-streamlined-windows-search/)
override in [Media.psd1](Media.psd1). Check Win+S when updating Windows.

If a Store app is a placeholder, install the full app in the guest or supply the
signed `<package name>.msixbundle` in `Media\Apps\`. Photos gallery also requires
[OneDriveSetup.exe](https://learn.microsoft.com/en-us/onedrive/deploy-on-windows).
After completing setup, disconnect the guest and run `.\tools\lab\Lab.ps1 Seal $role $root`.

## Run tests

Use an account with Hyper-V access. The [test commands](../../tests/README.md#desktop-checks)
start and reset the guest automatically. For a manual session, use VMConnect in basic mode.

```powershell
.\tools\lab\Lab.ps1 Reset $role $root
.\tools\lab\Lab.ps1 Check $role $root
.\tools\lab\Lab.ps1 Stop $role $root
```

**Reset and Stop discard changes since Clean.** Reset starts the offline desktop.
Check verifies the running guest against its baseline. Stop leaves the guest off.
