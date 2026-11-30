# Hace que el doble clic en los proyectos de Lienzo (.lienzoa, .lienzov y .lienzo) los abra en Lienzo.
# Solo afecta a tu usuario de Windows (HKEY_CURRENT_USER) y no necesita permisos de administrador.
# Para deshacerlo, ejecuta este mismo script con el parámetro -Quitar.
param([switch]$Quitar)

$root = $PSScriptRoot
# Usa Lienzo.exe si existe (junto a este script o en dist\Lienzo-win-x64); si no, la versión de desarrollo.
$packaged = @((Join-Path $root 'Lienzo.exe'), (Join-Path $root 'dist\Lienzo-win-x64\Lienzo.exe')) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($packaged) { $exe = $packaged; $cmd = "`"$exe`" `"%1`"" }
else { $exe = Join-Path $root 'node_modules\electron\dist\electron.exe'; $cmd = "`"$exe`" `"$root`" `"%1`"" }
$types = @(
  @{ ext = '.lienzoa'; id = 'Lienzo.Animacion'; desc = 'Animación de Lienzo' },
  @{ ext = '.lienzov'; id = 'Lienzo.Video'; desc = 'Proyecto de video de Lienzo' },
  @{ ext = '.lienzo';  id = 'Lienzo.Imagen'; desc = 'Proyecto de imagen de Lienzo' }
)

if ($Quitar) {
  foreach ($t in $types) {
    Remove-Item -Path "HKCU:\Software\Classes\$($t.id)" -Recurse -ErrorAction SilentlyContinue
    Remove-Item -Path "HKCU:\Software\Classes\$($t.ext)" -Recurse -ErrorAction SilentlyContinue
  }
  Write-Host 'Asociaciones quitadas.'
} else {
  if (-not (Test-Path $exe)) { Write-Host "No encuentro $exe. Abre Lienzo una vez con Lienzo.bat para instalarlo."; exit 1 }
  foreach ($t in $types) {
    $cls = "HKCU:\Software\Classes\$($t.id)"
    New-Item -Path "$cls\shell\open\command" -Force | Out-Null
    New-Item -Path "$cls\DefaultIcon" -Force | Out-Null
    Set-Item -Path $cls -Value $t.desc
    Set-Item -Path "$cls\DefaultIcon" -Value "`"$exe`",0"
    Set-Item -Path "$cls\shell\open\command" -Value $cmd
    New-Item -Path "HKCU:\Software\Classes\$($t.ext)" -Force | Out-Null
    Set-Item -Path "HKCU:\Software\Classes\$($t.ext)" -Value $t.id
  }
  Write-Host "Listo: el doble clic en .lienzoa, .lienzov y .lienzo abre Lienzo ($exe)."
}

# Avisar al Explorador de Windows del cambio
Add-Type -Namespace Win -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, System.IntPtr a, System.IntPtr b);'
[Win.Shell]::SHChangeNotify(0x08000000, 0, [System.IntPtr]::Zero, [System.IntPtr]::Zero)
