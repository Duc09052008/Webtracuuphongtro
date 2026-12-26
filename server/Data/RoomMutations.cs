using System.Data;
using Dapper;

namespace NexusServer.Data;

public static class RoomMutations
{
    private static string PersistImageUrlIfBase64(string rawUrl, string webRootPath)
    {
        var url = rawUrl.Trim();
        if (url.StartsWith("./images/")) return url[1..];
        if (!url.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase)) return url;

        var commaIdx = url.IndexOf(',');
        if (commaIdx < 0) return url;

        var header = url[..commaIdx].ToLowerInvariant();
        var ext = header.Contains("png") ? ".png" : header.Contains("webp") ? ".webp" : ".jpg";
        var b64 = url[(commaIdx + 1)..];
        try
        {
            var bytes = Convert.FromBase64String(b64);
            if (bytes.Length == 0 || bytes.Length > 2_500_000) return url;

            var uploadsDir = Path.Combine(webRootPath, "uploads", "rooms");
            Directory.CreateDirectory(uploadsDir);
            var fileName = $"{Guid.NewGuid():N}{ext}";
            File.WriteAllBytes(Path.Combine(uploadsDir, fileName), bytes);
            return $"/uploads/rooms/{fileName}";
        }
        catch
        {
            return url;
        }
    }

    private static List<RoomImageInputDto> FilterValidImages(List<RoomImageInputDto>? images)
    {
        return (images ?? new List<RoomImageInputDto>())
            .Where(i =>
            {
                var u = (i.ImageUrl ?? string.Empty).Trim();
                if (string.IsNullOrWhiteSpace(u) || u.Length > 2_500_000) return false;
                return u.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
                    || u.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                    || u.StartsWith('/')
                    || u.StartsWith("./")
                    || u.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase);
            })
            .Take(12)
            .ToList();
    }

    public static async Task<IResult> ToggleStatusAsync(
        IDbConnection db,
        int actorUserId,
        string actorRole,
        int roomId,
        UpdateStatusRequest req)
    {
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

        if (actorRole != "ADMIN" && current.Value.OwnerUserId != actorUserId)
        {
            return Results.Json(new { message = "Bạn không sở hữu phòng này nên không có quyền thay đổi." }, statusCode: 403);
        }

        await db.ExecuteAsync(
            "UPDATE dbo.Rooms SET Status = @NewStatus, UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
            new { NewStatus = newStatus, RoomId = roomId });

        var defaultNote = actorRole == "ADMIN"
            ? (newStatus == "AVAILABLE" ? "Admin điều chỉnh trạng thái Còn trống" : "Admin điều chỉnh trạng thái Đã nhận cọc")
            : (newStatus == "AVAILABLE" ? "Chủ trọ bật Còn trống (1 chạm)" : "Chủ trọ đánh dấu Đã nhận cọc (1 chạm)");

        await db.ExecuteAsync("""
            INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note)
            VALUES (@RoomId, @ActorUserId, @OldStatus, @NewStatus, @Note)
            """,
            new
            {
                RoomId = roomId,
                ActorUserId = actorUserId,
                OldStatus = current.Value.Status,
                NewStatus = newStatus,
                Note = string.IsNullOrWhiteSpace(req.Note) ? defaultNote : req.Note.Trim()
            });

        var updated = await db.QuerySingleAsync<RoomDto>(RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = roomId });
        await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { updated }, actorUserId);
        var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, current.Value.OwnerUserId);

        return Results.Ok(new { room = updated, summary });
    }

    public static async Task<IResult> CreateRoomAsync(
        IDbConnection db,
        int actorUserId,
        string actorRole,
        UpsertRoomRequest req,
        string webRootPath)
    {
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

        var targetOwnerId = actorUserId;
        if (actorRole == "ADMIN")
        {
            if (req.OwnerUserId.HasValue && req.OwnerUserId.Value > 0)
            {
                var ownerRow = await db.QuerySingleOrDefaultAsync<(int UserId, string Role)?>(
                    "SELECT UserId, Role FROM dbo.Users WHERE UserId = @Id", new { Id = req.OwnerUserId.Value });
                if (ownerRow is null)
                {
                    return Results.BadRequest(new { message = "Tài khoản chủ trọ được gán không tồn tại." });
                }
                if (ownerRow.Value.Role != "LANDLORD" && ownerRow.Value.Role != "ADMIN")
                {
                    return Results.BadRequest(new { message = "Không thể gán quyền sở hữu phòng cho tài khoản Khách thuê." });
                }
                targetOwnerId = ownerRow.Value.UserId;
            }
            else
            {
                return Results.BadRequest(new { message = "Admin cần chọn Chủ trọ sở hữu phòng khi tạo mới." });
            }
        }

        var ownerInfo = await db.QuerySingleAsync<(string FullName, string? ZaloPhone, bool IsVerified)>(
            "SELECT FullName, ZaloPhone, IsVerified FROM dbo.Users WHERE UserId = @UserId",
            new { UserId = targetOwnerId });

        var status = req.Status?.Trim().ToUpperInvariant() == "BOOKED" ? "BOOKED" : "AVAILABLE";
        var waterType = req.WaterBillingType?.Trim().ToUpperInvariant() == "PER_PERSON" ? "PER_PERSON" : "PER_CUBIC";
        var approvalStatus = (actorRole == "ADMIN" || ownerInfo.IsVerified) ? "APPROVED" : "PENDING";

        var wardName = await db.QuerySingleOrDefaultAsync<string>("SELECT Name FROM dbo.Wards WHERE WardId = @WardId", new { req.WardId });
        if (wardName is null)
        {
            return Results.BadRequest(new { message = "Khu vực / Phường được chọn không tồn tại." });
        }
        var landmarkExists = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Landmarks WHERE LandmarkId = @Id", new { Id = req.PrimaryLandmarkId });
        if (landmarkExists == 0)
        {
            return Results.BadRequest(new { message = "Điểm mốc gần nhất được chọn không tồn tại." });
        }

        var requestedAmenityIds = (req.AmenityIds ?? new List<int>()).Distinct().ToArray();
        var validAmenityIds = requestedAmenityIds.Length > 0
            ? (await db.QueryAsync<int>("SELECT AmenityId FROM dbo.Amenities WHERE AmenityId IN @Ids", new { Ids = requestedAmenityIds })).ToList()
            : new List<int>();

        var customImgs = FilterValidImages(req.Images);
        var persistedUrls = customImgs.Select(i => PersistImageUrlIfBase64(i.ImageUrl, webRootPath)).ToList();
        var address = string.IsNullOrWhiteSpace(req.Address) ? $"Khu vực {wardName}, Đồng Nai" : req.Address.Trim();

        if (db.State != ConnectionState.Open) db.Open();
        using var tx = db.BeginTransaction();
        int newId;
        try
        {
            newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.Rooms
                (RoomCode, OwnerUserId, Title, Address, WardId, PrimaryLandmarkId, DistanceMeters, SecondaryDistanceText,
                 MonthlyPrice, ElectricityPrice, WaterPrice, WaterBillingType, WifiFee, GarbageFee, ParkingFee, ShowDetailedFees, DepositAmount, NoticeDays,
                 AreaSqm, Status, ApprovalStatus, RejectionReason, Description, ZaloPhone, ContactName, UpdatedAt, CreatedAt)
                OUTPUT INSERTED.RoomId
                VALUES
                (@RoomCode, @OwnerUserId, @Title, @Address, @WardId, @PrimaryLandmarkId, @DistanceMeters, @SecondaryDistanceText,
                 @MonthlyPrice, @ElectricityPrice, @WaterPrice, @WaterBillingType, @WifiFee, @GarbageFee, @ParkingFee, @ShowDetailedFees, @DepositAmount, @NoticeDays,
                 @AreaSqm, @Status, @ApprovalStatus, NULL, @Description, @ZaloPhone, @ContactName, SYSDATETIME(), SYSDATETIME())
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
                },
                tx);

            if (customImgs.Count > 0)
            {
                var hasPrimary = customImgs.Any(i => i.IsPrimary);
                for (int i = 0; i < customImgs.Count; i++)
                {
                    await db.ExecuteAsync("""
                        INSERT INTO dbo.RoomImages (RoomId, ImageUrl, Caption, IsPrimary, SortOrder)
                        VALUES (@RoomId, @ImageUrl, @Caption, @IsPrimary, @SortOrder)
                        """,
                        new
                        {
                            RoomId = newId,
                            ImageUrl = persistedUrls[i],
                            Caption = string.IsNullOrWhiteSpace(customImgs[i].Caption) ? $"Ảnh phòng {code} #{i + 1}" : customImgs[i].Caption!.Trim(),
                            IsPrimary = hasPrimary ? customImgs[i].IsPrimary : i == 0,
                            SortOrder = i + 1
                        },
                        tx);
                }
            }
            else
            {
                var setNum = ((newId - 1) % 12) + 1;
                var loftNum = ((newId - 1) % 3) + 1;
                var kitchenNum = ((newId - 1) % 2) + 1;
                var mainExt = setNum <= 2 ? ".png" : ".jpg";
                var loftExt = loftNum == 1 ? ".png" : ".jpg";
                var kitchenExt = kitchenNum == 1 ? ".png" : ".jpg";
                var wcImg = newId % 2 == 0 ? "/images/rooms/room-common-wc.png" : "/images/rooms/room-common-wc-2.jpg";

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
                    },
                    tx);
            }

            foreach (var amId in validAmenityIds)
            {
                await db.ExecuteAsync(
                    "INSERT INTO dbo.RoomAmenities (RoomId, AmenityId) VALUES (@RoomId, @AmenityId)",
                    new { RoomId = newId, AmenityId = amId },
                    tx);
            }

            await db.ExecuteAsync(
                "INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters) VALUES (@RoomId, @LandmarkId, @DistanceMeters)",
                new { RoomId = newId, LandmarkId = req.PrimaryLandmarkId, DistanceMeters = Math.Max(50, req.DistanceMeters) },
                tx);

            await db.ExecuteAsync(
                "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @Status, @Status, @Note)",
                new { RoomId = newId, ActorId = actorUserId, Status = status, Note = actorRole == "ADMIN" ? "Admin thêm phòng mới" : "Chủ trọ thêm phòng mới" },
                tx);

            tx.Commit();
        }
        catch
        {
            tx.Rollback();
            throw;
        }

        var created = await db.QuerySingleAsync<RoomDto>(RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = newId });
        await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { created }, actorUserId);
        var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, targetOwnerId);

        return Results.Created($"/api/rooms/{newId}", new { room = created, summary });
    }

    public static async Task<IResult> UpdateRoomAsync(
        IDbConnection db,
        int actorUserId,
        string actorRole,
        int roomId,
        UpsertRoomRequest req,
        string webRootPath)
    {
        var existing = await db.QuerySingleOrDefaultAsync<(
            int RoomId,
            int OwnerUserId,
            string Status,
            string ApprovalStatus,
            string? RejectionReason,
            int PrimaryLandmarkId,
            int MonthlyPrice,
            int ElectricityPrice,
            int WaterPrice,
            int DepositAmount)?>(
            """
            SELECT RoomId, OwnerUserId, Status, ApprovalStatus, RejectionReason, PrimaryLandmarkId,
                   MonthlyPrice, ElectricityPrice, WaterPrice, DepositAmount
            FROM dbo.Rooms
            WHERE RoomId = @RoomId
            """,
            new { RoomId = roomId });

        if (existing is null)
        {
            return Results.NotFound(new { message = "Không tìm thấy phòng cần chỉnh sửa." });
        }

        if (actorRole != "ADMIN" && existing.Value.OwnerUserId != actorUserId)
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
        var wardName = await db.QuerySingleOrDefaultAsync<string>("SELECT Name FROM dbo.Wards WHERE WardId = @WardId", new { req.WardId });
        if (wardName is null)
        {
            return Results.BadRequest(new { message = "Khu vực / Phường được chọn không tồn tại." });
        }
        var landmarkExists = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Landmarks WHERE LandmarkId = @Id", new { Id = req.PrimaryLandmarkId });
        if (landmarkExists == 0)
        {
            return Results.BadRequest(new { message = "Điểm mốc gần nhất được chọn không tồn tại." });
        }

        var targetOwnerId = existing.Value.OwnerUserId;
        if (actorRole == "ADMIN" && req.OwnerUserId.HasValue && req.OwnerUserId.Value > 0)
        {
            var ownerRow = await db.QuerySingleOrDefaultAsync<(int UserId, string Role)?>(
                "SELECT UserId, Role FROM dbo.Users WHERE UserId = @Id", new { Id = req.OwnerUserId.Value });
            if (ownerRow is null || (ownerRow.Value.Role != "LANDLORD" && ownerRow.Value.Role != "ADMIN"))
            {
                return Results.BadRequest(new { message = "Chủ sở hữu phòng phải là tài khoản Chủ trọ hoặc Quản trị viên." });
            }
            targetOwnerId = ownerRow.Value.UserId;
        }

        // If a REJECTED room is edited by Landlord, require Admin re-approval & clear old reason
        var nextApproval = existing.Value.ApprovalStatus;
        var nextRejectionReason = existing.Value.RejectionReason;
        if (actorRole != "ADMIN" && existing.Value.ApprovalStatus == "REJECTED")
        {
            nextApproval = "PENDING";
            nextRejectionReason = null;
        }

        List<int>? validAmenityIds = null;
        if (req.AmenityIds is not null)
        {
            var requestedIds = req.AmenityIds.Distinct().ToArray();
            validAmenityIds = requestedIds.Length > 0
                ? (await db.QueryAsync<int>("SELECT AmenityId FROM dbo.Amenities WHERE AmenityId IN @Ids", new { Ids = requestedIds })).ToList()
                : new List<int>();
        }

        var customImgs = req.Images is not null ? FilterValidImages(req.Images) : null;
        var persistedUrls = customImgs?.Select(i => PersistImageUrlIfBase64(i.ImageUrl, webRootPath)).ToList();

        var newMonthlyPrice = Math.Max(500000, req.MonthlyPrice);
        var newElecPrice = Math.Max(0, req.ElectricityPrice);
        var newWaterPrice = Math.Max(0, req.WaterPrice);
        var newDeposit = Math.Max(0, req.DepositAmount);

        if (db.State != ConnectionState.Open) db.Open();
        using var tx = db.BeginTransaction();
        try
        {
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
                    ApprovalStatus = @ApprovalStatus,
                    RejectionReason = @RejectionReason,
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
                    MonthlyPrice = newMonthlyPrice,
                    ElectricityPrice = newElecPrice,
                    WaterPrice = newWaterPrice,
                    WaterBillingType = waterType,
                    WifiFee = Math.Max(0, req.WifiFee),
                    GarbageFee = Math.Max(0, req.GarbageFee),
                    ParkingFee = Math.Max(0, req.ParkingFee),
                    req.ShowDetailedFees,
                    DepositAmount = newDeposit,
                    NoticeDays = Math.Max(0, req.NoticeDays),
                    AreaSqm = Math.Max(8m, req.AreaSqm),
                    Status = newStatus,
                    ApprovalStatus = nextApproval,
                    RejectionReason = nextRejectionReason,
                    Description = string.IsNullOrWhiteSpace(req.Description) ? $"Phòng trọ {code} tại {wardName}." : req.Description.Trim(),
                    ZaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? "0908112233" : req.ZaloPhone.Trim(),
                    ContactName = string.IsNullOrWhiteSpace(req.ContactName) ? "Quản lý Nexus" : req.ContactName.Trim()
                },
                tx);

            if (customImgs is not null && customImgs.Count > 0 && persistedUrls is not null)
            {
                await db.ExecuteAsync("DELETE FROM dbo.RoomImages WHERE RoomId = @RoomId", new { RoomId = roomId }, tx);
                var hasPrimary = customImgs.Any(i => i.IsPrimary);
                for (int i = 0; i < customImgs.Count; i++)
                {
                    await db.ExecuteAsync("""
                        INSERT INTO dbo.RoomImages (RoomId, ImageUrl, Caption, IsPrimary, SortOrder)
                        VALUES (@RoomId, @ImageUrl, @Caption, @IsPrimary, @SortOrder)
                        """,
                        new
                        {
                            RoomId = roomId,
                            ImageUrl = persistedUrls[i],
                            Caption = string.IsNullOrWhiteSpace(customImgs[i].Caption) ? $"Ảnh phòng {code} #{i + 1}" : customImgs[i].Caption!.Trim(),
                            IsPrimary = hasPrimary ? customImgs[i].IsPrimary : i == 0,
                            SortOrder = i + 1
                        },
                        tx);
                }
            }

            if (validAmenityIds is not null)
            {
                await db.ExecuteAsync("DELETE FROM dbo.RoomAmenities WHERE RoomId = @RoomId", new { RoomId = roomId }, tx);
                foreach (var amId in validAmenityIds)
                {
                    await db.ExecuteAsync(
                        "INSERT INTO dbo.RoomAmenities (RoomId, AmenityId) VALUES (@RoomId, @AmenityId)",
                        new { RoomId = roomId, AmenityId = amId },
                        tx);
                }
            }

            if (existing.Value.PrimaryLandmarkId != req.PrimaryLandmarkId)
            {
                await db.ExecuteAsync(
                    "DELETE FROM dbo.RoomLandmarks WHERE RoomId = @RoomId AND LandmarkId = @OldLmId",
                    new { RoomId = roomId, OldLmId = existing.Value.PrimaryLandmarkId },
                    tx);
            }
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.RoomLandmarks WHERE RoomId = @RoomId AND LandmarkId = @LmId)
                    UPDATE dbo.RoomLandmarks SET DistanceMeters = @Dist WHERE RoomId = @RoomId AND LandmarkId = @LmId
                ELSE
                    INSERT INTO dbo.RoomLandmarks (RoomId, LandmarkId, DistanceMeters) VALUES (@RoomId, @LmId, @Dist)
                """,
                new { RoomId = roomId, LmId = req.PrimaryLandmarkId, Dist = Math.Max(50, req.DistanceMeters) },
                tx);

            if (existing.Value.Status != newStatus)
            {
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @OldStatus, @NewStatus, @Note)",
                    new { RoomId = roomId, ActorId = actorUserId, OldStatus = existing.Value.Status, NewStatus = newStatus, Note = actorRole == "ADMIN" ? "Admin cập nhật từ bảng quản trị" : "Cập nhật từ form chủ trọ" },
                    tx);
            }

            var priceChanges = new List<string>();
            if (existing.Value.MonthlyPrice != newMonthlyPrice)
                priceChanges.Add($"Giá phòng {existing.Value.MonthlyPrice:N0}đ → {newMonthlyPrice:N0}đ");
            if (existing.Value.ElectricityPrice != newElecPrice)
                priceChanges.Add($"Điện {existing.Value.ElectricityPrice:N0}đ → {newElecPrice:N0}đ");
            if (existing.Value.WaterPrice != newWaterPrice)
                priceChanges.Add($"Nước {existing.Value.WaterPrice:N0}đ → {newWaterPrice:N0}đ");
            if (existing.Value.DepositAmount != newDeposit)
                priceChanges.Add($"Cọc {existing.Value.DepositAmount:N0}đ → {newDeposit:N0}đ");

            if (priceChanges.Count > 0)
            {
                var prefix = actorRole == "ADMIN" ? "Admin điều chỉnh giá" : "Chủ trọ đổi đơn giá";
                var note = $"{prefix}: {string.Join(", ", priceChanges)}";
                if (note.Length > 245) note = note[..245];
                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) VALUES (@RoomId, @ActorId, @Status, @Status, @Note)",
                    new { RoomId = roomId, ActorId = actorUserId, Status = newStatus, Note = note },
                    tx);
            }

            tx.Commit();
        }
        catch
        {
            tx.Rollback();
            throw;
        }

        var updated = await db.QuerySingleAsync<RoomDto>(RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId", new { RoomId = roomId });
        await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { updated }, actorUserId);
        var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, targetOwnerId);

        return Results.Ok(new { room = updated, summary });
    }

    public static async Task<IResult> DeleteRoomAsync(
        IDbConnection db,
        int actorUserId,
        string actorRole,
        int roomId)
    {
        var existing = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string RoomCode)?>(
            "SELECT RoomId, OwnerUserId, RoomCode FROM dbo.Rooms WHERE RoomId = @RoomId", new { RoomId = roomId });

        if (existing is null) return Results.NotFound(new { message = "Không tìm thấy phòng để xóa." });
        if (actorRole != "ADMIN" && existing.Value.OwnerUserId != actorUserId)
        {
            return Results.Json(new { message = "Bạn không có quyền xóa phòng của chủ trọ khác." }, statusCode: 403);
        }

        // Data-integrity guard: block deleting rooms with an active tenant lease or unpaid bills
        var activeTenantCount = await db.QuerySingleAsync<int>(
            "SELECT COUNT(1) FROM dbo.RoomTenants WHERE RoomId = @RoomId AND IsActive = 1",
            new { RoomId = roomId });
        if (activeTenantCount > 0)
        {
            return Results.Conflict(new
            {
                message = $"Phòng {existing.Value.RoomCode} đang có khách thuê hoạt động. Vui lòng thực hiện trả phòng trước khi xóa."
            });
        }

        var unpaidBillCount = await db.QuerySingleAsync<int>(
            "SELECT COUNT(1) FROM dbo.MonthlyBills WHERE RoomId = @RoomId AND IsPaid = 0",
            new { RoomId = roomId });
        if (unpaidBillCount > 0)
        {
            return Results.Conflict(new
            {
                message = $"Phòng {existing.Value.RoomCode} vẫn còn {unpaidBillCount} hóa đơn chưa thanh toán. Vui lòng tất toán hóa đơn trước khi xóa."
            });
        }

        await db.ExecuteAsync("DELETE FROM dbo.Rooms WHERE RoomId = @RoomId", new { RoomId = roomId });
        var summary = await RoomQueries.GetOwnerSummaryStatsAsync(db, existing.Value.OwnerUserId);
        return Results.Ok(new { deleted = true, summary });
    }
}
