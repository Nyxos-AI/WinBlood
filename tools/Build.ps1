# Shared by local builds and the desktop lab.
$buildCpu = 'x86-64-v2'
$buildFlags = '--release', '--opt', 's', '--lto', 'thin'

function Build-Binary([string]$Name, [string]$Path) {
    $previous = $env:BLOOD_CPU
    try {
        $env:BLOOD_CPU = $buildCpu
        $log = blood build "$Name.main" @buildFlags -o $Path
        if ($LASTEXITCODE) { throw "Cannot build $Name. $log" }
    } finally {
        $env:BLOOD_CPU = $previous
    }
}

function Build-Installer([string]$Path, [string[]]$Apps) {
    $temp = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) "WinBlood-$([guid]::NewGuid())")
    try {
        $programs = foreach ($name in $Apps + 'indexer') {
            $exe = Join-Path $temp.FullName "$name.exe"
            Build-Binary $name $exe
            $exe
        }
        $setup = Join-Path $temp.FullName 'setup.exe'
        Build-Binary setup $setup
        & $setup --pack $Path @programs | Out-Null
        if ($LASTEXITCODE) { throw 'Cannot pack the installer' }
    } finally {
        Remove-Item -LiteralPath $temp.FullName -Recurse -Force
    }
}
