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
        var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");

        group.MapGet("/overview", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var stats = await db.QuerySingleAsync("""
                SELECT
                    (SELECT COUNT(*) FROM dbo.Rooms) AS totalRooms,
                    (SELECT COUNT(*) FROM dbo.Rooms r INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId WHERE r.ApprovalStatus = N'APPROVED' AND r.Status = N'AVAILABLE' AND u.IsActive = 1) AS availableApprovedRooms,
                    (SELECT COUNT(*) FROM dbo.Rooms WHERE ApprovalStatus = N'PENDING') AS pendingRooms,
                    (SELECT COUNT(*) FROM dbo.Users WHERE Role = N'LANDLORD') AS totalLandlords,
                    (SELECT COUNT(*) FROM dbo.Users WHERE Role = N'CUSTOMER') AS totalCustomers,
                    (SELECT COUNT(*) FROM dbo.ZaloInquiries) AS totalInquiries,
                    (SELECT COUNT(*) FROM dbo.RoomReports WHERE ReportStatus = N'OPEN') AS openReports
                """);

            var allRooms = (await db.QueryAsync<RoomDto>(
                RoomQueries.RoomSelectBase + " ORDER BY CASE WHEN r.ApprovalStatus = N'PENDING' THEN 0 ELSE 1 END, r.UpdatedAt DESC")).ToList();
            await RoomQueries.HydrateRoomsAsync(db, allRooms, user!.UserId, primaryImageOnly: true);

            var users = (await db.QueryAsync<AdminUserRowDto>("""
                SELECT
                    u.UserId, u.FullName, u.Email, u.Phone, u.Role, u.ZaloPhone,
                    CASE WHEN u.QuickPin IS NOT NULL AND u.QuickPin <> N'' THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS HasQuickPin,
                    u.IsVerified, u.IsActive, u.PenaltyCount, u.CreatedAt,
                    (SELECT COUNT(*) FROM dbo.Rooms r WHERE r.OwnerUserId = u.UserId) AS RoomCount,
                    (SELECT COUNT(*) FROM dbo.RoomVerifications rv INNER JOIN dbo.Rooms r2 ON r2.RoomId = rv.RoomId WHERE r2.OwnerUserId = u.UserId AND rv.IsAccurate = 1) AS VerifiedMatchCount,
                    (SELECT COUNT(*) FROM dbo.RoomReports rep INNER JOIN dbo.Rooms r3 ON r3.RoomId = rep.RoomId WHERE r3.OwnerUserId = u.UserId AND rep.ReportStatus = N'OPEN') AS OpenReportCount
                FROM dbo.Users u
                ORDER BY CASE u.Role WHEN N'ADMIN' THEN 0 WHEN N'LANDLORD' THEN 1 ELSE 2 END, u.UserId
                """)).ToList();

            var reports = (await db.QueryAsync<AdminReportRowDto>("""
                SELECT
                    rep.ReportId, rep.RoomId, r.RoomCode, r.Title AS RoomTitle, r.OwnerUserId,
                    owner.FullName AS OwnerName, owner.PenaltyCount AS OwnerPenaltyCount,
                    rep.Reason, rep.Details, rep.ReportStatus, rep.ResolutionType, rep.CreatedAt,
                    ISNULL(u.FullName, N'Khách vãng lai') AS ReporterName,
                    COALESCE(NULLIF(owner.ZaloPhone, N''), owner.Phone) AS OwnerPhone,
                    COALESCE(NULLIF(u.ZaloPhone, N''), u.Phone) AS ReporterPhone,
                    r.ApprovalStatus AS RoomApprovalStatus
                FROM dbo.RoomReports rep
                INNER JOIN dbo.Rooms r ON r.RoomId = rep.RoomId
                INNER JOIN dbo.Users owner ON owner.UserId = r.OwnerUserId
                LEFT JOIN dbo.Users u ON u.UserId = rep.ReporterUserId
                ORDER BY CASE rep.ReportStatus WHEN N'OPEN' THEN 0 ELSE 1 END, rep.CreatedAt DESC
                """)).ToList();

            var inquiries = (await db.QueryAsync<AdminInquiryRowDto>("""
                SELECT TOP 100
                    zi.InquiryId, zi.RoomId, r.RoomCode, r.Title AS RoomTitle,
                    owner.FullName AS OwnerName,
                    zi.CustomerName, zi.CustomerPhone,
                    zi.EstimatedMonthlyTotal, zi.Channel, zi.LeadStatus, zi.AppointmentNote, zi.CreatedAt
                FROM dbo.ZaloInquiries zi
                INNER JOIN dbo.Rooms r ON r.RoomId = zi.RoomId
                INNER JOIN dbo.Users owner ON owner.UserId = r.OwnerUserId
                ORDER BY zi.CreatedAt DESC
                """)).ToList();

            var passwordResetRequests = (await db.QueryAsync<PasswordResetRequestDto>("""
                SELECT TOP 30
                    pr.RequestId, pr.UserId, pr.Identifier,
                    u.FullName AS UserFullName, u.Email AS UserEmail, u.Role AS UserRole,
                    pr.Note, pr.Status, pr.CreatedAt, pr.ResolvedAt
                FROM dbo.PasswordResetRequests pr
                LEFT JOIN dbo.Users u ON u.UserId = pr.UserId
                ORDER BY CASE pr.Status WHEN N'OPEN' THEN 0 ELSE 1 END, pr.CreatedAt DESC
                """)).ToList();

            var logs = (await db.QueryAsync<AdminLogRowDto>("""
                SELECT TOP 50
                    l.LogId, l.RoomId, r.RoomCode, l.OldStatus, l.NewStatus, l.ChangedAt, l.Note,
                    ISNULL(u.FullName, N'Hệ thống') AS ActorName
                FROM dbo.StatusChangeLogs l
                INNER JOIN dbo.Rooms r ON r.RoomId = l.RoomId
                LEFT JOIN dbo.Users u ON u.UserId = l.ActorUserId
                ORDER BY l.ChangedAt DESC
                """)).ToList();

            var landmarkStats = (await db.QueryAsync<LandmarkStatRowDto>("""
                SELECT
                    l.LandmarkId, l.Name, l.ShortName,
                    COUNT(r.RoomId) AS TotalRooms,
                    ISNULL(SUM(CASE WHEN r.Status = N'AVAILABLE' AND r.ApprovalStatus = N'APPROVED' AND owner.IsActive = 1 THEN 1 ELSE 0 END), 0) AS AvailableRooms,
                    ISNULL(SUM(r.ViewCount), 0) AS TotalViews,
                    (SELECT COUNT(*) FROM dbo.ZaloInquiries zi INNER JOIN dbo.Rooms r2 ON r2.RoomId = zi.RoomId WHERE r2.PrimaryLandmarkId = l.LandmarkId) AS TotalInquiries
                FROM dbo.Landmarks l
                LEFT JOIN dbo.Rooms r ON r.PrimaryLandmarkId = l.LandmarkId
                LEFT JOIN dbo.Users owner ON owner.UserId = r.OwnerUserId
                GROUP BY l.LandmarkId, l.Name, l.ShortName, l.SortOrder
                ORDER BY l.SortOrder
                """)).ToList();

            var tenants = (await db.QueryAsync<AdminTenantRowDto>("""
                SELECT TOP 150
                    rt.TenantLeaseId, rt.RoomId, r.RoomCode, r.Title AS RoomTitle,
                    r.OwnerUserId, owner.FullName AS OwnerName,
                    rt.TenantName, rt.TenantPhone, rt.MoveInDate, rt.LeaseEndDate,
                    rt.DepositPaid, r.MonthlyPrice, rt.LastElecIndex, rt.LastWaterIndex,
                    rt.IsActive, rt.UpdatedAt
                FROM dbo.RoomTenants rt
                INNER JOIN dbo.Rooms r ON r.RoomId = rt.RoomId
                INNER JOIN dbo.Users owner ON owner.UserId = r.OwnerUserId
                WHERE rt.IsActive = 1
                ORDER BY rt.UpdatedAt DESC
                """)).ToList();

            var bills = (await db.QueryAsync<AdminBillRowDto>("""
                SELECT TOP 200
                    mb.BillId, mb.RoomId, r.RoomCode,
                    r.OwnerUserId, owner.FullName AS OwnerName,
                    mb.BillingMonth, mb.TenantName, mb.TenantPhone,
                    mb.BaseRent, mb.ElecAmount, mb.WaterAmount, mb.FixedFees, mb.ExtraFee,
                    mb.TotalAmount, mb.IsPaid, mb.PaidAt, mb.Note, mb.CreatedAt
                FROM dbo.MonthlyBills mb
                INNER JOIN dbo.Rooms r ON r.RoomId = mb.RoomId
                INNER JOIN dbo.Users owner ON owner.UserId = r.OwnerUserId
                ORDER BY mb.IsPaid ASC, mb.CreatedAt DESC
                """)).ToList();

            var settingsRows = (await db.QueryAsync<(string SettingKey, string SettingValue)>(
                "SELECT SettingKey, SettingValue FROM dbo.AdminSettings")).ToList();
            string GetSetting(string k, string fb) =>
                settingsRows.FirstOrDefault(s => s.SettingKey == k).SettingValue ?? fb;
            var siteConfig = new
            {
                heroNotice = GetSetting("HERO_NOTICE", "Mùa nhập học & tuyển dụng 2026: 100% phòng công khai minh bạch giá điện nước & Phiếu chốt giá trước khi cọc."),
                spotlightRoomCode = RoomQueries.NormalizeRoomCode(GetSetting("SPOTLIGHT_ROOM_CODE", "#P102")),
                defaultZaloPhone = GetSetting("DEFAULT_ZALO_PHONE", "0901002026"),
                defaultContactName = GetSetting("DEFAULT_CONTACT_NAME", "Nexus Điều Phối Tư Vấn (Pilot)")
            };

            return Results.Ok(new { stats, rooms = allRooms, users, reports, inquiries, tenants, bills, passwordResetRequests, logs, landmarkStats, siteConfig });
        });

        group.MapPatch("/rooms/{roomId:int}/approval", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            ApprovalUpdateRequest req) =>
        {
            var (err, user) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var status = (req.ApprovalStatus ?? string.Empty).Trim().ToUpperInvariant();
            if (status != "APPROVED" && status != "PENDING" && status != "REJECTED")
            {
                return Results.BadRequest(new { message = "Trạng thái duyệt phải là APPROVED, PENDING hoặc REJECTED." });
            }

            var reasonText = string.IsNullOrWhiteSpace(req.Reason) ? null : req.Reason.Trim();
            var storedReason = status == "REJECTED"
                ? (reasonText ?? "Admin tạm ẩn tin — vui lòng rà soát giá thuê và hình ảnh thực tế")
                : null;

            var rows = await db.ExecuteAsync(
                "UPDATE dbo.Rooms SET ApprovalStatus = @Status, RejectionReason = @RejectionReason, UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                new { Status = status, RejectionReason = storedReason, RoomId = roomId });

            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy phòng." });

            var logNote = reasonText is not null
                ? $"Admin cập nhật kiểm duyệt: {status} — Lý do: {reasonText}"
                : $"Admin cập nhật kiểm duyệt: {status}";

            await db.ExecuteAsync(
                "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) SELECT RoomId, @ActorId, Status, Status, @Note FROM dbo.Rooms WHERE RoomId = @RoomId",
                new { RoomId = roomId, ActorId = user!.UserId, Note = logNote });

            return Results.Ok(new { roomId, approvalStatus = status, reason = storedReason });
        });

        // Dedicated ADMIN room management endpoints (separate from Landlord self-portal)
        group.MapPost("/rooms", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            UpsertRoomRequest req) =>
        {
            var (err, admin) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;
            return await RoomMutations.CreateRoomAsync(db, admin!.UserId, "ADMIN", req, webRoot);
        });

        group.MapPut("/rooms/{roomId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpsertRoomRequest req) =>
        {
            var (err, admin) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;
            return await RoomMutations.UpdateRoomAsync(db, admin!.UserId, "ADMIN", roomId, req, webRoot);
        });

        group.MapPatch("/rooms/{roomId:int}/status", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId,
            UpdateStatusRequest req) =>
        {
            var (err, admin) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;
            return await RoomMutations.ToggleStatusAsync(db, admin!.UserId, "ADMIN", roomId, req);
        });

        group.MapDelete("/rooms/{roomId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int roomId) =>
        {
            var (err, admin) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;
            return await RoomMutations.DeleteRoomAsync(db, admin!.UserId, "ADMIN", roomId);
        });

        group.MapPatch("/users/{userId:int}/status", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int userId,
            UserStatusUpdateRequest req) =>
        {
            var (err, actor) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            if (actor!.UserId == userId && req.IsActive == false)
            {
                return Results.BadRequest(new { message = "Không thể tự khóa tài khoản Admin đang đăng nhập." });
            }

            var rows = await db.ExecuteAsync("""
                UPDATE dbo.Users
                SET IsActive = COALESCE(@IsActive, IsActive),
                    IsVerified = COALESCE(@IsVerified, IsVerified)
                WHERE UserId = @UserId
                """,
                new { req.IsActive, req.IsVerified, UserId = userId });

            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy tài khoản." });
            return Results.Ok(new { updated = true });
        });

        group.MapPost("/users", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            AdminCreateUserRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var fullName = (req.FullName ?? string.Empty).Trim();
            var email = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
            var phone = (req.Phone ?? string.Empty).Trim();
            var role = (req.Role ?? "CUSTOMER").Trim().ToUpperInvariant();
            if (role != "CUSTOMER" && role != "LANDLORD" && role != "ADMIN") role = "CUSTOMER";

            if (string.IsNullOrWhiteSpace(fullName) || !RoomQueries.IsValidEmail(email) || !RoomQueries.IsValidVnPhone(phone) || (req.Password?.Length ?? 0) < 6)
            {
                return Results.BadRequest(new { message = "Vui lòng nhập họ tên, email hợp lệ, SĐT đúng 10 số bắt đầu bằng 0 và mật khẩu ≥ 6 ký tự." });
            }

            var zaloPhoneVal = string.IsNullOrWhiteSpace(req.ZaloPhone) ? phone : req.ZaloPhone.Trim();
            if (!RoomQueries.IsValidVnPhone(zaloPhoneVal))
            {
                return Results.BadRequest(new { message = "Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            string? hashedPin = null;
            if (role == "LANDLORD" || role == "ADMIN")
            {
                var rawPin = string.IsNullOrWhiteSpace(req.QuickPin) ? "2026" : req.QuickPin.Trim();
                if (!RoomQueries.IsValidQuickPin(rawPin))
                    return Results.BadRequest(new { message = "Mã PIN nhanh phải gồm đúng 4 chữ số." });
                hashedPin = SecurityService.HashPassword(rawPin);
            }

            var dup = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Users WHERE LOWER(Email) = @Email OR Phone = @Phone",
                new { Email = email, Phone = phone });
            if (dup > 0)
            {
                return Results.Conflict(new { message = "Email hoặc số điện thoại này đã tồn tại." });
            }

            var hash = SecurityService.HashPassword(req.Password!);

            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.Users (FullName, Email, Phone, PasswordHash, Role, ZaloPhone, QuickPin, IsVerified, IsActive)
                OUTPUT INSERTED.UserId
                VALUES (@FullName, @Email, @Phone, @PasswordHash, @Role, @ZaloPhone, @QuickPin, @IsVerified, 1)
                """,
                new
                {
                    FullName = fullName,
                    Email = email,
                    Phone = phone,
                    PasswordHash = hash,
                    Role = role,
                    ZaloPhone = zaloPhoneVal,
                    QuickPin = hashedPin,
                    req.IsVerified
                });

            return Results.Created($"/api/admin/users/{newId}", new { userId = newId });
        });

        group.MapPut("/users/{userId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int userId,
            AdminUpdateUserRequest req) =>
        {
            var (err, actor) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var fullName = (req.FullName ?? string.Empty).Trim();
            var email = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
            var phone = (req.Phone ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(fullName) || !RoomQueries.IsValidEmail(email))
            {
                return Results.BadRequest(new { message = "Họ tên và Email hợp lệ không được để trống." });
            }
            var role = (req.Role ?? "CUSTOMER").Trim().ToUpperInvariant();
            if (role != "CUSTOMER" && role != "LANDLORD" && role != "ADMIN") role = "CUSTOMER";

            if (actor!.UserId == userId && (!req.IsActive || role != "ADMIN"))
            {
                return Results.BadRequest(new { message = "Không thể tự khóa hoặc hạ quyền Admin đang đăng nhập." });
            }

            if (!RoomQueries.IsValidVnPhone(phone))
            {
                return Results.BadRequest(new { message = "Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            var zaloPhoneVal = string.IsNullOrWhiteSpace(req.ZaloPhone) ? phone : req.ZaloPhone.Trim();
            if (!RoomQueries.IsValidVnPhone(zaloPhoneVal))
            {
                return Results.BadRequest(new { message = "Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            if (role == "CUSTOMER")
            {
                var ownedRooms = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Rooms WHERE OwnerUserId = @UserId", new { UserId = userId });
                if (ownedRooms > 0)
                {
                    return Results.Conflict(new { message = $"Tài khoản này đang sở hữu {ownedRooms} phòng trọ, không thể chuyển về Khách thuê." });
                }
            }

            string? hashedPin = null;
            if (!string.IsNullOrWhiteSpace(req.QuickPin))
            {
                var trimmed = req.QuickPin.Trim();
                if (!RoomQueries.IsValidQuickPin(trimmed))
                {
                    return Results.BadRequest(new { message = "Mã PIN nhanh phải gồm đúng 4 chữ số." });
                }
                if (role == "LANDLORD" || role == "ADMIN")
                {
                    hashedPin = SecurityService.HashPassword(trimmed);
                }
            }

            var dup = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Users WHERE (LOWER(Email) = @Email OR Phone = @Phone) AND UserId <> @UserId",
                new { Email = email, Phone = phone, UserId = userId });
            if (dup > 0)
            {
                return Results.Conflict(new { message = "Email hoặc SĐT đã thuộc về tài khoản khác." });
            }

            var updatedRows = await db.ExecuteAsync("""
                UPDATE dbo.Users
                SET FullName = @FullName,
                    Email = @Email,
                    Phone = @Phone,
                    Role = @Role,
                    ZaloPhone = @ZaloPhone,
                    QuickPin = CASE WHEN @Role = N'CUSTOMER' THEN NULL ELSE COALESCE(@QuickPin, QuickPin) END,
                    IsVerified = @IsVerified,
                    IsActive = @IsActive
                WHERE UserId = @UserId
                """,
                new
                {
                    UserId = userId,
                    FullName = fullName,
                    Email = email,
                    Phone = phone,
                    Role = role,
                    ZaloPhone = zaloPhoneVal,
                    QuickPin = hashedPin,
                    req.IsVerified,
                    req.IsActive
                });

            if (updatedRows == 0) return Results.NotFound(new { message = "Không tìm thấy tài khoản." });

            if (role == "LANDLORD")
            {
                await db.ExecuteAsync(
                    "UPDATE dbo.Rooms SET ZaloPhone = @ZaloPhone, UpdatedAt = SYSDATETIME() WHERE OwnerUserId = @UserId",
                    new { ZaloPhone = zaloPhoneVal, UserId = userId });
            }

            return Results.Ok(new { updated = true });
        });

        group.MapPatch("/users/{userId:int}/password", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int userId,
            AdminResetPasswordRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.NewPassword) || req.NewPassword.Length < 6)
            {
                return Results.BadRequest(new { message = "Mật khẩu mới phải có ít nhất 6 ký tự." });
            }

            var targetRole = await db.QuerySingleOrDefaultAsync<string>(
                "SELECT Role FROM dbo.Users WHERE UserId = @UserId",
                new { UserId = userId });
            if (targetRole is null) return Results.NotFound(new { message = "Không tìm thấy tài khoản." });

            var hash = SecurityService.HashPassword(req.NewPassword);
            string? hashedPin = null;
            if (!string.IsNullOrWhiteSpace(req.NewQuickPin))
            {
                var trimmedPin = req.NewQuickPin.Trim();
                if (!RoomQueries.IsValidQuickPin(trimmedPin))
                {
                    return Results.BadRequest(new { message = "Mã PIN nhanh phải gồm đúng 4 chữ số." });
                }
                if (targetRole == "LANDLORD" || targetRole == "ADMIN")
                {
                    hashedPin = SecurityService.HashPassword(trimmedPin);
                }
            }

            await db.ExecuteAsync("""
                UPDATE dbo.Users
                SET PasswordHash = @Hash,
                    QuickPin = COALESCE(@QuickPin, QuickPin)
                WHERE UserId = @UserId
                """,
                new { Hash = hash, QuickPin = hashedPin, UserId = userId });

            security.ClearPinFailures(userId);

            await db.ExecuteAsync("""
                UPDATE dbo.PasswordResetRequests
                SET Status = N'RESOLVED', ResolvedAt = SYSDATETIME()
                WHERE UserId = @UserId AND Status = N'OPEN'
                """,
                new { UserId = userId });

            return Results.Ok(new { updated = true, message = "Đã cập nhật mật khẩu mới thành công." });
        });

        group.MapPatch("/password-requests/{requestId:int}/resolve", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int requestId) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var rows = await db.ExecuteAsync("""
                UPDATE dbo.PasswordResetRequests
                SET Status = N'RESOLVED', ResolvedAt = SYSDATETIME()
                WHERE RequestId = @RequestId
                """,
                new { RequestId = requestId });

            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy yêu cầu đặt lại mật khẩu." });
            return Results.Ok(new { resolved = true });
        });

        group.MapDelete("/users/{userId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int userId) =>
        {
            var (err, actor) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            if (actor!.UserId == userId)
            {
                return Results.BadRequest(new { message = "Không thể xóa tài khoản Admin đang đăng nhập." });
            }

            var ownedRooms = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Rooms WHERE OwnerUserId = @UserId", new { UserId = userId });
            if (ownedRooms > 0)
            {
                return Results.Conflict(new { message = $"Tài khoản này đang sở hữu {ownedRooms} phòng trọ. Vui lòng xóa hoặc chuyển phòng trước." });
            }

            await db.ExecuteAsync("UPDATE dbo.ZaloInquiries SET CustomerUserId = NULL WHERE CustomerUserId = @UserId", new { UserId = userId });
            await db.ExecuteAsync("UPDATE dbo.RoomReports SET ReporterUserId = NULL WHERE ReporterUserId = @UserId", new { UserId = userId });
            await db.ExecuteAsync("UPDATE dbo.RoomVerifications SET VerifierUserId = NULL WHERE VerifierUserId = @UserId", new { UserId = userId });
            await db.ExecuteAsync("UPDATE dbo.StatusChangeLogs SET ActorUserId = NULL WHERE ActorUserId = @UserId", new { UserId = userId });
            var rows = await db.ExecuteAsync("DELETE FROM dbo.Users WHERE UserId = @UserId", new { UserId = userId });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy tài khoản." });
            return Results.Ok(new { deleted = true });
        });

        group.MapPatch("/reports/{reportId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int reportId,
            ReportStatusUpdateRequest req) =>
        {
            var (err, admin) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var reportInfo = await db.QuerySingleOrDefaultAsync<(int ReportId, int RoomId, int OwnerUserId, string ReportStatus, string? ResolutionType, string RoomCode, string Reason)?>(
                """
                SELECT rep.ReportId, rep.RoomId, r.OwnerUserId, rep.ReportStatus, rep.ResolutionType, r.RoomCode, rep.Reason
                FROM dbo.RoomReports rep
                INNER JOIN dbo.Rooms r ON r.RoomId = rep.RoomId
                WHERE rep.ReportId = @ReportId
                """,
                new { ReportId = reportId });

            if (reportInfo is null) return Results.NotFound(new { message = "Không tìm thấy báo cáo." });

            var next = req.ReportStatus?.Trim().ToUpperInvariant() == "RESOLVED" ? "RESOLVED" : "OPEN";
            var resolutionType = next == "RESOLVED"
                ? (req.ConfirmViolation == true ? "VIOLATION_PENALIZED" : "VERIFIED_VALID")
                : null;

            await db.ExecuteAsync(
                "UPDATE dbo.RoomReports SET ReportStatus = @Status, ResolutionType = @ResolutionType WHERE ReportId = @ReportId",
                new { Status = next, ResolutionType = resolutionType, ReportId = reportId });

            if (next == "RESOLVED" && req.ConfirmViolation == true && reportInfo.Value.ReportStatus != "RESOLVED" && reportInfo.Value.ResolutionType != "VIOLATION_PENALIZED")
            {
                await db.ExecuteAsync(
                    "UPDATE dbo.Users SET PenaltyCount = PenaltyCount + 1 WHERE UserId = @OwnerId",
                    new { OwnerId = reportInfo.Value.OwnerUserId });

                if (req.HideRoom == true)
                {
                    var rejectMsg = $"Vi phạm phản ánh ({reportInfo.Value.Reason}) — Admin trừ 15đ uy tín & ẩn tin, vui lòng sửa đúng thực tế";
                    await db.ExecuteAsync(
                        "UPDATE dbo.Rooms SET ApprovalStatus = N'REJECTED', RejectionReason = @Reason, UpdatedAt = SYSDATETIME() WHERE RoomId = @RoomId",
                        new { RoomId = reportInfo.Value.RoomId, Reason = rejectMsg });
                }

                await db.ExecuteAsync(
                    "INSERT INTO dbo.StatusChangeLogs (RoomId, ActorUserId, OldStatus, NewStatus, Note) SELECT RoomId, @ActorId, Status, Status, @Note FROM dbo.Rooms WHERE RoomId = @RoomId",
                    new
                    {
                        RoomId = reportInfo.Value.RoomId,
                        ActorId = admin!.UserId,
                        Note = req.HideRoom == true
                            ? $"Admin xác nhận chủ báo sai tin ({reportInfo.Value.RoomCode}) → Trừ 15đ uy tín & ẩn tin (REJECTED)"
                            : $"Admin xác nhận phản ánh sai tin ({reportInfo.Value.RoomCode}) → Trừ 15đ uy tín chủ trọ"
                    });
            }

            return Results.Ok(new { reportId, reportStatus = next, resolutionType });
        });

        group.MapPost("/wards", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            AdminCreateWardRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var name = (req.Name ?? string.Empty).Trim();
            var district = (req.District ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(district))
            {
                return Results.BadRequest(new { message = "Vui lòng nhập tên phường/xã và quận/huyện." });
            }

            var dup = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Wards WHERE LOWER(Name) = LOWER(@Name)", new { Name = name });
            if (dup > 0) return Results.Conflict(new { message = $"Khu vực '{name}' đã tồn tại." });

            var nextOrder = await db.QuerySingleAsync<int>("SELECT ISNULL(MAX(SortOrder), 0) + 1 FROM dbo.Wards");
            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.Wards (Name, District, IsFilterFeatured, SortOrder)
                OUTPUT INSERTED.WardId
                VALUES (@Name, @District, @IsFilterFeatured, @SortOrder)
                """,
                new { Name = name, District = district, req.IsFilterFeatured, SortOrder = nextOrder });

            return Results.Created($"/api/admin/wards/{newId}", new { wardId = newId });
        });

        group.MapPut("/wards/{wardId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int wardId,
            AdminCreateWardRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var name = (req.Name ?? string.Empty).Trim();
            var district = (req.District ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(district))
                return Results.BadRequest(new { message = "Vui lòng nhập tên phường/xã và quận/huyện." });

            var dup = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Wards WHERE LOWER(Name) = LOWER(@Name) AND WardId <> @WardId",
                new { Name = name, WardId = wardId });
            if (dup > 0) return Results.Conflict(new { message = $"Khu vực '{name}' đã tồn tại." });

            var rows = await db.ExecuteAsync("""
                UPDATE dbo.Wards
                SET Name = @Name, District = @District, IsFilterFeatured = @IsFilterFeatured
                WHERE WardId = @WardId
                """,
                new { WardId = wardId, Name = name, District = district, req.IsFilterFeatured });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy khu vực." });
            return Results.Ok(new { updated = true });
        });

        group.MapDelete("/wards/{wardId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int wardId) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var roomCount = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Rooms WHERE WardId = @WardId", new { WardId = wardId });
            var lmCount = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Landmarks WHERE WardId = @WardId", new { WardId = wardId });
            if (roomCount > 0 || lmCount > 0)
            {
                return Results.Conflict(new { message = $"Không thể xóa vì đang có {roomCount} phòng và {lmCount} điểm mốc thuộc khu vực này." });
            }

            var rows = await db.ExecuteAsync("DELETE FROM dbo.Wards WHERE WardId = @WardId", new { WardId = wardId });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy khu vực." });
            return Results.Ok(new { deleted = true });
        });

        group.MapPost("/landmarks", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            AdminCreateLandmarkRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var name = (req.Name ?? string.Empty).Trim();
            var shortName = string.IsNullOrWhiteSpace(req.ShortName) ? name : req.ShortName.Trim();
            var subtitle = string.IsNullOrWhiteSpace(req.Subtitle) ? "Khu vực mở rộng mới" : req.Subtitle.Trim();
            if (string.IsNullOrWhiteSpace(name)) return Results.BadRequest(new { message = "Vui lòng nhập tên điểm mốc." });

            var wardExists = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Wards WHERE WardId = @WardId", new { req.WardId });
            if (wardExists == 0) return Results.BadRequest(new { message = "Khu vực / Phường được chọn không tồn tại." });

            var cat = (req.Category ?? "AREA").Trim().ToUpperInvariant();
            if (cat != "UNIVERSITY" && cat != "INDUSTRIAL_ZONE" && cat != "AREA") cat = "AREA";
            var icon = string.IsNullOrWhiteSpace(req.IconName) ? (cat == "UNIVERSITY" ? "GraduationCap" : cat == "INDUSTRIAL_ZONE" ? "Factory" : "MapPin") : req.IconName.Trim();

            var rawSlug = new string(shortName.ToLowerInvariant().Select(c => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ? c : '-').ToArray()).Trim('-');
            while (rawSlug.Contains("--")) rawSlug = rawSlug.Replace("--", "-");
            if (string.IsNullOrWhiteSpace(rawSlug)) rawSlug = "landmark";
            if (rawSlug.Length > 70) rawSlug = rawSlug[..70].TrimEnd('-');
            var slug = $"{rawSlug}-{Guid.NewGuid().ToString("N")[..6]}";
            var nextOrder = await db.QuerySingleAsync<int>("SELECT ISNULL(MAX(SortOrder), 0) + 1 FROM dbo.Landmarks");

            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.Landmarks (Slug, Name, ShortName, Subtitle, Category, IconName, WardId, SortOrder)
                OUTPUT INSERTED.LandmarkId
                VALUES (@Slug, @Name, @ShortName, @Subtitle, @Category, @IconName, @WardId, @SortOrder)
                """,
                new { Slug = slug, Name = name, ShortName = shortName, Subtitle = subtitle, Category = cat, IconName = icon, req.WardId, SortOrder = nextOrder });

            return Results.Created($"/api/admin/landmarks/{newId}", new { landmarkId = newId });
        });

        group.MapPut("/landmarks/{landmarkId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int landmarkId,
            AdminCreateLandmarkRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var name = (req.Name ?? string.Empty).Trim();
            var shortName = string.IsNullOrWhiteSpace(req.ShortName) ? name : req.ShortName.Trim();
            var subtitle = string.IsNullOrWhiteSpace(req.Subtitle) ? "Khu vực mở rộng" : req.Subtitle.Trim();
            if (string.IsNullOrWhiteSpace(name)) return Results.BadRequest(new { message = "Vui lòng nhập tên điểm mốc." });

            var wardExists = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Wards WHERE WardId = @WardId", new { req.WardId });
            if (wardExists == 0) return Results.BadRequest(new { message = "Khu vực / Phường được chọn không tồn tại." });

            var cat = (req.Category ?? "AREA").Trim().ToUpperInvariant();
            if (cat != "UNIVERSITY" && cat != "INDUSTRIAL_ZONE" && cat != "AREA") cat = "AREA";
            var icon = string.IsNullOrWhiteSpace(req.IconName) ? (cat == "UNIVERSITY" ? "GraduationCap" : cat == "INDUSTRIAL_ZONE" ? "Factory" : "MapPin") : req.IconName.Trim();

            var rows = await db.ExecuteAsync("""
                UPDATE dbo.Landmarks
                SET Name = @Name, ShortName = @ShortName, Subtitle = @Subtitle, Category = @Category, IconName = @IconName, WardId = @WardId
                WHERE LandmarkId = @LandmarkId
                """,
                new { LandmarkId = landmarkId, Name = name, ShortName = shortName, Subtitle = subtitle, Category = cat, IconName = icon, req.WardId });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy điểm mốc." });
            return Results.Ok(new { updated = true });
        });

        group.MapDelete("/landmarks/{landmarkId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int landmarkId) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var roomCount = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Rooms WHERE PrimaryLandmarkId = @Id", new { Id = landmarkId });
            if (roomCount > 0)
            {
                return Results.Conflict(new { message = $"Không thể xóa vì đang có {roomCount} phòng gắn với điểm mốc này." });
            }

            await db.ExecuteAsync("DELETE FROM dbo.RoomLandmarks WHERE LandmarkId = @Id", new { Id = landmarkId });
            var rows = await db.ExecuteAsync("DELETE FROM dbo.Landmarks WHERE LandmarkId = @Id", new { Id = landmarkId });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy điểm mốc." });
            return Results.Ok(new { deleted = true });
        });

        // CRUD for Amenities
        group.MapPost("/amenities", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            AdminUpsertAmenityRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var label = (req.Label ?? string.Empty).Trim();
            var rawCode = (req.Code ?? string.Empty).Trim().ToUpperInvariant();
            var code = new string(rawCode.Select(c => char.IsLetterOrDigit(c) ? c : '_').ToArray()).Trim('_');
            if (string.IsNullOrWhiteSpace(label) || code.Length < 2)
                return Results.BadRequest(new { message = "Vui lòng nhập tên tiện ích và mã tiện ích hợp lệ (VD: AIR_CONDITIONER)." });

            var dup = await db.QuerySingleAsync<int>("SELECT COUNT(1) FROM dbo.Amenities WHERE UPPER(Code) = @Code", new { Code = code });
            if (dup > 0) return Results.Conflict(new { message = $"Mã tiện ích '{code}' đã tồn tại." });

            var icon = string.IsNullOrWhiteSpace(req.IconName) ? "Check" : req.IconName.Trim();
            var nextOrder = await db.QuerySingleAsync<int>("SELECT ISNULL(MAX(SortOrder), 0) + 1 FROM dbo.Amenities");
            var newId = await db.QuerySingleAsync<int>("""
                INSERT INTO dbo.Amenities (Code, Label, IconName, IsFilterable, SortOrder)
                OUTPUT INSERTED.AmenityId
                VALUES (@Code, @Label, @IconName, @IsFilterable, @SortOrder)
                """,
                new { Code = code, Label = label, IconName = icon, req.IsFilterable, SortOrder = nextOrder });

            return Results.Created($"/api/admin/amenities/{newId}", new { amenityId = newId });
        });

        group.MapPut("/amenities/{amenityId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int amenityId,
            AdminUpsertAmenityRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var label = (req.Label ?? string.Empty).Trim();
            var rawCode = (req.Code ?? string.Empty).Trim().ToUpperInvariant();
            var code = new string(rawCode.Select(c => char.IsLetterOrDigit(c) ? c : '_').ToArray()).Trim('_');
            if (string.IsNullOrWhiteSpace(label) || code.Length < 2)
                return Results.BadRequest(new { message = "Vui lòng nhập tên tiện ích và mã tiện ích hợp lệ." });

            var dup = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Amenities WHERE UPPER(Code) = @Code AND AmenityId <> @Id",
                new { Code = code, Id = amenityId });
            if (dup > 0) return Results.Conflict(new { message = $"Mã tiện ích '{code}' đã tồn tại." });

            var icon = string.IsNullOrWhiteSpace(req.IconName) ? "Check" : req.IconName.Trim();
            var rows = await db.ExecuteAsync("""
                UPDATE dbo.Amenities
                SET Code = @Code, Label = @Label, IconName = @IconName, IsFilterable = @IsFilterable
                WHERE AmenityId = @Id
                """,
                new { Id = amenityId, Code = code, Label = label, IconName = icon, req.IsFilterable });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy tiện ích." });
            return Results.Ok(new { updated = true });
        });

        group.MapDelete("/amenities/{amenityId:int}", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            int amenityId) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var rows = await db.ExecuteAsync("DELETE FROM dbo.Amenities WHERE AmenityId = @Id", new { Id = amenityId });
            if (rows == 0) return Results.NotFound(new { message = "Không tìm thấy tiện ích." });
            return Results.Ok(new { deleted = true });
        });

        group.MapPut("/settings", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            AdminUpdateSettingsRequest req) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            if (!string.IsNullOrWhiteSpace(req.DefaultZaloPhone) && !RoomQueries.IsValidVnPhone(req.DefaultZaloPhone))
            {
                return Results.BadRequest(new { message = "Số Zalo điều phối mặc định phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            var pairs = new (string Key, string? Value)[]
            {
                ("HERO_NOTICE", req.HeroNotice?.Trim() ?? string.Empty),
                ("SPOTLIGHT_ROOM_CODE", string.IsNullOrWhiteSpace(req.SpotlightRoomCode) ? "#P102" : RoomQueries.NormalizeRoomCode(req.SpotlightRoomCode)),
                ("DEFAULT_ZALO_PHONE", req.DefaultZaloPhone?.Trim()),
                ("DEFAULT_CONTACT_NAME", req.DefaultContactName?.Trim())
            };

            foreach (var (k, v) in pairs)
            {
                if (v is null) continue;
                await db.ExecuteAsync("""
                    IF EXISTS (SELECT 1 FROM dbo.AdminSettings WHERE SettingKey = @Key)
                        UPDATE dbo.AdminSettings SET SettingValue = @Val, UpdatedAt = SYSDATETIME() WHERE SettingKey = @Key
                    ELSE
                        INSERT INTO dbo.AdminSettings (SettingKey, SettingValue) VALUES (@Key, @Val)
                    """,
                    new { Key = k, Val = v });
            }

            return Results.Ok(new { updated = true });
        });

        group.MapGet("/analytics", async (
            HttpContext ctx,
            IDbConnection db,
            SecurityService security,
            string? range) =>
        {
            var (err, _) = await security.RequireRoleAsync(ctx, db, "ADMIN");
            if (err is not null) return err;

            var normalizedRange = (range ?? "24h").Trim().ToLowerInvariant();
            var hoursBack = normalizedRange switch
            {
                "30d" => 24 * 30,
                "7d" => 24 * 7,
                _ => 24
            };
            if (normalizedRange != "7d" && normalizedRange != "30d")
            {
                normalizedRange = "24h";
            }

            var summary = await db.QuerySingleAsync<VisitorAnalyticsSummaryDto>("""
                SELECT
                    (SELECT COUNT(*) FROM dbo.VisitorSessions WHERE IsClosed = 0 AND DeviceType <> N'Bot' AND LastSeenAt >= DATEADD(SECOND, -90, SYSDATETIME())) AS OnlineNow,
                    (SELECT COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) FROM dbo.VisitorSessions WHERE IsClosed = 0 AND DeviceType <> N'Bot' AND LastSeenAt >= DATEADD(SECOND, -90, SYSDATETIME())) AS OnlineDevices,
                    (SELECT COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) FROM dbo.VisitorSessions WHERE IsClosed = 0 AND DeviceType <> N'Bot' AND IsTabVisible = 1 AND LastSeenAt >= DATEADD(SECOND, -90, SYSDATETIME())) AS ActiveViewingNow,
                    (SELECT COUNT(DISTINCT COALESCE(NULLIF(s.DeviceId, N''), s.SessionId)) FROM dbo.VisitorSessions s WHERE s.IsClosed = 0 AND s.DeviceType <> N'Bot' AND s.IsTabVisible = 0 AND s.LastSeenAt >= DATEADD(SECOND, -90, SYSDATETIME()) AND NOT EXISTS (SELECT 1 FROM dbo.VisitorSessions s2 WHERE COALESCE(NULLIF(s2.DeviceId, N''), s2.SessionId) = COALESCE(NULLIF(s.DeviceId, N''), s.SessionId) AND s2.IsClosed = 0 AND s2.DeviceType <> N'Bot' AND s2.IsTabVisible = 1 AND s2.LastSeenAt >= DATEADD(SECOND, -90, SYSDATETIME()))) AS IdleHangingNow,
                    (SELECT COUNT(*) FROM dbo.VisitorLogs WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= CAST(SYSDATETIME() AS DATE)) AS TodayVisits,
                    (SELECT COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) FROM dbo.VisitorLogs WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= CAST(SYSDATETIME() AS DATE)) AS TodayUniqueSessions,
                    (SELECT COUNT(*) FROM dbo.VisitorLogs WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())) AS RangeVisits,
                    (SELECT COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) FROM dbo.VisitorLogs WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())) AS RangeUniqueSessions,
                    (SELECT COUNT(*) FROM dbo.VisitorLogs WHERE DeviceType <> N'Bot' AND PageName <> N'admin') AS TotalAllTimeVisits,
                    (SELECT COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) FROM dbo.VisitorLogs WHERE DeviceType <> N'Bot' AND PageName <> N'admin') AS TotalUniqueDevicesAllTime,
                    (SELECT COUNT(*) FROM dbo.VisitorLogs WHERE DeviceType = N'Bot' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())) AS BotHitsRange
                """,
                new { HoursBack = hoursBack });

            var onlineByDevice = (await db.QueryAsync<AnalyticsCountDto>("""
                SELECT DeviceType AS Name, COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) AS Count
                FROM dbo.VisitorSessions
                WHERE IsClosed = 0 AND DeviceType <> N'Bot' AND LastSeenAt >= DATEADD(SECOND, -90, SYSDATETIME())
                GROUP BY DeviceType
                ORDER BY COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) DESC
                """)).ToList();

            var byDevice = (await db.QueryAsync<AnalyticsBreakdownDto>("""
                SELECT DeviceType AS Name, COUNT(*) AS Visits, COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) AS UniqueSessions
                FROM dbo.VisitorLogs
                WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())
                GROUP BY DeviceType
                ORDER BY COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) DESC, COUNT(*) DESC
                """,
                new { HoursBack = hoursBack })).ToList();

            var byOs = (await db.QueryAsync<AnalyticsBreakdownDto>("""
                SELECT OsName AS Name, COUNT(*) AS Visits, COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) AS UniqueSessions
                FROM dbo.VisitorLogs
                WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())
                GROUP BY OsName
                ORDER BY COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) DESC, COUNT(*) DESC
                """,
                new { HoursBack = hoursBack })).ToList();

            var byBrowser = (await db.QueryAsync<AnalyticsBreakdownDto>("""
                SELECT BrowserName AS Name, COUNT(*) AS Visits, COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) AS UniqueSessions
                FROM dbo.VisitorLogs
                WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())
                GROUP BY BrowserName
                ORDER BY COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) DESC, COUNT(*) DESC
                """,
                new { HoursBack = hoursBack })).ToList();

            var topPages = (await db.QueryAsync<AnalyticsTopPageDto>("""
                SELECT TOP 8
                    PageName,
                    ISNULL(RoomCode, N'') AS RoomCode,
                    COUNT(*) AS Visits,
                    COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) AS UniqueSessions
                FROM dbo.VisitorLogs
                WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -@HoursBack, SYSDATETIME())
                GROUP BY PageName, ISNULL(RoomCode, N'')
                ORDER BY COUNT(*) DESC
                """,
                new { HoursBack = hoursBack })).ToList();

            var hourlyTrend = (await db.QueryAsync<AnalyticsHourlyDto>("""
                SELECT
                    RIGHT('0' + CAST(DATEPART(HOUR, VisitedAt) AS VARCHAR(2)), 2) + ':00' AS HourLabel,
                    COUNT(*) AS Visits,
                    COUNT(DISTINCT COALESCE(NULLIF(DeviceId, N''), SessionId)) AS UniqueSessions
                FROM dbo.VisitorLogs
                WHERE DeviceType <> N'Bot' AND PageName <> N'admin' AND VisitedAt >= DATEADD(HOUR, -24, SYSDATETIME())
                GROUP BY
                    DATEPART(YEAR, VisitedAt),
                    DATEPART(MONTH, VisitedAt),
                    DATEPART(DAY, VisitedAt),
                    DATEPART(HOUR, VisitedAt)
                ORDER BY
                    DATEPART(YEAR, VisitedAt) ASC,
                    DATEPART(MONTH, VisitedAt) ASC,
                    DATEPART(DAY, VisitedAt) ASC,
                    DATEPART(HOUR, VisitedAt) ASC
                """)).ToList();

            return Results.Ok(new
            {
                range = normalizedRange,
                generatedAt = DateTime.Now,
                summary,
                onlineByDevice,
                byDevice,
                byOs,
                byBrowser,
                topPages,
                hourlyTrend
            });
        });
    }
}
