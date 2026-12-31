param(
    [Parameter(Mandatory)][ValidateSet('New', 'Seal', 'Reset', 'Check', 'Stop')][string]$Action,
    [Parameter(Mandatory)][ValidateSet('Stable', 'Insider', 'Installation')][string]$Role,
    [Parameter(Mandatory)][string]$Root,
    [string[]]$Apps
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath $Root).Path
$name = "WinBlood-$Role"
$dir = Join-Path $Root $name
$channel = if ($Role -eq 'Insider') { 'Insider' } else { 'Stable' }
$media = Import-PowerShellDataFile "$PSScriptRoot\Media.psd1"
$pin = $media[$channel]
$build = $pin.Build
$language = $media.Language
$packages = 'Microsoft.ScreenSketch', 'Microsoft.Windows.Photos', 'Microsoft.WindowsAlarms',
    'Microsoft.WindowsCalculator', 'Microsoft.WindowsCamera', 'Microsoft.WindowsNotepad',
    'Microsoft.WindowsSoundRecorder', 'Microsoft.ZuneMusic'

function New-TestMachine {
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (!$user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Creating a guest mounts a disk. Run this step as administrator.'
    }
    if ((Test-Path -LiteralPath $dir) -or (Get-VM -Name $name -ErrorAction SilentlyContinue)) {
        throw "$name already exists"
    }
    $source = Join-Path $Root "Images\$channel-$build.vhdx"
    if (!(Test-Path -LiteralPath $source)) { & "$PSScriptRoot\New-Image.ps1" -Root $Root -Channel $channel }

    New-Item -ItemType Directory -Path $dir | Out-Null
    $path = Join-Path $dir 'Windows.vhdx'
    Copy-Item -LiteralPath $source -Destination $path
    $password = [guid]::NewGuid().ToString('N') + '1Az!'
    $secure = ConvertTo-SecureString $password -AsPlainText -Force
    [pscredential]::new('Lab', $secure) | Export-Clixml -LiteralPath "$dir\Lab.xml"
    $drive = Mount-VHD -Path $path -NoDriveLetter -Passthru
    try {
        $system = $drive | Get-Disk | Get-Partition | Where-Object Type -eq Basic
        if (@($system).Count -ne 1) { throw 'Expected a single Windows partition' }
        $system | Add-PartitionAccessPath -AssignDriveLetter
        $system = Get-Partition -DiskNumber $system.DiskNumber -PartitionNumber $system.PartitionNumber
        if ($system.DriveLetter -notmatch '^[A-Z]$') { throw 'No Windows drive' }
        $panther = "$($system.DriveLetter):\Windows\Panther"
        New-Item -Path $panther -ItemType Directory -Force | Out-Null
        $component = 'processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS"'
        # Enable Microsoft's preview before the first sign-in, inside the Insider guest only.
        $preview = if ($Role -eq 'Insider') {
@"
    <component name="Microsoft-Windows-Deployment" $component>
      <RunSynchronous>
        <RunSynchronousCommand wcm:action="add">
          <Order>1</Order>
          <Path>reg.exe add HKLM\$($pin.SearchPreview) /v EnabledState /t REG_DWORD /d 2 /f</Path>
        </RunSynchronousCommand>
        <RunSynchronousCommand wcm:action="add">
          <Order>2</Order>
          <Path>reg.exe add HKLM\$($pin.SearchPreview) /v EnabledStateOptions /t REG_DWORD /d 0 /f</Path>
          <WillReboot>Always</WillReboot>
        </RunSynchronousCommand>
      </RunSynchronous>
    </component>
"@
        }
@"
<unattend xmlns="urn:schemas-microsoft-com:unattend" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State">
  <settings pass="specialize">
$preview
    <component name="Microsoft-Windows-Shell-Setup" $component>
      <ComputerName>WB-$Role</ComputerName>
    </component>
  </settings>
  <settings pass="oobeSystem">
    <component name="Microsoft-Windows-International-Core" $component>
      <InputLocale>$language</InputLocale><SystemLocale>$language</SystemLocale>
      <UILanguage>$language</UILanguage><UserLocale>$language</UserLocale>
    </component>
    <component name="Microsoft-Windows-Shell-Setup" $component>
      <OOBE>
        <HideEULAPage>true</HideEULAPage><HideOnlineAccountScreens>true</HideOnlineAccountScreens>
        <HideWirelessSetupInOOBE>true</HideWirelessSetupInOOBE><ProtectYourPC>1</ProtectYourPC>
      </OOBE>
      <UserAccounts><LocalAccounts><LocalAccount wcm:action="add">
        <Name>Lab</Name><Group>Administrators</Group>
        <Password><Value>$password</Value><PlainText>true</PlainText></Password>
      </LocalAccount></LocalAccounts></UserAccounts>
      <AutoLogon>
        <Username>Lab</Username><Enabled>true</Enabled><LogonCount>1</LogonCount>
        <Password><Value>$password</Value><PlainText>true</PlainText></Password>
      </AutoLogon>
    </component>
  </settings>
</unattend>
"@ | Set-Content -LiteralPath "$panther\unattend.xml" -Encoding UTF8
    } finally { Dismount-VHD -Path $path }

    $vm = New-VM -Name $name -Generation 2 -MemoryStartupBytes 4GB -VHDPath $path -Path $dir
    $vm.Id.Guid | Set-Content -LiteralPath "$dir\vm.id" -Encoding ASCII
    Set-VM -VM $vm -ProcessorCount 4 -StaticMemory -AutomaticStartAction Nothing -AutomaticStopAction ShutDown `
        -AutomaticCheckpointsEnabled $false -CheckpointType Standard
    Set-VMFirmware -VM $vm -EnableSecureBoot On -SecureBootTemplate MicrosoftWindows
    Set-VMKeyProtector -VM $vm -NewLocalKeyProtector
    Enable-VMTPM -VM $vm
    Set-VMVideo -VM $vm -ResolutionType Single -HorizontalResolution 1920 -VerticalResolution 1080
    Start-VM -VM $vm
}

function Open-Guest {
    $credential = Import-Clixml -LiteralPath "$dir\Lab.xml"
    $end = (Get-Date).AddMinutes(20)
    do {
        $session = New-PSSession -VMName $name -Credential $credential -ErrorAction SilentlyContinue
        if ($session) { return $session }
        Start-Sleep -Seconds 10
    } while ((Get-Date) -lt $end)
    throw "$name did not respond to PowerShell Direct"
}

$provision = $Action -in 'New', 'Seal'
if ($Action -eq 'New') { New-TestMachine }
$vm = Get-VM -Name $name
if ($vm.Id.Guid -ne (Get-Content -LiteralPath "$dir\vm.id" -Raw).Trim()) { throw "Different VM: $name" }
if (Get-VMNetworkAdapter -VM $vm | Where-Object SwitchName) { throw "Disconnect $name first" }
if ($Action -in 'Reset', 'Stop') {
    $snapshot = Get-VMSnapshot -VM $vm -Name Clean
    if ($snapshot.Id.Guid -ne (Get-Content -LiteralPath "$dir\clean.id" -Raw).Trim()) { throw 'Different checkpoint' }
    Restore-VMSnapshot -VMSnapshot $snapshot -Confirm:$false
    if ($Action -eq 'Stop') {
        # Only the restored, disposable copy of Clean can be stopped unattended.
        Stop-VM -Name $name -Force -Confirm:$false
        return
    }
    if ((Get-VM -Name $name).State -ne 'Running') { Start-VM -Name $name }
}
if ($Action -ne 'Reset' -and $vm.State -ne 'Running') { throw "$name is not running" }
if ($provision) {
    if (Get-VMSnapshot -VM $vm) { throw 'Existing checkpoints' }
}

$session = Open-Guest
try {
    if ($provision) {
        Invoke-Command -Session $session -ScriptBlock {
            $ErrorActionPreference = 'Stop'
            if ($env:COMPUTERNAME -ne "WB-$using:Role" -or $env:USERNAME -ne 'Lab') { throw 'Wrong guest' }
            $end = (Get-Date).AddMinutes(10)
            $targets = $using:packages
            while (!(Get-Process explorer -ErrorAction SilentlyContinue) -or
                    @(Get-AppxPackage | Where-Object Name -in $targets).Count -ne $targets.Count -or
                    (Get-Service WSearch).Status -ne 'Running') {
                if ((Get-Date) -gt $end) { throw 'Waiting for first sign-in, inbox apps and Windows Search' }
                Start-Sleep -Seconds 5
            }
            $answer = "$env:SystemRoot\Panther\unattend.xml"
            if (Test-Path -LiteralPath $answer) { Remove-Item -LiteralPath $answer }
            $logon = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
            Set-ItemProperty $logon AutoAdminLogon '0'
            Remove-ItemProperty $logon DefaultPassword -ErrorAction SilentlyContinue
        }
        & "$PSScriptRoot\Prepare.ps1" -Session $session -Root $Root -Packages $packages -Online:($Action -eq 'New')
    }
    $probe = $provision -or !$Apps -or $Apps -contains 'search'
    $result = Invoke-Command -Session $session -FilePath "$PSScriptRoot\Check.ps1" `
        -ArgumentList $build,$packages,"WB-$Role",$pin.SearchPreview,$probe
    $result = $result | Select-Object Windows, Edition, Language, Apps, IndexedItems, Computer, User
    if ($result.Language -ne $language) { throw "Expected $language, found $($result.Language)" }
    if (!$provision) {
        $baseline = Get-Content -LiteralPath "$dir\baseline.json" -Raw | ConvertFrom-Json
        if ($result.Apps.Count -ne @($baseline.Apps.PSObject.Properties).Count) { throw 'Different set of apps' }
        foreach ($app in $baseline.Apps.PSObject.Properties) {
            if ($result.Apps[$app.Name] -ne $app.Value) { throw "Version changed: $($app.Name)" }
        }
        if ($Apps) {
            $connection = [pscustomobject]@{ Session = $session; Versions = $result }
            $session = $null
            return $connection
        }
    }
} finally { if ($session) { Remove-PSSession $session } }

if ($provision) {
    $checkpoint = Checkpoint-VM -VM $vm -SnapshotName Clean -Passthru
    $checkpoint.Id.Guid | Set-Content -LiteralPath "$dir\clean.id" -Encoding ASCII
    $result | ConvertTo-Json | Set-Content -LiteralPath "$dir\baseline.json" -Encoding UTF8
}
$result
