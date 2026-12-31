# Run in the signed-in test user's PowerShell Direct session.
param(
    [Parameter(Mandatory)][string]$Build,
    [Parameter(Mandatory)][string[]]$Packages,
    [Parameter(Mandatory)][string]$Computer,
    [string]$SearchPreview,
    [bool]$CheckIndex = $true
)

$ErrorActionPreference = 'Stop'
if ($env:COMPUTERNAME -ne $Computer -or $env:USERNAME -ne 'Lab') {
    throw 'Expected a WinBlood test machine'
}
$os = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$version = "$($os.CurrentBuild).$($os.UBR)"
if ($os.EditionID -ne 'EnterpriseEval') { throw 'Expected Enterprise Evaluation' }
if ($version -ne $Build) { throw "Expected Windows $Build, found $version" }
$evaluation = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND Name LIKE '%EnterpriseEval%'"
if ($evaluation.LicenseStatus -notcontains 1) { throw 'Windows evaluation is inactive or expired' }
if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\WinBlood') {
    throw 'WinBlood is already installed'
}
if (!(Get-Process explorer -ErrorAction SilentlyContinue)) { throw 'No signed-in desktop' }
$apps = [ordered]@{}
foreach ($relative in 'explorer.exe', 'System32\Taskmgr.exe', 'SystemApps\MicrosoftWindows.Client.CBS_cw5n1h2txyewy\SearchHost.exe') {
    $exe = Get-Item -LiteralPath (Join-Path $env:SystemRoot $relative)
    $apps[$exe.Name] = $exe.VersionInfo.FileVersion
}
$manager = [Windows.Management.Deployment.PackageManager, Windows.Management.Deployment, ContentType=WindowsRuntime]::new()
foreach ($name in $Packages) {
    $package = Get-AppxPackage -Name $name
    if (!$package -or $package.Status -ne 'Ok' -or $package.IsDevelopmentMode -or
            $package.SignatureKind -notin 'Store', 'System') { throw "Check $name" }
    if ($manager.FindPackageForUser('', $package.PackageFullName).IsStub -ne $false) {
        throw "$name is a placeholder. Install the full app from the Store before sealing."
    }
    $apps[$name] = $package.Version.ToString()
}

# The Start menu opens the OneDrive gallery. The Store app opens individual files.
$gallery = Get-AppxPackage -Name Microsoft.OneDrive.Photos
if (!$gallery -or $gallery.Status -ne 'Ok' -or
        (Get-StartApps).AppID -notcontains 'Microsoft.OneDrive.Photos_8wekyb3d8bbwe!OneDrive.App') {
    throw 'Missing Photos gallery in Start'
}
$apps[$gallery.Name] = $gallery.Version.ToString()

$result = [pscustomobject]@{
    Windows = $version
    Edition = $os.EditionID
    Language = [Globalization.CultureInfo]::InstalledUICulture.Name
    Apps = $apps
    Computer = $env:COMPUTERNAME
    User = $env:USERNAME
    IndexedItems = $null
}
if (!$CheckIndex) { return $result }

if ($SearchPreview) {
    $flag = Get-ItemProperty -LiteralPath "HKLM:\$SearchPreview"
    if ($flag.EnabledState -ne 2 -or $flag.EnabledStateOptions -ne 0) { throw 'Search preview setting changed' }
}
if ((Get-Service WSearch).Status -ne 'Running') { throw 'Windows Search is not running' }

if (-not ('SearchIndex' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class SearchIndex {
    // searchapi.h. The unused entries preserve the COM method order.
    [ComImport, Guid("AB310581-AC80-11D1-8DF3-00C04FB6EF69"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IManager {
        void GetIndexerVersionStr(); void GetIndexerVersion(); void GetParameter(); void SetParameter();
        void GetProxyName(); void GetBypassList(); void SetProxy();
        void GetCatalog([MarshalAs(UnmanagedType.LPWStr)] string name, out ICatalog catalog);
    }
    [ComImport, Guid("AB310581-AC80-11D1-8DF3-00C04FB6EF50"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICatalog {
        void GetName(); void GetParameter(); void SetParameter();
        void GetCatalogStatus(out int status, out int reason);
        void Reset(); void Reindex(); void ReindexMatchingURLs(); void ReindexSearchRoot();
        void PutConnectTimeout(); void GetConnectTimeout(); void PutDataTimeout(); void GetDataTimeout();
        void NumberOfItems(out int count);
        void NumberOfItemsToIndex(out int crawl, out int normal, out int high);
    }
    public static int CountWhenIdle() {
        var id = new Guid("7D096C5F-AC08-4F1F-BEB7-5C22C517CE39");
        var manager = (IManager)Activator.CreateInstance(Type.GetTypeFromCLSID(id));
        ICatalog catalog = null;
        try {
            manager.GetCatalog("SystemIndex", out catalog);
            int status, reason, crawl, normal, high, count;
            catalog.GetCatalogStatus(out status, out reason);
            catalog.NumberOfItemsToIndex(out crawl, out normal, out high);
            catalog.NumberOfItems(out count);
            return status == 0 && crawl == 0 && normal == 0 && high == 0 ? count : -1;
        } finally {
            if (catalog != null) Marshal.ReleaseComObject(catalog);
            Marshal.ReleaseComObject(manager);
        }
    }
}
'@
}

# A running service can still be crawling or have an incomplete text index.
function Wait-ForProbe([bool]$present) {
    # Hyper-V can synchronize the guest clock while a checkpoint resumes.
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $items = [SearchIndex]::CountWhenIdle()
        if ($items -gt 0) {
            $rows = $db.Execute($query)
            try {
                if ((-not $rows.EOF) -eq $present) { return $items }
            } finally { $rows.Close() }
        }
        Start-Sleep -Seconds 3
    } while ($timer.Elapsed.TotalMinutes -lt 20)
    throw "SystemIndex did not settle with probe present = $present"
}

$file = 'wblab-' + [guid]::NewGuid().ToString('N') + '.txt'
$path = Join-Path ([Environment]::GetFolderPath('MyDocuments')) $file
$query = "SELECT System.FileName FROM SYSTEMINDEX WHERE System.FileName = '$file' AND CONTAINS(System.Search.Contents, 'cartography')"
$db = New-Object -ComObject ADODB.Connection
try {
    $db.Open("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")
    Set-Content -LiteralPath $path -Value 'cartography' -Encoding UTF8
    try { $null = Wait-ForProbe $true } finally { Remove-Item -LiteralPath $path }
    $count = Wait-ForProbe $false
} finally {
    if ($db.State) { $db.Close() }
}
$result.IndexedItems = $count
$result
