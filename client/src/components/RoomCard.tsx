import { BadgeCheck, Heart, MapPin, Maximize2, Scale } from 'lucide-react';
import type { Room } from '../types';
import { computeDefaultMonthlyEstimate, formatDistance, formatMoney, formatPriceVnd } from '../utils/format';
import { ZaloBadgeIcon } from './Icons';

interface RoomCardProps {
  room: Room;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
  onToggleSave?: (room: Room) => void;
  compareSelected?: boolean;
  onToggleCompare?: (room: Room) => void;
}

export function RoomCard({
  room,
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
  compareSelected,
  onToggleCompare,
}: RoomCardProps) {
  const isAvailable = room.status === 'AVAILABLE';
  const estMonthly = computeDefaultMonthlyEstimate(room);

  return (
    <article className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#0F766E]/45 hover:shadow-lg hover:shadow-slate-200/60 transition-all duration-200 flex flex-col overflow-hidden">
      {/* Photo + Minimal Overlays */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
        <button
          type="button"
          onClick={() => onOpenDetail(room)}
          className="w-full h-full text-left cursor-pointer block"
        >
          <img
            src={room.primaryImageUrl}
            alt={room.title}
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              isAvailable ? '' : 'grayscale-[25%] opacity-90'
            }`}
            loading="lazy"
          />
        </button>

        <div className="absolute inset-x-0 top-0 p-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/45 via-black/10 to-transparent pointer-events-none">
          {isAvailable ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#16A34A] text-white shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Còn trống
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#DC2626] text-white shadow-sm">
              Đã nhận cọc
            </span>
          )}

          <span className="px-2.5 py-1 rounded-md text-xs font-extrabold tracking-wide bg-slate-900/80 text-white backdrop-blur-xs">
            {room.roomCode}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-center justify-between pointer-events-none">
          {room.ownerVerified ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 text-[#0F766E] text-[10px] font-bold shadow-2xs backdrop-blur-xs">
              <BadgeCheck className="w-3 h-3" />
              Đã xác thực
            </span>
          ) : (
            <span />
          )}

          {onToggleSave && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(room);
              }}
              aria-label={room.isSaved ? 'Bỏ lưu phòng' : 'Lưu phòng yêu thích'}
              className={`pointer-events-auto w-8 h-8 rounded-full flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
                room.isSaved
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-white/90 hover:bg-white text-[#475569] hover:text-[#DC2626]'
              }`}
            >
              <Heart className={`w-4 h-4 ${room.isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 flex-1 flex flex-col">
        <button type="button" onClick={() => onOpenDetail(room)} className="text-left cursor-pointer">
          <h3 className="text-[15px] font-bold text-[#0F172A] leading-snug line-clamp-2 group-hover:text-[#0F766E] transition-colors min-h-[42px]">
            {room.title}
          </h3>
        </button>

        {/* Price + Area */}
        <div className="mt-2.5 flex items-baseline justify-between gap-2">
          <div>
            <span className="text-[17px] font-extrabold text-[#0F766E] tracking-tight">
              {formatPriceVnd(room.monthlyPrice)}
            </span>
            <p className="text-[11px] text-[#64748B] font-medium">
              Ước tính trọn gói: <strong className="text-[#334155]">~{formatMoney(estMonthly)}/tháng</strong>
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] bg-[#F1F5F9] px-2 py-0.5 rounded-md shrink-0">
            <Maximize2 className="w-3 h-3 text-[#64748B]" />
            {room.areaSqm}m²
          </span>
        </div>

        {/* Distance & Ward */}
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#475569]">
          <MapPin className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
          <span className="truncate font-medium">
            Cách {room.landmarkShortName} {formatDistance(room.distanceMeters)}
          </span>
          <span className="text-[#CBD5E1]">•</span>
          <span className="shrink-0 text-[#64748B]">{room.wardName}</span>
        </div>

        {/* Feature Pills + Community Verification Cue */}
        <div className="mt-3 flex flex-wrap gap-1.5 min-h-[26px]">
          {room.amenities.slice(0, 3).map((am) => (
            <span
              key={am.amenityId}
              className="text-[11px] font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md"
            >
              {am.label}
            </span>
          ))}
        </div>

        {(room.openReportCount ?? 0) > 0 ? (
          <div className="mt-2 text-[11px] font-bold text-[#DC2626] flex items-center gap-1">
            <span>⚠ Đang kiểm chứng ({room.openReportCount} phản ánh)</span>
          </div>
        ) : (
          <div className="mt-2 text-[11px] font-semibold text-[#0F766E] flex items-center justify-between gap-2">
            <span>
              {(room.verifiedMatchCount ?? 0) > 0
                ? `✓ ${room.verifiedMatchCount} người xác nhận đúng tin`
                : '✓ Cam kết đúng giá niêm yết'}
            </span>
            <span className="text-[#64748B] font-bold">
              Uy tín {room.ownerTrustScore ?? 95}/100
            </span>
          </div>
        )}

        {/* Bottom CTA + Clean Compare Button */}
        <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center gap-2">
          {isAvailable ? (
            <button
              type="button"
              onClick={() => onQuickZalo(room)}
              className="flex-1 h-10 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
            >
              <ZaloBadgeIcon className="w-4 h-4" />
              <span>Liên hệ Zalo {room.roomCode}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenDetail(room)}
              className="flex-1 h-10 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#64748B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Đã cọc • Xem phòng khác</span>
            </button>
          )}

          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(room)}
              title={compareSelected ? 'Bỏ khỏi so sánh' : 'So sánh phòng này'}
              className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                compareSelected
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-white border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] hover:text-[#0F766E]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{compareSelected ? 'Đã chọn' : 'So sánh'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
