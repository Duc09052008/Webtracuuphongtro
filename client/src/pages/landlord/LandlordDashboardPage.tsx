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
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  createLandlordRoom,
  deleteLandlordRoom,
  fetchLandlordRooms,
  toggleLandlordRoomStatus,
  updateInquiryLead,
  updateLandlordRoom,
  verifyQuickPin,
} from '../../api';
import { NexusLogo } from '../../components/Icons';
import type {
  Amenity,
  AuthUser,
  Landmark,
  LandlordInquiry,
  LeadStatus,
  Room,
  RoomStatus,
  RoomSummaryStats,
  UpsertRoomPayload,
  Ward,
} from '../../types';
import { formatDistance, formatMoney, formatPriceVnd, formatRelativeTime } from '../../utils/format';
import { LandlordRoomModal } from './LandlordRoomModal';

interface LandlordDashboardPageProps {
  currentUser: AuthUser;
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  onDataChanged: () => Promise<void>;
  onNavigateHome: () => void;
  onViewRoom: (room: Room) => void;
}

export function LandlordDashboardPage({
  currentUser,
  wards,
  landmarks,
  amenities,
  onDataChanged,
  onNavigateHome,
  onViewRoom,
}: LandlordDashboardPageProps) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [summary, setSummary] = useState<RoomSummaryStats>({
    totalRooms: 0,
    availableRooms: 0,
    bookedRooms: 0,
  });
  const [inquiries, setInquiries] = useState<LandlordInquiry[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'rooms' | 'inquiries'>('rooms');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusTab, setStatusTab] = useState<'ALL' | RoomStatus>('ALL');
  const [wardFilter, setWardFilter] = useState<number | 'ALL'>('ALL');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; undoRoom?: Room } | null>(null);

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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyRooms();
  }, []);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (statusTab !== 'ALL' && r.status !== statusTab) return false;
      if (wardFilter !== 'ALL' && r.wardId !== wardFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          r.roomCode.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.wardName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rooms, statusTab, wardFilter, searchTerm]);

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

  const handleUpdateLead = async (inq: LandlordInquiry, nextStatus: LeadStatus) => {
    const res = await updateInquiryLead(inq.inquiryId, nextStatus);
    await Promise.all([loadMyRooms(), onDataChanged()]);
    if (res.autoBooked) {
      showToast(`Đã xác nhận cọc! Phòng ${res.roomCode} tự động chuyển sang Đã nhận cọc.`);
    } else {
      showToast(`Đã cập nhật trạng thái khách hỏi phòng ${inq.roomCode}`);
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
                  Bật/tắt phòng trống, quản lý đơn giá điện nước &amp; chốt lịch hẹn Zalo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPinLocked(true)}
                className="h-9 sm:h-10 px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#64748B] inline-flex items-center gap-1.5 cursor-pointer"
                title="Khóa màn hình nhanh bằng PIN 4 số"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Khóa PIN nhanh</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="h-9 sm:h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-semibold text-[#334155] inline-flex items-center gap-1.5 cursor-pointer"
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
                className="h-9 sm:h-10 px-3.5 sm:px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm phòng mới</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 space-y-6">
          {/* KPI Summary (Clickable quick filters) */}
          <section className="grid grid-cols-1 sm:grid-cols-4 gap-4">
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
              <section className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm mã phòng #P102 hoặc khu vực..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>
              </section>

              {/* Mobile-First 1-Tap Card List (< md) */}
              <section className="md:hidden space-y-3">
                {filteredRooms.map((room) => {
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
                            <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-xs font-extrabold">
                              {room.roomCode}
                            </span>
                            <span className="text-sm font-extrabold text-[#0F766E]">
                              {formatPriceVnd(room.monthlyPrice)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-[#0F172A] line-clamp-1">
                            {room.title}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {room.wardName} • {formatDistance(room.distanceMeters)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleStatus(room)}
                          className={`flex-1 h-11 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                            isAvail
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-[#DC2626] text-white'
                          }`}
                        >
                          <span>{isAvail ? 'Đang: Còn trống (Bấm đổi)' : 'Đang: Đã nhận cọc (Bấm mở)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoom(room);
                            setModalOpen(true);
                          }}
                          className="h-11 w-11 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>

              {/* Desktop Data Table (>= md) */}
              <section className="hidden md:block bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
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
                          <th className="py-3.5 px-4">Mã phòng</th>
                          <th className="py-3.5 px-4">Ảnh &amp; Tên phòng</th>
                          <th className="py-3.5 px-4">Khu vực / Khoảng cách</th>
                          <th className="py-3.5 px-4">Giá &amp; Kiểm duyệt</th>
                          <th className="py-3.5 px-4">Trạng thái 1 chạm</th>
                          <th className="py-3.5 px-4">Cập nhật</th>
                          <th className="py-3.5 px-4 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] text-sm">
                        {filteredRooms.map((room) => {
                          const isAvail = room.status === 'AVAILABLE';
                          const isBusy = togglingId === room.roomId;
                          return (
                            <tr key={room.roomId} className="hover:bg-[#F8FAFC]/80">
                              <td className="py-3.5 px-4 font-extrabold text-[#0F172A] whitespace-nowrap">
                                <span className="px-2.5 py-1 rounded-md bg-[#F1F5F9] border border-[#E2E8F0]">
                                  {room.roomCode}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 max-w-[270px]">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={room.primaryImageUrl}
                                    alt=""
                                    className="w-14 h-10 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#0F172A] truncate">
                                      {room.title}
                                    </p>
                                    <p className="text-xs text-[#64748B]">
                                      {room.areaSqm}m² • {room.inquiryCount} lượt hỏi Zalo
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="font-medium text-[#334155]">{room.wardName}</div>
                                <div className="text-xs text-[#64748B]">
                                  {room.landmarkShortName} • {formatDistance(room.distanceMeters)}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="font-bold text-[#0F766E]">
                                  {formatPriceVnd(room.monthlyPrice)}
                                </div>
                                <span
                                  className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    room.approvalStatus === 'APPROVED'
                                      ? 'bg-[#DCFCE7] text-[#15803D]'
                                      : room.approvalStatus === 'PENDING'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-[#FEE2E2] text-[#B91C1C]'
                                  }`}
                                >
                                  {room.approvalStatus === 'APPROVED'
                                    ? 'Đã duyệt hiển thị'
                                    : room.approvalStatus === 'PENDING'
                                    ? 'Chờ Admin duyệt'
                                    : 'Bị từ chối'}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleStatus(room)}
                                  className={`inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full border transition-all cursor-pointer disabled:opacity-60 ${
                                    isAvail
                                      ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D] hover:bg-[#BBF7D0]'
                                      : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FECACA]'
                                  }`}
                                >
                                  <span
                                    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                                      isAvail ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 mt-0.5 rounded-full bg-white shadow transition-transform ${
                                        isAvail ? 'translate-x-4.5' : 'translate-x-0.5'
                                      }`}
                                    />
                                  </span>
                                  <span className="text-xs font-extrabold">
                                    {isAvail ? 'Còn trống' : 'Đã nhận cọc'}
                                  </span>
                                </button>
                              </td>

                              <td className="py-3.5 px-4 text-xs text-[#64748B] whitespace-nowrap">
                                {formatRelativeTime(room.updatedAt)}
                              </td>

                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRoom(room);
                                      setModalOpen(true);
                                    }}
                                    className="p-2 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-[#475569] cursor-pointer"
                                    title="Sửa thông tin & đơn giá"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicateRoom(room)}
                                    className="p-2 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] text-[#475569] cursor-pointer"
                                    title="Nhân bản nhanh thành phòng mới"
                                  >
                                    <CopyPlus className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onViewRoom(room)}
                                    className="p-2 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] hover:text-[#0068FF] text-[#475569] cursor-pointer"
                                    title="Xem trang chi tiết"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRoom(room)}
                                    className="p-2 rounded-lg border border-[#E2E8F0] hover:border-[#DC2626] hover:text-[#DC2626] text-[#94A3B8] cursor-pointer"
                                    title="Xóa phòng"
                                  >
                                    <Trash2 className="w-4 h-4" />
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
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Quản lý khách hỏi Zalo &amp; lịch hẹn xem phòng
                </h2>
                <p className="text-xs text-[#64748B]">
                  Khi bấm <strong>Xác nhận đã cọc</strong> trên lịch hẹn, hệ thống tự động khóa trạng thái phòng sang <strong>Đã nhận cọc</strong> để không làm khách sau mất công đi xem.
                </p>
              </div>

              {inquiries.length === 0 ? (
                <p className="text-sm text-[#64748B] py-6 text-center">
                  Chưa có lượt khách bấm Zalo nào gần đây.
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {inquiries.map((inq) => (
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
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
          onClose={() => setModalOpen(false)}
          onSave={handleSaveRoom}
        />
      )}
    </div>
  );
}
