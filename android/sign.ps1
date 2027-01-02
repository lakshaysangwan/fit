# Run after assembleRelease. Key material stays in this Windows user's profile.
param([switch]$CreateKey)

$ErrorActionPreference = "Stop"
if (!$env:JAVA_HOME) { $env:JAVA_HOME = "$env:ProgramFiles\Android\Android Studio\jbr" }
if (!$env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
$keytool = "$env:JAVA_HOME\bin\keytool.exe"
$signer = "$env:ANDROID_HOME\build-tools\37.0.0\lib\apksigner.jar"
$store = "$env:LOCALAPPDATA\Fit\secrets.local"
$key = Join-Path $store "fit-release.p12"
$protected = Join-Path $store "password.dpapi"
$dir = Join-Path $PSScriptRoot "app\build\outputs\apk\release"
$apk = Join-Path $dir "app-release-unsigned.apk"
$metadata = Get-Content -Raw -LiteralPath "$dir\output-metadata.json" | ConvertFrom-Json
$out = Join-Path $dir "Fit-$($metadata.elements[0].versionName).apk"
$links = Join-Path $PSScriptRoot "..\public\.well-known\assetlinks.json"

foreach ($file in @($keytool, $signer, $apk)) {
    if (!(Test-Path -LiteralPath $file)) { throw "Missing $file" }
}
try {
    if ($CreateKey) {
        if ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath $protected) -or (Test-Path -LiteralPath $links)) {
            throw "A signing identity already exists. Restore the original files or omit -CreateKey."
        }
        New-Item -ItemType Directory -Force -Path $store | Out-Null
        $bytes = New-Object byte[] 32
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($bytes)
        $rng.Dispose()
        $env:FIT_SIGN_PASSWORD = [Convert]::ToBase64String($bytes)
        ConvertTo-SecureString -String $env:FIT_SIGN_PASSWORD -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $protected -Encoding ASCII
        & $keytool -genkeypair -keystore $key -storetype PKCS12 -alias fit -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Fit, O=Lakshay Sangwan" -storepass:env FIT_SIGN_PASSWORD -keypass:env FIT_SIGN_PASSWORD
        if ($LASTEXITCODE) { throw "Key generation failed" }
    } else {
        $secret = Get-Content -Raw -LiteralPath $protected
        $password = ConvertTo-SecureString -String $secret.Trim()
        $env:FIT_SIGN_PASSWORD = [System.Net.NetworkCredential]::new("", $password).Password
    }

    & "$env:JAVA_HOME\bin\java.exe" -jar $signer sign --ks $key --ks-key-alias fit --ks-pass env:FIT_SIGN_PASSWORD --alignment-preserved true --out $out $apk
    if ($LASTEXITCODE) { throw "Signing failed" }
} finally {
    Remove-Item Env:\FIT_SIGN_PASSWORD -ErrorAction SilentlyContinue
}

$report = & "$env:JAVA_HOME\bin\java.exe" -jar $signer verify --verbose --print-certs $out
if ($LASTEXITCODE) { throw "Signature verification failed" }
# "Signer #1 certificate" or, since build tools 37, "V3.0 Signer: certificate". Every signature has to come from the same one.
$digests = @($report | Select-String '^(?:Signer #\d+|V[\d.]+ Signer:) certificate SHA-256 digest: ([a-f0-9]{64})$' | ForEach-Object { $_.Matches[0].Groups[1].Value } | Select-Object -Unique)
if ($digests.Count -ne 1) { throw "Could not read one signing certificate" }
$fingerprint = $digests[0].ToUpperInvariant() -replace '(..)(?=.)', '$1:'
if (Test-Path -LiteralPath $links) {
    $association = Get-Content -Raw -LiteralPath $links | ConvertFrom-Json
    if ($association.target.package_name -ne $metadata.applicationId -or $association.target.sha256_cert_fingerprints -notcontains $fingerprint) {
        throw "The APK does not match the website's signing identity."
    }
}
$hash = (Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$out.sha256", "$hash  $(Split-Path $out -Leaf)`n", [Text.Encoding]::ASCII)
Write-Output "Verified $out"
Write-Output "Public signing fingerprint $fingerprint"
