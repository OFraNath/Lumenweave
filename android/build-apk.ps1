# Lumenweave — build a debug APK with only local tools (no Gradle, no downloads).
# Chain: aapt2 (manifest) -> javac (Activity) -> d8 (dex) -> zip -> zipalign -> apksigner.
# Output: android\lumenweave-debug.apk  (signed with a local debug keystore)
#
# Usage:  powershell -ExecutionPolicy Bypass -File android\build-apk.ps1

$ErrorActionPreference = 'Stop'

$sdk  = 'D:\PROGRAMAS\Android'
$bt   = Join-Path $sdk 'build-tools\37.0.0'
$aj   = Join-Path $sdk 'platforms\android-37.0\android.jar'
$here = $PSScriptRoot
$repo = Split-Path $here -Parent
$out  = Join-Path $here 'build'

foreach ($req in @($bt, $aj)) {
    if (-not (Test-Path $req)) { throw "missing SDK piece: $req" }
}

# ---- clean ----
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$out\classes", "$out\dex", "$out\stage\assets" | Out-Null

# ---- 1/6 link the manifest into a base APK ----
Write-Host '== 1/6  aapt2 link =='
& "$bt\aapt2.exe" link -o "$out\base.apk" -I $aj `
    --manifest "$here\AndroidManifest.xml" `
    --min-sdk-version 24 --target-sdk-version 37
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link failed' }

# ---- 2/6 compile the Activity ----
# (deprecation notes are expected — the pre-30 immersive path is intentional;
#  stderr must not trip ErrorActionPreference=Stop, so relax it around javac)
Write-Host '== 2/6  javac =='
$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
javac --release 8 -classpath $aj -d "$out\classes" `
    "$here\src\com\lumenweave\game\MainActivity.java" 2>&1 | Out-Null
$javacCode = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($javacCode -ne 0) { throw 'javac failed' }

# ---- 3/6 dex ----
Write-Host '== 3/6  d8 =='
$classFiles = Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object { $_.FullName }
& "$bt\d8.bat" --release --min-api 24 --output "$out\dex" $classFiles
if ($LASTEXITCODE -ne 0) { throw 'd8 failed' }

# ---- 4/6 stage assets ----
Write-Host '== 4/6  staging game files =='
foreach ($item in @('index.html', 'css', 'js', 'vendor')) {
    Copy-Item (Join-Path $repo $item) "$out\stage\assets\" -Recurse -Force
}

# ---- 5/6 package: inject dex + assets into the aapt2-linked APK ----
# (base.apk already carries the binary AndroidManifest.xml + resources.arsc)
Write-Host '== 5/6  packaging + zipalign =='
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open("$out\base.apk", [System.IO.Compression.ZipArchiveMode]::Update)
try {
    # classes.dex must be STORED uncompressed (runtime requirement for modern targets)
    $dexEntry = $zip.CreateEntry('classes.dex', [IO.Compression.CompressionLevel]::NoCompression)
    $dexOut = $dexEntry.Open()
    $dexIn = [IO.File]::OpenRead("$out\dex\classes.dex")
    $dexIn.CopyTo($dexOut)
    $dexIn.Close(); $dexOut.Close()

    # the game — the staging root already holds the assets/ folder
    $stage = Join-Path $out 'stage'
    Get-ChildItem $stage -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($stage.Length + 1).Replace('\', '/')
        $entry = $zip.CreateEntry($rel)
        $es = $entry.Open()
        $bytes = [IO.File]::ReadAllBytes($_.FullName)
        $es.Write($bytes, 0, $bytes.Length)
        $es.Close()
    }
} finally {
    $zip.Dispose()
}
& "$bt\zipalign.exe" -f 4 "$out\base.apk" "$out\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }

# ---- 6/6 sign (debug key, generated once and kept) ----
Write-Host '== 6/6  signing =='
$ks = Join-Path $here 'debug.keystore'
if (-not (Test-Path $ks)) {
    keytool -genkeypair -keystore $ks -storepass android -keypass android `
        -alias androiddebugkey -dname "CN=Android Debug,O=Android,C=US" `
        -keyalg RSA -keysize 2048 -validity 10000
    if ($LASTEXITCODE -ne 0) { throw 'keytool failed' }
}
$apk = Join-Path $here 'lumenweave-debug.apk'
& "$bt\apksigner.bat" sign `
    --ks $ks --ks-pass pass:android --key-pass pass:android `
    --v1-signing-enabled false --v2-signing-enabled true `
    --out $apk "$out\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw 'apksigner failed' }
& "$bt\apksigner.bat" verify $apk
if ($LASTEXITCODE -ne 0) { throw 'signature verify failed' }

$size = [math]::Round((Get-Item $apk).Length / 1MB, 1)
# convenience copy at the repo root — easiest place to grab it from the phone
Copy-Item $apk (Join-Path $repo 'lumenweave-debug.apk') -Force
Write-Host ""
Write-Host "OK -> $apk  ($size MB)  (+ copy at repo root)"
Write-Host "install:  D:\PROGRAMAS\Android\platform-tools\adb.exe install -r `"$apk`""