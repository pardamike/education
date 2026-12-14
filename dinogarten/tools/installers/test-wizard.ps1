param(
    [Parameter(Mandatory)] [string] $InstallerPath,
    [Parameter(Mandatory)] [string] $ScreenshotPath
)

$ErrorActionPreference = 'Stop'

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
    public static extern bool GetWindowRect(IntPtr window, out Rect rect);

    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr window, IntPtr deviceContext, uint flags);

    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();

    public static bool IsWelcomePage(IntPtr window) {
        var found = false;
        EnumChildWindows(window, (child, data) => {
            var text = new StringBuilder(128);
            SendMessageTimeout(child, 0x000D, (IntPtr)text.Capacity, text, 0x0002, 100, out _);
            found = text.ToString() == "Welcome to Dinogarten";
            return !found;
        }, IntPtr.Zero);
        return found;
    }
}
'@

[void] [WizardWindow]::SetProcessDPIAware()
$installer = Start-Process -FilePath (Resolve-Path -LiteralPath $InstallerPath) -PassThru
try {
    $timeout = [System.Diagnostics.Stopwatch]::StartNew()
    $window = [IntPtr]::Zero
    while (-not $installer.HasExited -and $timeout.Elapsed.TotalSeconds -lt 25) {
        $installer.Refresh()
        $window = $installer.MainWindowHandle
        if ($window -ne [IntPtr]::Zero -and [WizardWindow]::IsWelcomePage($window)) {
            break
        }
        $window = [IntPtr]::Zero
        Start-Sleep -Milliseconds 250
    }
    if ($window -eq [IntPtr]::Zero) {
        throw 'The Dinogarten welcome page was not visible on the runner desktop.'
    }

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
        $screenshot = [System.IO.Path]::GetFullPath($ScreenshotPath)
        [void] [System.IO.Directory]::CreateDirectory([System.IO.Path]::GetDirectoryName($screenshot))
        $bitmap.Save($screenshot, [System.Drawing.Imaging.ImageFormat]::Png)
        Write-Host "Captured the Dinogarten welcome page at $screenshot"
    }
    finally {
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}
finally {
    if (-not $installer.HasExited) {
        # Closing the welcome page cancels setup before it installs anything.
        [void] $installer.CloseMainWindow()
        if (-not $installer.WaitForExit(5000)) {
            $installer.Kill()
            $installer.WaitForExit()
        }
    }
    $installer.Dispose()
}
