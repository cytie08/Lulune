import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  UserRound,
  BookOpen,
  ShieldCheck,
  Gamepad2,
  LayoutDashboard,
  Pencil,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Mail,
  AtSign,
  Camera,
  ImagePlus,
  Lock,
  Eye,
  EyeOff,
  Trash2,
  ZoomIn,
  ZoomOut,
  Move,
  RotateCcw,
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { updateMyProfile } from '../api/profile';
import { useToast } from '../components/ui/ToastProvider';

// อ่านไฟล์รูปภาพเป็น Object Image
const loadImageFromFile = (file) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WebP)'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve({ img, src: reader.result });
      img.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('ไม่สามารถโหลดไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });

// Modal ปรับตำแหน่งและย่อ-ซูมรูปภาพก่อนนำไปใช้งาน
function ImageCropperModal({ cropState, onCancel, onConfirm }) {
  const { img, src, type } = cropState; // type: 'avatar' | 'cover'
  const isAvatar = type === 'avatar';

  // ขนาดกรอบพรีวิวบนหน้าจอ (px)
  const frameWidth = isAvatar ? 280 : 560;
  const frameHeight = isAvatar ? 280 : 180;

  // ขนาดรูปภาพเมื่อสเกล 1x ให้พอดีครอบคลุมกรอบ (cover)
  const baseScale = Math.max(
    frameWidth / img.naturalWidth,
    frameHeight / img.naturalHeight
  );

  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  // คำนวณขอบเขตการเลื่อนไม่ให้ภาพหลุดจนเห็นขอบว่าง
  const clampOffset = (nextX, nextY, targetZoom) => {
    const renderedW = img.naturalWidth * baseScale * targetZoom;
    const renderedH = img.naturalHeight * baseScale * targetZoom;
    const maxOffsetX = Math.max(0, (renderedW - frameWidth) / 2);
    const maxOffsetY = Math.max(0, (renderedH - frameHeight) / 2);

    return {
      x: Math.min(maxOffsetX, Math.max(-maxOffsetX, nextX)),
      y: Math.min(maxOffsetY, Math.max(-maxOffsetY, nextY)),
    };
  };

  const handleZoomChange = (newZoom) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(newZoom.toFixed(2))));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX - offset.x,
      y: e.clientY - offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    const nextX = e.clientX - dragStartRef.current.x;
    const nextY = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(nextX, nextY, zoom));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  // ครอปภาพลง Canvas ตามตำแหน่งและระดับซูมที่ผู้ใช้เลือก
  const handleApplyCrop = () => {
    const outWidth = isAvatar ? 480 : 1400;
    const outHeight = isAvatar ? 480 : 450;

    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext('2d');

    const renderedW = img.naturalWidth * baseScale * zoom;
    const renderedH = img.naturalHeight * baseScale * zoom;

    // ตำแหน่งมุมซ้ายบนของภาพเทียบกับกรอบพรีวิว
    const imgLeftInFrame = frameWidth / 2 - renderedW / 2 + offset.x;
    const imgTopInFrame = frameHeight / 2 - renderedH / 2 + offset.y;

    const scaleToOutput = outWidth / frameWidth;

    ctx.drawImage(
      img,
      imgLeftInFrame * scaleToOutput,
      imgTopInFrame * scaleToOutput,
      renderedW * scaleToOutput,
      renderedH * scaleToOutput
    );

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    onConfirm(dataUrl);
  };

  const renderedW = img.naturalWidth * baseScale * zoom;
  const renderedH = img.naturalHeight * baseScale * zoom;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#171725] p-5 text-white shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">
              {isAvatar ? 'ปรับตำแหน่งและซูมรูปโปรไฟล์' : 'ปรับตำแหน่งและซูมภาพปกพื้นหลัง'}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-400">
              <Move size={13} className="text-purple-400" />
              ลากรูปภาพเพื่อเลื่อนตำแหน่ง หรือเลื่อนแถบด้านล่างเพื่อย่อ-ขยาย
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* พื้นที่พรีวิวและลากเลื่อน */}
        <div className="flex items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#0b0b12] py-6">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={handleWheel}
            style={{
              width: `min(100%, ${frameWidth}px)`,
              aspectRatio: `${frameWidth} / ${frameHeight}`,
            }}
            className={`relative select-none overflow-hidden border-2 border-purple-500/80 shadow-xl ${
              isAvatar ? 'rounded-full' : 'rounded-xl'
            } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <img
              src={src}
              alt="ตัวอย่างการปรับตำแหน่ง"
              draggable={false}
              style={{
                width: `${(renderedW / frameWidth) * 100}%`,
                height: `${(renderedH / frameHeight) * 100}%`,
                left: '50%',
                top: '50%',
                transform: `translate(calc(-50% + ${(offset.x / frameWidth) * 100}%), calc(-50% + ${(offset.y / frameHeight) * 100}%))`,
              }}
              className="pointer-events-none absolute max-w-none"
            />
          </div>
        </div>

        {/* แถบควบคุมการย่อ-ซูม */}
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#10101b] px-4 py-3">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            disabled={zoom <= 1}
            title="ซูมออก"
            className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10 disabled:opacity-40"
          >
            <ZoomOut size={18} />
          </button>

          <input
            type="range"
            min="1"
            max="3"
            step="0.02"
            value={zoom}
            onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-purple-500"
          />

          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            disabled={zoom >= 3}
            title="ซูมเข้า"
            className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10 disabled:opacity-40"
          >
            <ZoomIn size={18} />
          </button>

          <span className="w-12 text-right font-mono text-xs text-gray-300">
            {zoom.toFixed(1)}x
          </span>

          <button
            type="button"
            onClick={handleReset}
            title="รีเซ็ตตำแหน่ง"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-gray-300 hover:bg-white/10"
          >
            <RotateCcw size={13} />
            รีเซ็ต
          </button>
        </div>

        {/* ปุ่มยืนยัน / ยกเลิก */}
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/15 px-4 py-2 text-sm text-gray-300 hover:bg-white/10"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            className="rounded-xl bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-500"
          >
            ใช้รูปภาพนี้
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Profile() {
  const { user, updateUser } = useAuth();
  const { notify } = useToast();

  const avatarInputRef = useRef(null);
  const coverInputRef = useRef(null);

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [coverPreview, setCoverPreview] = useState('');

  // Modal สำหรับปรับตำแหน่งและย่อ-ซูมรูป
  const [cropModal, setCropModal] = useState(null); // { img, src, type: 'avatar' | 'cover' }

  // State สำหรับเปลี่ยนรหัสผ่าน
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setDisplayName(user?.display_name || user?.username || '');
    setAvatarPreview(user?.avatar_url || '');
    setCoverPreview(user?.cover_url || '');
  }, [user?.display_name, user?.username, user?.avatar_url, user?.cover_url]);

  if (!user) return null;

  const currentDisplayName = user.display_name || user.username;

  const handleEdit = () => {
    setDisplayName(currentDisplayName);
    setAvatarPreview(user.avatar_url || '');
    setCoverPreview(user.cover_url || '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setSuccess('');
    setError('');
    setEditing(true);
  };

  const handleCancel = () => {
    setDisplayName(currentDisplayName);
    setAvatarPreview(user.avatar_url || '');
    setCoverPreview(user.cover_url || '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setEditing(false);
    setError('');
  };

  const handleSelectAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setError('');
      const loaded = await loadImageFromFile(file);
      setCropModal({ ...loaded, type: 'avatar' });
    } catch (err) {
      setError(err.message || 'ไม่สามารถเลือกรูปโปรไฟล์ได้');
    }
  };

  const handleSelectCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setError('');
      const loaded = await loadImageFromFile(file);
      setCropModal({ ...loaded, type: 'cover' });
    } catch (err) {
      setError(err.message || 'ไม่สามารถเลือกรูปภาพปกได้');
    }
  };

  const handleConfirmCrop = (croppedDataUrl) => {
    if (!cropModal) return;
    if (cropModal.type === 'avatar') {
      setAvatarPreview(croppedDataUrl);
    } else {
      setCoverPreview(croppedDataUrl);
    }
    setCropModal(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;

    const cleanName = displayName.trim();
    if (!cleanName || cleanName.length > 100) {
      setError('นามปากกา / ชื่อที่แสดง ต้องมีความยาว 1–100 ตัวอักษร');
      return;
    }

    const wantsPasswordChange =
      Boolean(currentPassword) || Boolean(newPassword) || Boolean(confirmPassword);

    if (wantsPasswordChange) {
      if (!currentPassword) {
        setError('กรุณากรอกรหัสผ่านปัจจุบัน');
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 72) {
        setError('รหัสผ่านใหม่ต้องมีความยาว 8–72 ตัวอักษร');
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }
    }

    const payload = {};
    if (cleanName !== currentDisplayName) {
      payload.display_name = cleanName;
    }
    if (avatarPreview !== (user.avatar_url || '')) {
      payload.avatar_url = avatarPreview || null;
    }
    if (coverPreview !== (user.cover_url || '')) {
      payload.cover_url = coverPreview || null;
    }
    if (wantsPasswordChange) {
      payload.current_password = currentPassword;
      payload.new_password = newPassword;
    }

    if (Object.keys(payload).length === 0) {
      setEditing(false);
      setError('');
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const result = await updateMyProfile(payload);

      if (!result.success || !result.user) {
        throw new Error('ไม่สามารถอัปเดตข้อมูลได้');
      }

      updateUser(result.user);

      setDisplayName(result.user.display_name || result.user.username);
      setAvatarPreview(result.user.avatar_url || '');
      setCoverPreview(result.user.cover_url || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setEditing(false);

      const doneMsg = wantsPasswordChange
        ? 'บันทึกโปรไฟล์และเปลี่ยนรหัสผ่านเรียบร้อยแล้ว'
        : 'บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว';
      setSuccess(doneMsg);
      notify(doneMsg, 'success');
    } catch (err) {
      console.error('Update Profile Error:', err);
      setError(
        err.response?.data?.message ||
          err.message ||
          'เกิดข้อผิดพลาดในการบันทึกข้อมูล'
      );
    } finally {
      setSaving(false);
    }
  };

  const activeCover = editing ? coverPreview : user.cover_url;
  const activeAvatar = editing ? avatarPreview : user.avatar_url;

  return (
    <main className="mx-auto max-w-5xl min-w-0 px-4 py-8 text-white sm:px-5 sm:py-10">
      <header className="mb-8">
        <h1 className="break-words text-2xl font-bold sm:text-3xl">
          โปรไฟล์ของฉัน
        </h1>

        <p className="mt-2 text-gray-400">
          จัดการข้อมูลบัญชี รูปโปรไฟล์ ภาพปกพื้นหลัง และความปลอดภัยของบัญชี
        </p>
      </header>

      {success && (
        <div
          role="status"
          className="mb-5 flex min-w-0 items-start gap-3 break-words rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300"
        >
          <CheckCircle2 size={20} className="shrink-0" />
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 flex min-w-0 items-start gap-3 break-words rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <AlertCircle size={20} className="shrink-0" />
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#171725]">
        {/* ภาพปกพื้นหลัง (Cover Banner) */}
        <div className="relative h-36 sm:h-48 w-full overflow-hidden bg-gradient-to-r from-purple-900/70 via-indigo-900/50 to-[#171725]">
          {activeCover && (
            <img
              src={activeCover}
              alt="ภาพปกพื้นหลัง"
              className="h-full w-full object-cover"
            />
          )}

          {editing && (
            <div className="absolute right-3 top-3 flex items-center gap-2">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectCover}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/65 px-3 py-2 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/85"
              >
                <ImagePlus size={15} />
                เปลี่ยนภาพปก
              </button>
              {coverPreview && (
                <button
                  type="button"
                  onClick={() => setCoverPreview('')}
                  title="ลบภาพปก"
                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-950/75 px-2.5 py-2 text-xs text-red-200 backdrop-blur-md transition hover:bg-red-900"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-4 pb-6 sm:px-8 sm:pb-8">
          <div className="-mt-12 sm:-mt-14 flex flex-wrap items-end justify-between gap-4">
            {/* รูปโปรไฟล์ (Avatar) */}
            <div className="relative">
              <div className="flex h-24 w-24 sm:h-28 sm:w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#171725] bg-purple-600/30 text-purple-200 shadow-lg">
                {activeAvatar ? (
                  <img
                    src={activeAvatar}
                    alt="รูปโปรไฟล์"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound size={48} />
                )}
              </div>

              {editing && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleSelectAvatar}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    title="เปลี่ยนรูปโปรไฟล์"
                    className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#171725] bg-purple-600 text-white shadow transition hover:bg-purple-500"
                  >
                    <Camera size={16} />
                  </button>
                </>
              )}
            </div>

            {!editing && (
              <button
                type="button"
                onClick={handleEdit}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium transition hover:bg-purple-500"
              >
                <Pencil size={16} />
                แก้ไขโปรไฟล์
              </button>
            )}
          </div>

          <div className="mt-5">
            <h2 className="break-words text-xl font-semibold sm:text-2xl">
              {currentDisplayName}
            </h2>

            <p className="mt-1 flex min-w-0 items-start gap-2 text-sm text-gray-400">
              <AtSign size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-all">{user.username}</span>
            </p>

            <p className="mt-2 flex min-w-0 items-start gap-2 text-sm text-gray-400">
              <Mail size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-all">{user.email}</span>
            </p>
          </div>

          {editing && (
            <form
              onSubmit={handleSave}
              className="mt-8 min-w-0 space-y-6 rounded-xl border border-purple-500/20 bg-[#10101b] p-4 sm:p-6"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-lg font-semibold">แก้ไขโปรไฟล์</h3>
                {avatarPreview && (
                  <button
                    type="button"
                    onClick={() => setAvatarPreview('')}
                    className="text-xs text-red-300 hover:underline"
                  >
                    ลบรูปโปรไฟล์
                  </button>
                )}
              </div>

              {/* ส่วนที่ 1: นามปากกา */}
              <div>
                <label
                  htmlFor="displayName"
                  className="mb-2 block text-sm font-medium text-gray-300"
                >
                  นามปากกา / ชื่อที่แสดง
                </label>

                <input
                  id="displayName"
                  type="text"
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    setError('');
                  }}
                  maxLength={100}
                  disabled={saving}
                  autoComplete="nickname"
                  required
                  className="min-w-0 w-full rounded-lg border border-white/15 bg-[#171725] px-4 py-3 text-white outline-none transition focus:border-purple-500 disabled:opacity-60"
                  placeholder="กรอกนามปากกาหรือชื่อที่ต้องการแสดง"
                />

                <p className="mt-1.5 text-right text-xs text-gray-500">
                  {displayName.length}/100
                </p>
              </div>

              {/* ส่วนที่ 2: เปลี่ยนรหัสผ่าน */}
              <div className="border-t border-white/10 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-200">
                    <Lock size={16} className="text-purple-400" />
                    เปลี่ยนรหัสผ่าน (เว้นว่างไว้หากไม่ต้องการเปลี่ยน)
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white"
                  >
                    {showPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
                    {showPasswords ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="currentPassword"
                      className="mb-1.5 block text-xs text-gray-400"
                    >
                      รหัสผ่านปัจจุบัน
                    </label>
                    <input
                      id="currentPassword"
                      type={showPasswords ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => {
                        setCurrentPassword(e.target.value);
                        setError('');
                      }}
                      disabled={saving}
                      autoComplete="current-password"
                      placeholder="กรอกรหัสผ่านเดิม"
                      className="w-full rounded-lg border border-white/15 bg-[#171725] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-purple-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="newPassword"
                      className="mb-1.5 block text-xs text-gray-400"
                    >
                      รหัสผ่านใหม่ (8–72 ตัวอักษร)
                    </label>
                    <input
                      id="newPassword"
                      type={showPasswords ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        setError('');
                      }}
                      disabled={saving}
                      autoComplete="new-password"
                      placeholder="กรอกรหัสผ่านใหม่"
                      className="w-full rounded-lg border border-white/15 bg-[#171725] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-purple-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="confirmPassword"
                      className="mb-1.5 block text-xs text-gray-400"
                    >
                      ยืนยันรหัสผ่านใหม่
                    </label>
                    <input
                      id="confirmPassword"
                      type={showPasswords ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setError('');
                      }}
                      disabled={saving}
                      autoComplete="new-password"
                      placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                      className="w-full rounded-lg border border-white/15 bg-[#171725] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-purple-500 disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:flex-wrap">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-medium transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  <Save size={17} />
                  {saving ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                </button>

                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-5 py-2.5 text-sm transition hover:bg-white/10 disabled:opacity-50 sm:w-auto"
                >
                  <X size={17} />
                  ยกเลิก
                </button>
              </div>
            </form>
          )}

          <div className="mt-8 grid min-w-0 gap-4 border-t border-white/10 pt-8 sm:grid-cols-2">
            <div className="rounded-xl bg-[#10101b] p-5">
              <div className="mb-3 flex items-center gap-2 text-purple-400">
                <ShieldCheck size={20} />
                <h3 className="font-semibold">สถานะบัญชี</h3>
              </div>

              <p className="font-medium capitalize">
                {user.role === 'admin' ? 'ผู้ดูแลระบบ' : 'สมาชิก (นักอ่าน / นักเขียน)'}
              </p>

              <p className="mt-2 text-sm text-gray-400">
                สิทธิ์การใช้งานบัญชีของคุณ
              </p>
            </div>

            <div className="rounded-xl bg-[#10101b] p-5">
              <div className="mb-3 flex items-center gap-2 text-purple-400">
                <BookOpen size={20} />
                <h3 className="font-semibold">แพลตฟอร์มนิยายภาพ</h3>
              </div>

              <p className="text-sm text-gray-400">
                สำรวจ อ่าน และสร้างสรรค์นิยายภาพในพื้นที่เดียว
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-5 text-xl font-semibold">ทางลัดเข้าใช้งาน</h2>

        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Link
            to="/my-games"
            className="group min-w-0 rounded-2xl border border-white/10 bg-[#171725] p-6 transition hover:border-purple-500/50 hover:bg-[#202035]"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400">
              <Gamepad2 size={25} />
            </div>

            <h3 className="text-lg font-semibold group-hover:text-purple-300">
              ชั้นหนังสือของฉัน
            </h3>

            <p className="mt-2 text-sm text-gray-400">
              ดูนิยายที่เคยอ่านและกลับไปอ่านต่อจากที่คั่นหนังสือล่าสุด
            </p>

            <span className="mt-4 inline-block text-sm text-purple-400">
              เปิดชั้นหนังสือ →
            </span>
          </Link>

          <Link
            to="/creator"
            className="group min-w-0 rounded-2xl border border-white/10 bg-[#171725] p-6 transition hover:border-purple-500/50 hover:bg-[#202035]"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <LayoutDashboard size={25} />
            </div>

            <h3 className="text-lg font-semibold group-hover:text-purple-300">
              สตูดิโอนักเขียน
            </h3>

            <p className="mt-2 text-sm text-gray-400">
              สร้าง แก้ไข และจัดการผลงานนิยายภาพของคุณ
            </p>

            <span className="mt-4 inline-block text-sm text-purple-400">
              เข้าสู่สตูดิโอนักเขียน →
            </span>
          </Link>
        </div>
      </section>

      <div className="mt-8">
        <Link
          to="/games"
          className="inline-block rounded-lg border border-white/15 px-5 py-3 text-sm transition hover:bg-white/5"
        >
          สำรวจนิยายทั้งหมด →
        </Link>
      </div>

      {/* Modal ปรับตำแหน่งและย่อ-ซูมรูปภาพ */}
      {cropModal && (
        <ImageCropperModal
          cropState={cropModal}
          onCancel={() => setCropModal(null)}
          onConfirm={handleConfirmCrop}
        />
      )}
    </main>
  );
}