import {
  ArrowLeft,
  Building2,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  CopyPlus,
  Droplets,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  checkoutRoomTenant,
  createLandlordInquiry,
  createLandlordRoom,
  createRoomBill,
  deleteLandlordRoom,
  fetchLandlordRooms,
  toggleBillPaid,
  toggleLandlordRoomStatus,
  updateInquiryLead,
  updateLandlordRoom,
  updateProfile,
  upsertRoomTenant,
  verifyQuickPin,
} from '../../api';
import { NexusLogo } from '../../components/Icons';
import type {
  Amenity,
  ApprovalStatus,
  AuthUser,
  Landmark,
  LandlordInquiry,
  LandlordOpenReportItem,
  LandlordTrustStats,
  LeadStatus,
  MonthlyBill,
  Room,
  RoomStatus,
  RoomSummaryStats,
  RoomTenant,
  UpsertRoomPayload,
  Ward,
} from '../../types';
import { formatDistance, formatMoney, formatPriceVnd, formatRelativeTime, isValidVnPhone } from '../../utils/format';
import { LandlordRoomModal } from './LandlordRoomModal';

interface LandlordDashboardPageProps {
  currentUser: AuthUser;
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  onDataChanged: () => Promise<void>;
  onUserUpdated?: (user: AuthUser) => void;
  onNavigateHome: () => void;
  onNavigateDirectory?: () => void;
  onViewRoom: (room: Room) => void;
  onLogout?: () => void;
}

type SidebarSection = 'rooms' | 'billing' | 'zalo' | 'inquiries';
const EASY_MODE_KEY = 'nexus_landlord_easy_mode';

export function LandlordDashboardPage({
  currentUser,
  wards,
  landmarks,
  amenities,
  onDataChanged,
  onUserUpdated,
  onNavigateHome,
  onNavigateDirectory,
  onViewRoom,
  onLogout,
}: LandlordDashboardPageProps) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [summary, setSummary] = useState<RoomSummaryStats>({
    totalRooms: 0,
    availableRooms: 0,
    bookedRooms: 0,
  });
  const [inquiries, setInquiries] = useState<LandlordInquiry[]>([]);
  const [tenants, setTenants] = useState<RoomTenant[]>([]);
  const [recentBills, setRecentBills] = useState<MonthlyBill[]>([]);
  const [openReports, setOpenReports] = useState<LandlordOpenReportItem[]>([]);
  const [rejectionNotes, setRejectionNotes] = useState<Record<number, string>>({});
  const [serverSuggestedCode, setServerSuggestedCode] = useState<string | null>(null);
  const [trustStats, setTrustStats] = useState<LandlordTrustStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [easyMode, setEasyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(EASY_MODE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleEasyMode = () => {
    setEasyMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(EASY_MODE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Tenant Lease Modal State
  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [tenantRoomId, setTenantRoomId] = useState<number>(0);
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantDeposit, setTenantDeposit] = useState(0);
  const [tenantElecStart, setTenantElecStart] = useState(0);
  const [tenantWaterStart, setTenantWaterStart] = useState(0);
  const [savingTenant, setSavingTenant] = useState(false);

  // Monthly Billing Calculator Modal State
  const [billModalRoom, setBillModalRoom] = useState<Room | null>(null);
  const [billMonth, setBillMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [billOldElec, setBillOldElec] = useState(0);
  const [billNewElec, setBillNewElec] = useState(0);
  const [billOldWater, setBillOldWater] = useState(0);
  const [billNewWater, setBillNewWater] = useState(0);
  const [billExtraFee, setBillExtraFee] = useState(0);
  const [billIsPaid, setBillIsPaid] = useState(false);
  const [billNote, setBillNote] = useState('');
  const [savingBill, setSavingBill] = useState(false);

  const [navSection, setNavSection] = useState<SidebarSection>('rooms');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusTab, setStatusTab] = useState<'ALL' | RoomStatus>('ALL');
  const [approvalTab, setApprovalTab] = useState<'ALL' | ApprovalStatus>('ALL');
  const [wardFilter, setWardFilter] = useState<number | 'ALL'>('ALL');
  const [landmarkFilter, setLandmarkFilter] = useState<number | 'ALL'>('ALL');
  const [roomSort, setRoomSort] = useState<'updated_desc' | 'price_asc' | 'price_desc' | 'inquiries_desc'>('updated_desc');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [leadSearch, setLeadSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState<'ALL' | LeadStatus>('ALL');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [bulkConfirming, setBulkConfirming] = useState(false);
  const [inlinePriceRoomId, setInlinePriceRoomId] = useState<number | null>(null);
  const [inlinePriceInput, setInlinePriceInput] = useState<string>('');
  const [billStatusFilter, setBillStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL');
  const [toast, setToast] = useState<{ msg: string; undoRoom?: Room } | null>(null);

  // Settings (Zalo & Quick PIN) state
  const [profileName, setProfileName] = useState(currentUser.fullName);
  const [profileZalo, setProfileZalo] = useState(currentUser.zaloPhone || currentUser.phone);
  const [profilePin, setProfilePin] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [creatingLead, setCreatingLead] = useState(false);

  // Add walk-in lead / appointment modal
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [leadRoomId, setLeadRoomId] = useState<number>(0);
  const [leadCustomerName, setLeadCustomerName] = useState('');
  const [leadCustomerPhone, setLeadCustomerPhone] = useState('');
  const [leadNote, setLeadNote] = useState('');
  const [leadInitialStatus, setLeadInitialStatus] = useState<LeadStatus>('SCHEDULED');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  // Optional Quick PIN Lock for phone-in-hand safety
  const [pinLocked, setPinLocked] = useState(false);
  const [pinDigits, setPinDigits] = useState(['', '', '', '']);
  const [pinError, setPinError] = useState<string | null>(null);
  const pinInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Room CRUD Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);

  const showToast = (msg: string, undoRoom?: Room) => {
    setToast({ msg, undoRoom });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  };

  const loadMyRooms = async () => {
    setLoading(true);
    try {
      const res = await fetchLandlordRooms();
      setRooms(res.items);
      setSummary(res.summary);
      setInquiries(res.recentInquiries);
      setTenants(res.tenants ?? []);
      setRecentBills(res.recentBills ?? []);
      setOpenReports(res.openReports ?? []);
      setRejectionNotes(res.rejectionNotes ?? {});
      setServerSuggestedCode(res.nextSuggestedRoomCode ?? null);
      setTrustStats(res.trustStats ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyRooms();
  }, [currentUser.userId]);

  useEffect(() => {
    setProfileName(currentUser.fullName);
    setProfileZalo(currentUser.zaloPhone || currentUser.phone);
  }, [currentUser]);

  const activeRegionLabel = useMemo(() => {
    const wardNames = Array.from(new Set(rooms.map((r) => r.wardName).filter(Boolean)));
    if (wardNames.length === 0) return 'Biên Hòa – Vĩnh Cửu (Đồng Nai)';
    if (wardNames.length <= 2) return `${wardNames.join(', ')} (Đồng Nai)`;
    return `${wardNames.slice(0, 2).join(', ')} +${wardNames.length - 2} KV`;
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const list = rooms.filter((r) => {
      if (statusTab !== 'ALL' && r.status !== statusTab) return false;
      if (approvalTab !== 'ALL' && r.approvalStatus !== approvalTab) return false;
      if (wardFilter !== 'ALL' && r.wardId !== wardFilter) return false;
      if (landmarkFilter !== 'ALL' && r.primaryLandmarkId !== landmarkFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          r.roomCode.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          (r.address || '').toLowerCase().includes(q) ||
          r.wardName.toLowerCase().includes(q) ||
          r.landmarkShortName.toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (roomSort === 'price_asc') return [...list].sort((a, b) => a.monthlyPrice - b.monthlyPrice);
    if (roomSort === 'price_desc') return [...list].sort((a, b) => b.monthlyPrice - a.monthlyPrice);
    if (roomSort === 'inquiries_desc') return [...list].sort((a, b) => b.inquiryCount - a.inquiryCount);
    return list;
  }, [rooms, statusTab, approvalTab, wardFilter, landmarkFilter, searchTerm, roomSort]);

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((i) => {
      if (leadStatusFilter !== 'ALL' && i.leadStatus !== leadStatusFilter) return false;
      if (leadSearch.trim()) {
        const q = leadSearch.trim().toLowerCase();
        return (
          i.roomCode.toLowerCase().includes(q) ||
          (i.customerName || '').toLowerCase().includes(q) ||
          (i.customerPhone || '').toLowerCase().includes(q) ||
          (i.appointmentNote || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inquiries, leadStatusFilter, leadSearch]);

  const suggestedRoomCode = useMemo(() => {
    if (serverSuggestedCode) return serverSuggestedCode;
    const maxCodeNum = rooms.reduce((max, r) => {
      const n = Number(r.roomCode.replace(/\D/g, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 137);
    return `#P${Math.max(138, maxCodeNum + 1)}`;
  }, [rooms, serverSuggestedCode]);

  const newLeadsCount = inquiries.filter((i) => i.leadStatus === 'NEW' || i.leadStatus === 'SCHEDULED').length;

  const handleExportCsv = () => {
    const exportList = filteredRooms.length > 0 ? filteredRooms : rooms;
    if (exportList.length === 0) {
      showToast('Chưa có dữ liệu phòng để xuất báo cáo Excel');
      return;
    }
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Mã phòng',
      'Tên phòng',
      'Địa chỉ chi tiết',
      'Phường/Xã',
      'Điểm mốc gần nhất',
      'Khoảng cách (m)',
      'Diện tích (m2)',
      'Giá thuê cơ sở (VNĐ)',
      'Giá điện (đ/kWh)',
      'Giá nước',
      'Trạng thái',
      'Kiểm duyệt',
      'Lượt hỏi Zalo',
      'Cập nhật',
    ];
    const rowsCsv = exportList.map((r) => [
      r.roomCode,
      r.title,
      r.address || r.wardName,
      r.wardName,
      r.landmarkShortName,
      r.distanceMeters,
      r.areaSqm,
      r.monthlyPrice,
      r.electricityPrice,
      `${r.waterPrice} (${r.waterBillingType === 'PER_PERSON' ? 'đ/người' : 'đ/m3'})`,
      r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc',
      r.approvalStatus === 'APPROVED' ? 'Đã duyệt' : r.approvalStatus === 'PENDING' ? 'Chờ duyệt' : 'Từ chối',
      r.inquiryCount,
      r.updatedAt,
    ]);
    const csvContent =
      '\uFEFF' + [headers, ...rowsCsv].map((row) => row.map(escapeCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_cao_phong_tro_Nexus_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Đã xuất file Excel (.csv) cho ${exportList.length} phòng!`);
  };

  const handleToggleStatus = async (room: Room, skipUndo = false) => {
    const nextStatus: RoomStatus = room.status === 'AVAILABLE' ? 'BOOKED' : 'AVAILABLE';
    if (nextStatus === 'AVAILABLE') {
      const activeTenant = tenants.find((t) => t.roomId === room.roomId);
      if (
        activeTenant &&
        !window.confirm(
          `Phòng ${room.roomCode} hiện đang có khách thuê "${activeTenant.tenantName}" trong Sổ khách ở.\nBạn vẫn muốn mở phòng thành Còn trống trên trang tìm kiếm?`
        )
      ) {
        return;
      }
    }
    setTogglingId(room.roomId);
    try {
      const res = await toggleLandlordRoomStatus(room.roomId, nextStatus);
      setRooms((prev) => prev.map((r) => (r.roomId === room.roomId ? res.room : r)));
      setSummary(res.summary);
      await onDataChanged();
      showToast(
        nextStatus === 'AVAILABLE'
          ? `Đã chuyển ${room.roomCode} sang Còn trống`
          : `Đã chuyển ${room.roomCode} sang Đã nhận cọc`,
        skipUndo ? undefined : room
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDuplicateRoom = (room: Room) => {
    const cloned: Room = {
      ...room,
      roomId: 0,
      roomCode: suggestedRoomCode,
      title: `${room.title} (Phòng mới)`,
      status: 'AVAILABLE',
    };
    setEditingRoom(cloned);
    setModalOpen(true);
  };

  const handleSaveRoom = async (payload: UpsertRoomPayload, editingRoomId?: number) => {
    if (editingRoomId && editingRoomId > 0) {
      await updateLandlordRoom(editingRoomId, payload);
      showToast(`Đã lưu cập nhật phòng ${payload.roomCode}`);
    } else {
      await createLandlordRoom(payload);
      showToast(`Đã thêm phòng mới ${payload.roomCode}`);
    }
    await Promise.all([loadMyRooms(), onDataChanged()]);
  };

  const handleDeleteRoom = async (room: Room) => {
    if (!window.confirm(`Xác nhận xóa phòng ${room.roomCode} khỏi cụm trọ của bạn?`)) return;
    try {
      await deleteLandlordRoom(room.roomId);
      await Promise.all([loadMyRooms(), onDataChanged()]);
      showToast(`Đã xóa phòng ${room.roomCode}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa phòng');
    }
  };

  const handleRefreshVerifiedTime = async (room: Room) => {
    setTogglingId(room.roomId);
    try {
      const res = await toggleLandlordRoomStatus(
        room.roomId,
        room.status,
        'Chủ trọ xác nhận lại trạng thái phòng hôm nay'
      );
      setRooms((prev) => prev.map((r) => (r.roomId === room.roomId ? res.room : r)));
      setSummary(res.summary);
      await onDataChanged();
      showToast(`Đã làm mới thời gian xác thực cho ${room.roomCode}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể làm mới trạng thái');
    } finally {
      setTogglingId(null);
    }
  };

  const handleUpdateLead = async (inq: LandlordInquiry, nextStatus: LeadStatus, customNote?: string) => {
    if (
      nextStatus === 'DEPOSITED' &&
      !window.confirm(`Xác nhận khách "${inq.customerName || 'Khách'}" đã đặt cọc và tự động khóa phòng ${inq.roomCode}?`)
    ) {
      return;
    }
    if (
      nextStatus === 'CANCELLED' &&
      !window.confirm(`Xác nhận hủy lịch hẹn xem phòng ${inq.roomCode} của "${inq.customerName || 'Khách'}"?`)
    ) {
      return;
    }
    try {
      const res = await updateInquiryLead(inq.inquiryId, nextStatus, customNote);
      await Promise.all([loadMyRooms(), onDataChanged()]);
      setEditingNoteId(null);
      if (res.autoBooked) {
        showToast(`Đã xác nhận cọc! Phòng ${res.roomCode} tự động chuyển sang Đã nhận cọc.`);
      } else {
        showToast(`Đã cập nhật lịch hẹn phòng ${inq.roomCode}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật lịch hẹn');
    }
  };

  const handleCreateLeadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (creatingLead) return;
    const targetRoomId = leadRoomId || rooms[0]?.roomId;
    if (!targetRoomId || !leadCustomerName.trim()) return;
    if (leadCustomerPhone.trim() && !isValidVnPhone(leadCustomerPhone.trim())) {
      showToast('SĐT khách hàng phải gồm đúng 10 chữ số bắt đầu bằng số 0');
      return;
    }
    setCreatingLead(true);
    try {
      const res = await createLandlordInquiry({
        roomId: targetRoomId,
        customerName: leadCustomerName.trim(),
        customerPhone: leadCustomerPhone.trim() || undefined,
        appointmentNote: leadNote.trim() || undefined,
        leadStatus: leadInitialStatus,
      });
      setLeadModalOpen(false);
      setLeadCustomerName('');
      setLeadCustomerPhone('');
      setLeadNote('');
      await Promise.all([loadMyRooms(), onDataChanged()]);
      showToast(
        res.autoBooked
          ? `Đã thêm khách cọc & tự khóa phòng ${res.roomCode}!`
          : `Đã lưu lịch hẹn xem phòng ${res.roomCode}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu lịch hẹn');
    } finally {
      setCreatingLead(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidVnPhone(profileZalo)) {
      showToast('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0');
      return;
    }
    if (profilePin.trim() && !/^\d{4}$/.test(profilePin.trim())) {
      showToast('Mã PIN nhanh phải gồm đúng 4 chữ số');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateProfile({
        fullName: profileName,
        zaloPhone: profileZalo,
        quickPin: profilePin.trim() || undefined,
      });
      onUserUpdated?.(res.user);
      await Promise.all([loadMyRooms(), onDataChanged()]);
      setProfilePin('');
      showToast('Đã cập nhật SĐT Zalo & đồng bộ sang toàn bộ phòng của bạn');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật cài đặt');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUnlockPin = async (e: FormEvent) => {
    e.preventDefault();
    setPinError(null);
    try {
      await verifyQuickPin(pinDigits.join(''));
      setPinLocked(false);
      setPinDigits(['', '', '', '']);
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Mã PIN không đúng');
    }
  };

  const openTenantModal = (room: Room, existing?: RoomTenant) => {
    setTenantRoomId(room.roomId);
    setTenantName(existing?.tenantName ?? '');
    setTenantPhone(existing?.tenantPhone ?? '');
    setTenantDeposit(existing?.depositPaid ?? room.depositAmount);
    setTenantElecStart(existing?.lastElecIndex ?? 1000);
    setTenantWaterStart(existing?.lastWaterIndex ?? 50);
    setTenantModalOpen(true);
  };

  const handleSaveTenant = async (e: FormEvent) => {
    e.preventDefault();
    if (!tenantName.trim() || !isValidVnPhone(tenantPhone)) {
      showToast('Vui lòng nhập họ tên khách và SĐT đúng 10 số bắt đầu bằng 0');
      return;
    }
    setSavingTenant(true);
    try {
      const res = await upsertRoomTenant(tenantRoomId, {
        tenantName: tenantName.trim(),
        tenantPhone: tenantPhone.trim(),
        depositPaid: tenantDeposit,
        lastElecIndex: tenantElecStart,
        lastWaterIndex: tenantWaterStart,
      });
      setTenantModalOpen(false);
      await Promise.all([loadMyRooms(), onDataChanged()]);
      showToast(
        res.autoBooked
          ? `Đã lưu khách thuê ${res.tenant.roomCode} & tự động khóa phòng trên trang tìm kiếm!`
          : `Đã cập nhật thông tin khách thuê phòng ${res.tenant.roomCode}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu khách thuê');
    } finally {
      setSavingTenant(false);
    }
  };

  const handleCheckoutTenant = async (tenant: RoomTenant) => {
    if (!window.confirm(`Xác nhận khách ${tenant.tenantName} đã trả phòng ${tenant.roomCode}? Hệ thống sẽ mở phòng lại thành Còn trống.`)) {
      return;
    }
    try {
      await checkoutRoomTenant(tenant.roomId);
      await Promise.all([loadMyRooms(), onDataChanged()]);
      showToast(`Phòng ${tenant.roomCode} đã được mở lại sang trạng thái Còn trống!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trả phòng');
    }
  };

  const openBillingModal = (room: Room) => {
    const t = tenants.find((item) => item.roomId === room.roomId);
    const oldE = t?.lastElecIndex ?? 1200;
    const oldW = room.waterBillingType === 'PER_PERSON' ? 1 : (t?.lastWaterIndex ?? 80);
    setBillModalRoom(room);
    setBillMonth(new Date().toISOString().slice(0, 7));
    setBillOldElec(oldE);
    setBillNewElec(oldE + 50);
    setBillOldWater(oldW);
    setBillNewWater(room.waterBillingType === 'PER_PERSON' ? 1 : oldW + 4);
    setBillExtraFee(0);
    setBillIsPaid(false);
    setBillNote('');
  };

  const buildZaloBillMessage = (bill: MonthlyBill, room?: Room) => {
    const lines = [
      `[THÔNG BÁO TIỀN PHÒNG ${bill.roomCode} - THÁNG ${bill.billingMonth}]`,
      `Gửi ${bill.tenantName}:`,
      `• Tiền phòng: ${formatMoney(bill.baseRent)}`,
      `• Điện (${bill.oldElec} -> ${bill.newElec} = ${Math.max(0, bill.newElec - bill.oldElec)} kWh): ${formatMoney(bill.elecAmount)}`,
      room?.waterBillingType === 'PER_PERSON'
        ? `• Nước khoán (${bill.newWater} người): ${formatMoney(bill.waterAmount)}`
        : `• Nước (${bill.oldWater} -> ${bill.newWater} = ${Math.max(0, bill.newWater - bill.oldWater)} m³): ${formatMoney(bill.waterAmount)}`,
      `• Wi-Fi + Rác + Xe: ${formatMoney(bill.fixedFees)}`,
    ];
    if (bill.extraFee > 0) lines.push(`• Phụ thu khác: ${formatMoney(bill.extraFee)}`);
    lines.push(`=> TỔNG CỘNG: ${formatMoney(bill.totalAmount)}`);
    lines.push(`Trạng thái: ${bill.isPaid ? 'Đã thanh toán đủ' : 'Vui lòng chuyển khoản / đóng tiền phòng giúp cô/chú nhé!'}`);
    return lines.join('\n');
  };

  const handleSaveBill = async (sendZalo: boolean) => {
    if (!billModalRoom) return;
    if (billNewElec < billOldElec) {
      showToast('Số điện mới không được nhỏ hơn số điện cũ!');
      return;
    }
    if (billModalRoom.waterBillingType !== 'PER_PERSON' && billNewWater < billOldWater) {
      showToast('Số nước mới không được nhỏ hơn số nước cũ!');
      return;
    }
    setSavingBill(true);
    try {
      const { bill } = await createRoomBill(billModalRoom.roomId, {
        billingMonth: billMonth,
        oldElec: billOldElec,
        newElec: billNewElec,
        oldWater: billOldWater,
        newWater: billNewWater,
        extraFee: billExtraFee,
        isPaid: billIsPaid,
        note: billNote || undefined,
      });
      const targetRoom = billModalRoom;
      setBillModalRoom(null);
      await loadMyRooms();
      const msg = buildZaloBillMessage(bill, targetRoom);
      try {
        await navigator.clipboard.writeText(msg);
      } catch {
        // ignore clipboard permission
      }
      if (sendZalo && bill.tenantPhone) {
        window.open(`https://zalo.me/${bill.tenantPhone.replace(/\D/g, '')}`, '_blank', 'noopener,noreferrer');
        showToast(`Đã lưu hóa đơn ${bill.roomCode} (${formatMoney(bill.totalAmount)}), chép tin nhắn & mở Zalo khách!`);
      } else if (sendZalo && !bill.tenantPhone) {
        showToast(`Đã chốt hóa đơn ${bill.roomCode} (${formatMoney(bill.totalAmount)}) — Phòng chưa có SĐT khách trong Sổ khách ở, đã chép tin nhắn để bạn tự dán Zalo!`);
      } else {
        showToast(`Đã chốt hóa đơn ${bill.roomCode}: ${formatMoney(bill.totalAmount)} (đã copy mẫu tin nhắn Zalo)`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu phiếu thu');
    } finally {
      setSavingBill(false);
    }
  };

  const handleToggleBillPaid = async (bill: MonthlyBill) => {
    try {
      await toggleBillPaid(bill.billId, !bill.isPaid);
      await loadMyRooms();
      showToast(!bill.isPaid ? `Đã đánh dấu ĐÃ THU tiền phòng ${bill.roomCode}` : `Đã chuyển phiếu ${bill.roomCode} sang Chờ thu`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái thu tiền');
    }
  };

  const handleSaveInlinePrice = async (room: Room) => {
    const nextPrice = Number(inlinePriceInput);
    if (!Number.isFinite(nextPrice) || nextPrice < 800000 || nextPrice > 15000000) {
      showToast('Giá thuê hợp lệ phải từ 800.000đ đến 15.000.000đ');
      return;
    }
    setTogglingId(room.roomId);
    try {
      await updateLandlordRoom(room.roomId, {
        roomCode: room.roomCode,
        title: room.title,
        address: room.address,
        wardId: room.wardId,
        primaryLandmarkId: room.primaryLandmarkId,
        distanceMeters: room.distanceMeters,
        secondaryDistanceText: room.secondaryDistanceText ?? '',
        monthlyPrice: nextPrice,
        electricityPrice: room.electricityPrice,
        waterPrice: room.waterPrice,
        waterBillingType: room.waterBillingType,
        wifiFee: room.wifiFee,
        garbageFee: room.garbageFee,
        parkingFee: room.parkingFee,
        showDetailedFees: room.showDetailedFees ?? true,
        depositAmount: room.depositAmount,
        noticeDays: room.noticeDays,
        areaSqm: room.areaSqm,
        status: room.status,
        description: room.description,
        zaloPhone: room.zaloPhone,
        contactName: room.contactName,
        amenityIds: room.amenities.map((a) => a.amenityId),
      });
      setInlinePriceRoomId(null);
      await Promise.all([loadMyRooms(), onDataChanged()]);
      showToast(`Đã cập nhật nhanh giá phòng ${room.roomCode}: ${formatMoney(nextPrice)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật giá');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmAllAvailableToday = async () => {
    const availRooms = rooms.filter((r) => r.status === 'AVAILABLE');
    if (availRooms.length === 0) {
      showToast('Hiện không có phòng trống nào cần xác nhận lại');
      return;
    }
    setBulkConfirming(true);
    try {
      await Promise.all(
        availRooms.map((r) =>
          toggleLandlordRoomStatus(r.roomId, 'AVAILABLE', 'Chủ trọ xác nhận đồng loạt phòng còn trống hôm nay')
        )
      );
      await Promise.all([loadMyRooms(), onDataChanged()]);
      showToast(`Đã xác nhận lại trạng thái Còn trống cho toàn bộ ${availRooms.length} phòng!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xác nhận đồng loạt');
    } finally {
      setBulkConfirming(false);
    }
  };

  const unpaidBillsCount = recentBills.filter((b) => !b.isPaid).length;

  const navItems: { key: SidebarSection; label: string; icon: typeof LayoutGrid; badge?: number }[] = [
    { key: 'rooms', label: 'Danh sách phòng', icon: Building2, badge: summary.totalRooms },
    { key: 'billing', label: 'Thu tiền & Khách ở', icon: Wallet, badge: unpaidBillsCount || undefined },
    { key: 'inquiries', label: 'Lịch hẹn xem phòng', icon: CalendarDays, badge: newLeadsCount || undefined },
    { key: 'zalo', label: 'Kết nối Zalo', icon: MessageSquare },
  ];

  const zaloPhoneDigits = (currentUser.zaloPhone || currentUser.phone || '').replace(/\D/g, '');

  const renderRoomsWorkspace = () => (
    <>
      {/* Filter Toolbar */}
      <section className="bg-white rounded-2xl border border-[#CBD5E1] p-5 space-y-3.5 shadow-2xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[210px] max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo mã phòng (#P101), tên, địa chỉ..."
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#0F766E] outline-none text-xs sm:text-sm"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#475569] hover:text-[#334155] cursor-pointer"
                  aria-label="Xóa từ khóa"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={wardFilter}
              onChange={(e) =>
                setWardFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              aria-label="Lọc theo khu vực"
              className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none focus:border-[#0F766E]"
            >
              <option value="ALL">Tất cả khu vực</option>
              {wards.map((w) => (
                <option key={w.wardId} value={w.wardId}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'ALL', label: `Tất cả (${summary.totalRooms})` },
                  { key: 'AVAILABLE', label: `Chỉ còn trống (${summary.availableRooms})` },
                  { key: 'BOOKED', label: `Đã nhận cọc (${summary.bookedRooms})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusTab(tab.key)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    statusTab === tab.key
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#0F766E]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowMoreFilters((p) => !p)}
              className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                showMoreFilters || approvalTab !== 'ALL' || landmarkFilter !== 'ALL' || roomSort !== 'updated_desc'
                  ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#0F766E]/40'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Lọc nâng cao</span>
            </button>

            {summary.availableRooms > 0 && (
              <button
                type="button"
                disabled={bulkConfirming}
                onClick={handleConfirmAllAvailableToday}
                className="h-9 px-3 rounded-lg bg-[#ECFDF5] border border-[#86EFAC] hover:bg-[#DCFCE7] text-[#15803D] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                title="Cập nhật lại thời gian xác thực còn trống cho toàn bộ phòng trống hôm nay"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${bulkConfirming ? 'animate-spin' : ''}`} />
                <span>{bulkConfirming ? 'Đang xác nhận...' : 'Xác nhận trống hôm nay'}</span>
              </button>
            )}
          </div>
        </div>

        {showMoreFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F1F5F9]">
            <select
              value={approvalTab}
              onChange={(e) => setApprovalTab(e.target.value as 'ALL' | ApprovalStatus)}
              className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
            >
              <option value="ALL">Mọi kiểm duyệt</option>
              <option value="APPROVED">Đã duyệt hiển thị</option>
              <option value="PENDING">Chờ Admin duyệt</option>
              <option value="REJECTED">Bị từ chối</option>
            </select>

            <select
              value={landmarkFilter}
              onChange={(e) =>
                setLandmarkFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
            >
              <option value="ALL">Tất cả điểm mốc ĐH/KCN</option>
              {landmarks.map((lm) => (
                <option key={lm.landmarkId} value={lm.landmarkId}>
                  {lm.shortName}
                </option>
              ))}
            </select>

            <select
              value={roomSort}
              onChange={(e) => setRoomSort(e.target.value as typeof roomSort)}
              className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
            >
              <option value="updated_desc">Mới cập nhật</option>
              <option value="price_asc">Giá tăng dần</option>
              <option value="price_desc">Giá giảm dần</option>
              <option value="inquiries_desc">Nhiều lượt hỏi Zalo</option>
            </select>

            {(statusTab !== 'ALL' || approvalTab !== 'ALL' || wardFilter !== 'ALL' || landmarkFilter !== 'ALL' || searchTerm) && (
              <button
                type="button"
                onClick={() => {
                  setStatusTab('ALL');
                  setApprovalTab('ALL');
                  setWardFilter('ALL');
                  setLandmarkFilter('ALL');
                  setRoomSort('updated_desc');
                  setSearchTerm('');
                }}
                className="h-9 px-3 rounded-lg text-xs font-bold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>
        )}
      </section>

      {/* Mobile & Tablet 1-Tap Card List (< lg) — Hidden when Senior Easy Mode is ON so Easy Mode cards show everywhere */}
      {!easyMode && (
      <section className="lg:hidden space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
            Đang tải danh sách phòng...
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
            Chưa có phòng nào phù hợp.
          </div>
        ) : (
          filteredRooms.map((room) => {
            const isAvail = room.status === 'AVAILABLE';
            const isBusy = togglingId === room.roomId;
            const rejNote = rejectionNotes[room.roomId];
            return (
              <div
                key={room.roomId}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3 shadow-2xs"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={room.primaryImageUrl}
                    alt=""
                    className="w-16 h-14 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-xs font-extrabold">
                          {room.roomCode}
                        </span>
                        {room.approvalStatus === 'PENDING' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                            Chờ duyệt
                          </span>
                        )}
                        {room.approvalStatus === 'REJECTED' && (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-[#DC2626] text-xs font-bold">
                            Bị ẩn / Từ chối
                          </span>
                        )}
                        {(room.openReportCount ?? 0) > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626] text-xs font-bold">
                            ⚠ {room.openReportCount} báo cáo
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#004EC4] text-xs font-bold">
                          {room.inquiryCount} hỏi Zalo
                        </span>
                      </div>
                      <span className="text-sm font-extrabold text-[#0F766E] shrink-0">
                        {formatPriceVnd(room.monthlyPrice)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#0F172A] line-clamp-1">{room.title}</p>
                    <p className="text-xs text-[#64748B] truncate">
                      {room.address || room.wardName} • {formatDistance(room.distanceMeters)}
                    </p>
                    {room.approvalStatus === 'REJECTED' && rejNote && (
                      <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                        Lý do: {rejNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleStatus(room)}
                    className={`w-full h-10 rounded-xl font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isAvail ? 'bg-[#15803D] text-white' : 'bg-[#DC2626] text-white'
                    }`}
                  >
                    <span>{isAvail ? 'Đang: Còn trống (Bấm đổi)' : 'Đang: Đã nhận cọc (Bấm mở)'}</span>
                  </button>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRefreshVerifiedTime(room)}
                      className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#15803D] flex items-center justify-center cursor-pointer"
                      title="Làm mới"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoom(room);
                        setModalOpen(true);
                      }}
                      className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0F766E] flex items-center justify-center cursor-pointer"
                      title="Sửa"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateRoom(room)}
                      className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0F766E] flex items-center justify-center cursor-pointer"
                      title="Nhân bản"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewRoom(room)}
                      className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0068FF] flex items-center justify-center cursor-pointer"
                      title="Xem"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(room)}
                      className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                      title="Xóa"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
      )}

      {/* Senior-Friendly Big Card View (ALL screens including Mobile when easyMode is ON) OR Desktop Data Table */}
      {easyMode ? (
        <section>
          <h2 className="sr-only">Danh sách phòng đang quản lý</h2>
          {loading ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-base text-[#64748B]">
              Đang tải danh sách phòng...
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-base text-[#64748B]">
              Chưa có phòng nào phù hợp. Bấm <strong>Thêm phòng trọ mới</strong> ở trên để đăng tin.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredRooms.map((room) => {
                const isAvail = room.status === 'AVAILABLE';
                const isBusy = togglingId === room.roomId;
                const tenant = tenants.find((t) => t.roomId === room.roomId);
                const rejNote = rejectionNotes[room.roomId];
                return (
                  <div
                    key={room.roomId}
                    className={`bg-white rounded-2xl border-2 p-4 sm:p-5 space-y-4 shadow-xs ${
                      isAvail ? 'border-[#BBF7D0]' : 'border-[#FECACA]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 sm:gap-4">
                      <img
                        src={room.primaryImageUrl}
                        alt=""
                        className="w-20 h-18 sm:w-24 sm:h-20 rounded-xl object-cover border border-[#E2E8F0] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-3 py-1 rounded-lg bg-[#0F172A] text-white text-sm font-extrabold">
                              {room.roomCode}
                            </span>
                            {room.approvalStatus === 'PENDING' && (
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                                Chờ Admin duyệt
                              </span>
                            )}
                            {room.approvalStatus === 'REJECTED' && (
                              <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-[#DC2626] text-xs font-bold">
                                Bị ẩn / Cần sửa
                              </span>
                            )}
                            {(room.openReportCount ?? 0) > 0 && (
                              <span className="px-2.5 py-0.5 rounded-full bg-red-50 text-[#DC2626] text-xs font-bold">
                                ⚠ {room.openReportCount} báo sai
                              </span>
                            )}
                          </div>
                          <span className="text-base sm:text-lg font-extrabold text-[#0F766E]">
                            {formatMoney(room.monthlyPrice)}/tháng
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-extrabold text-[#0F172A] line-clamp-1">
                          {room.title}
                        </h3>
                        <p className="mt-0.5 text-sm text-[#475569] truncate">
                          {room.wardName} • {room.areaSqm}m²
                          {tenant ? ` • Khách đang ở: ${tenant.tenantName}` : ''}
                        </p>
                        {room.approvalStatus === 'REJECTED' && rejNote && (
                          <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                            Lý do Admin ẩn tin: {rejNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleStatus(room)}
                      className={`w-full min-h-12 py-2.5 px-3 rounded-xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isAvail
                          ? 'bg-[#15803D] hover:bg-[#166534] text-white'
                          : 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                      }`}
                    >
                      {isAvail
                        ? 'ĐANG CÒN TRỐNG · BẤM ĐỂ KHÓA KHI CÓ NGƯỜI THUÊ'
                        : 'ĐÃ NHẬN CỌC · BẤM ĐỂ MỞ LẠI KHI PHÒNG TRỐNG'}
                    </button>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoom(room);
                          setModalOpen(true);
                        }}
                        className="h-11 rounded-xl border border-[#CBD5E1] hover:border-[#0F766E] hover:bg-[#F0FDFA] text-sm font-bold text-[#0F172A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4 text-[#0F766E]" />
                        <span>Sửa giá &amp; ảnh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openBillingModal(room)}
                        className="h-11 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-blue-100 text-sm font-bold text-[#004EC4] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Calculator className="w-4 h-4" />
                        <span>Thu tiền tháng</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewRoom(room)}
                        className="h-11 rounded-xl border border-[#CBD5E1] hover:bg-[#F8FAFC] text-sm font-bold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Xem như khách</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9] text-xs">
                      <span className="font-semibold text-[#475569]">
                        {room.inquiryCount} lượt hỏi Zalo • Cập nhật {formatRelativeTime(room.updatedAt)}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRefreshVerifiedTime(room)}
                          className="font-bold text-[#15803D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Làm mới</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateRoom(room)}
                          className="font-bold text-[#0F766E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                          <span>Nhân bản</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(room)}
                          className="font-bold text-[#DC2626] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
      <section className="hidden lg:block bg-white rounded-2xl border border-[#CBD5E1] p-5 shadow-2xs">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#475569]">Đang tải danh sách phòng...</div>
        ) : filteredRooms.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            Chưa có phòng nào phù hợp. Bấm <strong>Thêm phòng trọ mới</strong> để đăng tin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#334155]">
                  <th className="py-3.5 px-4">Mã phòng</th>
                  <th className="py-3.5 px-4">Tên phòng &amp; Địa chỉ chi tiết</th>
                  <th className="py-3.5 px-4">Giá thuê cơ sở</th>
                  <th className="py-3.5 px-4">Trạng thái (1-chạm)</th>
                  <th className="py-3.5 px-4 text-center">Hỏi Zalo tuần</th>
                  <th className="py-3.5 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {filteredRooms.map((room) => {
                  const isAvail = room.status === 'AVAILABLE';
                  const isBusy = togglingId === room.roomId;
                  return (
                    <tr key={room.roomId} className="hover:bg-[#F8FAFC]/80 transition-colors">
                      {/* MÃ PHÒNG + Thumbnail */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={room.primaryImageUrl}
                            alt=""
                            className="w-11 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                          />
                          <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-extrabold text-[#0F172A]">
                            {room.roomCode}
                          </span>
                        </div>
                      </td>

                      {/* TÊN PHÒNG & ĐỊA CHỈ CHI TIẾT */}
                      <td className="py-3 px-4 max-w-[270px]">
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-[#0F172A] truncate text-xs xl:text-sm">
                            {room.title}
                          </p>
                          {room.approvalStatus !== 'APPROVED' && (
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded text-xs font-bold ${
                                room.approvalStatus === 'PENDING'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-[#FEE2E2] text-[#991B1B]'
                              }`}
                            >
                              {room.approvalStatus === 'PENDING' ? 'Chờ duyệt' : 'Từ chối'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#475569] truncate flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                          <span>
                            {room.address ? `${room.address}, ` : ''}
                            {room.wardName} ({room.areaSqm}m²)
                          </span>
                        </p>
                      </td>

                      {/* GIÁ THUÊ CƠ SỞ (Có bấm sửa giá trực tiếp) */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {inlinePriceRoomId === room.roomId ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={800000}
                              max={15000000}
                              step={50000}
                              value={inlinePriceInput}
                              onChange={(e) => setInlinePriceInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveInlinePrice(room);
                                } else if (e.key === 'Escape') {
                                  setInlinePriceRoomId(null);
                                }
                              }}
                              className="w-24 h-8 px-2 rounded-md border border-[#0F766E] text-xs font-bold outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveInlinePrice(room)}
                              className="h-8 px-2 rounded-md bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                            >
                              Lưu
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlinePriceRoomId(null)}
                              className="h-8 px-1.5 rounded-md border border-[#E2E8F0] text-xs text-[#64748B] cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlinePriceRoomId(room.roomId);
                              setInlinePriceInput(String(room.monthlyPrice));
                            }}
                            className="group/price text-left cursor-pointer"
                            title="Bấm để sửa nhanh giá thuê"
                          >
                            <div className="font-extrabold text-[#0F766E] text-sm inline-flex items-center gap-1 group-hover/price:underline">
                              <span>{formatMoney(room.monthlyPrice)}</span>
                              <Pencil className="w-3 h-3 opacity-0 group-hover/price:opacity-100 text-[#0F766E]" />
                            </div>
                            <div className="text-xs text-[#475569]">/tháng</div>
                          </button>
                        )}
                      </td>

                      {/* TRẠNG THÁI (1-CHẠM) */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleStatus(room)}
                          className={`inline-flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-full border transition-all cursor-pointer disabled:opacity-60 min-w-[138px] ${
                            isAvail
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#15803D] hover:bg-[#DCFCE7]'
                              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                            {isAvail ? (
                              <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                            ) : (
                              <Lock className="w-3 h-3 text-[#DC2626]" />
                            )}
                            {isAvail ? 'Còn trống' : 'Đã nhận cọc'}
                          </span>
                          <span
                            className={`relative inline-flex items-center h-4 w-7 px-0.5 shrink-0 rounded-full transition-colors ${
                              isAvail ? 'bg-[#16A34A]' : 'bg-[#CBD5E1]'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                                isAvail ? 'translate-x-3' : 'translate-x-0'
                              }`}
                            />
                          </span>
                        </button>
                      </td>

                      {/* HỎI ZALO TUẦN */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setLeadSearch(room.roomCode);
                            setNavSection('inquiries');
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                            room.inquiryCount >= 5
                              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                              : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                          }`}
                          title="Xem danh sách khách hỏi Zalo phòng này"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>{room.inquiryCount} hỏi</span>
                        </button>
                      </td>

                      {/* THAO TÁC */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewRoom(room)}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] hover:text-[#0068FF] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Xem trên trang người tìm"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoom(room);
                              setModalOpen(true);
                            }}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Chỉnh sửa thông tin & ảnh phòng"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRefreshVerifiedTime(room)}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#16A34A] hover:text-[#15803D] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Xác thực lại trạng thái hôm nay"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateRoom(room)}
                            className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                            title="Nhân bản nhanh thành phòng mới"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
    </>
  );

  const renderBillingWorkspace = () => {
    const paidBills = recentBills.filter((b) => b.isPaid);
    const unpaidBills = recentBills.filter((b) => !b.isPaid);
    const totalCollectedAmount = paidBills.reduce((sum, b) => sum + b.totalAmount, 0);
    const totalPendingAmount = unpaidBills.reduce((sum, b) => sum + b.totalAmount, 0);
    const filteredBills =
      billStatusFilter === 'UNPAID' ? unpaidBills : billStatusFilter === 'PAID' ? paidBills : recentBills;
    const tenantRoomIds = new Set(tenants.map((t) => t.roomId));
    const bookedWithoutTenant = rooms.filter((r) => r.status === 'BOOKED' && !tenantRoomIds.has(r.roomId));

    return (
      <div className="space-y-5">
        {/* KPI summary with real Money totals */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#475569]">Phòng đang có khách ở</p>
              <p className="mt-1 text-3xl font-extrabold text-[#0F172A]">{tenants.length}</p>
              <p className="mt-1 text-xs text-[#475569]">/{summary.totalRooms} tổng phòng quản lý</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-amber-800">Chờ thu ({unpaidBills.length} phiếu)</p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-amber-700">
                {formatMoney(totalPendingAmount)}
              </p>
              <p className="mt-1 text-xs text-amber-800">Chưa đóng hoặc chờ xác nhận</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Receipt className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#15803D]">Đã thu ({paidBills.length} phiếu)</p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#15803D]">
                {formatMoney(totalCollectedAmount)}
              </p>
              <p className="mt-1 text-xs text-[#15803D]">Tổng tiền phòng &amp; điện nước đã thu</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>
        </section>

        {/* Unassigned booked rooms quick prompt */}
        {bookedWithoutTenant.length > 0 && (
          <section className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#1E3A8A]">
              <strong>Có {bookedWithoutTenant.length} phòng đã nhận cọc</strong> ({bookedWithoutTenant.slice(0, 4).map((r) => r.roomCode).join(', ')}...) chưa ghi tên người thuê để nhắc thu tiền điện nước.
            </div>
            <button
              type="button"
              onClick={() => openTenantModal(bookedWithoutTenant[0])}
              className="h-9 px-3.5 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <UserCheck className="w-4 h-4" />
              <span>Gán khách cho {bookedWithoutTenant[0].roomCode}</span>
            </button>
          </section>
        )}

        {/* Current Tenants & 10-Second Billing Trigger */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                Sổ khách đang thuê &amp; Chỉ số điện nước tháng trước
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] max-w-[60ch]">
                Nhập số điện/nước mới để tính tự động tiền tháng và gửi tin nhắn hóa đơn qua Zalo chỉ bằng 1 chạm.
              </p>
            </div>
            {rooms.length > 0 && (
              <button
                type="button"
                onClick={() => openTenantModal(bookedWithoutTenant[0] ?? rooms[0])}
                className="h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ghi nhận khách vào ở</span>
              </button>
            )}
          </div>

          {tenants.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-sm text-[#64748B]">
              Chưa có phòng nào ghi tên người đang thuê. Bấm <strong>Ghi nhận khách vào ở</strong> để bắt đầu tính tiền điện nước hàng tháng.
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {tenants.map((t) => {
                const room = rooms.find((r) => r.roomId === t.roomId);
                return (
                  <div key={t.tenantLeaseId} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#0F172A] text-white text-xs font-extrabold">
                          {t.roomCode}
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-[#0F172A]">{t.tenantName}</span>
                        {room && (
                          <span className="text-sm font-extrabold text-[#0F766E]">
                            · {formatMoney(room.monthlyPrice)}
                          </span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm text-[#475569] flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Phone className="w-3.5 h-3.5 text-[#004EC4]" />
                          {t.tenantPhone}
                        </span>
                        <span>Vào ở: {t.moveInDate}</span>
                        <span className="inline-flex items-center gap-1">
                          <Zap className="w-3.5 h-3.5 text-amber-600" />
                          Điện cũ: <strong>{t.lastElecIndex}</strong> kWh
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Droplets className="w-3.5 h-3.5 text-sky-600" />
                          {room?.waterBillingType === 'PER_PERSON' ? (
                            <>Nước: <strong>Khoán theo người</strong></>
                          ) : (
                            <>Nước cũ: <strong>{t.lastWaterIndex}</strong> m³</>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {room && (
                        <button
                          type="button"
                          onClick={() => openBillingModal(room)}
                          className="h-10 px-4 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Calculator className="w-4 h-4" />
                          <span>Tính tiền &amp; Gửi Zalo</span>
                        </button>
                      )}
                      {room && (
                        <button
                          type="button"
                          onClick={() => openTenantModal(room, t)}
                          className="h-10 px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#0F766E] text-xs font-bold text-[#334155] cursor-pointer"
                        >
                          Sửa khách
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCheckoutTenant(t)}
                        className="h-10 px-3.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] hover:bg-[#FECACA] text-xs font-bold text-[#991B1B] cursor-pointer"
                      >
                        Trả phòng
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Monthly Bills History with Status Filter */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Lịch sử phiếu thu tiền trọ hàng tháng ({filteredBills.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { k: 'ALL', l: `Tất cả (${recentBills.length})` },
                  { k: 'UNPAID', l: `Chờ thu (${unpaidBills.length})` },
                  { k: 'PAID', l: `Đã thu (${paidBills.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.k}
                  type="button"
                  onClick={() => setBillStatusFilter(f.k)}
                  className={`h-9 px-3.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    billStatusFilter === f.k
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#0F766E]'
                  }`}
                >
                  {f.l}
                </button>
              ))}
            </div>
          </div>

          {filteredBills.length === 0 ? (
            <p className="text-sm text-[#64748B]">Không có phiếu thu nào khớp trạng thái đang chọn.</p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {filteredBills.map((bill) => {
                const room = rooms.find((r) => r.roomId === bill.roomId);
                return (
                  <div key={bill.billId} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-xs font-extrabold">
                          {bill.roomCode}
                        </span>
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155]">
                          Tháng {bill.billingMonth}
                        </span>
                        <span className="text-sm font-bold text-[#0F172A]">{bill.tenantName}</span>
                        <span className="text-sm font-extrabold text-[#0F766E]">{formatMoney(bill.totalAmount)}</span>
                      </div>
                      <p className="text-xs text-[#475569] max-w-[62ch]">
                        Phòng {formatMoney(bill.baseRent)} • Điện {bill.oldElec}→{bill.newElec} ({formatMoney(bill.elecAmount)}) • Nước {formatMoney(bill.waterAmount)} • Phí cố định {formatMoney(bill.fixedFees)}
                        {bill.note ? ` • ${bill.note}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleBillPaid(bill)}
                        className={`h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border ${
                          bill.isPaid
                            ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                            : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{bill.isPaid ? 'Đã thu tiền' : 'Chờ thu · Bấm xác nhận'}</span>
                      </button>

                      {bill.tenantPhone && (
                        <a
                          href={`https://zalo.me/${bill.tenantPhone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => {
                            navigator.clipboard?.writeText(buildZaloBillMessage(bill, room)).catch(() => {});
                            showToast(`Đã copy hóa đơn ${bill.roomCode} & mở Zalo khách`);
                          }}
                          className="h-9 px-3 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Gửi Zalo</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  };

  const renderInquiriesWorkspace = () => (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0F172A]">
            Quản lý khách hỏi Zalo &amp; lịch hẹn xem phòng
          </h2>
          <p className="text-xs text-[#475569] max-w-[62ch]">
            Khi bấm <strong>Xác nhận đã cọc</strong> trên lịch hẹn, hệ thống tự động khóa trạng thái phòng sang <strong>Đã nhận cọc</strong> để không làm khách sau mất công đi xem.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLeadRoomId(rooms[0]?.roomId ?? 0);
            setLeadModalOpen(true);
          }}
          className="h-9 px-3.5 rounded-lg bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm khách hẹn xem</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { k: 'ALL', l: `Tất cả · ${inquiries.length}` },
              { k: 'NEW', l: 'Mới nhắn' },
              { k: 'SCHEDULED', l: 'Đã hẹn xem' },
              { k: 'DEPOSITED', l: 'Đã cọc' },
              { k: 'CANCELLED', l: 'Đã hủy' },
            ] as const
          ).map((s) => (
            <button
              key={s.k}
              type="button"
              onClick={() => setLeadStatusFilter(s.k)}
              className={`h-9 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                leadStatusFilter === s.k
                  ? 'bg-[#0068FF] text-white'
                  : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]'
              }`}
            >
              {s.l}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={leadSearch}
            onChange={(e) => setLeadSearch(e.target.value)}
            placeholder="Tìm tên khách, SĐT, mã phòng..."
            className="w-full h-9 pl-9 pr-7 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs outline-none focus:border-[#0068FF]"
          />
          {leadSearch && (
            <button
              type="button"
              onClick={() => setLeadSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#334155] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {filteredInquiries.length === 0 ? (
        <p className="text-sm text-[#64748B] py-8 text-center">
          Không có lịch hẹn nào khớp bộ lọc hiện tại.
        </p>
      ) : (
        <div className="divide-y divide-[#F1F5F9]">
          {filteredInquiries.map((inq) => (
            <div
              key={inq.inquiryId}
              className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-xs font-extrabold">
                    {inq.roomCode}
                  </span>
                  <span className="font-bold text-[#0F172A] text-sm">
                    {inq.customerName || 'Khách vãng lai'}
                  </span>
                  {inq.customerPhone && (
                    <a
                      href={`tel:${inq.customerPhone}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0068FF] hover:underline"
                    >
                      <Phone className="w-3 h-3" />
                      {inq.customerPhone}
                    </a>
                  )}
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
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
                      ? 'Đã hẹn xem phòng'
                      : inq.leadStatus === 'CANCELLED'
                      ? 'Đã hủy'
                      : 'Mới nhắn Zalo'}
                  </span>
                </div>
                <div className="text-xs text-[#64748B]">
                  {inq.appointmentNote || 'Khách bấm liên hệ tư vấn qua web'}
                  {inq.estimatedMonthlyTotal
                    ? ` • Dự toán khách xem: ~${formatMoney(inq.estimatedMonthlyTotal)}/tháng`
                    : ''}
                  {' • '}
                  {formatRelativeTime(inq.createdAt)}
                </div>
                {editingNoteId === inq.inquiryId && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={editingNoteText}
                      onChange={(e) => setEditingNoteText(e.target.value)}
                      placeholder="VD: Hẹn 18h T7 / Đã đặt giữ 500k"
                      className="h-8 px-2.5 rounded-md border border-[#CBD5E1] text-xs w-64 outline-none focus:border-[#0068FF]"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateLead(inq, inq.leadStatus, editingNoteText)}
                      className="h-8 px-3 rounded-md bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                    >
                      Lưu ghi chú
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="h-8 px-2.5 rounded-md border border-[#E2E8F0] text-xs text-[#64748B] cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {inq.customerPhone && (
                  <a
                    href={`https://zalo.me/${inq.customerPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      const msg = `Chào ${inq.customerName || 'bạn'}, mình là chủ trọ phòng ${inq.roomCode} trên Nexus. Xin xác nhận lịch xem phòng với bạn nhé!`;
                      navigator.clipboard?.writeText(msg).catch(() => {});
                      showToast(`Đã chép tin nhắn xác nhận & mở Zalo khách ${inq.customerPhone}`);
                    }}
                    className="h-9 px-3 rounded-lg bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Nhắn Zalo khách</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(inq.inquiryId);
                    setEditingNoteText(inq.appointmentNote || '');
                  }}
                  className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] text-xs font-semibold cursor-pointer"
                >
                  Ghi chú
                </button>
                {inq.leadStatus !== 'SCHEDULED' && inq.leadStatus !== 'DEPOSITED' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateLead(inq, 'SCHEDULED')}
                    className="py-2.5 px-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-blue-100 text-[#004EC4] text-xs font-bold cursor-pointer"
                  >
                    Xác nhận lịch hẹn
                  </button>
                )}
                {inq.leadStatus !== 'DEPOSITED' ? (
                  <button
                    type="button"
                    onClick={() => handleUpdateLead(inq, 'DEPOSITED')}
                    className="py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer"
                  >
                    Xác nhận đã cọc &amp; Khóa phòng
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const rm = rooms.find((r) => r.roomId === inq.roomId);
                        if (rm) {
                          openTenantModal(rm, tenants.find((t) => t.roomId === rm.roomId) ?? {
                            tenantLeaseId: 0,
                            roomId: rm.roomId,
                            roomCode: rm.roomCode,
                            tenantName: inq.customerName || '',
                            tenantPhone: inq.customerPhone || '',
                            moveInDate: new Date().toISOString().slice(0, 10),
                            depositPaid: rm.depositAmount,
                            lastElecIndex: 1000,
                            lastWaterIndex: 50,
                            updatedAt: new Date().toISOString(),
                          });
                        }
                      }}
                      className="h-9 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Đưa vào Sổ Khách Ở</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateLead(inq, 'SCHEDULED', 'Hoàn tác trạng thái cọc')}
                      className="h-9 px-3 rounded-lg border border-[#CBD5E1] hover:bg-slate-50 text-[#334155] text-xs font-semibold cursor-pointer"
                    >
                      Hoàn tác cọc
                    </button>
                  </>
                )}
                {inq.leadStatus !== 'CANCELLED' && inq.leadStatus !== 'DEPOSITED' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateLead(inq, 'CANCELLED')}
                    className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] hover:bg-slate-50 text-[#334155] text-xs font-semibold cursor-pointer"
                  >
                    Hủy hẹn
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const renderZaloWorkspace = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#004EC4] flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">Cấu hình Hotline Zalo &amp; Bảo mật PIN</h2>
            <p className="text-xs text-[#64748B]">
              Số Zalo này được gắn tự động vào nút &ldquo;Liên hệ Zalo&rdquo; và mã QR của tất cả phòng thuộc tài khoản bạn.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3.5 pt-2 border-t border-[#F1F5F9]">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Tên hiển thị Chủ trọ</label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Hotline Zalo nhận tin khách thuê</label>
            <input
              type="tel"
              required
              value={profileZalo}
              onChange={(e) => setProfileZalo(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-bold text-[#0068FF]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Đổi mã PIN 4 số (để trống nếu giữ nguyên)</label>
            <input
              type="text"
              maxLength={4}
              value={profilePin}
              onChange={(e) => setProfilePin(e.target.value.replace(/\D/g, ''))}
              placeholder="VD: 2026"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-bold"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="py-2.5 px-6 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
            >
              {savingProfile ? 'Đang lưu...' : 'Lưu cấu hình Zalo & PIN'}
            </button>
            <a
              href={`https://zalo.me/${zaloPhoneDigits}`}
              target="_blank"
              rel="noreferrer"
              className="py-2.5 px-5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-blue-100 text-[#004EC4] text-sm font-bold inline-flex items-center gap-1.5"
            >
              <span>Kiểm tra link Zalo.me</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </form>
      </section>

      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-[#0F172A]">Phòng đang có khách hỏi Zalo nhiều</h3>
            <p className="text-xs text-[#64748B]">Thống kê lượt bấm liên hệ từ giao diện người tìm trọ</p>
          </div>
          <button
            type="button"
            onClick={() => setNavSection('inquiries')}
            className="text-xs font-bold text-[#0068FF] hover:underline cursor-pointer"
          >
            Xem tất cả lịch hẹn ({inquiries.length}) →
          </button>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          {[...rooms]
            .sort((a, b) => b.inquiryCount - a.inquiryCount)
            .slice(0, 5)
            .map((r) => (
              <div key={r.roomId} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-xs font-extrabold text-[#0F172A] shrink-0 mt-0.5">
                    {r.roomCode}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] leading-snug">{r.title}</p>
                    <p className="text-xs text-[#475569] mt-0.5">{r.wardName}</p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#EFF6FF] text-[#004EC4] text-xs font-bold shrink-0">
                  {r.inquiryCount} lượt hỏi
                </span>
              </div>
            ))}
        </div>
      </section>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold shadow-md flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
          <span>{toast.msg}</span>
          {toast.undoRoom && (
            <button
              type="button"
              onClick={() => {
                const target = toast.undoRoom!;
                setToast(null);
                handleToggleStatus(
                  { ...target, status: target.status === 'AVAILABLE' ? 'BOOKED' : 'AVAILABLE' },
                  true
                );
              }}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-[#5EEAD4] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Hoàn tác
            </button>
          )}
        </div>
      )}

      <div className={`min-h-screen lg:flex ${pinLocked || modalOpen ? 'blur-[2px] pointer-events-none opacity-70' : ''}`}>
        {/* Persistent Desktop Sidebar matching Image 1 */}
        <aside className="hidden lg:flex lg:flex-col lg:w-[264px] shrink-0 bg-white border-r border-[#E2E8F0] sticky top-0 h-screen">
          <div className="h-16 px-4 border-b border-[#E2E8F0] flex items-center gap-2.5">
            <NexusLogo size={32} />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#0F172A] tracking-tight truncate">Chủ Trọ Nexus</div>
              <div className="text-xs font-medium text-[#475569] truncate">{currentUser.email}</div>
            </div>
          </div>

          <nav className="p-3 space-y-1 flex-1" aria-label="Điều hướng Chủ trọ">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = navSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setNavSection(item.key)}
                  className={`w-full h-10 px-3 rounded-lg text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer border-l-[3px] ${
                    active
                      ? 'border-l-[#0F766E] bg-[#F0FDFA] text-[#0F766E] font-bold'
                      : 'border-l-transparent text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-extrabold shrink-0 ${
                        active ? 'bg-[#0F766E] text-white' : 'bg-[#F1F5F9] text-[#334155]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Minimal Sidebar Bottom Bar */}
          <div className="mt-auto px-4 py-3 border-t border-[#F1F5F9] space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A] leading-snug truncate">
                {currentUser.fullName.split(/[–-]/)[0].trim()}
              </span>
              <button
                type="button"
                onClick={() => setPinLocked(true)}
                className="inline-flex items-center gap-1 font-bold text-[#0F766E] hover:underline shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Khóa PIN</span>
              </button>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full h-8 rounded-lg border border-[#E2E8F0] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] text-[#475569] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất tài khoản</span>
              </button>
            )}
          </div>
        </aside>

        {/* Right Shell */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Utility Header */}
          <header className="bg-white border-b border-[#E2E8F0] px-4 lg:px-6">
            <div className="min-h-[60px] py-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="lg:hidden">
                  <NexusLogo size={30} />
                </div>
                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[#475569]">
                  <MapPin className="w-4 h-4 text-[#0F766E] shrink-0" />
                  <span className="hidden sm:inline text-[#64748B]">Khu vực hoạt động:</span>
                  <strong className="text-[#0F172A]">{activeRegionLabel}</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-1 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                  Hotline Zalo: {currentUser.zaloPhone || currentUser.phone}
                </span>
                <button
                  type="button"
                  onClick={() => setPinLocked(true)}
                  className="lg:hidden h-8 px-2.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#64748B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>PIN</span>
                </button>
                <button
                  type="button"
                  onClick={toggleEasyMode}
                  className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    easyMode
                      ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-xs'
                      : 'bg-[#FFFBEB] border-amber-300 text-amber-900 hover:bg-amber-100'
                  }`}
                  title="Phóng to chữ và nút bấm rõ ràng cho cô/chú chủ trọ lớn tuổi"
                >
                  <span>{easyMode ? '✓ Đang bật: Chế độ Chữ To' : 'Chế độ Chữ To · Dễ Dùng'}</span>
                </button>
                <button
                  type="button"
                  onClick={onNavigateDirectory ?? onNavigateHome}
                  className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Xem giao diện tìm kiếm</span>
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="lg:hidden h-9 px-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-bold text-[#DC2626] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Thoát</span>
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Nav Tabs (< lg) */}
            <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = navSection === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setNavSection(item.key)}
                    className={`shrink-0 h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </header>

          {/* Main Dashboard Body */}
          <main className="p-4 lg:p-6 max-w-[1220px] w-full mx-auto space-y-5">
            {/* Hero Management Header Banner (Image 1) */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] flex items-center justify-center shrink-0 mt-0.5">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-[26px] leading-tight font-extrabold text-[#0F172A] tracking-tight">
                      Nexus Quản lý - Cập nhật trạng thái phòng
                    </h1>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
                      Vai trò: Chủ trọ • Chỉ quản lý phòng của bạn
                    </span>
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[#64748B]">
                    Hệ thống cập nhật tức thì trạng thái phòng thuộc tài khoản {currentUser.fullName} trên giao diện tìm kiếm
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại trang chủ người tìm</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
                  <span>Xuất báo cáo Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoom(null);
                    setModalOpen(true);
                  }}
                  className="h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm phòng trọ mới</span>
                </button>
              </div>
            </section>

            {/* Trust Accountability Strip */}
            {trustStats && (
              <section
                className={`rounded-xl border px-4 py-3 space-y-2.5 ${
                  trustStats.openReportCount > 0
                    ? 'bg-[#FEF2F2] border-[#FECACA]'
                    : 'bg-[#F0FDFA] border-[#CCFBF1]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] font-extrabold text-[#0F766E]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Uy tín Chủ trọ: {trustStats.trustScore}/100
                    </span>
                    <span className="text-[#334155]">
                      <strong>{trustStats.verifiedMatchCount}</strong> xác nhận đúng tin •{' '}
                      <strong>{trustStats.penaltyCount}</strong> lần vi phạm
                    </span>
                  </div>
                  {trustStats.openReportCount > 0 ? (
                    <span className="text-xs font-extrabold text-[#DC2626]">
                      ⚠ Có {trustStats.openReportCount} phản ánh sai tin đang chờ xử lý
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-[#15803D]">
                      ✓ Trạng thái minh bạch · cập nhật đúng thực tế để giữ huy hiệu Chính chủ duyệt
                    </span>
                  )}
                </div>

                {openReports.length > 0 && (
                  <div className="pt-2 border-t border-[#FECACA]/80 space-y-1.5">
                    {openReports.slice(0, 4).map((rep) => {
                      const targetRoom = rooms.find((r) => r.roomId === rep.roomId);
                      return (
                        <div
                          key={rep.reportId}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/90 rounded-lg px-3 py-2 border border-[#FECACA]"
                        >
                          <div className="text-[#7F1D1D]">
                            <strong>{rep.roomCode}</strong> — {rep.reason}
                            {rep.details ? `: "${rep.details}"` : ''}
                          </div>
                          {targetRoom && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoom(targetRoom);
                                setModalOpen(true);
                              }}
                              className="h-7 px-2.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              Kiểm tra &amp; Sửa phòng
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* 3 Accent-Left-Bordered KPI Cards */}
            {navSection === 'rooms' && (
              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setStatusTab('ALL');
                    setNavSection('rooms');
                  }}
                  className={`bg-white rounded-2xl border border-[#CBD5E1] p-5 flex items-center justify-between text-left transition-all cursor-pointer shadow-2xs hover:shadow-md ${
                    statusTab === 'ALL' ? 'ring-1 ring-[#0F172A]/10' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-[#475569]">
                      Tổng số phòng quản lý
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-[#0F172A]">{summary.totalRooms}</span>
                      <span className="text-xs font-semibold text-[#475569]">phòng</span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#475569] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#475569]" />
                      100% đồng bộ máy chủ
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
                    <Building2 className="w-6 h-6" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusTab('AVAILABLE');
                    setNavSection('rooms');
                  }}
                  className={`bg-white rounded-2xl border border-[#CBD5E1] p-5 flex items-center justify-between text-left transition-all cursor-pointer shadow-2xs hover:shadow-md ${
                    statusTab === 'AVAILABLE' ? 'ring-2 ring-[#15803D]/25' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-[#15803D]">
                      Còn trống (Hiển thị tìm kiếm)
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-[#15803D]">{summary.availableRooms}</span>
                      <span className="text-xs font-semibold text-[#15803D]">phòng</span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-[#15803D]">
                      Đang nhận khách &amp; chat Zalo
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusTab('BOOKED');
                    setNavSection('rooms');
                  }}
                  className={`bg-white rounded-2xl border border-[#CBD5E1] p-5 flex items-center justify-between text-left transition-all cursor-pointer shadow-2xs hover:shadow-md ${
                    statusTab === 'BOOKED' ? 'ring-2 ring-[#B91C1C]/25' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-[#991B1B]">
                      Đã nhận cọc (Tạm ẩn liên hệ)
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-[#B91C1C]">{summary.bookedRooms}</span>
                      <span className="text-xs font-semibold text-[#991B1B]">phòng</span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-[#991B1B] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B91C1C]" />
                      Đã khóa nút liên hệ tự động
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
                    <Lock className="w-6 h-6" />
                  </div>
                </button>
              </section>
            )}

            {/* Senior-Friendly 3-Step Quick Actions Strip when easyMode is ON */}
            {easyMode && (
              <section className="bg-[#FFFBEB] border-2 border-amber-300 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-amber-950">
                    Hướng dẫn nhanh 3 việc chính cho Cô/Chú Chủ Trọ:
                  </h2>
                  <span className="text-xs font-bold text-amber-800">Giao diện chữ to, nút rõ tiếng Việt</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setNavSection('rooms')}
                    className="p-3.5 rounded-xl bg-white border border-amber-200 hover:border-[#0F766E] text-left cursor-pointer shadow-2xs"
                  >
                    <div className="text-sm font-extrabold text-[#0F766E]">1. Bật / Tắt phòng trống</div>
                    <p className="mt-1 text-xs text-[#475569]">Có khách cọc bấm ĐỎ để khóa, khách trả bấm XANH để mở lại.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNavSection('billing')}
                    className="p-3.5 rounded-xl bg-white border border-amber-200 hover:border-[#0068FF] text-left cursor-pointer shadow-2xs"
                  >
                    <div className="text-sm font-extrabold text-[#0068FF]">2. Tính tiền điện nước tháng</div>
                    <p className="mt-1 text-xs text-[#475569]">Gõ số điện &amp; nước mới là tự ra tổng tiền gửi Zalo ngay.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNavSection('inquiries')}
                    className="p-3.5 rounded-xl bg-white border border-amber-200 hover:border-[#16A34A] text-left cursor-pointer shadow-2xs"
                  >
                    <div className="text-sm font-extrabold text-[#15803D]">3. Xem khách hẹn qua Zalo</div>
                    <p className="mt-1 text-xs text-[#475569]">Hiện {newLeadsCount} khách đang hỏi hoặc hẹn giờ tới xem phòng.</p>
                  </button>
                </div>
              </section>
            )}

            {/* Dynamic Section Body */}
            {navSection === 'rooms' && renderRoomsWorkspace()}
            {navSection === 'billing' && renderBillingWorkspace()}
            {navSection === 'zalo' && renderZaloWorkspace()}
            {navSection === 'inquiries' && renderInquiriesWorkspace()}
          </main>
        </div>
      </div>

      {/* Quick PIN Lock Overlay */}
      {pinLocked && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-sm p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-[#0F172A]">Mở khóa nhanh bằng mã PIN</h2>
            <p className="mt-1 text-xs text-[#475569]">
              Nhập mã PIN 4 số của {currentUser.fullName}
            </p>

            <form onSubmit={handleUnlockPin} className="mt-5">
              <div className="flex items-center justify-center gap-3">
                {pinDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      pinInputRefs.current[i] = el;
                    }}
                    type="password"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !digit && i > 0) {
                        pinInputRefs.current[i - 1]?.focus();
                      }
                    }}
                    onChange={(e) => {
                      const d = e.target.value.replace(/\D/g, '').slice(-1);
                      const next = [...pinDigits];
                      next[i] = d;
                      setPinDigits(next);
                      setPinError(null);
                      if (d && i < 3) pinInputRefs.current[i + 1]?.focus();
                    }}
                    className="w-12 h-14 rounded-xl border-2 border-[#E2E8F0] focus:border-[#0F766E] text-center text-xl font-extrabold outline-none"
                  />
                ))}
              </div>
              {pinError && <p className="mt-2.5 text-xs font-semibold text-[#DC2626]">{pinError}</p>}
              <button
                type="submit"
                className="mt-5 w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
              >
                Mở khóa
              </button>
              <div className="mt-3 flex items-center justify-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Về trang chủ
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="font-bold text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Quên PIN? Đăng xuất
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {modalOpen && (
        <LandlordRoomModal
          editingRoom={editingRoom}
          wards={wards}
          landmarks={landmarks}
          amenities={amenities}
          defaultZaloPhone={currentUser.zaloPhone ?? currentUser.phone}
          defaultContactName={currentUser.fullName}
          suggestedRoomCode={suggestedRoomCode}
          onClose={() => setModalOpen(false)}
          onSave={handleSaveRoom}
        />
      )}

      {/* Modal: Thêm khách hẹn xem / đặt cọc ngoài web */}
      {leadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-5 pt-5 pb-3 bg-white flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">Thêm khách hẹn xem / đặt cọc</h3>
              <button
                type="button"
                onClick={() => setLeadModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-5 h-px bg-[#E2E8F0]" />
            <form onSubmit={handleCreateLeadSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Chọn phòng khách hỏi</label>
                <select
                  value={leadRoomId || rooms[0]?.roomId || ''}
                  onChange={(e) => setLeadRoomId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
                >
                  {rooms.map((r) => (
                    <option key={r.roomId} value={r.roomId}>
                      {r.roomCode} · {r.wardName} ({r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã cọc'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Tên khách *</label>
                  <input
                    type="text"
                    required
                    value={leadCustomerName}
                    onChange={(e) => setLeadCustomerName(e.target.value)}
                    placeholder="VD: Nguyễn Minh"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">SĐT khách</label>
                  <input
                    type="tel"
                    value={leadCustomerPhone}
                    onChange={(e) => setLeadCustomerPhone(e.target.value)}
                    placeholder="090xxxxxxx"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Trạng thái</label>
                <select
                  value={leadInitialStatus}
                  onChange={(e) => setLeadInitialStatus(e.target.value as LeadStatus)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
                >
                  <option value="SCHEDULED">Đã hẹn xem phòng</option>
                  <option value="DEPOSITED">Đã nhận cọc (Tự khóa phòng)</option>
                  <option value="NEW">Mới hỏi</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Ghi chú giờ hẹn / tiền cọc</label>
                <input
                  type="text"
                  value={leadNote}
                  onChange={(e) => setLeadNote(e.target.value)}
                  placeholder="VD: Hẹn 17h30 chiều nay qua xem phòng"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeadModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#0068FF] text-white text-sm font-bold cursor-pointer"
                >
                  Lưu lịch hẹn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ghi nhận khách đang thuê phòng */}
      {tenantModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-5 pt-5 pb-3 bg-white flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">Ghi nhận khách đang thuê phòng</h3>
              <button
                type="button"
                onClick={() => setTenantModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mx-5 h-px bg-[#E2E8F0]" />
            <form onSubmit={handleSaveTenant} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Chọn phòng</label>
                <select
                  value={tenantRoomId || rooms[0]?.roomId || ''}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setTenantRoomId(nextId);
                    const nextRoom = rooms.find((r) => r.roomId === nextId);
                    const nextExisting = tenants.find((t) => t.roomId === nextId);
                    setTenantName(nextExisting?.tenantName ?? '');
                    setTenantPhone(nextExisting?.tenantPhone ?? '');
                    setTenantDeposit(nextExisting?.depositPaid ?? nextRoom?.depositAmount ?? 0);
                    setTenantElecStart(nextExisting?.lastElecIndex ?? 1000);
                    setTenantWaterStart(nextExisting?.lastWaterIndex ?? 50);
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
                >
                  {rooms.map((r) => (
                    <option key={r.roomId} value={r.roomId}>
                      {r.roomCode} · {formatMoney(r.monthlyPrice)} ({r.wardName})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Tên người thuê *</label>
                  <input
                    type="text"
                    required
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    placeholder="VD: Lê Hoàng Nam"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">SĐT / Zalo khách *</label>
                  <input
                    type="tel"
                    required
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    placeholder="09xxxxxxxx"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Tiền cọc giữ</label>
                  <input
                    type="number"
                    min={0}
                    value={tenantDeposit}
                    onChange={(e) => setTenantDeposit(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Số điện ban đầu</label>
                  <input
                    type="number"
                    min={0}
                    value={tenantElecStart}
                    onChange={(e) => setTenantElecStart(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Số nước ban đầu</label>
                  <input
                    type="number"
                    min={0}
                    value={tenantWaterStart}
                    onChange={(e) => setTenantWaterStart(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
              </div>
              <p className="text-xs text-[#64748B]">
                Khi lưu, phòng tự động chuyển sang <strong>Đã nhận cọc</strong> để khách tìm trọ khác không gọi hỏi nhầm.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTenantModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingTenant}
                  className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                >
                  {savingTenant ? 'Đang lưu...' : 'Lưu người thuê'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Máy tính Chốt tiền trọ tháng trong 10 giây */}
      {billModalRoom && (() => {
        const elecDiff = Math.max(0, billNewElec - billOldElec);
        const elecCost = elecDiff * billModalRoom.electricityPrice;
        const isWaterPerson = billModalRoom.waterBillingType === 'PER_PERSON';
        const waterUnits = isWaterPerson ? Math.max(1, billNewWater) : Math.max(0, billNewWater - billOldWater);
        const waterCost = waterUnits * billModalRoom.waterPrice;
        const fixedCost =
          billModalRoom.showDetailedFees !== false
            ? billModalRoom.wifiFee + billModalRoom.garbageFee + billModalRoom.parkingFee
            : 0;
        const totalBill = billModalRoom.monthlyPrice + elecCost + waterCost + fixedCost + Math.max(0, billExtraFee);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-lg overflow-hidden">
              <div className="px-5 pt-5 pb-3 bg-white flex items-center justify-between">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                    Chốt tiền trọ {billModalRoom.roomCode} · Tháng {billMonth}
                  </h3>
                  <p className="text-xs text-[#0F766E]">
                    Giá phòng: {formatMoney(billModalRoom.monthlyPrice)} • Điện {formatMoney(billModalRoom.electricityPrice)}/kWh
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBillModalRoom(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mx-5 h-px bg-[#E2E8F0]" />

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">Tháng thu tiền</label>
                    <input
                      type="month"
                      value={billMonth}
                      onChange={(e) => setBillMonth(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">Phụ thu phát sinh (nếu có)</label>
                    <input
                      type="number"
                      min={0}
                      value={billExtraFee}
                      onChange={(e) => setBillExtraFee(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm font-bold"
                    />
                  </div>
                </div>

                {/* Big Electric & Water meter inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0]">
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#0F172A] flex items-center justify-between">
                      <span>⚡ Chỉ số điện</span>
                      <span className="text-[#0F766E]">= {formatMoney(elecCost)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="block text-xs text-[#64748B]">Số cũ</span>
                        <input
                          type="number"
                          min={0}
                          value={billOldElec}
                          onChange={(e) => setBillOldElec(Number(e.target.value))}
                          className="w-full h-10 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-bold"
                        />
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-[#0F766E]">Số mới *</span>
                        <input
                          type="number"
                          min={0}
                          value={billNewElec}
                          onChange={(e) => setBillNewElec(Number(e.target.value))}
                          className="w-full h-10 px-2.5 rounded-lg border-2 border-[#0F766E] bg-white text-base font-extrabold text-[#0F172A]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#0F172A] flex items-center justify-between">
                      <span>💧 {isWaterPerson ? 'Số người dùng nước' : 'Chỉ số nước'}</span>
                      <span className="text-[#0068FF]">= {formatMoney(waterCost)}</span>
                    </div>
                    {isWaterPerson ? (
                      <div>
                        <span className="block text-xs font-bold text-[#0068FF]">Số người ở *</span>
                        <input
                          type="number"
                          min={1}
                          value={billNewWater}
                          onChange={(e) => setBillNewWater(Number(e.target.value))}
                          className="w-full h-10 px-2.5 rounded-lg border-2 border-[#0068FF] bg-white text-base font-extrabold"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="block text-xs text-[#64748B]">Số cũ</span>
                          <input
                            type="number"
                            min={0}
                            value={billOldWater}
                            onChange={(e) => setBillOldWater(Number(e.target.value))}
                            className="w-full h-10 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-bold"
                          />
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-[#0068FF]">Số mới *</span>
                          <input
                            type="number"
                            min={0}
                            value={billNewWater}
                            onChange={(e) => setBillNewWater(Number(e.target.value))}
                            className="w-full h-10 px-2.5 rounded-lg border-2 border-[#0068FF] bg-white text-base font-extrabold"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#14532D]">Tổng tiền thu tháng này</div>
                    <div className="text-xs text-[#15803D]">
                      Gồm phòng {formatMoney(billModalRoom.monthlyPrice)} + phí cố định {formatMoney(fixedCost)} + điện nước
                    </div>
                  </div>
                  <div className="text-2xl font-extrabold text-[#15803D]">{formatMoney(totalBill)}</div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={billIsPaid}
                      onChange={(e) => setBillIsPaid(e.target.checked)}
                      className="w-4 h-4 accent-[#16A34A]"
                    />
                    <span>Khách đã trả tiền ngay</span>
                  </label>
                  <input
                    type="text"
                    value={billNote}
                    onChange={(e) => setBillNote(e.target.value)}
                    placeholder="Ghi chú ngắn (VD: Hạn đóng mùng 5)..."
                    className="h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs flex-1"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => setBillModalRoom(null)}
                    className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    disabled={savingBill}
                    onClick={() => handleSaveBill(false)}
                    className="h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
                  >
                    Lưu phiếu thu
                  </button>
                  <button
                    type="button"
                    disabled={savingBill}
                    onClick={() => handleSaveBill(true)}
                    className="h-11 px-4 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Lưu &amp; Gửi Zalo khách</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
