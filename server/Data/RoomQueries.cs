using System.Data;
using System.Net.Mail;
using Dapper;

namespace NexusServer.Data;

public static class RoomQueries
{
    public const string RoomSelectBase = """
        SELECT
            r.RoomId, r.RoomCode, r.OwnerUserId,
            u.FullName AS OwnerName, u.IsVerified AS OwnerVerified,
            r.Title, r.Address,
            r.WardId, w.Name AS WardName, w.District,
            r.PrimaryLandmarkId, l.Name AS LandmarkName, l.ShortName AS LandmarkShortName, l.Slug AS LandmarkSlug,
            r.DistanceMeters, r.SecondaryDistanceText,
            r.MonthlyPrice, r.ElectricityPrice, r.WaterPrice, r.WaterBillingType,
            r.WifiFee, r.GarbageFee, r.ParkingFee, r.ShowDetailedFees, r.DepositAmount, r.NoticeDays,
            r.AreaSqm, r.Status, r.ApprovalStatus, r.RejectionReason,
            r.Description, r.ZaloPhone, r.ContactName, r.ViewCount,
            (SELECT COUNT(*) FROM dbo.ZaloInquiries zi WHERE zi.RoomId = r.RoomId) AS InquiryCount,
            (SELECT COUNT(*) FROM dbo.RoomVerifications rv WHERE rv.RoomId = r.RoomId AND rv.IsAccurate = 1) AS VerifiedMatchCount,
            (SELECT COUNT(*) FROM dbo.RoomReports rep WHERE rep.RoomId = r.RoomId AND rep.ReportStatus = N'OPEN') AS OpenReportCount,
            u.PenaltyCount AS OwnerPenaltyCount,
            (
                SELECT CASE
                    WHEN v.Score > 100 THEN 100
                    WHEN v.Score < 20 THEN 20
                    ELSE v.Score
                END
                FROM (
                    SELECT 92
                        + (SELECT COUNT(*) FROM dbo.RoomVerifications rv2 INNER JOIN dbo.Rooms r2 ON r2.RoomId = rv2.RoomId WHERE r2.OwnerUserId = u.UserId AND rv2.IsAccurate = 1) * 2
                        - u.PenaltyCount * 15
                        - (SELECT COUNT(*) FROM dbo.RoomReports rep2 INNER JOIN dbo.Rooms r3 ON r3.RoomId = rep2.RoomId WHERE r3.OwnerUserId = u.UserId AND rep2.ReportStatus = N'OPEN') * 6 AS Score
                ) v
            ) AS OwnerTrustScore,
            r.UpdatedAt, r.CreatedAt
        FROM dbo.Rooms r
        INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId
        INNER JOIN dbo.Wards w ON w.WardId = r.WardId
        INNER JOIN dbo.Landmarks l ON l.LandmarkId = r.PrimaryLandmarkId
        """;

    public static int ComputeTrustScore(int verifiedMatchCount, int penaltyCount, int openReportCount)
        => Math.Clamp(92 + verifiedMatchCount * 2 - penaltyCount * 15 - openReportCount * 6, 20, 100);

    public static string NormalizeRoomCode(string raw)
    {
        var trimmed = (raw ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(trimmed)) return string.Empty;
        return trimmed.StartsWith('#') ? trimmed : "#" + trimmed;
    }

    public static bool IsValidVnPhone(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return false;
        var p = phone.Trim();
        return p.Length == 10 && p.StartsWith('0') && p.All(char.IsDigit);
    }

    public static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return false;
        var trimmed = email.Trim();
        if (!trimmed.Contains('@') || !trimmed.Contains('.')) return false;
        return MailAddress.TryCreate(trimmed, out var parsed)
            && string.Equals(parsed.Address, trimmed, StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsValidQuickPin(string? pin)
    {
        if (string.IsNullOrWhiteSpace(pin)) return false;
        var p = pin.Trim();
        return p.Length == 4 && p.All(char.IsDigit);
    }

    public static string? ValidateRoomPayload(UpsertRoomRequest req)
    {
        var code = NormalizeRoomCode(req.RoomCode);
        if (code.Length < 3 || code.Length > 16 || !code.Skip(1).All(char.IsLetterOrDigit))
            return "Mã phòng phải từ 2–15 ký tự chữ hoặc số (VD: #P102).";

        if (string.IsNullOrWhiteSpace(req.Title) || req.Title.Trim().Length < 8)
            return "Tiêu đề phòng phải có ít nhất 8 ký tự mô tả rõ ràng.";

        if (req.DistanceMeters < 50 || req.DistanceMeters > 15000)
            return "Khoảng cách tới điểm mốc phải nằm trong khoảng 50m đến 15.000m (15km).";

        if (req.MonthlyPrice < 800000 || req.MonthlyPrice > 15000000)
            return "Giá thuê cơ bản phải từ 800.000đ đến 15.000.000đ/tháng.";

        if (req.AreaSqm < 10 || req.AreaSqm > 80)
            return "Diện tích phòng thực tế phải từ 10m² đến 80m².";

        if (req.DepositAmount < 0 || req.DepositAmount > req.MonthlyPrice * 2)
            return $"Tiền cọc không được âm và không vượt quá 2 tháng tiền thuê ({(req.MonthlyPrice * 2):N0}đ).";

        if (req.DepositAmount > 0 && req.DepositAmount < 300000)
            return "Tiền cọc nếu thu thì tối thiểu 300.000đ (hoặc chọn 0đ nếu miễn cọc).";

        if (req.NoticeDays < 0 || req.NoticeDays > 60)
            return "Số ngày báo trước trả cọc phải từ 0 đến 60 ngày.";

        if (req.ElectricityPrice != 0 && (req.ElectricityPrice < 1500 || req.ElectricityPrice > 6000))
            return "Đơn giá điện phải là 0đ (bao điện) hoặc từ 1.500đ đến 6.000đ/kWh.";

        var waterType = (req.WaterBillingType ?? "PER_CUBIC").Trim().ToUpperInvariant();
        if (waterType == "PER_PERSON")
        {
            if (req.WaterPrice != 0 && (req.WaterPrice < 30000 || req.WaterPrice > 250000))
                return "Nước khoán theo người phải là 0đ hoặc từ 30.000đ đến 250.000đ/người.";
        }
        else
        {
            if (req.WaterPrice != 0 && (req.WaterPrice < 5000 || req.WaterPrice > 45000))
                return "Đơn giá nước theo đồng hồ m³ phải là 0đ hoặc từ 5.000đ đến 45.000đ/m³.";
        }

        if (req.WifiFee < 0 || req.WifiFee > 300000)
            return "Phí Wi-Fi không hợp lệ (tối đa 300.000đ/tháng).";

        if (req.GarbageFee < 0 || req.GarbageFee > 150000)
            return "Phí rác & vệ sinh không hợp lệ (tối đa 150.000đ/tháng).";

        if (req.ParkingFee < 0 || req.ParkingFee > 300000)
            return "Phí gửi xe không hợp lệ (tối đa 300.000đ/tháng).";

        if (!IsValidVnPhone(req.ZaloPhone))
            return "Số Zalo nhận tin phải gồm đúng 10 chữ số và bắt đầu bằng số 0 (VD: 0901002026).";

        return null;
    }

    public static async Task<RoomSummaryStats> GetApprovedSummaryStatsAsync(IDbConnection db)
    {
        const string sql = """
            SELECT
                COUNT(*) AS TotalRooms,
                ISNULL(SUM(CASE WHEN r.Status = N'AVAILABLE' THEN 1 ELSE 0 END), 0) AS AvailableRooms,
                ISNULL(SUM(CASE WHEN r.Status = N'BOOKED' THEN 1 ELSE 0 END), 0) AS BookedRooms
            FROM dbo.Rooms r
            INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId
            WHERE r.ApprovalStatus = N'APPROVED' AND u.IsActive = 1;
            """;
        return await db.QuerySingleAsync<RoomSummaryStats>(sql);
    }

    public static async Task<RoomSummaryStats> GetOwnerSummaryStatsAsync(IDbConnection db, int ownerUserId)
    {
        const string sql = """
            SELECT
                COUNT(*) AS TotalRooms,
                ISNULL(SUM(CASE WHEN Status = N'AVAILABLE' THEN 1 ELSE 0 END), 0) AS AvailableRooms,
                ISNULL(SUM(CASE WHEN Status = N'BOOKED' THEN 1 ELSE 0 END), 0) AS BookedRooms
            FROM dbo.Rooms
            WHERE OwnerUserId = @OwnerUserId;
            """;
        return await db.QuerySingleAsync<RoomSummaryStats>(sql, new { OwnerUserId = ownerUserId });
    }

    public static async Task<List<RoomDto>> HydrateRoomsAsync(
        IDbConnection db,
        List<RoomDto> rooms,
        int? currentUserId = null,
        bool primaryImageOnly = false)
    {
        if (rooms.Count == 0) return rooms;

        var roomIds = rooms.Select(r => r.RoomId).ToArray();

        var imageSql = primaryImageOnly
            ? """
              SELECT ImageId, RoomId, ImageUrl, Caption, IsPrimary, SortOrder
              FROM (
                  SELECT ImageId, RoomId, ImageUrl, Caption, IsPrimary, SortOrder,
                         ROW_NUMBER() OVER (PARTITION BY RoomId ORDER BY IsPrimary DESC, SortOrder, ImageId) AS rn
                  FROM dbo.RoomImages
                  WHERE RoomId IN @Ids
              ) t
              WHERE rn = 1
              """
            : "SELECT ImageId, RoomId, ImageUrl, Caption, IsPrimary, SortOrder FROM dbo.RoomImages WHERE RoomId IN @Ids ORDER BY IsPrimary DESC, SortOrder, ImageId";

        var images = (await db.QueryAsync<RoomImageDto>(imageSql, new { Ids = roomIds })).ToList();

        var amenityRows = (await db.QueryAsync<(int RoomId, int AmenityId, string Code, string Label, string IconName, bool IsFilterable, int SortOrder)>(
            """
            SELECT ra.RoomId, a.AmenityId, a.Code, a.Label, a.IconName, a.IsFilterable, a.SortOrder
            FROM dbo.RoomAmenities ra
            INNER JOIN dbo.Amenities a ON a.AmenityId = ra.AmenityId
            WHERE ra.RoomId IN @Ids
            ORDER BY a.SortOrder, a.AmenityId
            """,
            new { Ids = roomIds })).ToList();

        HashSet<int> savedSet = new();
        HashSet<int> verifiedSet = new();
        if (currentUserId.HasValue)
        {
            var savedIds = await db.QueryAsync<int>(
                "SELECT RoomId FROM dbo.SavedRooms WHERE CustomerUserId = @UserId AND RoomId IN @Ids",
                new { UserId = currentUserId.Value, Ids = roomIds });
            savedSet = savedIds.ToHashSet();

            var verifiedIds = await db.QueryAsync<int>(
                "SELECT RoomId FROM dbo.RoomVerifications WHERE VerifierUserId = @UserId AND RoomId IN @Ids",
                new { UserId = currentUserId.Value, Ids = roomIds });
            verifiedSet = verifiedIds.ToHashSet();
        }

        var imagesByRoom = images.GroupBy(i => i.RoomId).ToDictionary(g => g.Key, g => g.ToList());
        var amenitiesByRoom = amenityRows
            .GroupBy(a => a.RoomId)
            .ToDictionary(
                g => g.Key,
                g => g.Select(x => new AmenityDto(x.AmenityId, x.Code, x.Label, x.IconName, x.IsFilterable, x.SortOrder)).ToList()
            );

        foreach (var room in rooms)
        {
            if (imagesByRoom.TryGetValue(room.RoomId, out var imgs))
            {
                room.Images = imgs;
                room.PrimaryImageUrl = imgs.FirstOrDefault(i => i.IsPrimary)?.ImageUrl
                    ?? imgs.FirstOrDefault()?.ImageUrl
                    ?? "/images/rooms/room-set-1-main.png";
            }
            else
            {
                room.PrimaryImageUrl = "/images/rooms/room-set-1-main.png";
            }

            if (amenitiesByRoom.TryGetValue(room.RoomId, out var ams))
            {
                room.Amenities = ams;
            }

            room.IsSaved = savedSet.Contains(room.RoomId);
            room.HasVerified = verifiedSet.Contains(room.RoomId);
        }

        return rooms;
    }
}
