using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Dapper;

namespace NexusServer.Auth;

public sealed record TokenPayload(int UserId, string Role, string Email, string FullName, long Exp);

public sealed class SecurityService
{
    private readonly byte[] _secretKey;

    public SecurityService(IConfiguration config)
    {
        var secret = config["Security:TokenSecret"]
            ?? "NexusBienHoaVinhCuu-DefaultDevSecret-ChangeInProd-2026!";
        _secretKey = Encoding.UTF8.GetBytes(secret);
    }

    public static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(
            password,
            salt,
            100_000,
            HashAlgorithmName.SHA256,
            32);
        return $"{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    public static bool VerifyPassword(string password, string storedHash)
    {
        if (string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(storedHash))
            return false;

        var parts = storedHash.Split(':');
        if (parts.Length != 2) return false;

        try
        {
            var salt = Convert.FromBase64String(parts[0]);
            var expectedHash = Convert.FromBase64String(parts[1]);
            var actualHash = Rfc2898DeriveBytes.Pbkdf2(
                password,
                salt,
                100_000,
                HashAlgorithmName.SHA256,
                32);
            return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
        }
        catch
        {
            return false;
        }
    }

    public string CreateToken(AuthUserDto user)
    {
        var headerJson = JsonSerializer.Serialize(new { alg = "HS256", typ = "JWT" });
        var exp = DateTimeOffset.UtcNow.AddHours(12).ToUnixTimeSeconds();
        var payloadJson = JsonSerializer.Serialize(new TokenPayload(
            user.UserId,
            user.Role,
            user.Email,
            user.FullName,
            exp));

        var headerB64 = Base64UrlEncode(Encoding.UTF8.GetBytes(headerJson));
        var payloadB64 = Base64UrlEncode(Encoding.UTF8.GetBytes(payloadJson));
        var signingInput = $"{headerB64}.{payloadB64}";

        using var hmac = new HMACSHA256(_secretKey);
        var signature = hmac.ComputeHash(Encoding.UTF8.GetBytes(signingInput));
        return $"{signingInput}.{Base64UrlEncode(signature)}";
    }

    public TokenPayload? ValidateToken(HttpContext ctx)
    {
        var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var token = authHeader["Bearer ".Length..].Trim();
        var parts = token.Split('.');
        if (parts.Length != 3) return null;

        try
        {
            var signingInput = $"{parts[0]}.{parts[1]}";
            using var hmac = new HMACSHA256(_secretKey);
            var expectedSig = hmac.ComputeHash(Encoding.UTF8.GetBytes(signingInput));
            var providedSig = Base64UrlDecode(parts[2]);

            if (!CryptographicOperations.FixedTimeEquals(expectedSig, providedSig))
                return null;

            var payloadBytes = Base64UrlDecode(parts[1]);
            var payload = JsonSerializer.Deserialize<TokenPayload>(payloadBytes);
            if (payload is null) return null;

            var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            if (payload.Exp < now) return null;

            return payload;
        }
        catch
        {
            return null;
        }
    }

    public IResult? RequireRole(HttpContext ctx, out TokenPayload? user, params string[] allowedRoles)
    {
        user = ValidateToken(ctx);
        if (user is null)
        {
            return Results.Json(new { message = "Vui lòng đăng nhập để sử dụng chức năng này." }, statusCode: 401);
        }

        if (allowedRoles.Length > 0 && !allowedRoles.Contains(user.Role, StringComparer.OrdinalIgnoreCase))
        {
            return Results.Json(new { message = "Bạn không có quyền truy cập chức năng này." }, statusCode: 403);
        }

        return null;
    }

    public async Task<TokenPayload?> ResolveLiveUserAsync(HttpContext ctx, IDbConnection db)
    {
        var tokenUser = ValidateToken(ctx);
        if (tokenUser is null) return null;

        var live = await db.QuerySingleOrDefaultAsync<(int UserId, string Role, string Email, string FullName, bool IsActive)?>(
            "SELECT UserId, Role, Email, FullName, IsActive FROM dbo.Users WHERE UserId = @UserId",
            new { tokenUser.UserId });

        if (live is null || !live.Value.IsActive) return null;
        return new TokenPayload(live.Value.UserId, live.Value.Role, live.Value.Email, live.Value.FullName, tokenUser.Exp);
    }

    public async Task<(IResult? Error, TokenPayload? User)> RequireRoleAsync(
        HttpContext ctx,
        IDbConnection db,
        params string[] allowedRoles)
    {
        var tokenUser = ValidateToken(ctx);
        if (tokenUser is null)
        {
            return (Results.Json(new { message = "Vui lòng đăng nhập để sử dụng chức năng này." }, statusCode: 401), null);
        }

        var live = await db.QuerySingleOrDefaultAsync<(int UserId, string Role, string Email, string FullName, bool IsActive)?>(
            "SELECT UserId, Role, Email, FullName, IsActive FROM dbo.Users WHERE UserId = @UserId",
            new { tokenUser.UserId });

        if (live is null)
        {
            return (Results.Json(new { message = "Phiên đăng nhập không còn hợp lệ." }, statusCode: 401), null);
        }

        if (!live.Value.IsActive)
        {
            return (Results.Json(new { message = "Tài khoản này đang bị tạm khóa bởi quản trị viên." }, statusCode: 403), null);
        }

        if (allowedRoles.Length > 0 && !allowedRoles.Contains(live.Value.Role, StringComparer.OrdinalIgnoreCase))
        {
            return (Results.Json(new { message = "Bạn không có quyền truy cập chức năng này." }, statusCode: 403), null);
        }

        return (null, new TokenPayload(live.Value.UserId, live.Value.Role, live.Value.Email, live.Value.FullName, tokenUser.Exp));
    }

    private static string Base64UrlEncode(byte[] input)
        => Convert.ToBase64String(input).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }
}

