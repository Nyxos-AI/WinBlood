# Build an isolated payload. Only the guest runs the desktop driver.
param(
    [Parameter(Mandatory)][string]$Destination,
    [Parameter(Mandatory)][string[]]$Apps,
    [string]$Language = 'en-US',
    [switch]$Preview,
    [Parameter(Mandatory)][ValidateSet('test', 'compare', 'reference', 'bench')][string]$Mode,
    [switch]$Startup,
    [switch]$System,
    [int]$Pairs,
    [int]$Seed,
    [int]$Files
)

$ErrorActionPreference = 'Stop'
$Mode = $Mode.ToLowerInvariant()
$payload = (New-Item -ItemType Directory -Path $Destination).FullName
. "$PSScriptRoot/../tools/Build.ps1"

# Identify the actual inputs, even when building a working tree between releases.
function Source-Hash {
    $root = $PWD.Path
    [string[]]$paths = Get-ChildItem apps,pkg,internal,tests/fixtures,workspace.blood -Recurse -File |
        Where-Object Extension -In '.blood', '.ico', '.svg' |
        ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') }
    [Array]::Sort($paths, [StringComparer]::Ordinal)
    $lines = foreach ($path in $paths) { "$((Get-FileHash -LiteralPath $path).Hash)  $path" }
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($lines -join [char]10))).Replace('-', '')
    } finally { $sha.Dispose() }
}

Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $fx = [Runtime.InteropServices.RuntimeEnvironment]::GetRuntimeDirectory()
    $sources = (Get-ChildItem tests/parity/*.cs, benchmarks/*.cs -File).FullName
    & "$fx\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /warnaserror+ /codepage:65001 `
        /out:"$payload\Runner.exe" /r:"$fx\WPF\UIAutomationClient.dll" /r:"$fx\WPF\UIAutomationTypes.dll" `
        /r:"$fx\WPF\WindowsBase.dll" /r:System.Web.Extensions.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll @sources
    if ($LASTEXITCODE) { throw 'Cannot build desktop driver' }

    Copy-Item -LiteralPath tests/ui -Destination $payload -Recurse
    if ($Mode -ne 'reference') {
        New-Item -ItemType Directory -Path "$payload\references" | Out-Null
        foreach ($app in $Apps) {
            if ($app -notmatch '^\w+$') { throw 'Invalid app name' }
            $reference = "tests\references\$app.json"
            if ($Preview) { $reference = "tests\references\insider\$app.json" }
            elseif ($Language -ne 'en-US') { $reference = "tests\references\$Language\$app.json" }
            if (!(Test-Path -LiteralPath $reference) -or
                (Get-Content -LiteralPath $reference -Encoding UTF8 -Raw | ConvertFrom-Json).language -ne $Language) {
                throw "No reviewed $Language reference for $app. Run wb.ps1 reference $app first."
            }
            Copy-Item -LiteralPath $reference -Destination "$payload\references"
            if (!$System) { Build-Binary $app "$payload\wb-$app.exe" }
        }
    }
    if ($System) { Build-Installer "$payload\WinBloodSetup.exe" $Apps }
    $video = !$System -and !$Startup -and $Apps -contains 'mediaplayer'
    if ($video -or $Apps -contains 'taskmgr') {
        Build-Binary fixtures "$payload\fixtures.exe"
    }
    if ($video) {
        & "$payload\fixtures.exe" "$payload\Timeline.mp4"
        if ($LASTEXITCODE) { throw 'Cannot create video' }
        if ($Apps -notcontains 'taskmgr') { Remove-Item -LiteralPath "$payload\fixtures.exe" }
    }
    $revision = git rev-parse HEAD
    if ($LASTEXITCODE) { throw 'Cannot identify the revision' }
    $changes = git status --porcelain
    if ($LASTEXITCODE) { throw 'Cannot determine worktree status' }
    $hashes = [ordered]@{}
    foreach ($file in Get-ChildItem -LiteralPath $payload -File -Recurse) {
        $hashes[$file.FullName.Substring($payload.Length + 1)] = (Get-FileHash -LiteralPath $file.FullName).Hash
    }
    [ordered]@{
        Mode = $Mode
        Preview = [bool]$Preview
        Apps = $Apps
        Startup = [bool]$Startup
        Pairs = $Pairs
        Seed = $Seed
        Files = $Files
        Blood = (blood --version)
        CPU = $buildCpu
        Flags = $buildFlags
        Revision = $revision
        Dirty = [bool]$changes
        SourceSHA256 = Source-Hash
        SHA256 = $hashes
    } | ConvertTo-Json | Set-Content -LiteralPath "$payload\settings.json" -Encoding UTF8
} finally {
    Pop-Location
}
