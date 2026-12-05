using System.Data;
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
            r.WifiFee, r.GarbageFee, r.ParkingFee, r.DepositAmount, r.NoticeDays,
            r.AreaSqm, r.Status, r.ApprovalStatus,
            r.Description, r.ZaloPhone, r.ContactName, r.ViewCount,
            (SELECT COUNT(*) FROM dbo.ZaloInquiries zi WHERE zi.RoomId = r.RoomId) AS InquiryCount,
            r.UpdatedAt, r.CreatedAt
        FROM dbo.Rooms r
        INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId
        INNER JOIN dbo.Wards w ON w.WardId = r.WardId
        INNER JOIN dbo.Landmarks l ON l.LandmarkId = r.PrimaryLandmarkId
        """;

    public static string NormalizeRoomCode(string raw)
    {
        var trimmed = (raw ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(trimmed)) return string.Empty;
        return trimmed.StartsWith('#') ? trimmed : "#" + trimmed;
    }

    public static async Task<RoomSummaryStats> GetApprovedSummaryStatsAsync(IDbConnection db)
    {
        const string sql = """
            SELECT
                COUNT(*) AS TotalRooms,
                ISNULL(SUM(CASE WHEN Status = N'AVAILABLE' THEN 1 ELSE 0 END), 0) AS AvailableRooms,
                ISNULL(SUM(CASE WHEN Status = N'BOOKED' THEN 1 ELSE 0 END), 0) AS BookedRooms
            FROM dbo.Rooms
            WHERE ApprovalStatus = N'APPROVED';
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

    public static async Task<List<RoomDto>> HydrateRoomsAsync(IDbConnection db, List<RoomDto> rooms, int? currentUserId = null)
    {
        if (rooms.Count == 0) return rooms;

        var roomIds = rooms.Select(r => r.RoomId).ToArray();

        var images = (await db.QueryAsync<RoomImageDto>(
            "SELECT ImageId, RoomId, ImageUrl, Caption, IsPrimary, SortOrder FROM dbo.RoomImages WHERE RoomId IN @Ids ORDER BY SortOrder, ImageId",
            new { Ids = roomIds })).ToList();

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
        if (currentUserId.HasValue)
        {
            var savedIds = await db.QueryAsync<int>(
                "SELECT RoomId FROM dbo.SavedRooms WHERE CustomerUserId = @UserId AND RoomId IN @Ids",
                new { UserId = currentUserId.Value, Ids = roomIds });
            savedSet = savedIds.ToHashSet();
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
        }

        return rooms;
    }
}

