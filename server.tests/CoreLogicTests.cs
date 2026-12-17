using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using NexusServer;
using NexusServer.Auth;
using NexusServer.Data;
using Xunit;

namespace NexusServer.Tests;

public sealed class CoreLogicTests
{
    private sealed class FakeHostEnv(string envName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = envName;
        public string ApplicationName { get; set; } = "NexusServer.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private static SecurityService CreateSecurity(string? secret = "UnitTestSecretKey_AtLeast_32_Characters_Long_2026!", string env = "Development")
    {
        var dict = new Dictionary<string, string?>();
        if (secret is not null) dict["Security:TokenSecret"] = secret;
        var config = new ConfigurationBuilder().AddInMemoryCollection(dict).Build();
        return new SecurityService(config, new FakeHostEnv(env));
    }

    private static UpsertRoomRequest ValidRoomRequest() => new(
        RoomCode: "#P201",
        Title: "Phòng trọ mới xây có gác lửng gần ĐH Lạc Hồng",
        Address: "Hẻm 12 Huỳnh Văn Nghệ, P. Bửu Long",
        WardId: 1,
        PrimaryLandmarkId: 1,
        DistanceMeters: 450,
        SecondaryDistanceText: "Cách KCN Amata 5km",
        MonthlyPrice: 2_000_000,
        ElectricityPrice: 3_500,
        WaterPrice: 15_000,
        WaterBillingType: "PER_CUBIC",
        WifiFee: 50_000,
        GarbageFee: 20_000,
        ParkingFee: 0,
        DepositAmount: 2_000_000,
        NoticeDays: 30,
        AreaSqm: 20,
        Status: "AVAILABLE",
        Description: "Phòng sạch sẽ, thoáng mát",
        ZaloPhone: "0901234567",
        ContactName: "Chủ trọ Test",
        AmenityIds: [1, 2],
        Images: null,
        OwnerUserId: null,
        ShowDetailedFees: true
    );

    [Fact]
    public void PasswordHash_AndVerify_RoundTripsCorrectly()
    {
        var hash = SecurityService.HashPassword("StrongPass123!");
        Assert.Contains(':', hash);
        Assert.True(SecurityService.VerifyPassword("StrongPass123!", hash));
        Assert.False(SecurityService.VerifyPassword("WrongPass", hash));
        Assert.False(SecurityService.VerifyPassword("", hash));
    }

    [Fact]
    public void QuickPin_VerifiesBothHashedAndLegacyPlaintext()
    {
        var hashedPin = SecurityService.HashPassword("2026");
        Assert.True(SecurityService.VerifyQuickPinSecret("2026", hashedPin));
        Assert.False(SecurityService.VerifyQuickPinSecret("1111", hashedPin));
        Assert.True(SecurityService.VerifyQuickPinSecret("2026", "2026"));
        Assert.False(SecurityService.VerifyQuickPinSecret("9999", "2026"));
    }

    [Fact]
    public void PinRateLimit_LocksAfterFiveFailures_AndClearsOnReset()
    {
        var sec = CreateSecurity();
        for (var i = 0; i < 4; i++)
        {
            var left = sec.RecordPinFailure(42);
            Assert.Equal(4 - i, left);
            Assert.False(sec.IsPinLockedOut(42, out _));
        }

        Assert.Equal(0, sec.RecordPinFailure(42));
        Assert.True(sec.IsPinLockedOut(42, out var remaining));
        Assert.True(remaining > TimeSpan.Zero);

        sec.ClearPinFailures(42);
        Assert.False(sec.IsPinLockedOut(42, out _));
    }

    [Fact]
    public void JwtToken_SignsVerifiesAndRejectsTampering()
    {
        var sec = CreateSecurity();
        var user = new AuthUserDto(
            UserId: 7,
            FullName: "Nguyễn Văn A",
            Email: "a@nexus.vn",
            Phone: "0901234567",
            Role: "LANDLORD",
            ZaloPhone: "0901234567",
            IsVerified: true,
            IsActive: true,
            HasQuickPin: true);

        var token = sec.CreateToken(user);
        var payload = sec.ValidateTokenString(token);
        Assert.NotNull(payload);
        Assert.Equal(7, payload!.UserId);
        Assert.Equal("LANDLORD", payload.Role);

        // Tamper signature
        var tampered = token[..^2] + (token.EndsWith("aa") ? "bb" : "aa");
        Assert.Null(sec.ValidateTokenString(tampered));

        // Different secret rejects token
        var otherSec = CreateSecurity("AnotherSecretKey_AlsoAtLeast_32_Chars_Long_9999!");
        Assert.Null(otherSec.ValidateTokenString(token));
    }

    [Fact]
    public void SecurityService_StrictProductionWithoutSecret_Throws()
    {
        var prev = Environment.GetEnvironmentVariable("NEXUS_TOKEN_SECRET");
        try
        {
            Environment.SetEnvironmentVariable("NEXUS_TOKEN_SECRET", null);
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Security:TokenSecret"] = "",
                    ["Security:RequireExplicitSecret"] = "true"
                })
                .Build();
            Assert.Throws<InvalidOperationException>(() => new SecurityService(config, new FakeHostEnv("Production")));
        }
        finally
        {
            Environment.SetEnvironmentVariable("NEXUS_TOKEN_SECRET", prev);
        }
    }

    [Theory]
    [InlineData("0901234567", true)]
    [InlineData("0339998888", true)]
    [InlineData("901234567", false)]
    [InlineData("090123456", false)]
    [InlineData("09012345678", false)]
    [InlineData("09012345ab", false)]
    public void IsValidVnPhone_ChecksExactFormat(string phone, bool expected)
        => Assert.Equal(expected, RoomQueries.IsValidVnPhone(phone));

    [Theory]
    [InlineData("khach@nexus.vn", true)]
    [InlineData("user.name+1@gmail.com", true)]
    [InlineData("not-an-email", false)]
    [InlineData("missing@domain", false)]
    [InlineData("", false)]
    public void IsValidEmail_ChecksFormat(string email, bool expected)
        => Assert.Equal(expected, RoomQueries.IsValidEmail(email));

    [Theory]
    [InlineData("2026", true)]
    [InlineData("0000", true)]
    [InlineData("123", false)]
    [InlineData("12345", false)]
    [InlineData("12ab", false)]
    public void IsValidQuickPin_ChecksFourDigits(string pin, bool expected)
        => Assert.Equal(expected, RoomQueries.IsValidQuickPin(pin));

    [Theory]
    [InlineData("p102", "#P102")]
    [InlineData(" #p99 ", "#P99")]
    [InlineData("", "")]
    public void NormalizeRoomCode_UppercasesAndPrefixesHash(string raw, string expected)
        => Assert.Equal(expected, RoomQueries.NormalizeRoomCode(raw));

    [Fact]
    public void ComputeTrustScore_ClampsBetween20And100()
    {
        Assert.Equal(92, RoomQueries.ComputeTrustScore(0, 0, 0));
        Assert.Equal(100, RoomQueries.ComputeTrustScore(10, 0, 0));
        Assert.Equal(20, RoomQueries.ComputeTrustScore(0, 10, 5));
        Assert.Equal(71, RoomQueries.ComputeTrustScore(0, 1, 1));
    }

    [Fact]
    public void ValidateRoomPayload_AcceptsValidAndRejectsEdgeCases()
    {
        var valid = ValidRoomRequest();
        Assert.Null(RoomQueries.ValidateRoomPayload(valid));

        Assert.NotNull(RoomQueries.ValidateRoomPayload(valid with { MonthlyPrice = 500_000 }));
        Assert.NotNull(RoomQueries.ValidateRoomPayload(valid with { DepositAmount = 5_000_000 }));
        Assert.NotNull(RoomQueries.ValidateRoomPayload(valid with { AreaSqm = 5 }));
        Assert.NotNull(RoomQueries.ValidateRoomPayload(valid with { ZaloPhone = "12345" }));
        Assert.NotNull(RoomQueries.ValidateRoomPayload(valid with { ElectricityPrice = 10_000 }));
        Assert.Null(RoomQueries.ValidateRoomPayload(valid with { ElectricityPrice = 0, DepositAmount = 0 }));
    }
}
