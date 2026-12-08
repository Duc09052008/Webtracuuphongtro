import {
  ArrowLeft,
  Building,
  CalendarCheck,
  CheckCircle2,
  CopyPlus,
  Eye,
  KeyRound,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  createLandlordInquiry,
  createLandlordRoom,
  deleteLandlordRoom,
  fetchLandlordRooms,
  toggleLandlordRoomStatus,
  updateInquiryLead,
  updateLandlordRoom,
  updateProfile,
  verifyQuickPin,
} from '../../api';
import { NexusLogo } from '../../components/Icons';
import type {
  Amenity,
  ApprovalStatus,
  AuthUser,
  Landmark,
  LandlordInquiry,
  LandlordTrustStats,
  LeadStatus,
  Room,
  RoomStatus,
  RoomSummaryStats,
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
  onNavigateAdmin?: () => void;
  onViewRoom: (room: Room) => void;
}

export function LandlordDashboardPage({
  currentUser,
  wards,
  landmarks,
  amenities,
  onDataChanged,
  onUserUpdated,
  onNavigateHome,
  onNavigateAdmin,
  onViewRoom,
}: LandlordDashboardPageProps) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [summary, setSummary] = useState<RoomSummaryStats>({
    totalRooms: 0,
    availableRooms: 0,
    bookedRooms: 0,
  });
  const [inquiries, setInquiries] = useState<LandlordInquiry[]>([]);
  const [trustStats, setTrustStats] = useState<LandlordTrustStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'rooms' | 'inquiries'>('rooms');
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
  const [toast, setToast] = useState<{ msg: string; undoRoom?: Room } | null>(null);

  // Settings (Zalo & Quick PIN) modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileName, setProfileName] = useState(currentUser.fullName);
  const [profileZalo, setProfileZalo] = useState(currentUser.zaloPhone || currentUser.phone);
  const [profilePin, setProfilePin] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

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

  // Modal state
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
      setTrustStats(res.trustStats ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyRooms();
  }, [currentUser.userId]);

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
    const maxCodeNum = rooms.reduce((max, r) => {
      const n = Number(r.roomCode.replace(/\D/g, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 137);
    return `#P${Math.max(138, maxCodeNum + 1)}`;
  }, [rooms]);

  const handleToggleStatus = async (room: Room, skipUndo = false) => {
    const nextStatus: RoomStatus = room.status === 'AVAILABLE' ? 'BOOKED' : 'AVAILABLE';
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
    const maxCodeNum = rooms.reduce((max, r) => {
      const n = Number(r.roomCode.replace(/\D/g, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 137);
    const cloned: Room = {
      ...room,
      roomId: 0,
      roomCode: `#P${Math.max(138, maxCodeNum + 1)}`,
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
    await deleteLandlordRoom(room.roomId);
    await Promise.all([loadMyRooms(), onDataChanged()]);
    showToast(`Đã xóa phòng ${room.roomCode}`);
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
    } finally {
      setTogglingId(null);
    }
  };

  const handleUpdateLead = async (inq: LandlordInquiry, nextStatus: LeadStatus, customNote?: string) => {
    const res = await updateInquiryLead(inq.inquiryId, nextStatus, customNote);
    await Promise.all([loadMyRooms(), onDataChanged()]);
    setEditingNoteId(null);
    if (res.autoBooked) {
      showToast(`Đã xác nhận cọc! Phòng ${res.roomCode} tự động chuyển sang Đã nhận cọc.`);
    } else {
      showToast(`Đã cập nhật lịch hẹn phòng ${inq.roomCode}`);
    }
  };

  const handleCreateLeadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const targetRoomId = leadRoomId || rooms[0]?.roomId;
    if (!targetRoomId || !leadCustomerName.trim()) return;
    const res = await createLandlordInquiry({
      roomId: targetRoomId,
      customerName: leadCustomerName,
      customerPhone: leadCustomerPhone || undefined,
      appointmentNote: leadNote || undefined,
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
      setSettingsOpen(false);
      setProfilePin('');
      showToast('Đã cập nhật SĐT Zalo & mã PIN của bạn');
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

  const newLeadsCount = inquiries.filter((i) => i.leadStatus === 'NEW' || i.leadStatus === 'SCHEDULED').length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold shadow-xl flex items-center gap-3">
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

      <div className={pinLocked || modalOpen ? 'blur-[2px] pointer-events-none opacity-70' : ''}>
        <header className="bg-white border-b border-[#E2E8F0]">
          <div className="max-w-[1200px] mx-auto px-4 lg:px-6 min-h-[74px] py-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <NexusLogo size={36} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                    Cổng Chủ trọ — Cập nhật trạng thái 1 chạm
                  </h1>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
                    {currentUser.fullName}
                  </span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Dữ liệu riêng tài khoản <strong className="text-[#0F172A]">{currentUser.email}</strong> ({summary.totalRooms} phòng) • Bật/tắt 1 chạm &amp; chốt lịch hẹn Zalo
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setProfileName(currentUser.fullName);
                  setProfileZalo(currentUser.zaloPhone || currentUser.phone);
                  setProfilePin('');
                  setSettingsOpen(true);
                }}
                className="h-9 sm:h-10 w-9 sm:w-auto sm:px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs sm:text-sm font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="Đổi SĐT Zalo & mã PIN nhanh"
              >
                <Settings className="w-4 h-4 text-[#0F766E]" />
                <span className="hidden sm:inline">Zalo &amp; PIN</span>
              </button>
              <button
                type="button"
                onClick={() => setPinLocked(true)}
                className="h-9 sm:h-10 w-9 sm:w-auto sm:px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs sm:text-sm font-semibold text-[#64748B] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="Khóa màn hình nhanh bằng PIN 4 số"
              >
                <Lock className="w-4 h-4" />
                <span className="hidden sm:inline">Khóa PIN</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="h-9 sm:h-10 w-9 sm:w-auto sm:px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="Về trang chủ"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Trang chủ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingRoom(null);
                  setModalOpen(true);
                }}
                className="h-9 sm:h-10 px-3.5 sm:px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm phòng mới</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 space-y-6">
          {currentUser.role === 'ADMIN' && rooms.length === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-amber-900">
                <strong>Tài khoản Admin ({currentUser.email})</strong> không đứng tên phòng cá nhân. Mỗi Chủ trọ quản lý danh sách phòng riêng của tài khoản đó; để xem và quản lý toàn bộ phòng hệ thống, hãy mở <strong>Trang Admin</strong>.
              </div>
              {onNavigateAdmin && (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="h-9 px-3.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Mở Trang Admin →
                </button>
              )}
            </div>
          )}
          {/* Landlord Trust & Accuracy Accountability Strip */}
          {trustStats && currentUser.role === 'LANDLORD' && (
            <section
              className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                trustStats.openReportCount > 0
                  ? 'bg-[#FEF2F2] border-[#FECACA]'
                  : 'bg-[#F0FDFA] border-[#CCFBF1]'
              }`}
            >
              <div className="flex items-center gap-3 text-xs sm:text-sm">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] font-extrabold text-[#0F766E]">
                  Uy tín Chủ trọ: {trustStats.trustScore}/100
                </span>
                <span className="text-[#334155]">
                  <strong>{trustStats.verifiedMatchCount}</strong> lượt khách xác nhận đúng tin •{' '}
                  <strong>{trustStats.penaltyCount}</strong> lần bị trừ uy tín
                </span>
              </div>
              {trustStats.openReportCount > 0 ? (
                <span className="text-xs font-extrabold text-[#DC2626]">
                  ⚠ Có {trustStats.openReportCount} phòng đang bị khách báo sai giá/trạng thái — hãy kiểm tra &amp; cập nhật ngay!
                </span>
              ) : (
                <span className="text-xs font-bold text-[#15803D]">
                  ✓ Dữ liệu sạch — duy trì cập nhật đúng giá &amp; trạng thái để giữ điểm uy tín cao
                </span>
              )}
            </section>
          )}
          {/* KPI Summary (2x2 on mobile, 4-col on desktop) */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveTab('rooms');
                setStatusTab('ALL');
              }}
              className={`bg-white rounded-xl border p-4 flex items-center justify-between text-left transition-all cursor-pointer ${
                activeTab === 'rooms' && statusTab === 'ALL'
                  ? 'border-[#0F766E] ring-2 ring-[#0F766E]/15'
                  : 'border-[#E2E8F0] hover:border-[#0F766E]/50'
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Phòng của bạn
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#0F172A]">{summary.totalRooms}</p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center">
                <Building className="w-5 h-5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('rooms');
                setStatusTab('AVAILABLE');
              }}
              className={`bg-white rounded-xl border p-4 flex items-center justify-between text-left transition-all cursor-pointer ${
                activeTab === 'rooms' && statusTab === 'AVAILABLE'
                  ? 'border-[#16A34A] ring-2 ring-[#16A34A]/15'
                  : 'border-[#BBF7D0] hover:border-[#16A34A]'
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                  Đang còn trống
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#16A34A]">
                  {summary.availableRooms}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('rooms');
                setStatusTab('BOOKED');
              }}
              className={`bg-white rounded-xl border p-4 flex items-center justify-between text-left transition-all cursor-pointer ${
                activeTab === 'rooms' && statusTab === 'BOOKED'
                  ? 'border-[#DC2626] ring-2 ring-[#DC2626]/15'
                  : 'border-[#FECACA] hover:border-[#DC2626]'
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C1C]">
                  Đã nhận cọc
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#DC2626]">
                  {summary.bookedRooms}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center">
                <XCircle className="w-5 h-5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('inquiries')}
              className={`bg-white rounded-xl border p-4 flex items-center justify-between text-left transition-all cursor-pointer ${
                activeTab === 'inquiries'
                  ? 'border-[#0068FF] ring-2 ring-[#0068FF]/15'
                  : 'border-[#BFDBFE] hover:border-[#0068FF]'
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0068FF]">
                  Lịch hẹn Zalo
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#0068FF]">{newLeadsCount}</p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#0068FF] flex items-center justify-center">
                <CalendarCheck className="w-5 h-5" />
              </div>
            </button>
          </section>

          {/* Main Tabs */}
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-[#E2E8F0] w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('rooms')}
              className={`h-9 px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeTab === 'rooms' ? 'bg-[#0F766E] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              Danh sách phòng · {rooms.length}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inquiries')}
              className={`h-9 px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'inquiries'
                  ? 'bg-[#0068FF] text-white'
                  : 'text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Khách hỏi Zalo &amp; Lịch hẹn · {inquiries.length}</span>
            </button>
          </div>

          {activeTab === 'rooms' ? (
            <>
              {/* Filter Toolbar */}
              <section className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { key: 'ALL', label: `Tất cả · ${summary.totalRooms}` },
                        { key: 'AVAILABLE', label: `Còn trống · ${summary.availableRooms}` },
                        { key: 'BOOKED', label: `Đã nhận cọc · ${summary.bookedRooms}` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusTab(tab.key)}
                        className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                          statusTab === tab.key
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] border border-[#E2E8F0]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Tìm mã #P102, khu vực..."
                        className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#0F766E] outline-none text-sm"
                      />
                      {searchTerm && (
                        <button
                          type="button"
                          onClick={() => setSearchTerm('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#334155] cursor-pointer"
                          aria-label="Xóa từ khóa"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMoreFilters((p) => !p)}
                      className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                        showMoreFilters || approvalTab !== 'ALL' || wardFilter !== 'ALL' || landmarkFilter !== 'ALL' || roomSort !== 'updated_desc'
                          ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#0F766E]/40'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Bộ lọc</span>
                    </button>
                  </div>
                </div>

                {showMoreFilters && (
                  <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#F1F5F9]">
                    <select
                      value={approvalTab}
                      onChange={(e) => setApprovalTab(e.target.value as 'ALL' | ApprovalStatus)}
                      className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                    >
                      <option value="ALL">Mọi kiểm duyệt</option>
                      <option value="APPROVED">Đã duyệt</option>
                      <option value="PENDING">Chờ Admin duyệt</option>
                      <option value="REJECTED">Bị từ chối</option>
                    </select>

                    <select
                      value={wardFilter}
                      onChange={(e) =>
                        setWardFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                      }
                      className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155] outline-none"
                    >
                      <option value="ALL">Tất cả khu vực</option>
                      {wards.map((w) => (
                        <option key={w.wardId} value={w.wardId}>
                          {w.name}
                        </option>
                      ))}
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

              {/* Mobile & Tablet 1-Tap Card List (< lg) */}
              <section className="lg:hidden space-y-3">
                {loading ? (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
                    Đang tải danh sách phòng...
                  </div>
                ) : filteredRooms.length === 0 ? (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
                    Chưa có phòng nào phù hợp.
                  </div>
                ) : (
                  filteredRooms.map((room) => {
                    const isAvail = room.status === 'AVAILABLE';
                    const isBusy = togglingId === room.roomId;
                    return (
                      <div
                        key={room.roomId}
                        className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3 shadow-2xs"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={room.primaryImageUrl}
                            alt=""
                            className="w-16 h-14 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-xs font-extrabold">
                                  {room.roomCode}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    room.approvalStatus === 'APPROVED'
                                      ? 'bg-[#DCFCE7] text-[#15803D]'
                                      : room.approvalStatus === 'PENDING'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-[#FEE2E2] text-[#B91C1C]'
                                  }`}
                                >
                                  {room.approvalStatus === 'APPROVED'
                                    ? 'Đã duyệt'
                                    : room.approvalStatus === 'PENDING'
                                    ? 'Chờ duyệt'
                                    : 'Từ chối'}
                                </span>
                              </div>
                              <span className="text-sm font-extrabold text-[#0F766E] shrink-0">
                                {formatPriceVnd(room.monthlyPrice)}
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-bold text-[#0F172A] line-clamp-1">
                              {room.title}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {room.wardName} • {formatDistance(room.distanceMeters)} • {formatRelativeTime(room.updatedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(room)}
                            className={`w-full h-10 rounded-xl font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                              isAvail ? 'bg-[#16A34A] text-white' : 'bg-[#DC2626] text-white'
                            }`}
                          >
                            <span>{isAvail ? 'Đang: Còn trống (Bấm đổi)' : 'Đang: Đã nhận cọc (Bấm mở)'}</span>
                          </button>
                          <div className="grid grid-cols-5 gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRefreshVerifiedTime(room)}
                              className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#16A34A] flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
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
                              className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0F766E] flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
                              title="Sửa"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateRoom(room)}
                              className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0F766E] flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
                              title="Nhân bản"
                            >
                              <CopyPlus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onViewRoom(room)}
                              className="h-9 rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0068FF] flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
                              title="Xem"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRoom(room)}
                              className="h-9 rounded-lg border border-[#E2E8F0] text-[#94A3B8] hover:text-[#DC2626] flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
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

              {/* Desktop Data Table (>= lg, 5 compact columns so right actions never clip!) */}
              <section className="hidden lg:block bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                {loading ? (
                  <div className="p-10 text-center text-sm text-[#64748B]">
                    Đang tải danh sách phòng...
                  </div>
                ) : filteredRooms.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#64748B]">
                    Chưa có phòng nào phù hợp. Bấm <strong>Thêm phòng mới</strong> để đăng tin.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                          <th className="py-2.5 px-2.5 xl:px-3">Mã</th>
                          <th className="py-2.5 px-2.5 xl:px-3">Phòng &amp; Thông số</th>
                          <th className="py-2.5 px-2.5 xl:px-3">Khu vực &amp; Giá</th>
                          <th className="py-2.5 px-2.5 xl:px-3">Trạng thái 1 chạm</th>
                          <th className="py-2.5 px-2.5 xl:px-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] text-sm">
                        {filteredRooms.map((room) => {
                          const isAvail = room.status === 'AVAILABLE';
                          const isBusy = togglingId === room.roomId;
                          return (
                            <tr key={room.roomId} className="hover:bg-[#F8FAFC]/80">
                              <td className="py-2.5 px-2.5 xl:px-3 font-extrabold text-[#0F172A] whitespace-nowrap">
                                <span className="px-2 py-1 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-xs">
                                  {room.roomCode}
                                </span>
                              </td>

                              <td className="py-2.5 px-2.5 xl:px-3 max-w-[230px] xl:max-w-[270px]">
                                <div className="flex items-center gap-2.5">
                                  <img
                                    src={room.primaryImageUrl}
                                    alt=""
                                    className="w-12 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#0F172A] truncate text-xs xl:text-sm">
                                      {room.title}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] truncate">
                                      {room.areaSqm}m² • {room.inquiryCount} hỏi Zalo •{' '}
                                      <span
                                        className={
                                          room.approvalStatus === 'APPROVED'
                                            ? 'text-[#15803D] font-semibold'
                                            : room.approvalStatus === 'PENDING'
                                            ? 'text-amber-700 font-semibold'
                                            : 'text-[#B91C1C] font-semibold'
                                        }
                                      >
                                        {room.approvalStatus === 'APPROVED'
                                          ? 'Đã duyệt'
                                          : room.approvalStatus === 'PENDING'
                                          ? 'Chờ duyệt'
                                          : 'Từ chối'}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-2.5 px-2.5 xl:px-3 max-w-[190px]">
                                <div className="font-bold text-[#0F766E] text-sm whitespace-nowrap">
                                  {formatPriceVnd(room.monthlyPrice)}
                                </div>
                                <div className="text-[11px] text-[#64748B] truncate">
                                  {room.wardName} • {room.landmarkShortName} ({formatDistance(room.distanceMeters)})
                                </div>
                              </td>

                              <td className="py-2.5 px-2.5 xl:px-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleStatus(room)}
                                  className={`inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border transition-all cursor-pointer disabled:opacity-60 ${
                                    isAvail
                                      ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D] hover:bg-[#BBF7D0]'
                                      : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FECACA]'
                                  }`}
                                >
                                  <span
                                    className={`relative inline-flex items-center h-4 w-7 px-0.5 shrink-0 rounded-full transition-colors ${
                                      isAvail ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                                        isAvail ? 'translate-x-3' : 'translate-x-0'
                                      }`}
                                    />
                                  </span>
                                  <span className="text-xs font-extrabold">
                                    {isAvail ? 'Còn trống' : 'Đã cọc'}
                                  </span>
                                </button>
                                <div className="text-[10px] text-[#94A3B8] mt-0.5 pl-1">
                                  {formatRelativeTime(room.updatedAt)}
                                </div>
                              </td>

                              <td className="py-2.5 px-2.5 xl:px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRefreshVerifiedTime(room)}
                                    className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#16A34A] hover:text-[#16A34A] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                                    title="Làm mới thời gian xác nhận phòng"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRoom(room);
                                      setModalOpen(true);
                                    }}
                                    className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                                    title="Sửa thông tin & đơn giá"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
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
                                    onClick={() => onViewRoom(room)}
                                    className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] hover:text-[#0068FF] text-[#475569] inline-flex items-center justify-center cursor-pointer"
                                    title="Xem trang chi tiết"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRoom(room)}
                                    className="w-8 h-8 rounded-lg border border-[#E2E8F0] hover:border-[#DC2626] hover:text-[#DC2626] text-[#94A3B8] inline-flex items-center justify-center cursor-pointer"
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
            </>
          ) : (
            /* TAB 2: ZALO INQUIRIES & AUTO-LOCK APPOINTMENT PIPELINE (EPICS Idea #6) */
            <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Quản lý khách hỏi Zalo &amp; lịch hẹn xem phòng
                  </h2>
                  <p className="text-xs text-[#64748B]">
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
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#334155] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {filteredInquiries.length === 0 ? (
                <p className="text-sm text-[#64748B] py-6 text-center">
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
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              inq.leadStatus === 'DEPOSITED'
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : inq.leadStatus === 'SCHEDULED'
                                ? 'bg-blue-50 text-[#0068FF]'
                                : inq.leadStatus === 'CANCELLED'
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-amber-50 text-amber-700'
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
                            className="h-9 px-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-blue-100 text-[#0068FF] text-xs font-bold cursor-pointer"
                          >
                            Hẹn xem phòng
                          </button>
                        )}
                        {inq.leadStatus !== 'DEPOSITED' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateLead(inq, 'DEPOSITED')}
                            className="h-9 px-3.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                          >
                            Xác nhận đã cọc &amp; Khóa phòng
                          </button>
                        )}
                        {inq.leadStatus !== 'CANCELLED' && inq.leadStatus !== 'DEPOSITED' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateLead(inq, 'CANCELLED')}
                            className="h-9 px-3 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-[#64748B] text-xs font-semibold cursor-pointer"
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
          )}
        </main>
      </div>

      {/* Quick PIN Lock Overlay */}
      {pinLocked && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-sm p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-[#0F172A]">Mở khóa nhanh bằng mã PIN</h2>
            <p className="mt-1 text-xs text-[#64748B]">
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
                className="mt-5 w-full h-11 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
              >
                Mở khóa
              </button>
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

      {/* Modal: Cài đặt Zalo & Quick PIN */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">Cài đặt Zalo &amp; Mã PIN nhanh</h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-[#64748B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Tên hiển thị Chủ trọ / Điều phối</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">SĐT Zalo mặc định nhận tin</label>
                <input
                  type="tel"
                  required
                  value={profileZalo}
                  onChange={(e) => setProfileZalo(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Mã PIN nhanh mới (4 chữ số — bỏ trống nếu giữ nguyên)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={profilePin}
                  onChange={(e) => setProfilePin(e.target.value.replace(/\D/g, ''))}
                  placeholder="VD: 2026"
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                >
                  {savingProfile ? 'Đang lưu...' : 'Lưu cài đặt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Thêm khách hẹn xem / đặt cọc ngoài web */}
      {leadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">Thêm khách hẹn xem / đặt cọc</h3>
              <button
                type="button"
                onClick={() => setLeadModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-[#64748B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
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
                      {r.roomCode} — {r.wardName} ({r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã cọc'})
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
    </div>
  );
}
