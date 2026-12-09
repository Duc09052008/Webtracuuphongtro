import { Check, Scale, X } from 'lucide-react';
import type { Room } from '../types';
import { computeDefaultMonthlyEstimate, formatDistance, formatMoney, formatPriceVnd } from '../utils/format';
import { ZaloBadgeIcon } from './Icons';

interface RoomCompareModalProps {
  rooms: Room[];
  onClose: () => void;
  onRemoveRoom: (roomId: number) => void;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
}

export function RoomCompareModal({
  rooms,
  onClose,
  onRemoveRoom,
  onOpenDetail,
  onQuickZalo,
}: RoomCompareModalProps) {
  if (rooms.length === 0) return null;

  const minTotal = Math.min(...rooms.map((r) => computeDefaultMonthlyEstimate(r)));
  const minDist = Math.min(...rooms.map((r) => r.distanceMeters));
  const maxArea = Math.max(...rooms.map((r) => r.areaSqm));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-4xl overflow-hidden my-6">
        <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-[#14B8A6]" />
            <div>
              <h2 className="text-base font-extrabold">So sánh chi tiết {rooms.length} phòng trọ</h2>
              <p className="text-xs text-slate-300">
                Đối chiếu giá gốc, tổng dự toán trọn gói/tháng, khoảng cách &amp; điều khoản cọc
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
            aria-label="Đóng bảng so sánh"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-x-auto p-5">
          <table className="w-full text-left border-collapse text-sm min-w-[600px]">
            <thead>
              <tr className="border-b border-[#E2E8F0]">
                <th className="py-3 pr-4 w-44 text-xs font-bold uppercase tracking-wider text-[#64748B] align-top">
                  Tiêu chí
                </th>
                {rooms.map((r) => (
                  <th key={r.roomId} className="py-3 px-3 align-top min-w-[200px]">
                    <div className="relative rounded-xl border border-[#E2E8F0] p-2.5 bg-[#F8FAFC]">
                      <button
                        type="button"
                        onClick={() => onRemoveRoom(r.roomId)}
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#DC2626] flex items-center justify-center shadow-xs cursor-pointer"
                        title="Bỏ khỏi so sánh"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold text-[#0F766E] truncate">
                          {r.wardName}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            r.status === 'AVAILABLE'
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-[#FEE2E2] text-[#B91C1C]'
                          }`}
                        >
                          {r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDetail(r);
                        }}
                        className="text-left text-xs font-bold text-[#0F172A] hover:text-[#0F766E] line-clamp-2 cursor-pointer"
                      >
                        {r.title}
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-xs sm:text-sm">
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Giá thuê cơ bản</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3 font-bold text-[#0F172A]">
                    {formatPriceVnd(r.monthlyPrice)}
                  </td>
                ))}
              </tr>
              <tr className="bg-[#F0FDFA]/60">
                <td className="py-3 pr-4 font-bold text-[#0F766E]">
                  Tổng dự toán / tháng
                  <div className="text-[10px] font-normal text-[#64748B]">(50kWh điện, 4m³/1ng nước, wifi, rác, xe)</div>
                </td>
                {rooms.map((r) => {
                  const total = computeDefaultMonthlyEstimate(r);
                  return (
                    <td key={r.roomId} className="py-3 px-3">
                      <span className="text-base font-extrabold text-[#0F766E]">
                        ~{formatMoney(total)}
                      </span>
                      {rooms.length > 1 && total === minTotal && (
                        <span className="ml-1.5 inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                          Tiết kiệm nhất
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Đơn giá điện / nước</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3 text-xs text-[#334155]">
                    Điện {formatMoney(r.electricityPrice)}/kWh
                    <br />
                    Nước {formatMoney(r.waterPrice)}/{r.waterBillingType === 'PER_PERSON' ? 'người' : 'm³'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Wifi / Rác / Gửi xe</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3 text-xs text-[#334155]">
                    {r.showDetailedFees === false ? (
                      <span className="text-[#64748B]">Trao đổi theo nhu cầu</span>
                    ) : (
                      <>
                        Wifi {formatMoney(r.wifiFee)} • Rác {formatMoney(r.garbageFee)}
                        <br />
                        Xe: {r.parkingFee === 0 ? 'Miễn phí' : formatMoney(r.parkingFee)}
                      </>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Tiền cọc &amp; Báo trước</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3 text-xs text-[#334155]">
                    Cọc <strong>{formatMoney(r.depositAmount)}</strong> • Báo trước {r.noticeDays} ngày
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Diện tích</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3 font-semibold text-[#0F172A]">
                    {r.areaSqm} m²
                    {rooms.length > 1 && r.areaSqm === maxArea && (
                      <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                        Rộng nhất
                      </span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Vị trí &amp; Khoảng cách</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3 text-xs text-[#334155]">
                    <strong>{r.wardName}</strong>
                    <br />
                    Cách {r.landmarkShortName}{' '}
                    <span className="font-bold text-[#0F766E]">{formatDistance(r.distanceMeters)}</span>
                    {rooms.length > 1 && r.distanceMeters === minDist && (
                      <span className="ml-1 inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                        Gần nhất
                      </span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#475569]">Tiện ích nổi bật</td>
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3">
                    <div className="flex flex-wrap gap-1">
                      {r.amenities.slice(0, 4).map((a) => (
                        <span
                          key={a.amenityId}
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#334155]"
                        >
                          <Check className="w-2.5 h-2.5 text-[#0F766E]" />
                          {a.label}
                        </span>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4" />
                {rooms.map((r) => (
                  <td key={r.roomId} className="py-3 px-3">
                    <div className="flex flex-col gap-1.5">
                      {r.status === 'AVAILABLE' && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onQuickZalo(r);
                          }}
                          className="h-9 px-3 rounded-lg bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ZaloBadgeIcon className="w-3.5 h-3.5" />
                          <span>Nhắn Zalo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDetail(r);
                        }}
                        className="h-9 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-semibold text-[#334155] cursor-pointer"
                      >
                        Xem chi tiết
                      </button>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
