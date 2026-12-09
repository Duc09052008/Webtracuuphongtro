$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$serverDir = Join-Path $root 'server'

Write-Host "=== PHONG TRO NEXUS - CACH 1 (VERCEL + SQL SERVER LOCAL TUNNEL) ===" -ForegroundColor Cyan

# 1. Start NexusServer if port 5175 is not listening
$listening = Get-NetTCPConnection -LocalPort 5175 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
    Write-Host "[1/2] Dang khoi dong NexusServer (SQL Server) tai http://localhost:5175..." -ForegroundColor Yellow
    Start-Process -FilePath "dotnet" -ArgumentList "run --project `"$serverDir\NexusServer.csproj`" --urls http://localhost:5175" -WorkingDirectory $serverDir
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        try {
            $resp = Invoke-WebRequest -Uri "http://localhost:5175/api/bootstrap" -UseBasicParsing -TimeoutSec 2
            if ($resp.StatusCode -eq 200) { $ready = $true; break }
        } catch {}
    }
    if (-not $ready) {
        Write-Host "Khong the ket noi toi http://localhost:5175. Kiem tra SQL Server." -ForegroundColor Red
        exit 1
    }
}
Write-Host "[1/2] NexusServer dang chay tai http://localhost:5175" -ForegroundColor Green

# 2. Check cloudflared (with fallback Program Files paths)
$cfExe = $null
$cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($cfCmd) { $cfExe = $cfCmd.Source }
if (-not $cfExe) {
    $cfExe = @('C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe') |
        Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $cfExe) {
    Write-Host "[2/2] Chua tim thay 'cloudflared'." -ForegroundColor Yellow
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
        Write-Host "Dang cai cloudflared qua winget..." -ForegroundColor Cyan
        winget install --id Cloudflare.cloudflared -e --source winget --accept-source-agreements --accept-package-agreements
        $cfExe = @('C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe') |
            Where-Object { Test-Path $_ } | Select-Object -First 1
    }
    if (-not $cfExe) {
        Write-Host "Vui long cai Cloudflare Tunnel: winget install --id Cloudflare.cloudflared -e --source winget" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "[2/2] Dang mo Cloudflare Quick Tunnel toi http://localhost:5175..." -ForegroundColor Cyan
Write-Host "Khi thay link https://....trycloudflare.com ben duoi:" -ForegroundColor White
Write-Host "  - Dan link do vao Vercel (Environment Variable: VITE_API_URL) hoac mo:" -ForegroundColor White
Write-Host "    https://<ten-web-vercel>.vercel.app/?api=https://....trycloudflare.com" -ForegroundColor Green
Write-Host "  - Hoac dung truc tiep link https://....trycloudflare.com cho khach truy cap!" -ForegroundColor Green
Write-Host ""

& $cfExe tunnel --url http://localhost:5175
