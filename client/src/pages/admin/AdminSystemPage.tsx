import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flag,
  KeyRound,
  LogOut,
  MessageCircle,
  Monitor,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  adminCreateAmenity,
  adminCreateLandmark,
  adminCreateRoom,
  adminCreateUser,
  adminCreateWard,
  adminDeleteAmenity,
  adminDeleteLandmark,
  adminDeleteRoom,
  adminDeleteUser,
  adminDeleteWard,
  adminResetPassword,
  adminToggleRoomStatus,
  adminUpdateAmenity,
  adminUpdateLandmark,
  adminUpdateRoom,
  adminUpdateSettings,
  adminUpdateUser,
  adminUpdateWard,
  fetchAdminAnalytics,
  fetchAdminOverview,
  getApiConnectionInfo,
  resolvePasswordResetRequest,
  resolveReport,
  setCustomApiBase,
  updateRoomApproval,
  updateUserStatus,
} from '../../api';
import { ChangePasswordModal } from '../../components/ChangePasswordModal';
import { ConsoleButton, FilterPill, KpiCard, type KpiTone } from '../../components/ConsoleUI';
import { NexusLogo } from '../../components/Icons';
import type {
  AdminOverviewResponse,
  Amenity,
  ApprovalStatus,
  AuthUser,
  Landmark,
  LeadStatus,
  Room,
  UpsertRoomPayload,
  UserRole,
  VisitorAnalyticsResponse,
  Ward,
} from '../../types';
import { formatMoney, formatPriceVnd, formatRelativeTime, isValidVnPhone } from '../../utils/format';
import { LandlordRoomModal } from '../landlord/LandlordRoomModal';

interface AdminSystemPageProps {
  currentUser: AuthUser;
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  onDataChanged: () => Promise<void>;
  onNavigateHome: () => void;
  onViewRoom: (room: Room) => void;
  onLogout?: () => void;
}

type AdminTab = 'rooms' | 'users' | 'rbac' | 'billing' | 'inquiries' | 'reports' | 'traffic' | 'logs';
const ADMIN_ROOM_PAGE_SIZE = 10;

function pageDisplayName(pageName: string, roomCode?: string | null): string {
  if (pageName === 'detail' && roomCode) return `Chi tiết phòng ${roomCode}`;
  if (pageName === 'landing') return 'Trang chủ';
  if (pageName === 'directory') return 'Danh sách tìm trọ';
  if (pageName === 'saved') return 'Phòng đã lưu & Lịch sử';
  if (pageName === 'landlord') return 'Cổng Chủ trọ';
  if (pageName === 'admin') return 'Trang Quản trị';
  if (pageName === 'auth') return 'Đăng nhập / Đăng ký';
  return pageName;
}

function approvalViLabel(s: ApprovalStatus): string {
  if (s === 'APPROVED') return 'Đã duyệt';
  if (s === 'PENDING') return 'Chờ duyệt';
  return 'Từ chối';
}

function roleViLabel(r: UserRole): string {
  if (r === 'ADMIN') return 'Quản trị';
  if (r === 'LANDLORD') return 'Chủ trọ';
  return 'Khách thuê';
}

export function AdminSystemPage({
  currentUser,
  wards,
  landmarks,
  amenities,
  onDataChanged,
  onNavigateHome,
  onViewRoom,
  onLogout,
}: AdminSystemPageProps) {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('rooms');
  const [approvalFilter, setApprovalFilter] = useState<'ALL' | ApprovalStatus>('ALL');
  const [adminWardFilter, setAdminWardFilter] = useState<number | 'ALL'>('ALL');
  const [adminOwnerFilter, setAdminOwnerFilter] = useState<number | 'ALL'>('ALL');
  const [adminStatusFilter, setAdminStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'BOOKED'>('ALL');
  const [billingOwnerFilter, setBillingOwnerFilter] = useState<number | 'ALL'>('ALL');
  const [billingPaidFilter, setBillingPaidFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL');
  const [roomSearch, setRoomSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [userVerifiedFilter, setUserVerifiedFilter] = useState<'ALL' | 'VERIFIED' | 'UNVERIFIED'>('ALL');
  const [userActiveFilter, setUserActiveFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [reportFilter, setReportFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL');
  const [reportSearch, setReportSearch] = useState('');
  const [inquiryFilter, setInquiryFilter] = useState<'ALL' | LeadStatus>('ALL');
  const [inquirySearch, setInquirySearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [showRoomMoreFilters, setShowRoomMoreFilters] = useState(false);
  const [showUserMoreFilters, setShowUserMoreFilters] = useState(false);
  const [roomPage, setRoomPage] = useState(1);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Room Create/Edit Modal (reused cleanly for Admin full control)
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);

  // User Create/Edit Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminOverviewResponse['users'][number] | null>(null);
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [userForm, setUserForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'LANDLORD' as UserRole,
    zaloPhone: '',
    quickPin: '2026',
    isVerified: true,
    isActive: true,
  });

  // Reset Password Modal
  const [pwModalUser, setPwModalUser] = useState<AdminOverviewResponse['users'][number] | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [newQuickPin, setNewQuickPin] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  // Add / Edit Ward & Landmark Modals + Storefront SiteConfig
  const [wardModalOpen, setWardModalOpen] = useState(false);
  const [editingWardId, setEditingWardId] = useState<number | null>(null);
  const [wardName, setWardName] = useState('');
  const [wardDistrict, setWardDistrict] = useState('');
  const [wardFeatured, setWardFeatured] = useState(true);

  const [landmarkModalOpen, setLandmarkModalOpen] = useState(false);
  const [editingLandmarkId, setEditingLandmarkId] = useState<number | null>(null);
  const [lmName, setLmName] = useState('');
  const [lmShortName, setLmShortName] = useState('');
  const [lmSubtitle, setLmSubtitle] = useState('');
  const [lmCategory, setLmCategory] = useState<'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA'>('INDUSTRIAL_ZONE');
  const [lmWardId, setLmWardId] = useState<number>(wards[0]?.wardId ?? 1);

  const [amenityModalOpen, setAmenityModalOpen] = useState(false);
  const [editingAmenityId, setEditingAmenityId] = useState<number | null>(null);
  const [amCode, setAmCode] = useState('');
  const [amLabel, setAmLabel] = useState('');
  const [amIcon, setAmIcon] = useState('Sparkles');
  const [amFilterable, setAmFilterable] = useState(true);

  const [siteHeroNotice, setSiteHeroNotice] = useState('');
  const [siteSpotlightCode, setSiteSpotlightCode] = useState('#P102');
  const [siteDefaultZalo, setSiteDefaultZalo] = useState('0901002026');
  const [siteDefaultContact, setSiteDefaultContact] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Real-time Visitor & Device Analytics + Option C Connector
  const [analytics, setAnalytics] = useState<VisitorAnalyticsResponse | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<'24h' | '7d' | '30d'>('24h');
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [autoRefreshTraffic, setAutoRefreshTraffic] = useState(true);
  const [connInfo, setConnInfo] = useState(() => getApiConnectionInfo());
  const [apiBaseInput, setApiBaseInput] = useState(() =>
    getApiConnectionInfo().mode === 'live' ? getApiConnectionInfo().apiBase : ''
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadAnalytics = useCallback(async (range: '24h' | '7d' | '30d', silent = false) => {
    if (!silent) setAnalyticsLoading(true);
    try {
      const res = await fetchAdminAnalytics(range);
      setAnalytics(res);
      setConnInfo(getApiConnectionInfo());
    } catch {
      // ignore transient poll error
    } finally {
      if (!silent) setAnalyticsLoading(false);
    }
  }, []);

  const loadOverview = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [res] = await Promise.all([
        fetchAdminOverview(),
        loadAnalytics(analyticsRange, true),
      ]);
      setData(res);
      if (res.siteConfig) {
        setSiteHeroNotice(res.siteConfig.heroNotice);
        setSiteSpotlightCode(res.siteConfig.spotlightRoomCode);
        setSiteDefaultZalo(res.siteConfig.defaultZaloPhone);
        setSiteDefaultContact(res.siteConfig.defaultContactName);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải dữ liệu Quản trị viên.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    setRoomPage(1);
  }, [approvalFilter, adminWardFilter, adminOwnerFilter, adminStatusFilter, roomSearch]);

  useEffect(() => {
    loadAnalytics(analyticsRange);
  }, [analyticsRange, loadAnalytics]);

  useEffect(() => {
    if (tab !== 'traffic' || !autoRefreshTraffic) return;
    const timer = window.setInterval(() => {
      void loadAnalytics(analyticsRange, true);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [tab, autoRefreshTraffic, analyticsRange, loadAnalytics]);

  const handleSaveApiBase = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = apiBaseInput.trim();
    if (trimmed && !/^https?:\/\//i.test(trimmed)) {
      showToast('URL máy chủ API phải bắt đầu bằng https:// hoặc http://');
      return;
    }
    setCustomApiBase(trimmed || null);
    showToast(trimmed ? 'Đang kết nối lại tới máy chủ SQL Server từ xa...' : 'Đã khôi phục chế độ mặc định, đang tải lại...');
    setTimeout(() => window.location.reload(), 500);
  };

  const visibleRooms = useMemo(() => {
    if (!data) return [];
    return data.rooms.filter((r) => {
      if (approvalFilter !== 'ALL' && r.approvalStatus !== approvalFilter) return false;
      if (adminWardFilter !== 'ALL' && r.wardId !== adminWardFilter) return false;
      if (adminOwnerFilter !== 'ALL' && r.ownerUserId !== adminOwnerFilter) return false;
      if (adminStatusFilter !== 'ALL' && r.status !== adminStatusFilter) return false;
      if (roomSearch.trim()) {
        const q = roomSearch.trim().toLowerCase();
        return (
          r.roomCode.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.ownerName.toLowerCase().includes(q) ||
          r.wardName.toLowerCase().includes(q) ||
          r.landmarkShortName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, approvalFilter, adminWardFilter, adminOwnerFilter, adminStatusFilter, roomSearch]);

  const visibleUsers = useMemo(() => {
    if (!data) return [];
    return data.users.filter((u) => {
      if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false;
      if (userVerifiedFilter === 'VERIFIED' && !u.isVerified) return false;
      if (userVerifiedFilter === 'UNVERIFIED' && u.isVerified) return false;
      if (userActiveFilter === 'ACTIVE' && !u.isActive) return false;
      if (userActiveFilter === 'LOCKED' && u.isActive) return false;
      if (userSearch.trim()) {
        const q = userSearch.trim().toLowerCase();
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, userRoleFilter, userVerifiedFilter, userActiveFilter, userSearch]);

  const visibleReports = useMemo(() => {
    if (!data) return [];
    return data.reports.filter((rep) => {
      if (reportFilter !== 'ALL' && rep.reportStatus !== reportFilter) return false;
      if (reportSearch.trim()) {
        const q = reportSearch.trim().toLowerCase();
        return (
          rep.roomCode.toLowerCase().includes(q) ||
          rep.reason.toLowerCase().includes(q) ||
          (rep.details || '').toLowerCase().includes(q) ||
          rep.reporterName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, reportFilter, reportSearch]);

  const visibleLogs = useMemo(() => {
    if (!data) return [];
    return data.logs.filter((log) => {
      if (!logSearch.trim()) return true;
      const q = logSearch.trim().toLowerCase();
      return (
        log.roomCode.toLowerCase().includes(q) ||
        (log.note || '').toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q)
      );
    });
  }, [data, logSearch]);

  const visibleInquiries = useMemo(() => {
    const all = data?.inquiries ?? [];
    return all.filter((inq) => {
      if (inquiryFilter !== 'ALL' && inq.leadStatus !== inquiryFilter) return false;
      if (inquirySearch.trim()) {
        const q = inquirySearch.trim().toLowerCase();
        return (
          inq.roomCode.toLowerCase().includes(q) ||
          inq.roomTitle.toLowerCase().includes(q) ||
          inq.ownerName.toLowerCase().includes(q) ||
          (inq.customerName || '').toLowerCase().includes(q) ||
          (inq.customerPhone || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, inquiryFilter, inquirySearch]);

  const openPasswordRequests = useMemo(
    () => (data?.passwordResetRequests ?? []).filter((r) => r.status === 'OPEN'),
    [data]
  );

  const totalRoomPages = Math.max(1, Math.ceil(visibleRooms.length / ADMIN_ROOM_PAGE_SIZE));
  const safeRoomPage = Math.min(roomPage, totalRoomPages);
  const pagedAdminRooms = useMemo(() => {
    const start = (safeRoomPage - 1) * ADMIN_ROOM_PAGE_SIZE;
    return visibleRooms.slice(start, start + ADMIN_ROOM_PAGE_SIZE);
  }, [visibleRooms, safeRoomPage]);

  const handleApproval = async (roomId: number, status: ApprovalStatus) => {
    let reason: string | undefined;
    if (status === 'REJECTED') {
      const input = window.prompt(
        'Nhập lý do ẩn / từ chối tin (sẽ hiển thị rõ cho chủ trọ để sửa lại):',
        'Thông tin giá thuê hoặc ảnh phòng chưa khớp thực tế'
      );
      if (input === null) return;
      reason = input.trim() || undefined;
    }
    try {
      await updateRoomApproval(roomId, status, reason);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã cập nhật kiểm duyệt phòng: ${approvalViLabel(status)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật kiểm duyệt');
    }
  };

  const handleBulkApprovePending = async () => {
    if (!data) return;
    const pendingList = data.rooms.filter((r) => r.approvalStatus === 'PENDING');
    if (pendingList.length === 0) return;
    setBulkApproving(true);
    try {
      await Promise.all(pendingList.map((r) => updateRoomApproval(r.roomId, 'APPROVED')));
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã duyệt hiển thị hàng loạt ${pendingList.length} phòng đang chờ!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi duyệt hàng loạt');
    } finally {
      setBulkApproving(false);
    }
  };

  const handleExportAdminCsv = () => {
    if (visibleRooms.length === 0) {
      showToast('Không có dữ liệu phòng để xuất Excel');
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Mã phòng', 'Tiêu đề', 'Chủ trọ', 'Khu vực', 'Giá thuê', 'Trạng thái', 'Kiểm duyệt', 'Lượt xem', 'Hỏi Zalo'];
    const rows = visibleRooms.map((r) => [
      r.roomCode,
      r.title,
      r.ownerName,
      r.wardName,
      r.monthlyPrice,
      r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc',
      approvalViLabel(r.approvalStatus),
      r.viewCount,
      r.inquiryCount,
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(esc).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bao_cao_toan_san_Nexus_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Đã xuất Excel toàn sàn (${visibleRooms.length} phòng)!`);
  };

  const handleToggleRoomAvailability = async (room: Room) => {
    const next = room.status === 'AVAILABLE' ? 'BOOKED' : 'AVAILABLE';
    try {
      await adminToggleRoomStatus(room.roomId, next, 'Admin hệ thống điều chỉnh trạng thái');
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã đổi trạng thái ${room.roomCode} sang ${next === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể đổi trạng thái phòng');
    }
  };

  const handleSaveRoom = async (payload: UpsertRoomPayload, editingRoomId?: number) => {
    if (editingRoomId) {
      await adminUpdateRoom(editingRoomId, payload);
      showToast(`Admin đã cập nhật phòng ${payload.roomCode}`);
    } else {
      await adminCreateRoom(payload);
      showToast(`Admin đã thêm phòng mới ${payload.roomCode}`);
    }
    await Promise.all([loadOverview(), onDataChanged()]);
  };

  const handleDeleteRoom = async (room: Room) => {
    if (!window.confirm(`Xác nhận xóa vĩnh viễn phòng ${room.roomCode}?`)) return;
    try {
      await adminDeleteRoom(room.roomId);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã xóa phòng ${room.roomCode}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa phòng');
    }
  };

  const handleToggleUserActive = async (userId: number, currentActive: boolean) => {
    try {
      await updateUserStatus(userId, { isActive: !currentActive });
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(!currentActive ? 'Đã mở khóa tài khoản' : 'Đã tạm khóa tài khoản');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản');
    }
  };

  const handleToggleUserVerified = async (userId: number, currentVerified: boolean) => {
    try {
      await updateUserStatus(userId, { isVerified: !currentVerified });
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(!currentVerified ? 'Đã cấp huy hiệu Chủ trọ xác thực' : 'Đã gỡ huy hiệu xác thực');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái xác thực');
    }
  };

  const handleDeleteUser = async (u: AdminOverviewResponse['users'][number]) => {
    if (!window.confirm(`Xác nhận xóa tài khoản "${u.fullName}"?`)) return;
    try {
      await adminDeleteUser(u.userId);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã xóa tài khoản ${u.fullName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa tài khoản');
    }
  };

  const handleResolveReport = async (
    reportId: number,
    options?: { confirmViolation?: boolean; hideRoom?: boolean }
  ) => {
    try {
      await resolveReport(reportId, 'RESOLVED', options);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(
        options?.confirmViolation
          ? 'Đã xác nhận chủ báo sai tin (-15đ uy tín & ẩn tin khỏi trang khách)'
          : 'Đã xác minh tin đúng thực tế & đóng báo cáo'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xử lý báo cáo');
    }
  };

  const handleCreateWardSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingWardId) {
        await adminUpdateWard(editingWardId, { name: wardName, district: wardDistrict, isFilterFeatured: wardFeatured });
        showToast('Đã cập nhật khu vực / phường');
      } else {
        await adminCreateWard({ name: wardName, district: wardDistrict, isFilterFeatured: wardFeatured });
        showToast('Đã thêm khu vực / phường mới');
      }
      setWardModalOpen(false);
      setEditingWardId(null);
      setWardName('');
      setWardDistrict('');
      await Promise.all([loadOverview(), onDataChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu khu vực');
    }
  };

  const handleDeleteWard = async (w: Ward) => {
    if (!window.confirm(`Xác nhận xóa khu vực "${w.name}"?`)) return;
    try {
      await adminDeleteWard(w.wardId);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã xóa khu vực ${w.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa khu vực');
    }
  };

  const handleCreateLandmarkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const iconName = lmCategory === 'UNIVERSITY' ? 'GraduationCap' : lmCategory === 'INDUSTRIAL_ZONE' ? 'Factory' : 'MapPin';
      const payload = {
        name: lmName,
        shortName: lmShortName || lmName,
        subtitle: lmSubtitle || 'Khu vực mở rộng mới',
        category: lmCategory,
        iconName,
        wardId: lmWardId || wards[0]?.wardId || 1,
      };
      if (editingLandmarkId) {
        await adminUpdateLandmark(editingLandmarkId, payload);
        showToast('Đã cập nhật điểm mốc');
      } else {
        await adminCreateLandmark(payload);
        showToast('Đã thêm điểm mốc trường / KCN mới');
      }
      setLandmarkModalOpen(false);
      setEditingLandmarkId(null);
      setLmName('');
      setLmShortName('');
      setLmSubtitle('');
      await Promise.all([loadOverview(), onDataChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu điểm mốc');
    }
  };

  const handleDeleteLandmark = async (lm: Landmark) => {
    if (!window.confirm(`Xác nhận xóa điểm mốc "${lm.shortName}"?`)) return;
    try {
      await adminDeleteLandmark(lm.landmarkId);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã xóa điểm mốc ${lm.shortName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa điểm mốc');
    }
  };

  const handleSaveAmenitySubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code: amCode.trim().toUpperCase().replace(/\s+/g, '_'),
        label: amLabel.trim(),
        iconName: amIcon.trim() || 'Sparkles',
        isFilterable: amFilterable,
      };
      if (editingAmenityId) {
        await adminUpdateAmenity(editingAmenityId, payload);
        showToast('Đã cập nhật tiện ích');
      } else {
        await adminCreateAmenity(payload);
        showToast('Đã thêm tiện ích mới');
      }
      setAmenityModalOpen(false);
      setEditingAmenityId(null);
      setAmCode('');
      setAmLabel('');
      await Promise.all([loadOverview(), onDataChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu tiện ích');
    }
  };

  const handleDeleteAmenity = async (am: Amenity) => {
    if (!window.confirm(`Xác nhận xóa tiện ích "${am.label}"?`)) return;
    try {
      await adminDeleteAmenity(am.amenityId);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã xóa tiện ích ${am.label}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa tiện ích');
    }
  };

  const handleResolvePwRequest = async (requestId: number) => {
    try {
      await resolvePasswordResetRequest(requestId);
      await loadOverview();
      showToast('Đã đánh dấu xử lý yêu cầu cấp lại mật khẩu');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật yêu cầu');
    }
  };

  const handleSaveSiteConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminUpdateSettings({
        heroNotice: siteHeroNotice,
        spotlightRoomCode: siteSpotlightCode,
        defaultZaloPhone: siteDefaultZalo,
        defaultContactName: siteDefaultContact,
      });
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast('Đã cập nhật cấu hình Trang chủ Khách hàng!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật cấu hình');
    } finally {
      setSavingSettings(false);
    }
  };

  const openCreateUserModal = () => {
    setEditingUser(null);
    setUserFormError(null);
    setUserForm({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      role: 'LANDLORD',
      zaloPhone: '',
      quickPin: '2026',
      isVerified: true,
      isActive: true,
    });
    setUserModalOpen(true);
  };

  const openEditUserModal = (u: AdminOverviewResponse['users'][number]) => {
    setEditingUser(u);
    setUserFormError(null);
    setUserForm({
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      password: '',
      role: u.role,
      zaloPhone: u.zaloPhone || u.phone,
      quickPin: '',
      isVerified: u.isVerified,
      isActive: u.isActive,
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    if (!isValidVnPhone(userForm.phone)) {
      setUserFormError('Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
      return;
    }
    const checkZalo = userForm.zaloPhone.trim() || userForm.phone;
    if (!isValidVnPhone(checkZalo)) {
      setUserFormError('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
      return;
    }
    if (userForm.role !== 'CUSTOMER' && userForm.quickPin.trim() && !/^\d{4}$/.test(userForm.quickPin.trim())) {
      setUserFormError('Mã PIN nhanh phải gồm đúng 4 chữ số.');
      return;
    }
    setSavingUser(true);
    try {
      if (editingUser) {
        await adminUpdateUser(editingUser.userId, {
          fullName: userForm.fullName,
          email: userForm.email,
          phone: userForm.phone,
          role: userForm.role,
          zaloPhone: userForm.zaloPhone,
          quickPin: userForm.role === 'CUSTOMER' ? '' : userForm.quickPin,
          isVerified: userForm.isVerified,
          isActive: userForm.isActive,
        });
        showToast(`Đã cập nhật tài khoản ${userForm.fullName}`);
      } else {
        await adminCreateUser({
          fullName: userForm.fullName,
          email: userForm.email,
          phone: userForm.phone,
          password: userForm.password,
          role: userForm.role,
          zaloPhone: userForm.zaloPhone,
          quickPin: userForm.role === 'CUSTOMER' ? '' : userForm.quickPin,
          isVerified: userForm.isVerified,
        });
        showToast(`Đã tạo tài khoản ${userForm.fullName}`);
      }
      setUserModalOpen(false);
      await Promise.all([loadOverview(), onDataChanged()]);
    } catch (err) {
      setUserFormError(err instanceof Error ? err.message : 'Lỗi lưu tài khoản');
    } finally {
      setSavingUser(false);
    }
  };

  const openResetPwModal = (u: AdminOverviewResponse['users'][number]) => {
    setPwModalUser(u);
    setNewPassword('');
    setNewQuickPin('');
    setShowPw(false);
    setPwError(null);
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pwModalUser) return;
    setPwError(null);
    const trimmedPin = newQuickPin.trim();
    if (trimmedPin && !/^\d{4}$/.test(trimmedPin)) {
      setPwError('Mã PIN nhanh phải gồm đúng 4 chữ số (hoặc để trống để giữ nguyên).');
      return;
    }
    setSavingPw(true);
    try {
      await adminResetPassword(pwModalUser.userId, {
        newPassword,
        newQuickPin: trimmedPin || undefined,
      });
      setPwModalUser(null);
      await loadOverview();
      showToast(`Đã đổi mật khẩu cho ${pwModalUser.fullName}`);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu');
    } finally {
      setSavingPw(false);
    }
  };

  if (loadError && !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#FECACA] p-6 text-center space-y-3 shadow-sm">
          <h1 className="text-lg font-extrabold text-[#0F172A]">Không thể tải dữ liệu Quản trị viên</h1>
          <p className="text-sm text-[#475569]">{loadError}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <ConsoleButton variant="primary" size="md" onClick={loadOverview}>
              Thử tải lại
            </ConsoleButton>
            <ConsoleButton
              variant="soft"
              size="md"
              onClick={() => {
                setCustomApiBase(null);
                window.location.reload();
              }}
            >
              Đặt lại kết nối mặc định
            </ConsoleButton>
            <ConsoleButton variant="secondary" size="md" onClick={onNavigateHome}>
              Về trang chủ
            </ConsoleButton>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm font-semibold text-[#64748B]">
        Đang tải bảng điều khiển Quản trị viên hệ thống...
      </div>
    );
  }

  const handleQuickRoleChange = async (
    u: AdminOverviewResponse['users'][number],
    nextRole: UserRole
  ) => {
    if (u.role === nextRole) return;
    if (u.userId === currentUser.userId) {
      showToast('Không thể tự thay đổi vai trò của Admin đang đăng nhập.');
      return;
    }
    if (!window.confirm(`Đổi vai trò của "${u.fullName}" sang ${roleViLabel(nextRole)}?`)) return;
    try {
      await adminUpdateUser(u.userId, {
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        zaloPhone: u.zaloPhone || u.phone,
        role: nextRole,
        isVerified: u.isVerified,
        isActive: u.isActive,
      });
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(`Đã phân quyền ${u.fullName} → ${roleViLabel(nextRole)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể đổi vai trò');
    }
  };

  const adminNavItems: { key: AdminTab; label: string; icon: typeof ShieldAlert; badge?: number | string }[] = [
    { key: 'rooms', label: 'Phòng & Kiểm duyệt', icon: ShieldAlert, badge: data.stats.pendingRooms > 0 ? `${data.stats.pendingRooms} chờ` : data.rooms.length },
    { key: 'users', label: 'Tài khoản', icon: Users, badge: openPasswordRequests.length > 0 ? `${openPasswordRequests.length} MK` : data.users.length },
    { key: 'rbac', label: 'Phân quyền (RBAC)', icon: ShieldCheck },
    { key: 'billing', label: 'Khách thuê & Hóa đơn', icon: Receipt, badge: (data.tenants?.length ?? 0) || undefined },
    { key: 'inquiries', label: 'Lịch hẹn Zalo', icon: CalendarDays, badge: data.stats.totalInquiries },
    { key: 'reports', label: 'Phản ánh sai tin', icon: Flag, badge: data.stats.openReports || undefined },
    { key: 'traffic', label: 'Lưu lượng', icon: Activity, badge: analytics ? `${analytics.summary.onlineDevices ?? analytics.summary.onlineNow} máy` : undefined },
    { key: 'logs', label: 'Danh mục & Cấu hình', icon: BarChart3 },
  ];

  const activeNavTitle = adminNavItems.find((i) => i.key === tab)?.label ?? 'Quản trị';

  return (
    <div className="min-h-screen bg-[#F6F8F9] lg:flex">
      {toast && (
        <div className="fixed bottom-20 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Persistent Desktop Left Sidebar (Shared Shell with Landlord Console) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[264px] shrink-0 bg-white border-r border-slate-200/80 sticky top-0 h-screen shadow-[1px_0_16px_-10px_rgba(15,23,42,0.12)]">
        <div className="h-[68px] px-5 nexus-console-header text-white flex items-center gap-3">
          <NexusLogo size={34} />
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white tracking-tight truncate">Nexus Admin</div>
            <div className="text-[11px] font-medium text-emerald-100/80 truncate">{currentUser.email}</div>
          </div>
        </div>

        <nav className="p-3 space-y-1 flex-1 overflow-y-auto" aria-label="Điều hướng Quản trị">
          {adminNavItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`nexus-btn w-full h-10 px-3 rounded-xl text-[13px] flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#ECFDF8] text-[#0D6E66] font-bold ring-1 ring-[#0D6E66]/20'
                    : 'text-[#334155] hover:bg-slate-50 hover:text-[#0F172A] font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 nexus-num ${
                      active ? 'bg-[#0D6E66] text-white' : 'bg-slate-100 text-[#334155]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto px-4 py-3 border-t border-slate-100 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#0F172A] truncate">{currentUser.fullName}</span>
            <span className="px-2 py-0.5 rounded bg-[#0D6E66] text-white text-[10px] font-extrabold shrink-0">ADMIN</span>
          </div>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full h-8 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-[#DC2626] text-[#475569] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          )}
        </div>
      </aside>

      {/* Right Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Clean White Topbar (Matching Landlord Console) */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="min-h-[64px] py-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="lg:hidden">
                <NexusLogo size={30} />
              </div>
              <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A]">{activeNavTitle}</h1>
              {data.stats.pendingRooms > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('rooms');
                    setApprovalFilter('PENDING');
                  }}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  {data.stats.pendingRooms} chờ duyệt
                </button>
              )}
              {data.stats.openReports > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('reports')}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  {data.stats.openReports} phản ánh
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <ConsoleButton variant="soft" size="sm" onClick={() => setPasswordModalOpen(true)}>
                <KeyRound className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Đổi mật khẩu</span>
                <span className="sm:hidden">Mật khẩu</span>
              </ConsoleButton>
              <ConsoleButton variant="secondary" size="sm" onClick={onNavigateHome}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Xem trang khách</span>
                <span className="sm:hidden">Khách</span>
              </ConsoleButton>
              {onLogout && (
                <ConsoleButton variant="danger" size="icon" onClick={onLogout} aria-label="Đăng xuất" className="lg:hidden">
                  <LogOut className="w-3.5 h-3.5" />
                </ConsoleButton>
              )}
            </div>
          </div>

          {/* Mobile Horizontal Nav (< lg) */}
          <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-0.5 no-scrollbar">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`shrink-0 h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    active ? 'bg-[#0D6E66] text-white' : 'bg-slate-50 border border-slate-200 text-[#475569]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        <main className="p-4 lg:p-6 pb-24 max-w-[1240px] w-full mx-auto space-y-5">
          {/* Compact 6-Card System KPI Strip */}
          <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {(
              [
                {
                  label: 'Tổng phòng',
                  val: data.stats.totalRooms,
                  tone: 'slate' as KpiTone,
                  onClick: () => {
                    setTab('rooms');
                    setApprovalFilter('ALL');
                    setAdminStatusFilter('ALL');
                    setAdminOwnerFilter('ALL');
                    setAdminWardFilter('ALL');
                  },
                },
                {
                  label: 'Chờ duyệt',
                  val: data.stats.pendingRooms,
                  tone: 'amber' as KpiTone,
                  onClick: () => {
                    setTab('rooms');
                    setApprovalFilter('PENDING');
                    setAdminStatusFilter('ALL');
                    setAdminOwnerFilter('ALL');
                  },
                },
                {
                  label: 'Đang trống',
                  val: data.stats.availableApprovedRooms,
                  tone: 'emerald' as KpiTone,
                  onClick: () => {
                    setTab('rooms');
                    setApprovalFilter('APPROVED');
                    setAdminStatusFilter('AVAILABLE');
                    setAdminOwnerFilter('ALL');
                  },
                },
                {
                  label: 'Chủ trọ',
                  val: data.stats.totalLandlords,
                  tone: 'emerald' as KpiTone,
                  onClick: () => {
                    setTab('users');
                    setUserRoleFilter('LANDLORD');
                  },
                },
                {
                  label: 'Kết nối Zalo',
                  val: data.stats.totalInquiries,
                  tone: 'sky' as KpiTone,
                  onClick: () => setTab('inquiries'),
                },
                {
                  label: 'Báo cáo mở',
                  val: data.stats.openReports,
                  tone: 'rose' as KpiTone,
                  onClick: () => setTab('reports'),
                },
              ]
            ).map((kpi) => (
              <KpiCard
                key={kpi.label}
                label={kpi.label}
                value={kpi.val}
                tone={kpi.tone}
                compact
                onClick={kpi.onClick}
              />
            ))}
          </section>

          {/* TAB: RBAC PERMISSIONS & QUICK ROLE MANAGEMENT */}
          {tab === 'rbac' && (
            <div className="space-y-5">
              {/* Compact Permission Matrix */}
              <section className="nexus-surface rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">Ma trận phân quyền 3 vai trò</h2>
                  <span className="text-xs font-semibold text-[#64748B]">Áp dụng trên cả API &amp; Giao diện</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-5">Quyền hạn / Module</th>
                        <th className="py-2.5 px-4 text-center">Quản trị (ADMIN)</th>
                        <th className="py-2.5 px-4 text-center">Chủ trọ (LANDLORD)</th>
                        <th className="py-2.5 px-4 text-center">Khách thuê (CUSTOMER)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        { perm: 'Duyệt / Từ chối & Xóa phòng toàn sàn', admin: true, landlord: false, customer: false },
                        { perm: 'Quản lý tài khoản, khóa & đổi vai trò (RBAC)', admin: true, landlord: false, customer: false },
                        { perm: 'Cấu hình danh mục (Phường, Điểm mốc, Tiện ích)', admin: true, landlord: false, customer: false },
                        { perm: 'Đăng & sửa phòng, gạt trạng thái, thu tiền VietQR', admin: true, landlord: true, customer: false },
                        { perm: 'Quản lý lịch hẹn Zalo & sổ khách đang ở', admin: true, landlord: true, customer: false },
                        { perm: 'Tìm phòng, lưu tin, ghi chú, hẹn xem & thanh toán QR', admin: true, landlord: true, customer: true },
                      ].map((row) => (
                        <tr key={row.perm} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-5 font-semibold text-[#0F172A]">{row.perm}</td>
                          {[row.admin, row.landlord, row.customer].map((allowed, idx) => (
                            <td key={idx} className="py-2.5 px-4 text-center">
                              {allowed ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#DCFCE7] text-[#15803D] font-extrabold">
                                  ✓
                                </span>
                              ) : (
                                <span className="text-slate-300 font-bold">—</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Quick Per-Account Role Switcher */}
              <section className="nexus-surface rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                    Gán vai trò nhanh ({data.users.length} tài khoản)
                  </h2>
                  <ConsoleButton variant="primary" size="sm" onClick={() => setTab('users')}>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Quản lý chi tiết</span>
                  </ConsoleButton>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-5">Tài khoản</th>
                        <th className="py-2.5 px-4">Số phòng</th>
                        <th className="py-2.5 px-4">Trạng thái</th>
                        <th className="py-2.5 px-5 text-right">Vai trò hiện tại</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.users.map((u) => {
                        const isSelf = u.userId === currentUser.userId;
                        return (
                          <tr key={u.userId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-5">
                              <div className="font-bold text-[#0F172A]">{u.fullName}</div>
                              <div className="text-xs text-slate-500">{u.email} • {u.phone}</div>
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-700 nexus-num">{u.roomCount}</td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  u.isActive ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                              </span>
                            </td>
                            <td className="py-3 px-5 text-right">
                              <select
                                value={u.role}
                                disabled={isSelf}
                                title={isSelf ? 'Không thể tự đổi vai trò Admin đang đăng nhập' : 'Đổi vai trò tài khoản'}
                                onChange={(e) => void handleQuickRoleChange(u, e.target.value as UserRole)}
                                className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0F172A] outline-none focus:border-[#0D6E66] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <option value="CUSTOMER">Khách thuê (CUSTOMER)</option>
                                <option value="LANDLORD">Chủ trọ (LANDLORD)</option>
                                <option value="ADMIN">Quản trị (ADMIN)</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB: FULL-PLATFORM TENANTS & BILLS OVERSIGHT (READ-ONLY AUDIT) */}
          {tab === 'billing' && (() => {
            const allTenants = data.tenants ?? [];
            const allBills = data.bills ?? [];
            const filteredTenants = allTenants.filter(
              (t) => billingOwnerFilter === 'ALL' || t.ownerUserId === billingOwnerFilter
            );
            const filteredBills = allBills.filter((b) => {
              if (billingOwnerFilter !== 'ALL' && b.ownerUserId !== billingOwnerFilter) return false;
              if (billingPaidFilter === 'UNPAID' && b.isPaid) return false;
              if (billingPaidFilter === 'PAID' && !b.isPaid) return false;
              return true;
            });
            const totalPending = filteredBills.filter((b) => !b.isPaid).reduce((s, b) => s + b.totalAmount, 0);
            const totalPaid = filteredBills.filter((b) => b.isPaid).reduce((s, b) => s + b.totalAmount, 0);
            const landlords = data.users.filter((u) => u.role === 'LANDLORD');

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <KpiCard
                    label="Khách đang ở toàn sàn"
                    value={filteredTenants.length}
                    unit="hợp đồng"
                    subtext="Đồng bộ realtime từ sổ khách Chủ trọ"
                    tone="emerald"
                    icon={<Users className="w-5 h-5" />}
                  />
                  <KpiCard
                    label={`Hóa đơn chờ thu (${filteredBills.filter((b) => !b.isPaid).length})`}
                    value={formatMoney(totalPending)}
                    subtext="Chế độ giám sát đối soát (chỉ đọc)"
                    tone="amber"
                    icon={<Receipt className="w-5 h-5" />}
                  />
                  <KpiCard
                    label={`Hóa đơn đã thu (${filteredBills.filter((b) => b.isPaid).length})`}
                    value={formatMoney(totalPaid)}
                    subtext="Chủ trọ trực tiếp thu & xác nhận"
                    tone="emerald"
                    icon={<CheckCircle2 className="w-5 h-5" />}
                  />
                </div>

                {/* Filter Bar */}
                <div className="nexus-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { k: 'ALL', l: `Tất cả hóa đơn (${allBills.length})` },
                        { k: 'UNPAID', l: `Chờ thu (${allBills.filter((b) => !b.isPaid).length})` },
                        { k: 'PAID', l: `Đã thu (${allBills.filter((b) => b.isPaid).length})` },
                      ] as const
                    ).map((f) => (
                      <FilterPill
                        key={f.k}
                        active={billingPaidFilter === f.k}
                        onClick={() => setBillingPaidFilter(f.k)}
                      >
                        {f.l}
                      </FilterPill>
                    ))}
                  </div>
                  <select
                    value={billingOwnerFilter}
                    onChange={(e) =>
                      setBillingOwnerFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                    }
                    aria-label="Lọc theo chủ trọ"
                    className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0F172A] outline-none focus:border-[#0D6E66]"
                  >
                    <option value="ALL">Tất cả chủ trọ ({landlords.length})</option>
                    {landlords.map((l) => (
                      <option key={l.userId} value={l.userId}>
                        {l.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Active Tenants Table */}
                <section className="nexus-surface rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                      Sổ khách đang thuê toàn sàn ({filteredTenants.length})
                    </h2>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      Giám sát RBAC · Chỉ đọc
                    </span>
                  </div>
                  {filteredTenants.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">Không có hợp đồng đang hoạt động.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 px-5">Phòng &amp; Chủ trọ</th>
                            <th className="py-2.5 px-4">Khách thuê</th>
                            <th className="py-2.5 px-4">Ngày vào / Hết HĐ</th>
                            <th className="py-2.5 px-4 text-right">Giá thuê / Cọc</th>
                            <th className="py-2.5 px-5 text-right">Điện · Nước chốt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredTenants.map((t) => (
                            <tr key={t.tenantLeaseId} className="hover:bg-slate-50/70">
                              <td className="py-3 px-5">
                                <div className="font-extrabold text-[#0F172A]">{t.roomCode}</div>
                                <div className="text-xs text-slate-500 truncate max-w-[220px]">{t.ownerName}</div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-[#0F172A]">{t.tenantName}</div>
                                <div className="text-xs text-slate-500">{t.tenantPhone}</div>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600 nexus-num">
                                <div>Vào: {t.moveInDate}</div>
                                <div>Hết: {t.leaseEndDate || '—'}</div>
                              </td>
                              <td className="py-3 px-4 text-right nexus-num">
                                <div className="font-extrabold text-[#0D6E66]">{formatMoney(t.monthlyPrice)}</div>
                                <div className="text-xs text-slate-500">Cọc {formatMoney(t.depositPaid)}</div>
                              </td>
                              <td className="py-3 px-5 text-right text-xs font-semibold text-slate-700 nexus-num">
                                {t.lastElecIndex} kWh · {t.lastWaterIndex}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Monthly Bills Table */}
                <section className="nexus-surface rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                      Hóa đơn tiền phòng &amp; điện nước toàn sàn ({filteredBills.length})
                    </h2>
                  </div>
                  {filteredBills.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">Chưa có phiếu thu khớp bộ lọc.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 px-5">Kỳ &amp; Phòng</th>
                            <th className="py-2.5 px-4">Chủ trọ · Khách thuê</th>
                            <th className="py-2.5 px-4">Chi tiết</th>
                            <th className="py-2.5 px-4 text-right">Tổng cộng</th>
                            <th className="py-2.5 px-5 text-right">Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredBills.map((b) => (
                            <tr key={b.billId} className="hover:bg-slate-50/70">
                              <td className="py-3 px-5">
                                <div className="font-extrabold text-[#0F172A]">{b.roomCode}</div>
                                <div className="text-xs text-slate-500 nexus-num">Tháng {b.billingMonth}</div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-[#0F172A]">{b.tenantName}</div>
                                <div className="text-xs text-slate-500 truncate max-w-[220px]">{b.ownerName}</div>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600 nexus-num">
                                Phòng {formatMoney(b.baseRent)} + Điện {formatMoney(b.elecAmount)} + Nước {formatMoney(b.waterAmount)}
                              </td>
                              <td className="py-3 px-4 text-right font-extrabold text-[#0F172A] nexus-num">
                                {formatMoney(b.totalAmount)}
                              </td>
                              <td className="py-3 px-5 text-right">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                    b.isPaid ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {b.isPaid ? 'Đã thu' : 'Chờ thu'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            );
          })()}

          {/* TAB 1: ROOM APPROVAL & FULL ADMIN ROOM CRUD */}
          {tab === 'rooms' && (
            <section className="nexus-surface rounded-2xl overflow-hidden">
              <div className="p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { k: 'ALL', label: `Tất cả · ${data.rooms.length}` },
                      { k: 'PENDING', label: `Chờ duyệt · ${data.stats.pendingRooms}` },
                      { k: 'APPROVED', label: 'Đã duyệt' },
                      { k: 'REJECTED', label: 'Đã từ chối' },
                    ] as const
                  ).map((f) => (
                    <FilterPill
                      key={f.k}
                      active={approvalFilter === f.k}
                      onClick={() => setApprovalFilter(f.k)}
                    >
                      {f.label}
                    </FilterPill>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder="Tìm mã phòng, chủ trọ, phường..."
                      className="w-full h-9 pl-9 pr-7 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs sm:text-sm text-[#0F172A] placeholder:text-[#475569] outline-none focus:border-[#0F766E]"
                    />
                    {roomSearch && (
                      <button
                        type="button"
                        onClick={() => setRoomSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#334155] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRoomMoreFilters((p) => !p)}
                    className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      showRoomMoreFilters || adminWardFilter !== 'ALL' || adminOwnerFilter !== 'ALL' || adminStatusFilter !== 'ALL'
                        ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#0F766E]/40'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Bộ lọc</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAdminCsv}
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    title="Xuất danh sách phòng hiện tại ra Excel (.csv)"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#15803D]" />
                    <span className="hidden sm:inline">Xuất Excel</span>
                  </button>
                  {data.stats.pendingRooms > 0 && (
                    <button
                      type="button"
                      disabled={bulkApproving}
                      onClick={handleBulkApprovePending}
                      className="h-9 px-3 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{bulkApproving ? 'Đang duyệt...' : `Duyệt hết (${data.stats.pendingRooms})`}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoom(null);
                      setRoomModalOpen(true);
                    }}
                    className="h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm phòng</span>
                  </button>
                </div>
              </div>

              {showRoomMoreFilters && (
                <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#F1F5F9]">
                  <select
                    value={adminWardFilter}
                    onChange={(e) => setAdminWardFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                  >
                    <option value="ALL">Tất cả khu vực / phường</option>
                    {wards.map((w) => (
                      <option key={w.wardId} value={w.wardId}>
                        {w.name} ({w.district})
                      </option>
                    ))}
                  </select>

                  <select
                    value={adminOwnerFilter}
                    onChange={(e) => setAdminOwnerFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                  >
                    <option value="ALL">Tất cả chủ trọ</option>
                    {data.users
                      .filter((u) => u.role === 'LANDLORD' || u.role === 'ADMIN')
                      .map((u) => (
                        <option key={u.userId} value={u.userId}>
                          {u.fullName}
                        </option>
                      ))}
                  </select>

                  <select
                    value={adminStatusFilter}
                    onChange={(e) => setAdminStatusFilter(e.target.value as 'ALL' | 'AVAILABLE' | 'BOOKED')}
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                  >
                    <option value="ALL">Mọi trạng thái phòng</option>
                    <option value="AVAILABLE">Còn trống</option>
                    <option value="BOOKED">Đã nhận cọc</option>
                  </select>

                  {(approvalFilter !== 'ALL' || adminWardFilter !== 'ALL' || adminOwnerFilter !== 'ALL' || adminStatusFilter !== 'ALL' || roomSearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setApprovalFilter('ALL');
                        setAdminWardFilter('ALL');
                        setAdminOwnerFilter('ALL');
                        setAdminStatusFilter('ALL');
                        setRoomSearch('');
                      }}
                      className="h-9 px-3 rounded-lg text-xs font-bold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
                    >
                      Xóa lọc ({visibleRooms.length} kết quả)
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="h-px bg-[#E2E8F0]" />

            {/* Mobile Cards (< lg) */}
            <div className="lg:hidden divide-y divide-[#F1F5F9]">
              {pagedAdminRooms.map((room) => (
                <div key={room.roomId} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-xs font-extrabold">
                          {room.roomCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                            room.approvalStatus === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : room.approvalStatus === 'PENDING'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {approvalViLabel(room.approvalStatus)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-[#0F172A] line-clamp-1">{room.title}</p>
                      <p className="text-xs text-[#64748B]">
                        {room.ownerName} • {room.wardName}
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-[#0F766E] shrink-0">
                      {formatPriceVnd(room.monthlyPrice)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleRoomAvailability(room)}
                      className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                        room.status === 'AVAILABLE'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      {room.status === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc'}
                    </button>

                    <div className="flex items-center gap-1.5">
                      {room.approvalStatus !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => handleApproval(room.roomId, 'APPROVED')}
                          className="h-8 px-2.5 rounded-lg bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                        >
                          Duyệt
                        </button>
                      )}
                      {room.approvalStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => handleApproval(room.roomId, 'REJECTED')}
                          className="h-8 px-2.5 rounded-lg border border-[#FECACA] text-[#DC2626] text-xs font-bold cursor-pointer"
                        >
                          Ẩn
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoom(room);
                          setRoomModalOpen(true);
                        }}
                        className="w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewRoom(room)}
                        className="w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(room)}
                        className="w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= lg, 5 compact columns — zero right-edge clipping) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                    <th className="py-3 px-3">Mã</th>
                    <th className="py-3 px-3">Phòng &amp; Chủ sở hữu</th>
                    <th className="py-3 px-3">Giá &amp; Khu vực</th>
                    <th className="py-3 px-3">Trạng thái &amp; Duyệt</th>
                    <th className="py-3 px-3 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {pagedAdminRooms.map((room) => (
                    <tr key={room.roomId} className="hover:bg-[#F8FAFC]/80">
                      <td className="py-3 px-3 font-extrabold whitespace-nowrap">{room.roomCode}</td>
                      <td className="py-3 px-3 max-w-[260px]">
                        <div className="font-semibold text-[#0F172A] truncate">{room.title}</div>
                        <div className="text-xs text-[#64748B] truncate">
                          Chủ trọ: <strong>{room.ownerName}</strong>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#0F766E]">
                          {formatPriceVnd(room.monthlyPrice)}
                        </div>
                        <div className="text-xs text-[#64748B]">{room.wardName}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleRoomAvailability(room)}
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold cursor-pointer ${
                              room.status === 'AVAILABLE'
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-[#FEE2E2] text-[#B91C1C]'
                            }`}
                          >
                            {room.status === 'AVAILABLE' ? 'Còn trống' : 'Đã cọc'}
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              room.approvalStatus === 'APPROVED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : room.approvalStatus === 'PENDING'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {approvalViLabel(room.approvalStatus)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {room.approvalStatus !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => handleApproval(room.roomId, 'APPROVED')}
                              className="h-8 px-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Duyệt
                            </button>
                          )}
                          {room.approvalStatus !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() => handleApproval(room.roomId, 'REJECTED')}
                              className="h-8 px-2.5 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Ẩn
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoom(room);
                              setRoomModalOpen(true);
                            }}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Sửa thông tin phòng"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewRoom(room)}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Xem chi tiết"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRoom(room)}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#DC2626] hover:text-[#DC2626] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Xóa phòng"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalRoomPages > 1 && (
              <>
                <div className="h-px bg-[#E2E8F0]" />
                <div className="px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#475569]">
                    Trang <strong className="text-[#0F172A]">{safeRoomPage}/{totalRoomPages}</strong> • Tổng{' '}
                    <strong className="text-[#0F172A]">{visibleRooms.length}</strong> phòng
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeRoomPage <= 1}
                      onClick={() => setRoomPage((p) => Math.max(1, p - 1))}
                      className="py-1.5 px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold text-[#334155] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Trước</span>
                    </button>
                    <button
                      type="button"
                      disabled={safeRoomPage >= totalRoomPages}
                      onClick={() => setRoomPage((p) => Math.min(totalRoomPages, p + 1))}
                      className="py-1.5 px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold text-[#334155] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                    >
                      <span>Sau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {/* TAB 2: USERS, ACCOUNTS & PASSWORDS */}
        {tab === 'users' && (
          <div className="space-y-4">
            {/* Password Reset Requests Queue from AuthPage */}
            {openPasswordRequests.length > 0 && (
              <section className="rounded-xl border border-amber-300 bg-[#FFFBEB] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-extrabold text-amber-950 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-700" />
                    <span>Yêu cầu hỗ trợ Quên mật khẩu đang chờ ({openPasswordRequests.length})</span>
                  </div>
                </div>
                <div className="space-y-2">
                  {openPasswordRequests.map((req) => {
                    const matchedUser = req.userId
                      ? data.users.find((u) => u.userId === req.userId)
                      : undefined;
                    return (
                      <div
                        key={req.requestId}
                        className="rounded-lg bg-white border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-[#0F172A]">
                            Định danh: <span className="text-[#0F766E]">{req.identifier}</span>
                            {req.userFullName && (
                              <span className="ml-2 text-[#334155]">
                                → Khớp: <strong>{req.userFullName}</strong> ({req.userRole})
                              </span>
                            )}
                          </div>
                          <div className="text-[#64748B] mt-0.5">
                            {req.note || 'Không có ghi chú'} • {formatRelativeTime(req.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {matchedUser && (
                            <button
                              type="button"
                              onClick={() => openResetPwModal(matchedUser)}
                              className="h-8 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white font-bold cursor-pointer"
                            >
                              Đặt lại MK ngay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleResolvePwRequest(req.requestId)}
                            className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#334155] font-bold cursor-pointer"
                          >
                            Đánh dấu xong
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Quick Landlord Operational Health Strip */}
            <div className="space-y-2.5">
              <h2 className="text-lg sm:text-[19px] font-extrabold text-[#0F172A]">
                Hiệu suất &amp; Uy tín từng Chủ trọ đang hoạt động
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.users
                  .filter((u) => u.role === 'LANDLORD')
                  .map((landlord) => (
                    <button
                      key={landlord.userId}
                      type="button"
                      onClick={() => {
                        setTab('rooms');
                        setAdminOwnerFilter(landlord.userId);
                        setRoomPage(1);
                      }}
                      className="p-3.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-left transition-colors cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-[#0F172A] truncate">{landlord.fullName}</div>
                        <div className="text-xs text-[#475569] mt-0.5">
                          {landlord.roomCount} phòng • {landlord.verifiedMatchCount ?? 0} xác nhận tốt
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          (landlord.openReportCount ?? 0) > 0 || (landlord.penaltyCount ?? 0) > 0
                            ? 'bg-red-50 text-[#DC2626]'
                            : 'bg-[#DCFCE7] text-[#15803D]'
                        }`}
                      >
                        {(landlord.penaltyCount ?? 0) > 0
                          ? `Phạt ${landlord.penaltyCount}`
                          : (landlord.openReportCount ?? 0) > 0
                          ? `${landlord.openReportCount} báo cáo`
                          : 'Tốt'}
                      </span>
                    </button>
                  ))}
              </div>
            </div>

            <section className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { r: 'ALL', label: 'Tất cả vai trò' },
                      { r: 'LANDLORD', label: 'Chủ trọ' },
                      { r: 'CUSTOMER', label: 'Khách thuê' },
                      { r: 'ADMIN', label: 'Admin' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.r}
                      type="button"
                      onClick={() => setUserRoleFilter(item.r)}
                      className={`h-9 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                        userRoleFilter === item.r
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Tìm tên, email hoặc SĐT..."
                      className="w-full h-9 pl-9 pr-7 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs sm:text-sm text-[#0F172A] placeholder:text-[#475569] outline-none focus:border-[#0F766E]"
                    />
                    {userSearch && (
                      <button
                        type="button"
                        onClick={() => setUserSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#334155] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowUserMoreFilters((p) => !p)}
                    className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      showUserMoreFilters || userVerifiedFilter !== 'ALL' || userActiveFilter !== 'ALL'
                        ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#0F766E]/40'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Bộ lọc</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateUserModal}
                    className="h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Tạo tài khoản mới</span>
                  </button>
                </div>
              </div>

              {showUserMoreFilters && (
                <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#F1F5F9]">
                  <select
                    value={userVerifiedFilter}
                    onChange={(e) => setUserVerifiedFilter(e.target.value as 'ALL' | 'VERIFIED' | 'UNVERIFIED')}
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                  >
                    <option value="ALL">Mọi trạng thái xác thực</option>
                    <option value="VERIFIED">Đã xác thực uy tín</option>
                    <option value="UNVERIFIED">Chưa xác thực</option>
                  </select>
                  <select
                    value={userActiveFilter}
                    onChange={(e) => setUserActiveFilter(e.target.value as 'ALL' | 'ACTIVE' | 'LOCKED')}
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                  >
                    <option value="ALL">Mọi trạng thái hoạt động</option>
                    <option value="ACTIVE">Đang hoạt động</option>
                    <option value="LOCKED">Đã khóa</option>
                  </select>
                  {(userRoleFilter !== 'ALL' || userVerifiedFilter !== 'ALL' || userActiveFilter !== 'ALL' || userSearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserRoleFilter('ALL');
                        setUserVerifiedFilter('ALL');
                        setUserActiveFilter('ALL');
                        setUserSearch('');
                      }}
                      className="h-9 px-3 rounded-lg text-xs font-bold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
                    >
                      Xóa lọc ({visibleUsers.length})
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="h-px bg-[#E2E8F0]" />

            {/* Mobile Cards (< lg) */}
            <div className="lg:hidden divide-y divide-[#F1F5F9]">
              {visibleUsers.map((u) => (
                <div key={u.userId} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#0F172A]">{u.fullName}</div>
                      <div className="text-xs text-[#64748B]">
                        {u.email} • {u.phone}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                        u.role === 'ADMIN'
                          ? 'bg-slate-900 text-white'
                          : u.role === 'LANDLORD'
                          ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                          : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {u.role} ({u.roomCount} phòng)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {u.role === 'LANDLORD' && (
                        <button
                          type="button"
                          onClick={() => handleToggleUserVerified(u.userId, u.isVerified)}
                          className={`px-2 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            u.isVerified ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {u.isVerified ? 'Đã xác thực' : 'Chưa xác thực'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={u.userId === currentUser.userId}
                        onClick={() => handleToggleUserActive(u.userId, u.isActive)}
                        className={`px-2 py-1 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 ${
                          u.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openResetPwModal(u)}
                        className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-[#334155] cursor-pointer"
                      >
                        Đổi MK
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {u.userId !== currentUser.userId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= lg, 5 compact columns) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                    <th className="py-3 px-3">Thành viên &amp; Liên hệ</th>
                    <th className="py-3 px-3">Vai trò &amp; Phòng</th>
                    <th className="py-3 px-3">Xác thực</th>
                    <th className="py-3 px-3">Trạng thái TK</th>
                    <th className="py-3 px-3 text-right">Quản lý TK &amp; MK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {visibleUsers.map((u) => (
                    <tr key={u.userId} className="hover:bg-[#F8FAFC]/80">
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#0F172A]">{u.fullName}</div>
                        <div className="text-xs text-[#64748B]">
                          {u.email} • {u.phone}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                            u.role === 'ADMIN'
                              ? 'bg-slate-900 text-white'
                              : u.role === 'LANDLORD'
                              ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {roleViLabel(u.role)}
                        </span>
                        <span className="ml-2 text-xs font-semibold text-[#475569]">
                          {u.roomCount} phòng
                        </span>
                        {u.role !== 'CUSTOMER' && (
                          <span
                            className={`ml-2 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              u.hasQuickPin ? 'bg-slate-100 text-[#334155]' : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {u.hasQuickPin ? 'PIN: Đã mã hóa' : 'Chưa đặt PIN'}
                          </span>
                        )}
                        {u.role === 'LANDLORD' && (
                          <span
                            className={`ml-2 text-xs font-bold px-2 py-0.5 rounded-full ${
                              (u.penaltyCount ?? 0) > 0
                                ? 'bg-red-50 text-[#DC2626]'
                                : 'bg-emerald-50 text-[#15803D]'
                            }`}
                          >
                            {(u.penaltyCount ?? 0) > 0 ? `Phạt ${u.penaltyCount} lần` : `✓ ${u.verifiedMatchCount ?? 0} xác nhận`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {u.role === 'LANDLORD' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleUserVerified(u.userId, u.isVerified)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                              u.isVerified
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>{u.isVerified ? 'Đã xác thực' : 'Chưa xác thực'}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#475569]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={u.userId === currentUser.userId}
                          onClick={() => handleToggleUserActive(u.userId, u.isActive)}
                          className={`h-8 px-2.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openResetPwModal(u)}
                            className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-xs font-bold text-[#334155] inline-flex items-center gap-1 cursor-pointer"
                            title="Đổi mật khẩu hoặc mã PIN"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Đổi MK</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Chỉnh sửa thông tin tài khoản"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {u.userId !== currentUser.userId && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#DC2626] hover:text-[#DC2626] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                              title="Xóa tài khoản"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </section>
          </div>
        )}

        {/* TAB 2.5: PLATFORM-WIDE ZALO INQUIRIES & APPOINTMENTS */}
        {tab === 'inquiries' && (() => {
          const allInq = data.inquiries ?? [];
          const countNew = allInq.filter((i) => i.leadStatus === 'NEW').length;
          const countScheduled = allInq.filter((i) => i.leadStatus === 'SCHEDULED').length;
          const countDeposited = allInq.filter((i) => i.leadStatus === 'DEPOSITED').length;
          const countCancelled = allInq.filter((i) => i.leadStatus === 'CANCELLED').length;
          return (
            <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-[19px] font-extrabold text-[#0F172A]">
                    Giám sát Lịch hẹn &amp; Kết nối Zalo toàn sàn ({allInq.length})
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Theo dõi tỷ lệ chuyển đổi từ lượt hỏi Zalo → Hẹn xem phòng → Nhận cọc trên toàn hệ thống
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800">Mới: {countNew}</span>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#004EC4]">Đã hẹn: {countScheduled}</span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#DCFCE7] text-[#15803D]">Đã cọc: {countDeposited}</span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-[#475569]">Hủy: {countCancelled}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { k: 'ALL', l: `Tất cả · ${allInq.length}` },
                      { k: 'NEW', l: 'Mới nhắn' },
                      { k: 'SCHEDULED', l: 'Đã hẹn' },
                      { k: 'DEPOSITED', l: 'Đã cọc' },
                      { k: 'CANCELLED', l: 'Đã hủy' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.k}
                      type="button"
                      onClick={() => setInquiryFilter(f.k)}
                      className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                        inquiryFilter === f.k
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      {f.l}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inquirySearch}
                    onChange={(e) => setInquirySearch(e.target.value)}
                    placeholder="Tìm mã phòng, chủ trọ, khách..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#0F172A] outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>
              <div className="h-px bg-[#E2E8F0]" />

              {visibleInquiries.length === 0 ? (
                <p className="text-sm text-[#475569]">Không có lượt kết nối Zalo nào phù hợp.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {visibleInquiries.map((inq) => {
                    const targetRoom = data.rooms.find((r) => r.roomId === inq.roomId);
                    return (
                      <div key={inq.inquiryId} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white font-extrabold">{inq.roomCode}</span>
                            <strong className="text-sm text-[#0F172A]">{inq.customerName || 'Khách vãng lai'}</strong>
                            {inq.customerPhone && <span className="font-semibold text-[#0068FF]">{inq.customerPhone}</span>}
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-bold ${
                                inq.leadStatus === 'DEPOSITED'
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : inq.leadStatus === 'SCHEDULED'
                                  ? 'bg-blue-50 text-[#004EC4]'
                                  : inq.leadStatus === 'CANCELLED'
                                  ? 'bg-slate-100 text-[#475569]'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {inq.leadStatus === 'DEPOSITED'
                                ? 'Đã nhận cọc'
                                : inq.leadStatus === 'SCHEDULED'
                                ? 'Đã hẹn xem'
                                : inq.leadStatus === 'CANCELLED'
                                ? 'Đã hủy'
                                : 'Mới nhắn'}
                            </span>
                          </div>
                          <div className="text-[#475569]">
                            Chủ trọ: <strong className="text-[#0F172A]">{inq.ownerName}</strong> • {inq.appointmentNote || 'Liên hệ qua web'}
                            {inq.estimatedMonthlyTotal ? ` • Dự toán ~${formatMoney(inq.estimatedMonthlyTotal)}` : ''}
                            {' • '}
                            {formatRelativeTime(inq.createdAt)}
                          </div>
                        </div>
                        {targetRoom && (
                          <button
                            type="button"
                            onClick={() => onViewRoom(targetRoom)}
                            className="h-8 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] text-[#0068FF] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem phòng</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })()}

        {/* TAB 3: REPORTS */}
        {tab === 'reports' && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <h2 className="text-lg sm:text-[19px] font-extrabold text-[#0F172A]">
              Báo cáo sai thông tin từ người thuê
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { k: 'ALL', l: `Tất cả · ${data.reports.length}` },
                    { k: 'OPEN', l: `Chờ xử lý · ${data.stats.openReports}` },
                    { k: 'RESOLVED', l: 'Đã xử lý' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.k}
                    type="button"
                    onClick={() => setReportFilter(item.k)}
                    className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                      reportFilter === item.k
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    {item.l}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Tìm mã phòng, lý do, người báo..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#0F172A] placeholder:text-[#475569] outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>
            <div className="h-px bg-[#E2E8F0]" />

            {visibleReports.length === 0 ? (
              <p className="text-sm text-[#475569]">Không có báo cáo nào phù hợp.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {visibleReports.map((rep) => {
                  const targetRoom = data.rooms.find((r) => r.roomId === rep.roomId);
                  return (
                    <div
                      key={rep.reportId}
                      className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-[#0F172A]">{rep.roomCode}</span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626]">
                            {rep.reason}
                          </span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              rep.reportStatus === 'OPEN'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-[#DCFCE7] text-[#15803D]'
                            }`}
                          >
                            {rep.reportStatus === 'OPEN' ? 'Chờ xử lý' : 'Đã xong'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#334155] max-w-[56ch]">{rep.details || rep.roomTitle}</p>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          Chủ trọ: <strong className="text-[#0F172A]">{rep.ownerName || '—'}</strong>
                          {rep.ownerPhone ? ` (${rep.ownerPhone})` : ''} • Người báo: {rep.reporterName}
                          {rep.reporterPhone ? ` (${rep.reporterPhone})` : ''} • {formatRelativeTime(rep.createdAt)}
                          {rep.resolutionType === 'VIOLATION_PENALIZED' && (
                            <span className="ml-2 font-bold text-[#DC2626]">• Đã xử phạt -15đ uy tín</span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {targetRoom && (
                          <>
                            <button
                              type="button"
                              onClick={() => onViewRoom(targetRoom)}
                              className="py-2 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] text-xs font-bold text-[#0068FF] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Xem phòng</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoom(targetRoom);
                                setRoomModalOpen(true);
                              }}
                              className="py-2 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-bold text-[#334155] cursor-pointer"
                            >
                              Sửa phòng {rep.roomCode}
                            </button>
                          </>
                        )}
                        {rep.reportStatus === 'OPEN' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleResolveReport(rep.reportId, { confirmViolation: false })}
                              className="py-2 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold cursor-pointer"
                            >
                              Tin đúng (Đóng)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolveReport(rep.reportId, { confirmViolation: true, hideRoom: true })}
                              className="py-2 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
                            >
                              Phạt sai tin (-15đ &amp; Ẩn)
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3.5: REAL-TIME VISITOR TRAFFIC & DEVICE ANALYTICS */}
        {tab === 'traffic' && (
          <div className="space-y-5">
            {/* Live Control Bar + Option C Backend Link */}
            <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                      <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                      <span>
                        Đang truy cập web: {analytics?.summary.onlineDevices ?? 0} thiết bị (
                        {analytics?.summary.activeViewingNow ?? 0} đang xem · {analytics?.summary.idleHangingNow ?? 0} đang treo tab)
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                        connInfo.mode === 'live'
                          ? 'bg-[#F0FDFA] text-[#0F766E]'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      <Server className="w-3.5 h-3.5" />
                      <span>
                        {connInfo.mode === 'live'
                          ? 'Kết nối SQL Server trực tiếp'
                          : 'Chế độ tĩnh trình duyệt (chưa gắn Backend SQL)'}
                      </span>
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg sm:text-[19px] font-extrabold text-[#0F172A]">
                    Thống kê thiết bị &amp; lưu lượng truy cập công khai (Ẩn danh)
                  </h2>
                  <p className="text-xs text-[#475569] max-w-[50ch]">
                    Đo thiết bị người thật (Mobile, Desktop, HĐH, Trình duyệt); đã lọc bot, không lưu IP hay tài khoản.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-[#F1F5F9] p-1 gap-1">
                    {(['24h', '7d', '30d'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAnalyticsRange(r)}
                        className={`py-1.5 px-3 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                          analyticsRange === r
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {r === '24h' ? '24 giờ' : r === '7d' ? '7 ngày' : '30 ngày'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoRefreshTraffic((prev) => !prev)}
                    className={`py-2 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                      autoRefreshTraffic
                        ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                        : 'bg-white border-[#CBD5E1] text-[#475569]'
                    }`}
                  >
                    {autoRefreshTraffic ? 'Tự động cập nhật: Bật (10s)' : 'Tự động cập nhật: Tắt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadAnalytics(analyticsRange)}
                    disabled={analyticsLoading}
                    className="py-2 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                </div>
              </div>

              <div className="h-px bg-[#E2E8F0]" />

              {/* Option C Remote API Connector */}
              <form onSubmit={handleSaveApiBase} className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Địa chỉ Backend API / Cloudflare Tunnel (Phương án C nối web tĩnh về SQL Server)
                  </label>
                  <input
                    type="url"
                    value={apiBaseInput}
                    onChange={(e) => setApiBaseInput(e.target.value)}
                    placeholder="VD: https://api-nexus.trycloudflare.com (để trống nếu dùng cùng máy chủ / mặc định)"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#0F172A] outline-none focus:border-[#0F766E]"
                  />
                </div>
                <button
                  type="submit"
                  className="py-2.5 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Áp dụng nguồn SQL
                </button>
              </form>
            </section>

            {/* 4 Real-time KPI Cards */}
            {(() => {
              const s = analytics?.summary;
              const totalRangeVisits = s?.rangeVisits ?? 0;
              const mobileVisits =
                analytics?.byDevice.find((d) => d.name === 'Mobile')?.visits ?? 0;
              const mobilePct =
                totalRangeVisits > 0 ? Math.round((mobileVisits / totalRangeVisits) * 100) : 0;
              return (
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                    <div className="text-xs font-bold text-[#475569]">Thiết bị đang mở web</div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#15803D]">
                      {s?.onlineDevices ?? 0} thiết bị
                    </div>
                    <div className="mt-1 text-xs text-[#475569]">
                      {analytics?.onlineByDevice.length
                        ? analytics.onlineByDevice.map((d) => `${d.name}: ${d.count}`).join(' · ')
                        : `${s?.activeViewingNow ?? 0} đang xem · ${s?.idleHangingNow ?? 0} treo tab`}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                    <div className="text-xs font-bold text-[#475569]">Thiết bị truy cập hôm nay</div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#0F766E]">
                      {s?.todayUniqueSessions ?? 0} thiết bị
                    </div>
                    <div className="mt-1 text-xs text-[#475569]">
                      {s?.todayVisits ?? 0} lượt xem trang công khai
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                    <div className="text-xs font-bold text-[#475569]">
                      Trong kỳ ({analyticsRange === '24h' ? '24h' : analyticsRange === '7d' ? '7 ngày' : '30 ngày'})
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#0F172A]">
                      {s?.rangeUniqueSessions ?? 0} thiết bị
                    </div>
                    <div className="mt-1 text-xs text-[#475569]">
                      {s?.rangeVisits ?? 0} lượt xem ({s?.botHitsRange ?? 0} bot đã lọc)
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                    <div className="text-xs font-bold text-[#475569]">Tổng tích lũy (Người thật)</div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#0068FF]">
                      {s?.totalUniqueDevicesAllTime ?? s?.rangeUniqueSessions ?? 0} thiết bị
                    </div>
                    <div className="mt-1 text-xs text-[#475569]">
                      {s?.totalAllTimeVisits ?? 0} lượt xem · {mobilePct}% qua Mobile
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Device, OS & Browser Breakdowns */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[
                {
                  title: 'Loại thiết bị',
                  items: analytics?.byDevice ?? [],
                  barColor: 'bg-[#0F766E]',
                },
                {
                  title: 'Hệ điều hành',
                  items: analytics?.byOs ?? [],
                  barColor: 'bg-[#0068FF]',
                },
                {
                  title: 'Trình duyệt & Nền tảng',
                  items: analytics?.byBrowser ?? [],
                  barColor: 'bg-[#15803D]',
                },
              ].map((panel) => {
                const maxVal = Math.max(1, ...panel.items.map((i) => i.visits));
                const total = Math.max(1, panel.items.reduce((acc, i) => acc + i.visits, 0));
                return (
                  <div key={panel.title} className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-[#0F172A]">{panel.title}</h3>
                    {panel.items.length === 0 ? (
                      <p className="text-xs text-[#475569]">Chưa có dữ liệu truy cập trong khoảng thời gian này.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {panel.items.map((item) => {
                          const pct = Math.round((item.visits / total) * 100);
                          const widthPct = Math.max(6, Math.round((item.visits / maxVal) * 100));
                          return (
                            <div key={item.name} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                                  {item.name === 'Mobile' && <Smartphone className="w-3.5 h-3.5 text-[#0F766E]" />}
                                  {item.name === 'Tablet' && <Tablet className="w-3.5 h-3.5 text-[#0F766E]" />}
                                  {item.name === 'Desktop' && <Monitor className="w-3.5 h-3.5 text-[#0F766E]" />}
                                  <span>{item.name}</span>
                                </span>
                                <span className="text-[#475569] font-semibold">
                                  {item.uniqueSessions} thiết bị · {item.visits} lượt ({pct}%)
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                                <div className={`h-full rounded-full ${panel.barColor}`} style={{ width: `${widthPct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            {/* Hourly Trend + Top Pages Viewed */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Lưu lượng theo giờ (24h qua)</h3>
                  <span className="text-xs text-[#475569]">Số lượt xem theo khung giờ</span>
                </div>
                {!analytics || analytics.hourlyTrend.length === 0 ? (
                  <p className="text-xs text-[#475569] py-6">Chưa ghi nhận lượt truy cập trong 24 giờ qua.</p>
                ) : (
                  <div className="flex items-end gap-2 h-40 pt-4 overflow-x-auto pb-1">
                    {(() => {
                      const maxH = Math.max(1, ...analytics.hourlyTrend.map((h) => h.visits));
                      return analytics.hourlyTrend.map((h, idx) => {
                        const barHeight = Math.max(12, Math.round((h.visits / maxH) * 100));
                        return (
                          <div key={`${h.hourLabel}-${idx}`} className="flex-1 min-w-[34px] flex flex-col items-center justify-end h-full gap-1">
                            <span className="text-xs font-bold text-[#0F766E]">{h.visits}</span>
                            <div className="w-full max-w-[28px] bg-[#0F766E] rounded-t-md" style={{ height: `${barHeight}%` }} />
                            <span className="text-xs text-[#475569] whitespace-nowrap">{h.hourLabel}</span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#0F172A]">Trang &amp; Phòng được xem nhiều nhất</h3>
                {!analytics || analytics.topPages.length === 0 ? (
                  <p className="text-xs text-[#475569]">Chưa có dữ liệu trang được xem.</p>
                ) : (
                  <div className="space-y-2">
                    {analytics.topPages.map((pg, idx) => (
                      <div
                        key={`${pg.pageName}-${pg.roomCode}-${idx}`}
                        className="px-3 py-2 rounded-lg bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="font-bold text-[#0F172A] truncate">
                          {pageDisplayName(pg.pageName, pg.roomCode)}
                        </div>
                        <div className="text-[#475569] shrink-0">
                          <strong className="text-[#0F766E]">{pg.visits}</strong> lượt · {pg.uniqueSessions} phiên
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

          </div>
        )}

        {/* TAB 4: STOREFRONT CONTROL, LANDMARK ANALYTICS, WARD/LANDMARK CRUD & AUDIT LOGS */}
        {tab === 'logs' && (
          <div className="space-y-6">
            {/* Live Storefront Controls affecting Customer LandingPage */}
            <section className="bg-white rounded-xl border border-[#E2E8F0] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <h2 className="text-lg sm:text-[19px] font-extrabold text-[#0F172A]">
                    Điều khiển Trang chủ Khách hàng (Live Storefront)
                  </h2>
                  <p className="text-xs text-[#475569] max-w-[50ch]">
                    Đổi phòng ghim Hero, thông báo &amp; SĐT Zalo áp dụng ngay sang giao diện Khách.
                  </p>
                </div>
              </div>
              <div className="h-px bg-[#E2E8F0] mb-4" />
              <form onSubmit={handleSaveSiteConfig} className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Phòng ghim Nổi bật (Hero Spotlight)
                  </label>
                  <select
                    value={siteSpotlightCode}
                    onChange={(e) => setSiteSpotlightCode(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
                  >
                    {siteSpotlightCode &&
                      !data.rooms.some(
                        (r) =>
                          r.roomCode === siteSpotlightCode &&
                          r.approvalStatus === 'APPROVED' &&
                          r.status === 'AVAILABLE'
                      ) && (
                        <option value={siteSpotlightCode}>
                          {siteSpotlightCode} · (Phòng đang khóa/ẩn — nên chọn phòng trống khác)
                        </option>
                      )}
                    {data.rooms
                      .filter((r) => r.approvalStatus === 'APPROVED' && r.status === 'AVAILABLE')
                      .map((r) => (
                        <option key={r.roomId} value={r.roomCode}>
                          {r.roomCode} · {r.landmarkShortName} ({formatPriceVnd(r.monthlyPrice)})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    SĐT Zalo Điều phối mặc định
                  </label>
                  <input
                    type="tel"
                    value={siteDefaultZalo}
                    onChange={(e) => setSiteDefaultZalo(e.target.value)}
                    placeholder="Nhập SĐT thật để hiện trên menu"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-semibold text-[#0F172A] placeholder:text-[#475569]"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Tên Điều phối mặc định
                  </label>
                  <input
                    type="text"
                    value={siteDefaultContact}
                    onChange={(e) => setSiteDefaultContact(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div className="md:col-span-9">
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Thông báo / Cam kết hiển thị trên đầu Trang chủ Khách
                  </label>
                  <input
                    type="text"
                    value={siteHeroNotice}
                    onChange={(e) => setSiteHeroNotice(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div className="md:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="w-full h-10 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
                  >
                    {savingSettings ? 'Đang lưu...' : 'Lưu ra Trang chủ'}
                  </button>
                </div>
              </form>
            </section>

            <section className="bg-white rounded-xl border border-[#E2E8F0] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Hiệu quả phòng trọ &amp; Quản lý Điểm mốc / Khu vực
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWardId(null);
                        setWardName('');
                        setWardDistrict('');
                        setWardFeatured(true);
                        setWardModalOpen(true);
                      }}
                      className="h-9 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-bold text-[#334155] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>Thêm Khu vực/Phường ({wards.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLandmarkId(null);
                        setLmName('');
                        setLmShortName('');
                        setLmSubtitle('');
                        setLmCategory('INDUSTRIAL_ZONE');
                        setLmWardId(wards[0]?.wardId ?? 1);
                        setLandmarkModalOpen(true);
                      }}
                      className="h-9 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm Điểm mốc Trường/KCN ({landmarks.length})</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {(data.landmarkStats ?? []).map((ls) => {
                    const lmObj = landmarks.find((l) => l.landmarkId === ls.landmarkId);
                    const availPct =
                      ls.totalRooms > 0 ? Math.round((ls.availableRooms / ls.totalRooms) * 100) : 0;
                    return (
                      <div key={ls.landmarkId} className="p-4 rounded-xl bg-[#F8FAFC] space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-extrabold text-[#0F172A] line-clamp-1">
                            {ls.shortName}
                          </div>
                          {lmObj && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLandmarkId(lmObj.landmarkId);
                                  setLmName(lmObj.name);
                                  setLmShortName(lmObj.shortName);
                                  setLmSubtitle(lmObj.subtitle);
                                  setLmCategory(lmObj.category);
                                  setLmWardId(lmObj.wardId);
                                  setLandmarkModalOpen(true);
                                }}
                                title="Sửa điểm mốc"
                                aria-label={`Sửa ${lmObj.shortName}`}
                                className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#0F766E] text-[#334155] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLandmark(lmObj)}
                                title="Xóa điểm mốc"
                                aria-label={`Xóa ${lmObj.shortName}`}
                                className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#DC2626] text-[#334155] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="text-[#15803D] font-bold">{ls.availableRooms} trống</span>
                          <span className="text-[#475569]">/ {ls.totalRooms} phòng</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-[#15803D] rounded-full"
                            style={{ width: `${availPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs text-[#475569] pt-1">
                          <span>{ls.totalViews} lượt xem</span>
                          <span className="font-bold text-[#0068FF]">{ls.totalInquiries} Zalo</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Wards CRUD list */}
                <div className="h-px bg-[#E2E8F0] my-5" />
                <div>
                  <div className="text-xs font-extrabold text-[#334155] mb-2.5">
                    Danh sách Khu vực / Phường đang bật trên bộ lọc ({wards.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {wards.map((w) => (
                      <div
                        key={w.wardId}
                        className="p-3 rounded-xl bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] truncate">{w.name}</div>
                          <div className="text-xs text-[#475569] truncate">
                            {w.district} • {w.isFilterFeatured ? 'Ưu tiên lọc' : 'Ẩn khỏi chip nhanh'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWardId(w.wardId);
                              setWardName(w.name);
                              setWardDistrict(w.district);
                              setWardFeatured(w.isFilterFeatured);
                              setWardModalOpen(true);
                            }}
                            title="Sửa khu vực"
                            aria-label={`Sửa ${w.name}`}
                            className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#0F766E] text-[#334155] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWard(w)}
                            title="Xóa khu vực"
                            aria-label={`Xóa ${w.name}`}
                            className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#DC2626] text-[#334155] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Amenities CRUD list */}
                <div className="h-px bg-[#E2E8F0] my-5" />
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="text-xs font-extrabold text-[#334155]">
                      Danh mục Tiện ích phòng trọ ({amenities.length})
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAmenityId(null);
                        setAmCode('');
                        setAmLabel('');
                        setAmIcon('Sparkles');
                        setAmFilterable(true);
                        setAmenityModalOpen(true);
                      }}
                      className="h-8 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-bold text-[#334155] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>Thêm Tiện ích</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {amenities.map((am) => (
                      <div
                        key={am.amenityId}
                        className="p-3 rounded-xl bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] truncate">{am.label}</div>
                          <div className="text-xs text-[#475569] truncate">
                            {am.code} • {am.isFilterable ? 'Hiện trên bộ lọc' : 'Chỉ hiện chi tiết'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAmenityId(am.amenityId);
                              setAmCode(am.code);
                              setAmLabel(am.label);
                              setAmIcon(am.iconName);
                              setAmFilterable(am.isFilterable);
                              setAmenityModalOpen(true);
                            }}
                            title="Sửa tiện ích"
                            className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#0F766E] text-[#334155] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAmenity(am)}
                            title="Xóa tiện ích"
                            className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#DC2626] text-[#334155] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
            </section>

            <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 divide-y divide-[#F1F5F9]">
              <div className="pb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#0F766E]" />
                  <h2 className="text-lg sm:text-[19px] font-extrabold text-[#0F172A]">
                    Nhật ký cập nhật trạng thái gần nhất · {visibleLogs.length}
                  </h2>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Lọc nhật ký theo mã phòng, tên..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#0F172A] placeholder:text-[#475569] outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>
              {visibleLogs.map((log) => (
                <div
                  key={log.logId}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-[#0F766E]" />
                    <span className="font-extrabold text-[#0F172A]">{log.roomCode}</span>
                    <span className="text-[#475569]">{log.note}</span>
                    <span className="text-xs text-[#64748B]">
                      {log.oldStatus} → {log.newStatus}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Bởi <strong>{log.actorName}</strong> • {formatRelativeTime(log.changedAt)}
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>
      </div>

      {/* Modal: Create / Edit Room by Admin */}
      {roomModalOpen && (() => {
        const sortedOwners = [
          ...data.users.filter((u) => u.role === 'LANDLORD'),
          ...data.users.filter((u) => u.role === 'ADMIN'),
        ];
        const defaultOwner = sortedOwners[0];
        return (
          <LandlordRoomModal
            editingRoom={editingRoom}
            wards={wards}
            landmarks={landmarks}
            amenities={amenities}
            defaultZaloPhone={defaultOwner?.zaloPhone ?? defaultOwner?.phone ?? currentUser.phone}
            defaultContactName={defaultOwner?.fullName ?? currentUser.fullName}
            suggestedRoomCode={`#P${Math.max(
              138,
              ...data.rooms
                .map((r) => Number(r.roomCode.replace(/\D/g, '')) || 0)
                .filter((n) => n < 900)
            ) + 1}`}
            ownerOptions={sortedOwners}
            onClose={() => setRoomModalOpen(false)}
            onSave={handleSaveRoom}
          />
        );
      })()}

      {/* Modal: Thêm Khu vực / Phường mới */}
      {wardModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-white flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {editingWardId ? 'Cập nhật Khu vực / Phường' : 'Thêm Khu vực / Phường mới'}
              </h3>
              <button
                type="button"
                onClick={() => setWardModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-5 h-px bg-[#E2E8F0]" />
            <form onSubmit={handleCreateWardSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Tên Phường / Xã / Thị trấn *</label>
                <input
                  type="text"
                  required
                  value={wardName}
                  onChange={(e) => setWardName(e.target.value)}
                  placeholder="VD: P. Hóa An"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Thành phố / Huyện *</label>
                <input
                  type="text"
                  required
                  value={wardDistrict}
                  onChange={(e) => setWardDistrict(e.target.value)}
                  placeholder="VD: TP. Biên Hòa"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={wardFeatured}
                  onChange={(e) => setWardFeatured(e.target.checked)}
                  className="accent-[#0F766E]"
                />
                <span>Hiển thị ưu tiên ở bộ lọc trang Tìm phòng</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWardModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                >
                  {editingWardId ? 'Lưu cập nhật' : 'Thêm khu vực'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Thêm Điểm mốc Trường ĐH / KCN mới */}
      {landmarkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-white flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {editingLandmarkId ? 'Cập nhật Điểm mốc Trường / KCN' : 'Thêm Điểm mốc Trường / KCN'}
              </h3>
              <button
                type="button"
                onClick={() => setLandmarkModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-5 h-px bg-[#E2E8F0]" />
            <form onSubmit={handleCreateLandmarkSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Tên đầy đủ điểm mốc *</label>
                <input
                  type="text"
                  required
                  value={lmName}
                  onChange={(e) => setLmName(e.target.value)}
                  placeholder="VD: KCN Loteco – Long Bình"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Tên ngắn *</label>
                  <input
                    type="text"
                    required
                    value={lmShortName}
                    onChange={(e) => setLmShortName(e.target.value)}
                    placeholder="VD: KCN Loteco"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Phân loại</label>
                  <select
                    value={lmCategory}
                    onChange={(e) => setLmCategory(e.target.value as 'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA')}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm"
                  >
                    <option value="INDUSTRIAL_ZONE">Khu công nghiệp</option>
                    <option value="UNIVERSITY">Trường ĐH / CĐ</option>
                    <option value="AREA">Khu vực dân cư</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Thuộc khu vực / phường</label>
                <select
                  value={lmWardId}
                  onChange={(e) => setLmWardId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm"
                >
                  {wards.map((w) => (
                    <option key={w.wardId} value={w.wardId}>
                      {w.name} ({w.district})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Mô tả ngắn hiển thị trang chủ</label>
                <input
                  type="text"
                  value={lmSubtitle}
                  onChange={(e) => setLmSubtitle(e.target.value)}
                  placeholder="VD: P. Long Bình • Bán kính dưới 2km"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLandmarkModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                >
                  {editingLandmarkId ? 'Lưu cập nhật' : 'Thêm điểm mốc'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit User */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-white flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {editingUser ? `Cập nhật tài khoản: ${editingUser.fullName}` : 'Tạo tài khoản mới'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-6 h-px bg-[#E2E8F0]" />

            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              {userFormError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
                  {userFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Họ và tên</label>
                  <input
                    type="text"
                    required
                    value={userForm.fullName}
                    onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Vai trò</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm bg-white"
                  >
                    <option value="CUSTOMER">Khách thuê</option>
                    <option value="LANDLORD">Chủ nhà trọ</option>
                    <option value="ADMIN">Quản trị viên</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    required
                    value={userForm.phone}
                    onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Số Zalo liên hệ</label>
                  <input
                    type="tel"
                    value={userForm.zaloPhone}
                    onChange={(e) => setUserForm({ ...userForm, zaloPhone: e.target.value })}
                    placeholder="Mặc định giống SĐT"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>

                {!editingUser ? (
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">
                      Mật khẩu khởi tạo
                    </label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                    />
                  </div>
                ) : userForm.role !== 'CUSTOMER' ? (
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">Mã PIN 4 số</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={userForm.quickPin}
                      onChange={(e) =>
                        setUserForm({ ...userForm, quickPin: e.target.value.replace(/\D/g, '') })
                      }
                      placeholder="Bỏ trống để giữ nguyên"
                      className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-bold"
                    />
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-semibold text-[#334155]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={userForm.isVerified}
                    onChange={(e) => setUserForm({ ...userForm, isVerified: e.target.checked })}
                    className="accent-[#0F766E]"
                  />
                  <span>Đã xác thực uy tín</span>
                </label>

                {editingUser && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.isActive}
                      onChange={(e) => setUserForm({ ...userForm, isActive: e.target.checked })}
                      className="accent-[#0F766E]"
                    />
                    <span>Cho phép đăng nhập</span>
                  </label>
                )}
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="h-10 px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
                >
                  {savingUser ? 'Đang lưu...' : editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reset Password & Quick PIN */}
      {pwModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 bg-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Đặt lại mật khẩu &amp; PIN
                </h3>
                <p className="text-xs text-[#475569]">
                  {pwModalUser.fullName} · {pwModalUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwModalUser(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-6 h-px bg-[#E2E8F0]" />

            <form onSubmit={handleResetPasswordSubmit} className="p-6 space-y-4">
              {pwError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
                  {pwError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Mật khẩu mới · tối thiểu 6 ký tự
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới"
                    className="w-full h-10 pl-3 pr-10 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {pwModalUser.role !== 'CUSTOMER' && (
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Mã PIN 4 số mới
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={newQuickPin}
                    onChange={(e) => setNewQuickPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="VD: 2026"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwModalUser(null)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingPw}
                  className="h-10 px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
                >
                  {savingPw ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Thêm / Sửa Tiện ích */}
      {amenityModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-white flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {editingAmenityId ? 'Cập nhật Tiện ích phòng trọ' : 'Thêm Tiện ích mới'}
              </h3>
              <button
                type="button"
                onClick={() => setAmenityModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-5 h-px bg-[#E2E8F0]" />
            <form onSubmit={handleSaveAmenitySubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Mã tiện ích (IN HOA) *</label>
                <input
                  type="text"
                  required
                  value={amCode}
                  onChange={(e) => setAmCode(e.target.value.toUpperCase())}
                  placeholder="VD: AIR_CONDITIONER"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-bold uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Tên hiển thị *</label>
                <input
                  type="text"
                  required
                  value={amLabel}
                  onChange={(e) => setAmLabel(e.target.value)}
                  placeholder="VD: Có máy lạnh"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Tên icon Lucide</label>
                <input
                  type="text"
                  value={amIcon}
                  onChange={(e) => setAmIcon(e.target.value)}
                  placeholder="VD: Snowflake, Sun, Flame, Sparkles..."
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={amFilterable}
                  onChange={(e) => setAmFilterable(e.target.checked)}
                  className="accent-[#0F766E]"
                />
                <span>Hiển thị ở bộ lọc trang Tìm phòng</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAmenityModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                >
                  {editingAmenityId ? 'Lưu cập nhật' : 'Thêm tiện ích'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordModalOpen && (
        <ChangePasswordModal
          onClose={() => setPasswordModalOpen(false)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
}
