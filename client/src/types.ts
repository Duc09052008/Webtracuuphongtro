export type UserRole = 'CUSTOMER' | 'LANDLORD' | 'ADMIN';
export type RoomStatus = 'AVAILABLE' | 'BOOKED';
export type ApprovalStatus = 'APPROVED' | 'PENDING' | 'REJECTED';
export type WaterBillingType = 'PER_CUBIC' | 'PER_PERSON';

export interface AuthUser {
  userId: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  zaloPhone?: string | null;
  isVerified: boolean;
  isActive: boolean;
  hasQuickPin: boolean;
  bankBin?: string | null;
  bankAccountNo?: string | null;
  bankAccountName?: string | null;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface Ward {
  wardId: number;
  name: string;
  district: string;
  isFilterFeatured: boolean;
  sortOrder: number;
  roomCount: number;
  availableCount: number;
}

export interface Landmark {
  landmarkId: number;
  slug: string;
  name: string;
  shortName: string;
  subtitle: string;
  category: 'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA';
  iconName: string;
  wardId: number;
  wardName: string;
  totalCount: number;
  availableCount: number;
}

export interface Amenity {
  amenityId: number;
  code: string;
  label: string;
  iconName: string;
  isFilterable: boolean;
  sortOrder: number;
}

export interface RoomImage {
  imageId: number;
  roomId: number;
  imageUrl: string;
  caption?: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface RoomSummaryStats {
  totalRooms: number;
  availableRooms: number;
  bookedRooms: number;
}

export interface Room {
  roomId: number;
  roomCode: string;
  ownerUserId: number;
  ownerName: string;
  ownerVerified: boolean;
  title: string;
  address: string;
  wardId: number;
  wardName: string;
  district: string;
  primaryLandmarkId: number;
  landmarkName: string;
  landmarkShortName: string;
  landmarkSlug: string;
  distanceMeters: number;
  secondaryDistanceText?: string | null;
  monthlyPrice: number;
  electricityPrice: number;
  waterPrice: number;
  waterBillingType: WaterBillingType;
  wifiFee: number;
  garbageFee: number;
  parkingFee: number;
  showDetailedFees?: boolean;
  depositAmount: number;
  noticeDays: number;
  areaSqm: number;
  status: RoomStatus;
  approvalStatus: ApprovalStatus;
  rejectionReason?: string | null;
  description: string;
  zaloPhone: string;
  contactName: string;
  viewCount: number;
  inquiryCount: number;
  verifiedMatchCount?: number;
  openReportCount?: number;
  ownerPenaltyCount?: number;
  ownerTrustScore?: number;
  isSaved: boolean;
  hasVerified?: boolean;
  updatedAt: string;
  createdAt: string;
  primaryImageUrl: string;
  images: RoomImage[];
  amenities: Amenity[];
}

export interface SiteConfig {
  heroNotice: string;
  spotlightRoomCode: string;
  defaultZaloPhone: string;
  defaultContactName: string;
}

export interface RoomImageInput {
  imageUrl: string;
  caption?: string | null;
  isPrimary: boolean;
}

export interface CustomerReportItem {
  reportId: number;
  roomId: number;
  roomCode: string;
  roomTitle: string;
  reason: string;
  details?: string | null;
  reportStatus: 'OPEN' | 'RESOLVED';
  resolutionType?: string | null;
  createdAt: string;
  roomApprovalStatus?: ApprovalStatus;
}

export interface CustomerTenancyLease {
  tenantLeaseId: number;
  roomId: number;
  roomCode: string;
  roomTitle: string;
  address: string;
  wardName: string;
  monthlyPrice: number;
  electricityPrice: number;
  waterPrice: number;
  waterBillingType: WaterBillingType;
  moveInDate: string;
  leaseEndDate?: string | null;
  depositPaid: number;
  lastElecIndex: number;
  lastWaterIndex: number;
  landlordName: string;
  landlordZalo: string;
  bankBin?: string | null;
  bankAccountNo?: string | null;
  bankAccountName?: string | null;
}

export interface CustomerTenancyResponse {
  leases: CustomerTenancyLease[];
  bills: MonthlyBill[];
}

export interface LandlordOpenReportItem {
  reportId: number;
  roomId: number;
  roomCode: string;
  roomTitle: string;
  reason: string;
  details?: string | null;
  createdAt: string;
}

export interface BootstrapData {
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  summary: RoomSummaryStats;
  siteConfig?: SiteConfig;
  recentAvailableRooms: Room[];
}

export interface RoomsListResponse {
  items: Room[];
  totalCount: number;
  summary: RoomSummaryStats;
}

export interface RoomStatusHistoryItem {
  oldStatus: string;
  newStatus: string;
  changedAt: string;
  note?: string | null;
}

export interface RoomDetailResponse {
  room: Room;
  similarAvailableRooms: Room[];
  areaAvgPrice?: number;
  areaRoomCount?: number;
  recentLogs?: RoomStatusHistoryItem[];
}

export type PriceRangeKey = 'under_1_5' | '1_5_to_2_2' | 'over_2_2';
export type CategoryTagKey = '' | 'mezzanine' | 'budget' | 'industrial' | 'today';

export interface DirectoryFilters {
  q: string;
  onlyAvailable: boolean;
  wardIds: number[];
  landmarkId: number | null;
  maxDistance: number | null;
  minArea: number | null;
  priceRanges: PriceRangeKey[];
  amenityCodes: string[];
  categoryTag: CategoryTagKey;
  sort: 'updated_desc' | 'price_asc' | 'price_desc' | 'distance_asc';
}

export interface UpsertRoomPayload {
  roomCode: string;
  title: string;
  address: string;
  wardId: number;
  primaryLandmarkId: number;
  distanceMeters: number;
  secondaryDistanceText?: string;
  monthlyPrice: number;
  electricityPrice: number;
  waterPrice: number;
  waterBillingType: WaterBillingType;
  wifiFee: number;
  garbageFee: number;
  parkingFee: number;
  showDetailedFees?: boolean;
  depositAmount: number;
  noticeDays: number;
  areaSqm: number;
  status: RoomStatus;
  description: string;
  zaloPhone: string;
  contactName: string;
  amenityIds: number[];
  ownerUserId?: number;
  images?: RoomImageInput[];
}

export type LeadStatus = 'NEW' | 'SCHEDULED' | 'DEPOSITED' | 'CANCELLED';

export interface LandlordInquiry {
  inquiryId: number;
  roomId: number;
  roomCode: string;
  roomStatus?: RoomStatus;
  customerName?: string | null;
  customerPhone?: string | null;
  estimatedMonthlyTotal?: number | null;
  channel: string;
  leadStatus: LeadStatus;
  appointmentNote?: string | null;
  createdAt: string;
}

export interface CustomerInquiryItem {
  inquiryId: number;
  roomId: number;
  roomCode: string;
  title: string;
  monthlyPrice: number;
  status: RoomStatus;
  wardName: string;
  estimatedMonthlyTotal?: number | null;
  channel: string;
  leadStatus: LeadStatus;
  appointmentNote?: string | null;
  createdAt: string;
}

export interface LandlordTrustStats {
  trustScore: number;
  verifiedMatchCount: number;
  openReportCount: number;
  penaltyCount: number;
}

export interface RoomTenant {
  tenantLeaseId: number;
  roomId: number;
  roomCode: string;
  tenantName: string;
  tenantPhone: string;
  moveInDate: string;
  leaseEndDate?: string | null;
  depositPaid: number;
  lastElecIndex: number;
  lastWaterIndex: number;
  isActive?: boolean;
  checkedOutAt?: string | null;
  updatedAt: string;
}

export interface MonthlyBill {
  billId: number;
  roomId: number;
  roomCode: string;
  billingMonth: string;
  tenantName: string;
  tenantPhone?: string | null;
  baseRent: number;
  oldElec: number;
  newElec: number;
  elecAmount: number;
  oldWater: number;
  newWater: number;
  waterAmount: number;
  fixedFees: number;
  extraFee: number;
  totalAmount: number;
  isPaid: boolean;
  paidAt?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface BillingTotals {
  totalCollected: number;
  totalPending: number;
  paidCount: number;
  unpaidCount: number;
  totalBillsCount: number;
}

export interface UpsertTenantPayload {
  tenantName: string;
  tenantPhone: string;
  moveInDate?: string;
  leaseEndDate?: string;
  depositPaid: number;
  lastElecIndex: number;
  lastWaterIndex: number;
}

export interface CreateMonthlyBillPayload {
  billingMonth?: string;
  oldElec: number;
  newElec: number;
  oldWater: number;
  newWater: number;
  extraFee: number;
  isPaid: boolean;
  note?: string;
}

export interface AdminInquiryItem {
  inquiryId: number;
  roomId: number;
  roomCode: string;
  roomTitle: string;
  ownerName: string;
  customerName?: string | null;
  customerPhone?: string | null;
  estimatedMonthlyTotal?: number | null;
  channel: string;
  leadStatus: LeadStatus;
  appointmentNote?: string | null;
  createdAt: string;
}

export interface AdminTenantItem {
  tenantLeaseId: number;
  roomId: number;
  roomCode: string;
  roomTitle: string;
  ownerUserId: number;
  ownerName: string;
  tenantName: string;
  tenantPhone: string;
  moveInDate: string;
  leaseEndDate?: string | null;
  depositPaid: number;
  monthlyPrice: number;
  lastElecIndex: number;
  lastWaterIndex: number;
  isActive: boolean;
  updatedAt: string;
}

export interface AdminBillItem {
  billId: number;
  roomId: number;
  roomCode: string;
  ownerUserId: number;
  ownerName: string;
  billingMonth: string;
  tenantName: string;
  tenantPhone?: string | null;
  baseRent: number;
  elecAmount: number;
  waterAmount: number;
  fixedFees: number;
  extraFee: number;
  totalAmount: number;
  isPaid: boolean;
  paidAt?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface PasswordResetRequestItem {
  requestId: number;
  userId?: number | null;
  identifier: string;
  userFullName?: string | null;
  userEmail?: string | null;
  userRole?: UserRole | null;
  note?: string | null;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string | null;
}

export interface AdminOverviewResponse {
  stats: {
    totalRooms: number;
    availableApprovedRooms: number;
    pendingRooms: number;
    totalLandlords: number;
    totalCustomers: number;
    totalInquiries: number;
    openReports: number;
  };
  rooms: Room[];
  users: {
    userId: number;
    fullName: string;
    email: string;
    phone: string;
    role: UserRole;
    zaloPhone?: string | null;
    hasQuickPin: boolean;
    isVerified: boolean;
    isActive: boolean;
    createdAt: string;
    roomCount: number;
    penaltyCount?: number;
    verifiedMatchCount?: number;
    openReportCount?: number;
  }[];
  reports: {
    reportId: number;
    roomId: number;
    roomCode: string;
    roomTitle: string;
    ownerUserId?: number;
    ownerName?: string;
    ownerPenaltyCount?: number;
    reason: string;
    details?: string | null;
    reportStatus: 'OPEN' | 'RESOLVED';
    resolutionType?: string | null;
    createdAt: string;
    reporterName: string;
    ownerPhone?: string | null;
    reporterPhone?: string | null;
    roomApprovalStatus?: ApprovalStatus;
  }[];
  inquiries?: AdminInquiryItem[];
  tenants?: AdminTenantItem[];
  bills?: AdminBillItem[];
  passwordResetRequests?: PasswordResetRequestItem[];
  logs: {
    logId: number;
    roomId: number;
    roomCode: string;
    oldStatus: string;
    newStatus: string;
    changedAt: string;
    note?: string | null;
    actorName: string;
  }[];
  landmarkStats?: {
    landmarkId: number;
    name: string;
    shortName: string;
    totalRooms: number;
    availableRooms: number;
    totalViews: number;
    totalInquiries: number;
  }[];
  siteConfig?: SiteConfig;
}

export interface VisitorAnalyticsResponse {
  range: '24h' | '7d' | '30d';
  generatedAt: string;
  summary: {
    onlineNow: number;
    onlineDevices?: number;
    activeViewingNow?: number;
    idleHangingNow?: number;
    todayVisits: number;
    todayUniqueSessions: number;
    rangeVisits: number;
    rangeUniqueSessions: number;
    totalAllTimeVisits: number;
    totalUniqueDevicesAllTime?: number;
    botHitsRange?: number;
  };
  onlineByDevice: { name: string; count: number }[];
  byDevice: { name: string; visits: number; uniqueSessions: number }[];
  byOs: { name: string; visits: number; uniqueSessions: number }[];
  byBrowser: { name: string; visits: number; uniqueSessions: number }[];
  topPages: { pageName: string; roomCode: string; visits: number; uniqueSessions: number }[];
  hourlyTrend: { hourLabel: string; visits: number; uniqueSessions: number }[];
}
