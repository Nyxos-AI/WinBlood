#requires -RunAsAdministrator
param(
    [Parameter(Mandatory)][string]$Root,
    [Parameter(Mandatory)][ValidateSet('Stable', 'Insider')][string]$Channel
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath $Root).Path
$media = Join-Path $Root 'Media'
$versions = Import-PowerShellDataFile "$PSScriptRoot\Media.psd1"
$pin = $versions[$Channel]
$images = Join-Path $Root 'Images'
$name = "$Channel-$($pin.Build).vhdx"
$path = Join-Path $images "building-$name"
if (Test-Path -LiteralPath "$images\$name") { throw "$name already exists" }

function Get-SourceFile([string]$file, [string]$sha256) {
    $source = Join-Path $media $file
    if ((Get-FileHash -LiteralPath $source).Hash -ne $sha256) { throw "Wrong image or update: $file" }
    $source
}
$image = Get-SourceFile 'install.wim' $versions.Image
$update = Get-SourceFile "$Channel\$($pin.Windows[0])" $pin.Windows[1]
$dotnet = Get-SourceFile "$Channel\$($pin.DotNet[0])" $pin.DotNet[1]

# Service the image before its first boot. Installation and Stable each get a full copy.
New-Item -ItemType Directory -Path $images -Force | Out-Null
New-VHD -Path $path -Dynamic -SizeBytes 96GB | Out-Null
$mounted = Mount-VHD -Path $path -NoDriveLetter -Passthru
try {
    $disk = $mounted | Get-Disk
    if ($disk.PartitionStyle -ne 'RAW' -or $disk.IsBoot -or $disk.IsSystem) { throw 'Expected a blank VHDX' }
    $disk = Initialize-Disk -InputObject $disk -PartitionStyle GPT -PassThru
    $efi = New-Partition -InputObject $disk -Size 260MB -GptType '{c12a7328-f81f-11d2-ba4b-00a0c93ec93b}' -AssignDriveLetter
    Format-Volume -Partition $efi -FileSystem FAT32 -NewFileSystemLabel System -Confirm:$false | Out-Null
    $os = New-Partition -InputObject $disk -UseMaximumSize -AssignDriveLetter
    Format-Volume -Partition $os -FileSystem NTFS -NewFileSystemLabel Windows -Confirm:$false | Out-Null
    if ($efi.DriveLetter -notmatch '^[A-Z]$' -or $os.DriveLetter -notmatch '^[A-Z]$') { throw 'Missing drive letter' }
    $windows = "$($os.DriveLetter):\"
    $boot = "$($efi.DriveLetter):"

    Expand-WindowsImage -ImagePath $image -Index 1 -ApplyPath $windows -CheckIntegrity | Out-Null
    Add-WindowsPackage -Path $windows -PackagePath $update -NoRestart | Out-Null
    Add-WindowsPackage -Path $windows -PackagePath $dotnet -NoRestart | Out-Null
    bcdboot.exe (Join-Path $windows 'Windows') /s $boot /f UEFI | Out-Null
    if ($LASTEXITCODE) { throw "BCDBoot failed ($LASTEXITCODE)" }
} finally {
    Dismount-VHD -Path $path
}
Rename-Item -LiteralPath $path -NewName $name
