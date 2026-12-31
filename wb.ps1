param(
    [ValidateSet('build', 'test', 'compare', 'reference', 'bench')][string]$Action = 'test',
    [string]$Target,
    [switch]$All,
    [string]$Base = 'HEAD',
    [switch]$List,
    [string]$Lab,
    [switch]$Reuse,
    [switch]$Startup,
    [switch]$System,
    [ValidateRange(1, 100)][int]$Pairs = 10,
    [int]$Seed = 42,
    [ValidateSet(100, 10000, 100000)][int]$Files = 100
)

$ErrorActionPreference = 'Stop'
$Action = $Action.ToLowerInvariant()
if ($Target) { $Target = $Target.ToLowerInvariant() }

function Get-Affected {
    $paths = git diff --no-renames --name-only $Base -- .
    if ($LASTEXITCODE) { throw "Cannot compare with $Base" }
    $new = git ls-files --others --exclude-standard
    if ($LASTEXITCODE) { throw 'Cannot list untracked files' }
    $owners = foreach ($path in @($paths) + @($new)) {
        if (!$path -or $path -like '*.md') { continue }
        if (!(Test-Path -LiteralPath $path)) { return '*' }
        if ($path -match '^(apps|pkg|internal)/([^/]+)/(?:.+\.blood|icon\.(?:ico|svg))$') {
            $Matches[2]
        } elseif ($path -match '^tests/references/(?:[^/]+/)?(\w+)\.json$') {
            $Matches[1]
        } elseif ($path -match '^benchmarks/[^/]+\.blood$') {
            'bench'
        } elseif ($path -match '^tests/parity/(\w+)\.cs$' -and (Test-Path -LiteralPath "tests/references/$($Matches[1]).json")) {
            $Matches[1].ToLowerInvariant()
        } else {
            return '*'
        }
    }
    $owners | Sort-Object -Unique
}

function Get-Tests([string[]]$Names) {
    $targets = @($Names)
    # Include both clients of the index service.
    if ($targets -contains 'indexer') { $targets += 'index' }
    if ($targets | Where-Object { (Test-Path -LiteralPath "pkg/$_") -or (Test-Path -LiteralPath "internal/$_") }) {
        $map = blood map --deps --limit 10000 --json
        if ($LASTEXITCODE) { throw 'Cannot read workspace dependencies' }
        $graph = $map | ConvertFrom-Json
        $edges = $graph.deps
        if (!$edges -or $graph.skipped -or $edges.Count -ge 10000) { return '*' }
        for ($i = 0; $i -lt $targets.Count; $i++) {
            foreach ($edge in $edges) {
                if ($edge.to -notin "pkg/$($targets[$i])", "internal/$($targets[$i])") { continue }
                $caller = Split-Path $edge.from -Leaf
                if ($targets -notcontains $caller) { $targets += $caller }
            }
        }
    }
    $targets | Sort-Object -Unique
}

Push-Location -LiteralPath $PSScriptRoot
try {
    if ($Target -eq '--all') { $All = $true; $Target = '' }
    if ($Startup -and $Action -ne 'bench') { throw 'Use -Startup with bench' }
    if ($System -and ($Action -ne 'bench' -or $Target -or $Startup -or $Reuse -or $PSBoundParameters.ContainsKey('Files'))) {
        throw 'Use bench -System for a full Installation guest comparison'
    }
    if ($Reuse -and $Action -ne 'test') { throw 'Only WinBlood desktop tests can reuse a running VM' }
    $local = $Action -eq 'test' -and !$Lab -and !$Reuse
    if ($All -and $Target) { throw 'Use -All or a target' }
    $name, $tag = $Target -split '\.', 2
    if ($Target -and $Target -notmatch '^\w+(\.\w+)?$') { throw 'Expected package or package.tag' }
    $apps = @((Get-ChildItem 'apps/*/package.blood').Directory.Name | Where-Object { $_ -notin 'setup', 'indexer' })
    if ($Action -eq 'build') {
        if ($tag -or ($PSBoundParameters.Keys | Where-Object { $_ -notin 'Action', 'Target', 'All' })) {
            throw 'Use build or build <app>'
        }
        if ($name -and $name -notin $apps -and $name -notin 'setup', 'indexer', 'fixtures') {
            throw "Unknown app $name"
        }
        . ./tools/Build.ps1
        $dir = [IO.Directory]::CreateDirectory((Join-Path $PWD 'build')).FullName
        if (!$name -or $name -eq 'setup') {
            $path = Join-Path $dir 'WinBloodSetup.exe'
            Build-Installer $path $apps
        } else {
            $path = Join-Path $dir "$name.exe"
            Build-Binary $name $path
        }
        $path
        return
    }
    if ($tag -and !$local) { throw 'Tags select local Blood tests. Use the app name for desktop runs.' }
    if ($Target) { $selected = @($name) }
    elseif ($All -or $Action -eq 'bench') { $selected = @('*') }
    elseif ($Action -eq 'test') { $selected = @(Get-Affected) }
    else { throw 'Specify an app or -All' }
    if (!$selected.Count) { Write-Output 'No code changes. Use -All for the full suite.'; return }
    $targets = @(Get-Tests $selected)
    if ($local) {
        $options = @()
        if ($targets -notcontains '*') { $options += $targets }
        if ($tag) { $options += '--tag', $tag }
        if ($List) { $options += '--list' }
        Write-Host "blood test $options"
        blood test @options
        if ($LASTEXITCODE) { throw 'Blood tests failed' }
        return
    }

    # Task Manager needs a fresh desktop and runs last in the system workload.
    if ($Action -eq 'bench' -and !$System) { $apps = @($apps | Where-Object { $_ -ne 'taskmgr' }) }
    if ($Startup) { $apps = @($apps | Where-Object { $_ -ne 'search' }) }
    if ($targets -contains 'ocr') { $targets += 'taskmgr' }
    if ($targets -notcontains '*') { $apps = @($apps | Where-Object { $_ -in $targets }) }
    if (!$apps.Count) { throw "No desktop comparison for $targets" }
    if ($List) { $apps; return }
    if (!$Lab) { $Lab = $env:WINBLOOD_LAB }
    if (!$Lab) { throw 'Set WINBLOOD_LAB or pass -Lab with the lab directory. See tests/README.md.' }
    & ./tools/lab/Run.ps1 -Root $Lab -Mode $Action -Apps $apps -Reuse:$Reuse -Startup:$Startup -System:$System -Pairs $Pairs -Seed $Seed -Files $Files
} finally {
    Pop-Location
}
