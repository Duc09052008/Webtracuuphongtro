using System.Data;
using Dapper;
using NexusServer.Auth;
using NexusServer.Data;

namespace NexusServer.Endpoints;

public static class LandlordEndpoints
{
    public static void MapLandlordEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/landlord");
        var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");

        group.MapGet("/rooms", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            var rooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " WHERE r.OwnerUserId = @OwnerId ORDER BY r.RoomCode ASC",
                new { OwnerId = user!.UserId })).ToList();

            await RoomQueries.HydrateRoomsAsync(db, rooms, user.UserId);
            var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, user.UserId);

            var recentInquiries = (await db.QueryAsync<LandlordInquiryRowDto>("""
                SELECT TOP 100
                    zi.InquiryId, zi.RoomId, r.RoomCode, r.Status AS RoomStatus,
                    zi.CustomerName, zi.CustomerPhone,
                    zi.EstimatedMonthlyTotal, zi.Channel, zi.LeadStatus, zi.AppointmentNote, zi.CreatedAt
                FROM dbo.ZaloInquiries zi
                INNER JOIN dbo.Rooms r ON r.RoomId = zi.RoomId
                WHERE r.OwnerUserId = @OwnerId
                ORDER BY zi.CreatedAt DESC
                """,
                new { OwnerId = user.UserId })).ToList();

            var tenants = (await db.QueryAsync<RoomTenantDto>("""
                SELECT
                    rt.TenantLeaseId, rt.RoomId, r.RoomCode,
                    rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.LeaseEndDate,
                    rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex,
                    rt.IsActive, rt.CheckedOutAt, rt.UpdatedAt
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE r.OwnerUserId = @OwnerId AND rt.IsActive = 1
                ORDER BY r.RoomCode ASC
                """,
                new { OwnerId = user.UserId })).ToList();

            var pastTenants = (await db.QueryAsync<RoomTenantDto>("""
                SELECT TOP 20
                    rt.TenantLeaseId, rt.RoomId, r.RoomCode,
                    rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.LeaseEndDate,
                    rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex,
                    rt.IsActive, rt.CheckedOutAt, rt.UpdatedAt
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE r.OwnerUserId = @OwnerId AND rt.IsActive = 0
                ORDER BY rt.CheckedOutAt DESC, rt.UpdatedAt DESC
                """,
                new { OwnerId = user.UserId })).ToList();

            var recentBills = (await db.QueryAsync<MonthlyBillDto>("""
                SELECT TOP 60
                    mb.BillId, mb.RoomId, r.RoomCode, mb.BillingMonth,
                    mb.TenantName, mb.TenantPhone, mb.BaseRent,
                    mb.OldElec, mb.NewElec, mb.ElecAmount,
                    mb.OldWater, mb.NewWater, mb.WaterAmount,
                    mb.FixedFees, mb.ExtraFee, mb.TotalAmount,
                    mb.IsPaid, mb.PaidAt, mb.Note, mb.CreatedAt
                FROM dbo.MonthlyBills mb
                INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId
                WHERE r.OwnerUserId = @OwnerId
                ORDER BY mb.CreatedAt DESC, mb.BillId DESC
                """,
                new { OwnerId = user.UserId })).ToList();

            var billingTotals = await db.QuerySingleAsync<BillingTotalsDto>("""
                SELECT
                    ISNULL(SUM(CASE WHEN mb.IsPaid = 1 THEN mb.TotalAmount ELSE 0 END), 0) AS TotalCollected,
                    ISNULL(SUM(CASE WHEN mb.IsPaid = 0 THEN mb.TotalAmount ELSE 0 END), 0) AS TotalPending,
                    ISNULL(SUM(CASE WHEN mb.IsPaid = 1 THEN 1 ELSE 0 END), 0) AS PaidCount,
                    ISNULL(SUM(CASE WHEN mb.IsPaid = 0 THEN 1 ELSE 0 END), 0) AS UnpaidCount,
                    COUNT(*) AS TotalBillsCount
                FROM dbo.MonthlyBills mb
                INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId
                WHERE r.OwnerUserId = @OwnerId
                """,
                new { OwnerId = user.UserId });

            var openReports = (await db.QueryAsync<LandlordOpenReportDto>("""
                SELECT
                    rep.ReportId, rep.RoomId, r.RoomCode, r.Title AS RoomTitle,
                    rep.Reason, rep.Details, rep.CreatedAt
                FROM dbo.RoomReports rep
                INNER JOIN dbo.Rooms r ON r.RoomId = rep.RoomId
                WHERE r.OwnerUserId = @OwnerId AND rep.ReportStatus = N'OPEN'
                ORDER BY rep.CreatedAt DESC
                """,
                new { OwnerId = user.UserId })).ToList();

            var rejectionNotes = new Dictionary<int, string>();
            foreach (var r in rooms.Where(x => x.ApprovalStatus == "REJECTED" && !string.IsNullOrWhiteSpace(x.RejectionReason)))
            {
                rejectionNotes[r.RoomId] = r.RejectionReason!;
            }

            // Fallback to status logs for legacy rejected rooms created before RejectionReason column
            var missingRejIds = rooms
                .Where(x => x.ApprovalStatus == "REJECTED" && !rejectionNotes.ContainsKey(x.RoomId))
                .Select(x => x.RoomId)
                .ToArray();
            if (missingRejIds.Length > 0)
            {
                var rejectionRows = (await db.QueryAsync<LandlordRoomRejectionDto>("""
                    SELECT l.RoomId, l.Note, l.ChangedAt
                    FROM dbo.StatusChangeLogs l
                    WHERE l.RoomId IN @Ids
                      AND (l.Note LIKE N'%REJECTED%' OR l.Note LIKE N'%ẩn tin%')
                    ORDER BY l.ChangedAt DESC
                    """,
                    new { Ids = missingRejIds })).ToList();
                foreach (var g in rejectionRows.GroupBy(x => x.RoomId))
                {
                    if (!string.IsNullOrWhiteSpace(g.First().Note))
                        rejectionNotes[g.Key] = g.First().Note!;
                }
            }

            var allCodes = await db.QueryAsync<string>("SELECT RoomCode FROM dbo.Rooms");
            var maxCodeNum = 137;
            foreach (var code in allCodes)
            {
                var m = System.Text.RegularExpressions.Regex.Match(code ?? string.Empty, @"(\d+)");
                if (m.Success && int.TryParse(m.Groups[1].Value, out var num) && num > maxCodeNum && num < 900)
                {
                    maxCodeNum = num;
                }
            }
            var nextSuggestedRoomCode = $"#P{maxCodeNum + 1}";

            var penaltyCount = await db.QuerySingleAsync<int>(
                "SELECT PenaltyCount FROM dbo.Users WHERE UserId = @OwnerId",
                new { OwnerId = user.UserId });

            var verifiedMatchCount = rooms.Sum(r => r.VerifiedMatchCount);
            var openReportCount = rooms.Sum(r => r.OpenReportCount);
            var trustScore = RoomQueries.ComputeTrustScore(verifiedMatchCount, penaltyCount, openReportCount);

            return Results.Ok(new
            {
                items = rooms,
                summary,
                recentInquiries,
                tenants,
                pastTenants,
                recentBills,
                billingTotals,
                openReports,
                rejectionNotes,
                nextSuggestedRoomCode,
                trustStats = new
                {
                    trustScore,
                    verifiedMatchCount,
                    openReportCount,
                    penaltyCount
                }
            });
        });

        group.MapPatch("/rooms/{roomId:int}/status", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpdateStatusRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;
            return await RoomMutations.ToggleStatusAsync(db, user!.UserId, "LANDLORD", roomId, req);
        });

        group.MapPost("/rooms", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            UpsertRoomRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;
            return await RoomMutations.CreateRoomAsync(db, user!.UserId, "LANDLORD", req, webRoot);
        });

        group.MapPut("/rooms/{roomId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpsertRoomRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;
            return await RoomMutations.UpdateRoomAsync(db, user!.UserId, "LANDLORD", roomId, req, webRoot);
        });

        group.MapDelete("/rooms/{roomId:int}", async (HttpContext ctx, IDbConnection db, SecurityService security, int roomId) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;
            return await RoomMutations.DeleteRoomAsync(db, user!.UserId, "LANDLORD", roomId);
        });

        // Update Zalo inquiry lead status: DEPOSITED auto-books; undoing DEPOSITED auto-reopens when safe
        group.MapPatch("/inquiries/{inquiryId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int inquiryId,
            UpdateInquiryLeadRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            var leadStatus = (req.LeadStatus ?? string.Empty).Trim().ToUpperInvariant();
            if (leadStatus != "NEW" && leadStatus != "SCHEDULED" && leadStatus != "DEPOSITED" && leadStatus != "CANCELLED")
            {
                return Results.BadRequest(new { message = "Trạng thái lịch hẹn không hợp lệ." });
            }

            var info = await db.QuerySingleOrDefaultAsync<(int InquiryId, int RoomId, int OwnerUserId, string RoomCode, string RoomStatus, string PrevLeadStatus)?>(
                """
                SELECT zi.InquiryId, zi.RoomId, r.OwnerUserId, r.RoomCode, r.Status AS RoomStatus, zi.LeadStatus AS PrevLeadStatus
                FROM dbo.ZaloInquiries zi
                INNER JOIN dbo.Rooms r ON r.RoomId = zi.RoomId
                WHERE zi.InquiryId = @InquiryId
                """,
                new { InquiryId = inquiryId });

            if (info is null) return Results.NotFound(new { message = "Không tìm thấy yêu cầu tư vấn." });
            if (info.Value.OwnerUserId != user!.UserId)
            {
                return Results.Json(new { message = "Bạn không có quyền cập nhật lịch hẹn của phòng khác." }, statusCode: 403);
            }

            await db.ExecuteAsync("""
                UPDATE dbo.ZaloInquiries
                SET LeadStatus = @LeadStatus,
                    AppointmentNote = COALESCE(@Note, AppointmentNote)
                WHERE InquiryId = @InquiryId
                """,
                new { LeadStatus = leadStatus, Note = string.IsNullOrWhiteSpace(req.AppointmentNote) ? null : req.AppointmentNote.Trim(), InquiryId = inquiryId });

            var autoBooked = false;
            var autoReopened = false;
            if (leadStatus == "DEPOSITED" && info.Value.RoomStatus != "BOOKED")
            {
                await db.ExecuteAsync(
                    "UPDATE dbo.Rooms SET Status = N'BOOKED', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                    new { info.Value.RoomId });
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, N'BOOKED', N'Tự động chuyển Đã nhận cọc từ lịch hẹn Zalo')",
                    new { info.Value.RoomId, ActorId = user.UserId, OldStatus = info.Value.RoomStatus });
                autoBooked = true;
            }
            else if (info.Value.PrevLeadStatus == "DEPOSITED" && leadStatus != "DEPOSITED" && info.Value.RoomStatus == "BOOKED")
            {
                var otherDeposits = await db.QuerySingleAsync<int>(
                    "SELECT COUNT(1) FROM dbo.ZaloInquiries WHERE RoomId = @RoomId AND InquiryId <> @InquiryId AND LeadStatus = N'DEPOSITED'",
                    new { info.Value.RoomId, InquiryId = inquiryId });
                var activeTenant = await db.QuerySingleAsync<int>(
                    "SELECT COUNT(1) FROM dbo.RoomTenants WHERE RoomId = @RoomId AND IsActive = 1",
                    new { info.Value.RoomId });

                if (otherDeposits == 0 && activeTenant == 0)
                {
                    await db.ExecuteAsync(
                        "UPDATE dbo.Rooms SET Status = N'AVAILABLE', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                        new { info.Value.RoomId });
                    await db.ExecuteAsync(
                        "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, N'BOOKED', N'AVAILABLE', N'Hoàn tác cọc lịch hẹn - tự mở lại Còn trống')",
                        new { info.Value.RoomId, ActorId = user.UserId });
                    autoReopened = true;
                }
            }

            return Results.Ok(new { inquiryId, leadStatus, autoBooked, autoReopened, roomCode = info.Value.RoomCode });
        });

        group.MapPost("/inquiries", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            LandlordCreateInquiryRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.CustomerName))
            {
                return Results.BadRequest(new { message = "Vui lòng nhập tên khách hàng." });
            }

            var cleanPhone = string.IsNullOrWhiteSpace(req.CustomerPhone) ? null : req.CustomerPhone.Trim();
            if (cleanPhone is not null && !RoomQueries.IsValidVnPhone(cleanPhone))
            {
                return Results.BadRequest(new { message = "SĐT khách hàng phải gồm đúng 10 chữ số bắt đầu bằng số 0." });
            }

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode, string Status, int MonthlyPrice)?>(
                "SELECT RoomId, OwnerUserId, RoomCode, Status, MonthlyPrice FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { req.RoomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (room.Value.OwnerUserId != user!.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            var leadStatus = (req.LeadStatus ?? "SCHEDULED").Trim().ToUpperInvariant();
            if (leadStatus != "NEW" && leadStatus != "SCHEDULED" && leadStatus != "DEPOSITED" && leadStatus != "CANCELLED")
            {
                leadStatus = "SCHEDULED";
            }

            // Auto-link to registered customer account if phone matches so it syncs to /da-luu
            int? matchedCustomerId = null;
            if (cleanPhone is not null)
            {
                matchedCustomerId = await db.QuerySingleOrDefaultAsync<int?>(
                    "SELECT TOP 1 UserId FROM dbo.Users WHERE (Phone = @Phone OR ZaloPhone = @Phone) AND UserId <> @OwnerId",
                    new { Phone = cleanPhone, OwnerId = user.UserId });
            }

            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.ZaloInquiries (RoomId, CustomerUserId, CustomerName, CustomerPhone, EstimatedMonthlyTotal, Channel, LeadStatus, AppointmentNote)
                OUTPUT INSERTED.InquiryId
                VALUES (@RoomId, @CustomerUserId, @CustomerName, @CustomerPhone, @EstimatedMonthlyTotal, N'DIRECT_LANDLORD', @LeadStatus, @AppointmentNote)
                """,
                new
                {
                    req.RoomId,
                    CustomerUserId = matchedCustomerId,
                    CustomerName = req.CustomerName.Trim(),
                    CustomerPhone = cleanPhone,
                    EstimatedMonthlyTotal = req.EstimatedMonthlyTotal ?? (room.Value.MonthlyPrice + 350000),
                    LeadStatus = leadStatus,
                    AppointmentNote = string.IsNullOrWhiteSpace(req.AppointmentNote) ? "Chủ trọ tự ghi nhận khách hẹn xem" : req.AppointmentNote.Trim()
                });

            var autoBooked = false;
            if (leadStatus == "DEPOSITED" && room.Value.Status != "BOOKED")
            {
                await db.ExecuteAsync("UPDATE dbo.Rooms SET Status = N'BOOKED', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId", new { req.RoomId });
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, N'BOOKED', N'Khách cọc trực tiếp - tự khóa phòng')",
                    new { req.RoomId, ActorId = user.UserId, OldStatus = room.Value.Status });
                autoBooked = true;
            }

            return Results.Created($"/api/landlord/inquiries/{newId}", new { inquiryId = newId, autoBooked, roomCode = room.Value.RoomCode });
        });

        // Upsert current active tenant & utility meter baselines for a room
        group.MapPut("/rooms/{roomId:int}/tenant", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpsertTenantRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.TenantName) || !RoomQueries.IsValidVnPhone(req.TenantPhone))
            {
                return Results.BadRequest(new { message = "Vui lòng nhập tên người thuê và SĐT đúng 10 chữ số bắt đầu bằng 0." });
            }

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode, string Status)?>(
                "SELECT RoomId, OwnerUserId, RoomCode, Status FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { RoomId = roomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (room.Value.OwnerUserId != user!.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            var moveIn = string.IsNullOrWhiteSpace(req.MoveInDate)
                ? DateTime.Now.ToString("yyyy-MM-dd")
                : req.MoveInDate.Trim();
            var leaseEnd = string.IsNullOrWhiteSpace(req.LeaseEndDate) ? null : req.LeaseEndDate.Trim();

            if (db.State != ConnectionState.Open) db.Open();
            using (var tx = db.BeginTransaction())
            {
                try
                {
                    var existingTenantId = await db.QuerySingleOrDefaultAsync<int?>(
                        "SELECT TenantLeaseId FROM dbo.RoomTenants WHERE RoomId = @RoomId AND IsActive = 1",
                        new { RoomId = roomId },
                        tx);

                    if (existingTenantId.HasValue)
                    {
                        await db.ExecuteAsync("""
                            UPDATE dbo.RoomTenants
                            SET TenantName = @TenantName,
                                TenantPhone = @TenantPhone,
                                MoveInDate = @MoveInDate,
                                LeaseEndDate = @LeaseEndDate,
                                DepositPaid = @DepositPaid,
                                LastElecIndex = @LastElecIndex,
                                LastWaterIndex = @LastWaterIndex,
                                UpdatedAt = SYSDATETIME()
                            WHERE TenantLeaseId = @TenantLeaseId
                            """,
                            new
                            {
                                TenantLeaseId = existingTenantId.Value,
                                TenantName = req.TenantName.Trim(),
                                TenantPhone = req.TenantPhone.Trim(),
                                MoveInDate = moveIn,
                                LeaseEndDate = leaseEnd,
                                DepositPaid = Math.Max(0, req.DepositPaid),
                                LastElecIndex = Math.Max(0, req.LastElecIndex),
                                LastWaterIndex = Math.Max(0, req.LastWaterIndex)
                            },
                            tx);
                    }
                    else
                    {
                        await db.ExecuteAsync("""
                            INSERT INTO dbo.RoomTenants (RoomId, TenantName, TenantPhone, MoveInDate, LeaseEndDate, DepositPaid, LastElecIndex, LastWaterIndex, IsActive)
                            VALUES (@RoomId, @TenantName, @TenantPhone, @MoveInDate, @LeaseEndDate, @DepositPaid, @LastElecIndex, @LastWaterIndex, 1)
                            """,
                            new
                            {
                                RoomId = roomId,
                                TenantName = req.TenantName.Trim(),
                                TenantPhone = req.TenantPhone.Trim(),
                                MoveInDate = moveIn,
                                LeaseEndDate = leaseEnd,
                                DepositPaid = Math.Max(0, req.DepositPaid),
                                LastElecIndex = Math.Max(0, req.LastElecIndex),
                                LastWaterIndex = Math.Max(0, req.LastWaterIndex)
                            },
                            tx);
                    }

                    if (room.Value.Status != "BOOKED")
                    {
                        await db.ExecuteAsync(
                            "UPDATE dbo.Rooms SET Status = N'BOOKED', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                            new { RoomId = roomId },
                            tx);
                        await db.ExecuteAsync(
                            "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, N'BOOKED', N'Gán khách đang thuê - tự khóa tìm kiếm')",
                            new { RoomId = roomId, ActorId = user.UserId, OldStatus = room.Value.Status },
                            tx);
                    }

                    tx.Commit();
                }
                catch
                {
                    tx.Rollback();
                    throw;
                }
            }

            var tenant = await db.QuerySingleAsync<RoomTenantDto>("""
                SELECT rt.TenantLeaseId, rt.RoomId, r.RoomCode, rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.LeaseEndDate,
                       rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex, rt.IsActive, rt.CheckedOutAt, rt.UpdatedAt
                FROM dbo.RoomTenants rt INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE rt.RoomId = @RoomId AND rt.IsActive = 1
                """, new { RoomId = roomId });

            return Results.Ok(new { tenant, autoBooked = room.Value.Status != "BOOKED" });
        });

        // Soft-checkout tenant (preserves lease history & guards unpaid bills unless force=true)
        group.MapDelete("/rooms/{roomId:int}/tenant", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            bool? force) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode, string Status)?>(
                "SELECT RoomId, OwnerUserId, RoomCode, Status FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { RoomId = roomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (room.Value.OwnerUserId != user!.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            var unpaidCount = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.MonthlyBills WHERE RoomId = @RoomId AND IsPaid = 0",
                new { RoomId = roomId });
            if (unpaidCount > 0 && force != true)
            {
                return Results.Conflict(new
                {
                    unpaidBillCount = unpaidCount,
                    message = $"Phòng {room.Value.RoomCode} vẫn còn {unpaidCount} phiếu thu chưa thanh toán. Xác nhận trả phòng bắt buộc nếu bạn đã tất toán ngoài hệ thống."
                });
            }

            if (db.State != ConnectionState.Open) db.Open();
            using (var tx = db.BeginTransaction())
            {
                try
                {
                    await db.ExecuteAsync("""
                        UPDATE dbo.RoomTenants
                        SET IsActive = 0, CheckedOutAt = SYSDATETIME(), UpdatedAt = SYSDATETIME()
                        WHERE RoomId = @RoomId AND IsActive = 1
                        """, new { RoomId = roomId }, tx);

                    if (room.Value.Status != "AVAILABLE")
                    {
                        await db.ExecuteAsync(
                            "UPDATE dbo.Rooms SET Status = N'AVAILABLE', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                            new { RoomId = roomId },
                            tx);
                        await db.ExecuteAsync(
                            "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, N'AVAILABLE', N'Khách trả phòng - tự mở lại Còn trống')",
                            new { RoomId = roomId, ActorId = user.UserId, OldStatus = room.Value.Status },
                            tx);
                    }

                    tx.Commit();
                }
                catch
                {
                    tx.Rollback();
                    throw;
                }
            }

            return Results.Ok(new { checkedOut = true, roomCode = room.Value.RoomCode, unpaidBillCount = unpaidCount });
        });

        // Generate monthly bill & advance utility meter indices (prevents duplicate bill per room/month)
        group.MapPost("/rooms/{roomId:int}/bills", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            CreateMonthlyBillRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            var room = await db.QuerySingleOrDefaultAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = roomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (room.OwnerUserId != user!.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            if (req.NewElec < req.OldElec)
            {
                return Results.BadRequest(new { message = "Chỉ số điện mới không được nhỏ hơn số điện tháng trước." });
            }
            if (room.WaterBillingType != "PER_PERSON" && req.NewWater < req.OldWater)
            {
                return Results.BadRequest(new { message = "Chỉ số nước mới không được nhỏ hơn số nước tháng trước." });
            }

            var billingMonth = string.IsNullOrWhiteSpace(req.BillingMonth) ? DateTime.Now.ToString("yyyy-MM") : req.BillingMonth.Trim();
            var dupBill = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.MonthlyBills WHERE RoomId = @RoomId AND BillingMonth = @Month",
                new { RoomId = roomId, Month = billingMonth });
            if (dupBill > 0)
            {
                return Results.Conflict(new { message = $"Phòng {room.RoomCode} đã lập phiếu thu cho tháng {billingMonth} rồi." });
            }

            var tenant = await db.QuerySingleOrDefaultAsync<RoomTenantDto>("""
                SELECT rt.TenantLeaseId, rt.RoomId, r.RoomCode, rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.LeaseEndDate,
                       rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex, rt.IsActive, rt.CheckedOutAt, rt.UpdatedAt
                FROM dbo.RoomTenants rt INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE rt.RoomId = @RoomId AND rt.IsActive = 1
                """, new { RoomId = roomId });

            var elecUnits = Math.Max(0, req.NewElec - req.OldElec);
            var waterUnits = room.WaterBillingType == "PER_PERSON"
                ? Math.Max(1, req.NewWater)
                : Math.Max(0, req.NewWater - req.OldWater);

            var elecAmount = elecUnits * room.ElectricityPrice;
            var waterAmount = waterUnits * room.WaterPrice;
            var fixedFees = room.ShowDetailedFees ? (room.WifiFee + room.GarbageFee + room.ParkingFee) : 0;
            var extraFee = Math.Max(0, req.ExtraFee);
            var totalAmount = room.MonthlyPrice + elecAmount + waterAmount + fixedFees + extraFee;
            var tenantName = tenant?.TenantName ?? "Khách đang thuê";
            var tenantPhone = tenant?.TenantPhone;

            int billId;
            if (db.State != ConnectionState.Open) db.Open();
            using (var tx = db.BeginTransaction())
            {
                try
                {
                    billId = await db.QuerySingleAsync<int>("""
                        INSERT INTO dbo.MonthlyBills
                        (RoomId, BillingMonth, TenantName, TenantPhone, BaseRent, OldElec, NewElec, ElecAmount, OldWater, NewWater, WaterAmount, FixedFees, ExtraFee, TotalAmount, IsPaid, PaidAt, Note)
                        OUTPUT INSERTED.BillId
                        VALUES
                        (@RoomId, @BillingMonth, @TenantName, @TenantPhone, @BaseRent, @OldElec, @NewElec, @ElecAmount, @OldWater, @NewWater, @WaterAmount, @FixedFees, @ExtraFee, @TotalAmount, @IsPaid, CASE WHEN @IsPaid = 1 THEN SYSDATETIME() ELSE NULL END, @Note)
                        """,
                        new
                        {
                            RoomId = roomId,
                            BillingMonth = billingMonth,
                            TenantName = tenantName,
                            TenantPhone = tenantPhone,
                            BaseRent = room.MonthlyPrice,
                            OldElec = req.OldElec,
                            NewElec = req.NewElec,
                            ElecAmount = elecAmount,
                            OldWater = req.OldWater,
                            NewWater = req.NewWater,
                            WaterAmount = waterAmount,
                            FixedFees = fixedFees,
                            ExtraFee = extraFee,
                            TotalAmount = totalAmount,
                            IsPaid = req.IsPaid,
                            Note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim()
                        },
                        tx);

                    if (tenant is not null)
                    {
                        await db.ExecuteAsync("""
                            UPDATE dbo.RoomTenants
                            SET LastElecIndex = @NewElec,
                                LastWaterIndex = CASE WHEN @WaterType = N'PER_PERSON' THEN LastWaterIndex ELSE @NewWater END,
                                UpdatedAt = SYSDATETIME()
                            WHERE TenantLeaseId = @TenantLeaseId
                            """,
                            new { NewElec = req.NewElec, NewWater = req.NewWater, WaterType = room.WaterBillingType, tenant.TenantLeaseId },
                            tx);
                    }

                    tx.Commit();
                }
                catch
                {
                    tx.Rollback();
                    throw;
                }
            }

            var bill = await db.QuerySingleAsync<MonthlyBillDto>("""
                SELECT mb.BillId, mb.RoomId, r.RoomCode, mb.BillingMonth, mb.TenantName, mb.TenantPhone, mb.BaseRent,
                       mb.OldElec, mb.NewElec, mb.ElecAmount, mb.OldWater, mb.NewWater, mb.WaterAmount,
                       mb.FixedFees, mb.ExtraFee, mb.TotalAmount, mb.IsPaid, mb.PaidAt, mb.Note, mb.CreatedAt
                FROM dbo.MonthlyBills mb INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId
                WHERE mb.BillId = @BillId
                """, new { BillId = billId });

            return Results.Created($"/api/landlord/bills/{billId}", new { bill });
        });

        // Toggle monthly bill paid status
        group.MapPatch("/bills/{billId:int}/paid", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int billId,
            ToggleBillPaidRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "LANDLORD");
            if (err is not null) return err;

            var info = await db.QuerySingleOrDefaultAsync<(int BillId, int OwnerUserId)?>(
                "SELECT mb.BillId, r.OwnerUserId FROM dbo.MonthlyBills mb INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId WHERE mb.BillId = @BillId",
                new { BillId = billId });
            if (info is null) return Results.NotFound(new { message = "Không tìm thấy phiếu thu tiền." });
            if (info.Value.OwnerUserId != user!.UserId)
            {
                return Results.Json(new { message = "Bạn không có quyền thao tác phiếu của chủ trọ khác." }, statusCode: 403);
            }

            await db.ExecuteAsync("""
                UPDATE dbo.MonthlyBills
                SET IsPaid = @IsPaid,
                    PaidAt = CASE WHEN @IsPaid = 1 THEN SYSDATETIME() ELSE NULL END
                WHERE BillId = @BillId
                """, new { req.IsPaid, BillId = billId });

            return Results.Ok(new { billId, isPaid = req.IsPaid });
        });
    }
}
