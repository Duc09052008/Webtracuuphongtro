using System.Data;
using Dapper;
using NexusServer.Auth;
using NexusServer.Data;

namespace NexusServer.Endpoints;

public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/admin");

        group.MapGet("/overview", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var err = security.RequireRole(ctx, out var user, "ADMIN");
            if (err is not null) return err;

            var stats = await db.QuerySingleAsync("""
                SELECT
                    (SELECT COUNT(*) FROM dbo.Rooms) AS totalRooms,
                    (SELECT COUNT(*) FROM dbo.Rooms WHERE ApprovalStatus = N'APPROVED' AND Status = N'AVAILABLE') AS availableApprovedRooms,
                    (SELECT COUNT(*) FROM dbo.Rooms WHERE ApprovalStatus = N'PENDING') AS pendingRooms,
                    (SELECT COUNT(*) FROM dbo.Users WHERE Role = N'LANDLORD') AS totalLandlords,
                    (SELECT COUNT(*) FROM dbo.Users WHERE Role = N'CUSTOMER') AS totalCustomers,
                    (SELECT COUNT(*) FROM dbo.ZaloInquiries) AS totalInquiries,
                    (SELECT COUNT(*) FROM dbo.RoomReports WHERE ReportStatus = N'OPEN') AS openReports
                """);

            var allRooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " ORDER BY CASE WHEN r.ApprovalStatus = N'PENDING' THEN 0 ELSE 1 END, r.UpdatedAt DESC")).ToList();
            await RoomQueries.HydrateRoomsAsync(db, allRooms, user!.UserId);

            var users = (await db.QueryAsync("""
                SELECT
                    u.UserId, u.FullName, u.Email, u.Phone, u.Role, u.ZaloPhone,
                    u.IsVerified, u.IsActive, u.CreatedAt,
                    (SELECT COUNT(*) FROM dbo.Rooms r WHERE r.OwnerUserId = u.UserId) AS RoomCount
                FROM dbo.Users u
                ORDER BY CASE u.Role WHEN N'ADMIN' THEN 0 WHEN N'LANDLORD' THEN 1 ELSE 2 END, u.UserId
                """)).ToList();

            var reports = (await db.QueryAsync("""
                SELECT
                    rep.ReportId, rep.RoomId, r.RoomCode, r.Title AS RoomTitle,
                    rep.Reason, rep.Details, rep.ReportStatus, rep.CreatedAt,
                    ISNULL(u.FullName, N'Khách vãng lai') AS ReporterName
                FROM dbo.RoomReports rep
                INNER JOIN dbo.Rooms r ON r.RoomId = rep.RoomId
                LEFT JOIN dbo.Users u ON u.UserId = rep.ReporterUserId
                ORDER BY CASE rep.ReportStatus WHEN N'OPEN' THEN 0 ELSE 1 END, rep.CreatedAt DESC
                """)).ToList();

            var logs = (await db.QueryAsync("""
                SELECT TOP 20
                    l.LogId, l.RoomId, r.RoomCode, l.OldStatus, l.NewStatus, l.ChangedAt, l.Note,
                    ISNULL(u.FullName, N'Hệ thống') AS ActorName
                FROM dbo.StatusChangeLogs l
                INNER JOIN dbo.Rooms r ON r.RoomId = l.RoomId
                LEFT JOIN dbo.Users u ON u.UserId = l.ActorUserId
                ORDER BY l.ChangedAt DESC
                """)).ToList();

            return Results.Ok(new { stats, rooms = allRooms, users, reports, logs });
        });

        group.MapPatch("/rooms/{roomId:int}/approval", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            ApprovalUpdateRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "ADMIN");
            if (err is not null) return err;

            var status = (req.ApprovalStatus ?? string.Empty).Trim().ToUpperInvariant();
            if (status != "APPROVED" && status != "PENDING" && status != "REJECTED")
            {
                return Results.BadRequest(new { message = "Trạng thái duyệt phải là APPROVED, PENDING hoặc REJECTED." });
            }

            var rows = await db.ExecuteAsync(
                "UPDATE dbo.Rooms SET ApprovalStatus = @Status, UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                new { Status = status, RoomId = roomId });

            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy phòng." });

            await db.ExecuteAsync(
                "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) SELECT RoomId, @ActorId, Status, Status, @Note FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { RoomId = roomId, ActorId = user!.UserId, Note = $"Admin cập nhật kiểm duyệt: {status}" });

            return Results.Ok(new { roomId, approvalStatus = status });
        });

        group.MapPatch("/users/{userId:int}/status", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int userId,
            UserStatusUpdateRequest req) =>
        {
            var err = security.RequireRole(ctx, out var actor, "ADMIN");
            if (err is not null) return err;

            if (actor!.UserId == userId && req.IsActive == false)
            {
                return Results.BadRequest(new { message = "Không thể tự khóa tài khoản Admin đang đăng nhập." });
            }

            await db.ExecuteAsync("""
                UPDATE dbo.Users
                SET IsActive = COALESCE(@IsActive, IsActive),
                    IsVerified = COALESCE(@IsVerified, IsVerified)
                WHERE UserId = @UserId
                """,
                new { req.IsActive, req.IsVerified, UserId = userId });

            return Results.Ok(new { updated = true });
        });

        group.MapPatch("/reports/{reportId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int reportId,
            ReportStatusUpdateRequest req) =>
        {
            var err = security.RequireRole(ctx, out _, "ADMIN");
            if (err is not null) return err;

            var next = req.ReportStatus?.Trim().ToUpperInvariant() == "RESOLVED" ? "RESOLVED" : "OPEN";
            await db.ExecuteAsync(
                "UPDATE dbo.RoomReports SET ReportStatus = @Status WHERE ReportId = @ReportId",
                new { Status = next, ReportId = reportId });

            return Results.Ok(new { reportId, reportStatus = next });
        });
    }
}

