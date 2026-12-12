import { ArrowLeft, Bookmark, Check, Flag, History, Home, Settings, X, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  cancelCustomerInquiry,
  fetchCustomerInquiries,
  fetchCustomerReports,
  fetchSavedRooms,
  updateProfile,
} from '../../api';
import { RoomCard } from '../../components/RoomCard';
import type { AuthUser, CustomerInquiryItem, CustomerReportItem, Room } from '../../types';
import { formatMoney, formatPriceVnd, formatRelativeTime, isValidVnPhone } from '../../utils/format';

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
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState(currentUser?.fullName ?? '');
  const [profileZalo, setProfileZalo] = useState(currentUser?.zaloPhone || currentUser?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, iRes, rRes] = await Promise.all([
        fetchSavedRooms(),
        fetchCustomerInquiries(),
        fetchCustomerReports(),
      ]);
      setSavedRooms(sRes.items);
      setInquiries(iRes.items);
      setReports(rRes.items);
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

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 pb-16 space-y-8 relative">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-xs sm:text-sm font-semibold shadow-md flex items-center gap-2">
          <Check className="w-4 h-4 text-[#4ADE80]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B]">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1 hover:text-[#0F766E] font-medium cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </button>
          <span>&gt;</span>
          <span className="text-[#0F172A] font-bold">Không gian Khách thuê</span>
        </nav>

        <div className="flex items-center gap-2">
          {currentUser && (
            <button
              type="button"
              onClick={() => {
                setProfileName(currentUser.fullName);
                setProfileZalo(currentUser.zaloPhone || currentUser.phone);
                setProfileOpen(true);
              }}
              className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#0F766E] text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Hồ sơ &amp; SĐT ({currentUser.zaloPhone || currentUser.phone})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateDirectory}
            className="h-9 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Tìm thêm phòng</span>
          </button>
        </div>
      </div>

      {/* Saved Rooms */}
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
              {savedRooms.map((room) => (
                <RoomCard
                  key={room.roomId}
                  room={room}
                  onOpenDetail={onOpenDetail}
                  onQuickZalo={onQuickZalo}
                  onToggleSave={handleUnsave}
                />
              ))}
            </div>
          </>
        )}
      </section>

      {/* Zalo Inquiry History + Landlord Response Sync */}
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

      {/* Customer Submitted Reports Tracking */}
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
    </div>
  );
}
