# Generates a Google Play Upload Keystore (flash-upload-key.jks), creates android/key.properties,
# and prints the SHA-256 certificate fingerprint for public/.well-known/assetlinks.json.
# NOTE: Both flash-upload-key.jks and android/key.properties are gitignored — back them up securely!

param(
  [string]$KeyAlias = "flash-upload",
  [string]$DName = "CN=Flash Sports, OU=Mobile, O=Sbrsh, L=Chennai, ST=Tamil Nadu, C=IN"
)

$ErrorActionPreference = "Stop"

$keytoolCandidates = @(
  "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe",
  "$env:JAVA_HOME\bin\keytool.exe"
)
$keytool = $keytoolCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $keytool) {
  $cmd = Get-Command keytool.exe -ErrorAction SilentlyContinue
  if ($cmd) { $keytool = $cmd.Source }
}
if (-not $keytool) {
  throw "Could not find keytool.exe. Install Android Studio or set JAVA_HOME."
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $repoRoot "android"
$keystorePath = Join-Path $androidDir "flash-upload-key.jks"
$keyPropsPath = Join-Path $androidDir "key.properties"

if (Test-Path $keystorePath) {
  Write-Host "Keystore already exists at: $keystorePath" -ForegroundColor Yellow
} else {
  $secPass = Read-Host "Enter a strong keystore password (min 8 chars)" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass)
  $plainPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

  if (-not $plainPass -or $plainPass.Length -lt 8) {
    throw "Password must be at least 8 characters."
  }

  & $keytool -genkeypair -v `
    -keystore $keystorePath `
    -alias $KeyAlias `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -storepass $plainPass `
    -keypass $plainPass `
    -dname $DName

  @"
storePassword=$plainPass
keyPassword=$plainPass
keyAlias=$KeyAlias
storeFile=flash-upload-key.jks
"@ | Set-Content -Path $keyPropsPath -Encoding UTF8

  Write-Host "`nCreated keystore: $keystorePath" -ForegroundColor Green
  Write-Host "Created signing config: $keyPropsPath" -ForegroundColor Green
}

if (Test-Path $keyPropsPath) {
  $props = Get-Content $keyPropsPath | Where-Object { $_ -match '=' }
  $pwLine = $props | Where-Object { $_ -match '^storePassword=' } | Select-Object -First 1
  $pw = if ($pwLine) { $pwLine.Substring("storePassword=".Length).Trim() } else { "" }
  if ($pw) {
    Write-Host "`n--- Upload Key Certificate Fingerprints (copy SHA256 to public/.well-known/assetlinks.json) ---" -ForegroundColor Cyan
    & $keytool -list -v -keystore $keystorePath -alias $KeyAlias -storepass $pw | Select-String -Pattern "SHA256:"
  }
}
