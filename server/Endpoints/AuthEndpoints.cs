using System.Data;
using Dapper;
using NexusServer.Auth;
using NexusServer.Data;

namespace NexusServer.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapPost("/login", async (IDbConnection db, SecurityService security, LoginRequest req) =>
        {
            var rawId = (req.Identifier ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(rawId) || string.IsNullOrWhiteSpace(req.Password))
            {
                return Results.BadRequest(new { message = "Vui lòng nhập email/số điện thoại và mật khẩu." });
            }

            var cleanDigits = new string(rawId.Where(char.IsDigit).ToArray());
            var altPhone = cleanDigits.Length == 9 ? "0" + cleanDigits : cleanDigits;
            var aliasEmail = rawId.Contains('@') ? rawId : rawId + "@nexus.vn";

            var row = await db.QuerySingleOrDefaultAsync<(
                int UserId, string FullName, string Email, string Phone, string PasswordHash,
                string Role, string? ZaloPhone, string? QuickPin, bool IsVerified, bool IsActive,
                string? BankBin, string? BankAccountNo, string? BankAccountName)?>(
                """
                SELECT UserId, FullName, Email, Phone, PasswordHash, Role, ZaloPhone, QuickPin,
                       IsVerified, IsActive, BankBin, BankAccountNo, BankAccountName
                FROM dbo.Users
                WHERE LOWER(Email) = LOWER(@Id)
                   OR LOWER(Email) = LOWER(@AliasEmail)
                   OR Phone = @Id
                   OR (@CleanPhone <> '' AND (Phone = @CleanPhone OR Phone = @AltPhone))
                """,
                new { Id = rawId, AliasEmail = aliasEmail, CleanPhone = cleanDigits, AltPhone = altPhone });

            if (row is null || !SecurityService.VerifyPassword(req.Password, row.Value.PasswordHash))
            {
                return Results.Json(new { message = "Email/SĐT hoặc mật khẩu không chính xác." }, statusCode: 401);
            }

            if (!row.Value.IsActive)
            {
                return Results.Json(new { message = "Tài khoản này đang bị tạm khóa bởi quản trị viên." }, statusCode: 403);
            }

            var user = new AuthUserDto(
                row.Value.UserId,
                row.Value.FullName,
                row.Value.Email,
                row.Value.Phone,
                row.Value.Role,
                row.Value.ZaloPhone,
                row.Value.IsVerified,
                row.Value.IsActive,
                !string.IsNullOrWhiteSpace(row.Value.QuickPin),
                row.Value.BankBin,
                row.Value.BankAccountNo,
                row.Value.BankAccountName
            );

            var token = security.CreateToken(user);
            return Results.Ok(new { token, user });
        });

        group.MapPost("/register", async (IDbConnection db, SecurityService security, RegisterRequest req) =>
        {
            var fullName = (req.FullName ?? string.Empty).Trim();
            var email = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
            var phone = (req.Phone ?? string.Empty).Trim();
            var role = (req.Role ?? "CUSTOMER").Trim().ToUpperInvariant();

            if (string.IsNullOrWhiteSpace(fullName) || !RoomQueries.IsValidEmail(email) || !RoomQueries.IsValidVnPhone(phone) || (req.Password?.Length ?? 0) < 6)
            {
                return Results.BadRequest(new { message = "Vui lòng nhập họ tên, email hợp lệ, SĐT đúng 10 số bắt đầu bằng 0 và mật khẩu ≥ 6 ký tự." });
            }

            var zaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? phone : req.ZaloPhone.Trim();
            if (!RoomQueries.IsValidVnPhone(zaloPhone))
            {
                return Results.BadRequest(new { message = "Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            // Security: Never allow self-registration as ADMIN
            if (role != "CUSTOMER" && role != "LANDLORD")
            {
                role = "CUSTOMER";
            }

            string? hashedPin = null;
            if (role == "LANDLORD")
            {
                var rawPin = string.IsNullOrWhiteSpace(req.QuickPin) ? "2026" : req.QuickPin.Trim();
                if (!RoomQueries.IsValidQuickPin(rawPin))
                {
                    return Results.BadRequest(new { message = "Mã PIN nhanh phải gồm đúng 4 chữ số." });
                }
                hashedPin = SecurityService.HashPassword(rawPin);
            }

            var exists = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Users WHERE LOWER(Email) = @Email OR Phone = @Phone",
                new { Email = email, Phone = phone });

            if (exists > 0)
            {
                return Results.Conflict(new { message = "Email hoặc số điện thoại này đã được đăng ký." });
            }

            var hash = SecurityService.HashPassword(req.Password!);

            // New landlords start unverified until Admin verifies them (their rooms go PENDING)
            var isVerified = role == "CUSTOMER";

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
                    ZaloPhone = zaloPhone,
                    QuickPin = hashedPin,
                    IsVerified = isVerified
                });

            var user = new AuthUserDto(newId, fullName, email, phone, role, zaloPhone, isVerified, true, hashedPin is not null);
            var token = security.CreateToken(user);
            return Results.Created($"/api/auth/me", new { token, user });
        });

        group.MapGet("/me", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db);
            if (err is not null) return err;

            var row = await db.QuerySingleOrDefaultAsync<(
                int UserId, string FullName, string Email, string Phone, string Role,
                string? ZaloPhone, string? QuickPin, bool IsVerified, bool IsActive,
                string? BankBin, string? BankAccountNo, string? BankAccountName)?>(
                """
                SELECT UserId, FullName, Email, Phone, Role, ZaloPhone, QuickPin,
                       IsVerified, IsActive, BankBin, BankAccountNo, BankAccountName
                FROM dbo.Users WHERE UserId = @UserId
                """,
                new { payload!.UserId });

            if (row is null || !row.Value.IsActive)
            {
                return Results.Json(new { message = "Phiên đăng nhập không còn hợp lệ." }, statusCode: 401);
            }

            var user = new AuthUserDto(
                row.Value.UserId,
                row.Value.FullName,
                row.Value.Email,
                row.Value.Phone,
                row.Value.Role,
                row.Value.ZaloPhone,
                row.Value.IsVerified,
                row.Value.IsActive,
                !string.IsNullOrWhiteSpace(row.Value.QuickPin),
                row.Value.BankBin,
                row.Value.BankAccountNo,
                row.Value.BankAccountName
            );
            return Results.Ok(new { user });
        });

        // Self-service password change for any authenticated role
        group.MapPost("/change-password", async (HttpContext ctx, IDbConnection db, SecurityService security, ChangePasswordRequest req) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db);
            if (err is not null) return err;

            if (string.IsNullOrWhiteSpace(req.CurrentPassword) || string.IsNullOrWhiteSpace(req.NewPassword) || req.NewPassword.Length < 6)
            {
                return Results.BadRequest(new { message = "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới từ 6 ký tự trở lên." });
            }

            var currentHash = await db.QuerySingleOrDefaultAsync<string>(
                "SELECT PasswordHash FROM dbo.Users WHERE UserId = @UserId",
                new { payload!.UserId });

            if (currentHash is null || !SecurityService.VerifyPassword(req.CurrentPassword, currentHash))
            {
                return Results.Json(new { message = "Mật khẩu hiện tại không chính xác." }, statusCode: 401);
            }

            var nextHash = SecurityService.HashPassword(req.NewPassword);
            await db.ExecuteAsync(
                "UPDATE dbo.Users SET PasswordHash = @Hash WHERE UserId = @UserId",
                new { Hash = nextHash, payload.UserId });

            return Results.Ok(new { updated = true, message = "Đã đổi mật khẩu thành công." });
        });

        // Forgot password request -> routed to Admin queue without leaking whether account exists
        group.MapPost("/forgot-password", async (IDbConnection db, ForgotPasswordRequest req) =>
        {
            var identifier = (req.Identifier ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(identifier) || identifier.Length < 4)
            {
                return Results.BadRequest(new { message = "Vui lòng nhập Email hoặc Số điện thoại tài khoản." });
            }

            var cleanDigits = new string(identifier.Where(char.IsDigit).ToArray());
            var matchedUserId = await db.QuerySingleOrDefaultAsync<int?>(
                """
                SELECT TOP 1 UserId FROM dbo.Users
                WHERE LOWER(Email) = LOWER(@Id) OR Phone = @Id OR (@Digits <> '' AND Phone = @Digits)
                """,
                new { Id = identifier, Digits = cleanDigits });

            var dupOpen = await db.QuerySingleAsync<int>(
                """
                SELECT COUNT(1) FROM dbo.PasswordResetRequests
                WHERE Status = N'OPEN' AND LOWER(Identifier) = LOWER(@Id)
                  AND CreatedAt >= DATEADD(MINUTE, -30, SYSDATETIME())
                """,
                new { Id = identifier });

            if (dupOpen == 0)
            {
                await db.ExecuteAsync(
                    """
                    INSERT INTO dbo.PasswordResetRequests (UserId, Identifier, Note, Status)
                    VALUES (@UserId, @Identifier, @Note, N'OPEN')
                    """,
                    new
                    {
                        UserId = matchedUserId,
                        Identifier = identifier.Length > 150 ? identifier[..150] : identifier,
                        Note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim()[..Math.Min(300, req.Note.Trim().Length)]
                    });
            }

            return Results.Ok(new
            {
                submitted = true,
                message = "Đã gửi yêu cầu hỗ trợ đặt lại mật khẩu tới Quản trị viên Nexus. Vui lòng giữ liên lạc qua SĐT/Zalo đã đăng ký."
            });
        });

        // Quick 4-digit PIN verification ONLY for already authenticated LANDLORD / ADMIN (with lockout)
        group.MapPost("/verify-pin", async (HttpContext ctx, IDbConnection db, SecurityService security, PinVerifyRequest req) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            if (security.IsPinLockedOut(payload!.UserId, out var remaining))
            {
                var mins = Math.Max(1, (int)Math.Ceiling(remaining.TotalMinutes));
                return Results.Json(
                    new { valid = false, message = $"Nhập sai PIN quá 5 lần. Vui lòng thử lại sau {mins} phút hoặc đăng xuất đăng nhập lại." },
                    statusCode: 429);
            }

            var pin = (req.Pin ?? string.Empty).Trim();
            if (!RoomQueries.IsValidQuickPin(pin))
            {
                return Results.BadRequest(new { valid = false, message = "Vui lòng nhập đủ 4 chữ số mã PIN." });
            }

            var expectedPin = await db.QuerySingleOrDefaultAsync<string>(
                "SELECT QuickPin FROM dbo.Users WHERE UserId = @UserId", new { payload.UserId });

            var stored = string.IsNullOrWhiteSpace(expectedPin) ? "2026" : expectedPin;
            if (!SecurityService.VerifyQuickPinSecret(pin, stored))
            {
                var left = security.RecordPinFailure(payload.UserId);
                return Results.Json(
                    new { valid = false, message = left > 0 ? $"Mã PIN không chính xác (còn {left} lần thử)." : "Nhập sai PIN quá 5 lần. Đã tạm khóa 15 phút." },
                    statusCode: 401);
            }

            security.ClearPinFailures(payload.UserId);

            // Upgrade legacy unhashed PIN to PBKDF2 transparently
            if (!stored.Contains(':'))
            {
                await db.ExecuteAsync(
                    "UPDATE dbo.Users SET QuickPin = @HashedPin WHERE UserId = @UserId",
                    new { HashedPin = SecurityService.HashPassword(pin), payload.UserId });
            }

            return Results.Ok(new { valid = true, message = "Đã mở khóa thao tác nhanh 1 chạm." });
        });

        group.MapPatch("/profile", async (HttpContext ctx, IDbConnection db, SecurityService security, ProfileUpdateRequest req) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db);
            if (err is not null) return err;

            string? hashedPin = null;
            if (!string.IsNullOrWhiteSpace(req.QuickPin))
            {
                var trimmedPin = req.QuickPin.Trim();
                if (!RoomQueries.IsValidQuickPin(trimmedPin))
                {
                    return Results.BadRequest(new { message = "Mã PIN nhanh phải gồm đúng 4 chữ số." });
                }
                if (payload!.Role == "LANDLORD" || payload.Role == "ADMIN")
                {
                    hashedPin = SecurityService.HashPassword(trimmedPin);
                }
            }

            var fullName = string.IsNullOrWhiteSpace(req.FullName) ? null : req.FullName.Trim();
            var zaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? null : req.ZaloPhone.Trim();
            if (zaloPhone is not null && !RoomQueries.IsValidVnPhone(zaloPhone))
            {
                return Results.BadRequest(new { message = "Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            var updateBank = payload!.Role == "LANDLORD" && (req.BankBin is not null || req.BankAccountNo is not null || req.BankAccountName is not null);
            var bankBin = string.IsNullOrWhiteSpace(req.BankBin) ? null : req.BankBin.Trim();
            var bankAccNo = string.IsNullOrWhiteSpace(req.BankAccountNo) ? null : new string(req.BankAccountNo.Where(char.IsLetterOrDigit).ToArray());
            var bankAccName = string.IsNullOrWhiteSpace(req.BankAccountName) ? null : req.BankAccountName.Trim().ToUpperInvariant();

            await db.ExecuteAsync("""
                UPDATE dbo.Users
                SET FullName = COALESCE(@FullName, FullName),
                    ZaloPhone = COALESCE(@ZaloPhone, ZaloPhone),
                    QuickPin = COALESCE(@QuickPin, QuickPin),
                    BankBin = CASE WHEN @UpdateBank = 1 THEN @BankBin ELSE BankBin END,
                    BankAccountNo = CASE WHEN @UpdateBank = 1 THEN @BankAccountNo ELSE BankAccountNo END,
                    BankAccountName = CASE WHEN @UpdateBank = 1 THEN @BankAccountName ELSE BankAccountName END
                WHERE UserId = @UserId
                """,
                new
                {
                    UserId = payload.UserId,
                    FullName = fullName,
                    ZaloPhone = zaloPhone,
                    QuickPin = hashedPin,
                    UpdateBank = updateBank ? 1 : 0,
                    BankBin = bankBin,
                    BankAccountNo = bankAccNo,
                    BankAccountName = bankAccName
                });

            if (payload.Role == "LANDLORD" && (zaloPhone is not null || fullName is not null))
            {
                await db.ExecuteAsync("""
                    UPDATE dbo.Rooms
                    SET ZaloPhone = COALESCE(@ZaloPhone, ZaloPhone),
                        ContactName = COALESCE(@FullName, ContactName),
                        UpdatedAt = SYSDATETIME()
                    WHERE OwnerUserId = @UserId
                    """,
                    new { ZaloPhone = zaloPhone, FullName = fullName, UserId = payload.UserId });
            }

            var row = await db.QuerySingleAsync<(
                int UserId, string FullName, string Email, string Phone, string Role,
                string? ZaloPhone, string? QuickPin, bool IsVerified, bool IsActive,
                string? BankBin, string? BankAccountNo, string? BankAccountName)>(
                """
                SELECT UserId, FullName, Email, Phone, Role, ZaloPhone, QuickPin,
                       IsVerified, IsActive, BankBin, BankAccountNo, BankAccountName
                FROM dbo.Users WHERE UserId = @UserId
                """,
                new { payload.UserId });

            var user = new AuthUserDto(
                row.UserId, row.FullName, row.Email, row.Phone, row.Role,
                row.ZaloPhone, row.IsVerified, row.IsActive, !string.IsNullOrWhiteSpace(row.QuickPin),
                row.BankBin, row.BankAccountNo, row.BankAccountName);
            return Results.Ok(new { user });
        });
    }
}
