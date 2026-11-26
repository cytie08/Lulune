import { imageUrl } from "../components/GameArtwork";
import { getAssets, uploadAsset } from "../api/assets";
import LoadingState from "../components/ui/LoadingState";
import { useToast } from "../components/ui/ToastProvider";
import useConfirm from "../components/ui/useConfirm";

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  Layers,
  Images,
  Tags,
  Save,
  Loader2,
  Upload,
} from "lucide-react";

import GameForm from "../components/GameForm";
import { getMyGame, updateGame, deleteGame, updateGameArtwork } from "../api/games";
import PublishManagement from "../components/creator/PublishManagement";

import {
  getCategories,
  updateGameCategories,
  getMyGameCategories
} from "../api/categories";

export default function EditGame() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { confirm, dialog } = useConfirm();

  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [artworkAssets, setArtworkAssets] = useState([]);
  const [coverId, setCoverId] = useState(null);
  const [thumbnailId, setThumbnailId] = useState(null);
  const [artworkLoading, setArtworkLoading] = useState(true);
  const [artworkSaving, setArtworkSaving] = useState(false);
  const [artworkError, setArtworkError] = useState('');

  // สถานะสำหรับการอัปโหลดทันที + ลากวาง
  const [uploadingType, setUploadingType] = useState(null); // 'cover' | 'thumbnail' | null
  const [draggingType, setDraggingType] = useState(null);
  const coverInputRef = useRef(null);
  const thumbnailInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    const loadArtwork = async () => {
      setArtworkLoading(true);
      try {
        const [gameData, assets] = await Promise.all([getMyGame(gameId), getAssets(gameId)]);
        if (!active) return;
        setArtworkAssets(assets);
        setCoverId(assets.find(a => a.asset_type === 'cover' && a.file_path === gameData.cover_url)?.asset_id ?? null);
        setThumbnailId(assets.find(a => a.asset_type === 'thumbnail' && a.file_path === gameData.thumbnail_url)?.asset_id ?? null);
      } catch (err) {
        if (active) setArtworkError(err.response?.data?.message || 'ไม่สามารถโหลดรูปภาพของเรื่องได้');
      } finally { if (active) setArtworkLoading(false); }
    };
    loadArtwork();
    return () => { active = false; };
  }, [gameId]);

  const applyAndSaveArtwork = async (nextCoverId, nextThumbnailId, successText = 'บันทึกภาพปกเรียบร้อยแล้ว') => {
    setArtworkSaving(true);
    setArtworkError('');
    try {
      const updated = await updateGameArtwork(gameId, {
        cover_asset_id: nextCoverId,
        thumbnail_asset_id: nextThumbnailId,
      });
      setGame(updated);
      notify(successText, 'success');
    } catch (err) {
      setArtworkError(err.response?.data?.message || 'ไม่สามารถบันทึกภาพปกได้');
    } finally {
      setArtworkSaving(false);
    }
  };

  const handleQuickArtworkUpload = async (file, type) => {
    if (!file || !file.type.startsWith('image/')) {
      setArtworkError('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG หรือ WebP)');
      return;
    }

    setUploadingType(type);
    setArtworkError('');
    try {
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      const created = await uploadAsset(gameId, {
        image: file,
        file,
        asset_name: cleanName,
        asset_type: type,
      });

      setArtworkAssets((prev) => [created, ...prev]);

      const nextCoverId = type === 'cover' ? created.asset_id : coverId;
      const nextThumbnailId = type === 'thumbnail' ? created.asset_id : thumbnailId;

      if (type === 'cover') setCoverId(created.asset_id);
      if (type === 'thumbnail') setThumbnailId(created.asset_id);

      await applyAndSaveArtwork(
        nextCoverId,
        nextThumbnailId,
        type === 'cover' ? 'อัปโหลดและตั้งเป็นหน้าปกเรียบร้อยแล้ว' : 'อัปโหลดและตั้งเป็นภาพแบนเนอร์เรียบร้อยแล้ว'
      );
    } catch (err) {
      setArtworkError(err.response?.data?.message || 'ไม่สามารถอัปโหลดรูปภาพได้');
    } finally {
      setUploadingType(null);
      if (coverInputRef.current) coverInputRef.current.value = '';
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
    }
  };

  const handleRemoveArtwork = async (type) => {
    const nextCoverId = type === 'cover' ? null : coverId;
    const nextThumbnailId = type === 'thumbnail' ? null : thumbnailId;

    if (type === 'cover') setCoverId(null);
    if (type === 'thumbnail') setThumbnailId(null);

    await applyAndSaveArtwork(nextCoverId, nextThumbnailId, 'นำภาพออกเรียบร้อยแล้ว');
  };

  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesSaving, setCategoriesSaving] = useState(false);
  const [categoriesError, setCategoriesError] = useState("");
  const [categoriesMessage, setCategoriesMessage] = useState("");

  const loadGame = useCallback(async () => {
    try {
      const data = await getMyGame(gameId);
      setGame(data);
      setError("");
    } catch (err) {
      setError(
        err.response?.data?.message || "ไม่พบข้อมูลเรื่องนี้"
      );
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    loadGame();
  }, [loadGame]);

  useEffect(() => {
    let active = true;

    const loadCategoryData = async () => {
      setCategoriesLoading(true);
      setCategoriesError("");

      try {
        const [allCategories, gameCategories] = await Promise.all([
          getCategories(),
          getMyGameCategories(gameId)
        ]);

        if (!active) return;

        setCategories(
          Array.isArray(allCategories) ? allCategories : []
        );

        setSelectedCategories(
          Array.isArray(gameCategories)
            ? gameCategories.map((category) => category.category_id)
            : []
        );
      } catch (err) {
        if (active) {
          setCategoriesError(
            err.response?.data?.message ||
              "ไม่สามารถโหลดหมวดหมู่ได้"
          );
        }
      } finally {
        if (active) setCategoriesLoading(false);
      }
    };

    loadCategoryData();

    return () => {
      active = false;
    };
  }, [gameId]);

  const handleUpdate = async (data) => {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updated = await updateGame(gameId, data);
      setGame(updated);
      setMessage("บันทึกข้อมูลเรื่องเรียบร้อยแล้ว");
      notify("บันทึกข้อมูลเรื่องเรียบร้อยแล้ว", "success");
    } catch (err) {
      setError(
        err.response?.data?.message || "ไม่สามารถบันทึกข้อมูลได้"
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (categoryId) => {
    setCategoriesError("");
    setCategoriesMessage("");

    setSelectedCategories((previous) => {
      if (previous.includes(categoryId)) {
        return previous.filter((id) => id !== categoryId);
      }

      if (previous.length >= 5) {
        setCategoriesError("เลือกหมวดหมู่ได้สูงสุด 5 หมวดหมู่");
        return previous;
      }

      return [...previous, categoryId];
    });
  };

  const handleSaveCategories = async () => {
    setCategoriesSaving(true);
    setCategoriesError("");
    setCategoriesMessage("");

    try {
      const result = await updateGameCategories(
        gameId,
        selectedCategories
      );

      setSelectedCategories(
        result.categories.map((category) => category.category_id)
      );

      setCategoriesMessage("บันทึกหมวดหมู่เรียบร้อยแล้ว");
      notify("บันทึกหมวดหมู่เรียบร้อยแล้ว", "success");
    } catch (err) {
      setCategoriesError(
        err.response?.data?.message ||
          "ไม่สามารถบันทึกหมวดหมู่ได้"
      );
    } finally {
      setCategoriesSaving(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = await confirm({
      title: "ลบนิยายฉบับร่าง?",
      description: "ต้องการลบนิยายเรื่องนี้อย่างถาวรหรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้",
      confirmLabel: "ลบเรื่องถาวร",
      danger: true,
    });

    if (!confirmed) return;

    setDeleting(true);
    setError("");

    try {
      await deleteGame(gameId);
      navigate("/creator", { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message || "ไม่สามารถลบเรื่องได้"
      );
      setDeleting(false);
    }
  };

  if (loading) {
    return <LoadingState message="กำลังโหลดข้อมูลเรื่อง..." fullPage />;
  }

  if (!game) {
    return (
      <p className="p-12 text-center text-red-400">
        {error || "ไม่พบข้อมูลเรื่องนี้"}
      </p>
    );
  }

  const canDelete =
    game.status === "draft" &&
    game.published_version_id == null;

  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-8 sm:px-5 sm:py-12">
      {/* Back to Dashboard */}
      <Link
        to="/creator"
        className="mb-7 inline-flex min-h-10 items-center gap-2 text-sm text-gray-400 sm:mb-8 hover:text-white"
      >
        <ArrowLeft size={18} />
        กลับไปสตูดิโอนักเขียน
      </Link>

      {/* Page Header */}
      <div className="mb-8 flex min-w-0 flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold sm:text-3xl">จัดการข้อมูลนิยาย</h1>
          <p className="mt-2 text-gray-400">
            แก้ไขรายละเอียด หน้าปก หมวดหมู่ ตอนย่อย และการเผยแพร่ผลงาน
          </p>
        </div>

        <span
          className={`max-w-full break-words rounded-full px-4 py-2 text-sm ${
            game.status === "published"
              ? "bg-green-500/15 text-green-400"
              : "bg-purple-500/15 text-purple-300"
          }`}
        >
          {game.status === "published" ? "เผยแพร่แล้ว" : "ฉบับร่าง"}
        </span>
      </div>

      {/* Error Message */}
      {error && (
        <p role="alert" className="mb-5 break-words rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {/* Success Message */}
      {message && (
        <p role="status" className="mb-5 break-words rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {/* Game Information Form */}
      <GameForm
        initialData={game}
        onSubmit={handleUpdate}
        loading={saving}
        submitLabel="บันทึกข้อมูลเรื่อง"
      />

      {/* Game Cover & Thumbnail */}
      <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-[#171725] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Images size={24} className="text-purple-400" />
            <h2 className="text-lg font-semibold sm:text-xl">
              หน้าปกนิยายและภาพแบนเนอร์
            </h2>
          </div>

          {artworkSaving && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-300">
              <Loader2 size={13} className="animate-spin" />
              กำลังบันทึก...
            </span>
          )}
        </div>

        <p className="mt-2 text-sm text-gray-400">
          อัปโหลดเพียงปกแนวตั้งรูปเดียวก็ใช้งานได้ครบทุกหน้า (ระบบจะปรับเบลอเป็นแบนเนอร์ด้านบนให้โดยอัตโนมัติ)
        </p>

        {artworkError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
            {artworkError}
          </p>
        )}

        {artworkLoading ? (
          <div className="mt-5 flex items-center gap-2 text-gray-400">
            <Loader2 size={18} className="animate-spin" /> กำลังโหลดรูปภาพ...
          </div>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-1 items-start gap-6 md:grid-cols-12">
              {[
                {
                  label: 'หน้าปกแนวตั้ง (โชว์หน้ารวมนิยาย)',
                  hint: 'ขนาดแนะนำ: 900 × 1200 px (3:4)',
                  badge: null,
                  colSpan: 'md:col-span-5',
                  aspectClass: 'aspect-[3/4] max-w-[260px]',
                  value: coverId,
                  fallbackId: thumbnailId,
                  type: 'cover',
                  inputRef: coverInputRef,
                },
                {
                  label: 'ภาพแบนเนอร์ (โชว์ด้านบนหน้าแนะนำเรื่อง)',
                  hint: 'ขนาดแนะนำ: 1280 × 800 px (16:10)',
                  badge: 'ไม่บังคับใส่',
                  colSpan: 'md:col-span-7',
                  aspectClass: 'aspect-[16/10]',
                  value: thumbnailId,
                  fallbackId: coverId,
                  type: 'thumbnail',
                  inputRef: thumbnailInputRef,
                },
              ].map(({ label, hint, badge, colSpan, aspectClass, value, fallbackId, type, inputRef }) => {
                const selectedAsset = artworkAssets.find((a) => a.asset_id === value) || null;
                const fallbackAsset = artworkAssets.find((a) => a.asset_id === fallbackId) || null;

                const primarySrc = selectedAsset ? imageUrl(selectedAsset.file_path) : '';
                const fallbackSrc = !primarySrc && fallbackAsset ? imageUrl(fallbackAsset.file_path) : '';
                const displaySrc = primarySrc || fallbackSrc;

                const isUploadingThis = uploadingType === type;
                const isDraggingThis = draggingType === type;

                return (
                  <div key={type} className={`min-w-0 ${colSpan}`}>
                    <div className="mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-white">{label}</p>
                        {badge && (
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-gray-300">
                            {badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-gray-400">{hint}</p>
                    </div>

                    {/* กล่องอัปโหลด / พรีวิวแบบคลิกหรือลากไฟล์มาวางได้ทันที */}
                    <div
                      onClick={() =>
                        !isUploadingThis && !artworkSaving && inputRef.current?.click()
                      }
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDraggingType(type);
                      }}
                      onDragLeave={() => setDraggingType(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDraggingType(null);
                        const dropped = e.dataTransfer?.files?.[0];
                        if (dropped) handleQuickArtworkUpload(dropped, type);
                      }}
                      className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed transition-all ${aspectClass} ${
                        isDraggingThis
                          ? 'scale-[1.01] border-purple-400 bg-purple-500/15'
                          : displaySrc
                          ? 'border-white/15 bg-[#10101b] hover:border-purple-400/70'
                          : 'border-white/15 bg-[#10101b] hover:border-purple-400 hover:bg-[#141422]'
                      }`}
                    >
                      <input
                        ref={inputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const picked = e.target.files?.[0];
                          if (picked) handleQuickArtworkUpload(picked, type);
                        }}
                        className="hidden"
                      />

                      {isUploadingThis ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
                          <Loader2 size={28} className="animate-spin text-purple-400" />
                          <span className="text-xs font-semibold text-purple-200">
                            กำลังอัปโหลดรูปภาพ...
                          </span>
                        </div>
                      ) : displaySrc ? (
                        <>
                          <img
                            src={displaySrc}
                            alt={`ตัวอย่าง ${label}`}
                            className="h-full w-full object-cover transition duration-200 group-hover:brightness-75"
                          />

                          <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
                            <span className="truncate rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-medium text-gray-200 backdrop-blur-sm">
                              {selectedAsset
                                ? selectedAsset.asset_name
                                : 'ใช้ภาพสำรองอัตโนมัติ (คลิกเพื่ออัปโหลดแยก)'}
                            </span>
                          </div>

                          <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-95 transition sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                inputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-purple-600/95 px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-sm hover:bg-purple-500"
                            >
                              <Upload size={12} />
                              เปลี่ยนรูป
                            </button>

                            {selectedAsset && (
                              <button
                                type="button"
                                title="เอาภาพนี้ออก"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveArtwork(type);
                                }}
                                className="inline-flex items-center justify-center rounded-lg bg-red-600/90 p-1.5 text-white shadow-lg backdrop-blur-sm hover:bg-red-500"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-4 text-center">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-300 transition group-hover:scale-110 group-hover:bg-purple-600 group-hover:text-white">
                            <Upload size={22} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white sm:text-sm">
                              คลิกเพื่ออัปโหลดรูปภาพ
                            </p>
                            <p className="mt-0.5 text-[11px] text-gray-400">
                              หรือลากไฟล์มาวางในกรอบนี้
                            </p>
                          </div>
                          <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] text-gray-400">
                            JPG, PNG, WebP
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="mt-5 border-t border-white/10 pt-4 text-xs text-gray-400">
              * รูปภาพจะถูกบันทึกให้อัตโนมัติทันทีที่อัปโหลด (หากเรื่องนี้เคยเผยแพร่แล้ว อย่าลืมกด "เผยแพร่เวอร์ชันใหม่" ด้านล่างเพื่อให้หน้าอ่านอัปเดตตาม)
            </p>
          </>
        )}
      </section>

      {/* Game Categories */}
      <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-[#171725] p-4 sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <Tags className="text-purple-400" size={24} />
          <h2 className="min-w-0 break-words text-lg font-semibold sm:text-xl">
            หมวดหมู่นิยาย
          </h2>
        </div>

        <p className="mt-3 text-sm text-gray-400">
          เลือกหมวดหมู่ที่ตรงกับเนื้อเรื่องของคุณได้สูงสุด 5 หมวดหมู่
        </p>

        {categoriesLoading ? (
          <div className="mt-6 flex items-center gap-2 text-gray-400">
            <Loader2 size={18} className="animate-spin" />
            กำลังโหลดหมวดหมู่...
          </div>
        ) : (
          <>
            <div className="mt-6 flex min-w-0 flex-wrap gap-2 sm:gap-3">
              {categories.map((category) => {
                const selected = selectedCategories.includes(
                  category.category_id
                );

                return (
                  <button
                    key={category.category_id}
                    type="button"
                    aria-pressed={selected}
                    disabled={categoriesSaving}
                    onClick={() =>
                      toggleCategory(category.category_id)
                    }
                    className={`max-w-full break-words rounded-full border px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${
                      selected
                        ? "border-purple-500 bg-purple-600 text-white"
                        : "border-white/10 bg-[#222232] text-gray-300 hover:border-purple-500"
                    }`}
                  >
                    {category.category_name}
                  </button>
                );
              })}
            </div>

            <p className="mt-4 text-sm text-gray-400">
              เลือกแล้ว: {selectedCategories.length} / 5
            </p>

            {categoriesError && (
              <p role="alert" className="mt-3 break-words text-sm text-red-400">
                {categoriesError}
              </p>
            )}

            {categoriesMessage && (
              <p
                role="status"
                className="mt-3 break-words text-sm text-emerald-400"
              >
                {categoriesMessage}
              </p>
            )}

            <button
              type="button"
              onClick={handleSaveCategories}
              disabled={
                categoriesSaving ||
                categoriesLoading ||
                categories.length === 0
              }
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl sm:w-auto bg-purple-600 px-5 py-3 font-semibold transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {categoriesSaving ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Save size={18} />
              )}

              {categoriesSaving
                ? "กำลังบันทึกหมวดหมู่..."
                : "บันทึกหมวดหมู่"}
            </button>
          </>
        )}
      </section>

      {/* Story Chapters */}
      <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-[#171725] p-4 sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <Layers className="text-purple-400" />
          <h2 className="min-w-0 break-words text-lg font-semibold sm:text-xl">
            สารบัญตอนย่อย (Chapters)
          </h2>
        </div>

        <p className="mt-3 text-gray-400">
          สร้างตอนใหม่ จัดเรียงลำดับ และเข้าไปเขียนบทสนทนาของแต่ละตอน
        </p>

        <Link
          to={`/creator/games/${gameId}/chapters`}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl text-center sm:w-auto bg-purple-600 px-5 py-3 font-semibold hover:bg-purple-500"
        >
          จัดการตอนย่อยและเขียนบท
          <ArrowRight size={18} />
        </Link>
      </section>

      {/* Publishing Management */}
      <div className="mt-8">
        <PublishManagement
          gameId={gameId}
          game={game}
          onPublished={loadGame}
        />
      </div>

      {/* Danger Zone */}
      {canDelete && (
        <section className="mt-8 min-w-0 rounded-2xl border border-red-500/20 bg-red-500/5 p-4 sm:p-6">
          <h2 className="text-xl font-semibold text-red-300">
            พื้นที่อันตราย
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            การลบนิยายเรื่องนี้จะลบข้อมูลทั้งหมดอย่างถาวรและไม่สามารถกู้คืนได้
          </p>

          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl text-center sm:w-auto bg-red-600 px-5 py-3 font-semibold hover:bg-red-500 disabled:opacity-50"
          >
            <Trash2 size={18} />
            {deleting ? "กำลังลบ..." : "ลบฉบับร่างถาวร"}
          </button>
        </section>
      )}
      {dialog}
    </main>
  );
}