# Minimal static file server, localhost only.
# Usage:powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 8101 -Root stage1
param(
  [int]$Port = 8101,
  [string]$Root = '.'
)
$ErrorActionPreference = 'Stop'
$rootPath = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot $Root)).Path.TrimEnd('\') + '\'
# Stages load shared images from ../assets/ (repo root). When serving a single stage folder,
# requests for /assets/... fall back to that shared folder.
$sharedAssets = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'assets')).TrimEnd('\') + '\'
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml'; '.ico' = 'image/x-icon'
}
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Serving $rootPath at http://localhost:$Port/"
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/').Replace('/', '\')
      if ($rel -eq '') { $rel = 'index.html' }
      $full = [IO.Path]::GetFullPath((Join-Path $rootPath $rel))
      if (Test-Path -LiteralPath $full -PathType Container) { $full = Join-Path $full 'index.html' }
      $found = $full.StartsWith($rootPath, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $full -PathType Leaf)
      if (-not $found -and $rel -like 'assets\*') {
        $alt = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $rel))
        if ($alt.StartsWith($sharedAssets, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $alt -PathType Leaf)) { $full = $alt; $found = $true }
      }
      if (-not $found) {
        $res.StatusCode = 404
        $res.ContentType = 'text/plain; charset=utf-8'
        $bytes = [Text.Encoding]::UTF8.GetBytes('Not found')
      } else {
        $ext = [IO.Path]::GetExtension($full).ToLower()
        if ($types.ContainsKey($ext)) { $res.ContentType = $types[$ext] } else { $res.ContentType = 'application/octet-stream' }
        $res.Headers['Cache-Control'] = 'no-cache'
        $bytes = [IO.File]::ReadAllBytes($full)
      }
      $res.ContentLength64 = $bytes.Length
      if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
      Write-Host "$($ctx.Request.HttpMethod) $($ctx.Request.Url.AbsolutePath) $($res.StatusCode)"
    } catch {
      Write-Host "Error: $_"
      try { $res.StatusCode = 500 } catch {}
    } finally {
      $res.Close()
    }
  }
} finally {
  $listener.Stop()
}
