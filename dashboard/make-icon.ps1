# Puts a "Brag Board Dashboard" icon on the Windows desktop. Run: npm run dashboard:icon
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$output = Join-Path $PSScriptRoot 'output'
New-Item -ItemType Directory -Force $output | Out-Null

# Windows needs an .ico: a 22-byte header in front of the app's own PNG icon.
$png = [IO.File]::ReadAllBytes((Join-Path $root 'public\icon-192.png'))
$header = [byte[]](0, 0, 1, 0, 1, 0, 192, 192, 0, 0, 1, 0, 32, 0) + [BitConverter]::GetBytes([int]$png.Length) + [BitConverter]::GetBytes([int]22)
$icon = Join-Path $output 'icon.ico'
[IO.File]::WriteAllBytes($icon, [byte[]]($header + $png))

$path = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Brag Board Dashboard.lnk'
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$shortcut.TargetPath = (Get-Command node).Source
$shortcut.Arguments = '"' + (Join-Path $PSScriptRoot 'open.mjs') + '"'
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = "$icon,0"
$shortcut.WindowStyle = 7 # minimized, so no terminal window pops up
$shortcut.Description = 'Opens the Brag Board usage dashboard'
$shortcut.Save()
Write-Output "Made $path"
