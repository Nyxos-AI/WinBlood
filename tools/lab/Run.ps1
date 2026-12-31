param(
    [Parameter(Mandatory)][string]$Root,
    [Parameter(Mandatory)][string[]]$Apps,
    [Parameter(Mandatory)][ValidateSet('test', 'compare', 'reference', 'bench')][string]$Mode,
    [switch]$Reuse,
    [switch]$Startup,
    [switch]$System,
    [int]$Pairs,
    [int]$Seed,
    [int]$Files
)

$ErrorActionPreference = 'Stop'
$Mode = $Mode.ToLowerInvariant()
$Root = (Resolve-Path -LiteralPath $Root).Path
if ($Reuse -and $Mode -ne 'test') { throw 'Only WinBlood tests can reuse a VM' }
$dir = if (Test-Path -LiteralPath "$Root\vm.id") { $Root }
    elseif ($System) { Join-Path $Root 'WinBlood-Installation' }
    else { Join-Path $Root 'WinBlood-Stable' }
$Root = Split-Path $dir -Parent
$name = Split-Path $dir -Leaf
$role = $name -replace '^WinBlood-', ''
if ($System -and ($role -ne 'Installation' -or $Mode -ne 'bench' -or $Startup -or $Reuse -or $Apps.Count -ne 11)) {
    throw 'The system benchmark requires a clean Installation guest and all apps'
}
$vm = Get-VM -Id (Get-Content -LiteralPath "$dir\vm.id" -Raw).Trim()
if ($vm.Name -ne $name -or $name -ne "WinBlood-$role") { throw "Expected $name" }
$action = if ($Reuse) { 'Check' } else { 'Reset' }

function Start-Driver([string]$Guest) {
    # PowerShell Direct runs outside the signed-in desktop. Use the VM's keyboard.
    $system = Get-WmiObject -Namespace 'root\virtualization\v2' -Class Msvm_ComputerSystem -Filter "Name='$($vm.Id)'"
    $key = $system.GetRelated('Msvm_Keyboard') | Select-Object -First 1
    $null = $key.TypeKey(27)
    Start-Sleep -Milliseconds 500
    $null = $key.PressKey(91)
    try { $null = $key.TypeKey(82) } finally { $null = $key.ReleaseKey(91) }
    Start-Sleep -Seconds 2
    $null = $key.TypeText("$guest\Runner.exe")
    $null = $key.TypeKey(13)
}

$work = Join-Path ([IO.Path]::GetTempPath()) ('WinBlood-' + [guid]::NewGuid().ToString('N'))
$results = Join-Path $Root ('Results\' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + "-$Mode")
function Invoke-Desktop([string]$Destination) {
    $connection = & "$PSScriptRoot\Lab.ps1" $action $role $Root -Apps $Apps
    $session = $connection.Session
    try {
        $connection.Versions | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$work\versions.json" -Encoding UTF8
        $guest = Invoke-Command -Session $session -ScriptBlock {
            if (Get-Process Runner -ErrorAction SilentlyContinue) { throw 'A desktop test is already running' }
            "$env:SystemDrive\WB$([guid]::NewGuid().ToString('N'))"
        }
        Copy-Item -LiteralPath $work -Destination $guest -Recurse -ToSession $session
        if ($System -and $settings.Program -eq 'WinBlood') {
            Invoke-Command -Session $session -FilePath "$PSScriptRoot\..\..\benchmarks\Install.ps1" `
                -ArgumentList $guest,$settings.SHA256.'WinBloodSetup.exe'
        }
        Start-Driver $guest
        $sampling = [bool]$System
        $started = Get-Date
        do {
            Start-Sleep -Milliseconds 500
            $status = Invoke-Command -Session $session -ScriptBlock {
                if (Test-Path -LiteralPath "$using:guest\done") { return 'done' }
                $runner = Get-Process Runner -ErrorAction SilentlyContinue
                if (!$runner) { return 'missing' }
                if (!$using:sampling) { return 'running' }
                # No remoting traffic while sampling whole-guest counters.
                if (!$runner.WaitForExit(5400000)) { return 'timeout' }
                if (Test-Path -LiteralPath "$using:guest\done") { return 'done' }
                'missing'
            }
            if ($status -eq 'timeout' -or ($status -eq 'missing' -and (Get-Date) -gt $started.AddSeconds(45))) { break }
        } while ($status -ne 'done' -and (Get-Date) -lt $started.AddMinutes(90))

        New-Item -Path $Destination -ItemType Directory | Out-Null
        Copy-Item -LiteralPath "$work\versions.json", "$work\settings.json" -Destination $Destination
        if (Test-Path -LiteralPath "$work\Timeline.mp4") {
            Copy-Item -LiteralPath "$work\Timeline.mp4" -Destination $Destination
        }
        Copy-Item -Path "$guest\out\*" -Destination $Destination -FromSession $session
        if ($status -ne 'done') { throw "Desktop run incomplete ($status)" }
        if ($System -and (Get-Content -LiteralPath "$Destination\status.txt") -eq 'passed') {
            $disk = Invoke-Command -Session $session -ScriptBlock {
                $ErrorActionPreference = 'Stop'
                $installed = Test-Path -LiteralPath "$env:ProgramFiles\WinBlood"
                if ((Get-Service WSearch).Status -ne 'Running') { throw 'Windows Search is not running' }
                if (!$installed) { return }
                if ((Get-Service WinBloodIndex).Status -ne 'Running') { throw 'WinBlood indexer is not running' }
                $root = "$env:ProgramFiles\WinBlood"
                [ordered]@{
                    programs = (Get-ChildItem -LiteralPath $root -File | Measure-Object Length -Sum).Sum
                    names = (Get-ChildItem -LiteralPath "$root\Index" -File | Measure-Object Length -Sum).Sum
                    documents = (Get-ChildItem -LiteralPath "$env:LOCALAPPDATA\WinBlood\Index" -File | Measure-Object Length -Sum).Sum
                } | ConvertTo-Json
            }
            if ($disk) { $disk | Set-Content -LiteralPath "$Destination\disk.json" -Encoding UTF8 }
        }
    } finally { Remove-PSSession -Session $session }
}

try {
    $language = (Get-Content -LiteralPath "$dir\baseline.json" -Raw | ConvertFrom-Json).Language
    & "$PSScriptRoot\..\..\tests\Build.ps1" -Destination $work -Apps $Apps -Mode $Mode -Language $language `
        -Startup:$Startup -System:$System -Pairs $Pairs -Seed $Seed -Files $Files -Preview:($role -eq 'Insider')
    New-Item -Path "$work\out" -ItemType Directory | Out-Null
    $state = if ($Reuse) { 'Running' } else { 'Off' }
    if ((Get-VM -Id $vm.Id).State -ne $state) { throw "$name must be $state" }
    New-Item -Path $results -ItemType Directory | Out-Null
    Write-Host "Results in $results"
    [ordered]@{
        HostCPU = (Get-CimInstance Win32_Processor).Name
        VirtualProcessors = $vm.ProcessorCount
        MemoryBytes = $vm.MemoryStartup
        DynamicMemory = $vm.DynamicMemoryEnabled
    } | ConvertTo-Json | Set-Content -LiteralPath "$results\machine.json" -Encoding UTF8

    # An import or a saved setting in one implementation must not seed the next one.
    $phases = if ($Mode -eq 'compare') { 'test', 'compare' } else { $Mode }
    $settings = Get-Content -LiteralPath "$work\settings.json" -Raw | ConvertFrom-Json
    $settings | Add-Member -NotePropertyName Reuse -NotePropertyValue ([bool]$Reuse)
    $failed = $false
    try {
        if ($System) {
            $settings | Add-Member -NotePropertyMembers @{ Pair = 0; Position = 0; Program = '' }
            $first = [Random]::new($Seed).Next(2)
            $programs = 'Microsoft', 'WinBlood'
            $raw = "$results\system.jsonl"
            foreach ($pair in 0..$Pairs) {
                foreach ($position in 1,2) {
                    $settings.Pair = $pair
                    $settings.Position = $position
                    $settings.Program = $programs[($first + $pair + $position - 1) % 2]
                    $settings | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$work\settings.json" -Encoding UTF8
                    $destination = "$results\$pair-$position"
                    try {
                        Invoke-Desktop $destination
                        if ((Get-Content -LiteralPath "$destination\status.txt") -ne 'passed') {
                            throw (Get-Content -LiteralPath "$destination\report.txt" -Encoding UTF8 -Raw)
                        }
                        [IO.File]::AppendAllText($raw, [IO.File]::ReadAllText("$destination\system.jsonl"))
                    } catch {
                        $failed = $true
                        Write-Host "! $($settings.Program) $pair  $_"
                    }
                }
                if ($failed) { throw "Incomplete system pair in $results" }
            }
            & "$PSScriptRoot\..\..\benchmarks\Report.ps1" $raw $Pairs
            return
        }
        foreach ($phase in $phases) {
            $settings.Mode = $phase
            if ($phase -eq 'compare') {
                $pictures = @(Get-ChildItem "$results\test\*.png" -File | Select-Object -ExpandProperty Name)
                $settings | Add-Member -NotePropertyName Pictures -NotePropertyValue $pictures
            }
            $settings | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$work\settings.json" -Encoding UTF8
            $destination = "$results\$phase"
            Invoke-Desktop $destination
            if ((Get-Content -LiteralPath "$destination\status.txt") -ne 'passed') {
                $failed = $true
                Get-Content -LiteralPath "$destination\report.txt" -Encoding UTF8 |
                    Where-Object { $_ -like '! *' } | Write-Host
            }
        }
    } finally {
        if (!$Reuse) { & "$PSScriptRoot\Lab.ps1" Stop $role $Root }
    }
    if ($Mode -eq 'bench') {
        $raw = @($Apps | ForEach-Object { "$results\bench\$_.jsonl" })
        & "$PSScriptRoot\..\..\benchmarks\Report.ps1" $raw $Pairs "$results\bench\summary.json"
    }
    if ($failed) { throw "Desktop checks failed in $results" }
    if ($Mode -ne 'bench') { Write-Host "$Mode passed ($($Apps.Count))" }
} finally {
    if ((Test-Path -LiteralPath $work) -and (Resolve-Path -LiteralPath $work).Path -eq $work) {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
