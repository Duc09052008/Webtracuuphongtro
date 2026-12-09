using Dapper;
using Microsoft.Data.SqlClient;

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

            IF OBJECT_ID(N'dbo.RoomTenants', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.RoomTenants (
                    TenantLeaseId INT IDENTITY(1,1) PRIMARY KEY,
                    RoomId INT NOT NULL UNIQUE FOREIGN KEY REFERENCES dbo.Rooms(RoomId) ON DELETE CASCADE,
                    TenantName NVARCHAR(120) NOT NULL,
                    TenantPhone NVARCHAR(20) NOT NULL,
                    MoveInDate NVARCHAR(20) NOT NULL,
                    DepositPaid INT NOT NULL DEFAULT 0,
                    LastElecIndex INT NOT NULL DEFAULT 0,
                    LastWaterIndex INT NOT NULL DEFAULT 0,
                    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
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

        var existingCount = await conn.QuerySingleAsync<int>("SELECT COUNT(*) FROM dbo.RoomTenants");
        if (existingCount == 0)
        {
            await conn.ExecuteAsync("""
                INSERT INTO dbo.RoomTenants (RoomId, TenantName, TenantPhone, MoveInDate, DepositPaid, LastElecIndex, LastWaterIndex)
                SELECT r.RoomId,
                       CASE r.RoomCode
                           WHEN N'#P103' THEN N'Lê Hoàng Nam (Công nhân Amata)'
                           WHEN N'#P104' THEN N'Phạm Thị Thu Hà (Sinh viên Lạc Hồng)'
                           WHEN N'#P110' THEN N'Nguyễn Minh Tuấn (Nhân viên văn phòng)'
                           ELSE N'Trần Bảo Ngọc (Khách đang thuê)'
                       END,
                       CASE r.RoomCode
                           WHEN N'#P103' THEN N'0933445511'
                           WHEN N'#P104' THEN N'0977889922'
                           WHEN N'#P110' THEN N'0912334455'
                           ELSE N'0988776655'
                       END,
                       N'2026-10-01',
                       r.DepositAmount,
                       1240,
                       86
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
                       CASE WHEN r.RoomCode = N'#P103' THEN 1 ELSE 0 END,
                       CASE WHEN r.RoomCode = N'#P103' THEN SYSDATETIME() ELSE NULL END,
                       CASE WHEN r.RoomCode = N'#P103' THEN N'Đã chuyển khoản đủ qua ZaloPay' ELSE N'Chờ thu tiền trọ đầu tháng' END
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId;
                """);
        }
    }
}
