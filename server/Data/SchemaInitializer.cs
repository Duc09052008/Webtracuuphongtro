using Dapper;
using Microsoft.Data.SqlClient;
using NexusServer.Auth;

namespace NexusServer.Data;

public static class SchemaInitializer
{
    public static async Task EnsureLeaseBillingTablesAsync(string connectionString)
    {
        await using var conn = new SqlConnection(connectionString);
        await conn.OpenAsync();

        await conn.ExecuteAsync("""
            IF COL_LENGTH(N'dbo.Rooms', N'ShowDetailedFees') IS NULL
            BEGIN
                ALTER TABLE dbo.Rooms ADD ShowDetailedFees BIT NOT NULL CONSTRAINT DF_Rooms_ShowDetailedFees DEFAULT 1;
            END

            IF COL_LENGTH(N'dbo.Rooms', N'RejectionReason') IS NULL
            BEGIN
                ALTER TABLE dbo.Rooms ADD RejectionReason NVARCHAR(300) NULL;
            END

            -- Expand QuickPin column so PBKDF2-hashed PIN fits cleanly
            IF COL_LENGTH(N'dbo.Users', N'QuickPin') IS NOT NULL AND COL_LENGTH(N'dbo.Users', N'QuickPin') < 512
            BEGIN
                ALTER TABLE dbo.Users ALTER COLUMN QuickPin NVARCHAR(256) NULL;
            END

            IF COL_LENGTH(N'dbo.Users', N'BankBin') IS NULL
            BEGIN
                ALTER TABLE dbo.Users ADD BankBin NVARCHAR(20) NULL;
            END
            IF COL_LENGTH(N'dbo.Users', N'BankAccountNo') IS NULL
            BEGIN
                ALTER TABLE dbo.Users ADD BankAccountNo NVARCHAR(40) NULL;
            END
            IF COL_LENGTH(N'dbo.Users', N'BankAccountName') IS NULL
            BEGIN
                ALTER TABLE dbo.Users ADD BankAccountName NVARCHAR(120) NULL;
            END

            IF OBJECT_ID(N'dbo.RoomTenants', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.RoomTenants (
                    TenantLeaseId INT IDENTITY(1,1) PRIMARY KEY,
                    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
                    TenantName NVARCHAR(120) NOT NULL,
                    TenantPhone NVARCHAR(20) NOT NULL,
                    MoveInDate NVARCHAR(20) NOT NULL,
                    LeaseEndDate NVARCHAR(20) NULL,
                    DepositPaid INT NOT NULL DEFAULT 0,
                    LastElecIndex INT NOT NULL DEFAULT 0,
                    LastWaterIndex INT NOT NULL DEFAULT 0,
                    IsActive BIT NOT NULL DEFAULT 1,
                    CheckedOutAt DATETIME2 NULL,
                    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
            END
            ELSE
            BEGIN
                IF COL_LENGTH(N'dbo.RoomTenants', N'LeaseEndDate') IS NULL
                    ALTER TABLE dbo.RoomTenants ADD LeaseEndDate NVARCHAR(20) NULL;
                IF COL_LENGTH(N'dbo.RoomTenants', N'IsActive') IS NULL
                    ALTER TABLE dbo.RoomTenants ADD IsActive BIT NOT NULL CONSTRAINT DF_RoomTenants_IsActive DEFAULT 1;
                IF COL_LENGTH(N'dbo.RoomTenants', N'CheckedOutAt') IS NULL
                    ALTER TABLE dbo.RoomTenants ADD CheckedOutAt DATETIME2 NULL;

                -- Drop legacy UNIQUE constraint on RoomId so checked-out lease history can remain
                DECLARE @UqName NVARCHAR(128);
                SELECT TOP 1 @UqName = kc.name
                FROM sys.key_constraints kc
                INNER JOIN sys.index_columns ic ON ic.object_id = kc.parent_object_id AND ic.index_id = kc.unique_index_id
                INNER JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                WHERE kc.parent_object_id = OBJECT_ID(N'dbo.RoomTenants')
                  AND kc.type = 'UQ'
                  AND c.name = N'RoomId';
                IF @UqName IS NOT NULL
                    EXEC(N'ALTER TABLE dbo.RoomTenants DROP CONSTRAINT [' + @UqName + N']');
            END

            IF OBJECT_ID(N'dbo.MonthlyBills', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.MonthlyBills (
                    BillId INT IDENTITY(1,1) PRIMARY KEY,
                    RoomId INT NOT NULL FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
                    BillingMonth NVARCHAR(10) NOT NULL,
                    TenantName NVARCHAR(120) NOT NULL,
                    TenantPhone NVARCHAR(20) NULL,
                    BaseRent INT NOT NULL,
                    OldElec INT NOT NULL,
                    NewElec INT NOT NULL,
                    ElecAmount INT NOT NULL,
                    OldWater INT NOT NULL,
                    NewWater INT NOT NULL,
                    WaterAmount INT NOT NULL,
                    FixedFees INT NOT NULL,
                    ExtraFee INT NOT NULL DEFAULT 0,
                    TotalAmount INT NOT NULL,
                    IsPaid BIT NOT NULL DEFAULT 0,
                    PaidAt DATETIME2 NULL,
                    Note NVARCHAR(250) NULL,
                    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
            END

            IF OBJECT_ID(N'dbo.PasswordResetRequests', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.PasswordResetRequests (
                    RequestId INT IDENTITY(1,1) PRIMARY KEY,
                    UserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE SET NULL,
                    Identifier NVARCHAR(150) NOT NULL,
                    Note NVARCHAR(300) NULL,
                    Status NVARCHAR(20) NOT NULL DEFAULT N'OPEN' CHECK (Status IN (N'OPEN', N'RESOLVED')),
                    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
                    ResolvedAt DATETIME2 NULL
                );
            END

            -- Ensure extended practical amenities exist for filtering & room editing
            IF NOT EXISTS (SELECT 1 FROM dbo.Amenities WHERE Code = N'AIR_CONDITIONER')
                INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder) VALUES (N'AIR_CONDITIONER', N'Máy lạnh', N'Snowflake', 1, 9);
            IF NOT EXISTS (SELECT 1 FROM dbo.Amenities WHERE Code = N'BALCONY')
                INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder) VALUES (N'BALCONY', N'Ban công thoáng', N'Sun', 1, 10);
            IF NOT EXISTS (SELECT 1 FROM dbo.Amenities WHERE Code = N'COOKING_ALLOWED')
                INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder) VALUES (N'COOKING_ALLOWED', N'Cho nấu ăn', N'Flame', 1, 11);
            IF NOT EXISTS (SELECT 1 FROM dbo.Amenities WHERE Code = N'WASHING_MACHINE')
                INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder) VALUES (N'WASHING_MACHINE', N'Máy giặt chung/riêng', N'WashingMachine', 0, 12);
            IF NOT EXISTS (SELECT 1 FROM dbo.Amenities WHERE Code = N'PET_FRIENDLY')
                INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder) VALUES (N'PET_FRIENDLY', N'Cho nuôi thú cưng', N'PawPrint', 1, 13);

            IF OBJECT_ID(N'dbo.VisitorLogs', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.VisitorLogs (
                    VisitId BIGINT IDENTITY(1,1) PRIMARY KEY,
                    SessionId NVARCHAR(64) NOT NULL,
                    DeviceId NVARCHAR(64) NULL,
                    PageName NVARCHAR(40) NOT NULL,
                    PagePath NVARCHAR(180) NOT NULL,
                    RoomCode NVARCHAR(24) NULL,
                    DeviceType NVARCHAR(24) NOT NULL,
                    OsName NVARCHAR(40) NOT NULL,
                    BrowserName NVARCHAR(40) NOT NULL,
                    ScreenResolution NVARCHAR(24) NULL,
                    ClientIp NVARCHAR(64) NULL,
                    UserAgent NVARCHAR(400) NULL,
                    Referrer NVARCHAR(240) NULL,
                    UserId INT NULL,
                    VisitedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
                CREATE INDEX IX_VisitorLogs_VisitedAt
                    ON dbo.VisitorLogs (VisitedAt DESC)
                    INCLUDE (SessionId, DeviceType, OsName, BrowserName, PageName, RoomCode);
            END
            ELSE IF COL_LENGTH(N'dbo.VisitorLogs', N'DeviceId') IS NULL
            BEGIN
                ALTER TABLE dbo.VisitorLogs ADD DeviceId NVARCHAR(64) NULL;
            END

            IF OBJECT_ID(N'dbo.VisitorSessions', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.VisitorSessions (
                    SessionId NVARCHAR(64) PRIMARY KEY,
                    DeviceId NVARCHAR(64) NULL,
                    DeviceType NVARCHAR(24) NOT NULL,
                    OsName NVARCHAR(40) NOT NULL,
                    BrowserName NVARCHAR(40) NOT NULL,
                    ScreenResolution NVARCHAR(24) NULL,
                    ClientIp NVARCHAR(64) NULL,
                    CurrentPage NVARCHAR(40) NOT NULL,
                    CurrentPath NVARCHAR(180) NOT NULL,
                    CurrentRoomCode NVARCHAR(24) NULL,
                    IsTabVisible BIT NOT NULL DEFAULT 1,
                    IsClosed BIT NOT NULL DEFAULT 0,
                    PageViews INT NOT NULL DEFAULT 1,
                    UserId INT NULL,
                    FirstSeenAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
                    LastSeenAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
                CREATE INDEX IX_VisitorSessions_LastSeenAt
                    ON dbo.VisitorSessions (LastSeenAt DESC, IsClosed, IsTabVisible);
            END
            ELSE IF COL_LENGTH(N'dbo.VisitorSessions', N'DeviceId') IS NULL
            BEGIN
                ALTER TABLE dbo.VisitorSessions ADD DeviceId NVARCHAR(64) NULL;
            END

            UPDATE dbo.VisitorLogs
            SET UserId = NULL, ClientIp = NULL
            WHERE UserId IS NOT NULL OR ClientIp IS NOT NULL;

            UPDATE dbo.VisitorSessions
            SET UserId = NULL, ClientIp = NULL
            WHERE UserId IS NOT NULL OR ClientIp IS NOT NULL;

            DELETE FROM dbo.VisitorLogs WHERE PageName = N'admin';
            DELETE FROM dbo.VisitorSessions WHERE CurrentPage = N'admin';
            """);

        // Second batch: statements referencing newly added columns (IsActive, BankBin) must run in a separate T-SQL batch
        await conn.ExecuteAsync("""
            IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_RoomTenants_ActiveRoom' AND object_id = OBJECT_ID(N'dbo.RoomTenants'))
            BEGIN
                CREATE UNIQUE INDEX UX_RoomTenants_ActiveRoom ON dbo.RoomTenants(RoomId) WHERE IsActive = 1;
            END

            UPDATE dbo.Users
            SET BankBin = N'VCB', BankAccountNo = N'0121000889922', BankAccountName = N'TRAN THI LAN ANH'
            WHERE Email = N'chutro.amata@nexus.vn' AND BankBin IS NULL;
            """);

        // Ensure 3 additional regional Landlord accounts exist & map their ward clusters cleanly (idempotent)
        var defaultPwHash = SecurityService.HashPassword("Nexus@123");
        var defaultPinHash = SecurityService.HashPassword("2026");
        var regionalLandlords = new[]
        {
            (
                Email: "chutro.anbinh@nexus.vn",
                FullName: "Chú Hùng - Nhà trọ KCN Biên Hòa 2 & Hố Nai",
                Phone: "0938112244",
                BankBin: "MB",
                BankAccNo: "0938112244",
                BankAccName: "NGUYEN VAN HUNG",
                WardNames: new[] { "P. An Bình", "P. Hố Nai" }
            ),
            (
                Email: "chutro.trangdai@nexus.vn",
                FullName: "Chị Thảo - Nhà trọ ĐH Công nghệ ĐN & Thạnh Phú",
                Phone: "0945223355",
                BankBin: "TCB",
                BankAccNo: "190388992211",
                BankAccName: "LE THI THAO",
                WardNames: new[] { "P. Trảng Dài", "Xã Thạnh Phú" }
            ),
            (
                Email: "chutro.langdh@nexus.vn",
                FullName: "Anh Khoa - Nhà trọ Làng ĐH Quốc Gia – Dĩ An",
                Phone: "0979334466",
                BankBin: "ACB",
                BankAccNo: "88991122",
                BankAccName: "PHAM DANG KHOA",
                WardNames: new[] { "P. Đông Hòa" }
            )
        };

        foreach (var ll in regionalLandlords)
        {
            var existingLlId = await conn.QuerySingleOrDefaultAsync<int?>(
                "SELECT UserId FROM dbo.Users WHERE LOWER(Email) = LOWER(@Email)",
                new { ll.Email });

            if (!existingLlId.HasValue)
            {
                var newLlId = await conn.QuerySingleAsync<int>("""
                    INSERT INTO dbo.Users (FullName, Email, Phone, PasswordHash, Role, ZaloPhone, QuickPin, IsVerified, IsActive, BankBin, BankAccountNo, BankAccountName)
                    OUTPUT INSERTED.UserId
                    VALUES (@FullName, @Email, @Phone, @PasswordHash, N'LANDLORD', @Phone, @QuickPin, 1, 1, @BankBin, @BankAccNo, @BankAccName)
                    """,
                    new
                    {
                        ll.FullName,
                        ll.Email,
                        ll.Phone,
                        PasswordHash = defaultPwHash,
                        QuickPin = defaultPinHash,
                        ll.BankBin,
                        ll.BankAccNo,
                        ll.BankAccName
                    });

                await conn.ExecuteAsync("""
                    UPDATE r
                    SET r.OwnerUserId = @NewOwnerId,
                        r.ZaloPhone = @Phone,
                        r.ContactName = @FullName
                    FROM dbo.Rooms r
                    INNER JOIN dbo.Wards w ON w.WardId = r.WardId
                    WHERE w.Name IN @WardNames;
                    """,
                    new { NewOwnerId = newLlId, ll.Phone, ll.FullName, ll.WardNames });
            }
        }

        var existingCount = await conn.QuerySingleAsync<int>("SELECT COUNT(*) FROM dbo.RoomTenants");
        if (existingCount == 0)
        {
            await conn.ExecuteAsync("""
                INSERT INTO dbo.RoomTenants (RoomId, TenantName, TenantPhone, MoveInDate, LeaseEndDate, DepositPaid, LastElecIndex, LastWaterIndex, IsActive)
                SELECT r.RoomId,
                       CASE r.RoomCode
                           WHEN N'#P103' THEN N'Nguyễn Văn An'
                           WHEN N'#P104' THEN N'Phạm Thị Thu Hà (Sinh viên Lạc Hồng)'
                           WHEN N'#P110' THEN N'Nguyễn Minh Tuấn (Nhân viên văn phòng)'
                           ELSE N'Trần Bảo Ngọc (Khách đang thuê)'
                       END,
                       CASE r.RoomCode
                           WHEN N'#P103' THEN N'0911223344'
                           WHEN N'#P104' THEN N'0977889922'
                           WHEN N'#P110' THEN N'0912334455'
                           ELSE N'0988776655'
                       END,
                       N'2026-10-01',
                       N'2027-04-01',
                       r.DepositAmount,
                       1240,
                       86,
                       1
                FROM dbo.Rooms r
                WHERE r.RoomCode IN (N'#P103', N'#P104', N'#P110', N'#P115');

                INSERT INTO dbo.MonthlyBills (RoomId, BillingMonth, TenantName, TenantPhone, BaseRent, OldElec, NewElec, ElecAmount, OldWater, NewWater, WaterAmount, FixedFees, ExtraFee, TotalAmount, IsPaid, PaidAt, Note)
                SELECT rt.RoomId, N'2026-11', rt.TenantName, rt.TenantPhone, r.MonthlyPrice,
                       1180, rt.LastElecIndex, (rt.LastElecIndex - 1180) * r.ElectricityPrice,
                       81, rt.LastWaterIndex,
                       CASE WHEN r.WaterBillingType = N'PER_PERSON' THEN r.WaterPrice ELSE (rt.LastWaterIndex - 81) * r.WaterPrice END,
                       r.WifiFee + r.GarbageFee + r.ParkingFee,
                       0,
                       r.MonthlyPrice + (rt.LastElecIndex - 1180) * r.ElectricityPrice
                       + CASE WHEN r.WaterBillingType = N'PER_PERSON' THEN r.WaterPrice ELSE (rt.LastWaterIndex - 81) * r.WaterPrice END
                       + r.WifiFee + r.GarbageFee + r.ParkingFee,
                       CASE WHEN r.RoomCode = N'#P103' THEN 0 ELSE 0 END,
                       NULL,
                       CASE WHEN r.RoomCode = N'#P103' THEN N'Tiền phòng tháng 11/2026 — hạn đóng ngày 05' ELSE N'Chờ thu tiền trọ đầu tháng' END
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId;
                """);
        }
    }
}
