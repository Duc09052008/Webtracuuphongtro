using System.Data;
using Dapper;
using NexusServer.Auth;
using NexusServer.Data;

namespace NexusServer.Endpoints;

public static class CustomerEndpoints
{
    public static void MapCustomerEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/customer");

        group.MapGet("/saved", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var err = security.RequireRole(ctx, out var user, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var rooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + """
                 INNER JOIN dbo.SavedRooms sr ON sr.RoomId = r.RoomId
                 WHERE sr.CustomerUserId = @UserId
                 ORDER BY sr.CreatedAt DESC
                """,
                new { user!.UserId })).ToList();

            await RoomQueries.HydrateRoomsAsync(db, rooms, user.UserId);
            return Results.Ok(new { items = rooms });
        });

        group.MapPost("/saved/{roomId:int}", async (HttpContext ctx, IDbConnection db, SecurityService security, int roomId) =>
        {
            var err = security.RequireRole(ctx, out var user, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var exists = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.SavedRooms WHERE CustomerUserId = @UserId AND RoomId = @RoomId",
                new { user!.UserId, RoomId = roomId });

            if (exists == 0)
            {
                await db.ExecuteAsync(
                    "INSERT INTO dbo.SavedRooms (CustomerUserId, RoomId) VALUES (@UserId, @RoomId)",
                    new { user.UserId, RoomId = roomId });
            }

            return Results.Ok(new { saved = true });
        });

        group.MapDelete("/saved/{roomId:int}", async (HttpContext ctx, IDbConnection db, SecurityService security, int roomId) =>
        {
            var err = security.RequireRole(ctx, out var user, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            await db.ExecuteAsync(
                "DELETE FROM dbo.SavedRooms WHERE CustomerUserId = @UserId AND RoomId = @RoomId",
                new { user!.UserId, RoomId = roomId });

            return Results.Ok(new { saved = false });
        });

        group.MapGet("/inquiries", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var err = security.RequireRole(ctx, out var user, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var inquiries = (await db.QueryAsync("""
                SELECT TOP 20
                    zi.InquiryId, zi.RoomId, r.RoomCode, r.Title, r.MonthlyPrice, r.Status,
                    w.Name AS WardName, zi.EstimatedMonthlyTotal, zi.Channel, zi.LeadStatus, zi.AppointmentNote, zi.CreatedAt
                FROM dbo.ZaloInquiries zi
                INNER JOIN dbo.Rooms r ON r.RoomId = zi.RoomId
                INNER JOIN dbo.Wards w ON w.WardId = r.WardId
                WHERE zi.CustomerUserId = @UserId
                ORDER BY zi.CreatedAt DESC
                """,
                new { user!.UserId })).ToList();

            return Results.Ok(new { items = inquiries });
        });
    }
}

