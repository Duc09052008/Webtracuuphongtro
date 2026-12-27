import { isValidEmail, isValidVnPhone, validateRoomPayload } from './utils/format';
import type {
  AdminOverviewResponse,
  ApprovalStatus,
  AuthResponse,
  AuthUser,
  BillingTotals,
  BootstrapData,
  CreateMonthlyBillPayload,
  CustomerInquiryItem,
  CustomerReportItem,
  CustomerTenancyLease,
  CustomerTenancyResponse,
  DirectoryFilters,
  LandlordInquiry,
  LandlordOpenReportItem,
  LandlordTrustStats,
  LeadStatus,
  MonthlyBill,
  PasswordResetRequestItem,
  Room,
  RoomDetailResponse,
  RoomImageInput,
  RoomsListResponse,
  RoomStatus,
  RoomSummaryStats,
  RoomTenant,
  SiteConfig,
  UpsertRoomPayload,
  UpsertTenantPayload,
  UserRole,
  VisitorAnalyticsResponse,
  Ward,
  Landmark,
  Amenity,
} from './types';

const STORAGE_KEY = 'nexus_static_db_v11';
const TOKEN_PREFIX = 'nexus-static-token:';

interface StoredUser extends AuthUser {
  password: string;
  quickPin?: string | null;
  penaltyCount?: number;
}

interface StoredReport {
  reportId: number;
  roomId: number;
  roomCode: string;
  roomTitle: string;
  reporterUserId?: number | null;
  ownerUserId?: number;
  ownerName?: string;
  ownerPenaltyCount?: number;
  reason: string;
  details?: string | null;
  reportStatus: 'OPEN' | 'RESOLVED';
  resolutionType?: string | null;
  createdAt: string;
  reporterName: string;
}

interface StoredVerification {
  verificationId: number;
  roomId: number;
  verifierUserId?: number | null;
  isAccurate: boolean;
  note?: string | null;
  createdAt: string;
}

interface StoredLog {
  logId: number;
  roomId: number;
  roomCode: string;
  oldStatus: string;
  newStatus: string;
  changedAt: string;
  note?: string | null;
  actorName: string;
}

interface StoredInquiry {
  inquiryId: number;
  roomId: number;
  customerUserId?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  estimatedMonthlyTotal?: number | null;
  channel: string;
  leadStatus: LeadStatus;
  appointmentNote?: string | null;
  createdAt: string;
}

interface StoredVisitorLog {
  visitId: number;
  sessionId: string;
  deviceId?: string | null;
  pageName: string;
  pagePath: string;
  roomCode?: string | null;
  deviceType: string;
  osName: string;
  browserName: string;
  screenResolution?: string | null;
  referrer?: string | null;
  visitedAt: string;
}

interface StaticDbState {
  users: StoredUser[];
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  rooms: Room[];
  savedByUser: Record<number, number[]>;
  inquiries: StoredInquiry[];
  reports: StoredReport[];
  verifications: StoredVerification[];
  logs: StoredLog[];
  tenants?: RoomTenant[];
  bills?: MonthlyBill[];
  passwordResetRequests?: PasswordResetRequestItem[];
  visitorLogs?: StoredVisitorLog[];
  visitorSessions?: Record<
    string,
    {
      sessionId: string;
      deviceId?: string | null;
      deviceType: string;
      osName: string;
      browserName: string;
      screenResolution?: string | null;
      currentPage: string;
      currentPath: string;
      currentRoomCode?: string | null;
      isTabVisible: boolean;
      isClosed: boolean;
      pageViews: number;
      firstSeenAt: string;
      lastSeenAt: string;
    }
  >;
  siteConfig: SiteConfig;
}

function ago(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function makeRoomImages(roomId: number): Room['images'] {
  const setNum = ((roomId - 1) % 12) + 1;
  const loftNum = ((roomId - 1) % 3) + 1;
  const kitchenNum = ((roomId - 1) % 2) + 1;
  const mainExt = setNum <= 2 ? '.png' : '.jpg';
  const loftExt = loftNum === 1 ? '.png' : '.jpg';
  const kitchenExt = kitchenNum === 1 ? '.png' : '.jpg';
  const wcUrl = roomId % 2 === 0 ? './images/rooms/room-common-wc.png' : './images/rooms/room-common-wc-2.jpg';
  return [
    { imageId: roomId * 10 + 1, roomId, imageUrl: `./images/rooms/room-set-${setNum}-main${mainExt}`, caption: 'Không gian chính phòng trọ thoáng sáng', isPrimary: true, sortOrder: 1 },
    { imageId: roomId * 10 + 2, roomId, imageUrl: `./images/rooms/room-set-${loftNum}-loft${loftExt}`, caption: 'Khu vực gác lửng & bàn làm việc', isPrimary: false, sortOrder: 2 },
    { imageId: roomId * 10 + 3, roomId, imageUrl: `./images/rooms/room-set-${kitchenNum}-kitchen${kitchenExt}`, caption: 'Kệ bếp nấu ăn sạch sẽ', isPrimary: false, sortOrder: 3 },
    { imageId: roomId * 10 + 4, roomId, imageUrl: wcUrl, caption: 'Nhà vệ sinh khép kín sạch sẽ', isPrimary: false, sortOrder: 4 },
    { imageId: roomId * 10 + 5, roomId, imageUrl: './images/rooms/room-common-hall.png', caption: 'Hành lang & khóa vân tay an ninh', isPrimary: false, sortOrder: 5 },
    { imageId: roomId * 10 + 6, roomId, imageUrl: './images/rooms/room-common-parking.png', caption: 'Khu vực để xe có mái che & camera', isPrimary: false, sortOrder: 6 },
  ];
}

function createInitialDb(): StaticDbState {
  const wards: Ward[] = [
    { wardId: 1, name: 'P. Bửu Long', district: 'TP. Biên Hòa', isFilterFeatured: true, sortOrder: 1, roomCount: 0, availableCount: 0 },
    { wardId: 2, name: 'P. Tân Phong', district: 'TP. Biên Hòa', isFilterFeatured: true, sortOrder: 2, roomCount: 0, availableCount: 0 },
    { wardId: 3, name: 'P. Long Bình', district: 'TP. Biên Hòa', isFilterFeatured: true, sortOrder: 3, roomCount: 0, availableCount: 0 },
    { wardId: 4, name: 'Xã Thạnh Phú', district: 'H. Vĩnh Cửu', isFilterFeatured: true, sortOrder: 4, roomCount: 0, availableCount: 0 },
    { wardId: 5, name: 'P. An Bình', district: 'TP. Biên Hòa', isFilterFeatured: false, sortOrder: 5, roomCount: 0, availableCount: 0 },
    { wardId: 6, name: 'P. Tam Hiệp', district: 'TP. Biên Hòa', isFilterFeatured: false, sortOrder: 6, roomCount: 0, availableCount: 0 },
    { wardId: 7, name: 'TT. Trảng Bom', district: 'H. Trảng Bom', isFilterFeatured: true, sortOrder: 7, roomCount: 0, availableCount: 0 },
    { wardId: 8, name: 'Xã Tam An', district: 'H. Long Thành', isFilterFeatured: true, sortOrder: 8, roomCount: 0, availableCount: 0 },
    { wardId: 9, name: 'P. Hiệp Phước', district: 'H. Nhơn Trạch', isFilterFeatured: false, sortOrder: 9, roomCount: 0, availableCount: 0 },
    { wardId: 10, name: 'P. Đông Hòa', district: 'TP. Dĩ An (Giáp ranh)', isFilterFeatured: true, sortOrder: 10, roomCount: 0, availableCount: 0 },
    { wardId: 11, name: 'P. Trảng Dài', district: 'TP. Biên Hòa', isFilterFeatured: true, sortOrder: 11, roomCount: 0, availableCount: 0 },
    { wardId: 12, name: 'P. Hố Nai', district: 'TP. Biên Hòa', isFilterFeatured: true, sortOrder: 12, roomCount: 0, availableCount: 0 },
  ];

  const landmarks: Landmark[] = [
    { landmarkId: 1, slug: 'dh-lac-hong', name: 'ĐH Lạc Hồng CS 1 & 2', shortName: 'ĐH Lạc Hồng', subtitle: 'P. Bửu Long • Đi bộ đến cổng trường', category: 'UNIVERSITY', iconName: 'GraduationCap', wardId: 1, wardName: 'P. Bửu Long', totalCount: 0, availableCount: 0 },
    { landmarkId: 2, slug: 'dh-dong-nai', name: 'ĐH Đồng Nai', shortName: 'ĐH Đồng Nai', subtitle: 'P. Tân Phong • Trung tâm Biên Hòa', category: 'UNIVERSITY', iconName: 'BookOpen', wardId: 2, wardName: 'P. Tân Phong', totalCount: 0, availableCount: 0 },
    { landmarkId: 9, slug: 'dh-cong-nghe-dn', name: 'ĐH Công nghệ Đồng Nai (DNTU)', shortName: 'ĐH Công nghệ ĐN', subtitle: 'P. Trảng Dài • Cụm sinh viên đông nhất', category: 'UNIVERSITY', iconName: 'GraduationCap', wardId: 11, wardName: 'P. Trảng Dài', totalCount: 0, availableCount: 0 },
    { landmarkId: 3, slug: 'kcn-amata', name: 'KCN Amata', shortName: 'KCN Amata', subtitle: 'P. Long Bình • Bán kính dưới 2km', category: 'INDUSTRIAL_ZONE', iconName: 'Factory', wardId: 3, wardName: 'P. Long Bình', totalCount: 0, availableCount: 0 },
    { landmarkId: 4, slug: 'kcn-bien-hoa-2', name: 'KCN Biên Hòa 2', shortName: 'KCN Biên Hòa 2', subtitle: 'P. An Bình • Gần Ngã tư Vũng Tàu', category: 'INDUSTRIAL_ZONE', iconName: 'Building2', wardId: 5, wardName: 'P. An Bình', totalCount: 0, availableCount: 0 },
    { landmarkId: 10, slug: 'kcn-ho-nai-loteco', name: 'KCN Hố Nai 3 – Loteco', shortName: 'KCN Hố Nai – Loteco', subtitle: 'P. Hố Nai • Dọc QL1A đi làm ca tiện', category: 'INDUSTRIAL_ZONE', iconName: 'Factory', wardId: 12, wardName: 'P. Hố Nai', totalCount: 0, availableCount: 0 },
    { landmarkId: 5, slug: 'thanh-phu-vinh-cuu', name: 'Khu vực Thạnh Phú – Vĩnh Cửu', shortName: 'Thạnh Phú – Vĩnh Cửu', subtitle: 'Xã Thạnh Phú • Gần KCN Thạnh Phú', category: 'AREA', iconName: 'MapPin', wardId: 4, wardName: 'Xã Thạnh Phú', totalCount: 0, availableCount: 0 },
    { landmarkId: 6, slug: 'kcn-bau-xeo', name: 'KCN Bàu Xéo – Trảng Bom', shortName: 'KCN Bàu Xéo', subtitle: 'TT. Trảng Bom • Cụm KCN & ĐH Lâm Nghiệp', category: 'INDUSTRIAL_ZONE', iconName: 'Factory', wardId: 7, wardName: 'TT. Trảng Bom', totalCount: 0, availableCount: 0 },
    { landmarkId: 7, slug: 'kcn-long-thanh', name: 'KCN Long Thành – QL51', shortName: 'KCN Long Thành', subtitle: 'Tam An – Long Thành • Gần cao tốc & sân bay', category: 'INDUSTRIAL_ZONE', iconName: 'Building2', wardId: 8, wardName: 'Xã Tam An', totalCount: 0, availableCount: 0 },
    { landmarkId: 8, slug: 'lang-dh-thu-duc', name: 'Làng ĐH Quốc Gia – Dĩ An', shortName: 'Làng ĐH – Dĩ An', subtitle: 'Giáp ranh Biên Hòa • KTX ĐHQG & Bến xe MĐ mới', category: 'UNIVERSITY', iconName: 'GraduationCap', wardId: 10, wardName: 'P. Đông Hòa', totalCount: 0, availableCount: 0 },
  ];

  const amenities: Amenity[] = [
    { amenityId: 1, code: 'FREE_HOURS', label: 'Giờ giấc tự do', iconName: 'Clock', isFilterable: true, sortOrder: 1 },
    { amenityId: 2, code: 'PRIVATE_ENTRANCE', label: 'Lối đi riêng', iconName: 'DoorOpen', isFilterable: true, sortOrder: 2 },
    { amenityId: 3, code: 'EN_SUITE_WC', label: 'WC khép kín', iconName: 'Bath', isFilterable: true, sortOrder: 3 },
    { amenityId: 4, code: 'PARKING', label: 'Chỗ để xe', iconName: 'Bike', isFilterable: true, sortOrder: 4 },
    { amenityId: 5, code: 'FINGERPRINT_LOCK', label: 'Khóa vân tay', iconName: 'Fingerprint', isFilterable: false, sortOrder: 5 },
    { amenityId: 6, code: 'HIGH_SPEED_WIFI', label: 'Wi-Fi tốc độ cao', iconName: 'Wifi', isFilterable: false, sortOrder: 6 },
    { amenityId: 7, code: 'SECURITY_CAM_247', label: 'Camera an ninh 24/7', iconName: 'Cctv', isFilterable: false, sortOrder: 7 },
    { amenityId: 8, code: 'MEZZANINE', label: 'Có gác lửng', iconName: 'Layers', isFilterable: false, sortOrder: 8 },
    { amenityId: 9, code: 'AIR_CONDITIONER', label: 'Máy lạnh', iconName: 'Snowflake', isFilterable: true, sortOrder: 9 },
    { amenityId: 10, code: 'BALCONY', label: 'Ban công thoáng', iconName: 'Sun', isFilterable: true, sortOrder: 10 },
    { amenityId: 11, code: 'COOKING_ALLOWED', label: 'Cho nấu ăn', iconName: 'Utensils', isFilterable: true, sortOrder: 11 },
    { amenityId: 12, code: 'WASHING_MACHINE', label: 'Máy giặt chung/riêng', iconName: 'Sparkles', isFilterable: false, sortOrder: 12 },
    { amenityId: 13, code: 'PET_FRIENDLY', label: 'Cho nuôi thú cưng', iconName: 'Heart', isFilterable: true, sortOrder: 13 },
  ];

  const users: StoredUser[] = [
    { userId: 1, fullName: 'Nguyễn Văn An', email: 'khach@nexus.vn', phone: '0911223344', password: 'Nexus@123', role: 'CUSTOMER', zaloPhone: '0911223344', isVerified: true, isActive: true, hasQuickPin: false },
    { userId: 2, fullName: 'Trần Thị Lan Anh (Điều phối Pilot)', email: 'chutro.amata@nexus.vn', phone: '0963159660', password: 'Nexus@123', role: 'LANDLORD', zaloPhone: '0963159660', quickPin: '2026', isVerified: true, isActive: true, hasQuickPin: true, bankBin: 'VCB', bankAccountNo: '0121000889922', bankAccountName: 'TRAN THI LAN ANH' },
    { userId: 3, fullName: 'Cô Lan - Nhà trọ Bửu Long', email: 'chutro.buulong@nexus.vn', phone: '0909445566', password: 'Nexus@123', role: 'LANDLORD', zaloPhone: '0909445566', quickPin: '1234', isVerified: true, isActive: true, hasQuickPin: true },
    { userId: 4, fullName: 'Trần Nguyễn Thanh Đức', email: 'admin@nexus.vn', phone: '0901002026', password: 'Admin@2026', role: 'ADMIN', zaloPhone: '0901002026', quickPin: '2026', isVerified: true, isActive: true, hasQuickPin: true },
    { userId: 5, fullName: 'Anh Minh - Điều phối Cụm KCN', email: 'chutro.dongnai@nexus.vn', phone: '0905667788', password: 'Nexus@123', role: 'LANDLORD', zaloPhone: '0905667788', quickPin: '2026', isVerified: true, isActive: true, hasQuickPin: true },
    { userId: 6, fullName: 'Chú Hùng - Nhà trọ KCN Biên Hòa 2 & Hố Nai', email: 'chutro.anbinh@nexus.vn', phone: '0938112244', password: 'Nexus@123', role: 'LANDLORD', zaloPhone: '0938112244', quickPin: '2026', isVerified: true, isActive: true, hasQuickPin: true, bankBin: 'MB', bankAccountNo: '0938112244', bankAccountName: 'NGUYEN VAN HUNG' },
    { userId: 7, fullName: 'Chị Thảo - Nhà trọ ĐH Công nghệ ĐN & Thạnh Phú', email: 'chutro.trangdai@nexus.vn', phone: '0945223355', password: 'Nexus@123', role: 'LANDLORD', zaloPhone: '0945223355', quickPin: '2026', isVerified: true, isActive: true, hasQuickPin: true, bankBin: 'TCB', bankAccountNo: '190388992211', bankAccountName: 'LE THI THAO' },
    { userId: 8, fullName: 'Anh Khoa - Nhà trọ Làng ĐH Quốc Gia – Dĩ An', email: 'chutro.langdh@nexus.vn', phone: '0979334466', password: 'Nexus@123', role: 'LANDLORD', zaloPhone: '0979334466', quickPin: '2026', isVerified: true, isActive: true, hasQuickPin: true, bankBin: 'ACB', bankAccountNo: '88991122', bankAccountName: 'PHAM DANG KHOA' },
  ];

  const seedSpecs: {
    code: string; ownerId: number; title: string; address: string; wardId: number; landmarkId: number;
    dist: number; secDist: string; price: number; elec: number; water: number; waterType: 'PER_CUBIC' | 'PER_PERSON';
    wifi: number; garbage: number; parking: number; deposit: number; notice: number; sqm: number;
    status: RoomStatus; approval: ApprovalStatus; desc: string; minsAgo: number; amCodes: string[];
  }[] = [
    { code: '#P101', ownerId: 3, title: 'Phòng trọ mới sơn sửa sạch sẽ, đi bộ 5 phút tới ĐH Lạc Hồng CS1', address: 'Số 24/8 Huỳnh Văn Nghệ, P. Bửu Long, TP. Biên Hòa', wardId: 1, landmarkId: 1, dist: 450, secDist: 'ĐH Đồng Nai 4.2km', price: 1650000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1650000, notice: 30, sqm: 18, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng nằm trong khu dân cư yên tĩnh gần ĐH Lạc Hồng Cơ sở 1, phù hợp sinh viên cần không gian học tập. Có cửa sổ thoáng đón nắng sáng, khu phơi đồ riêng có mái che.', minsAgo: 8, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI', 'SECURITY_CAM_247'] },
    { code: '#P102', ownerId: 2, title: 'Phòng trọ gác lửng thoáng mát, giờ giấc tự do gần KCN Amata', address: 'Hẻm 118 Đồng Khởi nối dài, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 800, secDist: 'ĐH Lạc Hồng 2.5km', price: 1800000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1800000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng trọ thiết kế gác lửng cao ráo 1.7m, tối ưu diện tích sinh hoạt cho 1–2 người hoặc công nhân đi làm ca tại KCN Amata. Lối đi riêng tách biệt, khóa vân tay và camera an ninh 24/7.', minsAgo: 15, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'HIGH_SPEED_WIFI', 'SECURITY_CAM_247', 'MEZZANINE'] },
    { code: '#P103', ownerId: 2, title: 'Phòng mini có ban công thoáng mát, hẻm an ninh P. Tân Phong', address: 'KP 4, Nguyễn Ái Quốc, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 700, secDist: 'KCN Amata 3.1km', price: 2100000, elec: 3800, water: 100000, waterType: 'PER_PERSON', wifi: 60000, garbage: 30000, parking: 50000, deposit: 2100000, notice: 30, sqm: 22, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng có ban công riêng hướng gió, gần chợ Tân Phong và trạm xe buýt.', minsAgo: 180, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI', 'SECURITY_CAM_247'] },
    { code: '#P104', ownerId: 2, title: 'Phòng trọ gác đúc kiên cố, hẻm xe hơi an ninh sát cổng KCN Amata', address: 'Hẻm 92 Bùi Văn Hòa nhánh Amata, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 650, secDist: 'KCN Biên Hòa 2 • 3.2km', price: 1900000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1900000, notice: 30, sqm: 22, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng gác đúc bê tông chắc chắn, cách cổng KCN Amata chỉ 3 phút chạy xe.', minsAgo: 60, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'MEZZANINE'] },
    { code: '#P105', ownerId: 3, title: 'Phòng trọ sinh viên giá mềm, sát bên ĐH Đồng Nai giờ giấc tự do', address: 'Hẻm 45 Lê Quý Đôn, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 350, secDist: 'KCN Amata 3.4km', price: 1450000, elec: 3500, water: 80000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1450000, notice: 15, sqm: 16.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng gọn gàng, sạch sẽ, tiết kiệm chi phí cho sinh viên, đi bộ 4 phút tới ĐH Đồng Nai.', minsAgo: 26, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI'] },
    { code: '#P106', ownerId: 2, title: 'Phòng gác lửng mới tinh, khóa vân tay gần ngã tư Amata', address: 'Tổ 14, KP 5, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 950, secDist: 'KCN Biên Hòa 2 • 3km', price: 1850000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1850000, notice: 30, sqm: 21, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Dãy trọ mới sơn trắng sáng, có cửa sổ giếng trời, rất hợp công nhân KCN Amata.', minsAgo: 120, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'MEZZANINE'] },
    { code: '#P107', ownerId: 2, title: 'Phòng trọ rộng 24m² gần KCN Biên Hòa 2, đi Ngã tư Vũng Tàu', address: 'Đường Trần Quốc Toản, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 600, secDist: 'KCN Amata 3.5km', price: 2250000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 50000, deposit: 2250000, notice: 30, sqm: 24, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng rộng cho gia đình nhỏ hoặc 2–3 người ở ghép, hẻm cao ráo không ngập.', minsAgo: 360, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'SECURITY_CAM_247'] },
    { code: '#P108', ownerId: 2, title: 'Phòng trọ sạch thoáng có lối đi riêng, cách cổng Amata 1.1km', address: 'Hẻm 210 Xa lộ Hà Nội, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 1100, secDist: 'ĐH Đồng Nai 2.9km', price: 1750000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1750000, notice: 30, sqm: 19, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng tầng trệt mát mẻ, lối đi riêng không chung chủ, gần nhiều quán ăn bình dân.', minsAgo: 240, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'HIGH_SPEED_WIFI'] },
    { code: '#P109', ownerId: 3, title: 'Phòng trọ có gác gần KCN Thạnh Phú – Công ty Changshin', address: 'Ấp 2, DT768, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 500, secDist: 'ĐH Lạc Hồng 6.8km', price: 1350000, elec: 3500, water: 80000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1350000, notice: 15, sqm: 18, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng giá bình dân cho công nhân KCN Thạnh Phú, chỗ để xe trong nhà.', minsAgo: 540, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P110', ownerId: 3, title: 'Phòng trọ cao cấp có máy lạnh, ban công gần ĐH Lạc Hồng CS2', address: 'Nguyễn Du nối dài, P. Bửu Long, TP. Biên Hòa', wardId: 1, landmarkId: 1, dist: 600, secDist: 'Văn miếu Trấn Biên 900m', price: 2500000, elec: 3800, water: 18000, waterType: 'PER_CUBIC', wifi: 70000, garbage: 30000, parking: 80000, deposit: 2500000, notice: 30, sqm: 25, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng rộng có sẵn máy lạnh inverter, tủ quần áo gỗ.', minsAgo: 1440, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'HIGH_SPEED_WIFI'] },
    { code: '#P111', ownerId: 2, title: 'Phòng trọ giá rẻ cho công nhân đi làm ca tại KCN Biên Hòa 2', address: 'KP 1, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 850, secDist: 'Chợ An Bình 400m', price: 1400000, elec: 3500, water: 90000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1400000, notice: 15, sqm: 16, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng thoáng, trần cao mát, giờ giấc tự do thẻ từ.', minsAgo: 1440, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P112', ownerId: 3, title: 'Phòng trọ mới xây khu Thạnh Phú – Vĩnh Cửu, gần chợ chiều', address: 'Tổ 7, Ấp 1, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 750, secDist: 'KCN Thạnh Phú 800m', price: 1400000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 20000, parking: 0, deposit: 1400000, notice: 30, sqm: 19.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Dãy trọ mới thoáng gió, rất yên tĩnh sau giờ tan ca, có sẵn kệ bếp và bồn rửa chén.', minsAgo: 300, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P114', ownerId: 3, title: 'Phòng trọ 22m² gần ĐH Lạc Hồng CS2, có gác và khu bếp riêng', address: 'Hẻm 80 Huỳnh Văn Nghệ, P. Bửu Long, TP. Biên Hòa', wardId: 1, landmarkId: 1, dist: 850, secDist: 'Chợ Bửu Long 500m', price: 1950000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1950000, notice: 30, sqm: 22, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phù hợp 2 bạn sinh viên ở ghép tiết kiệm chi phí, gác lửng rộng để được 2 nệm.', minsAgo: 420, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P115', ownerId: 2, title: 'Phòng trọ khép kín hẻm xe máy P. Tân Phong, gần siêu thị', address: 'Đồng Khởi, KP 6, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 1200, secDist: 'KCN Amata 2.6km', price: 1700000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1700000, notice: 30, sqm: 18, status: 'BOOKED', approval: 'APPROVED', desc: 'Gần ngã tư Tân Phong, di chuyển thuận tiện trục Đồng Khởi.', minsAgo: 2880, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P116', ownerId: 2, title: 'Phòng trọ tầng 1 thoáng sáng gần KCN Amata, lối đi riêng', address: 'Hẻm 312 Bùi Văn Hòa, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 1400, secDist: 'Lotte Mart 2.2km', price: 1650000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1650000, notice: 30, sqm: 18.5, status: 'BOOKED', approval: 'APPROVED', desc: 'Dãy trọ ít phòng, sạch sẽ, không chung chủ.', minsAgo: 2880, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P117', ownerId: 2, title: 'Phòng trọ có gác lửng & cửa sổ lớn gần KCN Biên Hòa 2', address: 'Hẻm 54 Lê Văn Duyệt, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 700, secDist: 'Ngã tư Vũng Tàu 1.1km', price: 2050000, elec: 3800, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 2050000, notice: 30, sqm: 21.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng mới sơn sửa, nhiều ánh sáng tự nhiên, thuận tiện làm việc tại KCN Biên Hòa 2.', minsAgo: 480, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P118', ownerId: 3, title: 'Phòng trọ sinh viên gọn gàng sát ĐH Đồng Nai cổng sau', address: 'Đường 30 Tháng 4 nhánh, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 400, secDist: 'Công viên Biên Hùng 1.5km', price: 1550000, elec: 3500, water: 90000, waterType: 'PER_PERSON', wifi: 50000, garbage: 20000, parking: 0, deposit: 1550000, notice: 15, sqm: 17, status: 'BOOKED', approval: 'APPROVED', desc: 'Vị trí đắc địa sát ĐH Đồng Nai, nhiều quán cơm sinh viên.', minsAgo: 4320, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P119', ownerId: 3, title: 'Phòng trọ rộng rãi khu Thạnh Phú – Vĩnh Cửu cho gia đình nhỏ', address: 'Ấp 3, DT768, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 1300, secDist: 'KCN Thạnh Phú 1.2km', price: 1750000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1750000, notice: 30, sqm: 24, status: 'BOOKED', approval: 'APPROVED', desc: 'Không gian 24m² rộng rãi, có sân chung thoáng mát.', minsAgo: 4320, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P120', ownerId: 3, title: 'Phòng trọ cao ráo, cửa sổ trời thoáng mát gần ĐH Lạc Hồng CS1', address: 'Hẻm 19 Huỳnh Văn Nghệ, P. Bửu Long, TP. Biên Hòa', wardId: 1, landmarkId: 1, dist: 550, secDist: 'KDL Bửu Long 1km', price: 1850000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1850000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng thiết kế hiện đại, bàn học gắn tường tiện lợi cho sinh viên.', minsAgo: 660, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P121', ownerId: 2, title: 'Phòng trọ mới sơn sửa gần ngã tư Tam Hiệp & KCN Amata', address: 'KP 3, Phạm Văn Thuận, P. Tam Hiệp, TP. Biên Hòa', wardId: 6, landmarkId: 3, dist: 1500, secDist: 'ĐH Đồng Nai 1.8km', price: 2150000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 50000, deposit: 2150000, notice: 30, sqm: 21, status: 'AVAILABLE', approval: 'PENDING', desc: 'Tin mới gửi chờ Admin kiểm duyệt hiển thị.', minsAgo: 45, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P122', ownerId: 3, title: 'Phòng trọ giá tiết kiệm gần Công ty Changshin – Thạnh Phú', address: 'Tổ 3, Ấp 2, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 450, secDist: 'Chợ Thạnh Phú 600m', price: 1250000, elec: 3500, water: 70000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1250000, notice: 15, sqm: 15.5, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng sạch sẽ, chi phí hợp lý cho công nhân Changshin.', minsAgo: 5760, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P123', ownerId: 2, title: 'Phòng trọ có gác lớn 26m² khu P. Long Bình gần KCN Amata', address: 'Hẻm 155 Đồng Khởi, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 1250, secDist: 'BV Đa khoa Đồng Nai 1.9km', price: 2350000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 50000, deposit: 2350000, notice: 30, sqm: 26, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng lớn 26m² có thể ở 3 người thoải mái.', minsAgo: 7200, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P124', ownerId: 2, title: 'Phòng trọ mới đẹp gần ĐH Đồng Nai, giờ giấc tự do khóa vân tay', address: 'Hẻm 12 Nguyễn Ái Quốc, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 600, secDist: 'Quảng trường Tỉnh 1.3km', price: 2200000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 0, deposit: 2200000, notice: 30, sqm: 22.5, status: 'BOOKED', approval: 'APPROVED', desc: 'Khu trọ an ninh tuyệt đối, khóa vân tay 2 lớp.', minsAgo: 7200, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P125', ownerId: 2, title: 'Phòng trọ thoáng mát gần cổng sau KCN Biên Hòa 2', address: 'Đường số 4, KDC An Bình, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 900, secDist: 'BigC Đồng Nai 1.4km', price: 1800000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1800000, notice: 30, sqm: 19, status: 'AVAILABLE', approval: 'PENDING', desc: 'Khu dân cư đường nhựa sạch đẹp, mới gửi chờ Admin duyệt.', minsAgo: 60, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P126', ownerId: 5, title: 'Phòng trọ mới xây gác lửng, giờ giấc tự do gần cổng KCN Bàu Xéo', address: 'Đường Võ Nguyên Giáp nhánh, TT. Trảng Bom, H. Trảng Bom', wardId: 7, landmarkId: 6, dist: 550, secDist: 'ĐH Lâm Nghiệp CS2 1.2km', price: 1550000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1550000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng mới xây cao ráo gần KCN Bàu Xéo, thuận tiện công nhân đi làm ca và sinh viên ĐH Lâm Nghiệp.', minsAgo: 22, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'MEZZANINE'] },
    { code: '#P127', ownerId: 5, title: 'Phòng trọ sinh viên giá mềm sát ĐH Lâm Nghiệp CS2 – Trảng Bom', address: 'Đường 30 Tháng 4, KP 2, TT. Trảng Bom, H. Trảng Bom', wardId: 7, landmarkId: 6, dist: 400, secDist: 'KCN Bàu Xéo 1.6km', price: 1350000, elec: 3500, water: 80000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1350000, notice: 15, sqm: 17.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng giá sinh viên siêu tiết kiệm đi bộ ra ĐH Lâm Nghiệp CS2. Có sẵn bàn học, kệ bếp nhỏ.', minsAgo: 120, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI'] },
    { code: '#P128', ownerId: 5, title: 'Phòng trọ rộng 22m² có lối đi riêng khu phố 3 Trảng Bom', address: 'Khu phố 3, TT. Trảng Bom, H. Trảng Bom', wardId: 7, landmarkId: 6, dist: 900, secDist: 'Chợ Trảng Bom 500m', price: 1700000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1700000, notice: 30, sqm: 22, status: 'BOOKED', approval: 'APPROVED', desc: 'Khu dân cư yên tĩnh, đường bê tông xe hơi vào tận nơi, gần chợ Trảng Bom.', minsAgo: 2880, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P129', ownerId: 5, title: 'Phòng trọ khép kín mới tinh gần KCN Long Thành, đi làm ca thoải mái', address: 'Tổ 5, Ấp 2, Xã Tam An, H. Long Thành', wardId: 8, landmarkId: 7, dist: 650, secDist: 'Quốc lộ 51 • 900m', price: 1750000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1750000, notice: 30, sqm: 20.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Cách cổng KCN Long Thành chỉ 3 phút chạy xe, giờ giấc tự do 24/7, camera an ninh hành lang.', minsAgo: 35, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'SECURITY_CAM_247'] },
    { code: '#P130', ownerId: 5, title: 'Phòng trọ gác đúc thoáng mát gần Ngã 3 Thái Lan & KCN Long Thành', address: 'Đường ĐT777B, Xã Tam An, H. Long Thành', wardId: 8, landmarkId: 7, dist: 1100, secDist: 'Ngã 3 Thái Lan 1.4km', price: 1950000, elec: 3600, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1950000, notice: 30, sqm: 23, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Gác đúc kiên cố thoáng mát, có cửa sổ giếng trời đón gió, thuận tiện ra QL51.', minsAgo: 180, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P131', ownerId: 5, title: 'Phòng trọ máy lạnh tiện nghi cho kỹ sư làm việc tại KCN Long Thành', address: 'Khu dân cư Tam An, H. Long Thành', wardId: 8, landmarkId: 7, dist: 800, secDist: 'Cao tốc Long Thành 2.1km', price: 2450000, elec: 3800, water: 18000, waterType: 'PER_CUBIC', wifi: 70000, garbage: 30000, parking: 50000, deposit: 2450000, notice: 30, sqm: 25, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng đầy đủ máy lạnh, tủ lạnh mini, giường nệm sạch đẹp khu vực an ninh cao.', minsAgo: 1440, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P132', ownerId: 5, title: 'Phòng trọ công nhân giá tiết kiệm gần KCN Nhơn Trạch 2 & 3', address: 'Đường Tôn Đức Thắng, P. Hiệp Phước, H. Nhơn Trạch', wardId: 9, landmarkId: 7, dist: 1400, secDist: 'KCN Nhơn Trạch 2 • 600m', price: 1450000, elec: 3500, water: 90000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1450000, notice: 15, sqm: 18, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng sạch sẽ thoáng mát sát cụm KCN Nhơn Trạch 2 và 3, điện nước giá bình dân, lối đi riêng.', minsAgo: 360, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P133', ownerId: 5, title: 'Phòng trọ có gác lửng an ninh cao gần chợ Hiệp Phước – Nhơn Trạch', address: 'Khu phố Phước Mỹ, P. Hiệp Phước, H. Nhơn Trạch', wardId: 9, landmarkId: 7, dist: 1600, secDist: 'Chợ Hiệp Phước 350m', price: 1650000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1650000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'PENDING', desc: 'Gần chợ Hiệp Phước và tuyến xe buýt công nhân, chờ Admin duyệt hình ảnh thực tế.', minsAgo: 50, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P134', ownerId: 5, title: 'Phòng trọ sinh viên có gác gần KTX Khu B – Làng ĐH Quốc Gia', address: 'Đường Tô Vĩnh Diện, P. Đông Hòa, TP. Dĩ An (Giáp ranh)', wardId: 10, landmarkId: 8, dist: 500, secDist: 'BX Miền Đông mới 1.5km', price: 2150000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 0, deposit: 2150000, notice: 30, sqm: 21, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng có gác lửng rộng cho 2 sinh viên ở ghép, đi bộ ra cụm trường ĐHQG và trạm xe buýt cực tiện.', minsAgo: 18, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'MEZZANINE'] },
    { code: '#P135', ownerId: 5, title: 'Phòng mini mới 23m² khóa vân tay, đi bộ ra Trạm Metro & Làng ĐH', address: 'Đường Thống Nhất nối dài, P. Đông Hòa, TP. Dĩ An (Giáp ranh)', wardId: 10, landmarkId: 8, dist: 750, secDist: 'Ga Metro Suối Tiên 1.8km', price: 2500000, elec: 3800, water: 18000, waterType: 'PER_CUBIC', wifi: 70000, garbage: 30000, parking: 50000, deposit: 2500000, notice: 30, sqm: 23, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Căn hộ mini mới bàn giao, có ban công thoáng mát, phù hợp sinh viên hoặc người đi làm tuyến Biên Hòa – Thủ Đức.', minsAgo: 60, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK', 'HIGH_SPEED_WIFI'] },
    { code: '#P136', ownerId: 5, title: 'Phòng trọ ở ghép 2–3 sinh viên rộng rãi sát ĐH Bách Khoa CS2', address: 'KP Tân Lập, P. Đông Hòa, TP. Dĩ An (Giáp ranh)', wardId: 10, landmarkId: 8, dist: 450, secDist: 'BigC Dĩ An 1.4km', price: 2300000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 0, deposit: 2300000, notice: 30, sqm: 24.5, status: 'BOOKED', approval: 'APPROVED', desc: 'Diện tích rộng rãi ở nhóm 2–3 bạn thoải mái, sát tuyến xe buýt số 8, 19, 53.', minsAgo: 2880, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI'] },
    { code: '#P137', ownerId: 5, title: 'Phòng trọ thoáng mát gần cổng sau KCN Bàu Xéo, bãi xe miễn phí', address: 'Đường Sông Mây, TT. Trảng Bom, H. Trảng Bom', wardId: 7, landmarkId: 6, dist: 700, secDist: 'KCN Sông Mây 2.8km', price: 1500000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 20000, parking: 0, deposit: 1500000, notice: 30, sqm: 19, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng thoáng mát hướng gió, giữ xe miễn phí, khu vực an ninh có camera giám sát 24/7.', minsAgo: 300, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'SECURITY_CAM_247'] },
    { code: '#P138', ownerId: 2, title: 'Phòng trọ sinh viên gác lửng mát mẻ cách ĐH Đồng Nai 350m', address: 'Hẻm 45 Lê Quý Đôn, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 350, secDist: 'Chợ Tân Phong 500m', price: 1750000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1750000, notice: 30, sqm: 19.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng gần cổng sau ĐH Đồng Nai, đi bộ 4 phút tới lớp. Có gác lửng gỗ chắc chắn.', minsAgo: 40, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P139', ownerId: 2, title: 'Phòng trọ tiết kiệm cho nữ sinh viên P. Tân Phong, giờ tự do có vân tay', address: 'KP 6, P. Tân Phong, TP. Biên Hòa', wardId: 2, landmarkId: 2, dist: 600, secDist: 'Bệnh viện 7B 900m', price: 1550000, elec: 3500, water: 90000, waterType: 'PER_PERSON', wifi: 50000, garbage: 25000, parking: 0, deposit: 1550000, notice: 30, sqm: 17.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Dãy trọ ưu tiên sinh viên yên tĩnh, cổng vân tay an ninh, đồng hồ điện từng phòng rõ ràng.', minsAgo: 120, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P140', ownerId: 2, title: 'Căn studio mini 24m² có máy lạnh sẵn, sát trục đường Đồng Khởi', address: 'Nguyễn Văn Hoa, P. Tam Hiệp, TP. Biên Hòa', wardId: 6, landmarkId: 2, dist: 1100, secDist: 'ĐH Đồng Nai 1.1km', price: 2350000, elec: 3800, water: 18000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 50000, deposit: 2350000, notice: 30, sqm: 24, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng mới lắp máy lạnh inverter tiết kiệm điện, gần Ngã tư Amata và ĐH Đồng Nai.', minsAgo: 180, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI'] },
    { code: '#P141', ownerId: 2, title: 'Phòng trọ mới sạch sẽ cho công nhân KCN Biên Hòa 2, cách cổng 600m', address: 'KP 2, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 600, secDist: 'Ngã tư Vũng Tàu 1.2km', price: 1650000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1650000, notice: 30, sqm: 18, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Đi làm ca ngày hay ca đêm đều thuận tiện, lối đi rộng thoáng, camera từng dãy.', minsAgo: 60, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P142', ownerId: 2, title: 'Phòng gác lửng 22m² ở gia đình nhỏ gần Ngã tư Vũng Tàu & KCN BH2', address: 'Trần Quốc Toản, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 850, secDist: 'BigC Đồng Nai 1.4km', price: 1950000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1950000, notice: 30, sqm: 22, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Gác lửng đúc rộng, nấu ăn thoải mái, phù hợp cặp vợ chồng trẻ làm việc tại KCN Biên Hòa 2.', minsAgo: 240, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P143', ownerId: 2, title: 'Phòng trọ giá mềm 1.4 triệu gần KCN Biên Hòa 2 & Bến xe Ngã tư Vũng Tàu', address: 'Hẻm 310 Xa lộ Hà Nội, P. An Bình, TP. Biên Hòa', wardId: 5, landmarkId: 4, dist: 950, secDist: 'KCN Biên Hòa 2 950m', price: 1400000, elec: 3500, water: 80000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1400000, notice: 15, sqm: 16, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng trệt cao ráo không ngập, nước khoán tiết kiệm, báo trước 15 ngày hoàn đủ cọc.', minsAgo: 360, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P144', ownerId: 2, title: 'Phòng trọ mới xây có gác, sát KCN Hố Nai 3 & Loteco', address: 'Đường Điểu Xiển, P. Hố Nai, TP. Biên Hòa', wardId: 12, landmarkId: 10, dist: 500, secDist: 'KCN Amata 2.8km', price: 1600000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1600000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Vị trí cực gần KCN Loteco và KCN Hố Nai 3, phòng gạch men sạch sẽ, có kệ bếp.', minsAgo: 50, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P145', ownerId: 2, title: 'Phòng trọ dãy trệt giá bình dân gần Chợ Sặt & KCN Hố Nai', address: 'KP 5, P. Hố Nai, TP. Biên Hòa', wardId: 12, landmarkId: 10, dist: 750, secDist: 'Chợ Sặt 400m', price: 1350000, elec: 3400, water: 80000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1000000, notice: 15, sqm: 16.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng dãy trệt xe máy chạy thẳng vào phòng, giá hỗ trợ công nhân, cọc nhẹ 1 triệu.', minsAgo: 180, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P146', ownerId: 2, title: 'Phòng trọ 22m² cửa sổ thoáng gần Công viên 30/4 & KCN Loteco', address: 'Hẻm 22 QL1A, P. Hố Nai, TP. Biên Hòa', wardId: 12, landmarkId: 10, dist: 650, secDist: 'Công viên 30/4 • 600m', price: 1800000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1800000, notice: 30, sqm: 22, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Khu vực sầm uất gần QL1A, đi làm ca rất tiện tuyến xe đưa rước, khóa vân tay.', minsAgo: 300, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P147', ownerId: 2, title: 'Phòng mini có ban công phơi riêng, trục KCN Hố Nai – Amata', address: 'Đường Thanh Hóa, P. Hố Nai, TP. Biên Hòa', wardId: 12, landmarkId: 10, dist: 900, secDist: 'KCN Amata 3km', price: 2050000, elec: 3800, water: 15000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 0, deposit: 2050000, notice: 30, sqm: 23, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng tầng 2 có ban công riêng cực thoáng, trang bị sẵn tủ gỗ và quạt trần.', minsAgo: 420, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI'] },
    { code: '#P148', ownerId: 3, title: 'Phòng trọ sinh viên mới đẹp cách ĐH Công nghệ Đồng Nai (DNTU) 300m', address: 'Đường Nguyễn Khuyến, P. Trảng Dài, TP. Biên Hòa', wardId: 11, landmarkId: 9, dist: 300, secDist: 'Ngã tư Tân Phong 1.8km', price: 1600000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1600000, notice: 30, sqm: 19, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Đi bộ 3 phút tới cổng ĐH Công nghệ Đồng Nai, khu dân cư sinh viên đông vui.', minsAgo: 20, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'HIGH_SPEED_WIFI'] },
    { code: '#P149', ownerId: 3, title: 'Phòng có gác lửng gỗ ở ghép 2 bạn sinh viên DNTU, giờ giấc tự do', address: 'KP 3, P. Trảng Dài, TP. Biên Hòa', wardId: 11, landmarkId: 9, dist: 450, secDist: 'Chợ Trảng Dài 500m', price: 1850000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1850000, notice: 30, sqm: 21.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Gác lửng rộng đủ chỗ cho 2 giường học tập, hẻm bê tông sạch sẽ, hợp đồng minh bạch.', minsAgo: 120, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P150', ownerId: 3, title: 'Phòng trọ giá sinh viên 1.35tr/tháng gần cổng ĐH Công nghệ Đồng Nai', address: 'Hẻm 88 Bùi Trọng Nghĩa, P. Trảng Dài, TP. Biên Hòa', wardId: 11, landmarkId: 9, dist: 550, secDist: 'ĐH Đồng Nai 3.2km', price: 1350000, elec: 3500, water: 80000, waterType: 'PER_PERSON', wifi: 40000, garbage: 20000, parking: 0, deposit: 1350000, notice: 30, sqm: 16, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng thoáng sáng tiết kiệm cho sinh viên ở 1 mình, WC khép kín và kệ bếp nhỏ.', minsAgo: 240, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P151', ownerId: 3, title: 'Phòng mới khép kín có khóa vân tay, sát trục Nguyễn Khuyến – Trảng Dài', address: 'KP 4, P. Trảng Dài, TP. Biên Hòa', wardId: 11, landmarkId: 9, dist: 700, secDist: 'KCN Amata 3.8km', price: 1750000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 1750000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Khu trọ mới sơn sửa, trang bị khóa vân tay và camera toàn khu.', minsAgo: 360, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P152', ownerId: 3, title: 'Phòng trọ công nhân Thạnh Phú mới sạch, gần cổng KCN Changshin 500m', address: 'Tổ 6, Ấp 2, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 500, secDist: 'Chợ Thạnh Phú 400m', price: 1450000, elec: 3500, water: 12000, waterType: 'PER_CUBIC', wifi: 40000, garbage: 20000, parking: 0, deposit: 1000000, notice: 15, sqm: 18, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Đi bộ đi làm KCN Thạnh Phú – Changshin, giá điện nước đúng đồng hồ.', minsAgo: 120, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P153', ownerId: 3, title: 'Phòng gác lửng gia đình khu Thạnh Phú – Vĩnh Cửu, sân rộng thoáng', address: 'Đồng Khởi nối dài, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 750, secDist: 'KCN Amata 5km', price: 1700000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1700000, notice: 30, sqm: 21, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Sân phơi rộng rãi, có gác lửng lót ván chắc chắn.', minsAgo: 300, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P154', ownerId: 3, title: 'Phòng trọ ban công thoáng gió P. Bửu Long, đi bộ tới ĐH Lạc Hồng CS2', address: 'KP 2, P. Bửu Long, TP. Biên Hòa', wardId: 1, landmarkId: 1, dist: 480, secDist: 'KDL Bửu Long 700m', price: 1750000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1750000, notice: 30, sqm: 19, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phòng có ban công hướng mát, gần dãy quán ăn sinh viên Bửu Long.', minsAgo: 60, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P155', ownerId: 2, title: 'Phòng trọ mới có tủ lạnh mini & kệ bếp ngay cổng KCN Amata', address: 'KP 1, P. Long Bình, TP. Biên Hòa', wardId: 3, landmarkId: 3, dist: 520, secDist: 'Lotte Mart 1.6km', price: 2000000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 2000000, notice: 30, sqm: 21, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Trang bị sẵn kệ bếp đá hoa cương, WC riêng và hệ thống khóa vân tay.', minsAgo: 120, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'FINGERPRINT_LOCK'] },
    { code: '#P156', ownerId: 3, title: 'Phòng trọ sạch thoáng 17.5m² ngay ngã ba Thạnh Phú – Vĩnh Cửu', address: 'Đường TL768, Xã Thạnh Phú, H. Vĩnh Cửu', wardId: 4, landmarkId: 5, dist: 650, secDist: 'Chợ Thạnh Phú 350m', price: 1400000, elec: 3500, water: 12000, waterType: 'PER_CUBIC', wifi: 40000, garbage: 20000, parking: 0, deposit: 1400000, notice: 30, sqm: 17.5, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Khu nhà trọ gia đình quản lý trực tiếp, giá điện nước công khai trên cửa phòng.', minsAgo: 360, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P157', ownerId: 5, title: 'Phòng trọ gác lửng 21m² gần Ngã tư Trảng Bom & KCN Bàu Xéo', address: 'KP 3, TT. Trảng Bom, H. Trảng Bom', wardId: 7, landmarkId: 6, dist: 620, secDist: 'ĐH Lâm Nghiệp CS2 • 1.2km', price: 1650000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 20000, parking: 0, deposit: 1650000, notice: 30, sqm: 21, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Thuận tiện cho cả sinh viên ĐH Lâm Nghiệp CS2 và công nhân KCN Bàu Xéo.', minsAgo: 180, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P158', ownerId: 5, title: 'Phòng trọ mới xây 20m² gần cổng chính KCN Long Thành & QL51', address: 'Ấp 3, Xã Tam An, H. Long Thành', wardId: 8, landmarkId: 7, dist: 580, secDist: 'Chợ Long Thành 2.1km', price: 1800000, elec: 3500, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1800000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Khu dân cư mới an ninh, không ngập nước, có chỗ để xe có camera.', minsAgo: 240, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P159', ownerId: 5, title: 'Phòng trọ gác lửng 20m² gần KTX Khu B – Làng ĐH Quốc Gia', address: 'Hai Bà Trưng, P. Đông Hòa, TP. Dĩ An (Giáp ranh)', wardId: 10, landmarkId: 8, dist: 600, secDist: 'KTX Khu B 600m', price: 2100000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 0, deposit: 2100000, notice: 30, sqm: 20, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Sát khu KTX ĐHQG, tuyến xe buýt đi thẳng Biên Hòa và trung tâm TP.HCM.', minsAgo: 120, amCodes: ['FREE_HOURS', 'PRIVATE_ENTRANCE', 'EN_SUITE_WC', 'PARKING', 'MEZZANINE'] },
    { code: '#P160', ownerId: 5, title: 'Phòng sinh viên tiết kiệm 1.85tr có cửa sổ thoáng cạnh BX Miền Đông mới', address: 'KP Nội Hóa, P. Đông Hòa, TP. Dĩ An (Giáp ranh)', wardId: 10, landmarkId: 8, dist: 950, secDist: 'Ga Metro Suối Tiên 1.5km', price: 1850000, elec: 3800, water: 16000, waterType: 'PER_CUBIC', wifi: 60000, garbage: 30000, parking: 0, deposit: 1850000, notice: 30, sqm: 18, status: 'AVAILABLE', approval: 'APPROVED', desc: 'Phù hợp sinh viên ĐH Bách Khoa, ĐH CNTT, di chuyển nhanh bằng xe buýt hoặc Metro.', minsAgo: 300, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P161', ownerId: 3, title: 'Phòng mini có máy lạnh cách ĐH Công nghệ ĐN 400m (Đã cọc)', address: 'Bùi Trọng Nghĩa, P. Trảng Dài, TP. Biên Hòa', wardId: 11, landmarkId: 9, dist: 400, secDist: 'Chợ Trảng Dài 300m', price: 2150000, elec: 3800, water: 15000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 30000, parking: 0, deposit: 2150000, notice: 30, sqm: 21, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng đầy đủ máy lạnh, tủ lạnh, vừa có nhóm sinh viên DNTU giữ cọc.', minsAgo: 1440, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
    { code: '#P162', ownerId: 2, title: 'Phòng trọ trệt rộng sát KCN Hố Nai 3 (Đã nhận cọc)', address: 'KP 8, P. Hố Nai, TP. Biên Hòa', wardId: 12, landmarkId: 10, dist: 480, secDist: 'KCN Amata 2.5km', price: 1550000, elec: 3500, water: 14000, waterType: 'PER_CUBIC', wifi: 50000, garbage: 25000, parking: 0, deposit: 1550000, notice: 30, sqm: 18.5, status: 'BOOKED', approval: 'APPROVED', desc: 'Phòng công nhân sát cổng KCN Hố Nai 3, vừa nhận cọc chuyển vào đầu tuần.', minsAgo: 2880, amCodes: ['FREE_HOURS', 'EN_SUITE_WC', 'PARKING'] },
  ];

  const rooms: Room[] = seedSpecs.map((s, idx) => {
    const id = idx + 1;
    const resolvedOwnerId =
      s.wardId === 5 || s.wardId === 12
        ? 6
        : s.wardId === 4 || s.wardId === 11
        ? 7
        : s.wardId === 10
        ? 8
        : s.ownerId;
    const owner = users.find((u) => u.userId === resolvedOwnerId)!;
    const ward = wards.find((w) => w.wardId === s.wardId)!;
    const lm = landmarks.find((l) => l.landmarkId === s.landmarkId)!;
    const imgs = makeRoomImages(id);
    const ams = amenities.filter((a) => s.amCodes.includes(a.code));
    return {
      roomId: id,
      roomCode: s.code,
      ownerUserId: owner.userId,
      ownerName: owner.fullName,
      ownerVerified: owner.isVerified,
      title: s.title,
      address: s.address,
      wardId: ward.wardId,
      wardName: ward.name,
      district: ward.district,
      primaryLandmarkId: lm.landmarkId,
      landmarkName: lm.name,
      landmarkShortName: lm.shortName,
      landmarkSlug: lm.slug,
      distanceMeters: s.dist,
      secondaryDistanceText: s.secDist,
      monthlyPrice: s.price,
      electricityPrice: s.elec,
      waterPrice: s.water,
      waterBillingType: s.waterType,
      wifiFee: s.wifi,
      garbageFee: s.garbage,
      parkingFee: s.parking,
      depositAmount: s.deposit,
      noticeDays: s.notice,
      areaSqm: s.sqm,
      status: s.status,
      approvalStatus: s.approval,
      description: s.desc,
      zaloPhone: owner.zaloPhone || owner.phone,
      contactName: owner.fullName,
      viewCount: 80 + id * 7,
      inquiryCount: id <= 6 ? 2 : 0,
      isSaved: false,
      updatedAt: ago(s.minsAgo),
      createdAt: ago(s.minsAgo + 1440 * 5),
      primaryImageUrl: imgs[0].imageUrl,
      images: imgs,
      amenities: ams,
    };
  });

  return {
    users,
    wards,
    landmarks,
    amenities,
    rooms,
    savedByUser: { 1: [1, 2, 6] },
    inquiries: [
      { inquiryId: 1, roomId: 2, customerUserId: 1, customerName: 'Nguyễn Văn An', customerPhone: '0911223344', estimatedMonthlyTotal: 2115000, channel: 'ZALO_WEB', leadStatus: 'SCHEDULED', appointmentNote: 'Hẹn xem phòng lúc 17h30 chiều nay', createdAt: ago(120) },
      { inquiryId: 2, roomId: 1, customerUserId: 1, customerName: 'Nguyễn Văn An', customerPhone: '0911223344', estimatedMonthlyTotal: 1965000, channel: 'ZALO_WEB', leadStatus: 'NEW', appointmentNote: 'Khách hỏi chi phí điện nước và chỗ để xe', createdAt: ago(180) },
      { inquiryId: 3, roomId: 5, customerUserId: null, customerName: 'Khách vãng lai', customerPhone: null, estimatedMonthlyTotal: 1765000, channel: 'ZALO_QR', leadStatus: 'NEW', appointmentNote: 'Quét mã QR từ trang chi tiết', createdAt: ago(300) },
      { inquiryId: 4, roomId: 25, customerUserId: null, customerName: 'Công nhân KCN Bàu Xéo', customerPhone: '0977334455', estimatedMonthlyTotal: 1856000, channel: 'ZALO_QR', leadStatus: 'NEW', appointmentNote: 'Hẹn cuối tuần qua xem phòng #P126', createdAt: ago(90) },
      { inquiryId: 5, roomId: 33, customerUserId: 1, customerName: 'Nguyễn Văn An', customerPhone: '0911223344', estimatedMonthlyTotal: 2494000, channel: 'ZALO_WEB', leadStatus: 'NEW', appointmentNote: 'Hỏi ghép 2 sinh viên phòng #P134 gần Làng ĐH', createdAt: ago(40) },
    ],
    reports: [
      {
        reportId: 1,
        roomId: 3,
        roomCode: '#P103',
        roomTitle: rooms[2].title,
        reporterUserId: 1,
        ownerUserId: 2,
        ownerName: users[1].fullName,
        ownerPenaltyCount: 0,
        reason: 'Kiểm tra trạng thái phòng',
        details: 'Nhờ Admin xác minh lại phòng #P103 xem chủ đã cho thuê chưa.',
        reportStatus: 'OPEN',
        resolutionType: null,
        createdAt: ago(240),
        reporterName: 'Nguyễn Văn An',
      },
    ],
    siteConfig: {
      heroNotice: 'Mùa nhập học & tuyển dụng 2026: 100% phòng công khai minh bạch giá điện nước & Phiếu chốt giá trước khi cọc.',
      spotlightRoomCode: '#P102',
      defaultZaloPhone: '0901002026',
      defaultContactName: 'Nexus Điều Phối Tư Vấn (Pilot)',
    },
    verifications: [1, 2, 6, 8, 33, 37, 40, 43, 47, 51, 1, 2, 37, 43, 47, 53, 58].map((rid, idx) => ({
      verificationId: idx + 1,
      roomId: rid,
      verifierUserId: idx % 2 === 0 ? 1 : null,
      isAccurate: true,
      note: 'Người xem xác nhận giá phòng & điện nước đúng tin đăng',
      createdAt: ago(120 + idx * 45),
    })),
    logs: [
      { logId: 1, roomId: 2, roomCode: '#P102', oldStatus: 'BOOKED', newStatus: 'AVAILABLE', changedAt: ago(15), note: 'Chủ trọ xác nhận phòng còn trống', actorName: 'Trần Thị Lan Anh' },
      { logId: 2, roomId: 4, roomCode: '#P104', oldStatus: 'AVAILABLE', newStatus: 'BOOKED', changedAt: ago(60), note: 'Đã nhận cọc giữ phòng', actorName: 'Trần Thị Lan Anh' },
    ],
    tenants: [
      {
        tenantLeaseId: 1,
        roomId: 3,
        roomCode: '#P103',
        tenantName: 'Nguyễn Văn An',
        tenantPhone: '0911223344',
        moveInDate: '2026-10-01',
        leaseEndDate: '2027-04-01',
        depositPaid: 2100000,
        lastElecIndex: 1240,
        lastWaterIndex: 86,
        isActive: true,
        checkedOutAt: null,
        updatedAt: ago(120),
      },
      {
        tenantLeaseId: 2,
        roomId: 4,
        roomCode: '#P104',
        tenantName: 'Phạm Thị Thu Hà (Sinh viên Lạc Hồng)',
        tenantPhone: '0977889922',
        moveInDate: '2026-10-01',
        leaseEndDate: '2027-04-01',
        depositPaid: 1900000,
        lastElecIndex: 1240,
        lastWaterIndex: 86,
        isActive: true,
        checkedOutAt: null,
        updatedAt: ago(120),
      },
      {
        tenantLeaseId: 3,
        roomId: 10,
        roomCode: '#P110',
        tenantName: 'Nguyễn Minh Tuấn (Nhân viên văn phòng)',
        tenantPhone: '0912334455',
        moveInDate: '2026-10-01',
        leaseEndDate: '2027-04-01',
        depositPaid: 2500000,
        lastElecIndex: 1240,
        lastWaterIndex: 86,
        isActive: true,
        checkedOutAt: null,
        updatedAt: ago(120),
      },
    ],
    bills: [
      {
        billId: 1,
        roomId: 3,
        roomCode: '#P103',
        billingMonth: '2026-11',
        tenantName: 'Nguyễn Văn An',
        tenantPhone: '0911223344',
        baseRent: 2100000,
        oldElec: 1180,
        newElec: 1240,
        elecAmount: 228000,
        oldWater: 81,
        newWater: 86,
        waterAmount: 100000,
        fixedFees: 140000,
        extraFee: 0,
        totalAmount: 2568000,
        isPaid: false,
        paidAt: null,
        note: 'Tiền phòng tháng 11/2026 — hạn đóng mùng 5',
        createdAt: ago(200),
      },
      {
        billId: 2,
        roomId: 4,
        roomCode: '#P104',
        billingMonth: '2026-11',
        tenantName: 'Phạm Thị Thu Hà (Sinh viên Lạc Hồng)',
        tenantPhone: '0977889922',
        baseRent: 1900000,
        oldElec: 1180,
        newElec: 1240,
        elecAmount: 210000,
        oldWater: 81,
        newWater: 86,
        waterAmount: 75000,
        fixedFees: 80000,
        extraFee: 0,
        totalAmount: 2265000,
        isPaid: false,
        paidAt: null,
        note: 'Chờ thu tiền trọ đầu tháng',
        createdAt: ago(200),
      },
    ],
  };
}

function loadDb(): StaticDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaticDbState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.rooms)) {
        // Self-heal stale localStorage schemas so Admin & new oversight modules never break
        let mutated = false;
        const adminAccount = parsed.users.find((u) => u.email.toLowerCase() === 'admin@nexus.vn');
        if (!adminAccount) {
          const defaults = createInitialDb();
          const defaultAdmin = defaults.users.find((u) => u.role === 'ADMIN');
          if (defaultAdmin) {
            parsed.users.push(defaultAdmin);
            mutated = true;
          }
        } else if (adminAccount.role !== 'ADMIN' || !adminAccount.isActive) {
          adminAccount.role = 'ADMIN';
          adminAccount.isActive = true;
          mutated = true;
        }
        if (!Array.isArray(parsed.tenants) || !Array.isArray(parsed.bills)) {
          const defaults = createInitialDb();
          if (!Array.isArray(parsed.tenants)) parsed.tenants = defaults.tenants ?? [];
          if (!Array.isArray(parsed.bills)) parsed.bills = defaults.bills ?? [];
          mutated = true;
        }
        if (mutated) saveDb(parsed);
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: StaticDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota
  }
}

function currentStaticUser(db: StaticDbState, token: string | null): StoredUser | null {
  if (!token) return null;
  if (token.startsWith(TOKEN_PREFIX)) {
    const userId = Number(token.slice(TOKEN_PREFIX.length));
    return db.users.find((u) => u.userId === userId && u.isActive) ?? null;
  }
  // Gracefully map a live JWT token (e.g., when switching from local SQL server to static demo fallback)
  const parts = token.split('.');
  if (parts.length === 3) {
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='));
      const payload = JSON.parse(json) as Record<string, unknown>;
      const email = String(
        payload.email ??
          payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] ??
          ''
      )
        .trim()
        .toLowerCase();
      if (email) {
        const byEmail = db.users.find((u) => u.email.toLowerCase() === email && u.isActive);
        if (byEmail) return byEmail;
      }
      const subId = Number(
        payload.sub ??
          payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] ??
          0
      );
      if (subId > 0) {
        const byId = db.users.find((u) => u.userId === subId && u.isActive);
        if (byId) return byId;
      }
    } catch {
      // ignore invalid jwt payload
    }
  }
  return null;
}

function computeOwnerTrustScore(db: StaticDbState, ownerUserId: number): { trustScore: number; penaltyCount: number } {
  const owner = db.users.find((u) => u.userId === ownerUserId);
  const penaltyCount = owner?.penaltyCount ?? 0;
  const ownerRoomIds = new Set(db.rooms.filter((r) => r.ownerUserId === ownerUserId).map((r) => r.roomId));
  const verifications = (db.verifications ?? []).filter((v) => ownerRoomIds.has(v.roomId) && v.isAccurate).length;
  const openReports = db.reports.filter((rep) => ownerRoomIds.has(rep.roomId) && rep.reportStatus === 'OPEN').length;
  const raw = 92 + verifications * 2 - penaltyCount * 15 - openReports * 6;
  return { trustScore: Math.max(20, Math.min(100, raw)), penaltyCount };
}

function decorateRooms(db: StaticDbState, rooms: Room[], userId?: number | null): Room[] {
  const savedSet = new Set(userId ? db.savedByUser[userId] ?? [] : []);
  const verifications = db.verifications ?? [];
  return rooms.map((r) => {
    const owner = db.users.find((u) => u.userId === r.ownerUserId);
    const ward = db.wards.find((w) => w.wardId === r.wardId);
    const landmark = db.landmarks.find((l) => l.landmarkId === r.primaryLandmarkId);
    const ownerTrust = computeOwnerTrustScore(db, r.ownerUserId);
    const sortedImages = [...(r.images ?? [])].sort(
      (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder || a.imageId - b.imageId
    );
    return {
      ...r,
      ownerName: owner?.fullName ?? r.ownerName,
      ownerVerified: owner ? owner.isVerified : r.ownerVerified,
      wardName: ward?.name ?? r.wardName,
      district: ward?.district ?? r.district,
      landmarkName: landmark?.name ?? r.landmarkName,
      landmarkShortName: landmark?.shortName ?? r.landmarkShortName,
      primaryImageUrl: sortedImages[0]?.imageUrl ?? r.primaryImageUrl,
      images: sortedImages,
      inquiryCount: db.inquiries.filter((i) => i.roomId === r.roomId).length,
      verifiedMatchCount: verifications.filter((v) => v.roomId === r.roomId && v.isAccurate).length,
      openReportCount: db.reports.filter((rep) => rep.roomId === r.roomId && rep.reportStatus === 'OPEN').length,
      ownerPenaltyCount: ownerTrust.penaltyCount,
      ownerTrustScore: ownerTrust.trustScore,
      isSaved: savedSet.has(r.roomId),
      hasVerified: Boolean(userId && verifications.some((v) => v.roomId === r.roomId && v.verifierUserId === userId)),
    };
  });
}

function isOwnerActive(db: StaticDbState, ownerUserId: number): boolean {
  const owner = db.users.find((u) => u.userId === ownerUserId);
  return owner ? owner.isActive : true;
}

function getPublicApprovedRooms(db: StaticDbState): Room[] {
  return db.rooms.filter((r) => r.approvalStatus === 'APPROVED' && isOwnerActive(db, r.ownerUserId));
}

function computeApprovedSummary(db: StaticDbState): RoomSummaryStats {
  const approved = getPublicApprovedRooms(db);
  return {
    totalRooms: approved.length,
    availableRooms: approved.filter((r) => r.status === 'AVAILABLE').length,
    bookedRooms: approved.filter((r) => r.status === 'BOOKED').length,
  };
}

export const staticApi = {
  isStaticToken(token: string | null): boolean {
    return Boolean(token && token.startsWith(TOKEN_PREFIX));
  },

  login(identifier: string, password: string): AuthResponse {
    const db = loadDb();
    const raw = identifier.trim();
    const idLower = raw.toLowerCase();
    const aliasEmail = idLower.includes('@') ? idLower : `${idLower}@nexus.vn`;
    const digits = raw.replace(/\D/g, '');
    const altPhone = digits.length === 9 ? `0${digits}` : digits;

    const user = db.users.find(
      (u) =>
        (u.email.toLowerCase() === idLower ||
          u.email.toLowerCase() === aliasEmail ||
          u.phone === raw ||
          (digits.length > 0 && (u.phone === digits || u.phone === altPhone))) &&
        u.password === password
    );
    if (!user) throw new Error('Email/SĐT hoặc mật khẩu không chính xác.');
    if (!user.isActive) throw new Error('Tài khoản đang bị tạm khóa.');
    const { password: _pw, quickPin: _pin, ...dto } = user;
    return { token: `${TOKEN_PREFIX}${user.userId}`, user: dto };
  },

  register(payload: {
    fullName: string; email: string; phone: string; password: string;
    role: 'CUSTOMER' | 'LANDLORD'; zaloPhone?: string; quickPin?: string;
  }): AuthResponse {
    const db = loadDb();
    const fullName = payload.fullName.trim();
    const email = payload.email.trim().toLowerCase();
    const phone = payload.phone.trim();
    if (!fullName || !email || payload.password.length < 6) {
      throw new Error('Vui lòng nhập đầy đủ họ tên, email và mật khẩu từ 6 ký tự.');
    }
    if (!isValidEmail(email)) {
      throw new Error('Địa chỉ Email không đúng định dạng.');
    }
    if (!isValidVnPhone(phone)) {
      throw new Error('Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    }
    const zalo = payload.zaloPhone?.trim() || phone;
    if (!isValidVnPhone(zalo)) {
      throw new Error('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    }
    const role: UserRole = payload.role === 'LANDLORD' ? 'LANDLORD' : 'CUSTOMER';
    const rawPin = payload.quickPin?.trim() || '';
    if (role === 'LANDLORD' && rawPin && !/^\d{4}$/.test(rawPin)) {
      throw new Error('Mã PIN nhanh phải gồm đúng 4 chữ số.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email || u.phone === phone)) {
      throw new Error('Email hoặc số điện thoại này đã được đăng ký.');
    }
    const nextId = Math.max(0, ...db.users.map((u) => u.userId)) + 1;
    const created: StoredUser = {
      userId: nextId,
      fullName,
      email,
      phone,
      password: payload.password,
      role,
      zaloPhone: zalo,
      quickPin: role === 'LANDLORD' ? (rawPin || '2026') : null,
      isVerified: role === 'CUSTOMER',
      isActive: true,
      hasQuickPin: role === 'LANDLORD',
    };
    db.users.push(created);
    saveDb(db);
    const { password: _pw, quickPin: _pin, ...dto } = created;
    return { token: `${TOKEN_PREFIX}${created.userId}`, user: dto };
  },

  me(token: string | null): { user: AuthUser } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Phiên đăng nhập hết hạn.');
    const { password: _pw, quickPin: _pin, ...dto } = user;
    return { user: dto };
  },

  verifyPin(token: string | null, pin: string): { valid: boolean; message: string } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || (user.role !== 'LANDLORD' && user.role !== 'ADMIN')) {
      throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ hoặc Quản trị viên.');
    }
    if ((user.quickPin ?? '2026') !== pin.trim()) {
      throw new Error('Mã PIN không chính xác.');
    }
    return { valid: true, message: 'Đã mở khóa thao tác nhanh.' };
  },

  changePassword(currentPassword: string, newPassword: string, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Phiên đăng nhập hết hạn.');
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      throw new Error('Mật khẩu mới phải từ 6 ký tự trở lên.');
    }
    if (user.password !== currentPassword) {
      throw new Error('Mật khẩu hiện tại không chính xác.');
    }
    if (currentPassword === newPassword) {
      throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
    }
    user.password = newPassword;
    saveDb(db);
    return { updated: true, message: 'Đã đổi mật khẩu thành công!' };
  },

  requestPasswordReset(identifier: string, note?: string) {
    const clean = identifier.trim();
    if (!clean) throw new Error('Vui lòng nhập Email hoặc Số điện thoại đã đăng ký.');
    const db = loadDb();
    db.passwordResetRequests = db.passwordResetRequests ?? [];
    const lower = clean.toLowerCase();
    const digits = clean.replace(/\D/g, '');
    const matched = db.users.find(
      (u) =>
        u.email.toLowerCase() === lower ||
        u.phone === clean ||
        (digits.length >= 9 && (u.phone === digits || u.phone === `0${digits}`))
    );
    const nextId = Math.max(0, ...db.passwordResetRequests.map((r) => r.requestId)) + 1;
    db.passwordResetRequests.unshift({
      requestId: nextId,
      userId: matched?.userId ?? null,
      identifier: clean,
      userFullName: matched?.fullName ?? null,
      userEmail: matched?.email ?? null,
      userRole: matched?.role ?? null,
      note: note?.trim() || null,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    });
    saveDb(db);
    return {
      submitted: true,
      message: 'Đã gửi yêu cầu hỗ trợ cấp lại mật khẩu tới Quản trị viên Nexus. Vui lòng chờ liên hệ xác minh qua SĐT/Zalo.',
    };
  },

  bootstrap(token: string | null): BootstrapData {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    const approved = getPublicApprovedRooms(db);

    const wards = db.wards.map((w) => ({
      ...w,
      roomCount: approved.filter((r) => r.wardId === w.wardId).length,
      availableCount: approved.filter((r) => r.wardId === w.wardId && r.status === 'AVAILABLE').length,
    }));

    const landmarks = db.landmarks.map((lm) => ({
      ...lm,
      totalCount: approved.filter((r) => r.primaryLandmarkId === lm.landmarkId).length,
      availableCount: approved.filter((r) => r.primaryLandmarkId === lm.landmarkId && r.status === 'AVAILABLE').length,
    }));

    const cfg: SiteConfig = db.siteConfig ?? {
      heroNotice: 'Mùa nhập học & tuyển dụng 2026: 100% phòng công khai minh bạch giá điện nước & Phiếu chốt giá trước khi cọc.',
      spotlightRoomCode: '#P102',
      defaultZaloPhone: '0901002026',
      defaultContactName: 'Nexus Điều Phối Tư Vấn (Pilot)',
    };
    const availableApproved = approved
      .filter((r) => r.status === 'AVAILABLE')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const spotlightMatch = availableApproved.find(
      (r) => r.roomCode.toUpperCase() === cfg.spotlightRoomCode.toUpperCase()
    );
    const picked = (
      spotlightMatch
        ? [spotlightMatch, ...availableApproved.filter((r) => r.roomId !== spotlightMatch.roomId)]
        : availableApproved
    ).slice(0, 24);

    const recent = decorateRooms(db, picked, user?.userId);

    return {
      wards,
      landmarks,
      amenities: db.amenities,
      summary: computeApprovedSummary(db),
      siteConfig: cfg,
      recentAvailableRooms: recent,
    };
  },

  rooms(filters: Partial<DirectoryFilters>, token: string | null): RoomsListResponse {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    let list = getPublicApprovedRooms(db);

    if (filters.onlyAvailable) list = list.filter((r) => r.status === 'AVAILABLE');
    if (filters.categoryTag === 'mezzanine') {
      list = list.filter((r) => r.amenities.some((a) => a.code === 'MEZZANINE'));
    } else if (filters.categoryTag === 'budget') {
      list = list.filter((r) => r.monthlyPrice <= 1650000);
    } else if (filters.categoryTag === 'industrial') {
      const industrialLandmarkIds = new Set(
        db.landmarks.filter((l) => l.category === 'INDUSTRIAL_ZONE').map((l) => l.landmarkId)
      );
      list = list.filter((r) => industrialLandmarkIds.has(r.primaryLandmarkId) && r.distanceMeters <= 1500);
    } else if (filters.categoryTag === 'today') {
      const dayAgo = Date.now() - 86_400_000;
      list = list.filter((r) => new Date(r.updatedAt).getTime() >= dayAgo);
    }

    if (filters.q) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.roomCode.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.address.toLowerCase().includes(q) ||
          r.wardName.toLowerCase().includes(q) ||
          r.district.toLowerCase().includes(q) ||
          r.landmarkName.toLowerCase().includes(q) ||
          r.landmarkShortName.toLowerCase().includes(q)
      );
    }

    if (filters.wardIds && filters.wardIds.length > 0) {
      list = list.filter((r) => filters.wardIds!.includes(r.wardId));
    }
    if (filters.landmarkId) {
      list = list.filter((r) => r.primaryLandmarkId === filters.landmarkId);
    }
    if (filters.maxDistance) {
      list = list.filter((r) => r.distanceMeters <= filters.maxDistance!);
    }
    if (filters.minArea) {
      list = list.filter((r) => r.areaSqm >= filters.minArea!);
    }
    if (filters.priceRanges && filters.priceRanges.length > 0) {
      list = list.filter((r) =>
        filters.priceRanges!.some((range) => {
          if (range === 'under_1_5') return r.monthlyPrice < 1_500_000;
          if (range === '1_5_to_2_2') return r.monthlyPrice >= 1_500_000 && r.monthlyPrice <= 2_200_000;
          return r.monthlyPrice > 2_200_000;
        })
      );
    }
    if (filters.amenityCodes && filters.amenityCodes.length > 0) {
      list = list.filter((r) =>
        filters.amenityCodes!.every((code) => r.amenities.some((a) => a.code === code))
      );
    }

    if (filters.sort === 'price_asc') list.sort((a, b) => a.monthlyPrice - b.monthlyPrice);
    else if (filters.sort === 'price_desc') list.sort((a, b) => b.monthlyPrice - a.monthlyPrice);
    else if (filters.sort === 'distance_asc') list.sort((a, b) => a.distanceMeters - b.distanceMeters);
    else {
      list.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'AVAILABLE' ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    }

    return {
      items: decorateRooms(db, list, user?.userId),
      totalCount: list.length,
      summary: computeApprovedSummary(db),
    };
  },

  roomDetail(codeOrId: string, token: string | null): RoomDetailResponse {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    const normalized = codeOrId.trim().toUpperCase();
    const room = db.rooms.find(
      (r) => String(r.roomId) === normalized || r.roomCode.toUpperCase() === normalized || r.roomCode.toUpperCase() === `#${normalized}`
    );
    if (!room) throw new Error('Không tìm thấy phòng trọ yêu cầu.');
    const ownerActive = isOwnerActive(db, room.ownerUserId);
    const canBypass = Boolean(
      user && (user.role === 'ADMIN' || (user.role === 'LANDLORD' && room.ownerUserId === user.userId && ownerActive))
    );
    if ((!ownerActive || room.approvalStatus !== 'APPROVED') && !canBypass) {
      throw new Error('Phòng trọ không tồn tại hoặc đang chờ kiểm duyệt.');
    }
    if (!user || (user.role !== 'ADMIN' && user.userId !== room.ownerUserId)) {
      room.viewCount += 1;
      saveDb(db);
    }

    const publicRooms = getPublicApprovedRooms(db);
    const similar = publicRooms
      .filter((r) => r.status === 'AVAILABLE' && r.roomId !== room.roomId)
      .sort((a, b) => {
        const scoreA = a.primaryLandmarkId === room.primaryLandmarkId ? 0 : a.wardId === room.wardId ? 1 : 2;
        const scoreB = b.primaryLandmarkId === room.primaryLandmarkId ? 0 : b.wardId === room.wardId ? 1 : 2;
        return scoreA - scoreB || a.distanceMeters - b.distanceMeters;
      })
      .slice(0, 3);

    const wardRooms = publicRooms.filter((r) => r.wardId === room.wardId);
    const areaAvgPrice =
      wardRooms.length > 0
        ? Math.round(wardRooms.reduce((s, r) => s + r.monthlyPrice, 0) / wardRooms.length)
        : room.monthlyPrice;
    const recentLogs = db.logs
      .filter((l) => l.roomId === room.roomId)
      .slice(0, 4)
      .map((l) => ({
        oldStatus: l.oldStatus,
        newStatus: l.newStatus,
        changedAt: l.changedAt,
        note: l.note ?? null,
      }));

    return {
      room: decorateRooms(db, [room], user?.userId)[0],
      similarAvailableRooms: decorateRooms(db, similar, user?.userId),
      areaAvgPrice,
      areaRoomCount: wardRooms.length,
      recentLogs,
    };
  },

  logInquiry(
    roomId: number,
    estimatedMonthlyTotal: number | undefined,
    channel: string,
    token: string | null,
    appointment?: {
      customerName?: string;
      customerPhone?: string;
      appointmentNote?: string;
      leadStatus?: LeadStatus;
    }
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room || room.approvalStatus !== 'APPROVED' || !isOwnerActive(db, room.ownerUserId)) {
      throw new Error('Phòng trọ không tồn tại hoặc chưa hiển thị công khai.');
    }
    if (room.status !== 'AVAILABLE') {
      throw new Error('Phòng này đã nhận cọc / hết trống. Vui lòng chọn phòng còn trống khác.');
    }
    if (user && user.userId === room.ownerUserId) {
      throw new Error('Chủ trọ không thể tự tạo yêu cầu hỏi phòng của chính mình.');
    }
    const typedPhone = appointment?.customerPhone?.trim();
    if (typedPhone && !isValidVnPhone(typedPhone)) {
      throw new Error('Số điện thoại liên hệ phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    }
    const nextId = Math.max(0, ...db.inquiries.map((i) => i.inquiryId)) + 1;
    const custName = appointment?.customerName?.trim() || user?.fullName || 'Khách vãng lai';
    const custPhone = typedPhone || user?.zaloPhone || user?.phone || null;
    const leadStatus: LeadStatus = 'NEW';
    const note = appointment?.appointmentNote?.trim() || 'Khách bấm liên hệ qua web';
    db.inquiries.unshift({
      inquiryId: nextId,
      roomId,
      customerUserId: user?.userId ?? null,
      customerName: custName,
      customerPhone: custPhone,
      estimatedMonthlyTotal: estimatedMonthlyTotal ?? null,
      channel,
      leadStatus,
      appointmentNote: note,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return { logged: true };
  },

  reportRoom(roomId: number, reason: string, details: string | undefined, token: string | null) {
    if (!reason.trim()) {
      throw new Error('Vui lòng chọn lý do báo cáo.');
    }
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) {
      throw new Error('Vui lòng đăng nhập để gửi phản ánh tin đăng.');
    }
    if (user.role === 'ADMIN') {
      throw new Error('Quản trị viên vui lòng xử lý trực tiếp tại Cổng kiểm duyệt Admin.');
    }
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room || room.approvalStatus !== 'APPROVED' || !isOwnerActive(db, room.ownerUserId)) {
      throw new Error('Không tìm thấy phòng trọ.');
    }
    if (user.userId === room.ownerUserId) {
      throw new Error('Chủ trọ không thể tự gửi báo cáo vi phạm cho phòng của chính mình.');
    }
    if (db.reports.some((rep) => rep.roomId === roomId && rep.reporterUserId === user.userId && rep.reportStatus === 'OPEN')) {
      throw new Error('Bạn đã gửi báo cáo cho phòng này và đang chờ Quản trị viên xác minh.');
    }
    const nextId = Math.max(0, ...db.reports.map((r) => r.reportId)) + 1;
    const owner = db.users.find((u) => u.userId === room?.ownerUserId);
    db.reports.unshift({
      reportId: nextId,
      roomId,
      roomCode: room?.roomCode ?? `#${roomId}`,
      roomTitle: room?.title ?? '',
      reporterUserId: user?.userId ?? null,
      ownerUserId: room?.ownerUserId,
      ownerName: owner?.fullName,
      ownerPenaltyCount: owner?.penaltyCount ?? 0,
      reason,
      details,
      reportStatus: 'OPEN',
      resolutionType: null,
      createdAt: new Date().toISOString(),
      reporterName: user?.fullName ?? 'Khách vãng lai',
    });
    const openCount = db.reports.filter((rep) => rep.roomId === roomId && rep.reportStatus === 'OPEN').length;
    if (openCount >= 2 && room) {
      db.logs.unshift({
        logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
        roomId,
        roomCode: room.roomCode,
        oldStatus: room.status,
        newStatus: room.status,
        changedAt: new Date().toISOString(),
        note: `Cảnh báo tự động: Phòng có ${openCount} phản ánh sai thông tin cần Admin xác minh`,
        actorName: user?.fullName ?? 'Hệ thống',
      });
    }
    saveDb(db);
    return {
      reported: true,
      openReportCount: openCount,
      message: 'Đã gửi phản ánh tới Admin Nexus để kiểm tra & bảo vệ quyền lợi người thuê.',
    };
  },

  verifyRoomAccuracy(roomId: number, note: string | undefined, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) {
      throw new Error('Vui lòng đăng nhập để xác nhận độ chính xác cho phòng trọ.');
    }
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room || room.approvalStatus !== 'APPROVED' || !isOwnerActive(db, room.ownerUserId)) {
      throw new Error('Không tìm thấy phòng trọ.');
    }
    if (user.userId === room.ownerUserId || user.role === 'ADMIN') {
      throw new Error('Chủ trọ hoặc Quản trị viên không thể tự xác nhận độ chính xác cho tin đăng!');
    }
    if (!db.verifications) db.verifications = [];
    if (db.verifications.some((v) => v.roomId === roomId && v.verifierUserId === user.userId)) {
      throw new Error('Bạn đã xác nhận độ chính xác cho phòng này rồi.');
    }
    const nextId = Math.max(0, ...db.verifications.map((v) => v.verificationId)) + 1;
    db.verifications.push({
      verificationId: nextId,
      roomId,
      verifierUserId: user?.userId ?? null,
      isAccurate: true,
      note: note?.trim() || 'Người xem xác nhận giá phòng & điện nước đúng tin đăng',
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    const decorated = decorateRooms(db, [room], user?.userId)[0];
    return {
      verifiedMatchCount: decorated.verifiedMatchCount ?? 1,
      ownerTrustScore: decorated.ownerTrustScore ?? 95,
      message: 'Cảm ơn bạn đã xác nhận tin đúng thực tế!',
    };
  },

  savedRooms(token: string | null): { items: Room[] } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Vui lòng đăng nhập.');
    const savedIds = db.savedByUser[user.userId] ?? [];
    const list = getPublicApprovedRooms(db).filter((r) => savedIds.includes(r.roomId));
    return { items: decorateRooms(db, list, user.userId) };
  },

  toggleSave(roomId: number, save: boolean, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Vui lòng đăng nhập.');
    const arr = db.savedByUser[user.userId] ?? [];
    db.savedByUser[user.userId] = save
      ? Array.from(new Set([...arr, roomId]))
      : arr.filter((id) => id !== roomId);
    saveDb(db);
    return { saved: save };
  },

  customerInquiries(token: string | null): { items: CustomerInquiryItem[] } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Vui lòng đăng nhập.');
    const items = db.inquiries
      .filter((i) => i.customerUserId === user.userId)
      .map((i) => {
        const room = db.rooms.find((r) => r.roomId === i.roomId);
        return {
          inquiryId: i.inquiryId,
          roomId: i.roomId,
          roomCode: room?.roomCode ?? '',
          title: room?.title ?? '',
          monthlyPrice: room?.monthlyPrice ?? 0,
          status: room?.status ?? 'AVAILABLE',
          wardName: room?.wardName ?? '',
          estimatedMonthlyTotal: i.estimatedMonthlyTotal,
          channel: i.channel,
          leadStatus: i.leadStatus ?? 'NEW',
          appointmentNote: i.appointmentNote,
          createdAt: i.createdAt,
        };
      });
    return { items };
  },

  cancelCustomerInquiry(inquiryId: number, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Vui lòng đăng nhập.');
    const inq = db.inquiries.find((i) => i.inquiryId === inquiryId && i.customerUserId === user.userId);
    if (!inq) throw new Error('Không tìm thấy lịch hẹn thuộc tài khoản của bạn.');
    if (inq.leadStatus === 'DEPOSITED') {
      throw new Error('Lịch hẹn đã xác nhận đặt cọc, vui lòng liên hệ trực tiếp chủ trọ.');
    }
    inq.leadStatus = 'CANCELLED';
    inq.appointmentNote = 'Khách thuê đã chủ động hủy lịch hẹn qua web';
    saveDb(db);
    return { inquiryId, leadStatus: 'CANCELLED' };
  },

  customerReports(token: string | null): { items: CustomerReportItem[] } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Vui lòng đăng nhập.');
    const items = db.reports
      .filter((rep) => rep.reporterUserId === user.userId)
      .map((rep) => {
        const rm = db.rooms.find((r) => r.roomId === rep.roomId);
        return {
          reportId: rep.reportId,
          roomId: rep.roomId,
          roomCode: rep.roomCode,
          roomTitle: rep.roomTitle,
          reason: rep.reason,
          details: rep.details,
          reportStatus: rep.reportStatus,
          resolutionType: rep.resolutionType,
          createdAt: rep.createdAt,
          roomApprovalStatus: rm?.approvalStatus ?? 'APPROVED',
        };
      });
    return { items };
  },

  customerTenancy(token: string | null): CustomerTenancyResponse {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Vui lòng đăng nhập.');
    const phones = new Set(
      [user.phone, user.zaloPhone].filter((p): p is string => Boolean(p && p.trim())).map((p) => p.trim())
    );
    const activeTenants = (db.tenants ?? []).filter(
      (t) => t.isActive !== false && phones.has(t.tenantPhone.trim())
    );
    const leases: CustomerTenancyLease[] = activeTenants.map((t) => {
      const room = db.rooms.find((r) => r.roomId === t.roomId);
      const owner = room ? db.users.find((u) => u.userId === room.ownerUserId) : undefined;
      return {
        tenantLeaseId: t.tenantLeaseId,
        roomId: t.roomId,
        roomCode: room?.roomCode ?? t.roomCode,
        roomTitle: room?.title ?? t.roomCode,
        address: room?.address ?? '',
        wardName: room?.wardName ?? '',
        monthlyPrice: room?.monthlyPrice ?? 0,
        electricityPrice: room?.electricityPrice ?? 0,
        waterPrice: room?.waterPrice ?? 0,
        waterBillingType: room?.waterBillingType ?? 'PER_CUBIC',
        tenantName: t.tenantName,
        tenantPhone: t.tenantPhone,
        moveInDate: t.moveInDate,
        leaseEndDate: t.leaseEndDate ?? null,
        depositPaid: t.depositPaid,
        lastElecIndex: t.lastElecIndex,
        lastWaterIndex: t.lastWaterIndex,
        landlordName: owner?.fullName ?? room?.ownerName ?? 'Chủ trọ',
        landlordZalo: owner?.zaloPhone ?? room?.zaloPhone ?? '',
        bankBin: owner?.bankBin ?? null,
        bankAccountNo: owner?.bankAccountNo ?? null,
        bankAccountName: owner?.bankAccountName ?? null,
      };
    });
    const leaseRoomIds = new Set(leases.map((l) => l.roomId));
    const bills = (db.bills ?? []).filter(
      (b) => (b.tenantPhone && phones.has(b.tenantPhone.trim())) || leaseRoomIds.has(b.roomId)
    );
    return { leases, bills };
  },

  landlordRooms(token: string | null): {
    items: Room[];
    summary: RoomSummaryStats;
    recentInquiries: LandlordInquiry[];
    tenants: RoomTenant[];
    pastTenants: RoomTenant[];
    recentBills: MonthlyBill[];
    billingTotals: BillingTotals;
    openReports: LandlordOpenReportItem[];
    rejectionNotes: Record<number, string>;
    nextSuggestedRoomCode: string;
    trustStats?: LandlordTrustStats;
  } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') {
      throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    }
    const mine = db.rooms.filter((r) => r.ownerUserId === user.userId);
    const myIds = new Set(mine.map((r) => r.roomId));
    const recentInquiries = db.inquiries
      .filter((i) => myIds.has(i.roomId))
      .slice(0, 100)
      .map((i) => {
        const rm = db.rooms.find((r) => r.roomId === i.roomId);
        return {
          inquiryId: i.inquiryId,
          roomId: i.roomId,
          roomCode: rm?.roomCode ?? '',
          roomStatus: rm?.status ?? 'AVAILABLE',
          customerName: i.customerName,
          customerPhone: i.customerPhone,
          estimatedMonthlyTotal: i.estimatedMonthlyTotal,
          channel: i.channel,
          leadStatus: i.leadStatus ?? 'NEW',
          appointmentNote: i.appointmentNote,
          createdAt: i.createdAt,
        };
      });
    const allOwnerTenants = (db.tenants ?? []).filter((t) => myIds.has(t.roomId));
    const tenants = allOwnerTenants.filter((t) => t.isActive !== false);
    const pastTenants = allOwnerTenants.filter((t) => t.isActive === false);
    const allOwnerBills = (db.bills ?? []).filter((b) => myIds.has(b.roomId));
    const recentBills = allOwnerBills.slice(0, 120);
    const billingTotals: BillingTotals = {
      totalCollected: allOwnerBills.filter((b) => b.isPaid).reduce((s, b) => s + b.totalAmount, 0),
      totalPending: allOwnerBills.filter((b) => !b.isPaid).reduce((s, b) => s + b.totalAmount, 0),
      paidCount: allOwnerBills.filter((b) => b.isPaid).length,
      unpaidCount: allOwnerBills.filter((b) => !b.isPaid).length,
      totalBillsCount: allOwnerBills.length,
    };
    const openReports = db.reports
      .filter((rep) => myIds.has(rep.roomId) && rep.reportStatus === 'OPEN')
      .map((rep) => ({
        reportId: rep.reportId,
        roomId: rep.roomId,
        roomCode: rep.roomCode,
        roomTitle: rep.roomTitle,
        reason: rep.reason,
        details: rep.details ?? null,
        createdAt: rep.createdAt,
      }));
    const rejectionNotes: Record<number, string> = {};
    mine
      .filter((r) => r.approvalStatus === 'REJECTED')
      .forEach((r) => {
        if (r.rejectionReason) {
          rejectionNotes[r.roomId] = r.rejectionReason;
          return;
        }
        const rejLog = db.logs.find(
          (l) => l.roomId === r.roomId && ((l.note ?? '').includes('REJECTED') || (l.note ?? '').includes('ẩn tin'))
        );
        if (rejLog?.note) rejectionNotes[r.roomId] = rejLog.note;
      });
    let maxCodeNum = 137;
    db.rooms.forEach((r) => {
      const m = r.roomCode.match(/(\d+)/);
      const n = m ? Number(m[1]) : 0;
      if (n > maxCodeNum && n < 900) maxCodeNum = n;
    });
    const nextSuggestedRoomCode = `#P${maxCodeNum + 1}`;
    const decoratedMine = decorateRooms(db, mine, user.userId);
    const trust = computeOwnerTrustScore(db, user.userId);
    return {
      items: decoratedMine,
      summary: {
        totalRooms: mine.length,
        availableRooms: mine.filter((r) => r.status === 'AVAILABLE').length,
        bookedRooms: mine.filter((r) => r.status === 'BOOKED').length,
      },
      recentInquiries,
      tenants,
      pastTenants,
      recentBills,
      billingTotals,
      openReports,
      rejectionNotes,
      nextSuggestedRoomCode,
      trustStats: {
        trustScore: trust.trustScore,
        verifiedMatchCount: decoratedMine.reduce((acc, r) => acc + (r.verifiedMatchCount ?? 0), 0),
        openReportCount: decoratedMine.reduce((acc, r) => acc + (r.openReportCount ?? 0), 0),
        penaltyCount: trust.penaltyCount,
      },
    };
  },

  upsertRoomTenant(roomId: number, payload: UpsertTenantPayload, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (room.ownerUserId !== user.userId) throw new Error('Không sở hữu phòng này.');
    db.tenants = db.tenants ?? [];
    let tenant = db.tenants.find((t) => t.roomId === roomId && t.isActive !== false);
    const now = new Date().toISOString();
    const cleanEnd = payload.leaseEndDate?.trim() || null;
    if (tenant) {
      tenant.tenantName = payload.tenantName.trim();
      tenant.tenantPhone = payload.tenantPhone.trim();
      tenant.moveInDate = payload.moveInDate || tenant.moveInDate;
      tenant.leaseEndDate = cleanEnd;
      tenant.depositPaid = Math.max(0, payload.depositPaid);
      tenant.lastElecIndex = Math.max(0, payload.lastElecIndex);
      tenant.lastWaterIndex = Math.max(0, payload.lastWaterIndex);
      tenant.isActive = true;
      tenant.checkedOutAt = null;
      tenant.updatedAt = now;
    } else {
      tenant = {
        tenantLeaseId: Math.max(0, ...db.tenants.map((t) => t.tenantLeaseId)) + 1,
        roomId,
        roomCode: room.roomCode,
        tenantName: payload.tenantName.trim(),
        tenantPhone: payload.tenantPhone.trim(),
        moveInDate: payload.moveInDate || now.slice(0, 10),
        leaseEndDate: cleanEnd,
        depositPaid: Math.max(0, payload.depositPaid),
        lastElecIndex: Math.max(0, payload.lastElecIndex),
        lastWaterIndex: Math.max(0, payload.lastWaterIndex),
        isActive: true,
        checkedOutAt: null,
        updatedAt: now,
      };
      db.tenants.push(tenant);
    }
    const wasBooked = room.status === 'BOOKED';
    if (!wasBooked) {
      room.status = 'BOOKED';
      room.updatedAt = now;
    }
    saveDb(db);
    return { tenant, autoBooked: !wasBooked };
  },

  checkoutRoomTenant(roomId: number, token: string | null, force = false) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (room.ownerUserId !== user.userId) throw new Error('Không sở hữu phòng này.');
    const unpaidCount = (db.bills ?? []).filter((b) => b.roomId === roomId && !b.isPaid).length;
    if (unpaidCount > 0 && !force) {
      throw new Error(
        `Phòng ${room.roomCode} còn ${unpaidCount} phiếu thu chưa thanh toán. Vui lòng thu tiền hoặc xác nhận trả phòng ép buộc.`
      );
    }
    const now = new Date().toISOString();
    (db.tenants ?? []).forEach((t) => {
      if (t.roomId === roomId && t.isActive !== false) {
        t.isActive = false;
        t.checkedOutAt = now;
        t.updatedAt = now;
      }
    });
    room.status = 'AVAILABLE';
    room.updatedAt = now;
    saveDb(db);
    return { checkedOut: true, roomCode: room.roomCode, unpaidBillCount: unpaidCount };
  },

  createRoomBill(roomId: number, payload: CreateMonthlyBillPayload, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (room.ownerUserId !== user.userId) throw new Error('Không sở hữu phòng này.');
    if (payload.newElec < payload.oldElec) throw new Error('Chỉ số điện mới không được nhỏ hơn số cũ.');
    if (room.waterBillingType !== 'PER_PERSON' && payload.newWater < payload.oldWater) {
      throw new Error('Chỉ số nước mới không được nhỏ hơn số cũ.');
    }
    db.tenants = db.tenants ?? [];
    db.bills = db.bills ?? [];
    const now = new Date().toISOString();
    const targetMonth = (payload.billingMonth || now.slice(0, 7)).trim();
    if (db.bills.some((b) => b.roomId === roomId && b.billingMonth === targetMonth)) {
      throw new Error(`Phòng ${room.roomCode} đã có phiếu thu tháng ${targetMonth}.`);
    }
    const tenant = db.tenants.find((t) => t.roomId === roomId && t.isActive !== false);
    const elecAmount = Math.max(0, payload.newElec - payload.oldElec) * room.electricityPrice;
    const waterAmount =
      room.waterBillingType === 'PER_PERSON'
        ? Math.max(1, payload.newWater) * room.waterPrice
        : Math.max(0, payload.newWater - payload.oldWater) * room.waterPrice;
    const fixedFees = room.showDetailedFees !== false ? room.wifiFee + room.garbageFee + room.parkingFee : 0;
    const extraFee = Math.max(0, payload.extraFee);
    const totalAmount = room.monthlyPrice + elecAmount + waterAmount + fixedFees + extraFee;
    const bill: MonthlyBill = {
      billId: Math.max(0, ...db.bills.map((b) => b.billId)) + 1,
      roomId,
      roomCode: room.roomCode,
      billingMonth: targetMonth,
      tenantName: tenant?.tenantName || 'Khách đang thuê',
      tenantPhone: tenant?.tenantPhone ?? null,
      baseRent: room.monthlyPrice,
      oldElec: payload.oldElec,
      newElec: payload.newElec,
      elecAmount,
      oldWater: payload.oldWater,
      newWater: payload.newWater,
      waterAmount,
      fixedFees,
      extraFee,
      totalAmount,
      isPaid: payload.isPaid,
      paidAt: payload.isPaid ? now : null,
      note: payload.note?.trim() || null,
      createdAt: now,
    };
    db.bills.unshift(bill);
    if (tenant) {
      tenant.lastElecIndex = payload.newElec;
      if (room.waterBillingType !== 'PER_PERSON') {
        tenant.lastWaterIndex = payload.newWater;
      }
      tenant.updatedAt = now;
    }
    saveDb(db);
    return { bill };
  },

  toggleBillPaid(billId: number, isPaid: boolean, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    const bill = (db.bills ?? []).find((b) => b.billId === billId);
    if (!bill) throw new Error('Không tìm thấy phiếu thu.');
    const billRoom = db.rooms.find((r) => r.roomId === bill.roomId);
    if (!billRoom || billRoom.ownerUserId !== user.userId) {
      throw new Error('Bạn không có quyền thao tác phiếu của chủ trọ khác.');
    }
    bill.isPaid = isPaid;
    bill.paidAt = isPaid ? new Date().toISOString() : null;
    saveDb(db);
    return { billId, isPaid };
  },

  toggleLandlordStatus(roomId: number, status: RoomStatus, note: string | undefined, token: string | null, asAdmin = false) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    const requiredRole = asAdmin ? 'ADMIN' : 'LANDLORD';
    if (!user || user.role !== requiredRole) throw new Error('Không có quyền truy cập.');
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (!asAdmin && room.ownerUserId !== user.userId) {
      throw new Error('Bạn không sở hữu phòng này.');
    }
    const oldStatus = room.status;
    room.status = status;
    room.updatedAt = new Date().toISOString();
    db.logs.unshift({
      logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
      roomId: room.roomId,
      roomCode: room.roomCode,
      oldStatus,
      newStatus: status,
      changedAt: room.updatedAt,
      note: note ?? (status === 'AVAILABLE' ? 'Bật Còn trống' : 'Đánh dấu Đã nhận cọc'),
      actorName: user.fullName,
    });
    saveDb(db);
    const mine = db.rooms.filter((r) => r.ownerUserId === room.ownerUserId);
    return {
      room,
      summary: {
        totalRooms: mine.length,
        availableRooms: mine.filter((r) => r.status === 'AVAILABLE').length,
        bookedRooms: mine.filter((r) => r.status === 'BOOKED').length,
      },
    };
  },

  upsertLandlordRoom(payload: UpsertRoomPayload, editingRoomId: number | undefined, token: string | null, asAdmin = false) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    const requiredRole = asAdmin ? 'ADMIN' : 'LANDLORD';
    if (!user || user.role !== requiredRole) throw new Error('Không có quyền truy cập.');
    const validationErr = validateRoomPayload(payload);
    if (validationErr) throw new Error(validationErr);
    const cleanCode = payload.roomCode.trim().toUpperCase().startsWith('#')
      ? payload.roomCode.trim().toUpperCase()
      : `#${payload.roomCode.trim().toUpperCase()}`;

    const ward = db.wards.find((w) => w.wardId === payload.wardId) ?? db.wards[0];
    const lm = db.landmarks.find((l) => l.landmarkId === payload.primaryLandmarkId) ?? db.landmarks[0];
    const ams = db.amenities.filter((a) => payload.amenityIds.includes(a.amenityId));

    if (editingRoomId) {
      const room = db.rooms.find((r) => r.roomId === editingRoomId);
      if (!room) throw new Error('Không tìm thấy phòng.');
      if (user.role !== 'ADMIN' && room.ownerUserId !== user.userId) throw new Error('Không có quyền.');
      if (user.role !== 'ADMIN' && room.approvalStatus === 'REJECTED') {
        room.approvalStatus = 'PENDING';
        room.rejectionReason = null;
      }
      if (db.rooms.some((r) => r.roomCode.toUpperCase() === cleanCode && r.roomId !== editingRoomId)) {
        throw new Error(`Mã phòng ${cleanCode} đã được sử dụng cho phòng khác.`);
      }
      const oldStatus = room.status;
      const oldMonthly = room.monthlyPrice;
      const oldElec = room.electricityPrice;
      const oldWater = room.waterPrice;
      const oldDeposit = room.depositAmount;
      const targetOwner =
        user.role === 'ADMIN' && payload.ownerUserId
          ? db.users.find((u) => u.userId === payload.ownerUserId) ?? user
          : db.users.find((u) => u.userId === room.ownerUserId) ?? user;
      const buildCustomImages = (rId: number, inputs?: RoomImageInput[]): Room['images'] | null => {
        const clean = (inputs ?? []).filter((i) => i.imageUrl.trim().length > 0).slice(0, 12);
        if (clean.length === 0) return null;
        const hasPrimary = clean.some((i) => i.isPrimary);
        return clean.map((item, idx) => ({
          imageId: rId * 100 + idx + 1,
          roomId: rId,
          imageUrl: item.imageUrl.trim(),
          caption: item.caption?.trim() || `Ảnh phòng ${cleanCode} #${idx + 1}`,
          isPrimary: hasPrimary ? item.isPrimary : idx === 0,
          sortOrder: idx + 1,
        }));
      };
      const customImgs = buildCustomImages(room.roomId, payload.images);
      Object.assign(room, {
        roomCode: cleanCode,
        ownerUserId: targetOwner.userId,
        ownerName: targetOwner.fullName,
        ownerVerified: targetOwner.isVerified,
        title: payload.title,
        address: payload.address || `Khu vực ${ward.name}`,
        wardId: ward.wardId,
        wardName: ward.name,
        district: ward.district,
        primaryLandmarkId: lm.landmarkId,
        landmarkName: lm.name,
        landmarkShortName: lm.shortName,
        landmarkSlug: lm.slug,
        distanceMeters: payload.distanceMeters,
        secondaryDistanceText: payload.secondaryDistanceText,
        monthlyPrice: payload.monthlyPrice,
        electricityPrice: payload.electricityPrice,
        waterPrice: payload.waterPrice,
        waterBillingType: payload.waterBillingType,
        wifiFee: payload.wifiFee,
        garbageFee: payload.garbageFee,
        parkingFee: payload.parkingFee,
        showDetailedFees: payload.showDetailedFees ?? true,
        depositAmount: payload.depositAmount,
        noticeDays: payload.noticeDays,
        areaSqm: payload.areaSqm,
        status: payload.status,
        description: payload.description,
        zaloPhone: payload.zaloPhone,
        contactName: payload.contactName,
        amenities: ams,
        ...(customImgs
          ? {
              images: customImgs,
              primaryImageUrl: (customImgs.find((i) => i.isPrimary) ?? customImgs[0]).imageUrl,
            }
          : {}),
        updatedAt: new Date().toISOString(),
      });
      if (oldStatus !== payload.status) {
        db.logs.unshift({
          logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
          roomId: room.roomId,
          roomCode: room.roomCode,
          oldStatus,
          newStatus: payload.status,
          changedAt: room.updatedAt,
          note: 'Cập nhật từ form chủ trọ',
          actorName: user.fullName,
        });
      }
      const priceDiffs: string[] = [];
      if (oldMonthly !== payload.monthlyPrice) priceDiffs.push(`Giá thuê ${oldMonthly.toLocaleString()} → ${payload.monthlyPrice.toLocaleString()}đ`);
      if (oldElec !== payload.electricityPrice) priceDiffs.push(`Điện ${oldElec.toLocaleString()} → ${payload.electricityPrice.toLocaleString()}đ`);
      if (oldWater !== payload.waterPrice) priceDiffs.push(`Nước ${oldWater.toLocaleString()} → ${payload.waterPrice.toLocaleString()}đ`);
      if (oldDeposit !== payload.depositAmount) priceDiffs.push(`Cọc ${oldDeposit.toLocaleString()} → ${payload.depositAmount.toLocaleString()}đ`);
      if (priceDiffs.length > 0) {
        db.logs.unshift({
          logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
          roomId: room.roomId,
          roomCode: room.roomCode,
          oldStatus: payload.status,
          newStatus: payload.status,
          changedAt: room.updatedAt,
          note: `Cập nhật giá: ${priceDiffs.join('; ')}`,
          actorName: user.fullName,
        });
      }
      saveDb(db);
      const mine = db.rooms.filter((r) => r.ownerUserId === room.ownerUserId);
      return { room, summary: { totalRooms: mine.length, availableRooms: mine.filter((r) => r.status === 'AVAILABLE').length, bookedRooms: mine.filter((r) => r.status === 'BOOKED').length } };
    } else {
      if (db.rooms.some((r) => r.roomCode.toUpperCase() === cleanCode)) {
        throw new Error(`Mã phòng ${cleanCode} đã tồn tại.`);
      }
      const nextId = Math.max(0, ...db.rooms.map((r) => r.roomId)) + 1;
      const customCreate = (payload.images ?? []).filter((i) => i.imageUrl.trim().length > 0).slice(0, 12);
      const hasPri = customCreate.some((i) => i.isPrimary);
      const imgs: Room['images'] =
        customCreate.length > 0
          ? customCreate.map((item, idx) => ({
              imageId: nextId * 100 + idx + 1,
              roomId: nextId,
              imageUrl: item.imageUrl.trim(),
              caption: item.caption?.trim() || `Ảnh phòng ${cleanCode} #${idx + 1}`,
              isPrimary: hasPri ? item.isPrimary : idx === 0,
              sortOrder: idx + 1,
            }))
          : makeRoomImages(nextId);
      const targetOwner =
        user.role === 'ADMIN' && payload.ownerUserId
          ? db.users.find((u) => u.userId === payload.ownerUserId) ?? user
          : user;
      const newRoom: Room = {
        roomId: nextId,
        roomCode: cleanCode,
        ownerUserId: targetOwner.userId,
        ownerName: targetOwner.fullName,
        ownerVerified: targetOwner.isVerified,
        title: payload.title,
        address: payload.address || `Khu vực ${ward.name}`,
        wardId: ward.wardId,
        wardName: ward.name,
        district: ward.district,
        primaryLandmarkId: lm.landmarkId,
        landmarkName: lm.name,
        landmarkShortName: lm.shortName,
        landmarkSlug: lm.slug,
        distanceMeters: payload.distanceMeters,
        secondaryDistanceText: payload.secondaryDistanceText,
        monthlyPrice: payload.monthlyPrice,
        electricityPrice: payload.electricityPrice,
        waterPrice: payload.waterPrice,
        waterBillingType: payload.waterBillingType,
        wifiFee: payload.wifiFee,
        garbageFee: payload.garbageFee,
        parkingFee: payload.parkingFee,
        showDetailedFees: payload.showDetailedFees ?? true,
        depositAmount: payload.depositAmount,
        noticeDays: payload.noticeDays,
        areaSqm: payload.areaSqm,
        status: payload.status,
        approvalStatus: user.role === 'ADMIN' || targetOwner.isVerified ? 'APPROVED' : 'PENDING',
        description: payload.description || `Phòng trọ ${cleanCode} tại ${ward.name}.`,
        zaloPhone: payload.zaloPhone || targetOwner.zaloPhone || targetOwner.phone,
        contactName: payload.contactName || targetOwner.fullName,
        viewCount: 0,
        inquiryCount: 0,
        isSaved: false,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        primaryImageUrl: (imgs.find((i) => i.isPrimary) ?? imgs[0]).imageUrl,
        images: imgs,
        amenities: ams,
      };
      db.rooms.unshift(newRoom);
      saveDb(db);
      const mine = db.rooms.filter((r) => r.ownerUserId === targetOwner.userId);
      return { room: newRoom, summary: { totalRooms: mine.length, availableRooms: mine.filter((r) => r.status === 'AVAILABLE').length, bookedRooms: mine.filter((r) => r.status === 'BOOKED').length } };
    }
  },

  deleteLandlordRoom(roomId: number, token: string | null, asAdmin = false) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    const requiredRole = asAdmin ? 'ADMIN' : 'LANDLORD';
    if (!user || user.role !== requiredRole) throw new Error('Không có quyền truy cập.');
    const room = db.rooms.find((r) => r.roomId === roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (!asAdmin && room.ownerUserId !== user.userId) throw new Error('Không có quyền.');
    const hasActiveTenant = (db.tenants ?? []).some((t) => t.roomId === roomId && t.isActive !== false);
    if (hasActiveTenant) {
      throw new Error(`Phòng ${room.roomCode} đang có khách thuê hoạt động. Vui lòng thực hiện trả phòng trước khi xóa.`);
    }
    const unpaidBills = (db.bills ?? []).filter((b) => b.roomId === roomId && !b.isPaid).length;
    if (unpaidBills > 0) {
      throw new Error(`Phòng ${room.roomCode} vẫn còn ${unpaidBills} hóa đơn chưa thanh toán. Vui lòng tất toán hóa đơn trước khi xóa.`);
    }
    db.rooms = db.rooms.filter((r) => r.roomId !== roomId);
    db.reports = db.reports.filter((rep) => rep.roomId !== roomId);
    db.inquiries = db.inquiries.filter((inq) => inq.roomId !== roomId);
    db.logs = db.logs.filter((l) => l.roomId !== roomId);
    db.tenants = (db.tenants ?? []).filter((t) => t.roomId !== roomId);
    db.bills = (db.bills ?? []).filter((b) => b.roomId !== roomId);
    Object.keys(db.savedByUser).forEach((uid) => {
      db.savedByUser[Number(uid)] = (db.savedByUser[Number(uid)] ?? []).filter((id) => id !== roomId);
    });
    db.tenants = (db.tenants ?? []).filter((t) => t.roomId !== roomId);
    db.bills = (db.bills ?? []).filter((b) => b.roomId !== roomId);
    db.verifications = (db.verifications ?? []).filter((v) => v.roomId !== roomId);
    Object.keys(db.savedByUser).forEach((uid) => {
      db.savedByUser[Number(uid)] = (db.savedByUser[Number(uid)] ?? []).filter((id) => id !== roomId);
    });
    saveDb(db);
    const mine = db.rooms.filter((r) => r.ownerUserId === room.ownerUserId);
    return { deleted: true, summary: { totalRooms: mine.length, availableRooms: mine.filter((r) => r.status === 'AVAILABLE').length, bookedRooms: mine.filter((r) => r.status === 'BOOKED').length } };
  },

  updateInquiryLead(inquiryId: number, leadStatus: LeadStatus, appointmentNote: string | undefined, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    const inq = db.inquiries.find((i) => i.inquiryId === inquiryId);
    if (!inq) throw new Error('Không tìm thấy lịch hẹn.');
    const room = db.rooms.find((r) => r.roomId === inq.roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (room.ownerUserId !== user.userId) throw new Error('Không có quyền.');

    const oldLeadStatus = inq.leadStatus;
    inq.leadStatus = leadStatus;
    if (appointmentNote?.trim()) inq.appointmentNote = appointmentNote.trim();

    let autoBooked = false;
    let autoReopened = false;
    if (leadStatus === 'DEPOSITED' && room.status !== 'BOOKED') {
      const oldStatus = room.status;
      room.status = 'BOOKED';
      room.updatedAt = new Date().toISOString();
      db.logs.unshift({
        logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
        roomId: room.roomId,
        roomCode: room.roomCode,
        oldStatus,
        newStatus: 'BOOKED',
        changedAt: room.updatedAt,
        note: 'Tự động chuyển Đã nhận cọc từ lịch hẹn Zalo',
        actorName: user.fullName,
      });
      autoBooked = true;
    } else if (oldLeadStatus === 'DEPOSITED' && leadStatus !== 'DEPOSITED' && room.status === 'BOOKED') {
      const hasOtherDeposit = db.inquiries.some(
        (other) => other.inquiryId !== inquiryId && other.roomId === room.roomId && other.leadStatus === 'DEPOSITED'
      );
      const hasActiveTenant = (db.tenants ?? []).some((t) => t.roomId === room.roomId && t.isActive !== false);
      if (!hasOtherDeposit && !hasActiveTenant) {
        room.status = 'AVAILABLE';
        room.updatedAt = new Date().toISOString();
        db.logs.unshift({
          logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
          roomId: room.roomId,
          roomCode: room.roomCode,
          oldStatus: 'BOOKED',
          newStatus: 'AVAILABLE',
          changedAt: room.updatedAt,
          note: 'Tự mở lại Còn trống sau khi hủy trạng thái Đã cọc trên lịch hẹn',
          actorName: user.fullName,
        });
        autoReopened = true;
      }
    }
    saveDb(db);
    return { inquiryId, leadStatus, autoBooked, autoReopened, roomCode: room.roomCode };
  },

  adminOverview(token: string | null): AdminOverviewResponse {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Quản trị viên.');
    return {
      stats: {
        totalRooms: db.rooms.length,
        availableApprovedRooms: getPublicApprovedRooms(db).filter((r) => r.status === 'AVAILABLE').length,
        pendingRooms: db.rooms.filter((r) => r.approvalStatus === 'PENDING').length,
        totalLandlords: db.users.filter((u) => u.role === 'LANDLORD').length,
        totalCustomers: db.users.filter((u) => u.role === 'CUSTOMER').length,
        totalInquiries: db.inquiries.length,
        openReports: db.reports.filter((r) => r.reportStatus === 'OPEN').length,
      },
      rooms: decorateRooms(
        db,
        [...db.rooms].sort((a, b) => {
          const pa = a.approvalStatus === 'PENDING' ? 0 : 1;
          const pb = b.approvalStatus === 'PENDING' ? 0 : 1;
          if (pa !== pb) return pa - pb;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }),
        user.userId
      ),
      users: db.users.map((u) => {
        const owned = db.rooms.filter((r) => r.ownerUserId === u.userId);
        const ownedIds = new Set(owned.map((r) => r.roomId));
        return {
          userId: u.userId,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          role: u.role,
          zaloPhone: u.zaloPhone,
          hasQuickPin: Boolean(u.quickPin),
          isVerified: u.isVerified,
          isActive: u.isActive,
          createdAt: ago(14400),
          roomCount: owned.length,
          penaltyCount: u.penaltyCount ?? 0,
          verifiedMatchCount: (db.verifications ?? []).filter((v) => ownedIds.has(v.roomId) && v.isAccurate).length,
          openReportCount: db.reports.filter((rep) => ownedIds.has(rep.roomId) && rep.reportStatus === 'OPEN').length,
        };
      }),
      reports: db.reports.map((rep) => {
        const rm = db.rooms.find((r) => r.roomId === rep.roomId);
        const ow = rm ? db.users.find((u) => u.userId === rm.ownerUserId) : undefined;
        const reporter = rep.reporterUserId ? db.users.find((u) => u.userId === rep.reporterUserId) : undefined;
        return {
          ...rep,
          ownerUserId: ow?.userId ?? rep.ownerUserId,
          ownerName: ow?.fullName ?? rep.ownerName,
          ownerPhone: ow?.zaloPhone || ow?.phone || null,
          reporterPhone: reporter?.zaloPhone || reporter?.phone || null,
          roomApprovalStatus: rm?.approvalStatus ?? 'APPROVED',
          ownerPenaltyCount: ow?.penaltyCount ?? rep.ownerPenaltyCount ?? 0,
        };
      }),
      logs: db.logs,
      inquiries: db.inquiries.slice(0, 100).map((i) => {
        const rm = db.rooms.find((r) => r.roomId === i.roomId);
        const ow = rm ? db.users.find((u) => u.userId === rm.ownerUserId) : undefined;
        return {
          inquiryId: i.inquiryId,
          roomId: i.roomId,
          roomCode: rm?.roomCode ?? '',
          roomTitle: rm?.title ?? '',
          ownerName: ow?.fullName ?? rm?.ownerName ?? '',
          customerName: i.customerName,
          customerPhone: i.customerPhone,
          estimatedMonthlyTotal: i.estimatedMonthlyTotal,
          channel: i.channel,
          leadStatus: i.leadStatus ?? 'NEW',
          appointmentNote: i.appointmentNote,
          createdAt: i.createdAt,
        };
      }),
      tenants: (db.tenants ?? [])
        .filter((t) => t.isActive !== false)
        .map((t) => {
          const rm = db.rooms.find((r) => r.roomId === t.roomId);
          const ow = rm ? db.users.find((u) => u.userId === rm.ownerUserId) : undefined;
          return {
            tenantLeaseId: t.tenantLeaseId,
            roomId: t.roomId,
            roomCode: rm?.roomCode ?? t.roomCode,
            roomTitle: rm?.title ?? '',
            ownerUserId: rm?.ownerUserId ?? 0,
            ownerName: ow?.fullName ?? rm?.ownerName ?? '',
            tenantName: t.tenantName,
            tenantPhone: t.tenantPhone,
            moveInDate: t.moveInDate,
            leaseEndDate: t.leaseEndDate ?? null,
            depositPaid: t.depositPaid,
            monthlyPrice: rm?.monthlyPrice ?? 0,
            lastElecIndex: t.lastElecIndex,
            lastWaterIndex: t.lastWaterIndex,
            isActive: true,
            updatedAt: t.updatedAt,
          };
        }),
      bills: [...(db.bills ?? [])]
        .sort(
          (a, b) =>
            Number(Boolean(a.isPaid)) - Number(Boolean(b.isPaid)) ||
            String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))
        )
        .map((b) => {
          const rm = db.rooms.find((r) => r.roomId === b.roomId);
          const ow = rm ? db.users.find((u) => u.userId === rm.ownerUserId) : undefined;
          return {
            billId: b.billId,
            roomId: b.roomId,
            roomCode: rm?.roomCode ?? b.roomCode,
            ownerUserId: rm?.ownerUserId ?? 0,
            ownerName: ow?.fullName ?? rm?.ownerName ?? '',
            billingMonth: b.billingMonth,
            tenantName: b.tenantName,
            tenantPhone: b.tenantPhone ?? null,
            baseRent: b.baseRent,
            elecAmount: b.elecAmount,
            waterAmount: b.waterAmount,
            fixedFees: b.fixedFees,
            extraFee: b.extraFee,
            totalAmount: b.totalAmount,
            isPaid: b.isPaid,
            paidAt: b.paidAt ?? null,
            note: b.note ?? null,
            createdAt: b.createdAt,
          };
        }),
      passwordResetRequests: [...(db.passwordResetRequests ?? [])].sort((a, b) => {
        const pa = a.status === 'OPEN' ? 0 : 1;
        const pb = b.status === 'OPEN' ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return b.createdAt.localeCompare(a.createdAt);
      }),
      landmarkStats: db.landmarks.map((lm) => {
        const lmRooms = db.rooms.filter((r) => r.primaryLandmarkId === lm.landmarkId);
        const lmRoomIds = new Set(lmRooms.map((r) => r.roomId));
        return {
          landmarkId: lm.landmarkId,
          name: lm.name,
          shortName: lm.shortName,
          totalRooms: lmRooms.length,
          availableRooms: lmRooms.filter((r) => r.approvalStatus === 'APPROVED' && r.status === 'AVAILABLE' && isOwnerActive(db, r.ownerUserId)).length,
          totalViews: lmRooms.reduce((acc, r) => acc + r.viewCount, 0),
          totalInquiries: db.inquiries.filter((i) => lmRoomIds.has(i.roomId)).length,
        };
      }),
      siteConfig: db.siteConfig ?? {
        heroNotice: 'Mùa nhập học & tuyển dụng 2026: 100% phòng công khai minh bạch giá điện nước & Phiếu chốt giá trước khi cọc.',
        spotlightRoomCode: '#P102',
        defaultZaloPhone: '0901002026',
        defaultContactName: 'Nexus Điều Phối Tư Vấn (Pilot)',
      },
    };
  },

  updateApproval(roomId: number, approvalStatus: ApprovalStatus, token: string | null, reason?: string) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const room = db.rooms.find((r) => r.roomId === roomId);
    const reasonText = reason?.trim() || null;
    if (room) {
      room.approvalStatus = approvalStatus;
      room.rejectionReason = approvalStatus === 'REJECTED' ? (reasonText || 'Cần cập nhật lại thông tin theo yêu cầu Admin') : null;
      room.updatedAt = new Date().toISOString();
      db.logs.unshift({
        logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
        roomId: room.roomId,
        roomCode: room.roomCode,
        oldStatus: room.status,
        newStatus: room.status,
        changedAt: room.updatedAt,
        note: reasonText
          ? `Admin cập nhật kiểm duyệt: ${approvalStatus} — Lý do: ${reasonText}`
          : `Admin cập nhật kiểm duyệt: ${approvalStatus}`,
        actorName: user.fullName,
      });
      saveDb(db);
    }
    return { roomId, approvalStatus, reason: reasonText };
  },

  updateUserStatus(userId: number, payload: { isActive?: boolean; isVerified?: boolean }, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    if (user.userId === userId && payload.isActive === false) {
      throw new Error('Không thể tự khóa tài khoản Admin đang đăng nhập.');
    }
    const target = db.users.find((u) => u.userId === userId);
    if (target) {
      if (payload.isActive !== undefined) target.isActive = payload.isActive;
      if (payload.isVerified !== undefined) target.isVerified = payload.isVerified;
      saveDb(db);
    }
    return { updated: true };
  },

  adminCreateUser(
    payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      role: UserRole;
      zaloPhone?: string;
      quickPin?: string;
      isVerified: boolean;
    },
    token: string | null
  ) {
    const db = loadDb();
    const actor = currentStaticUser(db, token);
    if (!actor || actor.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const email = payload.email.trim().toLowerCase();
    const phone = payload.phone.trim();
    if (!isValidEmail(email)) throw new Error('Địa chỉ Email không đúng định dạng.');
    if (!isValidVnPhone(phone)) throw new Error('Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    const zalo = payload.zaloPhone?.trim() || phone;
    if (!isValidVnPhone(zalo)) throw new Error('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    if (payload.role !== 'CUSTOMER' && payload.quickPin?.trim() && !/^\d{4}$/.test(payload.quickPin.trim())) {
      throw new Error('Mã PIN nhanh phải gồm đúng 4 chữ số.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email || u.phone === phone)) {
      throw new Error('Email hoặc số điện thoại này đã tồn tại.');
    }
    const nextId = Math.max(0, ...db.users.map((u) => u.userId)) + 1;
    db.users.push({
      userId: nextId,
      fullName: payload.fullName.trim(),
      email,
      phone,
      password: payload.password,
      role: payload.role,
      zaloPhone: payload.zaloPhone?.trim() || phone,
      quickPin: payload.role !== 'CUSTOMER' ? payload.quickPin || '2026' : null,
      isVerified: payload.isVerified,
      isActive: true,
      hasQuickPin: payload.role !== 'CUSTOMER',
    });
    saveDb(db);
    return { userId: nextId };
  },

  adminUpdateUser(
    userId: number,
    payload: {
      fullName: string;
      email: string;
      phone: string;
      role: UserRole;
      zaloPhone?: string;
      quickPin?: string;
      isVerified: boolean;
      isActive: boolean;
    },
    token: string | null
  ) {
    const db = loadDb();
    const actor = currentStaticUser(db, token);
    if (!actor || actor.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    if (actor.userId === userId && (!payload.isActive || payload.role !== 'ADMIN')) {
      throw new Error('Không thể tự khóa hoặc hạ quyền Admin đang đăng nhập.');
    }
    const target = db.users.find((u) => u.userId === userId);
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    const fullName = payload.fullName.trim();
    const email = payload.email.trim().toLowerCase();
    if (!fullName || !email) throw new Error('Họ tên và Email không được để trống.');
    if (!isValidEmail(email)) throw new Error('Địa chỉ Email không đúng định dạng.');
    const phone = payload.phone.trim();
    if (!isValidVnPhone(phone)) throw new Error('Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    const zalo = payload.zaloPhone?.trim() || phone;
    if (!isValidVnPhone(zalo)) throw new Error('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
    if (payload.role === 'CUSTOMER' && db.rooms.some((r) => r.ownerUserId === userId)) {
      throw new Error('Tài khoản này đang sở hữu phòng trọ, không thể chuyển về Khách thuê.');
    }
    if (payload.quickPin?.trim() && !/^\d{4}$/.test(payload.quickPin.trim())) {
      throw new Error('Mã PIN nhanh phải gồm đúng 4 chữ số.');
    }
    if (db.users.some((u) => (u.email.toLowerCase() === email || u.phone === phone) && u.userId !== userId)) {
      throw new Error('Email hoặc SĐT đã thuộc về tài khoản khác.');
    }
    const nextPin =
      payload.role === 'CUSTOMER'
        ? null
        : payload.quickPin?.trim().length === 4
        ? payload.quickPin.trim()
        : target.quickPin;
    Object.assign(target, {
      fullName,
      email,
      phone,
      role: payload.role,
      zaloPhone: zalo,
      quickPin: nextPin,
      hasQuickPin: Boolean(nextPin),
      isVerified: payload.isVerified,
      isActive: payload.isActive,
    });
    if (payload.role === 'LANDLORD') {
      db.rooms.forEach((r) => {
        if (r.ownerUserId === userId) {
          r.zaloPhone = zalo;
          r.ownerName = fullName;
          r.ownerVerified = payload.isVerified;
        }
      });
    }
    saveDb(db);
    return { updated: true };
  },

  adminResetPassword(
    userId: number,
    payload: { newPassword: string; newQuickPin?: string },
    token: string | null
  ) {
    const db = loadDb();
    const actor = currentStaticUser(db, token);
    if (!actor || actor.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const target = db.users.find((u) => u.userId === userId);
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    if (!payload.newPassword || payload.newPassword.length < 6) {
      throw new Error('Mật khẩu mới phải từ 6 ký tự trở lên.');
    }
    target.password = payload.newPassword;
    if (payload.newQuickPin && payload.newQuickPin.trim().length > 0) {
      const cleanPin = payload.newQuickPin.trim();
      if (target.role === 'CUSTOMER') {
        throw new Error('Tài khoản Khách thuê không sử dụng Mã PIN nhanh.');
      }
      if (!/^\d{4}$/.test(cleanPin)) {
        throw new Error('Mã PIN nhanh phải gồm đúng 4 chữ số.');
      }
      target.quickPin = cleanPin;
      target.hasQuickPin = true;
    }
    const nowIso = new Date().toISOString();
    (db.passwordResetRequests ?? []).forEach((req) => {
      if (req.userId === userId && req.status === 'OPEN') {
        req.status = 'RESOLVED';
        req.resolvedAt = nowIso;
      }
    });
    saveDb(db);
    return { updated: true, message: 'Đã cập nhật mật khẩu mới thành công.' };
  },

  adminDeleteUser(userId: number, token: string | null) {
    const db = loadDb();
    const actor = currentStaticUser(db, token);
    if (!actor || actor.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    if (actor.userId === userId) throw new Error('Không thể xóa tài khoản Admin đang đăng nhập.');
    const owned = db.rooms.filter((r) => r.ownerUserId === userId).length;
    if (owned > 0) throw new Error(`Tài khoản này đang sở hữu ${owned} phòng trọ. Vui lòng xóa phòng trước.`);
    db.users = db.users.filter((u) => u.userId !== userId);
    saveDb(db);
    return { deleted: true };
  },

  resolveReport(
    reportId: number,
    reportStatus: 'OPEN' | 'RESOLVED',
    token: string | null,
    options?: { confirmViolation?: boolean; hideRoom?: boolean }
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const rep = db.reports.find((r) => r.reportId === reportId);
    let resolutionType: string | null = null;
    if (rep) {
      const wasOpen = rep.reportStatus === 'OPEN';
      rep.reportStatus = reportStatus;
      resolutionType =
        reportStatus === 'RESOLVED'
          ? options?.confirmViolation
            ? 'VIOLATION_PENALIZED'
            : 'VERIFIED_VALID'
          : null;
      rep.resolutionType = resolutionType;

      if (reportStatus === 'RESOLVED' && options?.confirmViolation && wasOpen) {
        const room = db.rooms.find((r) => r.roomId === rep.roomId);
        if (room) {
          const owner = db.users.find((u) => u.userId === room.ownerUserId);
          if (owner) owner.penaltyCount = (owner.penaltyCount ?? 0) + 1;
          if (options.hideRoom) {
            room.approvalStatus = 'REJECTED';
            room.rejectionReason = `Admin xác nhận phản ánh vi phạm (${rep.reason}) và tạm ẩn tin để cập nhật lại`;
            room.updatedAt = new Date().toISOString();
          }
          db.logs.unshift({
            logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
            roomId: room.roomId,
            roomCode: room.roomCode,
            oldStatus: room.status,
            newStatus: room.status,
            changedAt: new Date().toISOString(),
            note: options.hideRoom
              ? `Admin xác nhận chủ báo sai tin (${room.roomCode}) → Trừ 15đ uy tín & ẩn tin`
              : `Admin xác nhận phản ánh sai tin (${room.roomCode}) → Trừ 15đ uy tín chủ trọ`,
            actorName: user.fullName,
          });
        }
      }
      saveDb(db);
    }
    return { reportId, reportStatus, resolutionType };
  },

  updateProfile(
    payload: {
      fullName?: string;
      zaloPhone?: string;
      quickPin?: string;
      bankBin?: string;
      bankAccountNo?: string;
      bankAccountName?: string;
    },
    token: string | null
  ): { user: AuthUser } {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user) throw new Error('Phiên đăng nhập hết hạn.');
    if (payload.quickPin?.trim()) {
      const p = payload.quickPin.trim();
      if (!/^\d{4}$/.test(p)) throw new Error('Mã PIN nhanh phải gồm đúng 4 chữ số.');
      if (user.role === 'LANDLORD' || user.role === 'ADMIN') {
        user.quickPin = p;
        user.hasQuickPin = true;
      }
    }
    const nextFullName = payload.fullName?.trim() || null;
    if (nextFullName) user.fullName = nextFullName;
    let nextZalo: string | null = null;
    if (payload.zaloPhone?.trim()) {
      const cleanZalo = payload.zaloPhone.trim();
      if (!isValidVnPhone(cleanZalo)) throw new Error('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
      user.zaloPhone = cleanZalo;
      nextZalo = cleanZalo;
    }
    if (user.role === 'LANDLORD' && (nextFullName || nextZalo)) {
      const nowIso = new Date().toISOString();
      db.rooms.forEach((r) => {
        if (r.ownerUserId === user.userId) {
          if (nextZalo) r.zaloPhone = nextZalo;
          if (nextFullName) {
            r.contactName = nextFullName;
            r.ownerName = nextFullName;
          }
          r.updatedAt = nowIso;
        }
      });
    }
    if (user.role === 'LANDLORD') {
      if (payload.bankBin !== undefined) user.bankBin = payload.bankBin.trim() || null;
      if (payload.bankAccountNo !== undefined) user.bankAccountNo = payload.bankAccountNo.trim() || null;
      if (payload.bankAccountName !== undefined) user.bankAccountName = payload.bankAccountName.trim().toUpperCase() || null;
    }
    saveDb(db);
    const { password: _pw, quickPin: _pin, ...dto } = user;
    return { user: dto };
  },

  createLandlordInquiry(
    payload: {
      roomId: number;
      customerName: string;
      customerPhone?: string;
      appointmentNote?: string;
      leadStatus: LeadStatus;
      estimatedMonthlyTotal?: number;
    },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'LANDLORD') throw new Error('Chức năng này chỉ dành cho tài khoản Chủ trọ.');
    const room = db.rooms.find((r) => r.roomId === payload.roomId);
    if (!room) throw new Error('Không tìm thấy phòng.');
    if (room.ownerUserId !== user.userId) throw new Error('Không có quyền.');
    const nextId = Math.max(0, ...db.inquiries.map((i) => i.inquiryId)) + 1;
    const cleanPhone = payload.customerPhone?.trim() || null;
    const matchedCust = cleanPhone
      ? db.users.find((u) => u.phone === cleanPhone || u.zaloPhone === cleanPhone)
      : undefined;
    db.inquiries.unshift({
      inquiryId: nextId,
      roomId: room.roomId,
      customerUserId: matchedCust?.userId ?? null,
      customerName: payload.customerName.trim(),
      customerPhone: cleanPhone,
      estimatedMonthlyTotal: payload.estimatedMonthlyTotal ?? room.monthlyPrice + 350000,
      channel: 'DIRECT_LANDLORD',
      leadStatus: payload.leadStatus,
      appointmentNote: payload.appointmentNote?.trim() || 'Chủ trọ tự ghi nhận khách hẹn xem',
      createdAt: new Date().toISOString(),
    });
    let autoBooked = false;
    if (payload.leadStatus === 'DEPOSITED' && room.status !== 'BOOKED') {
      const oldStatus = room.status;
      room.status = 'BOOKED';
      room.updatedAt = new Date().toISOString();
      db.logs.unshift({
        logId: Math.max(0, ...db.logs.map((l) => l.logId)) + 1,
        roomId: room.roomId,
        roomCode: room.roomCode,
        oldStatus,
        newStatus: 'BOOKED',
        changedAt: room.updatedAt,
        note: 'Khách cọc trực tiếp - tự khóa phòng',
        actorName: user.fullName,
      });
      autoBooked = true;
    }
    saveDb(db);
    return { inquiryId: nextId, autoBooked, roomCode: room.roomCode };
  },

  adminCreateWard(
    payload: { name: string; district: string; isFilterFeatured: boolean },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const name = payload.name.trim();
    if (db.wards.some((w) => w.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Khu vực '${name}' đã tồn tại.`);
    }
    const nextId = Math.max(0, ...db.wards.map((w) => w.wardId)) + 1;
    db.wards.push({
      wardId: nextId,
      name,
      district: payload.district.trim(),
      isFilterFeatured: payload.isFilterFeatured,
      sortOrder: nextId,
      roomCount: 0,
      availableCount: 0,
    });
    saveDb(db);
    return { wardId: nextId };
  },

  adminCreateLandmark(
    payload: {
      name: string;
      shortName: string;
      subtitle: string;
      category: 'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA';
      iconName: string;
      wardId: number;
    },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const nextId = Math.max(0, ...db.landmarks.map((l) => l.landmarkId)) + 1;
    const ward = db.wards.find((w) => w.wardId === payload.wardId) ?? db.wards[0];
    db.landmarks.push({
      landmarkId: nextId,
      slug: `lm-${nextId}`,
      name: payload.name.trim(),
      shortName: payload.shortName.trim() || payload.name.trim(),
      subtitle: payload.subtitle.trim() || ward.name,
      category: payload.category,
      iconName: payload.iconName,
      wardId: ward.wardId,
      wardName: ward.name,
      totalCount: 0,
      availableCount: 0,
    });
    saveDb(db);
    return { landmarkId: nextId };
  },

  adminUpdateWard(
    wardId: number,
    payload: { name: string; district: string; isFilterFeatured: boolean },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const target = db.wards.find((w) => w.wardId === wardId);
    if (!target) throw new Error('Không tìm thấy khu vực.');
    const nextName = payload.name.trim();
    if (!nextName) throw new Error('Tên khu vực không được để trống.');
    if (db.wards.some((w) => w.wardId !== wardId && w.name.toLowerCase() === nextName.toLowerCase())) {
      throw new Error(`Khu vực '${nextName}' đã tồn tại.`);
    }
    target.name = nextName;
    target.district = payload.district.trim();
    target.isFilterFeatured = payload.isFilterFeatured;
    db.landmarks.forEach((lm) => {
      if (lm.wardId === wardId) lm.wardName = nextName;
    });
    saveDb(db);
    return { updated: true };
  },

  adminDeleteWard(wardId: number, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const usedRooms = db.rooms.filter((r) => r.wardId === wardId).length;
    const usedLms = db.landmarks.filter((l) => l.wardId === wardId).length;
    if (usedRooms > 0 || usedLms > 0) {
      throw new Error(`Không thể xóa vì đang có ${usedRooms} phòng và ${usedLms} điểm mốc thuộc khu vực này.`);
    }
    db.wards = db.wards.filter((w) => w.wardId !== wardId);
    saveDb(db);
    return { deleted: true };
  },

  adminUpdateLandmark(
    landmarkId: number,
    payload: {
      name: string;
      shortName: string;
      subtitle: string;
      category: 'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA';
      iconName: string;
      wardId: number;
    },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const lm = db.landmarks.find((l) => l.landmarkId === landmarkId);
    if (!lm) throw new Error('Không tìm thấy điểm mốc.');
    const ward = db.wards.find((w) => w.wardId === payload.wardId) ?? db.wards[0];
    lm.name = payload.name.trim();
    lm.shortName = payload.shortName.trim() || lm.name;
    lm.subtitle = payload.subtitle.trim() || ward.name;
    lm.category = payload.category;
    lm.iconName = payload.iconName;
    lm.wardId = ward.wardId;
    lm.wardName = ward.name;
    saveDb(db);
    return { updated: true };
  },

  adminDeleteLandmark(landmarkId: number, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const used = db.rooms.filter((r) => r.primaryLandmarkId === landmarkId).length;
    if (used > 0) throw new Error(`Không thể xóa vì đang có ${used} phòng gắn với điểm mốc này.`);
    db.landmarks = db.landmarks.filter((l) => l.landmarkId !== landmarkId);
    saveDb(db);
    return { deleted: true };
  },

  adminCreateAmenity(
    payload: { code: string; label: string; iconName: string; isFilterable: boolean },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const code = payload.code.trim().toUpperCase().replace(/\s+/g, '_');
    const label = payload.label.trim();
    if (!code || !label) throw new Error('Vui lòng nhập mã và tên tiện ích.');
    if (db.amenities.some((a) => a.code.toUpperCase() === code)) {
      throw new Error(`Mã tiện ích '${code}' đã tồn tại.`);
    }
    const nextId = Math.max(0, ...db.amenities.map((a) => a.amenityId)) + 1;
    db.amenities.push({
      amenityId: nextId,
      code,
      label,
      iconName: payload.iconName.trim() || 'Sparkles',
      isFilterable: payload.isFilterable,
      sortOrder: nextId,
    });
    saveDb(db);
    return { amenityId: nextId };
  },

  adminUpdateAmenity(
    amenityId: number,
    payload: { code: string; label: string; iconName: string; isFilterable: boolean },
    token: string | null
  ) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const am = db.amenities.find((a) => a.amenityId === amenityId);
    if (!am) throw new Error('Không tìm thấy tiện ích.');
    const code = payload.code.trim().toUpperCase().replace(/\s+/g, '_');
    const label = payload.label.trim();
    if (!code || !label) throw new Error('Vui lòng nhập mã và tên tiện ích.');
    if (db.amenities.some((a) => a.amenityId !== amenityId && a.code.toUpperCase() === code)) {
      throw new Error(`Mã tiện ích '${code}' đã tồn tại.`);
    }
    am.code = code;
    am.label = label;
    am.iconName = payload.iconName.trim() || 'Sparkles';
    am.isFilterable = payload.isFilterable;
    db.rooms.forEach((r) => {
      r.amenities = r.amenities.map((ra) => (ra.amenityId === amenityId ? { ...am } : ra));
    });
    saveDb(db);
    return { updated: true };
  },

  adminDeleteAmenity(amenityId: number, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const used = db.rooms.filter((r) => r.amenities.some((a) => a.amenityId === amenityId)).length;
    if (used > 0) throw new Error(`Không thể xóa vì đang có ${used} phòng gắn tiện ích này.`);
    db.amenities = db.amenities.filter((a) => a.amenityId !== amenityId);
    saveDb(db);
    return { deleted: true };
  },

  resolvePasswordResetRequest(requestId: number, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const req = (db.passwordResetRequests ?? []).find((r) => r.requestId === requestId);
    if (req) {
      req.status = 'RESOLVED';
      req.resolvedAt = new Date().toISOString();
      saveDb(db);
    }
    return { resolved: true };
  },

  adminUpdateSettings(payload: Partial<SiteConfig>, token: string | null) {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    db.siteConfig = {
      heroNotice: payload.heroNotice ?? db.siteConfig?.heroNotice ?? '',
      spotlightRoomCode: (payload.spotlightRoomCode || db.siteConfig?.spotlightRoomCode || '#P102').trim().toUpperCase(),
      defaultZaloPhone: payload.defaultZaloPhone ?? db.siteConfig?.defaultZaloPhone ?? '0901002026',
      defaultContactName: payload.defaultContactName ?? db.siteConfig?.defaultContactName ?? 'Nexus Điều Phối',
    };
    saveDb(db);
    return { updated: true };
  },

  adminToggleRoomStatus(roomId: number, status: RoomStatus, note: string | undefined, token: string | null) {
    return this.toggleLandlordStatus(roomId, status, note, token, true);
  },

  adminCreateRoom(payload: UpsertRoomPayload, token: string | null) {
    return this.upsertLandlordRoom(payload, undefined, token, true);
  },

  adminUpdateRoom(roomId: number, payload: UpsertRoomPayload, token: string | null) {
    return this.upsertLandlordRoom(payload, roomId, token, true);
  },

  adminDeleteRoom(roomId: number, token: string | null) {
    return this.deleteLandlordRoom(roomId, token, true);
  },

  recordVisit(
    payload: {
      sessionId: string;
      deviceId?: string | null;
      pageName: string;
      pagePath: string;
      roomCode?: string | null;
      screenWidth?: number;
      screenHeight?: number;
      referrer?: string | null;
    },
    _token: string | null
  ) {
    if (payload.pageName === 'admin' || payload.pagePath.startsWith('/admin')) {
      return { recorded: false };
    }
    const db = loadDb();
    if (!db.visitorLogs) db.visitorLogs = [];
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
    const deviceType = /ipad|tablet/.test(ua)
      ? 'Tablet'
      : /mobi|iphone|ipod|android/.test(ua)
      ? 'Mobile'
      : 'Desktop';
    const osName = /iphone|ipad|ipod/.test(ua)
      ? 'iOS'
      : /android/.test(ua)
      ? 'Android'
      : /windows/.test(ua)
      ? 'Windows'
      : /mac os|macintosh/.test(ua)
      ? 'macOS'
      : /linux/.test(ua)
      ? 'Linux'
      : 'Khác';
    const browserName = /zalo/.test(ua)
      ? 'Zalo WebView'
      : /edg\//.test(ua)
      ? 'Edge'
      : /chrome\//.test(ua)
      ? 'Chrome'
      : /firefox\//.test(ua)
      ? 'Firefox'
      : /safari\//.test(ua)
      ? 'Safari'
      : 'Khác';

    const deviceKey = payload.deviceId?.trim() || payload.sessionId;
    const nextId = Math.max(0, ...db.visitorLogs.map((v) => v.visitId)) + 1;
    db.visitorLogs.unshift({
      visitId: nextId,
      sessionId: payload.sessionId,
      deviceId: deviceKey,
      pageName: payload.pageName,
      pagePath: payload.pagePath,
      roomCode: payload.roomCode ?? null,
      deviceType,
      osName,
      browserName,
      screenResolution:
        payload.screenWidth && payload.screenHeight
          ? `${payload.screenWidth}x${payload.screenHeight}`
          : null,
      referrer: payload.referrer ?? null,
      visitedAt: new Date().toISOString(),
    });
    if (db.visitorLogs.length > 500) {
      db.visitorLogs = db.visitorLogs.slice(0, 500);
    }
    if (!db.visitorSessions) db.visitorSessions = {};
    const existingSess = db.visitorSessions[payload.sessionId];
    const nowIso = new Date().toISOString();
    db.visitorSessions[payload.sessionId] = {
      sessionId: payload.sessionId,
      deviceId: deviceKey,
      deviceType,
      osName,
      browserName,
      screenResolution:
        payload.screenWidth && payload.screenHeight
          ? `${payload.screenWidth}x${payload.screenHeight}`
          : existingSess?.screenResolution ?? null,
      currentPage: payload.pageName,
      currentPath: payload.pagePath,
      currentRoomCode: payload.roomCode ?? null,
      isTabVisible: true,
      isClosed: false,
      pageViews: (existingSess?.pageViews ?? 0) + 1,
      firstSeenAt: existingSess?.firstSeenAt ?? nowIso,
      lastSeenAt: nowIso,
    };
    saveDb(db);
    return { recorded: true, deviceType, osName, browserName };
  },

  recordHeartbeat(
    payload: {
      sessionId: string;
      deviceId?: string | null;
      pageName: string;
      pagePath: string;
      roomCode?: string | null;
      screenWidth?: number;
      screenHeight?: number;
      isVisible: boolean;
      isClosing: boolean;
    },
    _token: string | null
  ) {
    if (payload.pageName === 'admin' || payload.pagePath.startsWith('/admin')) {
      return { alive: false };
    }
    const db = loadDb();
    if (!db.visitorSessions) db.visitorSessions = {};
    const existingSess = db.visitorSessions[payload.sessionId];
    const nowIso = new Date().toISOString();
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
    const deviceType = /ipad|tablet/.test(ua)
      ? 'Tablet'
      : /mobi|iphone|ipod|android/.test(ua)
      ? 'Mobile'
      : 'Desktop';
    const osName = /iphone|ipad|ipod/.test(ua)
      ? 'iOS'
      : /android/.test(ua)
      ? 'Android'
      : /windows/.test(ua)
      ? 'Windows'
      : /mac os|macintosh/.test(ua)
      ? 'macOS'
      : /linux/.test(ua)
      ? 'Linux'
      : 'Khác';
    const browserName = /zalo/.test(ua)
      ? 'Zalo WebView'
      : /edg\//.test(ua)
      ? 'Edge'
      : /chrome\//.test(ua)
      ? 'Chrome'
      : /firefox\//.test(ua)
      ? 'Firefox'
      : /safari\//.test(ua)
      ? 'Safari'
      : 'Khác';
    const deviceKey = payload.deviceId?.trim() || existingSess?.deviceId || payload.sessionId;
    db.visitorSessions[payload.sessionId] = {
      sessionId: payload.sessionId,
      deviceId: deviceKey,
      deviceType: existingSess?.deviceType ?? deviceType,
      osName: existingSess?.osName ?? osName,
      browserName: existingSess?.browserName ?? browserName,
      screenResolution:
        payload.screenWidth && payload.screenHeight
          ? `${payload.screenWidth}x${payload.screenHeight}`
          : existingSess?.screenResolution ?? null,
      currentPage: payload.pageName,
      currentPath: payload.pagePath,
      currentRoomCode: payload.roomCode ?? null,
      isTabVisible: payload.isVisible,
      isClosed: payload.isClosing,
      pageViews: existingSess?.pageViews ?? 1,
      firstSeenAt: existingSess?.firstSeenAt ?? nowIso,
      lastSeenAt: nowIso,
    };
    saveDb(db);
    return { alive: !payload.isClosing };
  },

  adminAnalytics(range: '24h' | '7d' | '30d', token: string | null): VisitorAnalyticsResponse {
    const db = loadDb();
    const user = currentStaticUser(db, token);
    if (!user || user.role !== 'ADMIN') throw new Error('Yêu cầu quyền Admin.');
    const logs = (db.visitorLogs ?? []).filter((l) => l.pageName !== 'admin' && l.deviceType !== 'Bot');
    const now = Date.now();
    const ninetySecAgo = now - 90_000;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const rangeHours = range === '30d' ? 24 * 30 : range === '7d' ? 24 * 7 : 24;
    const rangeStart = now - rangeHours * 3600_000;

    const allSessions = Object.values(db.visitorSessions ?? {});
    const liveSessions = allSessions
      .filter(
        (s) =>
          !s.isClosed &&
          s.currentPage !== 'admin' &&
          s.deviceType !== 'Bot' &&
          new Date(s.lastSeenAt).getTime() >= ninetySecAgo
      )
      .sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());

    const liveDeviceState = new Map<string, { visible: boolean; deviceType: string }>();
    liveSessions.forEach((s) => {
      const devKey = s.deviceId?.trim() || s.sessionId;
      const prev = liveDeviceState.get(devKey);
      liveDeviceState.set(devKey, {
        visible: Boolean(prev?.visible || s.isTabVisible),
        deviceType: prev?.deviceType ?? s.deviceType,
      });
    });

    const todayLogs = logs.filter((l) => new Date(l.visitedAt).getTime() >= todayStart.getTime());
    const rangeLogs = logs.filter((l) => new Date(l.visitedAt).getTime() >= rangeStart);

    const uniq = (arr: StoredVisitorLog[]) => new Set(arr.map((i) => i.deviceId?.trim() || i.sessionId)).size;
    const groupBy = (arr: StoredVisitorLog[], keyFn: (l: StoredVisitorLog) => string) => {
      const map = new Map<string, StoredVisitorLog[]>();
      arr.forEach((item) => {
        const k = keyFn(item);
        const list = map.get(k) ?? [];
        list.push(item);
        map.set(k, list);
      });
      return Array.from(map.entries())
        .map(([name, list]) => ({ name, visits: list.length, uniqueSessions: uniq(list) }))
        .sort((a, b) => b.uniqueSessions - a.uniqueSessions || b.visits - a.visits);
    };

    const onlineMap = new Map<string, number>();
    liveDeviceState.forEach(({ deviceType }) => {
      onlineMap.set(deviceType, (onlineMap.get(deviceType) ?? 0) + 1);
    });

    const pageMap = new Map<string, StoredVisitorLog[]>();
    rangeLogs.forEach((l) => {
      const k = `${l.pageName}::${l.roomCode ?? ''}`;
      const list = pageMap.get(k) ?? [];
      list.push(l);
      pageMap.set(k, list);
    });
    const topPages = Array.from(pageMap.entries())
      .map(([k, list]) => {
        const [pageName, roomCode] = k.split('::');
        return { pageName, roomCode, visits: list.length, uniqueSessions: uniq(list) };
      })
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8);

    const last24Logs = logs.filter((l) => new Date(l.visitedAt).getTime() >= now - 24 * 3600_000);
    const hourBuckets = new Map<string, { sortKey: number; hourLabel: string; list: StoredVisitorLog[] }>();
    last24Logs.forEach((l) => {
      const d = new Date(l.visitedAt);
      const bucketKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      const sortKey = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()).getTime();
      const existing = hourBuckets.get(bucketKey);
      if (existing) {
        existing.list.push(l);
      } else {
        hourBuckets.set(bucketKey, { sortKey, hourLabel: label, list: [l] });
      }
    });

    let activeViewingNow = 0;
    let idleHangingNow = 0;
    liveDeviceState.forEach(({ visible }) => {
      if (visible) activeViewingNow++;
      else idleHangingNow++;
    });

    return {
      range,
      generatedAt: new Date().toISOString(),
      summary: {
        onlineNow: liveSessions.length,
        onlineDevices: liveDeviceState.size,
        activeViewingNow,
        idleHangingNow,
        todayVisits: todayLogs.length,
        todayUniqueSessions: uniq(todayLogs),
        rangeVisits: rangeLogs.length,
        rangeUniqueSessions: uniq(rangeLogs),
        totalAllTimeVisits: logs.length,
        totalUniqueDevicesAllTime: uniq(logs),
        botHitsRange: 0,
      },
      onlineByDevice: Array.from(onlineMap.entries()).map(([name, count]) => ({ name, count })),
      byDevice: groupBy(rangeLogs, (l) => l.deviceType),
      byOs: groupBy(rangeLogs, (l) => l.osName),
      byBrowser: groupBy(rangeLogs, (l) => l.browserName),
      topPages,
      hourlyTrend: Array.from(hourBuckets.values())
        .sort((a, b) => a.sortKey - b.sortKey)
        .map(({ hourLabel, list }) => ({
          hourLabel,
          visits: list.length,
          uniqueSessions: uniq(list),
        })),
    };
  },
};
