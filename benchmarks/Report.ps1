# Replay the same terminal report without Hyper-V or a running desktop.
param(
    [string[]]$Path = @("$PSScriptRoot\results\stable", "$PSScriptRoot\results\insider", "$PSScriptRoot\results\system.jsonl"),
    [ValidateRange(1, 100)][int]$Pairs = 20,
    [string]$Summary
)

$ErrorActionPreference = 'Stop'
function Median([double[]]$values) {
    [Array]::Sort($values)
    $middle = $values.Length -shr 1
    ($values[$middle] + $values[$values.Length - 1 - $middle]) / 2
}

function Show-System([string]$File) {
    Set-StrictMode -Version Latest
    $rows = @(Get-Content -LiteralPath $File -Encoding UTF8 | ForEach-Object { $_ | ConvertFrom-Json })
    if ($rows.Count -ne 2 * ($Pairs + 1)) { throw "Incomplete series in $File" }
    $values = foreach ($i in 0..($rows.Count - 1)) {
        $r = $rows[$i]
        $pair = $i -shr 1
        if ($r.pair -ne $pair -or $r.position -ne $i % 2 + 1 -or $r.program -cnotin 'Microsoft','WinBlood' -or
            ($i % 2 -and $rows[$i - 1].program -eq $r.program) -or
            ($i -ge 2 -and $rows[$i - 2].program -eq $r.program)) { throw "Invalid system pair $pair" }
        foreach ($name in 'idle','active','loaded','closed') {
            $p = $r.$name
            $seconds = @{ idle = 30; active = 0; loaded = 30; closed = 15 }[$name]
            if ($p.us -le 0 -or $p.us -lt $seconds * 1000000 - 20000 -or $p.total_ticks -le 0 -or
                $p.busy_ticks -lt 0 -or $p.busy_ticks -gt $p.total_ticks -or $p.read_bytes -lt 0 -or $p.written_bytes -lt 0 -or
                $p.ram.Count -ne $seconds + 1 -or $p.commit.Count -ne $seconds + 1 -or
                @($p.ram -le 0).Count -or @($p.commit -le 0).Count) { throw "Invalid $name counters in pair $pair" }
        }
        foreach ($a in $r.batch,$r.update,$r.names,$r.contents,$r.taskmgr,$r.files.sort,$r.files.copy) {
            if ($a.us -le 0 -or $a.last_pending_us -lt 0 -or $a.last_pending_us -gt $a.us) { throw "Invalid interval in pair $pair" }
        }
        if ($r.batch.count -ne 100 -or $r.update.count -ne 1 -or $r.names.count -ne 300 -or $r.contents.count -ne 1 -or
            $r.taskmgr.private_bytes -le 0 -or $r.taskmgr.idle_us -lt 4980000 -or $r.taskmgr.cpu_us -lt 0 -or
            $r.taskmgr.refresh_pending_us -lt 0 -or $r.taskmgr.refresh_us -le 0 -or $r.taskmgr.refresh_us -lt $r.taskmgr.refresh_pending_us) {
            throw "Incorrect workload in pair $pair"
        }
        if ($r.files.copy.count -ne 300) { throw "Incorrect file count in pair $pair" }
        foreach ($a in $r.names,$r.contents) {
            if ($a.first_us -le 0 -or $a.first_us -gt $a.us) { throw "Invalid first hit in pair $pair" }
        }
        if ($pair -eq 0) { continue }
        [ordered]@{
            Program = $r.program
            'Idle RAM (MiB)' = (Median $r.idle.ram) / 1MB
            'Idle CPU (%)' = 100 * $r.idle.busy_ticks / $r.idle.total_ticks
            'Open and use four apps (ms)' = $r.active.us / 1000
            'Work CPU time (ms)' = $r.active.busy_ticks / 10000
            'Work disk read (MiB)' = $r.active.read_bytes / 1MB
            'Work disk written (MiB)' = $r.active.written_bytes / 1MB
            'Four apps RAM (MiB)' = (Median $r.loaded.ram) / 1MB
            'Four apps CPU (%)' = 100 * $r.loaded.busy_ticks / $r.loaded.total_ticks
            'After close RAM (MiB)' = (Median $r.closed.ram) / 1MB
            'After close CPU (%)' = 100 * $r.closed.busy_ticks / $r.closed.total_ticks
            'Index 100 texts (ms)' = $r.batch.us / 1000
            'Update one text (ms)' = $r.update.us / 1000
            'Explorer 300 paths (ms)' = $r.names.us / 1000
            'Explorer content (ms)' = $r.contents.us / 1000
            'Explorer sort (ms)' = $r.files.sort.us / 1000
            'Explorer copy (ms)' = $r.files.copy.us / 1000
            'Task Manager foreground (ms)' = $r.taskmgr.us / 1000
            'Task Manager private (MiB)' = $r.taskmgr.private_bytes / 1MB
            'Task Manager CPU in 5 s (ms)' = $r.taskmgr.cpu_us / 1000
        }
    }
    $ms = @($values | Where-Object Program -eq 'Microsoft')
    $wb = @($values | Where-Object Program -eq 'WinBlood')
    $values[0].Keys | Where-Object { $_ -ne 'Program' } | ForEach-Object {
        [pscustomobject]@{ Metric = $_; Windows = Median $ms.$_; WinBlood = Median $wb.$_ }
    } | Format-Table Metric, @{ Expression = 'Windows'; FormatString = 'N2' }, @{ Expression = 'WinBlood'; FormatString = 'N2' } -AutoSize
}

$files = foreach ($item in $Path) {
    if (Test-Path -LiteralPath $item -PathType Container) {
        Get-ChildItem -LiteralPath $item -Filter '*.jsonl' -File | Select-Object -ExpandProperty FullName
    } else { $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($item) }
}
if (!$files) { throw 'No JSONL files' }
$raw = @($files | Where-Object { [IO.Path]::GetFileName($_) -ne 'system.jsonl' })
$official = !$PSBoundParameters.ContainsKey('Path')
if ($official -and !$raw.Count) { throw 'Missing app benchmarks' }
$failed = $false
if ($raw.Count) {
    Push-Location (Split-Path $PSScriptRoot -Parent)
    try {
        # Keep valid series visible even if the Blood checker rejects another.
        $json = & {
            $ErrorActionPreference = 'Continue'
            blood run bench.main -- $Pairs @raw 2>&1 | ForEach-Object {
                if ($_ -is [Management.Automation.ErrorRecord]) { Write-Host $_ } else { $_ }
            }
        }
        if ($LASTEXITCODE -or !$json) { $failed = $true }
    } finally { Pop-Location }
    if (!$json) { $json = '[]' }
    if ($Summary) { $json | Set-Content -LiteralPath $Summary -Encoding UTF8 }
    $reports = $json | ConvertFrom-Json
    if ($official) {
        $expected = 'scientific-equals', 'camera-settings', 'first-tick', 'paused-skip-30s', 'save-64KiB',
            'zoom-110', 'search-to-calculator', 'first-calculator-match', 'video-mode', 'import-2s-wav',
            'first-rows-100', 'first-rows-10000', 'first-rows-100000',
            'start-calculator', 'start-camera', 'start-clock', 'start-explorer', 'start-mediaplayer',
            'start-notepad', 'start-photos', 'start-snippingtool', 'start-soundrecorder'
        $changes = Compare-Object $expected @($reports.action) -CaseSensitive
        if ($changes) { throw "Missing or unexpected series: $($changes.InputObject -join ', ')" }
    }
    $reports | Format-Table action, pairs,
        @{ Label = 'Win ms'; Expression = { $_.microsoft.median_us / 1000 }; FormatString = 'N2' },
        @{ Label = 'WB ms'; Expression = { $_.winblood.median_us / 1000 }; FormatString = 'N2' },
        @{ Label = 'Time'; Alignment = 'Right'; Expression = {
            $ms = $_.microsoft
            $wb = $_.winblood
            if ($ms.median_pending_us -le $wb.median_us -and $wb.median_pending_us -le $ms.median_us) {
                'unclear'
            } else {
                '{0:+0.#%;-0.#%;0%}' -f ($wb.median_us / $ms.median_us - 1)
            }
        } },
        @{ Label = 'Win MiB'; Expression = { $_.microsoft.median_private_bytes / 1MB }; FormatString = 'N1' },
        @{ Label = 'WB MiB'; Expression = { $_.winblood.median_private_bytes / 1MB }; FormatString = 'N1' } -AutoSize
}
foreach ($file in $files) {
    if ([IO.Path]::GetFileName($file) -eq 'system.jsonl') { Show-System $file }
}
if ($failed) { throw 'Invalid benchmark series' }
