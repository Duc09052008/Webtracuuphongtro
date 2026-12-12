import { CalendarCheck, Check, Copy, ExternalLink, MessageSquareText, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { logZaloInquiry } from '../api';
import type { AuthUser, Room } from '../types';
import {
  buildZaloDeepLink,
  buildZaloInquiryMessage,
  computeDefaultMonthlyEstimate,
  formatDistance,
  formatMoney,
  formatPriceVnd,
  isValidVnPhone,
} from '../utils/format';
import { ZaloBadgeIcon } from './Icons';

interface ZaloConnectModalProps {
  room: Room | null;
  estimatedMonthlyTotal?: number;
  initialTab?: 'qr' | 'schedule';
  currentUser?: AuthUser | null;
  onClose: () => void;
  onOpenDetail: (room: Room) => void;
}

type ModalTab = 'qr' | 'schedule' | 'preview';

export function ZaloConnectModal({
  room,
  estimatedMonthlyTotal,
  initialTab = 'qr',
  currentUser = null,
  onClose,
  onOpenDetail,
}: ZaloConnectModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [copied, setCopied] = useState(false);
  const [triedOpen, setTriedOpen] = useState(false);
  const [guestName, setGuestName] = useState(() => currentUser?.fullName ?? '');
  const [guestPhone, setGuestPhone] = useState(
    () => currentUser?.zaloPhone ?? currentUser?.phone ?? ''
  );
  const [visitTime, setVisitTime] = useState('');
  const [submittingSchedule, setSubmittingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [appointmentSaved, setAppointmentSaved] = useState(false);

  if (!room) return null;

  const estTotal = estimatedMonthlyTotal ?? computeDefaultMonthlyEstimate(room);
  const effectivePhone = room.zaloPhone;
  const zaloUrl = buildZaloDeepLink(room);
  const basePrefilledMsg = buildZaloInquiryMessage(room, estTotal);
  const prefilledMsg = visitTime.trim()
    ? `${basePrefilledMsg} Mình dự kiến qua xem lúc ${visitTime.trim()}${guestPhone.trim() ? ` (SĐT: ${guestPhone.trim()})` : ''}.`
    : basePrefilledMsg;

  const handleTrackAndCopy = async (channel: string) => {
    setTriedOpen(true);
    try {
      await navigator.clipboard.writeText(prefilledMsg);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // ignore clipboard errors
    }
    const hasAppt = Boolean(guestName.trim() || guestPhone.trim() || visitTime.trim());
    logZaloInquiry(
      room.roomId,
      estTotal,
      channel,
      hasAppt
        ? {
            customerName: guestName.trim() || undefined,
            customerPhone: guestPhone.trim() || undefined,
            appointmentNote: visitTime.trim()
              ? `Hẹn xem phòng: ${visitTime.trim()}`
              : 'Khách để lại thông tin liên hệ trên web',
            leadStatus: 'NEW',
          }
        : undefined
    )
      .then(() => {
        if (hasAppt) setAppointmentSaved(true);
      })
      .catch(() => {});
  };

  const handleOnlySaveSchedule = async () => {
    if (submittingSchedule) return;
    setScheduleError(null);
    const cleanPhone = guestPhone.trim();
    const cleanTime = visitTime.trim();
    if (!cleanPhone && !cleanTime) {
      setScheduleError('Vui lòng nhập ít nhất SĐT liên hệ hoặc giờ muốn xem phòng.');
      return;
    }
    if (cleanPhone && !isValidVnPhone(cleanPhone)) {
      setScheduleError('Số điện thoại liên hệ phải gồm đúng 10 chữ số bắt đầu bằng số 0.');
      return;
    }
    setSubmittingSchedule(true);
    try {
      await logZaloInquiry(room.roomId, estTotal, 'WEB_APPOINTMENT', {
        customerName: guestName.trim() || currentUser?.fullName || 'Khách đặt lịch web',
        customerPhone: cleanPhone || undefined,
        appointmentNote: cleanTime
          ? `Hẹn xem phòng: ${cleanTime}`
          : 'Khách yêu cầu chủ trọ gọi lại tư vấn',
        leadStatus: 'NEW',
      });
      setAppointmentSaved(true);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Không thể gửi lịch hẹn lúc này.');
    } finally {
      setSubmittingSchedule(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
        {/* Clean Blue Header */}
        <div className="px-5 py-4 bg-[#0068FF] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <ZaloBadgeIcon className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base truncate">Liên hệ Zalo chủ trọ</h3>
              </div>
              <p className="text-xs text-blue-100 truncate">{room.contactName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="px-5 pt-4 pb-3 bg-white">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">
              Còn trống • {room.wardName}
            </span>
            <span className="text-sm font-extrabold text-[#0F766E]">
              {formatPriceVnd(room.monthlyPrice)}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Cách {room.landmarkShortName} {formatDistance(room.distanceMeters)} • Dự kiến trọn gói{' '}
            <strong className="text-[#0F172A]">~{formatMoney(estTotal)}/tháng</strong>
          </p>

          {/* Clean 3-Tab Switcher */}
          <div className="mt-3 grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F8FAFC]">
            {[
              { id: 'qr', label: 'Quét QR', icon: QrCode },
              { id: 'schedule', label: 'Đặt lịch hẹn', icon: CalendarCheck },
              { id: 'preview', label: 'Mẫu tin nhận', icon: MessageSquareText },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as ModalTab)}
                  className={`h-8 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    tab === item.id ? 'bg-[#0068FF] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-5 space-y-4">
          {tab === 'qr' && (
            <div className="flex flex-col items-center text-center">
              <div className="p-3 rounded-2xl border border-[#E2E8F0] bg-white shadow-2xs">
                <QRCodeSVG value={zaloUrl} size={146} level="M" includeMargin={false} />
              </div>
              <p className="mt-2.5 text-xs font-semibold text-[#334155]">
                Quét bằng Zalo trên điện thoại · {effectivePhone}
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Kết nối trực tiếp với chủ trọ {room.contactName}
              </p>
            </div>
          )}

          {tab === 'schedule' && (
            <div className="space-y-3">
              <p className="text-xs text-[#475569]">
                Để lại SĐT &amp; giờ muốn xem để gửi thẳng vào bảng lịch hẹn của chủ trọ:
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Tên bạn (VD: Minh)"
                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs outline-none focus:border-[#0068FF]"
                />
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="SĐT liên hệ lại"
                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs outline-none focus:border-[#0068FF]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={visitTime}
                  onChange={(e) => setVisitTime(e.target.value)}
                  placeholder="Giờ hẹn xem (VD: 17h30 hôm nay)"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs outline-none focus:border-[#0068FF]"
                />
                <button
                  type="button"
                  disabled={submittingSchedule}
                  onClick={handleOnlySaveSchedule}
                  className="h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  {submittingSchedule ? 'Đang gửi...' : 'Gửi lịch'}
                </button>
              </div>
              {scheduleError && (
                <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
                  {scheduleError}
                </div>
              )}
              {appointmentSaved && (
                <div className="p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#15803D]">
                  ✓ Đã gửi yêu cầu hẹn xem cho chủ trọ — Chờ chủ xác nhận giờ hẹn!
                </div>
              )}
            </div>
          )}

          {tab === 'preview' && (
            <div className="p-3.5 rounded-xl bg-[#E5EFFA] border border-[#BFDBFE] space-y-2">
              <div className="text-xs font-bold text-[#1E3A8A]">
                Nội dung tin nhắn tự động soạn sẵn khi mở Zalo:
              </div>
              <div className="bg-white rounded-xl p-3 text-xs text-[#0F172A] shadow-2xs border border-blue-100 leading-relaxed">
                {prefilledMsg}
              </div>
              <p className="text-[11px] text-[#334155]">
                Hệ thống sẽ tự sao chép tin nhắn này vào bộ nhớ tạm để bạn dán ngay vào khung chat Zalo của chủ trọ.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <a
              href={zaloUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => handleTrackAndCopy('ZALO_WEB')}
              className="w-full h-11 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <ZaloBadgeIcon className="w-4 h-4" />
              <span>{triedOpen ? 'Mở lại Zalo' : `Mở Zalo (${effectivePhone})`}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {triedOpen && (
              <div className="p-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] font-medium text-center">
                ✓ Đã sao chép thông tin phòng &amp; dự toán để dán sang Zalo.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTrackAndCopy('COPY_MSG')}
                className="h-10 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Đã sao chép!' : 'Sao chép lời nhắn'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDetail(room);
                }}
                className="h-10 rounded-xl border border-[#0F766E]/30 bg-[#F0FDFA] hover:bg-[#CCFBF1]/60 text-xs font-semibold text-[#0F766E] cursor-pointer"
              >
                Chi tiết &amp; Tính phí
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
