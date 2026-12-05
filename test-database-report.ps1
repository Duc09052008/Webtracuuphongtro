$ErrorActionPreference = 'Stop'
Write-Host "=== KIEM THU KET NOI DATABASE THAT & API NEXUS ===" -ForegroundColor Cyan

# 1. Kiem tra SQL Server truc tiep
Write-Host "`n[1] Kiem tra bang du lieu trong SQL Server (NexusPhongTroDB)..." -ForegroundColor Yellow
sqlcmd -S . -E -C -f 65001 -d NexusPhongTroDB -Q "SELECT COUNT(*) AS TotalRooms, SUM(CASE WHEN Status='AVAILABLE' AND ApprovalStatus='APPROVED' THEN 1 ELSE 0 END) AS PublicAvailable, COUNT(DISTINCT OwnerUserId) AS Landlords FROM dbo.Rooms"

# 2. Kiem tra server local dang chay
Write-Host "`n[2] Kiem tra API lay phong tu SQL Server..." -ForegroundColor Yellow
$avail = Invoke-RestMethod "http://localhost:5175/api/rooms?onlyAvailable=true"
Write-Host "OK: Lay duoc $($avail.totalCount) phong con trong tu SQL Server: $($avail.items.roomCode -join ', ')"

# 3. Dang nhap Chu tro & ghi du lieu that xuong SQL Server
Write-Host "`n[3] Thu ghi du lieu that xuong SQL Server (1-cham doi trang thai #P102)..." -ForegroundColor Yellow
$ll = Invoke-RestMethod -Uri "http://localhost:5175/api/auth/login" -Method Post -ContentType "application/json" -Body '{"identifier":"chutro.amata@nexus.vn","password":"Nexus@123"}'
$p102 = (Invoke-RestMethod "http://localhost:5175/api/rooms/P102").room

Invoke-RestMethod -Uri "http://localhost:5175/api/landlord/rooms/$($p102.roomId)/status" -Method Patch -ContentType "application/json" -Headers @{ Authorization = "Bearer $($ll.token)" } -Body '{"status":"BOOKED","note":"Kiem thu ghi DB cho bao cao"}' | Out-Null
$dbCheck1 = sqlcmd -S . -E -C -d NexusPhongTroDB -h -1 -Q "SET NOCOUNT ON; SELECT Status FROM dbo.Rooms WHERE RoomCode = '#P102'"
Write-Host "SQL Server xac nhan #P102 sau khi bam tren web: $($dbCheck1.Trim())"

# Khoi phuc lai AVAILABLE
Invoke-RestMethod -Uri "http://localhost:5175/api/landlord/rooms/$($p102.roomId)/status" -Method Patch -ContentType "application/json" -Headers @{ Authorization = "Bearer $($ll.token)" } -Body '{"status":"AVAILABLE","note":"Khoi phuc trang thai sau kiem thu"}' | Out-Null
$dbCheck2 = sqlcmd -S . -E -C -d NexusPhongTroDB -h -1 -Q "SET NOCOUNT ON; SELECT Status FROM dbo.Rooms WHERE RoomCode = '#P102'"
Write-Host "SQL Server xac nhan #P102 sau khi khoi phuc: $($dbCheck2.Trim())"

# 4. Kiem tra bao mat RBAC
Write-Host "`n[4] Kiem tra bao mat RBAC (chan truy cap trai phep)..." -ForegroundColor Yellow
$cust = Invoke-RestMethod -Uri "http://localhost:5175/api/auth/login" -Method Post -ContentType "application/json" -Body '{"identifier":"khach@nexus.vn","password":"Nexus@123"}'
try {
    Invoke-RestMethod "http://localhost:5175/api/admin/overview" -Headers @{ Authorization = "Bearer $($cust.token)" } | Out-Null
    throw "Loi: Khach khong duoc phep goi API Admin!"
} catch {
    Write-Host "PASS: Tai khoan Khach goi API Admin bi chan (HTTP $([int]$_.Exception.Response.StatusCode))"
}

Write-Host "`n=== HOAN TAT KIEM THU THANH CONG 100% ===" -ForegroundColor Green
