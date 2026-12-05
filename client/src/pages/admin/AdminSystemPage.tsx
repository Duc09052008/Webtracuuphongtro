import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Eye,
  Flag,
  MessageCircle,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  fetchAdminOverview,
  resolveReport,
  toggleLandlordRoomStatus,
  updateRoomApproval,
  updateUserStatus,
} from '../../api';
import { NexusLogo } from '../../components/Icons';
import type { AdminOverviewResponse, ApprovalStatus, AuthUser, Room } from '../../types';
import { formatPriceVnd, formatRelativeTime } from '../../utils/format';

interface AdminSystemPageProps {
  currentUser: AuthUser;
  onDataChanged: () => Promise<void>;
  onNavigateHome: () => void;
  onViewRoom: (room: Room) => void;
}

type AdminTab = 'rooms' | 'users' | 'reports' | 'logs';

export function AdminSystemPage({
  currentUser,
  onDataChanged,
  onNavigateHome,
  onViewRoom,
}: AdminSystemPageProps) {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>('rooms');
  const [approvalFilter, setApprovalFilter] = useState<'ALL' | ApprovalStatus>('ALL');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await fetchAdminOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleApproval = async (roomId: number, status: ApprovalStatus) => {
    await updateRoomApproval(roomId, status);
    await Promise.all([loadOverview(), onDataChanged()]);
    showToast(`Đã cập nhật kiểm duyệt phòng: ${status}`);
  };

  const handleToggleRoomAvailability = async (room: Room) => {
    const next = room.status === 'AVAILABLE' ? 'BOOKED' : 'AVAILABLE';
    await toggleLandlordRoomStatus(room.roomId, next, 'Admin hệ thống điều chỉnh trạng thái');
    await Promise.all([loadOverview(), onDataChanged()]);
    showToast(`Đã đổi trạng thái ${room.roomCode} sang ${next === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc'}`);
  };

  const handleToggleUserActive = async (userId: number, currentActive: boolean) => {
    try {
      await updateUserStatus(userId, { isActive: !currentActive });
      await loadOverview();
      showToast(!currentActive ? 'Đã mở khóa tài khoản' : 'Đã tạm khóa tài khoản');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản');
    }
  };

  const handleToggleUserVerified = async (userId: number, currentVerified: boolean) => {
    await updateUserStatus(userId, { isVerified: !currentVerified });
    await Promise.all([loadOverview(), onDataChanged()]);
    showToast(!currentVerified ? 'Đã cấp huy hiệu Chủ trọ xác thực' : 'Đã gỡ huy hiệu xác thực');
  };

  const handleResolveReport = async (reportId: number) => {
    await resolveReport(reportId, 'RESOLVED');
    await loadOverview();
    showToast('Đã đánh dấu xử lý báo cáo');
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm font-semibold text-[#64748B]">
        Đang tải bảng điều khiển Quản trị viên hệ thống...
      </div>
    );
  }

  const visibleRooms =
    approvalFilter === 'ALL'
      ? data.rooms
      : data.rooms.filter((r) => r.approvalStatus === approvalFilter);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Admin Header */}
      <header className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-[1200px] mx-auto px-4 lg:px-6 h-[74px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <NexusLogo size={36} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold">
                  Nexus Admin — Quản trị hệ thống &amp; Kiểm duyệt tin
                </h1>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#14B8A6]/20 text-[#5EEAD4] border border-[#14B8A6]/40">
                  {currentUser.fullName}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Toàn quyền duyệt tin đăng chủ trọ, quản lý tài khoản &amp; xử lý phản ánh
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNavigateHome}
            className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Xem trang khách</span>
          </button>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-4 lg:px-6 py-7 space-y-6">
        {/* System KPI Grid */}
        <section className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
          {[
            { label: 'Tổng phòng', val: data.stats.totalRooms, color: 'text-[#0F172A]', onClick: () => { setTab('rooms'); setApprovalFilter('ALL'); } },
            { label: 'Chờ duyệt', val: data.stats.pendingRooms, color: 'text-amber-600', onClick: () => { setTab('rooms'); setApprovalFilter('PENDING'); } },
            { label: 'Đang trống', val: data.stats.availableApprovedRooms, color: 'text-[#16A34A]', onClick: () => { setTab('rooms'); setApprovalFilter('APPROVED'); } },
            { label: 'Tài khoản Chủ trọ', val: data.stats.totalLandlords, color: 'text-[#0F766E]', onClick: () => setTab('users') },
            { label: 'Lượt kết nối Zalo', val: data.stats.totalInquiries, color: 'text-[#0068FF]', onClick: () => setTab('logs') },
            { label: 'Báo cáo chờ xử lý', val: data.stats.openReports, color: 'text-[#DC2626]', onClick: () => setTab('reports') },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="bg-white rounded-xl border border-[#E2E8F0] hover:border-[#0F766E]/50 p-4 text-left transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                {kpi.label}
              </div>
              <div className={`mt-1.5 text-2xl font-extrabold ${kpi.color}`}>{kpi.val}</div>
            </button>
          ))}
        </section>

        {/* Admin Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-xl border border-[#E2E8F0]">
          {[
            { id: 'rooms', label: `Kiểm duyệt phòng · ${data.rooms.length}`, icon: ShieldAlert },
            { id: 'users', label: `Chủ trọ & Khách · ${data.users.length}`, icon: Users },
            { id: 'reports', label: `Báo cáo sai tin · ${data.stats.openReports} mở`, icon: Flag },
            { id: 'logs', label: 'Nhật ký hệ thống', icon: ClipboardList },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTab)}
                className={`h-10 px-4 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: ROOM APPROVAL & OVERVIEW */}
        {tab === 'rooms' && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { k: 'ALL', label: `Tất cả · ${data.rooms.length}` },
                    { k: 'PENDING', label: `Chờ duyệt · ${data.stats.pendingRooms}` },
                    { k: 'APPROVED', label: 'Đã duyệt' },
                    { k: 'REJECTED', label: 'Đã từ chối' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setApprovalFilter(f.k)}
                    className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                      approvalFilter === f.k
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Mã</th>
                    <th className="py-3 px-4">Phòng &amp; Chủ sở hữu</th>
                    <th className="py-3 px-4">Giá &amp; Khu vực</th>
                    <th className="py-3 px-4">Trạng thái phòng</th>
                    <th className="py-3 px-4">Kiểm duyệt</th>
                    <th className="py-3 px-4 text-right">Hành động Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {visibleRooms.map((room) => (
                    <tr key={room.roomId} className="hover:bg-[#F8FAFC]/80">
                      <td className="py-3 px-4 font-extrabold">{room.roomCode}</td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <div className="font-semibold text-[#0F172A] truncate">{room.title}</div>
                        <div className="text-xs text-[#64748B]">
                          Chủ trọ: <strong>{room.ownerName}</strong>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-[#0F766E]">
                          {formatPriceVnd(room.monthlyPrice)}
                        </div>
                        <div className="text-xs text-[#64748B]">{room.wardName}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleRoomAvailability(room)}
                          className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                            room.status === 'AVAILABLE'
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-[#FEE2E2] text-[#B91C1C]'
                          }`}
                        >
                          {room.status === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc'}
                        </button>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            room.approvalStatus === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : room.approvalStatus === 'PENDING'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {room.approvalStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {room.approvalStatus !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => handleApproval(room.roomId, 'APPROVED')}
                              className="h-8 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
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
                            onClick={() => onViewRoom(room)}
                            className="p-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#0068FF] text-[#475569] cursor-pointer"
                            title="Xem chi tiết"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 2: USERS & LANDLORD VERIFICATION */}
        {tab === 'users' && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Họ tên</th>
                    <th className="py-3 px-4">Email / SĐT</th>
                    <th className="py-3 px-4">Vai trò</th>
                    <th className="py-3 px-4">Số phòng</th>
                    <th className="py-3 px-4">Xác thực</th>
                    <th className="py-3 px-4 text-right">Trạng thái TK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {data.users.map((u) => (
                    <tr key={u.userId} className="hover:bg-[#F8FAFC]/80">
                      <td className="py-3 px-4 font-bold text-[#0F172A]">{u.fullName}</td>
                      <td className="py-3 px-4">
                        <div className="text-[#334155]">{u.email}</div>
                        <div className="text-xs text-[#64748B]">{u.phone}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            u.role === 'ADMIN'
                              ? 'bg-slate-900 text-white'
                              : u.role === 'LANDLORD'
                              ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold">{u.roomCount}</td>
                      <td className="py-3 px-4">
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
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={u.userId === currentUser.userId}
                          onClick={() => handleToggleUserActive(u.userId, u.isActive)}
                          className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {u.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: REPORTS */}
        {tab === 'reports' && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
            {data.reports.length === 0 ? (
              <p className="text-sm text-[#64748B]">Không có báo cáo nào từ người dùng.</p>
            ) : (
              data.reports.map((rep) => (
                <div
                  key={rep.reportId}
                  className="p-4 rounded-xl border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#0F172A]">{rep.roomCode}</span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626]">
                        {rep.reason}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          rep.reportStatus === 'OPEN'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#DCFCE7] text-[#15803D]'
                        }`}
                      >
                        {rep.reportStatus === 'OPEN' ? 'Chờ xử lý' : 'Đã xong'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">{rep.details || rep.roomTitle}</p>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      Người báo: {rep.reporterName} • {formatRelativeTime(rep.createdAt)}
                    </p>
                  </div>

                  {rep.reportStatus === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.reportId)}
                      className="h-9 px-4 rounded-lg bg-[#0F766E] text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Đánh dấu đã xử lý
                    </button>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {/* TAB 4: AUDIT LOGS */}
        {tab === 'logs' && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 divide-y divide-[#F1F5F9]">
            {data.logs.map((log) => (
              <div key={log.logId} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#0F766E]" />
                  <span className="font-extrabold text-[#0F172A]">{log.roomCode}</span>
                  <span className="text-[#475569]">{log.note}</span>
                  <span className="text-xs text-[#64748B]">({log.oldStatus} → {log.newStatus})</span>
                </div>
                <div className="text-xs text-[#64748B]">
                  Bởi <strong>{log.actorName}</strong> • {formatRelativeTime(log.changedAt)}
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
