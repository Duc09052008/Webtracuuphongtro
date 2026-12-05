-- ============================================================================
-- NEXUS PHONG TRO - DONG NAI & VUNG LAN CAN (v3 - Multi-Area Pilot, Cost & Zalo QR)
-- SQL Server Database Schema & Realistic Seed Data
-- Target Instance: Local SQL Server (.)
-- ============================================================================

IF DB_ID(N'NexusPhongTroDB') IS NULL
BEGIN
    CREATE DATABASE NexusPhongTroDB;
END
GO

USE NexusPhongTroDB;
GO

-- Drop existing tables in dependency order for clean re-runs
IF OBJECT_ID(N'dbo.RoomReports', N'U') IS NOT NULL DROP TABLE dbo.RoomReports;
IF OBJECT_ID(N'dbo.ZaloInquiries', N'U') IS NOT NULL DROP TABLE dbo.ZaloInquiries;
IF OBJECT_ID(N'dbo.SavedRooms', N'U') IS NOT NULL DROP TABLE dbo.SavedRooms;
IF OBJECT_ID(N'dbo.StatusChangeLogs', N'U') IS NOT NULL DROP TABLE dbo.StatusChangeLogs;
IF OBJECT_ID(N'dbo.RoomLandmarks', N'U') IS NOT NULL DROP TABLE dbo.RoomLandmarks;
IF OBJECT_ID(N'dbo.RoomAmenities', N'U') IS NOT NULL DROP TABLE dbo.RoomAmenities;
IF OBJECT_ID(N'dbo.RoomImages', N'U') IS NOT NULL DROP TABLE dbo.RoomImages;
IF OBJECT_ID(N'dbo.Rooms', N'U') IS NOT NULL DROP TABLE dbo.Rooms;
IF OBJECT_ID(N'dbo.Users', N'U') IS NOT NULL DROP TABLE dbo.Users;
IF OBJECT_ID(N'dbo.Amenities', N'U') IS NOT NULL DROP TABLE dbo.Amenities;
IF OBJECT_ID(N'dbo.Landmarks', N'U') IS NOT NULL DROP TABLE dbo.Landmarks;
IF OBJECT_ID(N'dbo.Wards', N'U') IS NOT NULL DROP TABLE dbo.Wards;
IF OBJECT_ID(N'dbo.AdminSettings', N'U') IS NOT NULL DROP TABLE dbo.AdminSettings;
GO

-- 1. Users (Khach tim tro, Chu tro, Quan tri vien he thong)
CREATE TABLE dbo.Users (
    UserId INT IDENTITY(1,1) PRIMARY KEY,
    FullName NVARCHAR(120) NOT NULL,
    Email NVARCHAR(150) NOT NULL UNIQUE,
    Phone NVARCHAR(20) NOT NULL UNIQUE,
    PasswordHash NVARCHAR(256) NOT NULL,
    Role NVARCHAR(20) NOT NULL CHECK (Role IN (N'CUSTOMER', N'LANDLORD', N'ADMIN')),
    ZaloPhone NVARCHAR(20) NULL,
    QuickPin NVARCHAR(10) NULL,
    IsVerified BIT NOT NULL DEFAULT 1,
    IsActive BIT NOT NULL DEFAULT 1,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 2. Wards (Khu vuc / Phuong / Xa)
CREATE TABLE dbo.Wards (
    WardId INT IDENTITY(1,1) PRIMARY KEY,
    Name NVARCHAR(100) NOT NULL UNIQUE,
    District NVARCHAR(100) NOT NULL,
    IsFilterFeatured BIT NOT NULL DEFAULT 1,
    SortOrder INT NOT NULL DEFAULT 0
);
GO

-- 3. Landmarks (Diem moc truong DH & KCN)
CREATE TABLE dbo.Landmarks (
    LandmarkId INT IDENTITY(1,1) PRIMARY KEY,
    Slug NVARCHAR(80) NOT NULL UNIQUE,
    Name NVARCHAR(150) NOT NULL,
    ShortName NVARCHAR(100) NOT NULL,
    Subtitle NVARCHAR(200) NOT NULL,
    Category NVARCHAR(30) NOT NULL CHECK (Category IN (N'UNIVERSITY', N'INDUSTRIAL_ZONE', N'AREA')),
    IconName NVARCHAR(50) NOT NULL,
    WardId INT NOT NULL FOREIGN KEY REFERENCES dbo.Wards(WardId),
    SortOrder INT NOT NULL DEFAULT 0
);
GO

-- 4. Amenities (Tien ich co ban)
CREATE TABLE dbo.Amenities (
    AmenityId INT IDENTITY(1,1) PRIMARY KEY,
    Code NVARCHAR(50) NOT NULL UNIQUE,
    Label NVARCHAR(100) NOT NULL,
    IconName NVARCHAR(50) NOT NULL,
    IsFilterable BIT NOT NULL DEFAULT 0,
    SortOrder INT NOT NULL DEFAULT 0
);
GO

-- 5. Rooms (Phong tro kem don gia dien/nuoc/phu phi minh bach & chu so huu)
CREATE TABLE dbo.Rooms (
    RoomId INT IDENTITY(1,1) PRIMARY KEY,
    RoomCode NVARCHAR(20) NOT NULL UNIQUE,
    OwnerUserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
    Title NVARCHAR(220) NOT NULL,
    Address NVARCHAR(300) NOT NULL,
    WardId INT NOT NULL FOREIGN KEY REFERENCES dbo.Wards(WardId),
    PrimaryLandmarkId INT NOT NULL FOREIGN KEY REFERENCES dbo.Landmarks(LandmarkId),
    DistanceMeters INT NOT NULL CHECK (DistanceMeters >= 0),
    SecondaryDistanceText NVARCHAR(180) NULL,
    MonthlyPrice INT NOT NULL CHECK (MonthlyPrice > 0),
    ElectricityPrice INT NOT NULL DEFAULT 3500 CHECK (ElectricityPrice >= 0),
    WaterPrice INT NOT NULL DEFAULT 15000 CHECK (WaterPrice >= 0),
    WaterBillingType NVARCHAR(20) NOT NULL DEFAULT N'PER_CUBIC' CHECK (WaterBillingType IN (N'PER_CUBIC', N'PER_PERSON')),
    WifiFee INT NOT NULL DEFAULT 50000 CHECK (WifiFee >= 0),
    GarbageFee INT NOT NULL DEFAULT 30000 CHECK (GarbageFee >= 0),
    ParkingFee INT NOT NULL DEFAULT 0 CHECK (ParkingFee >= 0),
    DepositAmount INT NOT NULL DEFAULT 1500000 CHECK (DepositAmount >= 0),
    NoticeDays INT NOT NULL DEFAULT 30 CHECK (NoticeDays >= 0),
    AreaSqm DECIMAL(5,1) NOT NULL CHECK (AreaSqm > 0),
    Status NVARCHAR(20) NOT NULL CHECK (Status IN (N'AVAILABLE', N'BOOKED')),
    ApprovalStatus NVARCHAR(20) NOT NULL DEFAULT N'APPROVED' CHECK (ApprovalStatus IN (N'APPROVED', N'PENDING', N'REJECTED')),
    Description NVARCHAR(MAX) NOT NULL,
    ZaloPhone NVARCHAR(20) NOT NULL DEFAULT N'0908112233',
    ContactName NVARCHAR(120) NOT NULL DEFAULT N'Quản lý Nexus Biên Hòa',
    ViewCount INT NOT NULL DEFAULT 0,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO

CREATE INDEX IX_Rooms_Status_Approval ON dbo.Rooms(ApprovalStatus, Status, UpdatedAt DESC);
CREATE INDEX IX_Rooms_Owner ON dbo.Rooms(OwnerUserId, Status);
CREATE INDEX IX_Rooms_Ward_Price ON dbo.Rooms(WardId, MonthlyPrice);
CREATE INDEX IX_Rooms_Landmark ON dbo.Rooms(PrimaryLandmarkId, DistanceMeters);
GO

-- 6. RoomImages
CREATE TABLE dbo.RoomImages (
    ImageId INT IDENTITY(1,1) PRIMARY KEY,
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    ImageUrl NVARCHAR(400) NOT NULL,
    Caption NVARCHAR(150) NULL,
    IsPrimary BIT NOT NULL DEFAULT 0,
    SortOrder INT NOT NULL DEFAULT 0
);
GO

-- 7. RoomAmenities
CREATE TABLE dbo.RoomAmenities (
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    AmenityId INT NOT NULL FOREIGN KEY REFERENCES dbo.Amenities(AmenityId) ON DELETE CASCADE,
    CONSTRAINT PK_RoomAmenities PRIMARY KEY (RoomId, AmenityId)
);
GO

-- 8. RoomLandmarks
CREATE TABLE dbo.RoomLandmarks (
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    LandmarkId INT NOT NULL FOREIGN KEY REFERENCES dbo.Landmarks(LandmarkId) ON DELETE CASCADE,
    DistanceMeters INT NOT NULL,
    CONSTRAINT PK_RoomLandmarks PRIMARY KEY (RoomId, LandmarkId)
);
GO

-- 9. SavedRooms (Khach luu tin yeu thich)
CREATE TABLE dbo.SavedRooms (
    CustomerUserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT PK_SavedRooms PRIMARY KEY (CustomerUserId, RoomId)
);
GO

-- 10. ZaloInquiries (Theo doi luot khach ket noi Zalo & lich hen xem phong)
CREATE TABLE dbo.ZaloInquiries (
    InquiryId INT IDENTITY(1,1) PRIMARY KEY,
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    CustomerUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
    CustomerName NVARCHAR(120) NULL,
    CustomerPhone NVARCHAR(20) NULL,
    EstimatedMonthlyTotal INT NULL,
    Channel NVARCHAR(30) NOT NULL DEFAULT N'ZALO_WEB',
    LeadStatus NVARCHAR(20) NOT NULL DEFAULT N'NEW' CHECK (LeadStatus IN (N'NEW', N'SCHEDULED', N'DEPOSITED', N'CANCELLED')),
    AppointmentNote NVARCHAR(250) NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 11. RoomReports (Khach bao cao tin sai gia / da het phong)
CREATE TABLE dbo.RoomReports (
    ReportId INT IDENTITY(1,1) PRIMARY KEY,
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    ReporterUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
    Reason NVARCHAR(100) NOT NULL,
    Details NVARCHAR(400) NULL,
    ReportStatus NVARCHAR(20) NOT NULL DEFAULT N'OPEN' CHECK (ReportStatus IN (N'OPEN', N'RESOLVED')),
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 12. AdminSettings
CREATE TABLE dbo.AdminSettings (
    SettingKey NVARCHAR(60) PRIMARY KEY,
    SettingValue NVARCHAR(300) NOT NULL,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 13. StatusChangeLogs
CREATE TABLE dbo.StatusChangeLogs (
    LogId INT IDENTITY(1,1) PRIMARY KEY,
    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
    ActorUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
    OldStatus NVARCHAR(20) NOT NULL,
    NewStatus NVARCHAR(20) NOT NULL,
    ChangedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Note NVARCHAR(250) NULL
);
GO

-- ============================================================================
-- SEED DATA
-- ============================================================================

INSERT INTO dbo.AdminSettings (SettingKey, SettingValue) VALUES
(N'ADMIN_PIN', N'2026'),
(N'DEFAULT_ZALO_PHONE', N'0901002026'),
(N'DEFAULT_CONTACT_NAME', N'Nexus Điều Phối Tư Vấn (Pilot)');
GO

-- Users:
--   1: Customer (Nguyen Van An - khach@nexus.vn / Nexus@123)
--   2: Landlord 1 (Tran Thi Lan Anh - chutro.amata@nexus.vn / Nexus@123, PIN: 2026) -> Amata & Tan Phong & An Binh
--   3: Landlord 2 (Co Lan Buu Long - chutro.buulong@nexus.vn / Nexus@123, PIN: 1234) -> Buu Long & Thanh Phu
--   4: Admin (Tran Nguyen Thanh Duc - admin@nexus.vn / Admin@2026)
--   5: Landlord 3 (Anh Minh - chutro.dongnai@nexus.vn / Nexus@123, PIN: 2026) -> Trang Bom, Long Thanh, Nhon Trach, Lang DH
INSERT INTO dbo.Users (FullName, Email, Phone, PasswordHash, Role, ZaloPhone, QuickPin, IsVerified, IsActive) VALUES
(N'Nguyễn Văn An', N'khach@nexus.vn', N'0911223344', N'eRmrckAJfkEHU2PL7q+o7w==:mhi4wucy+9oFtghzuWZhynhcge8XRf4RNNqgqJkx+0A=', N'CUSTOMER', N'0911223344', NULL, 1, 1),
(N'Trần Thị Lan Anh (Điều phối Pilot)', N'chutro.amata@nexus.vn', N'0963159660', N'9RWdq+zFft+qGFgwYD0GQw==:CAtbVi9EJbn7QyAXpEp9tYH3MNGyoaJiUaOgyGfq704=', N'LANDLORD', N'0963159660', N'2026', 1, 1),
(N'Cô Lan - Nhà trọ Bửu Long', N'chutro.buulong@nexus.vn', N'0909445566', N'gt373qfzJdnqrKT3fqkGDQ==:8aF6XZYGRigRiq4da1ywDcxiGznxsXBazkb58l8h1fU=', N'LANDLORD', N'0909445566', N'1234', 1, 1),
(N'Trần Nguyễn Thanh Đức', N'admin@nexus.vn', N'0901002026', N'q153Ba6vfscyr83xuJOB6Q==:ySYlo1zM8laANO8t6/Axzmd/4L7cLZkTgHi0ztIKkkU=', N'ADMIN', N'0901002026', N'2026', 1, 1),
(N'Anh Minh - Điều phối Cụm KCN', N'chutro.dongnai@nexus.vn', N'0905667788', N'9RWdq+zFft+qGFgwYD0GQw==:CAtbVi9EJbn7QyAXpEp9tYH3MNGyoaJiUaOgyGfq704=', N'LANDLORD', N'0905667788', N'2026', 1, 1);
GO

INSERT INTO dbo.Wards (Name, District, IsFilterFeatured, SortOrder) VALUES
(N'P. Bửu Long', N'TP. Biên Hòa', 1, 1),
(N'P. Tân Phong', N'TP. Biên Hòa', 1, 2),
(N'P. Long Bình', N'TP. Biên Hòa', 1, 3),
(N'Xã Thạnh Phú', N'H. Vĩnh Cửu', 1, 4),
(N'P. An Bình', N'TP. Biên Hòa', 0, 5),
(N'P. Tam Hiệp', N'TP. Biên Hòa', 0, 6),
(N'TT. Trảng Bom', N'H. Trảng Bom', 1, 7),
(N'Xã Tam An', N'H. Long Thành', 1, 8),
(N'P. Hiệp Phước', N'H. Nhơn Trạch', 0, 9),
(N'P. Đông Hòa', N'TP. Dĩ An (Giáp ranh)', 1, 10);
GO

INSERT INTO dbo.Landmarks (Slug, Name, ShortName, Subtitle, Category, IconName, WardId, SortOrder) VALUES
(N'dh-lac-hong', N'ĐH Lạc Hồng CS 1 & 2', N'ĐH Lạc Hồng', N'P. Bửu Long • Đi bộ đến cổng trường', N'UNIVERSITY', N'GraduationCap', 1, 1),
(N'dh-dong-nai', N'ĐH Đồng Nai', N'ĐH Đồng Nai', N'P. Tân Phong • Trung tâm Biên Hòa', N'UNIVERSITY', N'BookOpen', 2, 2),
(N'kcn-amata', N'KCN Amata', N'KCN Amata', N'P. Long Bình • Bán kính dưới 2km', N'INDUSTRIAL_ZONE', N'Factory', 3, 3),
(N'kcn-bien-hoa-2', N'KCN Biên Hòa 2', N'KCN Biên Hòa 2', N'P. An Bình • Gần Ngã tư Vũng Tàu', N'INDUSTRIAL_ZONE', N'Building2', 5, 4),
(N'thanh-phu-vinh-cuu', N'Khu vực Thạnh Phú – Vĩnh Cửu', N'Thạnh Phú – Vĩnh Cửu', N'Xã Thạnh Phú • Gần KCN Thạnh Phú', N'AREA', N'MapPin', 4, 5),
(N'kcn-bau-xeo', N'KCN Bàu Xéo – Trảng Bom', N'KCN Bàu Xéo', N'TT. Trảng Bom • Cụm KCN & ĐH Lâm Nghiệp', N'INDUSTRIAL_ZONE', N'Factory', 7, 6),
(N'kcn-long-thanh', N'KCN Long Thành – QL51', N'KCN Long Thành', N'Tam An – Long Thành • Gần cao tốc & sân bay', N'INDUSTRIAL_ZONE', N'Building2', 8, 7),
(N'lang-dh-thu-duc', N'Làng ĐH Quốc Gia – Dĩ An', N'Làng ĐH – Dĩ An', N'Giáp ranh Biên Hòa • KTX ĐHQG & Bến xe MĐ mới', N'UNIVERSITY', N'GraduationCap', 10, 8);
GO

INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder) VALUES
(N'FREE_HOURS', N'Giờ giấc tự do', N'Clock', 1, 1),
(N'PRIVATE_ENTRANCE', N'Lối đi riêng', N'DoorOpen', 1, 2),
(N'EN_SUITE_WC', N'WC khép kín', N'Bath', 1, 3),
(N'PARKING', N'Chỗ để xe', N'Bike', 1, 4),
(N'FINGERPRINT_LOCK', N'Khóa vân tay', N'Fingerprint', 0, 5),
(N'HIGH_SPEED_WIFI', N'Wi-Fi tốc độ cao', N'Wifi', 0, 6),
(N'SECURITY_CAM_247', N'Camera an ninh 24/7', N'Cctv', 0, 7),
(N'MEZZANINE', N'Có gác lửng', N'Layers', 0, 8);
GO

DECLARE @Now DATETIME2 = SYSDATETIME();

-- OwnerUserId = 2 (Lan Anh - Amata/Tan Phong/An Binh/Tam Hiep) or 3 (Co Lan - Buu Long/Thanh Phu)
INSERT INTO dbo.Rooms
(RoomCode, OwnerUserId, Title, Address, WardId, PrimaryLandmarkId, DistanceMeters, SecondaryDistanceText,
 MonthlyPrice, ElectricityPrice, WaterPrice, WaterBillingType, WifiFee, GarbageFee, ParkingFee, DepositAmount, NoticeDays,
 AreaSqm, Status, ApprovalStatus, Description, ZaloPhone, ContactName, ViewCount, UpdatedAt, CreatedAt)
VALUES
-- 1. #P101 (Owner 3 - Co Lan)
(N'#P101', 3, N'Phòng trọ mới sơn sửa sạch sẽ, đi bộ 5 phút tới ĐH Lạc Hồng CS1',
 N'Số 24/8 Huỳnh Văn Nghệ, P. Bửu Long, TP. Biên Hòa, Đồng Nai',
 1, 1, 450, N'ĐH Đồng Nai 4.2km',
 1650000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1650000, 30,
 18.0, N'AVAILABLE', N'APPROVED',
 N'Phòng nằm trong khu dân cư yên tĩnh gần ĐH Lạc Hồng Cơ sở 1, phù hợp sinh viên cần không gian học tập. Hành lang rộng, có cửa sổ thoáng đón nắng sáng, khu phơi đồ riêng có mái che. Chủ trọ thân thiện, hỗ trợ đăng ký tạm trú đầy đủ và hoàn cọc 100% khi báo trước 30 ngày.',
 N'0909445566', N'Cô Lan - Chủ trọ Bửu Long', 142, DATEADD(MINUTE, -8, @Now), DATEADD(DAY, -12, @Now)),

-- 2. #P102 (Owner 2 - Lan Anh)
(N'#P102', 2, N'Phòng trọ gác lửng thoáng mát, giờ giấc tự do gần KCN Amata',
 N'Hẻm 118, Đường Đồng Khởi nối dài, P. Long Bình, TP. Biên Hòa, Đồng Nai',
 3, 3, 800, N'ĐH Lạc Hồng 2.5km',
 1800000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1800000, 30,
 20.0, N'AVAILABLE', N'APPROVED',
 N'Phòng trọ thiết kế gác lửng cao ráo (1.7m), không đụng đầu, tối ưu diện tích sinh hoạt cho 1–2 người hoặc công nhân đi làm ca tại KCN Amata. Lối đi riêng hoàn toàn tách biệt với chủ, cổng ra vào sử dụng khóa vân tay và camera an ninh giám sát 24/7. Có kệ bếp nấu ăn lát đá sạch sẽ, WC khép kín có vòi sen nóng lạnh chờ sẵn.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Amata', 284, DATEADD(MINUTE, -15, @Now), DATEADD(DAY, -15, @Now)),

-- 3. #P103 (Owner 2)
(N'#P103', 2, N'Phòng mini có ban công thoáng mát, hẻm an ninh P. Tân Phong',
 N'Khu phố 4, Đường Nguyễn Ái Quốc, P. Tân Phong, TP. Biên Hòa, Đồng Nai',
 2, 2, 700, N'KCN Amata 3.1km',
 2100000, 3800, 100000, N'PER_PERSON', 60000, 30000, 50000, 2100000, 30,
 22.0, N'BOOKED', N'APPROVED',
 N'Phòng trọ có ban công riêng hướng gió, gạch men ốp tường cao 1.6m dễ vệ sinh. Gần chợ Tân Phong và bến xe buýt số 2, thuận tiện cho sinh viên ĐH Đồng Nai.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Tân Phong', 96, DATEADD(HOUR, -3, @Now), DATEADD(DAY, -20, @Now)),

-- 4. #P104 (Owner 2 - Booked edge case showcase)
(N'#P104', 2, N'Phòng trọ gác đúc kiên cố, hẻm xe hơi an ninh sát cổng KCN Amata',
 N'Hẻm 92, Đường Bùi Văn Hòa nhánh Amata, P. Long Bình, TP. Biên Hòa, Đồng Nai',
 3, 3, 650, N'KCN Biên Hòa 2 • 3.2km',
 1900000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1900000, 30,
 22.0, N'BOOKED', N'APPROVED',
 N'Phòng gác đúc bê tông chắc chắn, cách cổng KCN Amata chỉ 3 phút chạy xe. Khu trọ văn minh, không tụ tập ồn ào, có bãi để xe miễn phí rộng rãi và hệ thống PCCC đạt chuẩn.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Amata', 198, DATEADD(HOUR, -1, @Now), DATEADD(DAY, -18, @Now)),

-- 5. #P105 (Owner 3)
(N'#P105', 3, N'Phòng trọ sinh viên giá mềm, sát bên ĐH Đồng Nai giờ giấc tự do',
 N'Hẻm 45 Lê Quý Đôn, P. Tân Phong, TP. Biên Hòa, Đồng Nai',
 2, 2, 350, N'KCN Amata 3.4km',
 1450000, 3500, 80000, N'PER_PERSON', 40000, 20000, 0, 1450000, 15,
 16.5, N'AVAILABLE', N'APPROVED',
 N'Phòng gọn gàng, sạch sẽ, cực kỳ tiết kiệm cho sinh viên năm nhất. Có sẵn quạt treo tường, kệ sách nhỏ và khu bếp riêng cuối phòng. Đi bộ 4 phút tới ĐH Đồng Nai.',
 N'0909445566', N'Cô Lan - Nhà trọ Lê Quý Đôn', 215, DATEADD(MINUTE, -26, @Now), DATEADD(DAY, -10, @Now)),

-- 6. #P106 (Owner 2)
(N'#P106', 2, N'Phòng gác lửng mới tinh, khóa vân tay gần ngã tư Amata',
 N'Tổ 14, KP 5, P. Long Bình, TP. Biên Hòa, Đồng Nai',
 3, 3, 950, N'KCN Biên Hòa 2 • 3.0km',
 1850000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1850000, 30,
 21.0, N'AVAILABLE', N'APPROVED',
 N'Dãy trọ mới hoàn thiện tường sơn trắng sáng, gác gỗ ép công nghiệp chống ẩm, có cửa sổ thông gió ra giếng trời. Rất phù hợp công nhân KCN Amata hoặc cặp vợ chồng trẻ.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Amata', 173, DATEADD(HOUR, -2, @Now), DATEADD(DAY, -9, @Now)),

-- 7. #P107 (Owner 2)
(N'#P107', 2, N'Phòng trọ rộng 24m² gần KCN Biên Hòa 2, thuận tiện đi Ngã tư Vũng Tàu',
 N'Đường Trần Quốc Toản, P. An Bình, TP. Biên Hòa, Đồng Nai',
 5, 4, 600, N'KCN Amata 3.5km',
 2250000, 3800, 16000, N'PER_CUBIC', 60000, 30000, 50000, 2250000, 30,
 24.0, N'BOOKED', N'APPROVED',
 N'Phòng diện tích rộng cho gia đình nhỏ hoặc 2–3 người ở ghép. Đường trước nhà 5m không ngập nước mùa mưa.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) An Bình', 84, DATEADD(HOUR, -6, @Now), DATEADD(DAY, -25, @Now)),

-- 8. #P108 (Owner 2)
(N'#P108', 2, N'Phòng trọ sạch thoáng có lối đi riêng, cách cổng Amata chỉ 1.1km',
 N'Hẻm 210 Xa lộ Hà Nội, P. Long Bình, TP. Biên Hòa, Đồng Nai',
 3, 3, 1100, N'ĐH Đồng Nai 2.9km',
 1750000, 3500, 14000, N'PER_CUBIC', 50000, 25000, 0, 1750000, 30,
 19.0, N'AVAILABLE', N'APPROVED',
 N'Phòng tầng trệt mát mẻ, nền gạch nhám chống trơn, lối đi riêng không chung chủ. Khu vực nhiều hàng quán ăn uống bình dân và tiệm tạp hóa sát bên.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Amata', 129, DATEADD(HOUR, -4, @Now), DATEADD(DAY, -8, @Now)),

-- 9. #P109 (Owner 3)
(N'#P109', 3, N'Phòng trọ có gác gần KCN Thạnh Phú – Công ty Changshin',
 N'Ấp 2, Đường DT768, Xã Thạnh Phú, H. Vĩnh Cửu, Đồng Nai',
 4, 5, 500, N'ĐH Lạc Hồng 6.8km',
 1350000, 3500, 80000, N'PER_PERSON', 40000, 20000, 0, 1350000, 15,
 18.0, N'BOOKED', N'APPROVED',
 N'Phòng giá bình dân cho công nhân KCN Thạnh Phú, hẻm bê tông sạch sẽ, có chỗ để xe riêng trong nhà.',
 N'0909445566', N'Cô Lan - Trọ Thạnh Phú', 110, DATEADD(HOUR, -9, @Now), DATEADD(DAY, -22, @Now)),

-- 10. #P110 (Owner 3)
(N'#P110', 3, N'Phòng trọ cao cấp có máy lạnh, ban công gần ĐH Lạc Hồng CS2',
 N'Đường Nguyễn Du nối dài, P. Bửu Long, TP. Biên Hòa, Đồng Nai',
 1, 1, 600, N'Văn miếu Trấn Biên 900m',
 2500000, 3800, 18000, N'PER_CUBIC', 70000, 30000, 80000, 2500000, 30,
 25.0, N'BOOKED', N'APPROVED',
 N'Phòng rộng có sẵn máy lạnh inverter và tủ quần áo gỗ. Khu vực an ninh cao, nhiều sinh viên ĐH Lạc Hồng sinh sống.',
 N'0909445566', N'Cô Lan - Nhà trọ Bửu Long', 164, DATEADD(DAY, -1, @Now), DATEADD(DAY, -30, @Now)),

-- 11. #P111 (Owner 2)
(N'#P111', 2, N'Phòng trọ giá rẻ cho công nhân đi làm ca tại KCN Biên Hòa 2',
 N'Khu phố 1, P. An Bình, TP. Biên Hòa, Đồng Nai',
 5, 4, 850, N'Chợ An Bình 400m',
 1400000, 3500, 90000, N'PER_PERSON', 40000, 20000, 0, 1400000, 15,
 16.0, N'BOOKED', N'APPROVED',
 N'Phòng thoáng, trần cao mát, giờ giấc tự do về khuya thoải mái bằng thẻ từ.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) An Bình', 77, DATEADD(DAY, -1, @Now), DATEADD(DAY, -28, @Now)),

-- 12. #P112 (Owner 3)
(N'#P112', 3, N'Phòng trọ mới xây khu Thạnh Phú – Vĩnh Cửu, gần chợ chiều',
 N'Tổ 7, Ấp 1, Xã Thạnh Phú, H. Vĩnh Cửu, Đồng Nai',
 4, 5, 750, N'KCN Thạnh Phú 800m',
 1400000, 3500, 14000, N'PER_CUBIC', 50000, 20000, 0, 1400000, 30,
 19.5, N'AVAILABLE', N'APPROVED',
 N'Dãy trọ mới thoáng gió đồng, rất yên tĩnh sau giờ tan ca. Có sẵn kệ bếp, bồn rửa chén inox và WC khép kín rộng rãi.',
 N'0909445566', N'Cô Lan - Trọ Thạnh Phú', 155, DATEADD(HOUR, -5, @Now), DATEADD(DAY, -7, @Now)),

-- 13. #P114 (Owner 3 - #P113 reserved open for Add demo)
(N'#P114', 3, N'Phòng trọ 22m² gần ĐH Lạc Hồng CS2, có gác và khu bếp riêng',
 N'Hẻm 80 Huỳnh Văn Nghệ, P. Bửu Long, TP. Biên Hòa, Đồng Nai',
 1, 1, 850, N'Chợ Bửu Long 500m',
 1950000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1950000, 30,
 22.0, N'AVAILABLE', N'APPROVED',
 N'Phòng phù hợp nhóm 2 bạn sinh viên ở ghép tiết kiệm chi phí. Gác lửng rộng rãi để được 2 nệm 1m2, wi-fi cáp quang riêng từng tầng.',
 N'0909445566', N'Cô Lan - Nhà trọ Bửu Long', 188, DATEADD(HOUR, -7, @Now), DATEADD(DAY, -6, @Now)),

-- 14. #P115 (Owner 2)
(N'#P115', 2, N'Phòng trọ khép kín hẻm xe máy P. Tân Phong, gần siêu thị BigC',
 N'Đường Đồng Khởi, KP 6, P. Tân Phong, TP. Biên Hòa, Đồng Nai',
 2, 2, 1200, N'KCN Amata 2.6km',
 1700000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1700000, 30,
 18.0, N'BOOKED', N'APPROVED',
 N'Gần ngã tư Tân Phong, đi lại thuận tiện qua các trục đường lớn Đồng Khởi và Nguyễn Ái Quốc.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Tân Phong', 63, DATEADD(DAY, -2, @Now), DATEADD(DAY, -21, @Now)),

-- 15. #P116 (Owner 2)
(N'#P116', 2, N'Phòng trọ tầng 1 thoáng sáng gần KCN Amata, lối đi riêng',
 N'Hẻm 312 Bùi Văn Hòa, P. Long Bình, TP. Biên Hòa, Đồng Nai',
 3, 3, 1400, N'Lotte Mart 2.2km',
 1650000, 3500, 15000, N'PER_CUBIC', 50000, 25000, 0, 1650000, 30,
 18.5, N'BOOKED', N'APPROVED',
 N'Dãy trọ ít phòng, sạch sẽ, không chung chủ, có chỗ phơi đồ riêng trước hiên.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Amata', 71, DATEADD(DAY, -2, @Now), DATEADD(DAY, -19, @Now)),

-- 16. #P117 (Owner 2)
(N'#P117', 2, N'Phòng trọ có gác lửng & cửa sổ lớn gần KCN Biên Hòa 2',
 N'Hẻm 54 Lê Văn Duyệt, P. An Bình, TP. Biên Hòa, Đồng Nai',
 5, 4, 700, N'Ngã tư Vũng Tàu 1.1km',
 2050000, 3800, 15000, N'PER_CUBIC', 50000, 30000, 0, 2050000, 30,
 21.5, N'AVAILABLE', N'APPROVED',
 N'Phòng mới sơn sửa, nhiều ánh sáng tự nhiên, cực kỳ thuận tiện cho anh chị em làm việc tại KCN Biên Hòa 2 hoặc KCN Loteco.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) An Bình', 132, DATEADD(HOUR, -8, @Now), DATEADD(DAY, -5, @Now)),

-- 17. #P118 (Owner 3)
(N'#P118', 3, N'Phòng trọ sinh viên gọn gàng sát ĐH Đồng Nai cổng sau',
 N'Đường 30 Tháng 4 nhánh, P. Tân Phong, TP. Biên Hòa, Đồng Nai',
 2, 2, 400, N'Công viên Biên Hùng 1.5km',
 1550000, 3500, 90000, N'PER_PERSON', 50000, 20000, 0, 1550000, 15,
 17.0, N'BOOKED', N'APPROVED',
 N'Vị trí đắc địa sát ĐH Đồng Nai, xung quanh nhiều quán cơm sinh viên và tiệm photocopy.',
 N'0909445566', N'Cô Lan - Nhà trọ Lê Quý Đôn', 89, DATEADD(DAY, -3, @Now), DATEADD(DAY, -24, @Now)),

-- 18. #P119 (Owner 3)
(N'#P119', 3, N'Phòng trọ rộng rãi khu Thạnh Phú – Vĩnh Cửu cho hộ gia đình nhỏ',
 N'Ấp 3, Đường DT768, Xã Thạnh Phú, H. Vĩnh Cửu, Đồng Nai',
 4, 5, 1300, N'KCN Thạnh Phú 1.2km',
 1750000, 3500, 14000, N'PER_CUBIC', 50000, 25000, 0, 1750000, 30,
 24.0, N'BOOKED', N'APPROVED',
 N'Không gian rộng 24m², có sân chung thoáng mát để trẻ nhỏ vui chơi hoặc đậu xe máy thoải mái.',
 N'0909445566', N'Cô Lan - Trọ Thạnh Phú', 68, DATEADD(DAY, -3, @Now), DATEADD(DAY, -27, @Now)),

-- 19. #P120 (Owner 3)
(N'#P120', 3, N'Phòng trọ cao ráo, cửa sổ trời thoáng mát gần ĐH Lạc Hồng CS1',
 N'Hẻm 19 Huỳnh Văn Nghệ, P. Bửu Long, TP. Biên Hòa, Đồng Nai',
 1, 1, 550, N'KDL Bửu Long 1.0km',
 1850000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1850000, 30,
 20.0, N'AVAILABLE', N'APPROVED',
 N'Phòng thiết kế hiện đại, tông màu sáng, bàn học gắn tường tiện lợi cho sinh viên. Camera an ninh hành lang 24/7.',
 N'0909445566', N'Cô Lan - Nhà trọ Bửu Long', 147, DATEADD(HOUR, -11, @Now), DATEADD(DAY, -4, @Now)),

-- 20. #P121 (Owner 2 - PENDING approval example for Admin queue!)
(N'#P121', 2, N'Phòng trọ mới sơn sửa gần ngã tư Tam Hiệp & KCN Amata',
 N'KP 3, Đường Phạm Văn Thuận, P. Tam Hiệp, TP. Biên Hòa, Đồng Nai',
 6, 3, 1500, N'ĐH Đồng Nai 1.8km',
 2150000, 3800, 16000, N'PER_CUBIC', 60000, 30000, 50000, 2150000, 30,
 21.0, N'AVAILABLE', N'PENDING',
 N'Nằm giữa trục Amata và ĐH Đồng Nai, thích hợp người đi làm văn phòng hoặc sinh viên năm cuối. Tin mới gửi chờ Admin xác thực ảnh thực tế.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Tam Hiệp', 12, DATEADD(MINUTE, -45, @Now), DATEADD(HOUR, -2, @Now)),

-- 21. #P122 (Owner 3)
(N'#P122', 3, N'Phòng trọ giá tiết kiệm gần Công ty Changshin – Thạnh Phú',
 N'Tổ 3, Ấp 2, Xã Thạnh Phú, H. Vĩnh Cửu, Đồng Nai',
 4, 5, 450, N'Chợ Thạnh Phú 600m',
 1250000, 3500, 70000, N'PER_PERSON', 40000, 20000, 0, 1250000, 15,
 15.5, N'BOOKED', N'APPROVED',
 N'Phòng sạch sẽ, chi phí hợp lý cho công nhân làm việc tại Changshin và KCN Thạnh Phú.',
 N'0909445566', N'Cô Lan - Trọ Thạnh Phú', 95, DATEADD(DAY, -4, @Now), DATEADD(DAY, -26, @Now)),

-- 22. #P123 (Owner 2)
(N'#P123', 2, N'Phòng trọ có gác lớn 26m² khu P. Long Bình gần KCN Amata',
 N'Hẻm 155 Đồng Khởi, P. Long Bình, TP. Biên Hòa, Đồng Nai',
 3, 3, 1250, N'Bệnh viện Đa khoa Đồng Nai 1.9km',
 2350000, 3800, 16000, N'PER_CUBIC', 60000, 30000, 50000, 2350000, 30,
 26.0, N'BOOKED', N'APPROVED',
 N'Phòng lớn hiếm có gần KCN Amata, có thể ở 3 người thoải mái, sân để xe rộng.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Amata', 102, DATEADD(DAY, -5, @Now), DATEADD(DAY, -31, @Now)),

-- 23. #P124 (Owner 2)
(N'#P124', 2, N'Phòng trọ mới đẹp gần ĐH Đồng Nai, giờ giấc tự do khóa vân tay',
 N'Hẻm 12 Nguyễn Ái Quốc, P. Tân Phong, TP. Biên Hòa, Đồng Nai',
 2, 2, 600, N'Quảng trường Tỉnh 1.3km',
 2200000, 3800, 16000, N'PER_CUBIC', 60000, 30000, 0, 2200000, 30,
 22.5, N'BOOKED', N'APPROVED',
 N'Khu trọ an ninh tuyệt đối, khóa vân tay 2 lớp, có máy giặt chung sân thượng.',
 N'0963159660', N'Lan Anh - Điều phối (Pilot) Tân Phong', 88, DATEADD(DAY, -5, @Now), DATEADD(DAY, -33, @Now)),

-- 24. #P125 (Owner 2 - PENDING approval example 2)
(N'#P125', 2, N'Phòng trọ thoáng mát gần cổng sau KCN Biên Hòa 2',
 N'Đường số 4, Khu dân cư An Bình, P. An Bình, TP. Biên Hòa, Đồng Nai',
 5, 4, 900, N'BigC Đồng Nai 1.4km',
 1800000, 3500, 15000, N'PER_CUBIC', 50000, 30000, 0, 1800000, 30,
 19.0, N'AVAILABLE', N'PENDING',
 N'Khu dân cư quy hoạch đường nhựa sạch đẹp, nhiều cây xanh, mát mẻ quanh năm. Mới đăng chờ Admin duyệt hiển thị.',
 N'0963159660', N'Lan Anh - Điều phối An Bình (Pilot)', 9, DATEADD(HOUR, -1, @Now), DATEADD(HOUR, -3, @Now)),

-- 25. #P126 (Owner 5 - Trang Bom / KCN Bau Xeo)
(N'#P126', 5, N'Phòng trọ mới xây gác lửng, giờ giấc tự do gần cổng KCN Bàu Xéo',
 N'Đường Võ Nguyên Giáp nhánh, TT. Trảng Bom, H. Trảng Bom, Đồng Nai',
 7, 6, 550, N'ĐH Lâm Nghiệp CS2 1.2km',
 1550000, 3500, 14000, N'PER_CUBIC', 50000, 25000, 0, 1550000, 30,
 20.0, N'AVAILABLE', N'APPROVED',
 N'Phòng mới xây cao ráo gần KCN Bàu Xéo, thuận tiện công nhân đi làm ca và sinh viên ĐH Lâm Nghiệp. Lối đi riêng, khóa vân tay, bãi xe rộng có mái che.',
 N'0905667788', N'Anh Minh - Điều phối Trảng Bom', 118, DATEADD(MINUTE, -22, @Now), DATEADD(DAY, -4, @Now)),

-- 26. #P127 (Owner 5 - Trang Bom / DH Lam Nghiep CS2)
(N'#P127', 5, N'Phòng trọ sinh viên giá mềm sát ĐH Lâm Nghiệp CS2 – Trảng Bom',
 N'Đường 30 Tháng 4, KP 2, TT. Trảng Bom, H. Trảng Bom, Đồng Nai',
 7, 6, 400, N'KCN Bàu Xéo 1.6km',
 1350000, 3500, 80000, N'PER_PERSON', 40000, 20000, 0, 1350000, 15,
 17.5, N'AVAILABLE', N'APPROVED',
 N'Phòng giá sinh viên siêu tiết kiệm đi bộ ra ĐH Lâm Nghiệp CS2. Có sẵn bàn học, kệ bếp nhỏ, wifi cáp quang ổn định.',
 N'0905667788', N'Anh Minh - Điều phối Trảng Bom', 94, DATEADD(HOUR, -2, @Now), DATEADD(DAY, -6, @Now)),

-- 27. #P128 (Owner 5 - Trang Bom Booked)
(N'#P128', 5, N'Phòng trọ rộng 22m² có lối đi riêng khu phố 3 Trảng Bom',
 N'Khu phố 3, TT. Trảng Bom, H. Trảng Bom, Đồng Nai',
 7, 6, 900, N'Chợ Trảng Bom 500m',
 1700000, 3500, 15000, N'PER_CUBIC', 50000, 25000, 0, 1700000, 30,
 22.0, N'BOOKED', N'APPROVED',
 N'Khu dân cư yên tĩnh, đường bê tông xe hơi vào tận nơi, gần chợ Trảng Bom.',
 N'0905667788', N'Anh Minh - Điều phối Trảng Bom', 67, DATEADD(DAY, -2, @Now), DATEADD(DAY, -16, @Now)),

-- 28. #P129 (Owner 5 - Long Thanh / Tam An)
(N'#P129', 5, N'Phòng trọ khép kín mới tinh gần KCN Long Thành, đi làm ca thoải mái',
 N'Tổ 5, Ấp 2, Xã Tam An, H. Long Thành, Đồng Nai',
 8, 7, 650, N'Quốc lộ 51 • 900m',
 1750000, 3500, 15000, N'PER_CUBIC', 50000, 25000, 0, 1750000, 30,
 20.5, N'AVAILABLE', N'APPROVED',
 N'Cách cổng KCN Long Thành chỉ 3 phút chạy xe, phù hợp công nhân và nhân viên văn phòng. Giờ giấc tự do 24/7, camera an ninh hành lang.',
 N'0905667788', N'Anh Minh - Điều phối Long Thành', 143, DATEADD(MINUTE, -35, @Now), DATEADD(DAY, -5, @Now)),

-- 29. #P130 (Owner 5 - Long Thanh / Nga 3 Thai Lan)
(N'#P130', 5, N'Phòng trọ gác đúc thoáng mát gần Ngã 3 Thái Lan & KCN Long Thành',
 N'Đường ĐT777B, Xã Tam An, H. Long Thành, Đồng Nai',
 8, 7, 1100, N'Ngã 3 Thái Lan 1.4km',
 1950000, 3600, 15000, N'PER_CUBIC', 50000, 30000, 0, 1950000, 30,
 23.0, N'AVAILABLE', N'APPROVED',
 N'Gác đúc kiên cố thoáng mát, có cửa sổ giếng trời đón gió. Rất thuận tiện di chuyển ra QL51 về Biên Hòa hoặc Vũng Tàu.',
 N'0905667788', N'Anh Minh - Điều phối Long Thành', 105, DATEADD(HOUR, -3, @Now), DATEADD(DAY, -7, @Now)),

-- 30. #P131 (Owner 5 - Long Thanh Booked)
(N'#P131', 5, N'Phòng trọ máy lạnh tiện nghi cho kỹ sư làm việc tại KCN Long Thành',
 N'Khu dân cư Tam An, H. Long Thành, Đồng Nai',
 8, 7, 800, N'Cao tốc Long Thành 2.1km',
 2450000, 3800, 18000, N'PER_CUBIC', 70000, 30000, 50000, 2450000, 30,
 25.0, N'BOOKED', N'APPROVED',
 N'Phòng đầy đủ máy lạnh, tủ lạnh mini, giường nệm sạch đẹp khu vực an ninh cao.',
 N'0905667788', N'Anh Minh - Điều phối Long Thành', 81, DATEADD(DAY, -1, @Now), DATEADD(DAY, -19, @Now)),

-- 31. #P132 (Owner 5 - Nhon Trach)
(N'#P132', 5, N'Phòng trọ công nhân giá tiết kiệm gần KCN Nhơn Trạch 2 & 3',
 N'Đường Tôn Đức Thắng, P. Hiệp Phước, H. Nhơn Trạch, Đồng Nai',
 9, 7, 1400, N'KCN Nhơn Trạch 2 • 600m',
 1450000, 3500, 90000, N'PER_PERSON', 40000, 20000, 0, 1450000, 15,
 18.0, N'AVAILABLE', N'APPROVED',
 N'Phòng sạch sẽ thoáng mát sát cụm KCN Nhơn Trạch 2 và 3, điện nước giá bình dân, lối đi riêng không chung chủ.',
 N'0905667788', N'Anh Minh - Điều phối Nhơn Trạch', 112, DATEADD(HOUR, -6, @Now), DATEADD(DAY, -5, @Now)),

-- 32. #P133 (Owner 5 - Nhon Trach PENDING)
(N'#P133', 5, N'Phòng trọ có gác lửng an ninh cao gần chợ Hiệp Phước – Nhơn Trạch',
 N'Khu phố Phước Mỹ, P. Hiệp Phước, H. Nhơn Trạch, Đồng Nai',
 9, 7, 1600, N'Chợ Hiệp Phước 350m',
 1650000, 3500, 14000, N'PER_CUBIC', 50000, 25000, 0, 1650000, 30,
 20.0, N'AVAILABLE', N'PENDING',
 N'Gần chợ Hiệp Phước và tuyến xe buýt công nhân, chờ Admin duyệt hình ảnh thực tế.',
 N'0905667788', N'Anh Minh - Điều phối Nhơn Trạch', 14, DATEADD(MINUTE, -50, @Now), DATEADD(HOUR, -4, @Now)),

-- 33. #P134 (Owner 5 - Lang DH Quoc Gia / Dong Hoa Di An)
(N'#P134', 5, N'Phòng trọ sinh viên có gác gần KTX Khu B – Làng ĐH Quốc Gia',
 N'Đường Tô Vĩnh Diện, P. Đông Hòa, TP. Dĩ An (Giáp ranh Biên Hòa)',
 10, 8, 500, N'Bến xe Miền Đông mới 1.5km',
 2150000, 3800, 16000, N'PER_CUBIC', 60000, 30000, 0, 2150000, 30,
 21.0, N'AVAILABLE', N'APPROVED',
 N'Phòng có gác lửng rộng cho 2 sinh viên ở ghép, đi bộ ra cụm trường ĐHQG và trạm xe buýt cực tiện. Khóa vân tay, giờ giấc tự do.',
 N'0905667788', N'Anh Minh - Điều phối Làng ĐH', 196, DATEADD(MINUTE, -18, @Now), DATEADD(DAY, -3, @Now)),

-- 34. #P135 (Owner 5 - Lang DH / Metro Suoi Tien)
(N'#P135', 5, N'Phòng mini mới 23m² khóa vân tay, đi bộ ra Trạm Metro & Làng ĐH',
 N'Đường Thống Nhất nối dài, P. Đông Hòa, TP. Dĩ An (Giáp ranh Biên Hòa)',
 10, 8, 750, N'Ga Metro Suối Tiên 1.8km',
 2500000, 3800, 18000, N'PER_CUBIC', 70000, 30000, 50000, 2500000, 30,
 23.0, N'AVAILABLE', N'APPROVED',
 N'Căn hộ mini mới bàn giao, có ban công thoáng mát, WC khép kín nước nóng lạnh, phù hợp sinh viên năm cuối hoặc người đi làm tuyến Biên Hòa – Thủ Đức.',
 N'0905667788', N'Anh Minh - Điều phối Làng ĐH', 161, DATEADD(HOUR, -1, @Now), DATEADD(DAY, -4, @Now)),

-- 35. #P136 (Owner 5 - Lang DH Booked)
(N'#P136', 5, N'Phòng trọ ở ghép 2–3 sinh viên rộng rãi sát ĐH Bách Khoa CS2',
 N'Khu phố Tân Lập, P. Đông Hòa, TP. Dĩ An (Giáp ranh Biên Hòa)',
 10, 8, 450, N'BigC Dĩ An 1.4km',
 2300000, 3800, 16000, N'PER_CUBIC', 60000, 30000, 0, 2300000, 30,
 24.5, N'BOOKED', N'APPROVED',
 N'Diện tích rộng rãi ở nhóm 2–3 bạn thoải mái, sát tuyến xe buýt số 8, 19, 53.',
 N'0905667788', N'Anh Minh - Điều phối Làng ĐH', 93, DATEADD(DAY, -2, @Now), DATEADD(DAY, -14, @Now)),

-- 36. #P137 (Owner 5 - Trang Bom / Bau Xeo)
(N'#P137', 5, N'Phòng trọ thoáng mát gần cổng sau KCN Bàu Xéo, bãi xe miễn phí',
 N'Đường Sông Mây, TT. Trảng Bom, H. Trảng Bom, Đồng Nai',
 7, 6, 700, N'KCN Sông Mây 2.8km',
 1500000, 3500, 14000, N'PER_CUBIC', 50000, 20000, 0, 1500000, 30,
 19.0, N'AVAILABLE', N'APPROVED',
 N'Phòng thoáng mát hướng gió, giữ xe miễn phí, khu vực an ninh có camera giám sát 24/7.',
 N'0905667788', N'Anh Minh - Điều phối Trảng Bom', 88, DATEADD(HOUR, -5, @Now), DATEADD(DAY, -5, @Now));
GO

-- Seed RoomImages (6 images per room)
DECLARE @RoomId INT, @Idx INT = 0;
DECLARE room_cursor CURSOR FOR SELECT RoomId FROM dbo.Rooms ORDER BY RoomId;
OPEN room_cursor;
FETCH NEXT FROM room_cursor INTO @RoomId;
WHILE @@FETCH_STATUS = 0
BEGIN
    DECLARE @SetNum INT = (@Idx % 12) + 1;
    DECLARE @LoftNum INT = (@Idx % 3) + 1;
    DECLARE @KitchenNum INT = (@Idx % 2) + 1;
    DECLARE @MainExt NVARCHAR(8) = CASE WHEN @SetNum <= 2 THEN N'.png' ELSE N'.jpg' END;
    DECLARE @LoftExt NVARCHAR(8) = CASE WHEN @LoftNum = 1 THEN N'.png' ELSE N'.jpg' END;
    DECLARE @KitchenExt NVARCHAR(8) = CASE WHEN @KitchenNum = 1 THEN N'.png' ELSE N'.jpg' END;
    DECLARE @WcImg NVARCHAR(120) = CASE WHEN @Idx % 2 = 0 THEN N'/images/rooms/room-common-wc.png' ELSE N'/images/rooms/room-common-wc-2.jpg' END;

    INSERT INTO dbo.RoomImages (RoomId, ImageUrl, Caption, IsPrimary, SortOrder) VALUES
    (@RoomId, CONCAT(N'/images/rooms/room-set-', @SetNum, N'-main', @MainExt), N'Không gian chính phòng trọ thoáng sáng', 1, 1),
    (@RoomId, CONCAT(N'/images/rooms/room-set-', @LoftNum, N'-loft', @LoftExt), N'Khu vực gác lửng & bàn làm việc', 0, 2),
    (@RoomId, CONCAT(N'/images/rooms/room-set-', @KitchenNum, N'-kitchen', @KitchenExt), N'Kệ bếp nấu ăn sạch sẽ', 0, 3),
    (@RoomId, @WcImg, N'Nhà vệ sinh khép kín sạch sẽ', 0, 4),
    (@RoomId, N'/images/rooms/room-common-hall.png', N'Hành lang & khóa vân tay an ninh', 0, 5),
    (@RoomId, N'/images/rooms/room-common-parking.png', N'Khu vực để xe có mái che & camera', 0, 6);

    SET @Idx = @Idx + 1;
    FETCH NEXT FROM room_cursor INTO @RoomId;
END
CLOSE room_cursor;
DEALLOCATE room_cursor;
GO

-- Seed RoomAmenities
INSERT INTO dbo.RoomAmenities (RoomId, AmenityId)
SELECT r.RoomId, a.AmenityId
FROM dbo.Rooms r
CROSS JOIN dbo.Amenities a
WHERE
    a.Code IN (N'FREE_HOURS', N'EN_SUITE_WC', N'HIGH_SPEED_WIFI', N'SECURITY_CAM_247', N'PARKING')
    OR (a.Code = N'FINGERPRINT_LOCK' AND r.RoomId % 2 = 0)
    OR (a.Code = N'PRIVATE_ENTRANCE' AND (r.RoomCode IN (N'#P101', N'#P102', N'#P104', N'#P105', N'#P106', N'#P108', N'#P112', N'#P114', N'#P116', N'#P117', N'#P120', N'#P121', N'#P126', N'#P128', N'#P129', N'#P130', N'#P132', N'#P134', N'#P135', N'#P137')))
    OR (a.Code = N'MEZZANINE' AND (r.RoomCode IN (N'#P102', N'#P104', N'#P106', N'#P109', N'#P114', N'#P117', N'#P123', N'#P126', N'#P130', N'#P133', N'#P134')));
GO

-- Seed RoomLandmarks
INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters)
SELECT RoomId, PrimaryLandmarkId, DistanceMeters FROM dbo.Rooms;
GO

INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters)
SELECT r.RoomId, 1, 2500 FROM dbo.Rooms r WHERE r.RoomCode = N'#P102';
INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters)
SELECT r.RoomId, 4, 3200 FROM dbo.Rooms r WHERE r.RoomCode = N'#P104';
INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters)
SELECT r.RoomId, 4, 3000 FROM dbo.Rooms r WHERE r.RoomCode = N'#P106';
GO

-- Seed SavedRooms for demo customer (UserId = 1)
INSERT INTO dbo.SavedRooms (CustomerUserId, RoomId)
SELECT 1, RoomId FROM dbo.Rooms WHERE RoomCode IN (N'#P101', N'#P102', N'#P106');
GO

-- Seed ZaloInquiries (real inquiry & appointment tracking history)
INSERT INTO dbo.ZaloInquiries (RoomId, CustomerUserId, CustomerName, CustomerPhone, EstimatedMonthlyTotal, Channel, LeadStatus, AppointmentNote, CreatedAt)
SELECT r.RoomId, 1, N'Nguyễn Văn An', N'0911223344', r.MonthlyPrice + 350000, N'ZALO_WEB', N'SCHEDULED', N'Hẹn xem phòng lúc 17h30 chiều nay', DATEADD(HOUR, -2, SYSDATETIME())
FROM dbo.Rooms r WHERE r.RoomCode IN (N'#P102');
INSERT INTO dbo.ZaloInquiries (RoomId, CustomerUserId, CustomerName, CustomerPhone, EstimatedMonthlyTotal, Channel, LeadStatus, AppointmentNote, CreatedAt)
SELECT r.RoomId, 1, N'Nguyễn Văn An', N'0911223344', r.MonthlyPrice + 350000, N'ZALO_WEB', N'NEW', N'Khách hỏi chi phí điện nước và chỗ để xe', DATEADD(HOUR, -3, SYSDATETIME())
FROM dbo.Rooms r WHERE r.RoomCode IN (N'#P101');
INSERT INTO dbo.ZaloInquiries (RoomId, CustomerUserId, CustomerName, CustomerPhone, EstimatedMonthlyTotal, Channel, LeadStatus, AppointmentNote, CreatedAt)
SELECT r.RoomId, NULL, N'Khách vãng lai', NULL, r.MonthlyPrice + 320000, N'ZALO_QR', N'NEW', N'Quét mã QR từ trang chi tiết', DATEADD(HOUR, -5, SYSDATETIME())
FROM dbo.Rooms r WHERE r.RoomCode IN (N'#P105', N'#P106', N'#P108', N'#P126', N'#P134');
GO

-- Seed 1 sample RoomReport for Admin moderation demo
INSERT INTO dbo.RoomReports (RoomId, ReporterUserId, Reason, Details, ReportStatus)
SELECT RoomId, 1, N'Kiểm tra trạng thái phòng', N'Nhờ Admin xác minh lại phòng #P103 xem chủ đã cho thuê chưa.', N'OPEN'
FROM dbo.Rooms WHERE RoomCode = N'#P103';
GO

-- Seed initial StatusChangeLogs
INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, ChangedAt, Note)
SELECT RoomId, OwnerUserId,
       CASE WHEN Status = N'AVAILABLE' THEN N'BOOKED' ELSE N'AVAILABLE' END,
       Status,
       UpdatedAt,
       CASE WHEN Status = N'AVAILABLE' THEN N'Chủ trọ xác nhận phòng còn trống' ELSE N'Đã nhận cọc giữ phòng' END
FROM dbo.Rooms;
GO
