import { Check, Copy, ExternalLink, X } from 'lucide-react';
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

  if (!room) return null;

  const estTotal = estimatedMonthlyTotal ?? computeDefaultMonthlyEstimate(room);
  const zaloUrl = buildZaloDeepLink(room);
  const prefilledMsg = buildZaloInquiryMessage(room, estTotal);

  const handleTrackAndCopy = async (channel: string) => {
    setTriedOpen(true);
    try {
      await navigator.clipboard.writeText(prefilledMsg);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // ignore clipboard errors
    }
    logZaloInquiry(room.roomId, estTotal, channel).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 bg-[#0068FF] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ZaloBadgeIcon className="w-6 h-6" />
            <div>
              <h3 className="font-bold text-base">Kết nối Zalo phòng {room.roomCode}</h3>
              <p className="text-xs text-blue-100">{room.contactName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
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
              {room.wardName} • Cách {room.landmarkShortName} {formatDistance(room.distanceMeters)} •
              Dự kiến trọn gói ~{formatMoney(estTotal)}/tháng
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-[#CBD5E1] bg-white">
            <QRCodeSVG value={zaloUrl} size={148} level="M" includeMargin={false} />
            <p className="mt-2.5 text-xs text-[#475569] text-center font-medium">
              Quét mã QR bằng Zalo trên điện thoại để nhắn ngay ({room.zaloPhone})
            </p>
          </div>

          <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E3A8A]">
            <p className="font-semibold mb-1">Tin nhắn soạn sẵn gửi kèm mã {room.roomCode}:</p>
            <p className="italic text-[#1E40AF] line-clamp-3">“{prefilledMsg}”</p>
          </div>

          <div className="flex flex-col gap-2">
            <a
              href={zaloUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => handleTrackAndCopy('ZALO_WEB')}
              className="w-full h-11 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ZaloBadgeIcon className="w-4 h-4" />
              <span>{triedOpen ? `Thử mở lại Zalo ${room.roomCode}` : `Mở Zalo tư vấn phòng ${room.roomCode}`}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {triedOpen && (
              <div className="p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] text-[#15803D] font-medium">
                ✓ Đã lưu sẵn mã <strong>{room.roomCode}</strong> vào bộ nhớ tạm. Nếu mở từ Facebook/Zalo chưa tự điền, hãy bấm <strong>Dán</strong> vào khung chat.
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
