using System.Data;
using Dapper;
using NexusServer.Auth;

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

            var row = await db.QuerySingleOrDefaultAsync<(int UserId, string FullName, string Email, string Phone, string PasswordHash, string Role, string? ZaloPhone, string? QuickPin, bool IsVerified, bool IsActive)?>(
                """
                SELECT UserId, FullName, Email, Phone, PasswordHash, Role, ZaloPhone, QuickPin, IsVerified, IsActive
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
                !string.IsNullOrWhiteSpace(row.Value.QuickPin)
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

            if (string.IsNullOrWhiteSpace(fullName) || string.IsNullOrWhiteSpace(email) || !NexusServer.Data.RoomQueries.IsValidVnPhone(phone) || (req.Password?.Length ?? 0) < 6)
            {
                return Results.BadRequest(new { message = "Vui lòng nhập họ tên, email, SĐT đúng 10 số bắt đầu bằng 0 và mật khẩu ≥ 6 ký tự." });
            }

            // Security: Never allow self-registration as ADMIN
            if (role != "CUSTOMER" && role != "LANDLORD")
            {
                role = "CUSTOMER";
            }

            var exists = await db.QuerySingleAsync<int>(
                "SELECT COUNT(1) FROM dbo.Users WHERE LOWER(Email) = @Email OR Phone = @Phone",
                new { Email = email, Phone = phone });

            if (exists > 0)
            {
                return Results.Conflict(new { message = "Email hoặc số điện thoại này đã được đăng ký." });
            }

            var hash = SecurityService.HashPassword(req.Password!);
            var zaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? phone : req.ZaloPhone.Trim();
            var pin = role == "LANDLORD" && !string.IsNullOrWhiteSpace(req.QuickPin) && req.QuickPin.Trim().Length == 4
                ? req.QuickPin.Trim()
                : (role == "LANDLORD" ? "2026" : null);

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
                    QuickPin = pin,
                    IsVerified = isVerified
                });

            var user = new AuthUserDto(newId, fullName, email, phone, role, zaloPhone, isVerified, true, pin is not null);
            var token = security.CreateToken(user);
            return Results.Created($"/api/auth/me", new { token, user });
        });

        group.MapGet("/me", async (HttpContext ctx, IDbConnection db, SecurityService security) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db);
            if (err is not null) return err;

            var row = await db.QuerySingleOrDefaultAsync<(int UserId, string FullName, string Email, string Phone, string Role, string? ZaloPhone, string? QuickPin, bool IsVerified, bool IsActive)?>(
                "SELECT UserId, FullName, Email, Phone, Role, ZaloPhone, QuickPin, IsVerified, IsActive FROM dbo.Users WHERE UserId = @UserId",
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
                !string.IsNullOrWhiteSpace(row.Value.QuickPin)
            );
            return Results.Ok(new { user });
        });

        // Quick 4-digit PIN verification ONLY for already authenticated LANDLORD / ADMIN
        group.MapPost("/verify-pin", async (HttpContext ctx, IDbConnection db, SecurityService security, PinVerifyRequest req) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db, "LANDLORD", "ADMIN");
            if (err is not null) return err;

            var pin = (req.Pin ?? string.Empty).Trim();
            if (pin.Length != 4)
            {
                return Results.BadRequest(new { valid = false, message = "Vui lòng nhập đủ 4 chữ số mã PIN." });
            }

            var expectedPin = await db.QuerySingleOrDefaultAsync<string>(
                "SELECT QuickPin FROM dbo.Users WHERE UserId = @UserId", new { payload!.UserId });

            if (!string.Equals(pin, expectedPin ?? "2026", StringComparison.Ordinal))
            {
                return Results.Json(new { valid = false, message = "Mã PIN không chính xác." }, statusCode: 401);
            }

            return Results.Ok(new { valid = true, message = "Đã mở khóa thao tác nhanh 1 chạm." });
        });

        group.MapPatch("/profile", async (HttpContext ctx, IDbConnection db, SecurityService security, ProfileUpdateRequest req) =>
        {
            var (err, payload) = await security.RequireRoleAsync(ctx, db);
            if (err is not null) return err;

            string? pin = null;
            if (!string.IsNullOrWhiteSpace(req.QuickPin))
            {
                var trimmedPin = req.QuickPin.Trim();
                if (trimmedPin.Length != 4 || !trimmedPin.All(char.IsDigit))
                {
                    return Results.BadRequest(new { message = "Mã PIN nhanh phải gồm đúng 4 chữ số." });
                }
                pin = trimmedPin;
            }

            var fullName = string.IsNullOrWhiteSpace(req.FullName) ? null : req.FullName.Trim();
            var zaloPhone = string.IsNullOrWhiteSpace(req.ZaloPhone) ? null : req.ZaloPhone.Trim();
            if (zaloPhone is not null && !NexusServer.Data.RoomQueries.IsValidVnPhone(zaloPhone))
            {
                return Results.BadRequest(new { message = "Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng 0." });
            }

            await db.ExecuteAsync("""
                UPDATE dbo.Users
                SET FullName = COALESCE(@FullName, FullName),
                    ZaloPhone = COALESCE(@ZaloPhone, ZaloPhone),
                    QuickPin = COALESCE(@QuickPin, QuickPin)
                WHERE UserId = @UserId
                """,
                new
                {
                    UserId = payload!.UserId,
                    FullName = fullName,
                    ZaloPhone = zaloPhone,
                    QuickPin = (payload.Role == "LANDLORD" || payload.Role == "ADMIN") ? pin : null
                });

            if (payload.Role == "LANDLORD" && zaloPhone is not null)
            {
                await db.ExecuteAsync(
                    "UPDATE dbo.Rooms SET ZaloPhone = @ZaloPhone, UpdatedAt = SYSDATETIME() WHERE OwnerUserId = @UserId",
                    new { ZaloPhone = zaloPhone, UserId = payload.UserId });
            }

            var row = await db.QuerySingleAsync<(int UserId, string FullName, string Email, string Phone, string Role, string? ZaloPhone, string? QuickPin, bool IsVerified, bool IsActive)>(
                "SELECT UserId, FullName, Email, Phone, Role, ZaloPhone, QuickPin, IsVerified, IsActive FROM dbo.Users WHERE UserId = @UserId",
                new { payload.UserId });

            var user = new AuthUserDto(
                row.UserId, row.FullName, row.Email, row.Phone, row.Role,
                row.ZaloPhone, row.IsVerified, row.IsActive, !string.IsNullOrWhiteSpace(row.QuickPin));
            return Results.Ok(new { user });
        });
    }
}

