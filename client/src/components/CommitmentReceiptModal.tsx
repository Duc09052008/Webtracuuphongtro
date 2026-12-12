import {
  AlertTriangle,
  BadgeCheck,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FileCheck2,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { logZaloInquiry } from '../api';
import type { Room } from '../types';
import { buildZaloDeepLink, formatMoney } from '../utils/format';
import { ZaloBadgeIcon } from './Icons';

interface CommitmentReceiptModalProps {
  room: Room;
  estimatedTotal: number;
  zaloPhone: string;
  canLogInquiry?: boolean;
  onClose: () => void;
  onOpenReport: () => void;
}

const DEPOSIT_SAFETY_RULES = [
  'Chỉ chuyển cọc sau khi đã đến xem phòng trực tiếp (hoặc gọi video quay trực tiếp số phòng & công tơ điện nước).',
  'Ghi rõ đúng 100% giá phòng, điện, nước, phụ phí và ngày trả cọc trên Phiếu này vào giấy biên nhận / hợp đồng.',
  'Chụp ảnh chỉ số đồng hồ điện, đồng hồ nước lúc bàn giao chìa khóa để tránh chênh số tháng đầu.',
  'Nếu chủ trọ báo giá khác hoặc thu thêm phí ngoài Phiếu cam kết, không đặt cọc và bấm "Báo sai giá" ngay trên web.',
  'Không chuyển tiền qua tài khoản trung gian không đứng tên chủ phòng / người điều phối xác thực.',
];

export function CommitmentReceiptModal({
  room,
  estimatedTotal,
  zaloPhone,
  canLogInquiry = true,
  onClose,
  onOpenReport,
}: CommitmentReceiptModalProps) {
  const [checkedSteps, setCheckedSteps] = useState<number[]>([0, 1]);
  const [copied, setCopied] = useState(false);
  const [loggedSnapshot, setLoggedSnapshot] = useState(false);

  const nowStr = new Date().toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const receiptId = `NX-${room.roomCode.replace('#', '')}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;

  const waterUnit = room.waterBillingType === 'PER_PERSON' ? 'người/tháng' : 'm³';
  const trustScore = room.ownerTrustScore ?? 95;

  const receiptText = [
    `[PHIẾU CHỐT THÔNG SỐ PHÒNG NEXUS] Mã: ${receiptId}`,
    `• Phòng: ${room.roomCode} (${room.areaSqm}m²) — ${room.address}`,
    `• Người phụ trách: ${room.contactName} (Zalo: ${zaloPhone}) | Uy tín: ${trustScore}/100`,
    `• Giá thuê niêm yết: ${formatMoney(room.monthlyPrice)}/tháng`,
    `• Điện: ${formatMoney(room.electricityPrice)}/kWh | Nước: ${formatMoney(room.waterPrice)}/${waterUnit}`,
    room.showDetailedFees === false
      ? `• Dịch vụ khác (Wifi/Rác/Xe): Trao đổi trực tiếp theo nhu cầu khi xem phòng`
      : `• Phụ phí: Wifi ${formatMoney(room.wifiFee)}, Rác ${formatMoney(room.garbageFee)}, Xe ${room.parkingFee === 0 ? 'Miễn phí' : formatMoney(room.parkingFee)}`,
    `• Tổng dự toán khách đã tính: ~${formatMoney(estimatedTotal)}/tháng`,
    `• Tiền cọc tối đa: ${formatMoney(room.depositAmount)} (Báo trước ${room.noticeDays} ngày hoàn 100%)`,
    `• Thời điểm xuất phiếu đối chiếu: ${nowStr}`,
    `=> Nhờ anh/chị xác nhận lại bằng tin nhắn Zalo đúng các đơn giá trên trước khi em qua xem phòng & đặt cọc.`,
  ].join('\n');

  const zaloWithReceiptUrl = buildZaloDeepLink(room);

  const toggleRule = (idx: number) => {
    setCheckedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleCopy = async (channel: 'COMMITMENT_ZALO' | 'COMMITMENT_COPY' = 'COMMITMENT_COPY') => {
    try {
      await navigator.clipboard.writeText(receiptText);
    } catch {
      // ignore clipboard restriction
    }
    setCopied(true);
    if (canLogInquiry && !loggedSnapshot) {
      setLoggedSnapshot(true);
      logZaloInquiry(room.roomId, estimatedTotal, channel, {
        appointmentNote: `Xuất Phiếu chốt giá ${receiptId} (Giá thuê ${formatMoney(room.monthlyPrice)} • Dự toán ~${formatMoney(estimatedTotal)}/th)`,
        leadStatus: 'NEW',
      }).catch(() => {});
    }
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-xl overflow-hidden my-auto">
        <div className="px-5 py-4 bg-[#0F766E] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold leading-tight">
                Phiếu Cam Kết Giá &amp; An Toàn Đặt Cọc
              </h3>
              <p className="text-xs text-teal-100">
                Mã đối chiếu {receiptId} • Xuất lúc {nowStr}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Đóng phiếu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {(room.openReportCount ?? 0) > 0 && (
            <div className="py-2 px-3 rounded-lg bg-[#FEF2F2] flex items-start gap-2.5 text-xs text-[#991B1B] max-w-[58ch]">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <span>
                <strong>Lưu ý thận trọng:</strong> Phòng trọ này hiện đang có{' '}
                {room.openReportCount} phản ánh chờ xác minh. Tuyệt đối yêu cầu chủ phòng xác nhận lại bằng văn bản Zalo bên dưới trước khi đặt cọc.
              </span>
            </div>
          )}

          {/* Timestamped Snapshot */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <div>
                <span className="text-xs font-bold text-[#475569]">
                  Thông số niêm yết công khai
                </span>
                <div className="text-sm font-extrabold text-[#0F172A]">
                  {room.wardName} • {room.areaSqm}m² • {room.landmarkShortName}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                <BadgeCheck className="w-3.5 h-3.5" />
                Uy tín chủ: {trustScore}/100
              </span>
            </div>
            <div className="h-px bg-[#E2E8F0]" />

            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div className="text-[#64748B]">Tiền thuê chốt:</div>
              <div className="font-extrabold text-[#0F766E] text-right">
                {formatMoney(room.monthlyPrice)}/tháng
              </div>
              <div className="text-[#64748B]">Đơn giá điện:</div>
              <div className="font-bold text-[#0F172A] text-right">
                {room.electricityPrice === 0 ? 'Bao điện' : `${formatMoney(room.electricityPrice)}/kWh`}
              </div>
              <div className="text-[#64748B]">Đơn giá nước:</div>
              <div className="font-bold text-[#0F172A] text-right">
                {room.waterPrice === 0 ? 'Bao nước' : `${formatMoney(room.waterPrice)}/${waterUnit}`}
              </div>
              <div className="text-[#475569]">Wifi / Rác / Gửi xe:</div>
              <div className="font-semibold text-[#0F172A] text-right">
                {room.showDetailedFees !== false
                  ? `${formatMoney(room.wifiFee)} / ${formatMoney(room.garbageFee)} / ${
                      room.parkingFee === 0 ? 'Free' : formatMoney(room.parkingFee)
                    }`
                  : 'Thỏa thuận trực tiếp khi xem'}
              </div>
              <div className="text-[#64748B]">Tiền cọc tối đa:</div>
              <div className="font-extrabold text-[#0F172A] text-right">
                {formatMoney(room.depositAmount)} (báo trước {room.noticeDays} ngày)
              </div>
              <div className="text-[#64748B]">Tổng dự toán/tháng:</div>
              <div className="font-extrabold text-[#15803D] text-right">
                ~{formatMoney(estimatedTotal)}/tháng
              </div>
            </div>
          </div>

          {/* 5 Golden Rules Checklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-[#0F172A] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                Checklist 5 bước chống lật kèo &amp; lừa cọc
              </h4>
              <span className="text-xs font-bold text-[#0F766E]">
                {checkedSteps.length}/{DEPOSIT_SAFETY_RULES.length} đã kiểm tra
              </span>
            </div>
            <div className="space-y-1.5">
              {DEPOSIT_SAFETY_RULES.map((rule, idx) => {
                const checked = checkedSteps.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleRule(idx)}
                    className={`w-full text-left p-2.5 rounded-xl border text-xs flex items-start gap-2.5 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]'
                        : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#334155]'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[#475569] shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{rule}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="h-px bg-[#E2E8F0]" />
          <div className="pt-1 space-y-2">
            <a
              href={zaloWithReceiptUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => void handleCopy('COMMITMENT_ZALO')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <ZaloBadgeIcon className="w-4 h-4" />
              <span>Gửi Phiếu Chốt Giá qua Zalo ({zaloPhone})</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy('COMMITMENT_COPY')}
                className="py-2 px-3 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-bold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Đã sao chép phiếu!' : 'Sao chép làm bằng chứng'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReport();
                }}
                className="py-2 px-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-red-100 text-xs font-bold text-[#DC2626] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Chủ báo khác? Tố cáo</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
