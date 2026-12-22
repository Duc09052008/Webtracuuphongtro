import { BadgeCheck, Heart, Lock, MapPin, Scale } from 'lucide-react';
import type { Room } from '../types';
import { formatDistance, formatMoney } from '../utils/format';
import { ZaloBadgeIcon } from './Icons';

interface RoomCardProps {
  room: Room;
  layout?: 'grid' | 'list';
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
  onToggleSave?: (room: Room) => void;
  compareSelected?: boolean;
  onToggleCompare?: (room: Room) => void;
}

export function RoomCard({
  room,
  layout = 'grid',
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
  compareSelected,
  onToggleCompare,
}: RoomCardProps) {
  const isAvailable = room.status === 'AVAILABLE';
  const isList = layout === 'list';

  const photoNode = (
    <div
      className={`relative overflow-hidden bg-slate-100 shrink-0 ${
        isList ? 'w-full sm:w-[250px] aspect-[16/10] sm:aspect-auto sm:min-h-[205px]' : 'aspect-[16/10] w-full'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenDetail(room)}
        className="w-full h-full text-left cursor-pointer block"
      >
        <img
          src={room.primaryImageUrl}
          alt={room.title}
          className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 ${
            isAvailable ? '' : 'grayscale-[25%] opacity-90'
          }`}
          loading="lazy"
        />
      </button>

      <div className="absolute inset-x-0 top-0 p-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/55 via-black/15 to-transparent pointer-events-none">
        {isAvailable ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#15803D]/92 backdrop-blur-md text-white shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-[#86EFAC]" />
            Còn trống
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#B91C1C]/92 backdrop-blur-md text-white shadow-sm">
            Đã nhận cọc
          </span>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-center justify-between pointer-events-none">
        {room.ownerVerified ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/94 backdrop-blur-md text-[#0D6E66] text-[11px] font-bold shadow-xs border border-white/60">
            <BadgeCheck className="w-3.5 h-3.5 text-[#0D6E66]" />
            Chính chủ duyệt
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
            className={`nexus-btn pointer-events-auto w-8 h-8 rounded-full flex items-center justify-center shadow-sm cursor-pointer ${
              room.isSaved
                ? 'bg-[#DC2626] text-white'
                : 'bg-white/92 backdrop-blur-md hover:bg-white text-[#475569] hover:text-[#DC2626]'
            }`}
          >
            <Heart className={`w-4 h-4 ${room.isSaved ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <article
      className={`group nexus-surface nexus-card-lift rounded-2xl hover:border-[#0D6E66]/55 overflow-hidden ${
        isList ? 'flex flex-col sm:flex-row' : 'flex flex-col'
      }`}
    >
      {photoNode}

      {/* Content */}
      <div className={`p-4.5 sm:p-5 flex-1 flex flex-col justify-between min-w-0 ${isList ? 'sm:p-5' : ''}`}>
        <div>
          <button type="button" onClick={() => onOpenDetail(room)} className="text-left cursor-pointer w-full">
            <h3
              className={`text-[15px] font-bold text-[#0F172A] leading-snug line-clamp-2 group-hover:text-[#0D6E66] transition-colors ${
                isList ? 'sm:text-base' : 'min-h-[42px]'
              }`}
            >
              {room.title}
            </h3>
          </button>

          {/* Price + Area */}
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1">
              <span
                className={`text-[19px] font-extrabold tracking-tight nexus-num ${
                  isAvailable ? 'text-[#0D6E66]' : 'text-[#64748B]'
                }`}
              >
                {formatMoney(room.monthlyPrice)}
              </span>
              <span className="text-xs text-[#64748B] font-medium">/tháng</span>
            </div>
            <span className="inline-flex items-center text-xs font-bold text-[#334155] bg-slate-100 px-2.5 py-0.5 rounded-lg shrink-0 nexus-num">
              {room.areaSqm}m²
            </span>
          </div>

          {/* Distance & Ward */}
          <div className="mt-2.5 flex items-start gap-1.5 text-xs text-[#475569]">
            <MapPin className="w-3.5 h-3.5 text-[#0D6E66] shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">
              Cách {room.landmarkShortName} {formatDistance(room.distanceMeters)} · {room.wardName}
            </span>
          </div>

          {/* Feature Pills */}
          <div className="mt-3 flex flex-wrap gap-1.5 min-h-[28px]">
            {room.amenities.slice(0, isList ? 5 : 3).map((am) => (
              <span
                key={am.amenityId}
                className="text-[11px] font-semibold text-[#334155] bg-[#F8FAFC] border border-slate-200/90 px-2.5 py-0.5 rounded-lg"
              >
                {am.label}
              </span>
            ))}
          </div>

          {(room.openReportCount ?? 0) > 0 ? (
            <div className="mt-3 text-xs font-bold text-[#B91C1C] flex items-center gap-1">
              <span>⚠ Đang kiểm chứng phản ánh</span>
            </div>
          ) : (
            <div className="mt-3 text-xs font-semibold text-[#0D6E66] truncate">
              {(room.verifiedMatchCount ?? 0) > 0
                ? '✓ Đã xác thực thực tế'
                : room.showDetailedFees === false
                ? '✓ Rõ điện nước · Phụ phí thỏa thuận'
                : '✓ Cam kết đúng giá niêm yết'}
            </div>
          )}
        </div>

        {/* Bottom CTA + Compact Compare Button */}
        <div
          className={`mt-4 pt-3.5 border-t border-slate-100 flex items-center gap-2 ${
            isList ? 'sm:max-w-[360px]' : ''
          }`}
        >
          {isAvailable ? (
            <button
              type="button"
              onClick={() => onQuickZalo(room)}
              className="nexus-btn flex-1 h-10 rounded-xl bg-gradient-to-r from-[#0068FF] to-[#0055D4] hover:from-[#0055D4] hover:to-[#0046B8] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:shadow-md cursor-pointer"
            >
              <ZaloBadgeIcon className="w-4 h-4" />
              <span>Liên hệ Zalo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenDetail(room)}
              className="nexus-btn flex-1 h-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-[#334155] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Đã cọc · Xem phòng khác</span>
            </button>
          )}

          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(room)}
              title={compareSelected ? 'Bỏ khỏi so sánh' : 'So sánh phòng này'}
              className={`nexus-btn h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                compareSelected
                  ? 'bg-[#0D6E66] border-[#0D6E66] text-white shadow-xs'
                  : 'bg-white border-slate-200 hover:border-[#0D6E66] text-[#475569] hover:text-[#0D6E66]'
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
