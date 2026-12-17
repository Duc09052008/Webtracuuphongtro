import { Copy, MessageCircle, QrCode, X } from 'lucide-react';
import type { FormEvent } from 'react';
import type { AuthUser, LeadStatus, MonthlyBill, Room, RoomTenant } from '../../types';
import { buildVietQrUrl, formatMoney, VIET_BANKS } from '../../utils/format';

export function LandlordLeadModal({
  rooms,
  leadRoomId,
  setLeadRoomId,
  leadCustomerName,
  setLeadCustomerName,
  leadCustomerPhone,
  setLeadCustomerPhone,
  leadInitialStatus,
  setLeadInitialStatus,
  leadNote,
  setLeadNote,
  creatingLead,
  onClose,
  onSubmit,
}: {
  rooms: Room[];
  leadRoomId: number;
  setLeadRoomId: (id: number) => void;
  leadCustomerName: string;
  setLeadCustomerName: (v: string) => void;
  leadCustomerPhone: string;
  setLeadCustomerPhone: (v: string) => void;
  leadInitialStatus: LeadStatus;
  setLeadInitialStatus: (v: LeadStatus) => void;
  leadNote: string;
  setLeadNote: (v: string) => void;
  creatingLead: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-5 pt-5 pb-3 bg-white flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#0F172A]">Thêm khách hẹn xem / đặt cọc</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mx-5 h-px bg-[#E2E8F0]" />
        <form onSubmit={onSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Chọn phòng khách hỏi</label>
            <select
              value={leadRoomId || rooms[0]?.roomId || ''}
              onChange={(e) => setLeadRoomId(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
            >
              {rooms.map((r) => (
                <option key={r.roomId} value={r.roomId}>
                  {r.roomCode} · {r.wardName} ({r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã cọc'})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Tên khách *</label>
              <input
                type="text"
                required
                value={leadCustomerName}
                onChange={(e) => setLeadCustomerName(e.target.value)}
                placeholder="VD: Nguyễn Minh"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">SĐT khách</label>
              <input
                type="tel"
                value={leadCustomerPhone}
                onChange={(e) => setLeadCustomerPhone(e.target.value)}
                placeholder="090xxxxxxx"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Trạng thái</label>
            <select
              value={leadInitialStatus}
              onChange={(e) => setLeadInitialStatus(e.target.value as LeadStatus)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
            >
              <option value="SCHEDULED">Đã hẹn xem phòng</option>
              <option value="DEPOSITED">Đã nhận cọc (Tự khóa phòng)</option>
              <option value="NEW">Mới hỏi</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Ghi chú giờ hẹn / tiền cọc</label>
            <input
              type="text"
              value={leadNote}
              onChange={(e) => setLeadNote(e.target.value)}
              placeholder="VD: Hẹn 17h30 chiều nay qua xem phòng"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creatingLead}
              className="h-10 px-5 rounded-xl bg-[#0068FF] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              {creatingLead ? 'Đang lưu...' : 'Lưu lịch hẹn'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function LandlordTenantModal({
  rooms,
  tenants,
  tenantRoomId,
  setTenantRoomId,
  tenantName,
  setTenantName,
  tenantPhone,
  setTenantPhone,
  tenantLeaseEnd,
  setTenantLeaseEnd,
  tenantDeposit,
  setTenantDeposit,
  tenantElecStart,
  setTenantElecStart,
  tenantWaterStart,
  setTenantWaterStart,
  savingTenant,
  onClose,
  onSubmit,
}: {
  rooms: Room[];
  tenants: RoomTenant[];
  tenantRoomId: number;
  setTenantRoomId: (id: number) => void;
  tenantName: string;
  setTenantName: (v: string) => void;
  tenantPhone: string;
  setTenantPhone: (v: string) => void;
  tenantLeaseEnd: string;
  setTenantLeaseEnd: (v: string) => void;
  tenantDeposit: number;
  setTenantDeposit: (v: number) => void;
  tenantElecStart: number;
  setTenantElecStart: (v: number) => void;
  tenantWaterStart: number;
  setTenantWaterStart: (v: number) => void;
  savingTenant: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-5 pt-5 pb-3 bg-white flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#0F172A]">Ghi nhận khách đang thuê phòng</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mx-5 h-px bg-[#E2E8F0]" />
        <form onSubmit={onSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Chọn phòng</label>
            <select
              value={tenantRoomId || rooms[0]?.roomId || ''}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setTenantRoomId(nextId);
                const nextRoom = rooms.find((r) => r.roomId === nextId);
                const nextExisting = tenants.find((t) => t.roomId === nextId);
                setTenantName(nextExisting?.tenantName ?? '');
                setTenantPhone(nextExisting?.tenantPhone ?? '');
                setTenantLeaseEnd(nextExisting?.leaseEndDate ?? '');
                setTenantDeposit(nextExisting?.depositPaid ?? nextRoom?.depositAmount ?? 0);
                setTenantElecStart(nextExisting?.lastElecIndex ?? 1000);
                setTenantWaterStart(nextExisting?.lastWaterIndex ?? 50);
              }}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm font-semibold"
            >
              {rooms.map((r) => (
                <option key={r.roomId} value={r.roomId}>
                  {r.roomCode} · {formatMoney(r.monthlyPrice)} ({r.wardName})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Tên người thuê *</label>
              <input
                type="text"
                required
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="VD: Lê Hoàng Nam"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">SĐT / Zalo khách *</label>
              <input
                type="tel"
                required
                value={tenantPhone}
                onChange={(e) => setTenantPhone(e.target.value)}
                placeholder="09xxxxxxxx"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Ngày hết hạn hợp đồng (tùy chọn — nhắc trước 30 ngày)
            </label>
            <input
              type="date"
              value={tenantLeaseEnd}
              onChange={(e) => setTenantLeaseEnd(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-semibold"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Tiền cọc giữ</label>
              <input
                type="number"
                min={0}
                value={tenantDeposit}
                onChange={(e) => setTenantDeposit(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Số điện ban đầu</label>
              <input
                type="number"
                min={0}
                value={tenantElecStart}
                onChange={(e) => setTenantElecStart(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Số nước ban đầu</label>
              <input
                type="number"
                min={0}
                value={tenantWaterStart}
                onChange={(e) => setTenantWaterStart(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-bold"
              />
            </div>
          </div>
          <p className="text-xs text-[#64748B]">
            Khi lưu, phòng tự động chuyển sang <strong>Đã nhận cọc</strong> và tự đồng bộ hóa đơn vào tài khoản Khách thuê có cùng SĐT.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingTenant}
              className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
            >
              {savingTenant ? 'Đang lưu...' : 'Lưu người thuê'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function LandlordBillModal({
  billModalRoom,
  billMonth,
  setBillMonth,
  billOldElec,
  setBillOldElec,
  billNewElec,
  setBillNewElec,
  billOldWater,
  setBillOldWater,
  billNewWater,
  setBillNewWater,
  billExtraFee,
  setBillExtraFee,
  billIsPaid,
  setBillIsPaid,
  billNote,
  setBillNote,
  savingBill,
  onClose,
  onSaveBill,
}: {
  billModalRoom: Room;
  billMonth: string;
  setBillMonth: (v: string) => void;
  billOldElec: number;
  setBillOldElec: (v: number) => void;
  billNewElec: number;
  setBillNewElec: (v: number) => void;
  billOldWater: number;
  setBillOldWater: (v: number) => void;
  billNewWater: number;
  setBillNewWater: (v: number) => void;
  billExtraFee: number;
  setBillExtraFee: (v: number) => void;
  billIsPaid: boolean;
  setBillIsPaid: (v: boolean) => void;
  billNote: string;
  setBillNote: (v: string) => void;
  savingBill: boolean;
  onClose: () => void;
  onSaveBill: (sendZalo: boolean) => void;
}) {
  const elecDiff = Math.max(0, billNewElec - billOldElec);
  const elecCost = elecDiff * billModalRoom.electricityPrice;
  const isWaterPerson = billModalRoom.waterBillingType === 'PER_PERSON';
  const waterUnits = isWaterPerson ? Math.max(1, billNewWater) : Math.max(0, billNewWater - billOldWater);
  const waterCost = waterUnits * billModalRoom.waterPrice;
  const fixedCost =
    billModalRoom.showDetailedFees !== false
      ? billModalRoom.wifiFee + billModalRoom.garbageFee + billModalRoom.parkingFee
      : 0;
  const totalBill = billModalRoom.monthlyPrice + elecCost + waterCost + fixedCost + Math.max(0, billExtraFee);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-lg overflow-hidden">
        <div className="px-5 pt-5 pb-3 bg-white flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
              Chốt tiền trọ {billModalRoom.roomCode} · Tháng {billMonth}
            </h3>
            <p className="text-xs text-[#0F766E]">
              Giá phòng: {formatMoney(billModalRoom.monthlyPrice)} • Điện {formatMoney(billModalRoom.electricityPrice)}/kWh
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mx-5 h-px bg-[#E2E8F0]" />

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Tháng thu tiền</label>
              <input
                type="month"
                value={billMonth}
                onChange={(e) => setBillMonth(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Phụ thu phát sinh (nếu có)</label>
              <input
                type="number"
                min={0}
                value={billExtraFee}
                onChange={(e) => setBillExtraFee(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0]">
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#0F172A] flex items-center justify-between">
                <span>⚡ Chỉ số điện</span>
                <span className="text-[#0F766E]">= {formatMoney(elecCost)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-xs text-[#64748B]">Số cũ</span>
                  <input
                    type="number"
                    min={0}
                    value={billOldElec}
                    onChange={(e) => setBillOldElec(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-bold"
                  />
                </div>
                <div>
                  <span className="block text-xs font-bold text-[#0F766E]">Số mới *</span>
                  <input
                    type="number"
                    min={0}
                    value={billNewElec}
                    onChange={(e) => setBillNewElec(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-lg border-2 border-[#0F766E] bg-white text-base font-extrabold text-[#0F172A]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#0F172A] flex items-center justify-between">
                <span>💧 {isWaterPerson ? 'Số người dùng nước' : 'Chỉ số nước'}</span>
                <span className="text-[#0068FF]">= {formatMoney(waterCost)}</span>
              </div>
              {isWaterPerson ? (
                <div>
                  <span className="block text-xs font-bold text-[#0068FF]">Số người ở *</span>
                  <input
                    type="number"
                    min={1}
                    value={billNewWater}
                    onChange={(e) => setBillNewWater(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-lg border-2 border-[#0068FF] bg-white text-base font-extrabold"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-xs text-[#64748B]">Số cũ</span>
                    <input
                      type="number"
                      min={0}
                      value={billOldWater}
                      onChange={(e) => setBillOldWater(Number(e.target.value))}
                      className="w-full h-10 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-bold"
                    />
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-[#0068FF]">Số mới *</span>
                    <input
                      type="number"
                      min={0}
                      value={billNewWater}
                      onChange={(e) => setBillNewWater(Number(e.target.value))}
                      className="w-full h-10 px-2.5 rounded-lg border-2 border-[#0068FF] bg-white text-base font-extrabold"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#14532D]">Tổng tiền thu tháng này</div>
              <div className="text-xs text-[#15803D]">
                Gồm phòng {formatMoney(billModalRoom.monthlyPrice)} + phí cố định {formatMoney(fixedCost)} + điện nước
              </div>
            </div>
            <div className="text-2xl font-extrabold text-[#15803D]">{formatMoney(totalBill)}</div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={billIsPaid}
                onChange={(e) => setBillIsPaid(e.target.checked)}
                className="w-4 h-4 accent-[#16A34A]"
              />
              <span>Khách đã trả tiền ngay</span>
            </label>
            <input
              type="text"
              value={billNote}
              onChange={(e) => setBillNote(e.target.value)}
              placeholder="Ghi chú ngắn (VD: Hạn đóng mùng 5)..."
              className="h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs flex-1"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569] cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={savingBill}
              onClick={() => onSaveBill(false)}
              className="h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold cursor-pointer"
            >
              Lưu phiếu thu
            </button>
            <button
              type="button"
              disabled={savingBill}
              onClick={() => onSaveBill(true)}
              className="h-11 px-4 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Lưu &amp; Gửi Zalo khách</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandlordVietQrModal({
  bill,
  currentUser,
  onClose,
  onCopy,
}: {
  bill: MonthlyBill;
  currentUser: AuthUser;
  onClose: () => void;
  onCopy: (text: string) => void;
}) {
  const addInfo = `TIEN TRO ${bill.roomCode.replace('#', '')} T${bill.billingMonth}`;
  const qrUrl = buildVietQrUrl(
    currentUser.bankBin,
    currentUser.bankAccountNo,
    currentUser.bankAccountName || currentUser.fullName,
    bill.totalAmount,
    addInfo
  );
  const bankLabel = VIET_BANKS.find((b) => b.bin === currentUser.bankBin)?.label ?? currentUser.bankBin;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#0F766E]" />
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Mã VietQR thu tiền {bill.roomCode} ({bill.billingMonth})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-[#64748B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 text-center space-y-3">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt="Mã VietQR thu tiền phòng"
              className="w-64 max-w-full mx-auto rounded-xl border border-[#E2E8F0]"
            />
          ) : (
            <p className="text-xs text-[#DC2626] font-semibold">
              Bạn chưa cấu hình Số tài khoản ngân hàng trong mục Kết nối Zalo &amp; Ngân hàng.
            </p>
          )}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-left text-xs space-y-1 text-[#334155]">
            <div>Khách thuê: <strong>{bill.tenantName}</strong></div>
            <div>Ngân hàng: <strong>{bankLabel || '—'}</strong></div>
            <div>Số TK: <strong>{currentUser.bankAccountNo || '—'}</strong></div>
            <div>Số tiền: <strong className="text-[#0F766E]">{formatMoney(bill.totalAmount)}</strong></div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span>Nội dung: <strong>{addInfo}</strong></span>
              <button
                type="button"
                onClick={() => onCopy(addInfo)}
                className="px-2 py-1 rounded-md border border-[#CBD5E1] bg-white hover:border-[#0F766E] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> Chép
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
