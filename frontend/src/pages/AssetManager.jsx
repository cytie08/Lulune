import EmptyState from "../components/ui/EmptyState";
import LoadingState from "../components/ui/LoadingState";
import { useToast } from "../components/ui/ToastProvider";
import useConfirm from "../components/ui/useConfirm";

import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Images,
  Upload,
  Trash2,
  LoaderCircle,
  AlertCircle,
  Music,
  Volume2,
} from "lucide-react";

import { getMyGame } from "../api/games";
import {
  getAssets,
  uploadAsset,
  deleteAsset,
} from "../api/assets";

const API_ORIGIN = new URL(
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).origin;

const FILTERS = [
  { value: "all", label: "ทั้งหมด" },
  { value: "background", label: "ฉากหลัง" },
  { value: "character", label: "ตัวละคร" },
  { value: "cover", label: "หน้าปก" },
  { value: "thumbnail", label: "แบนเนอร์" },
  { value: "bgm", label: "เพลงประกอบ (BGM)" },
  { value: "sfx", label: "เสียงเอฟเฟกต์ (SFX)" },
];

const TYPE_LABELS = {
  background: "ฉากหลัง",
  character: "ตัวละคร",
  cover: "หน้าปก",
  thumbnail: "แบนเนอร์",
  bgm: "เพลงประกอบ (BGM)",
  sfx: "เสียงเอฟเฟกต์ (SFX)",
};

function assetFileUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path, API_ORIGIN).href;
}

export default function AssetManager() {
  const { gameId } = useParams();
  const { notify } = useToast();
  const { confirm, dialog } = useConfirm();

  const [game, setGame] = useState(null);
  const [assets, setAssets] = useState([]);
  const [filter, setFilter] = useState("all");

  const [file, setFile] = useState(null);
  const [assetName, setAssetName] = useState("");
  const [assetType, setAssetType] = useState("background");

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isAudioSelected = assetType === "bgm" || assetType === "sfx";

  const loadData = useCallback(async () => {
    try {
      setError("");
      const [gameData, assetData] = await Promise.all([
        getMyGame(gameId),
        getAssets(gameId),
      ]);
      setGame(gameData);
      setAssets(Array.isArray(assetData) ? assetData : []);
    } catch (err) {
      setError(
        err.response?.data?.message || "ไม่สามารถโหลดคลังสื่อได้"
      );
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file || !assetName.trim()) return;

    setUploading(true);
    setError("");
    setMessage("");

    try {
      await uploadAsset(gameId, {
        image: file,
        file,
        asset_name: assetName.trim(),
        asset_type: assetType,
      });

      setFile(null);
      setAssetName("");
      e.target.reset();
      setMessage("อัปโหลดไฟล์เรียบร้อยแล้ว");
      notify("อัปโหลดไฟล์เรียบร้อยแล้ว", "success");
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message || "ไม่สามารถอัปโหลดไฟล์ได้"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (asset) => {
    const confirmed = await confirm({
      title: "ลบไฟล์ถาวร?",
      description: `ต้องการลบ "${asset.asset_name}" ใช่หรือไม่?`,
      confirmLabel: "ลบไฟล์",
      danger: true,
    });

    if (!confirmed) return;

    setDeleting(true);
    setError("");
    setMessage("");

    try {
      await deleteAsset(gameId, asset.asset_id);
      setMessage("ลบไฟล์เรียบร้อยแล้ว");
      notify("ลบไฟล์เรียบร้อยแล้ว", "success");
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message || "ไม่สามารถลบไฟล์ได้"
      );
    } finally {
      setDeleting(false);
    }
  };

  const filteredAssets =
    filter === "all"
      ? assets
      : assets.filter((asset) => asset.asset_type === filter);

  if (loading) {
    return <LoadingState message="กำลังโหลดคลังรูปภาพและเสียง..." fullPage />;
  }

  return (
    <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 text-white sm:px-6 sm:py-10">
      <Link
        to={`/creator/games/${gameId}/edit`}
        className="mb-6 inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
      >
        <ArrowLeft size={18} />
        กลับไปหน้าจัดการข้อมูลนิยาย
      </Link>

      <div className="mb-6">
        <p className="mb-1 text-sm font-medium text-purple-400">
          สตูดิโอนักเขียน / คลังรูปภาพและเสียง
        </p>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {game?.title || "คลังสื่อประกอบนิยาย"}
        </h1>
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="mb-8 space-y-4 rounded-2xl border border-white/10 bg-[#171725] p-5"
      >
        <h2 className="text-lg font-semibold">อัปโหลดรูปภาพหรือเสียงใหม่</h2>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs text-gray-300">
              ประเภทสื่อ
            </label>
            <select
              value={assetType}
              onChange={(e) => {
                setAssetType(e.target.value);
                setFile(null);
              }}
              className="w-full rounded-xl border border-white/10 bg-[#10101b] px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-500"
            >
              <option value="background">ฉากหลัง (Background)</option>
              <option value="character">ตัวละคร (Character)</option>
              <option value="cover">หน้าปก (Cover)</option>
              <option value="thumbnail">แบนเนอร์ (Thumbnail)</option>
              <option value="bgm">เพลงประกอบฉาก (BGM)</option>
              <option value="sfx">เสียงเอฟเฟกต์ (SFX)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-gray-300">
              {isAudioSelected
                ? "ไฟล์เสียง (MP3, WAV, OGG)"
                : "ไฟล์รูปภาพ (JPG, PNG, WebP)"}
            </label>
            <input
              type="file"
              accept={
                isAudioSelected
                  ? "audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4"
                  : "image/jpeg,image/png,image/webp"
              }
              required
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) {
                  setFile(selected);
                  if (!assetName) {
                    setAssetName(selected.name.replace(/\.[^.]+$/, ""));
                  }
                }
              }}
              className="w-full rounded-xl border border-white/10 bg-[#10101b] p-2.5 text-xs text-gray-300"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-gray-300">
              ชื่อเรียกไฟล์
            </label>
            <input
              type="text"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              required
              placeholder={
                isAudioSelected
                  ? "เช่น เพลงบรรเลงเศร้า / เสียงเคาะประตู"
                  : "เช่น ห้องเรียนตอนเย็น"
              }
              className="w-full rounded-xl border border-white/10 bg-[#10101b] px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={uploading || !file}
          className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold hover:bg-purple-500 disabled:opacity-50"
        >
          {uploading ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : (
            <Upload size={17} />
          )}
          {uploading ? "กำลังอัปโหลด..." : "อัปโหลดไฟล์"}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-300"
        >
          <AlertCircle size={20} className="shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-300"
        >
          {message}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              filter === item.value
                ? "bg-purple-600 text-white"
                : "border border-white/10 bg-[#171725] text-gray-400 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Asset Grid */}
      {filteredAssets.length === 0 ? (
        <EmptyState
          icon={Images}
          title={
            filter === "all"
              ? "ยังไม่มีรูปภาพหรือเสียงในคลัง"
              : "ไม่พบไฟล์ในหมวดหมู่นี้"
          }
          description="อัปโหลดรูปภาพหรือไฟล์เสียง BGM / SFX ด้านบนเพื่อเริ่มใช้งาน"
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredAssets.map((asset) => {
            const isAudio =
              asset.asset_type === "bgm" || asset.asset_type === "sfx";

            return (
              <div
                key={asset.asset_id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#171725]"
              >
                {isAudio ? (
                  <div className="flex h-48 flex-col items-center justify-center gap-3 bg-gradient-to-br from-purple-950/60 to-[#10101b] p-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-purple-500/20 text-purple-300">
                      {asset.asset_type === "bgm" ? (
                        <Music size={28} />
                      ) : (
                        <Volume2 size={28} />
                      )}
                    </div>
                    <audio
                      controls
                      preload="metadata"
                      src={assetFileUrl(asset.file_path)}
                      className="w-full max-w-[260px] h-9"
                    />
                  </div>
                ) : (
                  <div className="flex h-48 items-center justify-center bg-black/30 p-3">
                    <img
                      src={assetFileUrl(asset.file_path)}
                      alt={asset.asset_name}
                      className="h-full max-w-full object-contain"
                    />
                  </div>
                )}

                <div className="flex items-start justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {asset.asset_name}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs ${
                        asset.asset_type === "bgm"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : asset.asset_type === "sfx"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-purple-500/15 text-purple-300"
                      }`}
                    >
                      {TYPE_LABELS[asset.asset_type] || asset.asset_type}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => handleDelete(asset)}
                    aria-label="ลบ"
                    className="shrink-0 rounded-lg p-2 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {dialog}
    </main>
  );
}