# Called through PowerShell Direct in the disposable Installation guest only.
param([string]$Directory, [string]$Hash)
$ErrorActionPreference = 'Stop'
if ($env:COMPUTERNAME -ne 'WB-Installation' -or $env:USERNAME -ne 'Lab' -or
    $Directory -notmatch '^C:\\WB[0-9a-f]{32}$' -or [Diagnostics.Process]::GetCurrentProcess().SessionId -ne 0) {
    throw 'Expected the Installation lab session'
}
$setup = "$Directory\WinBloodSetup.exe"
if ((Get-FileHash -LiteralPath $setup).Hash -ne $Hash -or (Test-Path "$env:ProgramFiles\WinBlood")) {
    throw 'Unexpected installer or previous installation'
}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SetupWindow {
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int id);
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int msg, int w, int l);
    public static IntPtr Find(string cls, int process) {
        IntPtr h = FindWindow(cls, null);
        int id;
        return GetWindowThreadProcessId(h, out id) != 0 && id == process ? h : IntPtr.Zero;
    }
}
"@
function Controls {
    $panel.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
}
$timer = [Diagnostics.Stopwatch]::StartNew()
$process = Start-Process -FilePath $setup -PassThru -WindowStyle Hidden
do {
    Start-Sleep -Milliseconds 250
    if ($process.HasExited -or $timer.Elapsed.TotalSeconds -gt 30) { throw 'Setup did not open' }
    $window = [SetupWindow]::Find('WinBlood.Setup', $process.Id)
} until ($window -ne [IntPtr]::Zero)
$null = [SetupWindow]::ShowWindowAsync($window, 5)
$panel = [System.Windows.Automation.AutomationElement]::FromHandle($window)
do {
    Start-Sleep -Milliseconds 250
    if ($timer.Elapsed.TotalSeconds -gt 40) { throw 'Expected a fresh installation' }
    $items = @(Controls)
    $install = @($items | Where-Object { $_.Current.Name -in 'Install', 'Installieren' -and $_.Current.IsEnabled })
} until ($install.Count -eq 1)
$switches = @($items | Where-Object { $_.Current.ClassName -eq 'ToggleSwitch' })
if ($switches.Count -ne 11) { throw 'Expected eleven apps' }
foreach ($app in $switches) {
    if ($app.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Current.ToggleState -ne 'On') {
        throw 'Not all apps selected'
    }
}
$install[0].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
do {
    Start-Sleep -Milliseconds 500
    $status = (Controls | Where-Object { $_.Current.AutomationId -eq 'Status' }).Current.Name
    if ($timer.Elapsed.TotalSeconds -gt 120) { throw "Installation incomplete: $status" }
} until ($status -in 'Done.', 'Fertig.')
$null = [SetupWindow]::PostMessage($window, 16, 0, 0)
if (!$process.WaitForExit(15000) -or $process.ExitCode) { throw 'Setup did not close cleanly' }

# Start the resident once on the signed-in desktop instead of counting a
# second copy on PowerShell Direct's non-interactive desktop.
foreach ($p in Get-Process -Name search -ErrorAction SilentlyContinue) {
    if ($p.Path -ne "$env:ProgramFiles\WinBlood\search.exe" -or $p.SessionId -ne 0) { throw 'Unexpected Search' }
    $window = [SetupWindow]::Find('WinBloodSearch', $p.Id)
    if ($window -eq [IntPtr]::Zero -or ![SetupWindow]::PostMessage($window, 16, 0, 0) -or !$p.WaitForExit(15000)) {
        throw 'Search did not exit'
    }
}
$versions = Get-Content -LiteralPath "$Directory\versions.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$packages = @($versions.Apps.PSObject.Properties.Name | Where-Object { $_ -like 'Microsoft.*' -and $_ -ne 'Microsoft.OneDrive.Photos' })
if ($packages.Count -ne 8 -or (Get-AppxPackage | Where-Object Name -in $packages)) { throw 'Original registration still active' }
if (@(Get-ChildItem -LiteralPath "$env:ProgramFiles\WinBlood" -Filter '*.exe').Count -ne 13 -or
    !(Get-Service WinBloodIndex) -or (Get-Service WSearch).Status -ne 'Running') {
    throw 'Incomplete installation or disabled Windows Search'
}
