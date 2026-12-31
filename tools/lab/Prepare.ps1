# Run after the first desktop sign-in, on a fresh VM only.
param($Session, [string]$Root, [string[]]$Packages, [switch]$Online)

$ErrorActionPreference = 'Stop'
if ($Online) {
    $inbox = Invoke-Command -Session $Session -ScriptBlock {
        Get-AppxPackage | Where-Object Name -in $using:Packages | Select-Object -ExpandProperty PackageFullName
    }
    if (!(Get-VMNetworkAdapter -VMName $Session.VMName)) { Add-VMNetworkAdapter -VMName $Session.VMName }
    Connect-VMNetworkAdapter -VMName $Session.VMName -SwitchName 'Default Switch'
    try {
        Invoke-Command -Session $Session -ScriptBlock {
            $ErrorActionPreference = 'Stop'
            $end = (Get-Date).AddMinutes(2)
            while (!(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue)) {
                if ((Get-Date) -gt $end) { throw 'No network for the evaluation and Store updates' }
                Start-Sleep -Seconds 3
            }
            cscript.exe //NoLogo "$env:SystemRoot\System32\slmgr.vbs" /ato | Out-Null
            $store = Get-CimInstance -Namespace root\cimv2\mdm\dmmap -ClassName MDM_EnterpriseModernAppManagement_AppManagement01
            $scan = Invoke-CimMethod -InputObject $store -MethodName UpdateScanMethod
            if ($scan.ReturnValue) { throw "Store scan failed ($($scan.ReturnValue))" }

            # The pinned 26H2 media ships older versions of all eight apps.
            $targets = $using:Packages
            $end = (Get-Date).AddMinutes(15)
            do {
                Start-Sleep -Seconds 15
                $apps = @(Get-AppxPackage | Where-Object Name -in $targets)
                if ((Get-Date) -gt $end) { throw 'Finish the Store updates and retry Seal' }
            } while ($apps.Count -ne $targets.Count -or ($apps.PackageFullName | Where-Object { $_ -in $using:inbox }))
        }
    } finally { Disconnect-VMNetworkAdapter -VMName $Session.VMName }
}

# Store updates can leave placeholders. The Photos gallery ships with OneDrive.
$missing = Invoke-Command -Session $Session -ScriptBlock {
    $manager = [Windows.Management.Deployment.PackageManager, Windows.Management.Deployment, ContentType=WindowsRuntime]::new()
    foreach ($app in Get-AppxPackage | Where-Object Name -in $using:Packages) {
        if ($manager.FindPackageForUser('', $app.PackageFullName).IsStub) { "$($app.Name).msixbundle" }
    }
    if (Get-AppxPackage Microsoft.OneDrive.Photos) { return }

    # OneDrive can update before its gallery is registered.
    $folder = "$env:LOCALAPPDATA\Microsoft\OneDrive"
    $client = Get-Item -LiteralPath "$folder\OneDrive.exe" -ErrorAction SilentlyContinue
    $gallery = "$folder\$($client.VersionInfo.FileVersion)\SparsePackage\OneDrivePhotos.msix"
    if (!$client -or !(Test-Path -LiteralPath $gallery)) { return 'OneDriveSetup.exe' }
    foreach ($file in $gallery, "$folder\OneDrive.App.exe") {
        $signature = Get-AuthenticodeSignature -LiteralPath $file
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Microsoft Corporation,*') {
            throw "Expected a Microsoft signature at $file"
        }
    }
    Add-AppxPackage -Path $gallery -ExternalLocation $folder -ErrorAction Stop
}
foreach ($installer in $missing) {
    $source = Join-Path $Root "Media\Apps\$installer"
    if (!(Test-Path -LiteralPath $source)) { throw "Missing full app. Provide $source or install inside the guest." }
    $signature = Get-AuthenticodeSignature -LiteralPath $source
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Microsoft Corporation,*') {
        throw "Expected a Microsoft signature at $source"
    }
    $file = "C:\Windows\Temp\$([guid]::NewGuid())$([IO.Path]::GetExtension($source))"
    try {
        Copy-Item -LiteralPath $source -Destination $file -ToSession $Session
        Invoke-Command -Session $Session -ScriptBlock {
            $ErrorActionPreference = 'Stop'
            if ($using:installer -eq 'OneDriveSetup.exe') {
                $setup = Start-Process -FilePath $using:file -ArgumentList '/silent' -WindowStyle Hidden -PassThru -Wait
                if ($setup.ExitCode) { throw "OneDrive setup failed ($($setup.ExitCode))" }
            } else {
                Add-AppxPackage -Path $using:file -StubPackageOption InstallFull
            }
        }
    } finally {
        Invoke-Command -Session $Session -ScriptBlock {
            if (Test-Path -LiteralPath $using:file) { Remove-Item -LiteralPath $using:file }
        }
    }
}
