import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCheck2,
  Flag,
  Heart,
  Home,
  Images,
  MapPin,
  Maximize2,
  ShieldCheck,
  ThumbsUp,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type FormEvent } from 'react';
import { logZaloInquiry, reportRoom, verifyRoomAccuracy } from '../../api';
import { CommitmentReceiptModal } from '../../components/CommitmentReceiptModal';
import { CostEstimatorCard } from '../../components/CostEstimatorCard';
import { DynamicIcon, ZaloBadgeIcon } from '../../components/Icons';
import { RoomCard } from '../../components/RoomCard';
import type { AuthUser, Room, RoomStatusHistoryItem } from '../../types';
import {
  buildRoomShareUrl,
  buildZaloDeepLink,
  buildZaloInquiryMessage,
  computeDefaultMonthlyEstimate,
  formatDistance,
  formatMoney,
  formatPriceVnd,
  formatRelativeTime,
} from '../../utils/format';

interface RoomDetailPageProps {
  currentUser?: AuthUser | null;
  room: Room;
  similarAvailableRooms: Room[];
  areaAvgPrice?: number;
  areaRoomCount?: number;
  recentLogs?: RoomStatusHistoryItem[];
  onNavigateHome: () => void;
  onNavigateDirectory: () => void;
  onBrowseAvailableNearArea: () => void;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room, estimatedMonthly?: number, initialTab?: 'qr' | 'schedule') => void;
  onToggleSave?: (room: Room) => void;
  onNavigateLogin?: () => void;
}

export function RoomDetailPage({
  currentUser = null,
  room,
  similarAvailableRooms,
  areaAvgPrice,
  areaRoomCount,
  recentLogs = [],
  onNavigateHome,
  onNavigateDirectory,
  onBrowseAvailableNearArea,
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
  onNavigateLogin,
}: RoomDetailPageProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [estimatedTotal, setEstimatedTotal] = useState<number>(() =>
    computeDefaultMonthlyEstimate(room)
  );

  // Report listing & community verification
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Giá thuê thực tế cao hơn tin đăng');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [receiptOpen, setReceiptOpen] = useState(false);
  const [verifiedCount, setVerifiedCount] = useState(room.verifiedMatchCount ?? 0);
  const [openReportsLocal, setOpenReportsLocal] = useState(room.openReportCount ?? 0);
  const [ownerTrustLocal, setOwnerTrustLocal] = useState(room.ownerTrustScore ?? 95);
  const [verifying, setVerifying] = useState(false);
  const [verifiedJustNow, setVerifiedJustNow] = useState(Boolean(room.hasVerified));

  const isAvailable = room.status === 'AVAILABLE';
  const canReportOrVerify =
    currentUser?.role !== 'ADMIN' && currentUser?.userId !== room.ownerUserId;
  const images =
    room.images.length > 0
      ? [...room.images].sort(
          (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder || a.imageId - b.imageId
        )
      : [
          {
            imageId: 0,
            roomId: room.roomId,
            imageUrl: room.primaryImageUrl,
            caption: room.title,
            isPrimary: true,
            sortOrder: 1,
          },
        ];

  const mainImage = images[0];
  const sideImage1 = images[1] ?? images[0];
  const sideImage2 = images[2] ?? images[0];
  const extraCount = Math.max(0, images.length - 3);

  const effectiveZaloPhone = room.zaloPhone;
  const zaloUrl = buildZaloDeepLink(room);
  const prefilledMsg = buildZaloInquiryMessage(room, estimatedTotal);
  const shareUrl = buildRoomShareUrl(room);

  const handleCopyCodeAndLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${room.title} - ${room.wardName} (Dự kiến ~${formatMoney(estimatedTotal)}/tháng)\n${shareUrl}`
      );
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleOpenZaloAndTrack = async () => {
    try {
      await navigator.clipboard.writeText(prefilledMsg);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 3000);
    } catch {
      // ignore
    }
    logZaloInquiry(room.roomId, estimatedTotal, 'ZALO_DETAIL').catch(() => {});
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError(null);
    try {
      const res = await reportRoom(room.roomId, reportReason, reportDetails);
      if (res.openReportCount !== undefined) {
        setOpenReportsLocal(res.openReportCount);
      } else {
        setOpenReportsLocal((c) => c + 1);
      }
      setReportSent(true);
      setTimeout(() => {
        setReportOpen(false);
        setReportSent(false);
        setReportDetails('');
      }, 1600);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Không thể gửi báo cáo lúc này.');
    }
  };

  const handleOpenReportModal = () => {
    if (!currentUser) {
      if (onNavigateLogin) {
        onNavigateLogin();
        return;
      }
      setVerifyError('Vui lòng đăng nhập tài khoản để gửi phản ánh sai lệch.');
      return;
    }
    setReportError(null);
    setReportOpen(true);
  };

  const handleConfirmAccurate = async () => {
    if (!currentUser) {
      if (onNavigateLogin) {
        onNavigateLogin();
        return;
      }
      setVerifyError('Vui lòng đăng nhập tài khoản để xác nhận độ chính xác của tin phòng.');
      return;
    }
    if (verifying || verifiedJustNow) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await verifyRoomAccuracy(room.roomId);
      setVerifiedCount(res.verifiedMatchCount);
      setOwnerTrustLocal(res.ownerTrustScore);
      setVerifiedJustNow(true);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Không thể ghi nhận xác thực lúc này.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 pb-24 lg:pb-16">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B]">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1 hover:text-[#0F766E] font-medium cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </button>
          <span>&gt;</span>
          <button
            type="button"
            onClick={onNavigateDirectory}
            className="hover:text-[#0F766E] font-medium cursor-pointer"
          >
            {room.district}
          </button>
          <span>&gt;</span>
          <span className="text-[#0F172A] font-bold">{room.wardName}</span>
        </nav>

        <div className="flex items-center gap-3">
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(room)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                room.isSaved
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#DC2626] hover:text-[#DC2626]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${room.isSaved ? 'fill-current' : ''}`} />
              <span>{room.isSaved ? 'Đã lưu phòng' : 'Lưu tin'}</span>
            </button>
          )}

          {canReportOrVerify && (
            <button
              type="button"
              onClick={handleOpenReportModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#475569] cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Báo tin sai</span>
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateDirectory}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Danh sách</span>
          </button>
        </div>
      </div>

      {/* Pending / Rejected Preview Banner for Landlord/Admin */}
      {room.approvalStatus !== 'APPROVED' && (
        <div
          role="status"
          className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Tin phòng <strong>{room.roomCode}</strong> đang ở trạng thái{' '}
            <strong>{room.approvalStatus === 'PENDING' ? 'Chờ Admin kiểm duyệt' : 'Từ chối hiển thị'}</strong>{' '}
            (chưa xuất hiện công khai trong danh sách tìm kiếm).
            {room.approvalStatus === 'REJECTED' && room.rejectionReason && (
              <> Lý do từ Admin: <strong>{room.rejectionReason}</strong></>
            )}
          </span>
        </div>
      )}

      {/* Community Caution Alert if room has unresolved reports */}
      {openReportsLocal > 0 && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <span>
              <strong>Cảnh báo xác minh:</strong> Phòng trọ này hiện có{' '}
              <strong>{openReportsLocal} phản ánh</strong> cần kiểm tra lại giá/tình trạng thực tế. Hãy xuất Phiếu Cam Kết Giá và yêu cầu chủ xác nhận qua Zalo trước khi đặt cọc.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setReceiptOpen(true)}
            className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Xem Phiếu bảo vệ cọc
          </button>
        </div>
      )}

      {/* Screen 4: Booked Crimson Red Alert Banner */}
      {!isAvailable && (
        <div
          role="alert"
          className="mb-5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#DC2626] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm sm:text-[15px] font-bold text-[#991B1B]">
                Phòng này đã nhận cọc / tạm hết phòng. Vui lòng chọn phòng trống tương tự bên dưới.
              </p>
              <p className="text-xs text-[#B91C1C]">
                Cập nhật lần cuối: {formatRelativeTime(room.updatedAt)} • Dữ liệu xác thực trực tiếp từ chủ trọ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const target = document.getElementById('similar-rooms');
              if (target) {
                target.scrollIntoView({ behavior: 'smooth' });
              } else {
                onBrowseAvailableNearArea();
              }
            }}
            className="shrink-0 h-9 px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            Xem phòng trống ngay
          </button>
        </div>
      )}

      {/* Top Photo Gallery Grid */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setLightboxIdx(0)}
          className="md:col-span-8 relative aspect-[16/10] md:aspect-auto md:h-[420px] bg-slate-200 overflow-hidden group cursor-pointer"
        >
          <img
            src={mainImage.imageUrl}
            alt={mainImage.caption || room.title}
            className={`w-full h-full object-cover ${
              isAvailable ? '' : 'grayscale-[25%]'
            }`}
          />
          <span className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-slate-900/75 text-white text-xs font-semibold backdrop-blur-xs">
            {mainImage.caption || 'Không gian phòng thực tế'}
          </span>
        </button>

        <div className="md:col-span-4 grid grid-cols-2 md:grid-cols-1 gap-3 md:h-[420px]">
          <button
            type="button"
            onClick={() => setLightboxIdx(Math.min(1, images.length - 1))}
            className="relative h-[160px] md:h-[204px] bg-slate-200 overflow-hidden group cursor-pointer"
          >
            <img
              src={sideImage1.imageUrl}
              alt={sideImage1.caption || 'Ảnh phòng 2'}
              className="w-full h-full object-cover"
            />
          </button>

          <button
            type="button"
            onClick={() => setLightboxIdx(Math.min(2, images.length - 1))}
            className="relative h-[160px] md:h-[204px] bg-slate-200 overflow-hidden group cursor-pointer"
          >
            <img
              src={sideImage2.imageUrl}
              alt={sideImage2.caption || 'Ảnh phòng 3'}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-slate-900/35 group-hover:bg-slate-900/45 transition-colors flex items-center justify-center">
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/95 text-[#0F172A] text-sm font-bold shadow-md">
                <Images className="w-4 h-4 text-[#0F766E]" />
                <span>+{extraCount > 0 ? extraCount : images.length} ảnh</span>
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Two-Column Split Below Gallery */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Column (65%) */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <div className="flex flex-wrap items-center gap-2.5">
              {isAvailable ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#15803D] text-white">
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  Còn trống
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#DC2626] text-white">
                  Đã nhận cọc
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F1F5F9] text-[#334155]">
                <Maximize2 className="w-3.5 h-3.5 text-[#0F766E]" />
                Diện tích {room.areaSqm}m²
              </span>

              {room.ownerVerified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Chủ trọ đã xác thực
                </span>
              )}

              <span className="text-xs text-[#64748B] ml-auto">
                {room.viewCount} lượt xem • Cập nhật {formatRelativeTime(room.updatedAt)}
              </span>
            </div>

            <h1 className="mt-3.5 text-2xl sm:text-[26px] font-extrabold text-[#0F172A] leading-snug tracking-tight">
              {room.title}
            </h1>

            <div className="mt-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2 text-sm text-[#334155]">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                  <span className="font-medium">{room.address}</span>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(room.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] hover:bg-[#CCFBF1]/60 text-xs font-bold text-[#0F766E] shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Xem Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-xs font-bold text-[#0F766E]">
                  Cách {room.landmarkShortName} {formatDistance(room.distanceMeters)} (
                  {room.distanceMeters <= 550
                    ? `~${Math.max(2, Math.round(room.distanceMeters / 80))} phút đi bộ`
                    : `~${Math.max(2, Math.round(room.distanceMeters / 350))} phút đi xe`}
                  )
                  {room.secondaryDistanceText ? ` • ${room.secondaryDistanceText}` : ''}
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                  {room.wardName}, {room.district}
                </span>
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-[#F1F5F9]">
              <h2 className="text-base font-bold text-[#0F172A] mb-2.5">
                Mô tả không gian &amp; vị trí phòng
              </h2>
              <p className="text-sm sm:text-[15px] text-[#334155] leading-relaxed whitespace-pre-line max-w-[65ch]">
                {room.description}
              </p>
            </div>
          </div>

          {/* Interactive Monthly Total Cost Estimator (Core EPICS Requirement) */}
          <CostEstimatorCard key={room.roomId} room={room} onEstimateChange={setEstimatedTotal} />

          {/* Anti-Bait-and-Switch Community Verification & Trust Section */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Kiểm chứng thực tế &amp; Chống báo sai giá
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Đối chiếu từ người đi xem trước đó và cơ chế khóa giá trước khi đặt cọc
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                  openReportsLocal > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-[#DCFCE7] text-[#15803D]'
                }`}
              >
                <BadgeCheck className="w-3.5 h-3.5" />
                Uy tín chủ trọ: {ownerTrustLocal}/100
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] rounded-xl bg-[#F8FAFC]">
              <div className="p-4">
                <div className="text-xs font-bold text-[#15803D]">
                  Xác nhận đúng thực tế
                </div>
                <div className="mt-1 text-xl font-extrabold text-[#14532D]">
                  {verifiedCount} lượt
                </div>
                <p className="text-xs text-[#166534] mt-0.5">
                  Khách đã gọi/xem &amp; khớp giá
                </p>
              </div>
              <div className={`p-4 ${openReportsLocal > 0 ? 'bg-[#FEF2F2]' : ''}`}>
                <div
                  className={`text-xs font-bold ${
                    openReportsLocal > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'
                  }`}
                >
                  Phản ánh sai lệch mở
                </div>
                <div
                  className={`mt-1 text-xl font-extrabold ${
                    openReportsLocal > 0 ? 'text-[#991B1B]' : 'text-[#0F172A]'
                  }`}
                >
                  {openReportsLocal} tin
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  {(room.ownerPenaltyCount ?? 0) > 0
                    ? `Chủ từng bị phạt ${room.ownerPenaltyCount} lần`
                    : 'Chưa ghi nhận chủ báo sai giá'}
                </p>
              </div>
              <div className="p-4 bg-[#F0FDFA] flex flex-col justify-between">
                <div className="text-xs font-bold text-[#0F766E]">
                  Bằng chứng chốt giá
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptOpen(true)}
                  className="mt-2 h-9 w-full rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Lấy Phiếu Chốt Giá</span>
                </button>
              </div>
            </div>

            {currentUser && (currentUser.userId === room.ownerUserId || currentUser.role === 'ADMIN') ? (
              <div className="pt-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 text-xs text-[#475569] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
                <span>
                  {currentUser.userId === room.ownerUserId
                    ? 'Đây là tin phòng thuộc tài khoản quản lý của bạn (chủ trọ không thể tự xác nhận hoặc báo cáo phòng mình).'
                    : 'Bạn đang xem ở chế độ Quản trị viên (chỉ khách thuê mới được gửi xác nhận cộng đồng).'}
                </span>
              </div>
            ) : (
              <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={verifying || verifiedJustNow}
                  onClick={handleConfirmAccurate}
                  className={`flex-1 h-10 px-4 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    verifiedJustNow
                      ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                      : 'bg-white border-[#16A34A] text-[#15803D] hover:bg-[#F0FDF4]'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span>
                    {verifiedJustNow
                      ? '✓ Cảm ơn! Đã ghi nhận tin đúng thực tế'
                      : verifying
                      ? 'Đang ghi nhận...'
                      : 'Tôi đã hỏi/xem: Đúng giá & Đúng tin'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenReportModal}
                  className="flex-1 h-10 px-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-red-100 text-[#DC2626] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>{currentUser ? 'Chủ báo khác thực tế? Tố cáo ngay' : 'Đăng nhập để báo tin sai'}</span>
                </button>
              </div>
            )}

            {/* Area Price Benchmark & Real-time Status Log Proof */}
            {(areaAvgPrice !== undefined || recentLogs.length > 0) && (
              <div className="pt-4 border-t border-[#F1F5F9] grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {areaAvgPrice !== undefined && (
                  <div className="p-4 rounded-xl bg-[#F8FAFC]">
                    <div className="text-xs font-bold text-[#475569]">
                      Đối chiếu mặt bằng giá {room.wardName}
                    </div>
                    <div className="mt-1 text-sm font-extrabold text-[#0F172A]">
                      Trung bình {areaRoomCount ?? 1} phòng khu vực: {formatMoney(areaAvgPrice)}/tháng
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#0F766E]">
                      {room.monthlyPrice <= areaAvgPrice
                        ? `✓ Rẻ hơn hoặc bằng mức trung bình ${formatMoney(Math.max(0, areaAvgPrice - room.monthlyPrice))}`
                        : `Cao hơn trung bình ${formatMoney(room.monthlyPrice - areaAvgPrice)} (tùy diện tích/tiện nghi)`}
                    </p>
                  </div>
                )}

                {recentLogs.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#F8FAFC]">
                    <div className="text-xs font-bold text-[#475569] mb-1.5">
                      Nhật ký cập nhật trạng thái thực tế
                    </div>
                    <div className="space-y-1">
                      {recentLogs.slice(0, 3).map((lg, i) => (
                        <div key={i} className="text-xs text-[#334155] flex items-center justify-between gap-2">
                          <span className="truncate font-medium">
                            • {lg.note || (lg.newStatus === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc')}
                          </span>
                          <span className="text-xs text-[#64748B] shrink-0">
                            {formatRelativeTime(lg.changedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 3-Column Grid of Basic Amenity Icons */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0F172A]">Tiện ích &amp; an ninh cơ bản</h2>
              <span className="text-xs font-medium text-[#64748B]">
                {room.amenities.length} tiện ích đi kèm
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {room.amenities.map((am) => (
                <div
                  key={am.amenityId}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#F8FAFC]"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#CCFBF1]/70 text-[#0F766E] flex items-center justify-center shrink-0">
                    <DynamicIcon name={am.iconName} className="w-4.5 h-4.5" />
                  </div>
                  <span className="text-sm font-semibold text-[#1E293B]">{am.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sticky Contact Card (35%) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-[88px]">
          {isAvailable ? (
            <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-sm p-5 space-y-4">
              <div className="pb-4 border-b border-[#E2E8F0]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Kết nối tư vấn trực tiếp qua Zalo
                  </h2>
                  {room.ownerVerified && (
                    <span className="shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F0FDFA] text-[#0F766E]">
                      Chính chủ
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475569] font-medium mt-1">
                  {room.contactName} • {room.inquiryCount} lượt quan tâm
                </p>
              </div>

              <div className="space-y-4">
                <div className="pb-3.5 border-b border-[#F1F5F9] space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569]">Giá thuê cơ bản</span>
                    <span className="text-xl font-extrabold text-[#0F766E] whitespace-nowrap">
                      {formatPriceVnd(room.monthlyPrice)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569] shrink-0">Phụ trách</span>
                    <span className="text-sm font-bold text-[#0F172A] text-right">{room.contactName}</span>
                  </div>
                </div>

                {/* Live synced total estimate */}
                <div className="py-2.5 px-3 rounded-xl bg-[#F0FDF4] flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#14532D]">Tổng dự toán đã tính:</span>
                  <span className="text-sm font-extrabold text-[#15803D] whitespace-nowrap">
                    ~{formatMoney(estimatedTotal)}/tháng
                  </span>
                </div>

                {/* Scannable Zalo QR Code Section */}
                <div className="rounded-xl bg-[#F8FAFC] p-4 flex flex-col items-center text-center">
                  <div className="bg-white p-2.5 rounded-lg">
                    <QRCodeSVG value={zaloUrl} size={138} level="M" includeMargin={false} />
                  </div>
                  <p className="mt-2.5 text-xs font-semibold text-[#334155]">
                    Quét mã QR bằng Zalo để nhắn ngay ({effectiveZaloPhone})
                  </p>
                  <span className="mt-0.5 text-xs text-[#475569]">
                    Kênh Zalo trực tiếp của chủ trọ
                  </span>
                </div>

                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={handleOpenZaloAndTrack}
                  className="w-full h-12 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ZaloBadgeIcon className="w-5 h-5" />
                  <span>Nhắn Zalo xem phòng</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                {canReportOrVerify && (
                  <button
                    type="button"
                    onClick={() => onQuickZalo(room, estimatedTotal, 'schedule')}
                    className="w-full h-11 rounded-xl border border-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 text-[#0F766E] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CalendarCheck className="w-4 h-4" />
                    <span>Đặt lịch hẹn xem phòng</span>
                  </button>
                )}

                {copiedMsg && (
                  <div className="py-2 text-xs font-semibold text-[#15803D] text-center leading-relaxed">
                    ✓ Đã tự động sao chép thông tin phòng &amp; dự toán. Nếu mở từ trình duyệt khác bị chặn tự điền, hãy chạm giữ ô chat → Dán.
                  </div>
                )}

                {verifyError && (
                  <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
                    {verifyError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptOpen(true)}
                    className="h-10 rounded-xl border border-[#0F766E]/40 bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 text-[#0F766E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    <span>Phiếu chốt giá cọc</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCodeAndLink}
                    className="h-10 rounded-xl border border-[#CBD5E1] hover:border-[#0F766E] hover:bg-[#F0FDFA] text-[#334155] hover:text-[#0F766E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-[#15803D]" />
                        <span className="text-[#15803D]">Đã chép link!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Chép thông tin &amp; Link</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-3.5 border-t border-[#E2E8F0] flex items-start gap-2.5 text-xs text-[#475569] leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                  <span>
                    Không chuyển cọc trước khi xem phòng. Hãy xuất <strong>Phiếu chốt giá</strong> gửi Zalo để đối chiếu nếu chủ báo tăng giá sau này.
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#FECACA] shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-[#FEF2F2] border-b border-[#FECACA]">
                <h2 className="text-base font-extrabold text-[#991B1B]">
                  Phòng này đã tạm ngưng nhận khách
                </h2>
                <p className="text-xs text-[#B91C1C] mt-0.5">
                  Đã có khách đặt cọc giữ phòng • Vui lòng chọn phòng trống khác
                </p>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F1F5F9]">
                  <div>
                    <div className="text-xs font-semibold text-[#64748B]">Trạng thái</div>
                    <div className="text-sm font-extrabold text-[#DC2626]">
                      Đã nhận cọc
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-[#64748B]">Giá tham khảo</div>
                    <div className="text-lg font-bold text-[#64748B]">
                      {formatPriceVnd(room.monthlyPrice)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled
                  className="w-full h-11 rounded-xl bg-slate-200 text-slate-500 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <span>Đã có người đặt cọc</span>
                </button>

                <button
                  type="button"
                  onClick={onBrowseAvailableNearArea}
                  className="w-full h-12 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <span>Xem các phòng trống gần đây</span>
                </button>

                <p className="text-xs text-[#64748B] text-center leading-relaxed">
                  Hệ thống tự động gợi ý các phòng <strong>Còn trống</strong> tương tự gần{' '}
                  {room.landmarkShortName} ngay bên dưới.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Similar Available Rooms */}
      {similarAvailableRooms.length > 0 && (
        <section id="similar-rooms" className="mt-12 pt-8 border-t border-[#E2E8F0]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div>
              <span className="text-xs font-bold text-[#15803D]">
                Đang sẵn sàng cho thuê
              </span>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                Phòng trống tương tự gần khu vực này
              </h2>
            </div>

            <button
              type="button"
              onClick={onBrowseAvailableNearArea}
              className="text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer self-start sm:self-auto"
            >
              Xem tất cả phòng trống gần {room.landmarkShortName} &rarr;
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {similarAvailableRooms.map((sim) => (
              <RoomCard
                key={sim.roomId}
                room={sim}
                onOpenDetail={onOpenDetail}
                onQuickZalo={(r) => onQuickZalo(r)}
                onToggleSave={onToggleSave}
              />
            ))}
          </div>
        </section>
      )}

      {/* Photo Lightbox */}
      {lightboxIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-4xl flex items-center justify-between text-white mb-3">
            <div className="text-sm font-semibold truncate max-w-[85%]">
              {images[lightboxIdx]?.caption || room.title} · Ảnh {lightboxIdx + 1}/{images.length}
            </div>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              aria-label="Đóng thư viện ảnh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative w-full max-w-4xl aspect-[16/10] bg-black rounded-2xl overflow-hidden flex items-center justify-center">
            <img
              src={images[lightboxIdx]?.imageUrl}
              alt={images[lightboxIdx]?.caption || room.title}
              className="max-h-full max-w-full object-contain"
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((prev) => ((prev ?? 0) - 1 + images.length) % images.length)
                  }
                  className="absolute left-3 p-2.5 rounded-full bg-black/50 hover:bg-black/75 text-white cursor-pointer"
                  aria-label="Ảnh trước"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((prev) => ((prev ?? 0) + 1) % images.length)}
                  className="absolute right-3 p-2.5 rounded-full bg-black/50 hover:bg-black/75 text-white cursor-pointer"
                  aria-label="Ảnh tiếp theo"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto max-w-4xl py-1">
            {images.map((img, idx) => (
              <button
                key={img.imageId || idx}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                  idx === lightboxIdx ? 'border-[#14B8A6]' : 'border-transparent opacity-60 hover:opacity-100'
                }`}
              >
                <img src={img.imageUrl} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-md w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Báo cáo thông tin phòng
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-[#64748B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSent ? (
              <div className="py-6 text-center text-sm font-bold text-[#15803D]">
                ✓ Đã gửi phản ánh tới Admin Nexus. Cảm ơn bạn đã giúp dữ liệu luôn chính xác!
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Lý do</label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm bg-white"
                  >
                    <option value="Giá thuê thực tế cao hơn tin đăng">
                      Giá thuê thực tế cao hơn tin đăng
                    </option>
                    <option value="Giá điện, nước hoặc phụ phí thu cao hơn">
                      Giá điện, nước hoặc phụ phí thu cao hơn
                    </option>
                    <option value="Đòi tiền cọc hoặc điều kiện hoàn cọc khác cam kết">
                      Đòi tiền cọc hoặc hoàn cọc khác cam kết
                    </option>
                    <option value="Phòng đã cho thuê / hết phòng nhưng vẫn treo tin">
                      Phòng đã cho thuê / hết phòng nhưng vẫn treo tin
                    </option>
                    <option value="Hình ảnh hoặc diện tích không đúng thực tế">
                      Hình ảnh hoặc diện tích không đúng thực tế
                    </option>
                    <option value="Không liên hệ được Zalo chủ trọ">
                      Không liên hệ được Zalo chủ trọ
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Ghi chú thêm
                  </label>
                  <textarea
                    rows={3}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="VD: Tin ghi 1,8tr nhưng gọi hỏi chủ báo 2,1tr / điện 4.500đ..."
                    className="w-full p-3 rounded-lg border border-[#E2E8F0] text-sm resize-none"
                  />
                </div>

                {reportError && (
                  <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
                    {reportError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#475569] cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                  >
                    Gửi báo cáo
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {receiptOpen && (
        <CommitmentReceiptModal
          room={room}
          estimatedTotal={estimatedTotal}
          zaloPhone={effectiveZaloPhone}
          canLogInquiry={canReportOrVerify}
          onClose={() => setReceiptOpen(false)}
          onOpenReport={() => setReportOpen(true)}
        />
      )}

      {/* Mobile Sticky Bottom CTA Bar (quick contact without scrolling 5 screens) */}
      {isAvailable && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#CBD5E1] px-4 py-2.5 shadow-lg">
          <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#0F766E] truncate">
                {formatPriceVnd(room.monthlyPrice)}
              </div>
              <div className="text-[11px] font-medium text-[#475569] truncate">
                Dự toán ~{formatMoney(estimatedTotal)}/th
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setReceiptOpen(true)}
                className="h-10 px-3 rounded-xl border border-[#0F766E]/40 bg-[#F0FDFA] text-[#0F766E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Chốt giá</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickZalo(room, estimatedTotal, 'schedule')}
                className="h-10 px-3.5 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ZaloBadgeIcon className="w-4 h-4" />
                <span>Zalo / Hẹn xem</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
