import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  Copy,
  Flag,
  History,
  Home,
  KeyRound,
  Pencil,
  QrCode,
  Receipt,
  Settings,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  cancelCustomerInquiry,
  fetchCustomerInquiries,
  fetchCustomerReports,
  fetchCustomerTenancy,
  fetchSavedRooms,
  updateProfile,
} from '../../api';
import { ChangePasswordModal } from '../../components/ChangePasswordModal';
import { RoomCard } from '../../components/RoomCard';
import type {
  AuthUser,
  CustomerInquiryItem,
  CustomerReportItem,
  CustomerTenancyLease,
  MonthlyBill,
  Room,
} from '../../types';
import {
  buildVietQrUrl,
  daysUntilDate,
  formatMoney,
  formatPriceVnd,
  formatRelativeTime,
  isValidVnPhone,
  VIET_BANKS,
} from '../../utils/format';

interface SavedRoomsPageProps {
  currentUser?: AuthUser | null;
  onUserUpdated?: (user: AuthUser) => void;
  onNavigateHome: () => void;
  onNavigateDirectory: () => void;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
  onToggleSave: (room: Room) => Promise<void>;
}

export function SavedRoomsPage({
  currentUser,
  onUserUpdated,
  onNavigateHome,
  onNavigateDirectory,
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
}: SavedRoomsPageProps) {
  const [savedRooms, setSavedRooms] = useState<Room[]>([]);
  const [inquiries, setInquiries] = useState<CustomerInquiryItem[]>([]);
  const [reports, setReports] = useState<CustomerReportItem[]>([]);
  const [leases, setLeases] = useState<CustomerTenancyLease[]>([]);
  const [bills, setBills] = useState<MonthlyBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [qrBillModal, setQrBillModal] = useState<{ bill: MonthlyBill; lease: CustomerTenancyLease } | null>(null);
  const [profileName, setProfileName] = useState(currentUser?.fullName ?? '');
  const [profileZalo, setProfileZalo] = useState(currentUser?.zaloPhone || currentUser?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'saved' | 'tenancy' | 'inquiries' | 'reports' | 'profile'>('overview');

  const notesStorageKey = `nexus_saved_notes_${currentUser?.userId ?? 'guest'}`;
  const [roomNotes, setRoomNotes] = useState<Record<number, string>>(() => {
    try {
      const raw = localStorage.getItem(notesStorageKey);
      return raw ? (JSON.parse(raw) as Record<number, string>) : {};
    } catch {
      return {};
    }
  });
  const [editingNoteRoomId, setEditingNoteRoomId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const handleSaveRoomNote = (roomId: number) => {
    const trimmed = noteDraft.trim();
    const next = { ...roomNotes };
    if (trimmed) next[roomId] = trimmed;
    else delete next[roomId];
    setRoomNotes(next);
    try {
      localStorage.setItem(notesStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
    setEditingNoteRoomId(null);
    showToast(trimmed ? 'Đã lưu ghi chú cá nhân cho phòng' : 'Đã xóa ghi chú phòng');
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, iRes, rRes, tRes] = await Promise.all([
        fetchSavedRooms(),
        fetchCustomerInquiries(),
        fetchCustomerReports(),
        fetchCustomerTenancy().catch(() => ({ leases: [], bills: [] })),
      ]);
      setSavedRooms(sRes.items);
      setInquiries(iRes.items);
      setReports(rRes.items);
      setLeases(tRes.leases ?? []);
      setBills(tRes.bills ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.userId]);

  const handleUnsave = async (room: Room) => {
    await onToggleSave(room);
    setSavedRooms((prev) => prev.filter((r) => r.roomId !== room.roomId));
  };

  const handleCancelInquiry = async (inq: CustomerInquiryItem) => {
    if (!window.confirm(`Xác nhận hủy lịch hẹn xem "${inq.title || inq.wardName}"?`)) return;
    try {
      await cancelCustomerInquiry(inq.inquiryId);
      setInquiries((prev) =>
        prev.map((x) =>
          x.inquiryId === inq.inquiryId
            ? {
                ...x,
                leadStatus: 'CANCELLED',
                appointmentNote: 'Khách thuê đã chủ động hủy lịch hẹn qua web',
              }
            : x
        )
      );
      showToast(`Đã hủy lịch hẹn xem phòng tại ${inq.wardName} và thông báo tới chủ trọ.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể hủy lịch hẹn');
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidVnPhone(profileZalo)) {
      showToast('Số Zalo phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateProfile({
        fullName: profileName.trim(),
        zaloPhone: profileZalo.trim(),
      });
      onUserUpdated?.(res.user);
      setProfileOpen(false);
      showToast('Đã cập nhật thông tin Khách thuê.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật hồ sơ');
    } finally {
      setSavingProfile(false);
    }
  };

  const unpaidBillsCount = bills.filter((b) => !b.isPaid).length;
  const userInitial = (currentUser?.fullName?.trim().split(/\s+/).pop()?.[0] ?? 'K').toUpperCase();

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 pb-24 space-y-6 relative">
      {toast && (
        <div className="fixed bottom-20 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-xs sm:text-sm font-semibold shadow-lg flex items-center gap-2">
          <Check className="w-4 h-4 text-[#4ADE80]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Executive Customer Profile Banner */}
      <section className="nexus-console-header rounded-2xl p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 text-white text-xl font-extrabold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-white">
                  {currentUser?.fullName || 'Tài khoản Khách thuê'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-emerald-100 text-[11px] font-bold">
                  Khách thuê xác thực
                </span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-200/90">
                {currentUser?.email} • Zalo: <strong>{currentUser?.zaloPhone || currentUser?.phone || 'Chưa cập nhật'}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="nexus-btn h-9 px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Chỉnh sửa hồ sơ</span>
            </button>
            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="nexus-btn h-9 px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Đổi mật khẩu</span>
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="nexus-btn h-9 px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Trang chủ</span>
            </button>
            <button
              type="button"
              onClick={onNavigateDirectory}
              className="nexus-btn h-9 px-3.5 rounded-xl bg-white text-[#0B1220] hover:bg-emerald-50 inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Tìm thêm phòng</span>
            </button>
          </div>
        </div>

        {/* 4 Personal Quick Metrics */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('tenancy')}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-200 font-medium">Phòng đang thuê</div>
            <div className="mt-0.5 text-lg font-extrabold text-white nexus-num">
              {leases.length}{' '}
              {unpaidBillsCount > 0 && (
                <span className="text-xs font-semibold text-amber-300">({unpaidBillsCount} HĐ chờ trả)</span>
              )}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-200 font-medium">Phòng đã lưu</div>
            <div className="mt-0.5 text-lg font-extrabold text-[#4ADE80] nexus-num">{savedRooms.length} phòng</div>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inquiries')}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-200 font-medium">Lịch hẹn xem phòng</div>
            <div className="mt-0.5 text-lg font-extrabold text-sky-300 nexus-num">{inquiries.length} lịch</div>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-200 font-medium">Phản ánh sai tin</div>
            <div className="mt-0.5 text-lg font-extrabold text-white nexus-num">{reports.length} phiếu</div>
          </button>
        </div>
      </section>

      {/* Clean Customer Hub Tab Bar */}
      <div className="nexus-surface rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'overview', label: 'Tổng quan', icon: Home },
            { id: 'saved', label: `Phòng đã lưu (${savedRooms.length})`, icon: Bookmark },
            { id: 'tenancy', label: `Phòng thuê & Hóa đơn (${bills.length})`, icon: Receipt },
            { id: 'inquiries', label: `Lịch hẹn (${inquiries.length})`, icon: History },
            { id: 'reports', label: `Phản ánh (${reports.length})`, icon: Flag },
            { id: 'profile', label: 'Hồ sơ & Bảo mật', icon: User },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`nexus-btn shrink-0 h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#0D6E66] to-[#0F766E] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline Profile & Security Tab */}
      {activeTab === 'profile' && currentUser && (
        <section className="nexus-surface rounded-2xl p-6 max-w-2xl space-y-5">
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">Thông tin cá nhân &amp; Bảo mật tài khoản</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Cập nhật họ tên và SĐT Zalo để tự động đồng bộ hợp đồng thuê &amp; hóa đơn VietQR từ chủ trọ
            </p>
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#0D6E66] outline-none text-sm font-medium text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">Số điện thoại / Zalo</label>
                <input
                  type="tel"
                  required
                  value={profileZalo}
                  onChange={(e) => setProfileZalo(e.target.value)}
                  placeholder="09xxxxxxxx"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#0D6E66] outline-none text-sm font-medium text-[#0F172A]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1.5">Email đăng nhập</label>
              <input
                type="email"
                disabled
                value={currentUser.email}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="nexus-btn h-10 px-5 rounded-xl bg-[#0D6E66] hover:bg-[#09564F] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
              >
                {savingProfile ? 'Đang lưu...' : 'Lưu thông tin cá nhân'}
              </button>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                className="nexus-btn h-10 px-4 rounded-xl border border-slate-300 hover:border-[#0D6E66] text-slate-700 hover:text-[#0D6E66] text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>Đổi mật khẩu đăng nhập</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Compact Notification Summary Strip */}
      {(() => {
        const unpaidCount = bills.filter((b) => !b.isPaid).length;
        const scheduledCount = inquiries.filter((i) => i.leadStatus === 'SCHEDULED').length;
        const resolvedReportCount = reports.filter((r) => r.reportStatus === 'RESOLVED').length;
        if (unpaidCount === 0 && scheduledCount === 0 && resolvedReportCount === 0) return null;
        return (
          <div className="rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] px-4 py-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#115E59]">
            <Bell className="w-4 h-4 text-[#0F766E] shrink-0" />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {unpaidCount > 0 && (
                <span>
                  • Bạn có <strong className="text-[#DC2626]">{unpaidCount} hóa đơn tiền trọ</strong> chờ thanh toán
                </span>
              )}
              {scheduledCount > 0 && (
                <span>
                  • Chủ trọ đã xác nhận <strong className="text-[#004EC4]">{scheduledCount} lịch hẹn xem phòng</strong>
                </span>
              )}
              {resolvedReportCount > 0 && (
                <span>
                  • Admin đã phản hồi <strong>{resolvedReportCount} báo cáo</strong> của bạn
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* Active Tenancy & Monthly Bills (Two-Way Sync with Landlord) */}
      {(activeTab === 'overview' || activeTab === 'tenancy') && (leases.length > 0 || bills.length > 0 || activeTab === 'tenancy') && (
        <section className="bg-white rounded-2xl border border-[#CBD5E1] p-6 space-y-5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Phòng đang thuê &amp; Hóa đơn hàng tháng · {leases.length} phòng
              </h2>
              <p className="text-xs text-[#64748B]">
                Tự động đồng bộ từ Chủ trọ theo SĐT đăng ký của bạn ({currentUser?.phone}) — hỗ trợ quét VietQR thanh toán
              </p>
            </div>
          </div>

          {leases.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {leases.map((lease) => {
                const daysLeft = daysUntilDate(lease.leaseEndDate);
                return (
                  <div key={lease.tenantLeaseId} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#DCFCE7] text-[#15803D]">
                          {lease.roomCode} · Đang ở
                        </span>
                        <h3 className="mt-1 text-sm font-extrabold text-[#0F172A]">{lease.roomTitle}</h3>
                        <p className="text-xs text-[#64748B]">{lease.address}</p>
                      </div>
                      <span className="text-sm font-extrabold text-[#0F766E] whitespace-nowrap">
                        {formatPriceVnd(lease.monthlyPrice)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-[#334155] pt-2 border-t border-[#E2E8F0]">
                      <div>Ngày vào: <strong>{lease.moveInDate}</strong></div>
                      <div>
                        Hết hạn HĐ:{' '}
                        <strong className={daysLeft !== null && daysLeft <= 30 ? 'text-[#DC2626]' : ''}>
                          {lease.leaseEndDate || 'Chưa đặt'}
                          {daysLeft !== null && daysLeft <= 30 && daysLeft >= 0 ? ` (còn ${daysLeft} ngày)` : ''}
                        </strong>
                      </div>
                      <div>Tiền cọc giữ: <strong>{formatMoney(lease.depositPaid)}</strong></div>
                      <div>Điện/Nước chốt: <strong>{lease.lastElecIndex} kWh · {lease.lastWaterIndex}</strong></div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] text-xs">
                      <span className="text-[#475569]">Chủ trọ: <strong>{lease.landlordName}</strong></span>
                      {lease.landlordZalo && (
                        <a
                          href={`https://zalo.me/${lease.landlordZalo}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1 rounded-lg bg-[#0068FF] hover:bg-[#0055D4] text-white font-bold"
                        >
                          Nhắn Zalo chủ ({lease.landlordZalo})
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {bills.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold text-[#334155] uppercase tracking-wide">
                Phiếu thu tiền trọ điện nước ({bills.length})
              </div>
              <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-xl overflow-hidden">
                {bills.map((bill) => {
                  const matchedLease = leases.find((l) => l.roomId === bill.roomId);
                  const canVietQr = Boolean(matchedLease?.bankBin && matchedLease?.bankAccountNo);
                  return (
                    <div key={bill.billId} className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#0F172A]">
                            {bill.roomCode} · Tháng {bill.billingMonth}
                          </span>
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                              bill.isPaid ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {bill.isPaid ? 'Đã thanh toán' : 'Chờ thanh toán'}
                          </span>
                        </div>
                        <div className="text-xs text-[#475569]">
                          Tiền phòng {formatMoney(bill.baseRent)} + Điện ({bill.oldElec}→{bill.newElec}) {formatMoney(bill.elecAmount)} + Nước {formatMoney(bill.waterAmount)}
                          {bill.fixedFees > 0 ? ` + Dịch vụ ${formatMoney(bill.fixedFees)}` : ''}
                          {bill.extraFee > 0 ? ` + Phát sinh ${formatMoney(bill.extraFee)}` : ''}
                        </div>
                        {bill.note && <div className="text-xs text-[#64748B]">Ghi chú: {bill.note}</div>}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-[11px] text-[#64748B]">Tổng cộng</div>
                          <div className="text-base font-extrabold text-[#0F766E]">{formatMoney(bill.totalAmount)}</div>
                        </div>
                        {!bill.isPaid && canVietQr && matchedLease && (
                          <button
                            type="button"
                            onClick={() => setQrBillModal({ bill, lease: matchedLease })}
                            className="h-9 px-3 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <QrCode className="w-4 h-4" />
                            <span>Quét VietQR</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Saved Rooms */}
      {(activeTab === 'overview' || activeTab === 'saved') && (
      <section>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-9 h-9 rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center">
            <Bookmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Phòng trọ bạn đã lưu · {savedRooms.length}
            </h1>
            <p className="text-xs text-[#64748B]">
              Theo dõi trạng thái Còn trống / Đã nhận cọc theo thời gian thực để không mất công đi xem
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-56 rounded-2xl bg-slate-200" />
        ) : savedRooms.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center">
            <p className="text-sm font-bold text-[#0F172A]">Bạn chưa lưu phòng trọ nào</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Bấm biểu tượng trái tim trên bất kỳ thẻ phòng nào để lưu so sánh nhanh.
            </p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="nexus-btn h-9 px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Trang chủ</span>
            </button>
            <button
              type="button"
              onClick={onNavigateDirectory}
              className="mt-4 h-10 px-5 rounded-lg bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
            >
              Khám phá danh sách phòng
            </button>
          </div>
        ) : (
          <>
            <h2 className="sr-only">Danh sách phòng đã lưu</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {savedRooms.map((room) => {
                const savedNote = roomNotes[room.roomId] ?? '';
                const isEditingNote = editingNoteRoomId === room.roomId;
                return (
                  <div key={room.roomId} className="flex flex-col gap-2">
                    <RoomCard
                      room={room}
                      onOpenDetail={onOpenDetail}
                      onQuickZalo={onQuickZalo}
                      onToggleSave={handleUnsave}
                    />
                    <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs">
                      {isEditingNote ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveRoomNote(room.roomId);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="VD: Gần cổng sau, hẹn xem T7..."
                            maxLength={140}
                            autoFocus
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-slate-300 focus:border-[#0D6E66] outline-none text-xs text-[#0F172A]"
                          />
                          <button
                            type="submit"
                            className="h-8 px-2.5 rounded-lg bg-[#0D6E66] text-white font-bold cursor-pointer shrink-0"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteRoomId(null)}
                            className="h-8 px-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer shrink-0"
                          >
                            Hủy
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className={savedNote ? 'text-[#0F172A] font-medium line-clamp-1' : 'text-slate-400 italic'}>
                            {savedNote || 'Thêm ghi chú cá nhân để so sánh...'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteRoomId(room.roomId);
                              setNoteDraft(savedNote);
                            }}
                            className="inline-flex items-center gap-1 text-[#0D6E66] font-bold hover:underline shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{savedNote ? 'Sửa' : 'Ghi chú'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
      )}

      {/* Zalo Inquiry History + Landlord Response Sync */}
      {(activeTab === 'overview' || activeTab === 'inquiries') && (
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <History className="w-5 h-5 text-[#0068FF]" />
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Lịch sử kết nối &amp; Lịch hẹn xem phòng · {inquiries.length}
            </h2>
            <p className="text-xs text-[#64748B]">
              Cập nhật trực tiếp trạng thái xác nhận và ghi chú giờ hẹn từ Chủ trọ
            </p>
          </div>
        </div>

        {inquiries.length === 0 ? (
          <p className="text-xs text-[#64748B]">Chưa có lượt liên hệ Zalo nào được ghi nhận.</p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {inquiries.map((inq) => (
              <div key={inq.inquiryId} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F172A]">{inq.title}</span>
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
                        ? 'Chủ đã chốt lịch hẹn'
                        : inq.leadStatus === 'CANCELLED'
                        ? 'Đã hủy lịch'
                        : inq.appointmentNote?.includes('Hẹn xem')
                        ? 'Đã gửi lịch · Chờ chủ xác nhận'
                        : 'Đang chờ chủ phản hồi'}
                    </span>
                  </div>
                  <div className="text-xs text-[#475569]">
                    Ghi chú lịch hẹn: <strong>{inq.appointmentNote || 'Khách bấm liên hệ tư vấn qua web'}</strong>
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {inq.wardName} • Giá gốc {formatPriceVnd(inq.monthlyPrice)}
                    {inq.estimatedMonthlyTotal
                      ? ` • Dự toán trọn gói ~${formatMoney(inq.estimatedMonthlyTotal)}/tháng`
                      : ''}
                    {' • '}
                    {formatRelativeTime(inq.createdAt)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      inq.status === 'AVAILABLE'
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-[#FEE2E2] text-[#B91C1C]'
                    }`}
                  >
                    {inq.status === 'AVAILABLE' ? 'Phòng còn trống' : 'Phòng đã cọc'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenDetail({ roomId: inq.roomId, roomCode: inq.roomCode } as Room)}
                    className="h-8 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-bold text-[#334155] cursor-pointer"
                  >
                    Xem phòng
                  </button>
                  {(inq.leadStatus === 'NEW' || inq.leadStatus === 'SCHEDULED') && (
                    <button
                      type="button"
                      onClick={() => handleCancelInquiry(inq)}
                      className="h-8 px-3 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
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

      {/* Customer Submitted Reports Tracking */}
      {(activeTab === 'overview' || activeTab === 'reports') && (
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <Flag className="w-5 h-5 text-[#DC2626]" />
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Phản ánh sai tin bạn đã gửi · {reports.length}
            </h2>
            <p className="text-xs text-[#64748B]">
              Theo dõi kết quả Admin kiểm tra khi bạn tố cáo phòng sai giá hoặc hết phòng
            </p>
          </div>
        </div>
        {reports.length === 0 ? (
          <p className="text-xs text-[#64748B]">Bạn chưa gửi báo cáo sai lệch nào.</p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {reports.map((rep) => (
              <div key={rep.reportId} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F172A]">{rep.roomTitle}</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626]">
                      {rep.reason}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        rep.reportStatus === 'OPEN'
                          ? 'bg-amber-100 text-amber-800'
                          : rep.resolutionType === 'VIOLATION_PENALIZED'
                          ? 'bg-red-100 text-[#DC2626]'
                          : 'bg-[#DCFCE7] text-[#15803D]'
                      }`}
                    >
                      {rep.reportStatus === 'OPEN'
                        ? 'Chờ Admin xác minh'
                        : rep.resolutionType === 'VIOLATION_PENALIZED'
                        ? 'Đã phạt chủ (-15đ uy tín) & xử lý'
                        : 'Admin đã xác minh xong'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mt-1">
                    {rep.details || rep.roomTitle} • {formatRelativeTime(rep.createdAt)}
                  </p>
                </div>
                {rep.roomApprovalStatus === 'REJECTED' ? (
                  <span className="h-8 px-3 rounded-lg bg-slate-100 border border-[#E2E8F0] text-xs font-semibold text-[#475569] inline-flex items-center">
                    Tin đã bị ẩn
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenDetail({ roomId: rep.roomId, roomCode: rep.roomCode } as Room)}
                    className="h-8 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-bold text-[#334155] cursor-pointer"
                  >
                    Xem chi tiết
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Customer Profile Modal */}
      {profileOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">Cập nhật Hồ sơ Khách thuê</h3>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-[#64748B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">SĐT Zalo liên hệ hẹn xem *</label>
                <input
                  type="tel"
                  required
                  value={profileZalo}
                  onChange={(e) => setProfileZalo(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                >
                  {savingProfile ? 'Đang lưu...' : 'Lưu thông tin'}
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

      {qrBillModal && (() => {
        const { bill, lease } = qrBillModal;
        const addInfo = `TIEN TRO ${bill.roomCode.replace('#', '')} T${bill.billingMonth}`;
        const qrUrl = buildVietQrUrl(
          lease.bankBin,
          lease.bankAccountNo,
          lease.bankAccountName || lease.landlordName,
          bill.totalAmount,
          addInfo
        );
        const bankLabel = VIET_BANKS.find((b) => b.bin === lease.bankBin)?.label ?? lease.bankBin;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-xl w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-[#0F766E]" />
                  <h3 className="text-base font-extrabold text-[#0F172A]">
                    Thanh toán VietQR · {bill.roomCode} ({bill.billingMonth})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setQrBillModal(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-[#64748B] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 text-center space-y-3">
                {qrUrl && (
                  <img
                    src={qrUrl}
                    alt="Mã VietQR thanh toán tiền trọ"
                    className="w-64 max-w-full mx-auto rounded-xl border border-[#E2E8F0]"
                  />
                )}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-left text-xs space-y-1 text-[#334155]">
                  <div>Ngân hàng: <strong>{bankLabel}</strong></div>
                  <div>Số TK: <strong>{lease.bankAccountNo}</strong> ({lease.bankAccountName || lease.landlordName})</div>
                  <div>Số tiền: <strong className="text-[#0F766E]">{formatMoney(bill.totalAmount)}</strong></div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span>Nội dung: <strong>{addInfo}</strong></span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(addInfo).catch(() => {});
                        showToast('Đã sao chép nội dung chuyển khoản');
                      }}
                      className="px-2 py-1 rounded-md border border-[#CBD5E1] bg-white hover:border-[#0F766E] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Chép
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Sau khi chuyển khoản, hãy chụp biên lai gửi Zalo cho chủ trọ để xác nhận đã đóng tiền.
                </p>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
