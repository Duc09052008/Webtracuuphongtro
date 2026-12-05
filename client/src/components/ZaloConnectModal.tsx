import { CalendarCheck, Check, Copy, ExternalLink, MessageSquareText, QrCode, Smartphone, X } from 'lucide-react';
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

type ModalTab = 'qr' | 'schedule' | 'preview';

export function ZaloConnectModal({
  room,
  estimatedMonthlyTotal,
  onClose,
  onOpenDetail,
}: ZaloConnectModalProps) {
  const [tab, setTab] = useState<ModalTab>('qr');
  const [copied, setCopied] = useState(false);
  const [triedOpen, setTriedOpen] = useState(false);
  const [editingTestPhone, setEditingTestPhone] = useState(false);
  const [testPhoneInput, setTestPhoneInput] = useState(() => getDemoZaloOverride());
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-md overflow-hidden">
        {/* Clean Blue Header */}
        <div className="px-5 py-4 bg-[#0068FF] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <ZaloBadgeIcon className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base truncate">Zalo phòng {room.roomCode}</h3>
                <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/20">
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

        {/* Summary Strip */}
        <div className="px-5 pt-4 pb-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">
              Còn trống • {room.wardName}
            </span>
            <span className="text-sm font-extrabold text-[#0F766E]">
              {formatPriceVnd(room.monthlyPrice)}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#64748B] truncate">
            Cách {room.landmarkShortName} {formatDistance(room.distanceMeters)} • Dự kiến trọn gói{' '}
            <strong className="text-[#0F172A]">~{formatMoney(estTotal)}/tháng</strong>
          </p>

          {/* Clean 3-Tab Switcher */}
          <div className="mt-3 grid grid-cols-3 gap-1 p-1 rounded-xl bg-white border border-[#E2E8F0]">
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
                  className={`h-8 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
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
              <button
                type="button"
                onClick={() => setEditingTestPhone((p) => !p)}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0068FF] hover:underline cursor-pointer"
              >
                <Smartphone className="w-3 h-3" />
                <span>{isOverridden ? 'Đang dùng SĐT test (Đổi)' : 'Demo 1 mình? Đổi sang SĐT của bạn'}</span>
              </button>

              {editingTestPhone && (
                <div className="mt-2.5 w-full flex gap-1.5">
                  <input
                    type="tel"
                    value={testPhoneInput}
                    onChange={(e) => setTestPhoneInput(e.target.value)}
                    placeholder="Nhập SĐT Zalo test (VD: 090...)"
                    className="flex-1 h-8 px-2.5 rounded-lg border border-[#CBD5E1] text-xs outline-none focus:border-[#0068FF]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setDemoZaloOverride(testPhoneInput);
                      setVersion((v) => v + 1);
                      setEditingTestPhone(false);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#0068FF] text-white text-xs font-bold cursor-pointer"
                  >
                    Lưu
                  </button>
                  {isOverridden && (
                    <button
                      type="button"
                      onClick={() => {
                        setDemoZaloOverride('');
                        setTestPhoneInput('');
                        setVersion((v) => v + 1);
                        setEditingTestPhone(false);
                      }}
                      className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#475569] cursor-pointer"
                    >
                      Gốc
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'schedule' && (
            <div className="space-y-3">
              <p className="text-xs text-[#475569]">
                Để lại SĐT &amp; giờ muốn xem — thông tin gửi thẳng vào bảng lịch hẹn của chủ trọ:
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
                  onClick={handleOnlySaveSchedule}
                  className="h-9 px-3.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Gửi lịch
                </button>
              </div>
              {appointmentSaved && (
                <div className="p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#15803D]">
                  ✓ Đã gửi lịch hẹn phòng {room.roomCode} cho chủ trọ!
                </div>
              )}
            </div>
          )}

          {tab === 'preview' && (
            <div className="p-3.5 rounded-xl bg-[#E5EFFA] border border-[#BFDBFE] space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#1E3A8A]">
                <span>Khung chat Zalo chủ trọ nhận được:</span>
                <span className="px-2 py-0.5 rounded-full bg-white text-[#16A34A]">Phản hồi &lt; 1 phút</span>
              </div>
              <div className="bg-white rounded-xl rounded-tl-xs p-2.5 text-xs text-[#0F172A] shadow-2xs border border-blue-100 leading-relaxed">
                {prefilledMsg}
              </div>
              <div className="bg-[#0068FF] text-white rounded-xl rounded-tr-xs p-2.5 text-xs ml-6 shadow-2xs leading-relaxed">
                Chào bạn, phòng <strong>{room.roomCode}</strong> hiện đang <strong>Còn trống</strong> ạ. Bạn muốn qua xem lúc mấy giờ?
              </div>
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
              <span>{triedOpen ? `Thử mở lại Zalo ${room.roomCode}` : `Mở Zalo (${effectivePhone})`}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {triedOpen && (
              <div className="p-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] text-[#15803D] font-medium text-center">
                ✓ Đã sao chép mã <strong>{room.roomCode}</strong> &amp; dự toán vào bộ nhớ tạm.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTrackAndCopy('COPY_MSG')}
                className="h-10 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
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
