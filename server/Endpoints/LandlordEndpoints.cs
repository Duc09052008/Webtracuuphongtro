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

        group.MapGet("/rooms", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var rooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " WHERE r.OwnerUserId = @OwnerId ORDER BY r.RoomCode ASC",
                new { OwnerId = user!.UserId })).ToList();

            await RoomQueries.HydrateRoomsAsync(db, rooms, user.UserId);
            var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, user.UserId);

            var recentInquiries = (await db.QueryAsync("""
                SELECT TOP 20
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
                    rt.TenantName, rt.TenantPhone, rt.MoveInDate,
                    rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex, rt.UpdatedAt
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE r.OwnerUserId = @OwnerId
                ORDER BY r.RoomCode ASC
                """,
                new { OwnerId = user.UserId })).ToList();

            var recentBills = (await db.QueryAsync<MonthlyBillDto>("""
                SELECT TOP 40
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

            var penaltyCount = await db.QuerySingleAsync<int>(
                "SELECT PenaltyCount FROM dbo.Users WHERE UserId = @OwnerId",
                new { OwnerId = user.UserId });

            var verifiedMatchCount = rooms.Sum(r => r.VerifiedMatchCount);
            var openReportCount = rooms.Sum(r => r.OpenReportCount);
            var trustScore = Math.Clamp(92 + verifiedMatchCount * 2 - penaltyCount * 15 - openReportCount * 6, 20, 100);

            return Results.Ok(new
            {
                items = rooms,
                summary,
                recentInquiries,
                tenants,
                recentBills,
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
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var newStatus = (req.Status ?? string.Empty).Trim().ToUpperInvariant();
            if (newStatus != "AVAILABLE" && newStatus != "BOOKED")
            {
                return Results.BadRequest(new { message = "Trạng thái phải là AVAILABLE hoặc BOOKED." });
            }

            var current = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string Status)?>(
                "SELECT RoomId, OwnerUserId, Status FROM dbo.Rooms WHERE RoomId = @RoomId", new { RoomId = roomId });

            if (current is null)
            {
                return Results.NotFound(new { message = "Không tìm thấy phòng để cập nhật." });
            }

            if (user!.Role != "ADMIN" && current.Value.OwnerUserId != user.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này nên không có quyền thay đổi." }, statusCode: 403);
            }

            await db.ExecuteAsync(
                "UPDATE dbo.Rooms SET Status = @NewStatus, UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                new { NewStatus = newStatus, RoomId = roomId });

            await db.ExecuteAsync("""
                INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note)
                VALUES (@RoomId, @ActorUserId, @OldStatus, @NewStatus, @Note)
                """,
                new
                {
                    RoomId = roomId,
                    ActorUserId = user.UserId,
                    OldStatus = current.Value.Status,
                    NewStatus = newStatus,
                    Note = req.Note ?? (newStatus == "AVAILABLE" ? "Chủ trọ bật Còn trống (1 chạm)" : "Chủ trọ đánh dấu Đã nhận cọc (1 chạm)")
                });

            var updated = await db.QuerySingleAsync<RoomDto>(RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = roomId });
            await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { updated }, user.UserId);
            var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, current.Value.OwnerUserId);

            return Results.Ok(new { room = updated, summary });
        });

        group.MapPost("/rooms", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            UpsertRoomRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var validationError = RoomQueries.ValidateRoomPayload(req);
            if (validationError is not null)
            {
                return Results.BadRequest(new { message = validationError });
            }

            var code = RoomQueries.NormalizeRoomCode(req.RoomCode);
            var exists = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Rooms WHERE UPPER(RoomCode) = @Code", new { Code = code });
            if (exists > 0)
            {
                return Results.Conflict(new { message = $"Mã phòng {code} đã tồn tại trong hệ thống." });
            }

            var targetOwnerId = user!.UserId;
            if (user.Role == "ADMIN" && req.OwnerUserId.HasValue && req.OwnerUserId.Value > 0)
            {
                var ownerExists = await db.QuerySingleOrDefaultAsync<int?>(
                    "SELECT UserId FROM dbo.Users WHERE UserId = @Id", new { Id = req.OwnerUserId.Value });
                if (ownerExists.HasValue) targetOwnerId = ownerExists.Value;
            }

            var ownerInfo = await db.QuerySingleAsync<(string FullName, string? ZaloPhone, bool IsVerified)>(
                "SELECT FullName, ZaloPhone, IsVerified FROM dbo.Users WHERE UserId = @UserId",
                new { UserId = targetOwnerId });

            var status = req.Status?.Trim().ToUpperInvariant() == "BOOKED" ? "BOOKED" : "AVAILABLE";
            var waterType = req.WaterBillingType?.Trim().ToUpperInvariant() == "PER_PERSON" ? "PER_PERSON" : "PER_CUBIC";
            // Verified landlords/admins get auto-approved; newly registered unverified landlords go PENDING for Admin check
            var approvalStatus = (user.Role == "ADMIN" || ownerInfo.IsVerified) ? "APPROVED" : "PENDING";

            var wardName = await db.QuerySingleOrDefaultAsync<string>("SELECT Name FROM dbo.Wards WHERE WardId = @WardId", new { req.WardId }) ?? "Đồng Nai";
            var address = string.IsNullOrWhiteSpace(req.Address) ? $"Khu vực {wardName}, Đồng Nai" : req.Address.Trim();

            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.Rooms
                (RoomCode, OwnerUserId, Title, Address, WardId, PrimaryLandmarkId, DistanceMeters, SecondaryDistanceText,
                 MonthlyPrice, ElectricityPrice, WaterPrice, WaterBillingType, WifiFee, GarbageFee, ParkingFee, ShowDetailedFees, DepositAmount, NoticeDays,
                 AreaSqm, Status, ApprovalStatus, Description, ZaloPhone, ContactName, UpdatedAt, CreatedAt)
                OUTPUT INSERTED.RoomId
                VALUES
                (@RoomCode, @OwnerUserId, @Title, @Address, @WardId, @PrimaryLandmarkId, @DistanceMeters, @SecondaryDistanceText,
                 @MonthlyPrice, @ElectricityPrice, @WaterPrice, @WaterBillingType, @WifiFee, @GarbageFee, @ParkingFee, @ShowDetailedFees, @DepositAmount, @NoticeDays,
                 @AreaSqm, @Status, @ApprovalStatus, @Description, @ZaloPhone, @ContactName, SYSDATETIME(), SYSDATETIME())
                """,
                new
                {
                    RoomCode = code,
                    OwnerUserId = targetOwnerId,
                    Title = req.Title.Trim(),
                    Address = address,
                    req.WardId,
                    req.PrimaryLandmarkId,
                    DistanceMeters = Math.Max(50, req.DistanceMeters),
                    req.SecondaryDistanceText,
                    MonthlyPrice = Math.Max(500000, req.MonthlyPrice),
                    ElectricityPrice = Math.Max(0, req.ElectricityPrice),
                    WaterPrice = Math.Max(0, req.WaterPrice),
                    WaterBillingType = waterType,
                    WifiFee = Math.Max(0, req.WifiFee),
                    GarbageFee = Math.Max(0, req.GarbageFee),
                    ParkingFee = Math.Max(0, req.ParkingFee),
                    req.ShowDetailedFees,
                    DepositAmount = Math.Max(0, req.DepositAmount),
                    NoticeDays = Math.Max(0, req.NoticeDays),
                    AreaSqm = Math.Max(8m, req.AreaSqm),
                    Status = status,
                    ApprovalStatus = approvalStatus,
                    Description = string.IsNullOrWhiteSpace(req.Description)
                        ? $"Phòng trọ {code} sạch đẹp, an ninh tại {wardName}. Liên hệ trực tiếp qua Zalo để xem phòng thực tế."
                        : req.Description.Trim(),
                    ZaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? (ownerInfo.ZaloPhone ?? "0908112233") : req.ZaloPhone.Trim(),
                    ContactName = string.IsNullOrWhiteSpace(req.ContactName) ? ownerInfo.FullName : req.ContactName.Trim()
                });

            var setNum = ((newId - 1) % 12) + 1;
            var loftNum = ((newId - 1) % 3) + 1;
            var kitchenNum = ((newId - 1) % 2) + 1;
            var mainExt = setNum <= 2 ? ".png" : ".jpg";
            var loftExt = loftNum == 1 ? ".png" : ".jpg";
            var kitchenExt = kitchenNum == 1 ? ".png" : ".jpg";
            var wcImg = newId % 2 == 0 ? "/images/rooms/room-common-wc.png" : "/images/rooms/room-common-wc-2.jpg";

            var customImgs = (req.Images ?? new List<RoomImageInputDto>())
                .Where(i => !string.IsNullOrWhiteSpace(i.ImageUrl))
                .Take(12)
                .ToList();

            if (customImgs.Count > 0)
            {
                var hasPrimary = customImgs.Any(i => i.IsPrimary);
                for (int i = 0; i < customImgs.Count; i++)
                {
                    var url = customImgs[i].ImageUrl.Trim();
                    if (url.StartsWith("./images/")) url = url[1..];
                    await db.ExecuteAsync("""
                        INSERT INTO dbo.RoomImages (RoomId, ImageUrl, Caption, IsPrimary, SortOrder)
                        VALUES (@RoomId, @ImageUrl, @Caption, @IsPrimary, @SortOrder)
                        """,
                        new
                        {
                            RoomId = newId,
                            ImageUrl = url,
                            Caption = string.IsNullOrWhiteSpace(customImgs[i].Caption) ? $"Ảnh phòng {code} #{i + 1}" : customImgs[i].Caption!.Trim(),
                            IsPrimary = hasPrimary ? customImgs[i].IsPrimary : i == 0,
                            SortOrder = i + 1
                        });
                }
            }
            else
            {
                await db.ExecuteAsync("""
                    INSERT INTO dbo.RoomImages (RoomId, ImageUrl, Caption, IsPrimary, SortOrder) VALUES
                    (@RoomId, @Img1, N'Không gian chính phòng trọ thoáng sáng', 1, 1),
                    (@RoomId, @Img2, N'Khu vực gác lửng & bàn làm việc', 0, 2),
                    (@RoomId, @Img3, N'Kệ bếp nấu ăn sạch sẽ', 0, 3),
                    (@RoomId, @WcImg, N'Nhà vệ sinh khép kín sạch sẽ', 0, 4),
                    (@RoomId, N'/images/rooms/room-common-hall.png', N'Hành lang & khóa vân tay an ninh', 0, 5),
                    (@RoomId, N'/images/rooms/room-common-parking.png', N'Khu vực để xe có mái che & camera', 0, 6);
                    """,
                    new
                    {
                        RoomId = newId,
                        Img1 = $"/images/rooms/room-set-{setNum}-main{mainExt}",
                        Img2 = $"/images/rooms/room-set-{loftNum}-loft{loftExt}",
                        Img3 = $"/images/rooms/room-set-{kitchenNum}-kitchen{kitchenExt}",
                        WcImg = wcImg
                    });
            }

            foreach (var amId in (req.AmenityIds ?? new List<int>()).Distinct())
            {
                await db.ExecuteAsync(
                    "INSERT INTO dbo.RoomAmenities (RoomId, AmenityId) VALUES (@RoomId, @AmenityId)",
                    new { RoomId = newId, AmenityId = amId });
            }

            await db.ExecuteAsync(
                "INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters) VALUES (@RoomId, @LandmarkId, @DistanceMeters)",
                new { RoomId = newId, LandmarkId = req.PrimaryLandmarkId, DistanceMeters = Math.Max(50, req.DistanceMeters) });

            await db.ExecuteAsync(
                "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @Status, @Status, N'Thêm phòng mới')",
                new { RoomId = newId, ActorId = user.UserId, Status = status });

            var created = await db.QuerySingleAsync<RoomDto>(RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = newId });
            await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { created }, user.UserId);
            var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, targetOwnerId);

            return Results.Created($"/api/rooms/{newId}", new { room = created, summary });
        });

        group.MapPut("/rooms/{roomId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpsertRoomRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var existing = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string Status, int PrimaryLandmarkId)?>(
                "SELECT RoomId, OwnerUserId, Status, PrimaryLandmarkId FROM dbo.Rooms WHERE RoomId = @RoomId", new { RoomId = roomId });

            if (existing is null)
            {
                return Results.NotFound(new { message = "Không tìm thấy phòng cần chỉnh sửa." });
            }

            if (user!.Role != "ADMIN" && existing.Value.OwnerUserId != user.UserId)
            {
                return Results.Json(new { message = "Bạn không có quyền chỉnh sửa phòng của chủ trọ khác." }, statusCode: 403);
            }

            var validationError = RoomQueries.ValidateRoomPayload(req);
            if (validationError is not null)
            {
                return Results.BadRequest(new { message = validationError });
            }

            var code = RoomQueries.NormalizeRoomCode(req.RoomCode);
            var duplicate = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Rooms WHERE UPPER(RoomCode) = @Code AND RoomId <> @RoomId",
                new { Code = code, RoomId = roomId });
            if (duplicate > 0)
            {
                return Results.Conflict(new { message = $"Mã phòng {code} đã được sử dụng cho phòng khác." });
            }

            var newStatus = req.Status?.Trim().ToUpperInvariant() == "BOOKED" ? "BOOKED" : "AVAILABLE";
            var waterType = req.WaterBillingType?.Trim().ToUpperInvariant() == "PER_PERSON" ? "PER_PERSON" : "PER_CUBIC";
            var wardName = await db.QuerySingleOrDefaultAsync<string>("SELECT Name FROM dbo.Wards WHERE WardId = @WardId", new { req.WardId }) ?? "Đồng Nai";

            var targetOwnerId = existing.Value.OwnerUserId;
            if (user.Role == "ADMIN" && req.OwnerUserId.HasValue && req.OwnerUserId.Value > 0)
            {
                var ownerExists = await db.QuerySingleOrDefaultAsync<int?>(
                    "SELECT UserId FROM dbo.Users WHERE UserId = @Id", new { Id = req.OwnerUserId.Value });
                if (ownerExists.HasValue) targetOwnerId = ownerExists.Value;
            }

            await db.ExecuteAsync("""
                UPDATE dbo.Rooms
                SET RoomCode = @RoomCode,
                    OwnerUserId = @OwnerUserId,
                    Title = @Title,
                    Address = @Address,
                    WardId = @WardId,
                    PrimaryLandmarkId = @PrimaryLandmarkId,
                    DistanceMeters = @DistanceMeters,
                    SecondaryDistanceText = @SecondaryDistanceText,
                    MonthlyPrice = @MonthlyPrice,
                    ElectricityPrice = @ElectricityPrice,
                    WaterPrice = @WaterPrice,
                    WaterBillingType = @WaterBillingType,
                    WifiFee = @WifiFee,
                    GarbageFee = @GarbageFee,
                    ParkingFee = @ParkingFee,
                    ShowDetailedFees = @ShowDetailedFees,
                    DepositAmount = @DepositAmount,
                    NoticeDays = @NoticeDays,
                    AreaSqm = @AreaSqm,
                    Status = @Status,
                    Description = @Description,
                    ZaloPhone = @ZaloPhone,
                    ContactName = @ContactName,
                    UpdatedAt = SYSDATETIME()
                WHERE RoomId = @RoomId
                """,
                new
                {
                    RoomId = roomId,
                    RoomCode = code,
                    OwnerUserId = targetOwnerId,
                    Title = req.Title.Trim(),
                    Address = string.IsNullOrWhiteSpace(req.Address) ? $"Khu vực {wardName}, Đồng Nai" : req.Address.Trim(),
                    req.WardId,
                    req.PrimaryLandmarkId,
                    DistanceMeters = Math.Max(50, req.DistanceMeters),
                    req.SecondaryDistanceText,
                    MonthlyPrice = Math.Max(500000, req.MonthlyPrice),
                    ElectricityPrice = Math.Max(0, req.ElectricityPrice),
                    WaterPrice = Math.Max(0, req.WaterPrice),
                    WaterBillingType = waterType,
                    WifiFee = Math.Max(0, req.WifiFee),
                    GarbageFee = Math.Max(0, req.GarbageFee),
                    ParkingFee = Math.Max(0, req.ParkingFee),
                    req.ShowDetailedFees,
                    DepositAmount = Math.Max(0, req.DepositAmount),
                    NoticeDays = Math.Max(0, req.NoticeDays),
                    AreaSqm = Math.Max(8m, req.AreaSqm),
                    Status = newStatus,
                    Description = string.IsNullOrWhiteSpace(req.Description) ? $"Phòng trọ {code} tại {wardName}." : req.Description.Trim(),
                    ZaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? "0908112233" : req.ZaloPhone.Trim(),
                    ContactName = string.IsNullOrWhiteSpace(req.ContactName) ? "Quản lý Nexus" : req.ContactName.Trim()
                });

            if (req.Images is not null)
            {
                var customImgs = req.Images
                    .Where(i => !string.IsNullOrWhiteSpace(i.ImageUrl))
                    .Take(12)
                    .ToList();
                if (customImgs.Count > 0)
                {
                    await db.ExecuteAsync("DELETE FROM dbo.RoomImages WHERE RoomId = @RoomId", new { RoomId = roomId });
                    var hasPrimary = customImgs.Any(i => i.IsPrimary);
                    for (int i = 0; i < customImgs.Count; i++)
                    {
                        var url = customImgs[i].ImageUrl.Trim();
                        if (url.StartsWith("./images/")) url = url[1..];
                        await db.ExecuteAsync("""
                            INSERT INTO dbo.RoomImages (RoomId, ImageUrl, Caption, IsPrimary, SortOrder)
                            VALUES (@RoomId, @ImageUrl, @Caption, @IsPrimary, @SortOrder)
                            """,
                            new
                            {
                                RoomId = roomId,
                                ImageUrl = url,
                                Caption = string.IsNullOrWhiteSpace(customImgs[i].Caption) ? $"Ảnh phòng {code} #{i + 1}" : customImgs[i].Caption!.Trim(),
                                IsPrimary = hasPrimary ? customImgs[i].IsPrimary : i == 0,
                                SortOrder = i + 1
                            });
                    }
                }
            }

            if (req.AmenityIds is not null)
            {
                await db.ExecuteAsync("DELETE FROM dbo.RoomAmenities WHERE RoomId = @RoomId", new { RoomId = roomId });
                foreach (var amId in req.AmenityIds.Distinct())
                {
                    await db.ExecuteAsync(
                        "INSERT INTO dbo.RoomAmenities (RoomId, AmenityId) VALUES (@RoomId, @AmenityId)",
                        new { RoomId = roomId, AmenityId = amId });
                }
            }

            if (existing.Value.PrimaryLandmarkId != req.PrimaryLandmarkId)
            {
                await db.ExecuteAsync(
                    "DELETE FROM dbo.RoomLandmarks WHERE RoomId = @RoomId AND LandmarkId = @OldLmId",
                    new { RoomId = roomId, OldLmId = existing.Value.PrimaryLandmarkId });
            }
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.RoomLandmarks WHERE RoomId = @RoomId AND LandmarkId = @LmId)
                    UPDATE dbo.RoomLandmarks SET DistanceMeters = @Dist WHERE RoomId = @RoomId AND LandmarkId = @LmId
                ELSE
                    INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters) VALUES (@RoomId, @LmId, @Dist)
                """,
                new { RoomId = roomId, LmId = req.PrimaryLandmarkId, Dist = Math.Max(50, req.DistanceMeters) });

            if (existing.Value.Status != newStatus)
            {
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, @NewStatus, N'Cập nhật từ form chủ trọ')",
                    new { RoomId = roomId, ActorId = user.UserId, OldStatus = existing.Value.Status, NewStatus = newStatus });
            }

            var updated = await db.QuerySingleAsync<RoomDto>(RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = roomId });
            await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { updated }, user.UserId);
            var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, existing.Value.OwnerUserId);

            return Results.Ok(new { room = updated, summary });
        });

        group.MapDelete("/rooms/{roomId:int}", async (HttpContext ctx, IDbConnection db, SecurityService security, int roomId) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var existing = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId)?>(
                "SELECT RoomId, OwnerUserId FROM dbo.Rooms WHERE RoomId = @RoomId", new { RoomId = roomId });

            if (existing is null) return Results.NotFound(new { message = "Không tìm thấy phòng để xóa." });
            if (user!.Role != "ADMIN" && existing.Value.OwnerUserId != user.UserId)
            {
                return Results.Json(new { message = "Bạn không có quyền xóa phòng của chủ trọ khác." }, statusCode: 403);
            }

            await db.ExecuteAsync("DELETE FROM dbo.Rooms WHERE RoomId = @RoomId", new { RoomId = roomId });
            var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, existing.Value.OwnerUserId);
            return Results.Ok(new { deleted = true, summary });
        });

        // EPICS Idea #6: Update Zalo inquiry lead status; confirming DEPOSITED auto-books the room
        group.MapPatch("/inquiries/{inquiryId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int inquiryId,
            UpdateInquiryLeadRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var leadStatus = (req.LeadStatus ?? string.Empty).Trim().ToUpperInvariant();
            if (leadStatus != "NEW" && leadStatus != "SCHEDULED" && leadStatus != "DEPOSITED" && leadStatus != "CANCELLED")
            {
                return Results.BadRequest(new { message = "Trạng thái lịch hẹn không hợp lệ." });
            }

            var info = await db.QuerySingleOrDefaultAsync<(int InquiryId, int RoomId, int OwnerUserId, string RoomCode, string RoomStatus)?>(
                """
                SELECT zi.InquiryId, zi.RoomId, r.OwnerUserId, r.RoomCode, r.Status AS RoomStatus
                FROM dbo.ZaloInquiries zi
                INNER JOIN dbo.Rooms r ON r.RoomId = zi.RoomId
                WHERE zi.InquiryId = @InquiryId
                """,
                new { InquiryId = inquiryId });

            if (info is null) return Results.NotFound(new { message = "Không tìm thấy yêu cầu tư vấn." });
            if (user!.Role != "ADMIN" && info.Value.OwnerUserId != user.UserId)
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

            return Results.Ok(new { inquiryId, leadStatus, autoBooked, roomCode = info.Value.RoomCode });
        });

        group.MapPost("/inquiries", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            LandlordCreateInquiryRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.CustomerName))
            {
                return Results.BadRequest(new { message = "Vui lòng nhập tên khách hàng." });
            }

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode, string Status, int MonthlyPrice)?>(
                "SELECT RoomId, OwnerUserId, RoomCode, Status, MonthlyPrice FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { req.RoomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (user!.Role != "ADMIN" && room.Value.OwnerUserId != user.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            var leadStatus = (req.LeadStatus ?? "SCHEDULED").Trim().ToUpperInvariant();
            if (leadStatus != "NEW" && leadStatus != "SCHEDULED" && leadStatus != "DEPOSITED" && leadStatus != "CANCELLED")
            {
                leadStatus = "SCHEDULED";
            }

            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.ZaloInquiries (RoomId, CustomerUserId, CustomerName, CustomerPhone, EstimatedMonthlyTotal, Channel, LeadStatus, AppointmentNote)
                OUTPUT INSERTED.InquiryId
                VALUES (@RoomId, NULL, @CustomerName, @CustomerPhone, @EstimatedMonthlyTotal, N'DIRECT_LANDLORD', @LeadStatus, @AppointmentNote)
                """,
                new
                {
                    req.RoomId,
                    CustomerName = req.CustomerName.Trim(),
                    CustomerPhone = string.IsNullOrWhiteSpace(req.CustomerPhone) ? null : req.CustomerPhone.Trim(),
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

        // Upsert current tenant & utility meter baselines for a room
        group.MapPut("/rooms/{roomId:int}/tenant", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpsertTenantRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.TenantName) || !RoomQueries.IsValidVnPhone(req.TenantPhone))
            {
                return Results.BadRequest(new { message = "Vui lòng nhập tên người thuê và SĐT đúng 10 chữ số bắt đầu bằng 0." });
            }

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode, string Status)?>(
                "SELECT RoomId, OwnerUserId, RoomCode, Status FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { RoomId = roomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (user!.Role != "ADMIN" && room.Value.OwnerUserId != user.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            var moveIn = string.IsNullOrWhiteSpace(req.MoveInDate)
                ? DateTime.Now.ToString("yyyy-MM-dd")
                : req.MoveInDate.Trim();

            var existingTenantId = await db.QuerySingleOrDefaultAsync<int?>(
                "SELECT TenantLeaseId FROM dbo.RoomTenants WHERE RoomId = @RoomId", new { RoomId = roomId });

            if (existingTenantId.HasValue)
            {
                await db.ExecuteAsync("""
                    UPDATE dbo.RoomTenants
                    SET TenantName = @TenantName,
                        TenantPhone = @TenantPhone,
                        MoveInDate = @MoveInDate,
                        DepositPaid = @DepositPaid,
                        LastElecIndex = @LastElecIndex,
                        LastWaterIndex = @LastWaterIndex,
                        UpdatedAt = SYSDATETIME()
                    WHERE RoomId = @RoomId
                    """,
                    new
                    {
                        RoomId = roomId,
                        TenantName = req.TenantName.Trim(),
                        TenantPhone = req.TenantPhone.Trim(),
                        MoveInDate = moveIn,
                        DepositPaid = Math.Max(0, req.DepositPaid),
                        LastElecIndex = Math.Max(0, req.LastElecIndex),
                        LastWaterIndex = Math.Max(0, req.LastWaterIndex)
                    });
            }
            else
            {
                await db.ExecuteAsync("""
                    INSERT INTO dbo.RoomTenants (RoomId, TenantName, TenantPhone, MoveInDate, DepositPaid, LastElecIndex, LastWaterIndex)
                    VALUES (@RoomId, @TenantName, @TenantPhone, @MoveInDate, @DepositPaid, @LastElecIndex, @LastWaterIndex)
                    """,
                    new
                    {
                        RoomId = roomId,
                        TenantName = req.TenantName.Trim(),
                        TenantPhone = req.TenantPhone.Trim(),
                        MoveInDate = moveIn,
                        DepositPaid = Math.Max(0, req.DepositPaid),
                        LastElecIndex = Math.Max(0, req.LastElecIndex),
                        LastWaterIndex = Math.Max(0, req.LastWaterIndex)
                    });
            }

            if (room.Value.Status != "BOOKED")
            {
                await db.ExecuteAsync("UPDATE dbo.Rooms SET Status = N'BOOKED', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId", new { RoomId = roomId });
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, N'BOOKED', N'Gán khách đang thuê - tự khóa tìm kiếm')",
                    new { RoomId = roomId, ActorId = user.UserId, OldStatus = room.Value.Status });
            }

            var tenant = await db.QuerySingleAsync<RoomTenantDto>("""
                SELECT rt.TenantLeaseId, rt.RoomId, r.RoomCode, rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex, rt.UpdatedAt
                FROM dbo.RoomTenants rt INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE rt.RoomId = @RoomId
                """, new { RoomId = roomId });

            return Results.Ok(new { tenant, autoBooked = room.Value.Status != "BOOKED" });
        });

        // Checkout tenant & automatically reopen room to AVAILABLE
        group.MapDelete("/rooms/{roomId:int}/tenant", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode, string Status)?>(
                "SELECT RoomId, OwnerUserId, RoomCode, Status FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { RoomId = roomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (user!.Role != "ADMIN" && room.Value.OwnerUserId != user.UserId)
            {
                return Results.Json(new { message = "Bạn không sở hữu phòng này." }, statusCode: 403);
            }

            await db.ExecuteAsync("DELETE FROM dbo.RoomTenants WHERE RoomId = @RoomId", new { RoomId = roomId });
            if (room.Value.Status != "AVAILABLE")
            {
                await db.ExecuteAsync("UPDATE dbo.Rooms SET Status = N'AVAILABLE', UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId", new { RoomId = roomId });
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, N'AVAILABLE', N'Khách trả phòng - tự mở lại Còn trống')",
                    new { RoomId = roomId, ActorId = user.UserId, OldStatus = room.Value.Status });
            }

            return Results.Ok(new { checkedOut = true, roomCode = room.Value.RoomCode });
        });

        // Generate monthly bill & advance utility meter indices
        group.MapPost("/rooms/{roomId:int}/bills", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            CreateMonthlyBillRequest req) =>
        {
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var room = await db.QuerySingleOrDefaultAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = roomId });
            if (room is null) return Results.NotFound(new { message = "Không tìm thấy phòng." });
            if (user!.Role != "ADMIN" && room.OwnerUserId != user.UserId)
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

            var tenant = await db.QuerySingleOrDefaultAsync<RoomTenantDto>("""
                SELECT rt.TenantLeaseId, rt.RoomId, r.RoomCode, rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.DepositPaid, rt.LastElecIndex, rt.LastWaterIndex, rt.UpdatedAt
                FROM dbo.RoomTenants rt INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                WHERE rt.RoomId = @RoomId
                """, new { RoomId = roomId });

            var elecUnits = Math.Max(0, req.NewElec - req.OldElec);
            var waterUnits = room.WaterBillingType == "PER_PERSON"
                ? Math.Max(1, req.NewWater)
                : Math.Max(0, req.NewWater - req.OldWater);

            var elecAmount = elecUnits * room.ElectricityPrice;
            var waterAmount = waterUnits * room.WaterPrice;
            var fixedFees = room.WifiFee + room.GarbageFee + room.ParkingFee;
            var extraFee = Math.Max(0, req.ExtraFee);
            var totalAmount = room.MonthlyPrice + elecAmount + waterAmount + fixedFees + extraFee;
            var billingMonth = string.IsNullOrWhiteSpace(req.BillingMonth) ? DateTime.Now.ToString("yyyy-MM") : req.BillingMonth.Trim();
            var tenantName = tenant?.TenantName ?? "Khách đang thuê";
            var tenantPhone = tenant?.TenantPhone;

            var billId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.MonthlyBills
                (RoomId, BillingMonth, TenantName, TenantPhone, BaseRent, OldElec, NewElec, ElecAmount, OldWater, NewWater, WaterAmount, FixedFees, ExtraFee, TotalAmount, IsPaid, PaidAt, Note)
                OUTPUT INSERTED.BillId
                VALUES
                (@RoomId, @BillingMonth, @TenantName, @TenantPhone, @BaseRent, @OldElec, @NewElec, @ElecAmount, @OldWater, @NewWater, @WaterAmount, @FixedFees, @ExtraFee, @TotalAmount, @IsPaid, @PaidAt, @Note)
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
                    PaidAt = req.IsPaid ? DateTime.UtcNow : (DateTime?)null,
                    Note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim()
                });

            if (tenant is not null)
            {
                await db.ExecuteAsync("""
                    UPDATE dbo.RoomTenants
                    SET LastElecIndex = @NewElec,
                        LastWaterIndex = CASE WHEN @WaterType = N'PER_PERSON' THEN LastWaterIndex ELSE @NewWater END,
                        UpdatedAt = SYSDATETIME()
                    WHERE RoomId = @RoomId
                    """,
                    new { NewElec = req.NewElec, NewWater = req.NewWater, WaterType = room.WaterBillingType, RoomId = roomId });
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
            var err = security.RequireRole(ctx, out var user, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var info = await db.QuerySingleOrDefaultAsync<(int BillId, int OwnerUserId)?>(
                "SELECT mb.BillId, r.OwnerUserId FROM dbo.MonthlyBills mb INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId WHERE mb.BillId = @BillId",
                new { BillId = billId });
            if (info is null) return Results.NotFound(new { message = "Không tìm thấy phiếu thu tiền." });
            if (user!.Role != "ADMIN" && info.Value.OwnerUserId != user.UserId)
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

