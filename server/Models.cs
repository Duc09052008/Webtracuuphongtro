namespace NexusServer;

public sealed record AuthUserDto(
    int UserId,
    string FullName,
    string Email,
    string Phone,
    string Role,
    string? ZaloPhone,
    bool IsVerified,
    bool IsActive,
    bool HasQuickPin,
    string? BankBin = null,
    string? BankAccountNo = null,
    string? BankAccountName = null
);

public sealed record LoginRequest(string Identifier, string Password);

public sealed record RegisterRequest(
    string FullName,
    string Email,
    string Phone,
    string Password,
    string Role,
    string? ZaloPhone,
    string? QuickPin
);

public sealed record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword
);

public sealed record ForgotPasswordRequest(
    string Identifier,
    string? Note
);

public sealed record PinVerifyRequest(string Pin);

public sealed record WardDto(
    int WardId,
    string Name,
    string District,
    bool IsFilterFeatured,
    int SortOrder,
    int RoomCount,
    int AvailableCount
);

public sealed record LandmarkDto(
    int LandmarkId,
    string Slug,
    string Name,
    string ShortName,
    string Subtitle,
    string Category,
    string IconName,
    int WardId,
    string WardName,
    int TotalCount,
    int AvailableCount
);

public sealed record AmenityDto(
    int AmenityId,
    string Code,
    string Label,
    string IconName,
    bool IsFilterable,
    int SortOrder
);

public sealed record RoomImageDto(
    int ImageId,
    int RoomId,
    string ImageUrl,
    string? Caption,
    bool IsPrimary,
    int SortOrder
);

public sealed record RoomSummaryStats(
    int TotalRooms,
    int AvailableRooms,
    int BookedRooms
);

public sealed class RoomDto
{
    public int RoomId { get; set; }
    public string RoomCode { get; set; } = string.Empty;
    public int OwnerUserId { get; set; }
    public string OwnerName { get; set; } = string.Empty;
    public bool OwnerVerified { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public int WardId { get; set; }
    public string WardName { get; set; } = string.Empty;
    public string District { get; set; } = string.Empty;
    public int PrimaryLandmarkId { get; set; }
    public string LandmarkName { get; set; } = string.Empty;
    public string LandmarkShortName { get; set; } = string.Empty;
    public string LandmarkSlug { get; set; } = string.Empty;
    public int DistanceMeters { get; set; }
    public string? SecondaryDistanceText { get; set; }
    public int MonthlyPrice { get; set; }
    public int ElectricityPrice { get; set; }
    public int WaterPrice { get; set; }
    public string WaterBillingType { get; set; } = "PER_CUBIC";
    public int WifiFee { get; set; }
    public int GarbageFee { get; set; }
    public int ParkingFee { get; set; }
    public bool ShowDetailedFees { get; set; } = true;
    public int DepositAmount { get; set; }
    public int NoticeDays { get; set; }
    public decimal AreaSqm { get; set; }
    public string Status { get; set; } = "AVAILABLE";
    public string ApprovalStatus { get; set; } = "APPROVED";
    public string? RejectionReason { get; set; }
    public string Description { get; set; } = string.Empty;
    public string ZaloPhone { get; set; } = string.Empty;
    public string ContactName { get; set; } = string.Empty;
    public int ViewCount { get; set; }
    public int InquiryCount { get; set; }
    public int VerifiedMatchCount { get; set; }
    public int OpenReportCount { get; set; }
    public int OwnerPenaltyCount { get; set; }
    public int OwnerTrustScore { get; set; } = 95;
    public bool IsSaved { get; set; }
    public bool HasVerified { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public string PrimaryImageUrl { get; set; } = string.Empty;
    public List<RoomImageDto> Images { get; set; } = new();
    public List<AmenityDto> Amenities { get; set; } = new();
}

public sealed record UpdateStatusRequest(string Status, string? Note);

public sealed record RoomImageInputDto(
    string ImageUrl,
    string? Caption,
    bool IsPrimary
);

public sealed record UpsertRoomRequest(
    string RoomCode,
    string Title,
    string? Address,
    int WardId,
    int PrimaryLandmarkId,
    int DistanceMeters,
    string? SecondaryDistanceText,
    int MonthlyPrice,
    int ElectricityPrice,
    int WaterPrice,
    string WaterBillingType,
    int WifiFee,
    int GarbageFee,
    int ParkingFee,
    int DepositAmount,
    int NoticeDays,
    decimal AreaSqm,
    string Status,
    string? Description,
    string? ZaloPhone,
    string? ContactName,
    List<int>? AmenityIds,
    int? OwnerUserId = null,
    List<RoomImageInputDto>? Images = null,
    bool ShowDetailedFees = true
);

public sealed record InquiryLogRequest(
    int? EstimatedMonthlyTotal,
    string? Channel,
    string? CustomerName = null,
    string? CustomerPhone = null,
    string? AppointmentNote = null,
    string? LeadStatus = null
);

public sealed record ReportRoomRequest(
    string Reason,
    string? Details
);

public sealed record VerifyRoomRequest(
    bool IsAccurate,
    string? Note
);

public sealed record ApprovalUpdateRequest(string ApprovalStatus, string? Reason = null);

public sealed record UserStatusUpdateRequest(bool? IsActive, bool? IsVerified);

public sealed record AdminCreateUserRequest(
    string FullName,
    string Email,
    string Phone,
    string Password,
    string Role,
    string? ZaloPhone,
    string? QuickPin,
    bool IsVerified
);

public sealed record AdminUpdateUserRequest(
    string FullName,
    string Email,
    string Phone,
    string Role,
    string? ZaloPhone,
    string? QuickPin,
    bool IsVerified,
    bool IsActive
);

public sealed record AdminResetPasswordRequest(
    string NewPassword,
    string? NewQuickPin
);

public sealed record UpdateInquiryLeadRequest(
    string LeadStatus,
    string? AppointmentNote
);

public sealed record ReportStatusUpdateRequest(
    string ReportStatus,
    bool? ConfirmViolation = null,
    bool? HideRoom = null
);

public sealed record ProfileUpdateRequest(
    string? FullName,
    string? ZaloPhone,
    string? QuickPin,
    string? BankBin = null,
    string? BankAccountNo = null,
    string? BankAccountName = null
);

public sealed record LandlordCreateInquiryRequest(
    int RoomId,
    string CustomerName,
    string? CustomerPhone,
    string? AppointmentNote,
    string LeadStatus,
    int? EstimatedMonthlyTotal
);

public sealed record AdminCreateWardRequest(
    string Name,
    string District,
    bool IsFilterFeatured
);

public sealed record AdminCreateLandmarkRequest(
    string Name,
    string ShortName,
    string Subtitle,
    string Category,
    string IconName,
    int WardId
);

public sealed record AdminUpsertAmenityRequest(
    string Code,
    string Label,
    string IconName,
    bool IsFilterable
);

public sealed record AdminUpdateSettingsRequest(
    string? HeroNotice,
    string? SpotlightRoomCode,
    string? DefaultZaloPhone,
    string? DefaultContactName
);

public sealed record RoomTenantDto(
    int TenantLeaseId,
    int RoomId,
    string RoomCode,
    string TenantName,
    string TenantPhone,
    string MoveInDate,
    string? LeaseEndDate,
    int DepositPaid,
    int LastElecIndex,
    int LastWaterIndex,
    bool IsActive,
    DateTime? CheckedOutAt,
    DateTime UpdatedAt
);

public sealed record MonthlyBillDto(
    int BillId,
    int RoomId,
    string RoomCode,
    string BillingMonth,
    string TenantName,
    string? TenantPhone,
    int BaseRent,
    int OldElec,
    int NewElec,
    int ElecAmount,
    int OldWater,
    int NewWater,
    int WaterAmount,
    int FixedFees,
    int ExtraFee,
    int TotalAmount,
    bool IsPaid,
    DateTime? PaidAt,
    string? Note,
    DateTime CreatedAt
);

public sealed record BillingTotalsDto(
    int TotalCollected,
    int TotalPending,
    int PaidCount,
    int UnpaidCount,
    int TotalBillsCount
);

public sealed record UpsertTenantRequest(
    string TenantName,
    string TenantPhone,
    string? MoveInDate,
    int DepositPaid,
    int LastElecIndex,
    int LastWaterIndex,
    string? LeaseEndDate = null
);

public sealed record CreateMonthlyBillRequest(
    string? BillingMonth,
    int OldElec,
    int NewElec,
    int OldWater,
    int NewWater,
    int ExtraFee,
    bool IsPaid,
    string? Note
);

public sealed record ToggleBillPaidRequest(bool IsPaid);

public sealed record TrackVisitRequest(
    string? SessionId,
    string? DeviceId,
    string? PageName,
    string? PagePath,
    string? RoomCode,
    int? ScreenWidth,
    int? ScreenHeight,
    string? Referrer
);

public sealed record HeartbeatRequest(
    string? SessionId,
    string? DeviceId,
    string? PageName,
    string? PagePath,
    string? RoomCode,
    int? ScreenWidth,
    int? ScreenHeight,
    bool IsVisible,
    bool IsClosing
);

public sealed record VisitorAnalyticsSummaryDto(
    int OnlineNow,
    int OnlineDevices,
    int ActiveViewingNow,
    int IdleHangingNow,
    int TodayVisits,
    int TodayUniqueSessions,
    int RangeVisits,
    int RangeUniqueSessions,
    int TotalAllTimeVisits,
    int TotalUniqueDevicesAllTime,
    int BotHitsRange
);

public sealed record AnalyticsCountDto(string Name, int Count);
public sealed record AnalyticsBreakdownDto(string Name, int Visits, int UniqueSessions);
public sealed record AnalyticsTopPageDto(string PageName, string RoomCode, int Visits, int UniqueSessions);
public sealed record AnalyticsHourlyDto(string HourLabel, int Visits, int UniqueSessions);

public sealed record AdminUserRowDto(
    int UserId,
    string FullName,
    string Email,
    string Phone,
    string Role,
    string? ZaloPhone,
    bool HasQuickPin,
    bool IsVerified,
    bool IsActive,
    int PenaltyCount,
    DateTime CreatedAt,
    int RoomCount,
    int VerifiedMatchCount,
    int OpenReportCount
);

public sealed record AdminReportRowDto(
    int ReportId,
    int RoomId,
    string RoomCode,
    string RoomTitle,
    int OwnerUserId,
    string OwnerName,
    int OwnerPenaltyCount,
    string Reason,
    string? Details,
    string ReportStatus,
    string? ResolutionType,
    DateTime CreatedAt,
    string ReporterName,
    string? OwnerPhone = null,
    string? ReporterPhone = null,
    string RoomApprovalStatus = "APPROVED"
);

public sealed record AdminInquiryRowDto(
    int InquiryId,
    int RoomId,
    string RoomCode,
    string RoomTitle,
    string OwnerName,
    string? CustomerName,
    string? CustomerPhone,
    int? EstimatedMonthlyTotal,
    string Channel,
    string LeadStatus,
    string? AppointmentNote,
    DateTime CreatedAt
);

public sealed record AdminTenantRowDto(
    int TenantLeaseId,
    int RoomId,
    string RoomCode,
    string RoomTitle,
    int OwnerUserId,
    string OwnerName,
    string TenantName,
    string TenantPhone,
    string MoveInDate,
    string? LeaseEndDate,
    int DepositPaid,
    int MonthlyPrice,
    int LastElecIndex,
    int LastWaterIndex,
    bool IsActive,
    DateTime UpdatedAt
);

public sealed record AdminBillRowDto(
    int BillId,
    int RoomId,
    string RoomCode,
    int OwnerUserId,
    string OwnerName,
    string BillingMonth,
    string TenantName,
    string? TenantPhone,
    int BaseRent,
    int ElecAmount,
    int WaterAmount,
    int FixedFees,
    int ExtraFee,
    int TotalAmount,
    bool IsPaid,
    DateTime? PaidAt,
    string? Note,
    DateTime CreatedAt
);

public sealed record PasswordResetRequestDto(
    int RequestId,
    int? UserId,
    string Identifier,
    string? UserFullName,
    string? UserEmail,
    string? UserRole,
    string? Note,
    string Status,
    DateTime CreatedAt,
    DateTime? ResolvedAt
);

public sealed record AdminLogRowDto(
    int LogId,
    int RoomId,
    string RoomCode,
    string OldStatus,
    string NewStatus,
    DateTime ChangedAt,
    string? Note,
    string ActorName
);

public sealed record LandmarkStatRowDto(
    int LandmarkId,
    string Name,
    string ShortName,
    int TotalRooms,
    int AvailableRooms,
    int TotalViews,
    int TotalInquiries
);

public sealed record CustomerInquiryRowDto(
    int InquiryId,
    int RoomId,
    string RoomCode,
    string Title,
    int MonthlyPrice,
    string Status,
    string WardName,
    int? EstimatedMonthlyTotal,
    string Channel,
    string LeadStatus,
    string? AppointmentNote,
    DateTime CreatedAt
);

public sealed record CustomerReportRowDto(
    int ReportId,
    int RoomId,
    string RoomCode,
    string RoomTitle,
    string Reason,
    string? Details,
    string ReportStatus,
    string? ResolutionType,
    DateTime CreatedAt,
    string RoomApprovalStatus = "APPROVED"
);

public sealed record CustomerTenancyLeaseDto(
    int TenantLeaseId,
    int RoomId,
    string RoomCode,
    string RoomTitle,
    string Address,
    string WardName,
    int MonthlyPrice,
    int ElectricityPrice,
    int WaterPrice,
    string WaterBillingType,
    string MoveInDate,
    string? LeaseEndDate,
    int DepositPaid,
    int LastElecIndex,
    int LastWaterIndex,
    string LandlordName,
    string LandlordZalo,
    string? BankBin,
    string? BankAccountNo,
    string? BankAccountName
);

public sealed record LandlordOpenReportDto(
    int ReportId,
    int RoomId,
    string RoomCode,
    string RoomTitle,
    string Reason,
    string? Details,
    DateTime CreatedAt
);

public sealed record LandlordRoomRejectionDto(
    int RoomId,
    string? Note,
    DateTime ChangedAt
);

public sealed record LandlordInquiryRowDto(
    int InquiryId,
    int RoomId,
    string RoomCode,
    string RoomStatus,
    string? CustomerName,
    string? CustomerPhone,
    int? EstimatedMonthlyTotal,
    string Channel,
    string LeadStatus,
    string? AppointmentNote,
    DateTime CreatedAt
);

public sealed record RoomStatusLogRowDto(
    string OldStatus,
    string NewStatus,
    DateTime ChangedAt,
    string? Note
);
