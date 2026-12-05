import { CalendarCheck, Check, Copy, ExternalLink, MessageSquareText, Smartphone, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { logZaloInquiry } from '../api';
import type { Room } from '../types';
import {
  buildZaloDeepLink,
  buildZaloInquiryMessage,
  computeDefaultMonthlyEstimate,
  formatDistance,
  formatMoney,
  formatPriceVnd,
  getDemoZaloOverride,
  getEffectiveZaloPhone,
  setDemoZaloOverride,
} from '../utils/format';
import { ZaloBadgeIcon } from './Icons';

interface ZaloConnectModalProps {
  room: Room | null;
  estimatedMonthlyTotal?: number;
  onClose: () => void;
  onOpenDetail: (room: Room) => void;
}

export function ZaloConnectModal({
  room,
  estimatedMonthlyTotal,
  onClose,
  onOpenDetail,
}: ZaloConnectModalProps) {
  const [copied, setCopied] = useState(false);
  const [triedOpen, setTriedOpen] = useState(false);
  const [editingTestPhone, setEditingTestPhone] = useState(false);
  const [testPhoneInput, setTestPhoneInput] = useState(() => getDemoZaloOverride());
  const [showReceiverSim, setShowReceiverSim] = useState(false);
  const [showScheduler, setShowScheduler] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [visitTime, setVisitTime] = useState('');
  const [appointmentSaved, setAppointmentSaved] = useState(false);
  const [, setVersion] = useState(0);

  if (!room) return null;

  const estTotal = estimatedMonthlyTotal ?? computeDefaultMonthlyEstimate(room);
  const { phone: effectivePhone, isOverridden } = getEffectiveZaloPhone(room);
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
            leadStatus: 'SCHEDULED',
          }
        : undefined
    )
      .then(() => {
        if (hasAppt) setAppointmentSaved(true);
      })
      .catch(() => {});
  };

  const handleOnlySaveSchedule = async () => {
    if (!guestName.trim() && !guestPhone.trim() && !visitTime.trim()) return;
    await logZaloInquiry(room.roomId, estTotal, 'WEB_APPOINTMENT', {
      customerName: guestName.trim() || 'Khách đặt lịch web',
      customerPhone: guestPhone.trim() || undefined,
      appointmentNote: visitTime.trim()
        ? `Hẹn xem phòng: ${visitTime.trim()}`
        : 'Khách yêu cầu chủ trọ gọi lại tư vấn',
      leadStatus: 'SCHEDULED',
    });
    setAppointmentSaved(true);
  };

  const handleApplyTestPhone = () => {
    setDemoZaloOverride(testPhoneInput);
    setVersion((v) => v + 1);
    setEditingTestPhone(false);
  };

  const handleResetTestPhone = () => {
    setDemoZaloOverride('');
    setTestPhoneInput('');
    setVersion((v) => v + 1);
    setEditingTestPhone(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-md overflow-hidden my-6">
        <div className="px-5 py-4 bg-[#0068FF] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <ZaloBadgeIcon className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base truncate">Kết nối Zalo phòng {room.roomCode}</h3>
                <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/20 text-white">
                  Pilot
                </span>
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

        <div className="p-5 space-y-3.5 max-h-[84vh] overflow-y-auto">
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                Còn trống • {room.roomCode}
              </span>
              <span className="text-base font-extrabold text-[#0F766E]">
                {formatPriceVnd(room.monthlyPrice)}
              </span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0F172A] line-clamp-1">{room.title}</p>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {room.wardName}, {room.district} • Cách {room.landmarkShortName}{' '}
              {formatDistance(room.distanceMeters)} • Dự kiến ~{formatMoney(estTotal)}/tháng
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-[#CBD5E1] bg-white">
            <QRCodeSVG value={zaloUrl} size={142} level="M" includeMargin={false} />
            <p className="mt-2.5 text-xs text-[#334155] text-center font-semibold">
              Quét mã QR bằng Zalo để nhắn điều phối viên ({effectivePhone})
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B] text-center">
              {isOverridden
                ? `Đang dùng SĐT test của bạn (số mẫu gốc: ${room.zaloPhone})`
                : 'Kênh điều phối mẫu giai đoạn Pilot EPICS — tự kèm mã phòng'}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setEditingTestPhone((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[11px] font-semibold text-[#334155] cursor-pointer"
              >
                <Smartphone className="w-3 h-3 text-[#0068FF]" />
                <span>{isOverridden ? 'Đổi SĐT test khác' : 'Tự test 1 mình? Đổi sang SĐT của bạn'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReceiverSim((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[11px] font-semibold text-[#0F766E] cursor-pointer"
              >
                <MessageSquareText className="w-3 h-3" />
                <span>{showReceiverSim ? 'Ẩn mô phỏng nhận tin' : 'Mô phỏng máy chủ trọ nhận'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowScheduler((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EFF6FF] hover:bg-blue-100 text-[11px] font-semibold text-[#0068FF] cursor-pointer"
              >
                <CalendarCheck className="w-3 h-3" />
                <span>{showScheduler ? 'Ẩn đặt lịch hẹn' : 'Đặt lịch xem phòng'}</span>
              </button>
            </div>

            {showScheduler && (
              <div className="mt-3 w-full p-3 rounded-lg bg-[#EFF6FF]/60 border border-[#BFDBFE] space-y-2">
                <p className="text-[11px] font-bold text-[#1E3A8A]">
                  Để lại SĐT &amp; giờ hẹn — hệ thống gửi thẳng vào bảng Lịch hẹn của chủ trọ:
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Tên bạn (VD: Minh)"
                    className="h-8 px-2.5 rounded-md border border-[#CBD5E1] bg-white text-xs outline-none focus:border-[#0068FF]"
                  />
                  <input
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="SĐT của bạn"
                    className="h-8 px-2.5 rounded-md border border-[#CBD5E1] bg-white text-xs outline-none focus:border-[#0068FF]"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    placeholder="Giờ muốn xem (VD: 17h30 hôm nay)"
                    className="flex-1 h-8 px-2.5 rounded-md border border-[#CBD5E1] bg-white text-xs outline-none focus:border-[#0068FF]"
                  />
                  <button
                    type="button"
                    onClick={handleOnlySaveSchedule}
                    className="h-8 px-3 rounded-md bg-[#0F766E] text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Gửi lịch hẹn
                  </button>
                </div>
                {appointmentSaved && (
                  <p className="text-[11px] font-semibold text-[#15803D]">
                    ✓ Đã ghi nhận lịch hẹn cho phòng {room.roomCode} vào danh sách chờ của chủ trọ!
                  </p>
                )}
              </div>
            )}

            {editingTestPhone && (
              <div className="mt-3 w-full p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                <label className="block text-[11px] font-bold text-[#334155]">
                  Nhập SĐT Zalo của bạn để QR &amp; link trỏ thẳng về máy bạn khi demo:
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="tel"
                    value={testPhoneInput}
                    onChange={(e) => setTestPhoneInput(e.target.value)}
                    placeholder="VD: 090xxxxxxx"
                    className="flex-1 h-8 px-2.5 rounded-md border border-[#CBD5E1] text-xs outline-none focus:border-[#0068FF]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyTestPhone}
                    className="h-8 px-3 rounded-md bg-[#0068FF] text-white text-xs font-bold cursor-pointer"
                  >
                    Áp dụng
                  </button>
                  {isOverridden && (
                    <button
                      type="button"
                      onClick={handleResetTestPhone}
                      className="h-8 px-2.5 rounded-md border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] cursor-pointer"
                    >
                      Gốc
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {showReceiverSim ? (
            <div className="p-3 rounded-xl bg-[#E5EFFA] border border-[#BFDBFE] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#1E3A8A]">
                <span>Mô phỏng màn hình Zalo người tư vấn nhận được:</span>
                <span className="px-1.5 py-0.5 rounded bg-white text-[#16A34A]">Phản hồi &lt; 1 phút</span>
              </div>
              <div className="bg-white rounded-xl rounded-tl-xs p-2.5 text-xs text-[#0F172A] shadow-2xs border border-blue-100">
                <p className="leading-relaxed">{prefilledMsg}</p>
                <span className="block mt-1 text-[10px] text-[#94A3B8]">Khách vừa gửi từ Nexus Web</span>
              </div>
              <div className="bg-[#0068FF] text-white rounded-xl rounded-tr-xs p-2.5 text-xs ml-6 shadow-2xs">
                <p>
                  Chào bạn, phòng <strong>{room.roomCode}</strong> hiện đang <strong>Còn trống</strong> ạ. Bạn muốn qua xem lúc mấy giờ để mình giữ phòng và gửi định vị nhé?
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E3A8A]">
              <p className="font-semibold mb-1">Tin nhắn soạn sẵn gửi kèm mã {room.roomCode}:</p>
              <p className="italic text-[#1E40AF] line-clamp-3">“{prefilledMsg}”</p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <a
              href={zaloUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => handleTrackAndCopy('ZALO_WEB')}
              className="w-full h-11 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ZaloBadgeIcon className="w-4 h-4" />
              <span>
                {triedOpen
                  ? `Thử mở lại Zalo ${room.roomCode}`
                  : `Mở Zalo (${effectivePhone}) • ${room.roomCode}`}
              </span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {triedOpen && (
              <div className="p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] text-[#15803D] font-medium">
                ✓ Đã lưu sẵn mã <strong>{room.roomCode}</strong> &amp; tổng dự toán vào bộ nhớ tạm. Nếu mở từ Facebook/Zalo chưa tự điền, hãy bấm <strong>Dán</strong> vào khung chat.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTrackAndCopy('COPY_MSG')}
                className="h-10 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#16A34A]" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Đã sao chép!' : 'Sao chép lời nhắn'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDetail(room);
                }}
                className="h-10 rounded-lg border border-[#0F766E]/30 bg-[#F0FDFA] hover:bg-[#CCFBF1]/60 text-xs font-semibold text-[#0F766E] cursor-pointer"
              >
                Xem chi tiết &amp; Tính phí
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
