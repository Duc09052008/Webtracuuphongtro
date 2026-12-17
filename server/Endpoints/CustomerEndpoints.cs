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
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var rooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + """
                 INNER JOIN dbo.SavedRooms sr ON sr.RoomId = r.RoomId
                 WHERE sr.CustomerUserId = @UserId
                   AND r.ApprovalStatus = N'APPROVED'
                   AND u.IsActive = 1
                 ORDER BY sr.CreatedAt DESC
                """,
                new { user!.UserId })).ToList();

            await RoomQueries.HydrateRoomsAsync(db, rooms, user.UserId, primaryImageOnly: true);
            return Results.Ok(new { items = rooms });
        });

        group.MapPost("/saved/{roomId:int}", async (HttpContext ctx, IDbConnection db, SecurityService security, int roomId) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var roomState = await db.QuerySingleOrDefaultAsync<(string ApprovalStatus, bool IsActive)?>(
                "SELECT r.ApprovalStatus, u.IsActive FROM dbo.Rooms r INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId WHERE r.RoomId = @RoomId",
                new { RoomId = roomId });
            if (roomState is null || !roomState.Value.IsActive || roomState.Value.ApprovalStatus != "APPROVED")
            {
                return Results.NotFound(new { message = "Phòng trọ không tồn tại hoặc chưa được duyệt hiển thị." });
            }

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
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            await db.ExecuteAsync(
                "DELETE FROM dbo.SavedRooms WHERE CustomerUserId = @UserId AND RoomId = @RoomId",
                new { user!.UserId, RoomId = roomId });

            return Results.Ok(new { saved = false });
        });

        group.MapGet("/inquiries", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var inquiries = (await db.QueryAsync<CustomerInquiryRowDto>("""
                SELECT TOP 50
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

        group.MapPatch("/inquiries/{inquiryId:int}/cancel", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int inquiryId) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var existing = await db.QuerySingleOrDefaultAsync<(int InquiryId, string LeadStatus)?>(
                "SELECT InquiryId, LeadStatus FROM dbo.ZaloInquiries WHERE InquiryId = @Id AND CustomerUserId = @UserId",
                new { Id = inquiryId, UserId = user!.UserId });

            if (existing is null)
            {
                return Results.NotFound(new { message = "Không tìm thấy lịch hẹn thuộc tài khoản của bạn." });
            }
            if (existing.Value.LeadStatus == "DEPOSITED")
            {
                return Results.BadRequest(new { message = "Lịch hẹn đã xác nhận đặt cọc, vui lòng liên hệ trực tiếp chủ trọ." });
            }

            await db.ExecuteAsync("""
                UPDATE dbo.ZaloInquiries
                SET LeadStatus = N'CANCELLED',
                    AppointmentNote = N'Khách thuê đã chủ động hủy lịch hẹn qua web'
                WHERE InquiryId = @Id
                """,
                new { Id = inquiryId });

            return Results.Ok(new { inquiryId, leadStatus = "CANCELLED" });
        });

        group.MapGet("/reports", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var reports = (await db.QueryAsync<CustomerReportRowDto>("""
                SELECT TOP 30
                    rep.ReportId, rep.RoomId, r.RoomCode, r.Title AS RoomTitle,
                    rep.Reason, rep.Details, rep.ReportStatus, rep.ResolutionType, rep.CreatedAt,
                    r.ApprovalStatus AS RoomApprovalStatus
                FROM dbo.RoomReports rep
                INNER JOIN dbo.Rooms r ON r.RoomId = rep.RoomId
                WHERE rep.ReporterUserId = @UserId
                ORDER BY rep.CreatedAt DESC
                """,
                new { user!.UserId })).ToList();

            return Results.Ok(new { items = reports });
        });

        // Two-way Landlord <-> Customer billing & lease sync matched by registered phone / ZaloPhone
        group.MapGet("/tenancy", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var phones = await db.QuerySingleOrDefaultAsync<(string Phone, string? ZaloPhone)?>(
                "SELECT Phone, ZaloPhone FROM dbo.Users WHERE UserId = @UserId",
                new { user!.UserId });

            if (phones is null)
            {
                return Results.Ok(new { leases = Array.Empty<CustomerTenancyLeaseDto>(), bills = Array.Empty<MonthlyBillDto>() });
            }

            var phoneList = new[] { phones.Value.Phone, phones.Value.ZaloPhone }
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .Select(s => s!.Trim())
                .Distinct()
                .ToArray();

            var leases = (await db.QueryAsync<CustomerTenancyLeaseDto>("""
                SELECT
                    rt.TenantLeaseId, rt.RoomId, r.RoomCode, r.Title AS RoomTitle, r.Address, w.Name AS WardName,
                    r.MonthlyPrice, r.ElectricityPrice, r.WaterPrice, r.WaterBillingType,
                    rt.MoveInDate, rt.LeaseEndDate, rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex,
                    owner.FullName AS LandlordName,
                    COALESCE(NULLIF(r.ZaloPhone, N''), owner.ZaloPhone, owner.Phone) AS LandlordZalo,
                    owner.BankBin, owner.BankAccountNo, owner.BankAccountName
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                INNER JOIN dbo.Wards w ON w.WardId = r.WardId
                INNER JOIN dbo.Users owner ON owner.UserId = r.OwnerUserId
                WHERE rt.IsActive = 1 AND rt.TenantPhone IN @Phones
                ORDER BY rt.UpdatedAt DESC
                """,
                new { Phones = phoneList })).ToList();

            var bills = (await db.QueryAsync<MonthlyBillDto>("""
                SELECT TOP 36
                    mb.BillId, mb.RoomId, r.RoomCode, mb.BillingMonth,
                    mb.TenantName, mb.TenantPhone, mb.BaseRent,
                    mb.OldElec, mb.NewElec, mb.ElecAmount,
                    mb.OldWater, mb.NewWater, mb.WaterAmount,
                    mb.FixedFees, mb.ExtraFee, mb.TotalAmount,
                    mb.IsPaid, mb.PaidAt, mb.Note, mb.CreatedAt
                FROM dbo.MonthlyBills mb
                INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId
                WHERE mb.TenantPhone IN @Phones
                ORDER BY mb.BillingMonth DESC, mb.BillId DESC
                """,
                new { Phones = phoneList })).ToList();

            return Results.Ok(new { leases, bills });
        });
    }
}
