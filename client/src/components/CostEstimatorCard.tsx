import { AlertCircle, Calculator, Droplets, ShieldCheck, Trash2, Users, Wifi, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Room } from '../types';
import { formatMoney } from '../utils/format';

interface CostEstimatorCardProps {
  room: Room;
  onEstimateChange?: (total: number) => void;
}

export function CostEstimatorCard({ room, onEstimateChange }: CostEstimatorCardProps) {
  const [kwhInput, setKwhInput] = useState('50');
  const [waterInput, setWaterInput] = useState(room.waterBillingType === 'PER_PERSON' ? '1' : '4');
  const [occupants, setOccupants] = useState<1 | 2 | 3>(1);
  const [includeWifi, setIncludeWifi] = useState(true);
  const [includeParking, setIncludeParking] = useState(room.parkingFee > 0);
  const [warning, setWarning] = useState<string | null>(null);

  const handleSelectOccupants = (n: 1 | 2 | 3) => {
    setOccupants(n);
    if (room.waterBillingType === 'PER_PERSON') {
      setWaterInput(String(n));
    }
  };

  const parsedKwh = Number(kwhInput);
  const parsedWater = Number(waterInput);

  const safeKwh = kwhInput.trim() === '' || Number.isNaN(parsedKwh) || parsedKwh < 0 ? 0 : parsedKwh;
  const safeWater =
    waterInput.trim() === '' || Number.isNaN(parsedWater) || parsedWater < 0
      ? room.waterBillingType === 'PER_PERSON'
        ? 1
        : 0
      : parsedWater;

  useEffect(() => {
    if ((kwhInput !== '' && parsedKwh < 0) || (waterInput !== '' && parsedWater < 0)) {
      setWarning('Số điện hoặc nước không được âm — hệ thống tự áp dụng mức tối thiểu hợp lệ.');
    } else {
      setWarning(null);
    }
  }, [kwhInput, waterInput, parsedKwh, parsedWater]);

  const showDetailed = room.showDetailedFees !== false;
  const elecTotal = safeKwh * room.electricityPrice;
  const waterTotal = safeWater * room.waterPrice;
  const wifiTotal = showDetailed && includeWifi ? room.wifiFee : 0;
  const parkingTotal = showDetailed && includeParking ? room.parkingFee : 0;
  const garbageTotal = showDetailed ? room.garbageFee : 0;
  const grandTotal =
    room.monthlyPrice + elecTotal + waterTotal + wifiTotal + garbageTotal + parkingTotal;

  useEffect(() => {
    onEstimateChange?.(grandTotal);
  }, [grandTotal, onEstimateChange]);

  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F1F5F9]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] flex items-center justify-center">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Dự toán tổng chi phí thực tế hàng tháng
            </h2>
            <p className="text-xs text-[#64748B]">
              Minh bạch đơn giá điện, nước, wifi và rác trước khi hẹn xem phòng
            </p>
          </div>
        </div>
        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D]">
          Không phí ẩn
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1]">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E]">
          <Users className="w-4 h-4 shrink-0" />
          <span>Tính chia tiền ở ghép:</span>
        </div>
        <div className="flex items-center gap-1.5">
          {([1, 2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleSelectOccupants(n)}
              className={`h-8 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                occupants === n
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#0F766E]'
              }`}
            >
              {n === 1 ? 'Ở 1 mình' : `Ở ghép ${n} người`}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <label className="flex items-center justify-between text-xs font-bold text-[#334155] mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              Mức điện dự kiến · kWh
            </span>
            <span className="text-[#0F766E]">{formatMoney(room.electricityPrice)}/kWh</span>
          </label>
          <input
            type="number"
            min={0}
            value={kwhInput}
            onChange={(e) => setKwhInput(e.target.value)}
            placeholder="Mặc định 50 kWh"
            className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white focus:border-[#0F766E] outline-none text-sm font-semibold"
          />
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <label className="flex items-center justify-between text-xs font-bold text-[#334155] mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-sky-500" />
              {room.waterBillingType === 'PER_PERSON'
                ? 'Số người ở · khoán nước'
                : 'Mức nước dự kiến · m³'}
            </span>
            <span className="text-[#0F766E]">
              {formatMoney(room.waterPrice)}/{room.waterBillingType === 'PER_PERSON' ? 'người' : 'm³'}
            </span>
          </label>
          <input
            type="number"
            min={0}
            value={waterInput}
            onChange={(e) => setWaterInput(e.target.value)}
            placeholder={room.waterBillingType === 'PER_PERSON' ? '1 người' : '4 m³'}
            className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white focus:border-[#0F766E] outline-none text-sm font-semibold"
          />
        </div>
      </div>

      {warning && (
        <div className="mt-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs font-semibold text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{warning}</span>
        </div>
      )}

      <div className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center justify-between text-[#334155]">
          <span>Tiền thuê phòng cơ bản</span>
          <span className="font-bold text-[#0F172A]">{formatMoney(room.monthlyPrice)}</span>
        </div>
        <div className="flex items-center justify-between text-[#334155]">
          <span>
            Tiền điện · {safeKwh} kWh × {formatMoney(room.electricityPrice)}
          </span>
          <span className="font-semibold">{formatMoney(elecTotal)}</span>
        </div>
        <div className="flex items-center justify-between text-[#334155]">
          <span>
            Tiền nước · {safeWater}{' '}
            {room.waterBillingType === 'PER_PERSON' ? 'người' : 'm³'} ×{' '}
            {formatMoney(room.waterPrice)}
          </span>
          <span className="font-semibold">{formatMoney(waterTotal)}</span>
        </div>
        {showDetailed ? (
          <>
            <div className="flex items-center justify-between text-[#334155]">
              <span className="inline-flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5 text-[#64748B]" />
                Phí vệ sinh &amp; thu gom rác
              </span>
              <span className="font-semibold">{formatMoney(room.garbageFee)}</span>
            </div>

            <label className="flex items-center justify-between text-[#334155] cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeWifi}
                  onChange={(e) => setIncludeWifi(e.target.checked)}
                  className="accent-[#0F766E]"
                />
                <Wifi className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Wi-Fi tốc độ cao</span>
              </span>
              <span className="font-semibold">
                {includeWifi ? formatMoney(room.wifiFee) : 'Không dùng'}
              </span>
            </label>

            <label className="flex items-center justify-between text-[#334155] cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeParking}
                  onChange={(e) => setIncludeParking(e.target.checked)}
                  className="accent-[#0F766E]"
                />
                <span>Phí gửi xe máy</span>
              </span>
              <span className="font-semibold">
                {room.parkingFee === 0
                  ? 'Miễn phí'
                  : includeParking
                  ? formatMoney(room.parkingFee)
                  : 'Không gửi'}
              </span>
            </label>
          </>
        ) : (
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-xs text-[#475569]">
            <span>Dịch vụ thêm (Wi-Fi, Rác, Gửi xe...)</span>
            <span className="font-bold text-[#0F172A]">Trao đổi theo nhu cầu khi xem phòng</span>
          </div>
        )}

        <div className="pt-3 mt-2 border-t border-[#E2E8F0] space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-extrabold text-[#0F172A]">
                {showDetailed ? 'Tổng chi phí dự kiến mỗi tháng' : 'Dự kiến Phòng + Điện + Nước'}
              </div>
              <div className="text-[11px] text-[#64748B]">
                {showDetailed
                  ? 'Tự động gửi kèm sang Zalo để chủ trọ xác nhận'
                  : 'Chưa tính dịch vụ phát sinh tùy nhu cầu sử dụng'}
              </div>
            </div>
            <div className="text-xl font-extrabold text-[#0F766E]">{formatMoney(grandTotal)}</div>
          </div>

          {occupants > 1 && (
            <div className="p-2.5 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] flex items-center justify-between text-xs font-bold text-[#14532D]">
              <span>Chia đều cho {occupants} người ở ghép:</span>
              <span className="text-sm font-extrabold text-[#16A34A]">
                ~{formatMoney(grandTotal / occupants)} / người / tháng
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 p-3.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-start gap-2.5 text-xs text-[#115E59]">
        <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Minh bạch đặt cọc &amp; hợp đồng:</span> Tiền cọc giữ phòng{' '}
          <strong>{formatMoney(room.depositAmount)}</strong> • Báo trước tối thiểu{' '}
          <strong>{room.noticeDays} ngày</strong> khi chuyển đi để được hoàn trả 100% tiền cọc.
        </div>
      </div>
    </section>
  );
}
