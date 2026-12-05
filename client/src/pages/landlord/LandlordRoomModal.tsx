import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Amenity, Landmark, Room, UpsertRoomPayload, Ward } from '../../types';

interface OwnerOption {
  userId: number;
  fullName: string;
  zaloPhone?: string | null;
  phone?: string;
  role: string;
}

interface LandlordRoomModalProps {
  editingRoom: Room | null;
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  defaultZaloPhone?: string | null;
  defaultContactName?: string;
  suggestedRoomCode?: string;
  ownerOptions?: OwnerOption[];
  onClose: () => void;
  onSave: (payload: UpsertRoomPayload, editingRoomId?: number) => Promise<void>;
}

export function LandlordRoomModal({
  editingRoom,
  wards,
  landmarks,
  amenities,
  defaultZaloPhone,
  defaultContactName,
  suggestedRoomCode,
  ownerOptions,
  onClose,
  onSave,
}: LandlordRoomModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formState, setFormState] = useState<UpsertRoomPayload>(() =>
    editingRoom
      ? {
          roomCode: editingRoom.roomCode,
          title: editingRoom.title,
          address: editingRoom.address,
          wardId: editingRoom.wardId,
          primaryLandmarkId: editingRoom.primaryLandmarkId,
          distanceMeters: editingRoom.distanceMeters,
          secondaryDistanceText: editingRoom.secondaryDistanceText ?? '',
          monthlyPrice: editingRoom.monthlyPrice,
          electricityPrice: editingRoom.electricityPrice,
          waterPrice: editingRoom.waterPrice,
          waterBillingType: editingRoom.waterBillingType,
          wifiFee: editingRoom.wifiFee,
          garbageFee: editingRoom.garbageFee,
          parkingFee: editingRoom.parkingFee,
          depositAmount: editingRoom.depositAmount,
          noticeDays: editingRoom.noticeDays,
          areaSqm: editingRoom.areaSqm,
          status: editingRoom.status,
          description: editingRoom.description,
          zaloPhone: editingRoom.zaloPhone,
          contactName: editingRoom.contactName,
          amenityIds: editingRoom.amenities.map((a) => a.amenityId),
          ownerUserId: editingRoom.ownerUserId,
        }
      : {
          roomCode: suggestedRoomCode || '#P113',
          title: '',
          address: '',
          wardId: wards[2]?.wardId ?? wards[0]?.wardId ?? 1,
          primaryLandmarkId: landmarks[2]?.landmarkId ?? landmarks[0]?.landmarkId ?? 1,
          distanceMeters: 800,
          secondaryDistanceText: '',
          monthlyPrice: 1800000,
          electricityPrice: 3500,
          waterPrice: 15000,
          waterBillingType: 'PER_CUBIC',
          wifiFee: 50000,
          garbageFee: 30000,
          parkingFee: 0,
          depositAmount: 1800000,
          noticeDays: 30,
          areaSqm: 20,
          status: 'AVAILABLE',
          description: '',
          zaloPhone: defaultZaloPhone || '0901002026',
          contactName: defaultContactName || 'Điều phối Nexus (Pilot)',
          amenityIds: amenities.slice(0, 5).map((a) => a.amenityId),
          ownerUserId: ownerOptions?.[0]?.userId,
        }
  );

  const toggleAmenity = (amenityId: number) => {
    setFormState((prev) => ({
      ...prev,
      amenityIds: prev.amenityIds.includes(amenityId)
        ? prev.amenityIds.filter((id) => id !== amenityId)
        : [...prev.amenityIds, amenityId],
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave(formState, editingRoom?.roomId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu thông tin phòng');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-3xl overflow-hidden my-8">
        <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              {editingRoom
                ? `Cập nhật thông tin phòng ${editingRoom.roomCode}`
                : 'Thêm / Cập nhật thông tin phòng trọ'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Cập nhật giá phòng, đơn giá điện nước &amp; phụ phí minh bạch vào SQL Server
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-[#64748B] cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Mã phòng <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.roomCode}
                onChange={(e) => setFormState({ ...formState, roomCode: e.target.value })}
                placeholder="#P113"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm font-bold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Tên tiêu đề phòng <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.title}
                onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                placeholder="VD: Phòng trọ gác lửng mới xây, giờ giấc tự do gần KCN Amata"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Khu vực / Phường</label>
              <select
                value={formState.wardId}
                onChange={(e) => setFormState({ ...formState, wardId: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] outline-none text-sm bg-white"
              >
                {wards.map((w) => (
                  <option key={w.wardId} value={w.wardId}>
                    {w.name} ({w.district})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Điểm mốc gần nhất</label>
              <select
                value={formState.primaryLandmarkId}
                onChange={(e) =>
                  setFormState({ ...formState, primaryLandmarkId: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] outline-none text-sm bg-white"
              >
                {landmarks.map((lm) => (
                  <option key={lm.landmarkId} value={lm.landmarkId}>
                    {lm.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Khoảng cách (mét)</label>
              <input
                type="number"
                min={50}
                step={50}
                required
                value={formState.distanceMeters}
                onChange={(e) =>
                  setFormState({ ...formState, distanceMeters: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] outline-none text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Giá thuê cơ bản (VNĐ/tháng)
              </label>
              <input
                type="number"
                min={500000}
                step={50000}
                required
                value={formState.monthlyPrice}
                onChange={(e) =>
                  setFormState({ ...formState, monthlyPrice: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] outline-none text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Diện tích (m²)</label>
              <input
                type="number"
                min={8}
                step={0.5}
                required
                value={formState.areaSqm}
                onChange={(e) => setFormState({ ...formState, areaSqm: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">Trạng thái phòng</label>
              <div className="grid grid-cols-2 gap-1.5 h-10">
                <button
                  type="button"
                  onClick={() => setFormState({ ...formState, status: 'AVAILABLE' })}
                  className={`rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    formState.status === 'AVAILABLE'
                      ? 'bg-[#16A34A] border-[#16A34A] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  Còn trống
                </button>
                <button
                  type="button"
                  onClick={() => setFormState({ ...formState, status: 'BOOKED' })}
                  className={`rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    formState.status === 'BOOKED'
                      ? 'bg-[#DC2626] border-[#DC2626] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  Đã nhận cọc
                </button>
              </div>
            </div>
          </div>

          {/* Transparent Utilities & Deposit Section */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  Đơn giá điện, nước, phụ phí &amp; quy định tiền cọc
                </span>
                <span className="text-[11px] text-[#64748B]">Hiển thị trên bảng dự toán</span>
              </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Điện · đ/kWh
                </label>
                <input
                  type="number"
                  min={0}
                  value={formState.electricityPrice}
                  onChange={(e) =>
                    setFormState({ ...formState, electricityPrice: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Nước · {formState.waterBillingType === 'PER_PERSON' ? 'đ/người' : 'đ/m³'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={formState.waterPrice}
                  onChange={(e) =>
                    setFormState({ ...formState, waterPrice: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Cách tính nước
                </label>
                <select
                  value={formState.waterBillingType}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      waterBillingType: e.target.value as 'PER_CUBIC' | 'PER_PERSON',
                    })
                  }
                  className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold"
                >
                  <option value="PER_CUBIC">Theo đồng hồ m³</option>
                  <option value="PER_PERSON">Khoán theo người</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">Wifi · đ/tháng</label>
                <input
                  type="number"
                  min={0}
                  value={formState.wifiFee}
                  onChange={(e) => setFormState({ ...formState, wifiFee: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">Rác · đ/tháng</label>
                <input
                  type="number"
                  min={0}
                  value={formState.garbageFee}
                  onChange={(e) =>
                    setFormState({ ...formState, garbageFee: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Gửi xe · đ/tháng
                </label>
                <input
                  type="number"
                  min={0}
                  value={formState.parkingFee}
                  onChange={(e) =>
                    setFormState({ ...formState, parkingFee: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Tiền cọc · VNĐ
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={formState.depositAmount}
                  onChange={(e) =>
                    setFormState({ ...formState, depositAmount: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Báo trước trả cọc · ngày
                </label>
                <input
                  type="number"
                  min={0}
                  value={formState.noticeDays}
                  onChange={(e) =>
                    setFormState({ ...formState, noticeDays: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Tên người tư vấn / Chủ trọ
              </label>
              <input
                type="text"
                value={formState.contactName}
                onChange={(e) => setFormState({ ...formState, contactName: e.target.value })}
                placeholder="VD: Chị Lan Anh - Quản lý Amata"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Số Zalo nhận tin &amp; tạo mã QR
              </label>
              <input
                type="tel"
                required
                value={formState.zaloPhone}
                onChange={(e) => setFormState({ ...formState, zaloPhone: e.target.value })}
                placeholder="VD: 0963159660"
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] focus:border-[#0068FF] outline-none text-sm font-semibold"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Mã QR và nút Mở Zalo của phòng sẽ trỏ trực tiếp tới số này
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Địa chỉ chi tiết</label>
            <input
              type="text"
              value={formState.address}
              onChange={(e) => setFormState({ ...formState, address: e.target.value })}
              placeholder="VD: Hẻm 118 Đồng Khởi nối dài, P. Long Bình, TP. Biên Hòa"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] outline-none text-sm"
            />
          </div>

          {ownerOptions && ownerOptions.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1]">
              <label className="block text-xs font-bold text-[#0F766E] mb-1">
                Chủ trọ sở hữu phòng (Admin phân quyền)
              </label>
              <select
                value={formState.ownerUserId ?? ''}
                onChange={(e) => {
                  const chosenId = Number(e.target.value);
                  const chosen = ownerOptions.find((o) => o.userId === chosenId);
                  setFormState((prev) => ({
                    ...prev,
                    ownerUserId: chosenId,
                    ...(editingRoom
                      ? {}
                      : {
                          contactName: chosen?.fullName || prev.contactName,
                          zaloPhone: chosen?.zaloPhone || chosen?.phone || prev.zaloPhone,
                        }),
                  }));
                }}
                className="w-full h-10 px-3 rounded-lg border border-[#99F6E4] bg-white outline-none text-sm font-semibold text-[#0F172A]"
              >
                {ownerOptions.map((opt) => (
                  <option key={opt.userId} value={opt.userId}>
                    {opt.fullName} ({opt.role === 'ADMIN' ? 'Admin' : 'Chủ trọ'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-2">Tiện ích cơ bản</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {amenities.map((am) => (
                <label
                  key={am.amenityId}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    formState.amenityIds.includes(am.amenityId)
                      ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={formState.amenityIds.includes(am.amenityId)}
                    onChange={() => toggleAmenity(am.amenityId)}
                    className="accent-[#0F766E]"
                  />
                  <span className="truncate">{am.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Mô tả không gian phòng
            </label>
            <textarea
              rows={2}
              value={formState.description}
              onChange={(e) => setFormState({ ...formState, description: e.target.value })}
              placeholder="Mô tả ánh sáng, gác lửng, lối đi riêng, an ninh..."
              className="w-full p-3 rounded-lg border border-[#E2E8F0] outline-none text-sm resize-none"
            />
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-sm font-semibold text-[#475569] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-6 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-60 text-white text-sm font-bold shadow-sm cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu thông tin phòng'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
