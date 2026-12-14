param(
    [Parameter(Mandatory)] [string] $InstallerPath,
    [Parameter(Mandatory)] [string] $ScreenshotPath,
    [Parameter(Mandatory)] [string] $FinishScreenshotPath
)

$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'This test requires a disposable GitHub-hosted Windows runner.'
}

$installDir = "$env:LOCALAPPDATA\Programs\Dinogarten"
$exe = "$installDir\Dinogarten.exe"
$uninstaller = "$installDir\Uninstall Dinogarten.exe"
$startShortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Dinogarten.lnk'
$desktopShortcut = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Dinogarten.lnk'
$save = "$env:APPDATA\dinogarten\players.json"

function Assert-CleanInstallation {
    if (Get-Process -Name Dinogarten -ErrorAction SilentlyContinue) {
        throw 'Dinogarten is running.'
    }
    foreach ($path in $installDir, $startShortcut, $desktopShortcut) {
        if (Test-Path -LiteralPath $path) { throw "Found an existing installation path at $path" }
    }
    $uninstallKeys = @(
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
    )
    foreach ($key in $uninstallKeys) {
        if ((Test-Path -LiteralPath $key) -and (Get-ItemProperty "$key\*" | Where-Object { $_.DisplayName -like 'Dinogarten*' })) {
            throw "Found a Dinogarten registration under $key"
        }
    }
}

Assert-CleanInstallation
$players = @((Get-Content -LiteralPath $save -Raw | ConvertFrom-Json).players)
if ($players.Count -ne 1 -or $players[0].name -cne 'Rex') {
    throw 'The expected player from the installed-game smoke test was not found.'
}
$saveHash = (Get-FileHash -LiteralPath $save).Hash

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class WizardWindow {
    public struct Rect {
        public int Left, Top, Right, Bottom;
    }

    private delegate bool VisitWindow(IntPtr window, IntPtr data);

    [DllImport("user32.dll")]
    private static extern bool EnumChildWindows(IntPtr window, VisitWindow visit, IntPtr data);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr size,
        StringBuilder text, uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr wParam,
        IntPtr lParam, uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern IntPtr GetDlgItem(IntPtr window, int id);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr window, out Rect rect);

    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr window, IntPtr deviceContext, uint flags);

    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();

    public static string GetText(IntPtr window) {
        const uint WM_GETTEXT = 0x000D;
        const uint SMTO_ABORTIFHUNG = 0x0002;
        var text = new StringBuilder(256);
        SendMessageTimeout(window, WM_GETTEXT, (IntPtr)text.Capacity, text, SMTO_ABORTIFHUNG, 100, out _);
        return text.ToString();
    }

    public static IntPtr FindControl(IntPtr window, string label) {
        var found = IntPtr.Zero;
        EnumChildWindows(window, (child, data) => {
            if (GetText(child).Replace("&", "") != label) return true;
            found = child;
            return false;
        }, IntPtr.Zero);
        return found;
    }

    public static bool Click(IntPtr control) {
        const uint BM_CLICK = 0x00F5;
        return PostMessage(control, BM_CLICK, IntPtr.Zero, IntPtr.Zero);
    }

    public static bool IsChecked(IntPtr control) {
        const uint BM_GETCHECK = 0x00F0;
        const uint SMTO_ABORTIFHUNG = 0x0002;
        var status = SendMessageTimeout(control, BM_GETCHECK, IntPtr.Zero, IntPtr.Zero,
            SMTO_ABORTIFHUNG, 1000, out var result);
        if (status == IntPtr.Zero) throw new InvalidOperationException("Could not read a setup checkbox.");
        return result == (IntPtr)1;
    }
}
'@

function Wait-WizardPage($title, $seconds) {
    $timeout = [System.Diagnostics.Stopwatch]::StartNew()
    while (-not $installer.HasExited -and $timeout.Elapsed.TotalSeconds -lt $seconds) {
        $installer.Refresh()
        $window = $installer.MainWindowHandle
        if ($window -ne [IntPtr]::Zero -and [WizardWindow]::FindControl($window, $title) -ne [IntPtr]::Zero) {
            return $window
        }
        Start-Sleep -Milliseconds 250
    }
    throw "The setup page '$title' was not visible on the runner desktop."
}

function Invoke-WizardButton($window, $label) {
    $button = [WizardWindow]::GetDlgItem($window, 1)
    if ($button -eq [IntPtr]::Zero -or [WizardWindow]::GetText($button).Replace('&', '') -ne $label) {
        throw "The setup button '$label' was not available."
    }
    [void] [WizardWindow]::SetForegroundWindow($window)
    if (-not [WizardWindow]::Click($button)) { throw "Could not click '$label'." }
}

function Save-WizardWindow($window, $path) {
    $rect = [WizardWindow+Rect]::new()
    if (-not [WizardWindow]::GetWindowRect($window, [ref] $rect)) {
        throw 'Could not measure the Dinogarten setup window.'
    }
    $width = $rect.Right - $rect.Left
    $height = $rect.Bottom - $rect.Top
    $bitmap = [System.Drawing.Bitmap]::new($width, $height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $deviceContext = $graphics.GetHdc()
        try {
            if (-not [WizardWindow]::PrintWindow($window, $deviceContext, 2)) {
                throw 'The runner could not capture the Dinogarten setup window.'
            }
        }
        finally {
            $graphics.ReleaseHdc($deviceContext)
        }
        $bodyPixel = $bitmap.GetPixel([int] ($width * 0.88), [int] ($height * 0.62))
        if ($bodyPixel.GetBrightness() -lt 0.5) {
            throw 'The runner returned a blank capture of the Dinogarten setup window.'
        }
        $screenshot = [System.IO.Path]::GetFullPath($path)
        [void] [System.IO.Directory]::CreateDirectory([System.IO.Path]::GetDirectoryName($screenshot))
        $bitmap.Save($screenshot, [System.Drawing.Imaging.ImageFormat]::Png)
        Write-Host "Captured the Dinogarten setup at $screenshot"
    }
    finally {
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}

[void] [WizardWindow]::SetProcessDPIAware()
$installer = Start-Process -FilePath (Resolve-Path -LiteralPath $InstallerPath) -PassThru
$startedInstalling = $false
try {
    $window = Wait-WizardPage 'Welcome to Dinogarten' 25
    Save-WizardWindow $window $ScreenshotPath
    Invoke-WizardButton $window 'Next >'
    $startedInstalling = $true

    $window = Wait-WizardPage 'Dinogarten is ready to play!' 90
    $openGame = [WizardWindow]::FindControl($window, 'Open Dinogarten now')
    $createShortcut = [WizardWindow]::FindControl($window, 'Create a desktop shortcut')
    foreach ($option in $openGame, $createShortcut) {
        if ($option -eq [IntPtr]::Zero -or [WizardWindow]::IsChecked($option)) {
            throw 'The finish page must offer unchecked launch and desktop shortcut options.'
        }
    }
    if (Test-Path -LiteralPath $desktopShortcut) {
        throw 'A desktop shortcut was created before it was requested.'
    }
    Save-WizardWindow $window $FinishScreenshotPath

    [void] [WizardWindow]::SetForegroundWindow($window)
    if (-not [WizardWindow]::Click($createShortcut)) { throw 'Could not click the desktop shortcut option.' }
    $timeout = [System.Diagnostics.Stopwatch]::StartNew()
    while (-not [WizardWindow]::IsChecked($createShortcut) -and $timeout.Elapsed.TotalSeconds -lt 2) {
        Start-Sleep -Milliseconds 50
    }
    if (-not [WizardWindow]::IsChecked($createShortcut) -or [WizardWindow]::IsChecked($openGame)) {
        throw 'Could not select the desktop shortcut option.'
    }
    if (-not [WizardWindow]::Click($openGame)) { throw 'Could not click the launch option.' }
    $timeout.Restart()
    while (-not [WizardWindow]::IsChecked($openGame) -and $timeout.Elapsed.TotalSeconds -lt 2) {
        Start-Sleep -Milliseconds 50
    }
    if (-not [WizardWindow]::IsChecked($openGame) -or -not [WizardWindow]::IsChecked($createShortcut)) {
        throw 'The finish page should allow both options together.'
    }
    Invoke-WizardButton $window 'Finish'
    if (-not $installer.WaitForExit(10000) -or $installer.ExitCode -ne 0) {
        throw 'Dinogarten setup did not finish successfully.'
    }
    if (-not (Test-Path -LiteralPath $desktopShortcut -PathType Leaf)) {
        throw 'The requested desktop shortcut is missing.'
    }
    $shell = New-Object -ComObject WScript.Shell
    if ($shell.CreateShortcut($desktopShortcut).TargetPath -ne $exe) {
        throw 'The desktop shortcut does not open the installed copy of Dinogarten.'
    }
    $timeout.Restart()
    do {
        Start-Sleep -Milliseconds 250
        $game = Get-Process -Name Dinogarten -ErrorAction SilentlyContinue |
            Where-Object { $_.Path -eq $exe -and $_.MainWindowHandle -ne [IntPtr]::Zero } |
            Select-Object -First 1
    } until ($game -or $timeout.Elapsed.TotalSeconds -ge 45)
    if (-not $game) { throw 'Open Dinogarten now did not open the installed game window.' }
    if (-not $game.CloseMainWindow() -or -not $game.WaitForExit(15000)) {
        throw 'The game window did not close normally.'
    }
    Write-Host 'Finish opened the installed game window and created the requested desktop shortcut.'
}
finally {
    if (-not $installer.HasExited) {
        [void] $installer.CloseMainWindow()
        if (-not $installer.WaitForExit(5000)) {
            $installer.Kill()
            $installer.WaitForExit()
        }
    }
    $installer.Dispose()
    if ($startedInstalling -and (Test-Path -LiteralPath $uninstaller -PathType Leaf)) {
        # On failure, close only our test installation before starting its uninstaller.
        Get-Process -Name Dinogarten -ErrorAction SilentlyContinue |
            Where-Object { $_.Path -eq $exe } | Stop-Process -Force -ErrorAction SilentlyContinue
        $cleanup = Start-Process -FilePath $uninstaller -ArgumentList '/S', '/currentuser' -PassThru -Wait
        if ($cleanup.ExitCode -ne 0) { throw "Wizard test uninstall failed with exit code $($cleanup.ExitCode)." }
        $cleanup.Dispose()
    }
    if ($startedInstalling) {
        Assert-CleanInstallation
        if ((Get-FileHash -LiteralPath $save).Hash -ne $saveHash) {
            throw 'Running the installer wizard and uninstall changed the saved player.'
        }
    }
}
