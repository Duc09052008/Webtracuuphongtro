using System.Data;
using System.Net;
using System.Text;
using Dapper;
using NexusServer.Auth;
using NexusServer.Data;

namespace NexusServer.Endpoints;

public static class PublicEndpoints
{
    public static void MapPublicEndpoints(this WebApplication app)
    {
        app.MapGet("/api/bootstrap", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var tokenUser = await security.ResolveLiveUserAsync(ctx, db);

            var wards = (await db.QueryAsync<WardDto>("""
                SELECT
                    w.WardId, w.Name, w.District, w.IsFilterFeatured, w.SortOrder,
                    COUNT(r.RoomId) AS RoomCount,
                    ISNULL(SUM(CASE WHEN r.Status = N'AVAILABLE' THEN 1 ELSE 0 END), 0) AS AvailableCount
                FROM dbo.Wards w
                LEFT JOIN dbo.Rooms r
                    ON r.WardId = w.WardId
                   AND r.ApprovalStatus = N'APPROVED'
                   AND EXISTS (SELECT 1 FROM dbo.Users u WHERE u.UserId = r.OwnerUserId AND u.IsActive = 1)
                GROUP BY w.WardId, w.Name, w.District, w.IsFilterFeatured, w.SortOrder
                ORDER BY w.SortOrder, w.WardId
                """)).ToList();

            var landmarks = (await db.QueryAsync<LandmarkDto>("""
                SELECT
                    l.LandmarkId, l.Slug, l.Name, l.ShortName, l.Subtitle, l.Category, l.IconName,
                    l.WardId, w.Name AS WardName,
                    COUNT(r.RoomId) AS TotalCount,
                    ISNULL(SUM(CASE WHEN r.Status = N'AVAILABLE' THEN 1 ELSE 0 END), 0) AS AvailableCount
                FROM dbo.Landmarks l
                INNER JOIN dbo.Wards w ON w.WardId = l.WardId
                LEFT JOIN dbo.Rooms r
                    ON r.PrimaryLandmarkId = l.LandmarkId
                   AND r.ApprovalStatus = N'APPROVED'
                   AND EXISTS (SELECT 1 FROM dbo.Users u WHERE u.UserId = r.OwnerUserId AND u.IsActive = 1)
                GROUP BY l.LandmarkId, l.Slug, l.Name, l.ShortName, l.Subtitle, l.Category, l.IconName, l.WardId, w.Name, l.SortOrder
                ORDER BY l.SortOrder, l.LandmarkId
                """)).ToList();

            var amenities = (await db.QueryAsync<AmenityDto>("""
                SELECT AmenityId, Code, Label, IconName, IsFilterable, SortOrder
                FROM dbo.Amenities
                ORDER BY SortOrder, AmenityId
                """)).ToList();

            var summary = await RoomQueries.GetApprovedSummaryStatsAsync(db);

            var settingsRows = (await db.QueryAsync<(string SettingKey, string SettingValue)>(
                "SELECT SettingKey, SettingValue FROM dbo.AdminSettings")).ToList();
            string GetSetting(string k, string fb) =>
                settingsRows.FirstOrDefault(s => s.SettingKey == k).SettingValue ?? fb;

            var spotlightCode = RoomQueries.NormalizeRoomCode(GetSetting("SPOTLIGHT_ROOM_CODE", "#P102"));
            var siteConfig = new
            {
                heroNotice = GetSetting("HERO_NOTICE", "Mùa nhập học & tuyển dụng 2026: 100% phòng công khai minh bạch giá điện nước & Phiếu chốt giá trước khi cọc."),
                spotlightRoomCode = spotlightCode,
                defaultZaloPhone = GetSetting("DEFAULT_ZALO_PHONE", "0901002026"),
                defaultContactName = GetSetting("DEFAULT_CONTACT_NAME", "Nexus Điều Phối Tư Vấn (Pilot)")
            };

            // Cap homepage payload to spotlight + top 24 recently updated available rooms, primary image only
            var recentRooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + """
                 WHERE r.ApprovalStatus = N'APPROVED' AND u.IsActive = 1 AND r.Status = N'AVAILABLE'
                 ORDER BY CASE WHEN UPPER(r.RoomCode) = @SpotlightCode THEN 0 ELSE 1 END, r.UpdatedAt DESC, r.RoomId ASC
                 OFFSET 0 ROWS FETCH NEXT 24 ROWS ONLY
                """,
                new { SpotlightCode = spotlightCode })).ToList();
            await RoomQueries.HydrateRoomsAsync(db, recentRooms, tokenUser?.UserId, primaryImageOnly: true);

            return Results.Ok(new
            {
                wards,
                landmarks,
                amenities,
                summary,
                siteConfig,
                recentAvailableRooms = recentRooms
            });
        });

        app.MapGet("/api/rooms", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            string? q,
            bool? onlyAvailable,
            string? wardIds,
            int? landmarkId,
            int? maxDistance,
            decimal? minArea,
            string? priceRanges,
            string? amenityCodes,
            string? categoryTag,
            string? sort) =>
        {
            var tokenUser = await security.ResolveLiveUserAsync(ctx, db);
            var sql = new StringBuilder(RoomQueries.RoomSelectBase);
            sql.Append(" WHERE r.ApprovalStatus = N'APPROVED' AND u.IsActive = 1");

            var p = new DynamicParameters();

            if (onlyAvailable == true)
            {
                sql.Append(" AND r.Status = N'AVAILABLE'");
            }

            if (minArea.HasValue && minArea.Value > 0)
            {
                sql.Append(" AND r.AreaSqm >= @MinArea");
                p.Add("MinArea", minArea.Value);
            }

            if (!string.IsNullOrWhiteSpace(categoryTag))
            {
                switch (categoryTag.Trim().ToLowerInvariant())
                {
                    case "mezzanine":
                        sql.Append(" AND EXISTS (SELECT 1 FROM dbo.RoomAmenities ra INNER JOIN dbo.Amenities a ON a.AmenityId = ra.AmenityId WHERE ra.RoomId = r.RoomId AND a.Code = N'MEZZANINE')");
                        break;
                    case "budget":
                        sql.Append(" AND r.MonthlyPrice <= 1650000");
                        break;
                    case "industrial":
                        sql.Append(" AND l.Category = N'INDUSTRIAL_ZONE' AND r.DistanceMeters <= 1500");
                        break;
                    case "today":
                        sql.Append(" AND r.UpdatedAt >= DATEADD(HOUR, -24, SYSDATETIME())");
                        break;
                }
            }

            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim();
                var normalizedCode = term.StartsWith('#') ? term : "#" + term;
                sql.Append("""
                     AND (
                        r.RoomCode LIKE @SearchTerm
                        OR r.RoomCode LIKE @NormalizedCodeTerm
                        OR r.Title LIKE @SearchTerm
                        OR r.Address LIKE @SearchTerm
                        OR w.Name LIKE @SearchTerm
                        OR w.District LIKE @SearchTerm
                        OR l.Name LIKE @SearchTerm
                        OR l.ShortName LIKE @SearchTerm
                    )
                    """);
                p.Add("SearchTerm", $"%{term}%");
                p.Add("NormalizedCodeTerm", $"%{normalizedCode}%");
            }

            if (!string.IsNullOrWhiteSpace(wardIds))
            {
                var ids = wardIds.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Select(s => int.TryParse(s, out var v) ? (int?)v : null)
                    .Where(v => v.HasValue)
                    .Select(v => v!.Value)
                    .ToArray();
                if (ids.Length > 0)
                {
                    sql.Append(" AND r.WardId IN @WardIds");
                    p.Add("WardIds", ids);
                }
            }

            if (landmarkId.HasValue && landmarkId.Value > 0)
            {
                sql.Append("""
                     AND (
                        r.PrimaryLandmarkId = @LandmarkId
                        OR EXISTS (SELECT 1 FROM dbo.RoomLandmarks rl WHERE rl.RoomId = r.RoomId AND rl.LandmarkId = @LandmarkId)
                    )
                    """);
                p.Add("LandmarkId", landmarkId.Value);
            }

            if (maxDistance.HasValue && maxDistance.Value > 0)
            {
                sql.Append(" AND r.DistanceMeters <= @MaxDistance");
                p.Add("MaxDistance", maxDistance.Value);
            }

            if (!string.IsNullOrWhiteSpace(priceRanges))
            {
                var ranges = priceRanges.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                var priceClauses = new List<string>();
                foreach (var r in ranges)
                {
                    if (r == "under_1_5") priceClauses.Add("r.MonthlyPrice < 1500000");
                    else if (r == "1_5_to_2_2") priceClauses.Add("(r.MonthlyPrice >= 1500000 AND r.MonthlyPrice <= 2200000)");
                    else if (r == "over_2_2") priceClauses.Add("r.MonthlyPrice > 2200000");
                }
                if (priceClauses.Count > 0)
                {
                    sql.Append(" AND (" + string.Join(" OR ", priceClauses) + ")");
                }
            }

            if (!string.IsNullOrWhiteSpace(amenityCodes))
            {
                var codes = amenityCodes.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToArray();
                for (int i = 0; i < codes.Length; i++)
                {
                    var paramName = $"AmCode{i}";
                    sql.Append($"""
                         AND EXISTS (
                            SELECT 1 FROM dbo.RoomAmenities ra
                            INNER JOIN dbo.Amenities a ON a.AmenityId = ra.AmenityId
                            WHERE ra.RoomId = r.RoomId AND a.Code = @{paramName}
                        )
                        """);
                    p.Add(paramName, codes[i]);
                }
            }

            var orderBy = (sort ?? "updated_desc").ToLowerInvariant() switch
            {
                "price_asc" => " ORDER BY r.MonthlyPrice ASC, r.RoomId ASC",
                "price_desc" => " ORDER BY r.MonthlyPrice DESC, r.RoomId ASC",
                "distance_asc" => " ORDER BY r.DistanceMeters ASC, r.RoomId ASC",
                _ => " ORDER BY CASE WHEN r.Status = N'AVAILABLE' THEN 0 ELSE 1 END, r.UpdatedAt DESC, r.RoomId ASC"
            };
            sql.Append(orderBy);

            var rooms = (await db.QueryAsync<RoomDto>(sql.ToString(), p)).ToList();
            await RoomQueries.HydrateRoomsAsync(db, rooms, tokenUser?.UserId, primaryImageOnly: true);
            var summary = await RoomQueries.GetApprovedSummaryStatsAsync(db);

            return Results.Ok(new
            {
                items = rooms,
                totalCount = rooms.Count,
                summary
            });
        });

        app.MapGet("/api/rooms/{codeOrId}", async (HttpContext ctx, IDbConnection db, SecurityService security, string codeOrId) =>
        {
            var tokenUser = await security.ResolveLiveUserAsync(ctx, db);
            RoomDto? room;
            if (int.TryParse(codeOrId, out var roomId))
            {
                room = await db.QuerySingleOrDefaultAsync<RoomDto>(
                    RoomQueries.RoomSelectBase + " WHERE r.RoomId = @Id", new { Id = roomId });
            }
            else
            {
                var normalized = RoomQueries.NormalizeRoomCode(Uri.UnescapeDataString(codeOrId));
                room = await db.QuerySingleOrDefaultAsync<RoomDto>(
                    RoomQueries.RoomSelectBase + " WHERE UPPER(r.RoomCode) = @Code", new { Code = normalized });
            }

            if (room is null)
            {
                return Results.NotFound(new { message = "Không tìm thấy phòng trọ yêu cầu." });
            }

            var ownerActive = await db.QuerySingleOrDefaultAsync<bool>(
                "SELECT IsActive FROM dbo.Users WHERE UserId = @OwnerId",
                new { OwnerId = room.OwnerUserId });
            var canBypassModeration = tokenUser is not null &&
                (tokenUser.Role == "ADMIN" || (tokenUser.Role == "LANDLORD" && room.OwnerUserId == tokenUser.UserId && ownerActive));

            if ((!ownerActive || room.ApprovalStatus != "APPROVED") && !canBypassModeration)
            {
                return Results.NotFound(new { message = "Phòng trọ không tồn tại hoặc đang chờ kiểm duyệt." });
            }

            if (tokenUser is null || (tokenUser.Role != "ADMIN" && tokenUser.UserId != room.OwnerUserId))
            {
                await db.ExecuteAsync("UPDATE dbo.Rooms SET ViewCount = ViewCount + 1 WHERE RoomId = @RoomId", new { room.RoomId });
                room.ViewCount += 1;
            }

            await RoomQueries.HydrateRoomsAsync(db, new List<RoomDto> { room }, tokenUser?.UserId);

            var similar = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + """
                 WHERE r.ApprovalStatus = N'APPROVED'
                   AND u.IsActive = 1
                   AND r.Status = N'AVAILABLE'
                   AND r.RoomId <> @RoomId
                 ORDER BY
                   CASE WHEN r.PrimaryLandmarkId = @LandmarkId THEN 0 WHEN r.WardId = @WardId THEN 1 ELSE 2 END,
                   r.DistanceMeters ASC,
                   r.UpdatedAt DESC
                 OFFSET 0 ROWS FETCH NEXT 3 ROWS ONLY
                """,
                new { room.RoomId, LandmarkId = room.PrimaryLandmarkId, room.WardId })).ToList();

            await RoomQueries.HydrateRoomsAsync(db, similar, tokenUser?.UserId, primaryImageOnly: true);

            var areaStats = await db.QuerySingleAsync<(int AreaRoomCount, int AreaAvgPrice)>("""
                SELECT
                    COUNT(*) AS AreaRoomCount,
                    ISNULL(AVG(r.MonthlyPrice), @FallbackPrice) AS AreaAvgPrice
                FROM dbo.Rooms r
                INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId
                WHERE r.WardId = @WardId AND r.ApprovalStatus = N'APPROVED' AND u.IsActive = 1
                """,
                new { room.WardId, FallbackPrice = room.MonthlyPrice });

            var recentLogs = (await db.QueryAsync<RoomStatusLogRowDto>("""
                SELECT TOP 5 OldStatus, NewStatus, ChangedAt, Note
                FROM dbo.StatusChangeLogs
                WHERE RoomId = @RoomId
                ORDER BY ChangedAt DESC, LogId DESC
                """,
                new { room.RoomId })).ToList();

            return Results.Ok(new
            {
                room,
                similarAvailableRooms = similar,
                areaAvgPrice = areaStats.AreaAvgPrice,
                areaRoomCount = areaStats.AreaRoomCount,
                recentLogs
            });
        });

        // Log Zalo inquiry click/QR scan (guest or logged-in customer; blocked on BOOKED rooms)
        app.MapPost("/api/rooms/{roomId:int}/inquiries", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            InquiryLogRequest req) =>
        {
            var tokenUser = await security.ResolveLiveUserAsync(ctx, db);
            var targetRoom = await db.QuerySingleOrDefaultAsync<(int OwnerUserId, string Status, string ApprovalStatus, bool OwnerActive)?>(
                "SELECT r.OwnerUserId, r.Status, r.ApprovalStatus, u.IsActive FROM dbo.Rooms r INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId WHERE r.RoomId = @RoomId",
                new { RoomId = roomId });
            if (targetRoom is null || !targetRoom.Value.OwnerActive || targetRoom.Value.ApprovalStatus != "APPROVED")
            {
                return Results.NotFound(new { message = "Phòng trọ không tồn tại hoặc chưa hiển thị công khai." });
            }
            if (targetRoom.Value.Status != "AVAILABLE")
            {
                return Results.Conflict(new { message = "Phòng này vừa nhận cọc / tạm hết phòng. Vui lòng chọn phòng trống khác." });
            }
            if (tokenUser is not null && tokenUser.UserId == targetRoom.Value.OwnerUserId)
            {
                return Results.Json(new { message = "Chủ trọ không thể tự tạo yêu cầu hỏi phòng của chính mình." }, statusCode: 403);
            }

            string? custName = "Khách vãng lai";
            string? custPhone = null;

            if (tokenUser is not null)
            {
                var u = await db.QuerySingleOrDefaultAsync<(string FullName, string? EffectivePhone)?>(
                    "SELECT FullName, COALESCE(NULLIF(ZaloPhone, N''), Phone) FROM dbo.Users WHERE UserId = @UserId", new { tokenUser.UserId });
                if (u is not null)
                {
                    custName = u.Value.FullName;
                    custPhone = u.Value.EffectivePhone;
                }
            }

            if (!string.IsNullOrWhiteSpace(req.CustomerName))
            {
                custName = req.CustomerName.Trim();
            }
            if (!string.IsNullOrWhiteSpace(req.CustomerPhone))
            {
                var cleanPhone = req.CustomerPhone.Trim();
                if (!RoomQueries.IsValidVnPhone(cleanPhone))
                {
                    return Results.BadRequest(new { message = "Số điện thoại liên hệ phải gồm đúng 10 chữ số bắt đầu bằng số 0." });
                }
                custPhone = cleanPhone;
            }

            // Customer-created inquiries always start as NEW until the landlord confirms the viewing schedule
            var leadStatus = "NEW";
            var note = string.IsNullOrWhiteSpace(req.AppointmentNote)
                ? "Khách bấm liên hệ qua web"
                : req.AppointmentNote.Trim();

            await db.ExecuteAsync("""
                INSERT INTO dbo.ZaloInquiries (RoomId, CustomerUserId, CustomerName, CustomerPhone, EstimatedMonthlyTotal, Channel, LeadStatus, AppointmentNote)
                VALUES (@RoomId, @CustomerUserId, @CustomerName, @CustomerPhone, @EstimatedMonthlyTotal, @Channel, @LeadStatus, @AppointmentNote)
                """,
                new
                {
                    RoomId = roomId,
                    CustomerUserId = tokenUser?.UserId,
                    CustomerName = custName,
                    CustomerPhone = custPhone,
                    req.EstimatedMonthlyTotal,
                    Channel = string.IsNullOrWhiteSpace(req.Channel) ? "ZALO_WEB" : req.Channel.Trim(),
                    LeadStatus = leadStatus,
                    AppointmentNote = note
                });

            return Results.Ok(new { logged = true });
        });

        // Report wrong info / already booked room (requires authenticated account to prevent anonymous sabotage)
        app.MapPost("/api/rooms/{roomId:int}/reports", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            ReportRoomRequest req) =>
        {
            var (err, tokenUser) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD");
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.Reason))
            {
                return Results.BadRequest(new { message = "Vui lòng chọn lý do báo cáo." });
            }

            var targetRoom = await db.QuerySingleOrDefaultAsync<(int OwnerUserId, string ApprovalStatus, bool OwnerActive)?>(
                "SELECT r.OwnerUserId, r.ApprovalStatus, u.IsActive FROM dbo.Rooms r INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId WHERE r.RoomId = @RoomId",
                new { RoomId = roomId });
            if (targetRoom is null || !targetRoom.Value.OwnerActive || targetRoom.Value.ApprovalStatus != "APPROVED")
            {
                return Results.NotFound(new { message = "Không tìm thấy phòng trọ." });
            }
            if (tokenUser!.UserId == targetRoom.Value.OwnerUserId)
            {
                return Results.Json(new { message = "Chủ trọ không thể tự gửi báo cáo vi phạm cho phòng của chính mình." }, statusCode: 403);
            }

            var dupOpen = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.RoomReports WHERE RoomId = @RoomId AND ReporterUserId = @UserId AND ReportStatus = N'OPEN'",
                new { RoomId = roomId, UserId = tokenUser.UserId });
            if (dupOpen > 0)
            {
                return Results.Conflict(new { message = "Bạn đã gửi báo cáo cho phòng này và đang chờ Quản trị viên xác minh." });
            }

            await db.ExecuteAsync("""
                INSERT INTO dbo.RoomReports (RoomId, ReporterUserId, Reason, Details)
                VALUES (@RoomId, @ReporterUserId, @Reason, @Details)
                """,
                new
                {
                    RoomId = roomId,
                    ReporterUserId = tokenUser.UserId,
                    Reason = req.Reason.Trim(),
                    Details = req.Details?.Trim()
                });

            var openCount = await db.QuerySingleAsync<int>(
                "SELECT COUNT(*) FROM dbo.RoomReports WHERE RoomId = @RoomId AND ReportStatus = N'OPEN'",
                new { RoomId = roomId });

            if (openCount >= 2)
            {
                await db.ExecuteAsync("""
                    INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note)
                    SELECT RoomId, @ActorId, Status, Status, @Note FROM dbo.Rooms WHERE RoomId = @RoomId
                    """,
                    new
                    {
                        RoomId = roomId,
                        ActorId = tokenUser.UserId,
                        Note = $"Cảnh báo tự động: Phòng có {openCount} phản ánh sai thông tin cần Admin xác minh"
                    });
            }

            return Results.Ok(new
            {
                reported = true,
                openReportCount = openCount,
                message = "Đã gửi phản ánh tới Admin Nexus để kiểm tra & bảo vệ quyền lợi người thuê."
            });
        });

        // Customer community verification (requires authenticated account to prevent fake trust score inflation)
        app.MapPost("/api/rooms/{roomId:int}/verify", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            VerifyRoomRequest req) =>
        {
            var (err, tokenUser) = await security.RequireRoleAsync(ctx, db, "CUSTOMER", "LANDLORD");
            if (err is not null) return err;

            var room = await db.QuerySingleOrDefaultAsync<(int RoomId, int OwnerUserId, string Status, string ApprovalStatus, bool OwnerActive)?>(
                "SELECT r.RoomId, r.OwnerUserId, r.Status, r.ApprovalStatus, u.IsActive FROM dbo.Rooms r INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId WHERE r.RoomId = @RoomId",
                new { RoomId = roomId });
            if (room is null || !room.Value.OwnerActive || room.Value.ApprovalStatus != "APPROVED")
            {
                return Results.NotFound(new { message = "Không tìm thấy phòng trọ." });
            }

            if (tokenUser!.UserId == room.Value.OwnerUserId)
            {
                return Results.Json(new { message = "Chủ trọ không thể tự xác nhận độ chính xác cho phòng của mình!" }, statusCode: 403);
            }

            var alreadyVerified = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.RoomVerifications WHERE RoomId = @RoomId AND VerifierUserId = @UserId",
                new { RoomId = roomId, UserId = tokenUser.UserId });
            if (alreadyVerified > 0)
            {
                return Results.Conflict(new { message = "Bạn đã xác nhận độ chính xác cho phòng này rồi." });
            }

            await db.ExecuteAsync("""
                INSERT INTO dbo.RoomVerifications (RoomId, VerifierUserId, IsAccurate, Note)
                VALUES (@RoomId, @VerifierUserId, @IsAccurate, @Note)
                """,
                new
                {
                    RoomId = roomId,
                    VerifierUserId = tokenUser.UserId,
                    req.IsAccurate,
                    Note = string.IsNullOrWhiteSpace(req.Note)
                        ? "Người xem xác nhận giá phòng & điện nước đúng tin đăng"
                        : req.Note.Trim()
                });

            var updated = await db.QuerySingleAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " WHERE r.RoomId = @RoomId",
                new { RoomId = roomId });

            return Results.Ok(new
            {
                verifiedMatchCount = updated.VerifiedMatchCount,
                ownerTrustScore = updated.OwnerTrustScore,
                message = "Cảm ơn bạn đã xác nhận tin đúng thực tế!"
            });
        });

        app.MapPost("/api/analytics/visit", async (
            HttpContext ctx,
            IDbConnection db,
            TrackVisitRequest req) =>
        {
            var pageName = ClipText(req.PageName, 40);
            if (string.IsNullOrEmpty(pageName)) pageName = "landing";
            if (string.Equals(pageName, "admin", StringComparison.OrdinalIgnoreCase))
            {
                return Results.Ok(new { recorded = false, deviceType = "Skipped", osName = "", browserName = "" });
            }

            var (deviceType, osName, browserName, _, _) = ParseTelemetry(ctx);
            var sessionId = ClipText(req.SessionId, 64);
            if (string.IsNullOrEmpty(sessionId))
            {
                sessionId = Guid.NewGuid().ToString("N")[..16];
            }
            var deviceId = ClipText(req.DeviceId, 64);
            if (string.IsNullOrEmpty(deviceId)) deviceId = sessionId;

            var pagePath = ClipText(req.PagePath, 180);
            if (string.IsNullOrEmpty(pagePath)) pagePath = "/";
            var roomCode = string.IsNullOrWhiteSpace(req.RoomCode) ? null : ClipText(req.RoomCode, 24);
            var screenRes = (req.ScreenWidth > 0 && req.ScreenHeight > 0)
                ? ClipText($"{req.ScreenWidth}x{req.ScreenHeight}", 24)
                : null;
            var referrer = string.IsNullOrWhiteSpace(req.Referrer) ? null : ClipText(req.Referrer, 240);

            await db.ExecuteAsync("""
                INSERT INTO dbo.VisitorLogs (
                    SessionId, DeviceId, PageName, PagePath, RoomCode, DeviceType, OsName, BrowserName,
                    ScreenResolution, ClientIp, UserAgent, Referrer, UserId
                )
                VALUES (
                    @SessionId, @DeviceId, @PageName, @PagePath, @RoomCode, @DeviceType, @OsName, @BrowserName,
                    @ScreenResolution, NULL, NULL, @Referrer, NULL
                );

                IF EXISTS (SELECT 1 FROM dbo.VisitorSessions WHERE SessionId = @SessionId)
                BEGIN
                    UPDATE dbo.VisitorSessions
                    SET DeviceId = @DeviceId,
                        DeviceType = @DeviceType,
                        OsName = @OsName,
                        BrowserName = @BrowserName,
                        ScreenResolution = COALESCE(@ScreenResolution, ScreenResolution),
                        ClientIp = NULL,
                        CurrentPage = @PageName,
                        CurrentPath = @PagePath,
                        CurrentRoomCode = @RoomCode,
                        IsTabVisible = 1,
                        IsClosed = 0,
                        PageViews = PageViews + 1,
                        UserId = NULL,
                        LastSeenAt = SYSDATETIME()
                    WHERE SessionId = @SessionId;
                END
                ELSE
                BEGIN
                    INSERT INTO dbo.VisitorSessions (
                        SessionId, DeviceId, DeviceType, OsName, BrowserName, ScreenResolution, ClientIp,
                        CurrentPage, CurrentPath, CurrentRoomCode, IsTabVisible, IsClosed, PageViews, UserId
                    )
                    VALUES (
                        @SessionId, @DeviceId, @DeviceType, @OsName, @BrowserName, @ScreenResolution, NULL,
                        @PageName, @PagePath, @RoomCode, 1, 0, 1, NULL
                    );
                END
                """,
                new
                {
                    SessionId = sessionId,
                    DeviceId = deviceId,
                    PageName = pageName,
                    PagePath = pagePath,
                    RoomCode = roomCode,
                    DeviceType = deviceType,
                    OsName = osName,
                    BrowserName = browserName,
                    ScreenResolution = screenRes,
                    Referrer = referrer
                });

            return Results.Ok(new { recorded = true, deviceType, osName, browserName });
        });

        app.MapPost("/api/analytics/heartbeat", async (
            HttpContext ctx,
            IDbConnection db,
            HeartbeatRequest req) =>
        {
            var pageName = ClipText(req.PageName, 40);
            if (string.IsNullOrEmpty(pageName)) pageName = "landing";
            if (string.Equals(pageName, "admin", StringComparison.OrdinalIgnoreCase))
            {
                return Results.Ok(new { alive = false, isVisible = false });
            }

            var sessionId = ClipText(req.SessionId, 64);
            if (string.IsNullOrEmpty(sessionId))
            {
                return Results.BadRequest(new { message = "Thiếu SessionId." });
            }
            var deviceId = ClipText(req.DeviceId, 64);
            if (string.IsNullOrEmpty(deviceId)) deviceId = sessionId;

            var (deviceType, osName, browserName, _, _) = ParseTelemetry(ctx);
            var pagePath = ClipText(req.PagePath, 180);
            if (string.IsNullOrEmpty(pagePath)) pagePath = "/";
            var roomCode = string.IsNullOrWhiteSpace(req.RoomCode) ? null : ClipText(req.RoomCode, 24);
            var screenRes = (req.ScreenWidth > 0 && req.ScreenHeight > 0)
                ? ClipText($"{req.ScreenWidth}x{req.ScreenHeight}", 24)
                : null;

            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.VisitorSessions WHERE SessionId = @SessionId)
                BEGIN
                    UPDATE dbo.VisitorSessions
                    SET DeviceId = @DeviceId,
                        DeviceType = @DeviceType,
                        OsName = @OsName,
                        BrowserName = @BrowserName,
                        ScreenResolution = COALESCE(@ScreenResolution, ScreenResolution),
                        ClientIp = NULL,
                        CurrentPage = @PageName,
                        CurrentPath = @PagePath,
                        CurrentRoomCode = @RoomCode,
                        IsTabVisible = @IsVisible,
                        IsClosed = @IsClosing,
                        UserId = NULL,
                        LastSeenAt = SYSDATETIME()
                    WHERE SessionId = @SessionId;
                END
                ELSE
                BEGIN
                    INSERT INTO dbo.VisitorSessions (
                        SessionId, DeviceId, DeviceType, OsName, BrowserName, ScreenResolution, ClientIp,
                        CurrentPage, CurrentPath, CurrentRoomCode, IsTabVisible, IsClosed, PageViews, UserId
                    )
                    VALUES (
                        @SessionId, @DeviceId, @DeviceType, @OsName, @BrowserName, @ScreenResolution, NULL,
                        @PageName, @PagePath, @RoomCode, @IsVisible, @IsClosing, 1, NULL
                    );
                END
                """,
                new
                {
                    SessionId = sessionId,
                    DeviceId = deviceId,
                    DeviceType = deviceType,
                    OsName = osName,
                    BrowserName = browserName,
                    ScreenResolution = screenRes,
                    PageName = pageName,
                    PagePath = pagePath,
                    RoomCode = roomCode,
                    req.IsVisible,
                    req.IsClosing
                });

            return Results.Ok(new { alive = !req.IsClosing, isVisible = req.IsVisible });
        });
    }

    private static string ClipText(string? s, int max) =>
        string.IsNullOrWhiteSpace(s) ? string.Empty : (s.Trim().Length <= max ? s.Trim() : s.Trim()[..max]);

    private static (string DeviceType, string OsName, string BrowserName, string ClientIp, string UserAgent) ParseTelemetry(HttpContext ctx)
    {
        var ua = ctx.Request.Headers.UserAgent.ToString();
        var uaLower = ua.ToLowerInvariant();

        string deviceType;
        if (uaLower.Contains("bot") || uaLower.Contains("crawl") || uaLower.Contains("spider") || uaLower.Contains("headless"))
            deviceType = "Bot";
        else if (uaLower.Contains("ipad") || uaLower.Contains("tablet") || (uaLower.Contains("android") && !uaLower.Contains("mobile")))
            deviceType = "Tablet";
        else if (uaLower.Contains("mobi") || uaLower.Contains("iphone") || uaLower.Contains("ipod") || uaLower.Contains("android") || uaLower.Contains("windows phone"))
            deviceType = "Mobile";
        else
            deviceType = "Desktop";

        string osName;
        if (uaLower.Contains("iphone") || uaLower.Contains("ipad") || uaLower.Contains("ipod"))
            osName = "iOS";
        else if (uaLower.Contains("android"))
            osName = "Android";
        else if (uaLower.Contains("windows"))
            osName = "Windows";
        else if (uaLower.Contains("mac os") || uaLower.Contains("macintosh"))
            osName = "macOS";
        else if (uaLower.Contains("linux") || uaLower.Contains("x11"))
            osName = "Linux";
        else
            osName = "Khác";

        string browserName;
        if (uaLower.Contains("zalo"))
            browserName = "Zalo WebView";
        else if (uaLower.Contains("fban") || uaLower.Contains("fbav"))
            browserName = "Facebook App";
        else if (uaLower.Contains("edg/") || uaLower.Contains("edge/"))
            browserName = "Edge";
        else if (uaLower.Contains("coc_coc"))
            browserName = "Cốc Cốc";
        else if (uaLower.Contains("opr/") || uaLower.Contains("opera"))
            browserName = "Opera";
        else if (uaLower.Contains("chrome/") || uaLower.Contains("crios/"))
            browserName = "Chrome";
        else if (uaLower.Contains("firefox/") || uaLower.Contains("fxios/"))
            browserName = "Firefox";
        else if (uaLower.Contains("safari/"))
            browserName = "Safari";
        else
            browserName = "Khác";

        var remoteIp = ctx.Connection.RemoteIpAddress;
        var fallbackIp = remoteIp is null
            ? "unknown"
            : (IPAddress.IsLoopback(remoteIp)
                ? "127.0.0.1 (Localhost)"
                : (remoteIp.IsIPv4MappedToIPv6 ? remoteIp.MapToIPv4().ToString() : remoteIp.ToString()));

        var rawIp = ctx.Request.Headers["CF-Connecting-IP"].FirstOrDefault()
            ?? ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',').FirstOrDefault()
            ?? fallbackIp;

        return (deviceType, osName, browserName, rawIp, ua);
    }
}
