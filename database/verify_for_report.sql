-- ============================================================================
-- NEXUS PHONG TRO - BAO CAO KIEM THU CO SO DU LIEU SQL SERVER (SSMS)
-- Chay script nay trong SQL Server Management Studio de chup minh chung bao cao
-- ============================================================================
USE NexusPhongTroDB;
GO

-- 1. Thong ke so ban ghi cac bang chinh
SELECT
    (SELECT COUNT(*) FROM dbo.Users) AS TongTaiKhoan,
    (SELECT COUNT(*) FROM dbo.Wards) AS PhuongXa,
    (SELECT COUNT(*) FROM dbo.Landmarks) AS DiemMoc,
    (SELECT COUNT(*) FROM dbo.Rooms) AS TongPhong,
    (SELECT COUNT(*) FROM dbo.Rooms WHERE Status = N'AVAILABLE' AND ApprovalStatus = N'APPROVED') AS PhongConTrongCongKhai,
    (SELECT COUNT(*) FROM dbo.Rooms WHERE Status = N'BOOKED') AS PhongDaNhanCoc,
    (SELECT COUNT(*) FROM dbo.Rooms WHERE ApprovalStatus = N'PENDING') AS PhongChoDuyet,
    (SELECT COUNT(*) FROM dbo.ZaloInquiries) AS LuotKetNoiZalo,
    (SELECT COUNT(*) FROM dbo.StatusChangeLogs) AS NhatKyTrangThai,
    (SELECT COUNT(*) FROM dbo.VisitorLogs) AS LuotTruyCapWeb,
    (SELECT COUNT(*) FROM dbo.VisitorSessions WHERE IsClosed = 0 AND LastSeenAt >= DATEADD(SECOND, -120, SYSDATETIME())) AS ThietBiDangMoWeb;
GO

-- 2. Danh sach phong kem chu tro, diem moc, don gia dien/nuoc va tien coc
SELECT TOP 10
    r.RoomCode,
    u.FullName AS ChuTro,
    w.Name AS KhuVuc,
    l.ShortName AS DiemMoc,
    r.DistanceMeters AS KhoangCach_m,
    r.MonthlyPrice AS GiaPhong,
    r.ElectricityPrice AS GiaDien,
    r.WaterPrice AS GiaNuoc,
    r.DepositAmount AS TienCoc,
    r.Status AS TrangThai,
    r.ApprovalStatus AS KiemDuyet
FROM dbo.Rooms r
INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId
INNER JOIN dbo.Wards w ON w.WardId = r.WardId
INNER JOIN dbo.Landmarks l ON l.LandmarkId = r.PrimaryLandmarkId
ORDER BY r.RoomId;
GO

-- 3. Nhat ky thay doi trang thai 1 chạm gan nhat
SELECT TOP 10
    l.LogId,
    r.RoomCode,
    l.OldStatus,
    l.NewStatus,
    u.FullName AS NguoiThucHien,
    l.Note,
    l.ChangedAt
FROM dbo.StatusChangeLogs l
INNER JOIN dbo.Rooms r ON r.RoomId = l.RoomId
LEFT JOIN dbo.Users u ON u.UserId = l.ActorUserId
ORDER BY l.ChangedAt DESC;
GO

-- 4. Luot khach ket noi Zalo kem du toan chi phi
SELECT TOP 10
    zi.InquiryId,
    r.RoomCode,
    zi.CustomerName,
    zi.EstimatedMonthlyTotal,
    zi.Channel,
    zi.CreatedAt
FROM dbo.ZaloInquiries zi
INNER JOIN dbo.Rooms r ON r.RoomId = zi.RoomId
ORDER BY zi.CreatedAt DESC;
GO

-- 5. Thong ke thiet bi dang truy cap & dang treo tab thoi gian thuc
SELECT TOP 15
    SessionId,
    DeviceType AS ThietBi,
    OsName AS HeDieuHanh,
    BrowserName AS TrinhDuyet,
    CurrentPage AS TrangDangXem,
    CurrentRoomCode AS MaPhong,
    CASE WHEN IsTabVisible = 1 THEN N'Dang xem' ELSE N'Dang treo tab' END AS TrangThaiTab,
    PageViews AS SoLuotChuyenTrang,
    ClientIp,
    LastSeenAt
FROM dbo.VisitorSessions
WHERE IsClosed = 0
ORDER BY LastSeenAt DESC;
GO
