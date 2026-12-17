import type { Room, UpsertRoomPayload } from '../types';

export function formatPriceVnd(price: number): string {
  return `${price.toLocaleString('vi-VN')}đ/tháng`;
}

export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters}m`;
  const km = (meters / 1000).toFixed(1).replace(/\.0$/, '');
  return `${km}km`;
}

export function formatRelativeTime(isoString: string): string {
  if (!isoString) return 'Vừa cập nhật';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Vừa cập nhật';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Hôm qua';
  if (days < 30) return `${days} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

export function normalizeCodeParam(code: string): string {
  return code.replace(/^#/, '').trim().toUpperCase();
}

export function computeDefaultMonthlyEstimate(room: Room, kwh = 50, waterUnits = 4, people = 1): number {
  const elec = Math.max(0, kwh) * room.electricityPrice;
  const water =
    room.waterBillingType === 'PER_PERSON'
      ? Math.max(1, people) * room.waterPrice
      : Math.max(0, waterUnits) * room.waterPrice;
  const serviceFees = room.showDetailedFees === false ? 0 : room.wifiFee + room.garbageFee + room.parkingFee;
  return room.monthlyPrice + elec + water + serviceFees;
}

export function buildZaloDeepLink(room: Room): string {
  const phone = (room.zaloPhone || '0963159660').replace(/\D/g, '');
  return `https://zalo.me/${phone}`;
}

export function buildZaloInquiryMessage(room: Room, estimatedMonthlyTotal?: number): string {
  const est = estimatedMonthlyTotal ?? computeDefaultMonthlyEstimate(room);
  return `Chào ${room.contactName || 'anh/chị'}, mình đang quan tâm "${room.title}" (${formatPriceVnd(
    room.monthlyPrice
  )}, dự kiến ~${formatMoney(est)}/tháng, ${room.wardName}, cách ${room.landmarkShortName} ${formatDistance(
    room.distanceMeters
  )}). Cho mình xác nhận phòng còn trống và đặt lịch xem nhé!`;
}

export function buildRoomShareUrl(room: Room): string {
  const cleanCode = normalizeCodeParam(room.roomCode);
  if (typeof window === 'undefined') return `#/phong/${cleanCode}`;
  return `${window.location.origin}${window.location.pathname}#/phong/${cleanCode}`;
}

export const VIET_BANKS: { bin: string; label: string }[] = [
  { bin: 'VCB', label: 'Vietcombank (VCB)' },
  { bin: 'MB', label: 'MB Bank' },
  { bin: 'TCB', label: 'Techcombank (TCB)' },
  { bin: 'BIDV', label: 'BIDV' },
  { bin: 'ICB', label: 'VietinBank (ICB)' },
  { bin: 'ACB', label: 'ACB' },
  { bin: 'VPB', label: 'VPBank' },
  { bin: 'TPB', label: 'TPBank' },
  { bin: 'STB', label: 'Sacombank' },
  { bin: 'VIB', label: 'VIB' },
  { bin: 'AGRIBANK', label: 'Agribank' },
  { bin: 'OCB', label: 'OCB' },
];

export function buildVietQrUrl(
  bankBin: string | null | undefined,
  accountNo: string | null | undefined,
  accountName: string | null | undefined,
  amount: number,
  description: string
): string | null {
  const bin = (bankBin ?? '').trim();
  const acc = (accountNo ?? '').replace(/[^A-Za-z0-9]/g, '');
  if (!bin || !acc) return null;
  const params = new URLSearchParams();
  if (amount > 0) params.set('amount', String(Math.round(amount)));
  if (description.trim()) params.set('addInfo', description.trim().slice(0, 60));
  if (accountName?.trim()) params.set('accountName', accountName.trim());
  return `https://img.vietqr.io/image/${encodeURIComponent(bin)}-${encodeURIComponent(acc)}-compact2.png?${params.toString()}`;
}

export function isValidVnPhone(phone: string | undefined | null): boolean {
  if (!phone) return false;
  return /^0\d{9}$/.test(phone.trim());
}

export function isValidEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function daysUntilDate(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function validateRoomPayload(payload: UpsertRoomPayload): string | null {
  const cleanCode = normalizeCodeParam(payload.roomCode);
  if (cleanCode.length < 2 || cleanCode.length > 15 || !/^[A-Z0-9]+$/.test(cleanCode)) {
    return 'Mã phòng phải từ 2–15 ký tự chữ hoặc số (VD: #P102).';
  }
  if (!payload.title || payload.title.trim().length < 8) {
    return 'Tiêu đề phòng phải có ít nhất 8 ký tự mô tả rõ ràng.';
  }
  if (!Number.isFinite(payload.distanceMeters) || payload.distanceMeters < 50 || payload.distanceMeters > 15000) {
    return 'Khoảng cách tới điểm mốc phải từ 50m đến 15.000m (15km).';
  }
  if (!Number.isFinite(payload.monthlyPrice) || payload.monthlyPrice < 800000 || payload.monthlyPrice > 15000000) {
    return 'Giá thuê cơ bản phải từ 800.000đ đến 15.000.000đ/tháng.';
  }
  if (!Number.isFinite(payload.areaSqm) || payload.areaSqm < 10 || payload.areaSqm > 80) {
    return 'Diện tích phòng thực tế phải từ 10m² đến 80m².';
  }
  if (!Number.isFinite(payload.depositAmount) || payload.depositAmount < 0 || payload.depositAmount > payload.monthlyPrice * 2) {
    return `Tiền cọc không được âm và không vượt quá 2 tháng tiền thuê (${formatMoney(payload.monthlyPrice * 2)}).`;
  }
  if (payload.depositAmount > 0 && payload.depositAmount < 300000) {
    return 'Tiền cọc nếu thu thì tối thiểu 300.000đ (hoặc chọn 0đ nếu không cọc).';
  }
  if (!Number.isFinite(payload.noticeDays) || payload.noticeDays < 0 || payload.noticeDays > 60) {
    return 'Số ngày báo trước trả cọc phải từ 0 đến 60 ngày.';
  }
  if (!Number.isFinite(payload.electricityPrice) || (payload.electricityPrice !== 0 && (payload.electricityPrice < 1500 || payload.electricityPrice > 6000))) {
    return 'Đơn giá điện phải là 0đ (bao điện) hoặc từ 1.500đ đến 6.000đ/kWh.';
  }
  if (payload.waterBillingType === 'PER_PERSON') {
    if (!Number.isFinite(payload.waterPrice) || (payload.waterPrice !== 0 && (payload.waterPrice < 30000 || payload.waterPrice > 250000))) {
      return 'Nước khoán theo người phải là 0đ hoặc từ 30.000đ đến 250.000đ/người.';
    }
  } else {
    if (!Number.isFinite(payload.waterPrice) || (payload.waterPrice !== 0 && (payload.waterPrice < 5000 || payload.waterPrice > 45000))) {
      return 'Đơn giá nước theo đồng hồ m³ phải là 0đ hoặc từ 5.000đ đến 45.000đ/m³.';
    }
  }
  if (!Number.isFinite(payload.wifiFee) || payload.wifiFee < 0 || payload.wifiFee > 300000) {
    return 'Phí Wi-Fi không hợp lệ (0đ – 300.000đ/tháng).';
  }
  if (!Number.isFinite(payload.garbageFee) || payload.garbageFee < 0 || payload.garbageFee > 150000) {
    return 'Phí rác & vệ sinh không hợp lệ (0đ – 150.000đ/tháng).';
  }
  if (!Number.isFinite(payload.parkingFee) || payload.parkingFee < 0 || payload.parkingFee > 300000) {
    return 'Phí gửi xe không hợp lệ (0đ – 300.000đ/tháng).';
  }
  if (!isValidVnPhone(payload.zaloPhone)) {
    return 'Số Zalo nhận tin phải gồm đúng 10 chữ số bắt đầu bằng số 0 (VD: 0901002026).';
  }
  return null;
}
