# Builds the Xbox app into release/xbox: the app, and the Microsoft packages it needs next to it. Signed with a certificate made for this once, which is enough for Developer Mode.
# -tested makes the same app for test/xbox-app.mjs, in release/xbox-test: that one asks the test what to do.
param([switch]$tested)
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."
$cert = New-SelfSignedCertificate -Type Custom -Subject "CN=Mizly" -KeyUsage DigitalSignature -FriendlyName "Mizly" -CertStoreLocation "Cert:\CurrentUser\My" -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
$log = "$env:TEMP\mizly.log"; $kind = if ($tested) { "xbox-test" } else { "xbox" }
msbuild xbox\Mizly.csproj /restore /t:Rebuild /m /v:minimal "/flp:logfile=$log;verbosity=minimal" /p:Configuration=Release /p:Tested=$("$tested".ToLower()) /p:Platform=x64 /p:UapAppxPackageBuildMode=SideloadOnly /p:AppxPackageDir=$PWD\xbox\AppPackages\$kind\ /p:AppxPackageSigningEnabled=true /p:PackageCertificateThumbprint=$($cert.Thumbprint)
if ($LASTEXITCODE) {
  Select-String -Path $log -Pattern "error" | Select-Object -ExpandProperty Line -Unique | Select-Object -First 9 | ForEach-Object { "::error::$_" }
  exit 1
}
$from = Get-ChildItem "xbox\AppPackages\$kind" -Directory | Select-Object -First 1
$to = "release\$kind"
Remove-Item $to -Recurse -Force -ErrorAction Ignore; New-Item $to -ItemType Directory | Out-Null
Copy-Item (Get-ChildItem $from.FullName -Include *.msix, *.appx -Recurse | Where-Object { $_.FullName -notmatch "Dependencies" }) "$to\Mizly-xbox.msix"
Copy-Item (Get-ChildItem "$($from.FullName)\Dependencies\x64" -File) $to
Export-Certificate -Cert $cert -FilePath "$to\Mizly.cer" | Out-Null
Get-ChildItem $to | ForEach-Object { "$($_.Name) $([math]::Round($_.Length / 1MB, 1)) MB" }
