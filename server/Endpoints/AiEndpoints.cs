using System.Collections.Concurrent;
using System.Data;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using NexusServer.Auth;

namespace NexusServer.Endpoints;

public sealed record AiChatTurn(string Role, string Text);

public sealed record AiChatRequest(
    string Message,
    List<AiChatTurn>? History,
    string? CurrentPage = null);

public static class AiEndpoints
{
    private static readonly ConcurrentDictionary<string, (int Count, DateTimeOffset WindowStart)> RateLimits = new();
    private static readonly Regex RoomCodeRegex = new(@"#P\d{2,4}", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private static string? ResolveGeminiApiKey(IConfiguration config)
    {
        var envKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY")?.Trim();
        if (!string.IsNullOrWhiteSpace(envKey)) return envKey;

        var cfgKey = config["Gemini:ApiKey"]?.Trim();
        if (!string.IsNullOrWhiteSpace(cfgKey)) return cfgKey;

        try
        {
            var localPath = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "NexusPhongTro",
                "gemini.key");
            if (File.Exists(localPath))
            {
                var fileKey = File.ReadAllText(localPath).Trim();
                if (!string.IsNullOrWhiteSpace(fileKey)) return fileKey;
            }
        }
        catch
        {
            // ignore file read issues
        }

        return null;
    }

    private static bool CheckRateLimit(string ip)
    {
        var now = DateTimeOffset.UtcNow;
        var entry = RateLimits.AddOrUpdate(
            ip,
            _ => (1, now),
            (_, cur) => now - cur.WindowStart > TimeSpan.FromMinutes(1)
                ? (1, now)
                : (cur.Count + 1, cur.WindowStart));
        return entry.Count <= 20;
    }

    public static void MapAiEndpoints(this WebApplication app)
    {
        app.MapPost("/api/ai/chat", async (
            HttpContext ctx,
            AiChatRequest req,
            IDbConnection db,
            SecurityService security,
            IConfiguration config,
            IHttpClientFactory httpFactory) =>
        {
            var message = (req.Message ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(message))
                return Results.BadRequest(new { message = "Vui lòng nhập nội dung câu hỏi." });
            if (message.Length > 800)
                message = message[..800];

            var clientIp = ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
            if (!CheckRateLimit(clientIp))
                return Results.StatusCode(StatusCodes.Status429TooManyRequests);

            var apiKey = ResolveGeminiApiKey(config);
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return Results.Ok(new
                {
                    fallback = true,
                    reply = "",
                    recommendedRoomCodes = Array.Empty<string>(),
                    source = "unconfigured"
                });
            }

            var user = await security.ResolveLiveUserAsync(ctx, db);
            var role = user?.Role ?? "GUEST";

            var catalogRows = (await db.QueryAsync("""
                SELECT TOP 45
                    r.RoomCode, r.Title, r.Status, r.MonthlyPrice, r.ElectricityPrice, r.WaterPrice, r.WaterBillingType,
                    r.AreaSqm, r.DistanceMeters, w.Name AS WardName, l.ShortName AS LandmarkShortName,
                    ISNULL((
                        SELECT STRING_AGG(a.Label, N', ')
                        FROM dbo.RoomAmenities ra
                        INNER JOIN dbo.Amenities a ON a.AmenityId = ra.AmenityId
                        WHERE ra.RoomId = r.RoomId
                    ), N'') AS AmenitiesText
                FROM dbo.Rooms r
                INNER JOIN dbo.Users u ON u.UserId = r.OwnerUserId
                INNER JOIN dbo.Wards w ON w.WardId = r.WardId
                INNER JOIN dbo.Landmarks l ON l.LandmarkId = r.PrimaryLandmarkId
                WHERE r.ApprovalStatus = N'APPROVED' AND u.IsActive = 1
                ORDER BY CASE WHEN r.Status = N'AVAILABLE' THEN 0 ELSE 1 END, r.UpdatedAt DESC
                """)).ToList();

            var sbCatalog = new StringBuilder();
            foreach (var r in catalogRows)
            {
                var statusLabel = string.Equals((string)r.Status, "AVAILABLE", StringComparison.OrdinalIgnoreCase)
                    ? "Còn trống"
                    : "Đã cọc";
                var waterUnit = string.Equals((string)r.WaterBillingType, "PER_PERSON", StringComparison.OrdinalIgnoreCase)
                    ? "đ/người"
                    : "đ/m3";
                sbCatalog.AppendLine(
                    $"- {r.RoomCode} [{statusLabel}] | {r.Title} | {r.WardName} | gần {r.LandmarkShortName} ({r.DistanceMeters}m) | " +
                    $"Giá {r.MonthlyPrice:N0}đ | {r.AreaSqm}m2 | Điện {r.ElectricityPrice:N0}đ, Nước {r.WaterPrice:N0}{waterUnit} | Tiện ích: {r.AmenitiesText}");
            }

            var systemInstruction = $"""
                Bạn là Trợ lý AI chính thức của hệ thống **Phòng Trọ Nexus** (khu vực Biên Hòa, Đồng Nai & vùng lân cận).
                Vai trò người dùng hiện tại: {role}. Trang hiện tại: {req.CurrentPage ?? "chung"}.

                Nguyên tắc trả lời:
                1. Luôn trả lời bằng tiếng Việt tự nhiên, ngắn gọn, rõ ràng, thực tế (tối đa ~180 từ trừ khi người dùng hỏi chi tiết).
                2. CHỈ gợi ý các phòng có thật trong danh sách dữ liệu bên dưới — tuyệt đối không bịa mã phòng, giá hay địa chỉ.
                3. Ưu tiên tuyệt đối phòng [Còn trống]. Khi gợi ý phòng, LUÔN viết rõ mã phòng dạng `#P102` (có dấu `#`) kèm giá, khu vực và 1 lý do phù hợp để giao diện tự gắn thẻ phòng cho khách bấm xem.
                4. Khi khách hỏi tổng chi phí tháng, giải thích nhanh cách tính: Giá phòng + Điện + Nước + phí cố định, và nhắc khách dùng Phiếu chốt giá cọc trước khi đặt cọc, không chuyển khoản trước khi xem phòng.
                5. Nếu là LANDLORD (Chủ trọ): hỗ trợ viết mô tả phòng, tham khảo giá thị trường từ danh sách, hướng dẫn chốt hóa đơn tháng & cấu hình VietQR.
                6. Nếu là ADMIN: hỗ trợ tổng hợp nhanh danh sách, kiểm duyệt tin & xử lý báo cáo.

                DANH SÁCH PHÒNG THỰC TẾ TRÊN HỆ THỐNG:
                {sbCatalog}
                """;

            var contents = new List<object>();
            if (req.History is { Count: > 0 })
            {
                foreach (var turn in req.History.TakeLast(8))
                {
                    var text = (turn.Text ?? string.Empty).Trim();
                    if (string.IsNullOrWhiteSpace(text)) continue;
                    var geminiRole = string.Equals(turn.Role, "model", StringComparison.OrdinalIgnoreCase)
                        || string.Equals(turn.Role, "assistant", StringComparison.OrdinalIgnoreCase)
                        ? "model"
                        : "user";
                    contents.Add(new
                    {
                        role = geminiRole,
                        parts = new[] { new { text = text.Length > 800 ? text[..800] : text } }
                    });
                }
            }
            contents.Add(new
            {
                role = "user",
                parts = new[] { new { text = message } }
            });

            var model = Environment.GetEnvironmentVariable("GEMINI_MODEL")?.Trim();
            if (string.IsNullOrWhiteSpace(model))
                model = config["Gemini:Model"]?.Trim();
            if (string.IsNullOrWhiteSpace(model))
                model = "gemini-3-flash-preview";

            var payload = new
            {
                system_instruction = new
                {
                    parts = new[] { new { text = systemInstruction } }
                },
                contents,
                generationConfig = new
                {
                    temperature = 0.4,
                    maxOutputTokens = 2048,
                    thinkingConfig = new { thinkingLevel = "LOW" }
                }
            };

            try
            {
                var client = httpFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(25);
                var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent?key={Uri.EscapeDataString(apiKey)}";
                using var httpReq = new HttpRequestMessage(HttpMethod.Post, endpoint)
                {
                    Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
                };
                using var httpResp = await client.SendAsync(httpReq, ctx.RequestAborted);
                if (!httpResp.IsSuccessStatusCode)
                {
                    return Results.Ok(new
                    {
                        fallback = true,
                        reply = "",
                        recommendedRoomCodes = Array.Empty<string>(),
                        source = "upstream_error"
                    });
                }

                await using var stream = await httpResp.Content.ReadAsStreamAsync(ctx.RequestAborted);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ctx.RequestAborted);

                var replyBuilder = new StringBuilder();
                if (doc.RootElement.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0)
                {
                    var parts = candidates[0].GetProperty("content").GetProperty("parts");
                    foreach (var p in parts.EnumerateArray())
                    {
                        if (p.TryGetProperty("text", out var t))
                            replyBuilder.Append(t.GetString());
                    }
                }

                var reply = replyBuilder.ToString().Trim();
                if (string.IsNullOrWhiteSpace(reply))
                {
                    return Results.Ok(new
                    {
                        fallback = true,
                        reply = "",
                        recommendedRoomCodes = Array.Empty<string>(),
                        source = "empty"
                    });
                }

                var validCodes = new HashSet<string>(
                    catalogRows.Select(r => ((string)r.RoomCode).ToUpperInvariant()),
                    StringComparer.OrdinalIgnoreCase);

                var recommended = RoomCodeRegex.Matches(reply)
                    .Select(m => m.Value.ToUpperInvariant())
                    .Where(validCodes.Contains)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Take(4)
                    .ToArray();

                return Results.Ok(new
                {
                    fallback = false,
                    reply,
                    recommendedRoomCodes = recommended,
                    model,
                    source = "gemini"
                });
            }
            catch
            {
                return Results.Ok(new
                {
                    fallback = true,
                    reply = "",
                    recommendedRoomCodes = Array.Empty<string>(),
                    source = "exception"
                });
            }
        });
    }
}
