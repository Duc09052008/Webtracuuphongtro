Write-Host "Starting Nexus Phong Tro Server on http://localhost:5175 ..." -ForegroundColor Cyan
Set-Location $PSScriptRoot\server
dotnet run --urls "http://localhost:5175"
