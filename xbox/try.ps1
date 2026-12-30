# Installs the test build on this computer and runs test/xbox-app.mjs against it.
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."
Import-Certificate -FilePath release\xbox-test\Mizly.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$needs = Get-ChildItem release\xbox-test -File | Where-Object { $_.Name -match "\.(appx|msix)$" -and $_.Name -ne "Mizly-xbox.msix" }
foreach ($n in $needs) { try { Add-AppxPackage $n.FullName } catch { "$($n.Name): $($_.Exception.Message)" } }
try { Add-AppxPackage release\xbox-test\Mizly-xbox.msix } catch { "::error::install: $(($_.Exception.Message -replace '\s+', ' '))"; exit 1 }
$app = Get-AppxPackage Mizly.Mizly
CheckNetIsolation LoopbackExempt -a "-n=$($app.PackageFamilyName)"
$listen = Start-Process CheckNetIsolation -ArgumentList "LoopbackExempt -is -n=$($app.PackageFamilyName)" -PassThru -WindowStyle Hidden
$env:MIZLY_APP = "shell:AppsFolder\$($app.PackageFamilyName)!App"
node test/xbox-app.mjs; $code = $LASTEXITCODE
if ($code) { Get-WinEvent -FilterHashtable @{LogName = "Application"; Level = 2} -MaxEvents 4 -ErrorAction Ignore | ForEach-Object { "::error::event: $(($_.Message -replace '\s+', ' ').Substring(0, [math]::Min(700, ($_.Message -replace '\s+', ' ').Length)))" } }
Stop-Process $listen -ErrorAction Ignore
exit $code
