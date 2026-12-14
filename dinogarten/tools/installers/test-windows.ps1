# This exercises the installer in a disposable Windows user profile, including
# the normal save location. Never run it on a developer or self-hosted machine.
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'This test requires a disposable GitHub-hosted Windows runner.'
}

$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$installer = "$root\release\Dinogarten-windows.exe"
$version = (Get-Content -Raw "$root\package.json" | ConvertFrom-Json).version
$installDir = "$env:LOCALAPPDATA\Programs\Dinogarten"
$exe = "$installDir\Dinogarten.exe"
$uninstaller = "$installDir\Uninstall Dinogarten.exe"
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Dinogarten.lnk'
$desktop = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Dinogarten.lnk'
$profileDir = "$env:APPDATA\dinogarten"
$save = "$profileDir\players.json"

function Get-DinogartenRegistration($hive) {
    $key = "${hive}:\Software\Microsoft\Windows\CurrentVersion\Uninstall"
    if (Test-Path -LiteralPath $key) {
        Get-ItemProperty "$key\*" | Where-Object { $_.DisplayName -like 'Dinogarten*' }
    }
}

foreach ($path in $installDir, $shortcut, $desktop, $profileDir) {
    if (Test-Path -LiteralPath $path) { throw "Refusing to touch existing path $path" }
}
if ((Get-DinogartenRegistration HKCU) -or (Get-DinogartenRegistration HKLM)) {
    throw 'An existing Dinogarten installation was found.'
}

function Invoke-DinogartenSetup($file) {
    # Wait for the whole process tree, including the uninstaller's temporary copy.
    $process = Start-Process -FilePath $file -ArgumentList '/S', '/currentuser' -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "$file exited with code $($process.ExitCode)" }
}

function Assert-DinogartenInstalled {
    if (Get-Process -Name Dinogarten -ErrorAction SilentlyContinue) {
        throw 'Silent installation launched the game.'
    }
    foreach ($path in $exe, $uninstaller, "$installDir\resources\app.asar", $shortcut) {
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing $path" }
    }
    if ($env:CHECK_WINDOWS_SIGNATURES -eq 'true') {
        foreach ($path in $exe, $uninstaller) {
            $signature = Get-AuthenticodeSignature -LiteralPath $path
            if ($signature.Status -ne 'Valid' -or -not $signature.TimeStamperCertificate) {
                throw "Expected a valid timestamped signature on $path. $($signature.StatusMessage)"
            }
        }
    }
    $entries = @(Get-DinogartenRegistration HKCU)
    if ($entries.Count -ne 1 -or $entries[0].DisplayVersion -ne $version -or (Get-DinogartenRegistration HKLM)) {
        throw "Expected one per-user installation of Dinogarten $version."
    }
    $shell = New-Object -ComObject WScript.Shell
    if ($shell.CreateShortcut($shortcut).TargetPath -ne $exe) { throw 'Incorrect Start menu shortcut target.' }
    if (Test-Path -LiteralPath $desktop) { throw 'The installer created an unrequested desktop shortcut.' }
}

function Invoke-InstalledGame($phase) {
    node "$PSScriptRoot\test-installed-game.mjs" $exe $profileDir $phase "$root\release\windows-game.png"
    if ($LASTEXITCODE -ne 0) { throw "Installed game failed during $phase." }
}

Write-Host "Installing Dinogarten $version for the current user."
Invoke-DinogartenSetup $installer
Assert-DinogartenInstalled
New-Item -ItemType Directory -Path $profileDir | Out-Null
Invoke-InstalledGame create
$originalHash = (Get-FileHash -LiteralPath $save).Hash

# Reinstalling the same build takes NSIS through its existing-install upgrade path.
# A marker in the old app directory ensures a no-op reinstall cannot pass.
Write-Host 'Reinstalling over the existing copy and checking the saved player.'
$marker = New-Item -ItemType File -Path "$installDir\previous-install.test"
Invoke-DinogartenSetup $installer
Assert-DinogartenInstalled
if (Test-Path -LiteralPath $marker.FullName) { throw 'Setup left the old installation in place.' }
if ((Get-FileHash -LiteralPath $save).Hash -ne $originalHash) { throw 'Reinstall changed the save.' }
Invoke-InstalledGame resume

Write-Host 'Uninstalling and checking that player data survives.'
Invoke-DinogartenSetup $uninstaller
foreach ($path in $exe, $uninstaller, $shortcut) {
    if (Test-Path -LiteralPath $path) { throw "Uninstall left $path behind." }
}
if (Get-DinogartenRegistration HKCU) { throw 'Uninstall left the Installed Apps entry behind.' }
if ((Get-FileHash -LiteralPath $save).Hash -ne $originalHash) { throw 'Uninstall changed the save.' }
Write-Host 'Install, launch, reinstall, resume, uninstall and save retention passed.'
