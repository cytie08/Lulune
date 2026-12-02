import GameArtwork, { imageUrl } from "../components/GameArtwork";
import LoadingState from "../components/ui/LoadingState";

import { useEffect, useState, useCallback } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  UserRound,
  Play,
  RotateCcw,
  Clock3,
  Layers3,
  Flag,
  X,
  CheckCircle2,
  Star,
  MessageSquare,
  Trash2,
  Send,
  Eye,
  Share2,
  Check,
} from "lucide-react";

import { getPublishedGame } from "../api/games";
import { getPublishedGameForPlay } from "../api/player";
import { getSaveSlots } from "../api/saveSlots";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

const REPORT_REASONS = [
  "เนื้อหารุนแรง / ไม่เหมาะสม",
  "ละเมิดลิขสิทธิ์ / คัดลอกผลงานผู้อื่น",
  "เลือกหมวดหมู่ไม่ตรงกับเนื้อหา",
  "สแปม / ข้อความหลอกลวงหรือโฆษณา",
  "อื่นๆ",
];

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleString("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      });
};

export default function GameDetails() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [game, setGame] = useState(null);
  const [publishedData, setPublishedData] = useState(null);
  const [saves, setSaves] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [copiedShare, setCopiedShare] = useState(false);

  // State สำหรับหน้าต่างรายงานนิยาย
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState("");

  // State สำหรับคอมเมนต์และคะแนนดาว
  const [comments, setComments] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({ totalComments: 0, averageRating: 0 });
  const [selectedRating, setSelectedRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [commentInput, setCommentInput] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  const loadComments = useCallback(async () => {
    try {
      const res = await api.get(`/games/${gameId}/comments`);
      setComments(res.data?.comments || []);
      setRatingSummary(res.data?.summary || { totalComments: 0, averageRating: 0 });
    } catch (err) {
      console.warn("Could not load comments:", err);
    }
  }, [gameId]);

  useEffect(() => {
    let active = true;

    const loadDetails = async () => {
      try {
        setLoading(true);
        setError("");
        setSaveError("");
        setGame(null);
        setPublishedData(null);
        setSaves([]);

        const [gameResult, playerResult] = await Promise.all([
          getPublishedGame(gameId),
          getPublishedGameForPlay(gameId),
        ]);

        if (!active) return;

        setGame({
          ...gameResult,
          play_count:
            playerResult?.game?.play_count ?? gameResult?.play_count ?? 0,
        });
        setPublishedData(playerResult);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message || "ไม่พบข้อมูลนิยายเรื่องนี้"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDetails();
    loadComments();

    return () => {
      active = false;
    };
  }, [gameId, loadComments]);

  useEffect(() => {
    if (!game) return;

    let active = true;

    const loadSaves = async () => {
      try {
        const result = await getSaveSlots(gameId);

        if (active) {
          setSaves(Array.isArray(result) ? result : []);
        }
      } catch (err) {
        if (!active) return;

        if (err.response?.status !== 401) {
          setSaveError("ไม่สามารถตรวจสอบข้อมูลการบันทึกได้");
        }
      }
    };

    loadSaves();

    return () => {
      active = false;
    };
  }, [game, gameId]);

  const handleShareGame = async () => {
    const shareUrl = `${window.location.origin}/games/${gameId}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: game?.title || "นิยายภาพบน Lulune",
          text: game?.description || `ชวนมาอ่านนิยายภาพเรื่อง "${game?.title}" บน Lulune`,
          url: shareUrl,
        });
        return;
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      window.prompt("คัดลอกลิงก์สำหรับแชร์นิยายเรื่องนี้:", shareUrl);
    }
  };

  const handleOpenReport = () => {
    if (!user) {
      if (window.confirm("กรุณาเข้าสู่ระบบก่อนส่งรายงานนิยาย ต้องการไปหน้าเข้าสู่ระบบหรือไม่?")) {
        navigate("/login");
      }
      return;
    }
    setReportReason(REPORT_REASONS[0]);
    setReportDetails("");
    setReportModalOpen(true);
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    try {
      setReportSubmitting(true);
      await api.post("/admin/report", {
        game_id: Number(gameId),
        reason: reportReason,
        details: reportDetails,
      });
      setReportModalOpen(false);
      setReportSuccess("ส่งรายงานปัญหาไปยังผู้ดูแลระบบเรียบร้อยแล้ว ขอบคุณที่ช่วยดูแลชุมชน");
      setTimeout(() => setReportSuccess(""), 5000);
    } catch (err) {
      alert(err.response?.data?.message || "ไม่สามารถส่งรายงานได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setReportSubmitting(false);
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }
    if (!commentInput.trim()) return;

    try {
      setCommentSubmitting(true);
      await api.post(`/games/${gameId}/comments`, {
        rating: selectedRating,
        comment_text: commentInput.trim(),
      });
      setCommentInput("");
      await loadComments();
    } catch (err) {
      alert(err.response?.data?.message || "ไม่สามารถส่งความคิดเห็นได้");
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm("ต้องการลบความคิดเห็นนี้ใช่หรือไม่?")) return;
    try {
      await api.delete(`/comments/${commentId}`);
      await loadComments();
    } catch (err) {
      alert(err.response?.data?.message || "ไม่สามารถลบความคิดเห็นได้");
    }
  };

  if (loading) {
    return <LoadingState message="กำลังโหลดข้อมูลเรื่อง..." fullPage />;
  }

  if (error || !game) {
    return (
      <div className="p-12 text-center text-gray-400">
        <p>{error || "ไม่พบข้อมูลนิยายเรื่องนี้"}</p>

        <Link
          to="/games"
          className="mt-4 inline-block text-purple-400 hover:underline"
        >
          กลับไปคลังนิยาย
        </Link>
      </div>
    );
  }

  const chapters = publishedData?.chapters || [];
  const version = publishedData?.version;

  const latestSave = [...saves].sort(
    (a, b) =>
      new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  )[0];

  const playUrl = `/games/${gameId}/play`;

  const continueUrl = latestSave
    ? `${playUrl}?slot=${latestSave.slotNumber}`
    : null;

  const hasBanner = Boolean(game.thumbnail_url);
  const backdropUrl = imageUrl(game.thumbnail_url || game.cover_url);
  const currentUserId = user?.userId || user?.user_id;
  const creatorDisplayName =
    game.creator_display_name || game.creator_username || "ไม่ระบุนามปากกา";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 text-white sm:px-6 sm:py-10">
      <Link
        to="/games"
        className="mb-6 inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
      >
        <ArrowLeft size={17} />
        กลับไปคลังนิยาย
      </Link>

      {reportSuccess && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />
          <span>{reportSuccess}</span>
        </div>
      )}

      {/* Banner Header ด้านบนสุด */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#151521] shadow-2xl">
        <div className="relative aspect-[16/9] max-h-[380px] w-full overflow-hidden bg-gradient-to-br from-purple-900/50 via-[#191928] to-indigo-950 sm:aspect-[21/9]">
          {hasBanner ? (
            <GameArtwork
              primary={game.thumbnail_url}
              fallback={game.cover_url}
              alt={game.title}
              className="h-full w-full object-cover"
              iconSize={72}
            />
          ) : backdropUrl ? (
            <>
              <img
                src={backdropUrl}
                alt=""
                aria-hidden="true"
                className="h-full w-full scale-110 object-cover opacity-35 blur-2xl"
              />
              <div className="absolute inset-0 flex items-center justify-center p-4">
                <img
                  src={backdropUrl}
                  alt={game.title}
                  className="h-full max-h-full w-auto rounded-xl border border-white/15 object-contain shadow-2xl"
                />
              </div>
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-purple-300/40">
              <BookOpen size={72} />
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#151521] via-[#151521]/70 to-transparent" />
        </div>

        {/* ส่วนข้อมูลเรื่องและปุ่มเริ่มเล่น */}
        <div className="relative -mt-10 px-5 pb-7 sm:px-8 sm:pb-9">
          <div className="mb-3 inline-flex rounded-full border border-purple-500/30 bg-[#1c1c2e]/90 px-3.5 py-1 text-xs font-medium text-purple-300 backdrop-blur-md">
            นิยายภาพที่เผยแพร่แล้ว
          </div>

          <h1 className="break-words text-2xl font-bold sm:text-3xl lg:text-4xl">
            {game.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-gray-400">
            <div className="flex items-center gap-2">
              <UserRound size={17} className="shrink-0 text-purple-400" />
              <span>
                ผู้แต่ง:{" "}
                {game.creator_username ? (
                  <Link
                    to={`/users/${encodeURIComponent(game.creator_username)}`}
                    className="font-medium text-purple-300 underline-offset-4 hover:text-purple-200 hover:underline"
                  >
                    {creatorDisplayName}
                  </Link>
                ) : (
                  <span className="font-medium text-gray-200">
                    {creatorDisplayName}
                  </span>
                )}
              </span>
            </div>

            {ratingSummary.totalComments > 0 && (
              <div className="flex items-center gap-1.5 text-amber-300">
                <Star size={16} className="fill-amber-400 text-amber-400" />
                <span className="font-semibold">{ratingSummary.averageRating}</span>
                <span className="text-xs text-gray-400">
                  ({ratingSummary.totalComments} รีวิว)
                </span>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {continueUrl && (
              <Link
                to={continueUrl}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-6 py-3 font-semibold shadow-lg shadow-purple-600/20 transition hover:bg-purple-500 sm:w-auto"
              >
                <Play size={18} />
                อ่านต่อจากที่ค้างไว้
              </Link>
            )}

            <Link
              to={playUrl}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 font-semibold transition sm:w-auto ${
                continueUrl
                  ? "border border-white/20 bg-white/10 hover:bg-white/20"
                  : "bg-purple-600 shadow-lg shadow-purple-600/20 hover:bg-purple-500"
              }`}
            >
              {continueUrl ? <RotateCcw size={18} /> : <Play size={18} />}
              {continueUrl ? "เริ่มอ่านใหม่ตั้งแต่ต้น" : "เริ่มอ่านเรื่องนี้"}
            </Link>

            <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
              <button
                type="button"
                onClick={handleShareGame}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-purple-500/30 bg-purple-500/15 px-4 py-3 text-sm font-medium text-purple-200 transition hover:bg-purple-500/25 sm:flex-initial"
              >
                {copiedShare ? <Check size={16} className="text-emerald-400" /> : <Share2 size={16} />}
                {copiedShare ? "คัดลอกลิงก์แล้ว!" : "แชร์นิยาย"}
              </button>

              <button
                type="button"
                onClick={handleOpenReport}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300 transition hover:bg-red-500/20 sm:flex-initial"
              >
                <Flag size={16} />
                รายงานนิยาย
              </button>
            </div>
          </div>

          {latestSave && (
            <div className="mt-5 rounded-xl border border-purple-500/20 bg-purple-500/10 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-purple-300">
                <Clock3 size={16} />
                บันทึกความคืบหน้าล่าสุดของคุณ
              </div>

              <p className="mt-1.5 text-sm text-gray-300">
                ช่องบันทึกที่ {latestSave.slotNumber} · เวอร์ชัน{" "}
                {latestSave.versionNumber} ·{" "}
                <span className="text-xs text-gray-400">
                  {formatDate(latestSave.savedAt)}
                </span>
              </p>
            </div>
          )}

          {saveError && (
            <p className="mt-3 text-sm text-amber-300">{saveError}</p>
          )}
        </div>
      </div>

      {/* เนื้อหาด้านล่าง: เรื่องย่อ + สารบัญตอน + คอมเมนต์และรีวิว */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          <section className="rounded-2xl border border-white/10 bg-[#151521] p-6">
            <h2 className="text-lg font-semibold text-white">แนะนำเรื่องย่อ</h2>

            <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-gray-300">
              {game.description || "ไม่มีคำแนะนำเรื่องย่อ"}
            </p>
          </section>

          {chapters.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-[#151521] p-6">
              <h2 className="text-lg font-semibold text-white">
                สารบัญตอน ({chapters.length} ตอน)
              </h2>

              <div className="mt-4 space-y-2.5">
                {chapters.map((chapter, index) => (
                  <div
                    key={chapter.chapterId ?? index}
                    className="flex min-w-0 items-center gap-3.5 rounded-xl border border-white/10 bg-[#10101b] px-4 py-3"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/15 text-sm font-semibold text-purple-300">
                      {index + 1}
                    </span>

                    <p className="min-w-0 break-words text-sm font-medium text-gray-200">
                      {chapter.title}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ส่วนรีวิวและแสดงความคิดเห็น */}
          <section className="rounded-2xl border border-white/10 bg-[#151521] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
                <MessageSquare size={20} className="text-purple-400" />
                รีวิวและความคิดเห็น ({ratingSummary.totalComments})
              </h2>

              {ratingSummary.totalComments > 0 && (
                <div className="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-sm font-semibold text-amber-300">
                  <Star size={15} className="fill-amber-400 text-amber-400" />
                  {ratingSummary.averageRating} / 5.0
                </div>
              )}
            </div>

            {/* ฟอร์มเขียนรีวิว */}
            {user ? (
              <form onSubmit={handlePostComment} className="mt-5 rounded-xl border border-white/10 bg-[#10101b] p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-gray-400">ให้คะแนนเรื่องนี้:</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = (hoverRating || selectedRating) >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => setSelectedRating(star)}
                          className="p-0.5 transition hover:scale-110"
                        >
                          <Star
                            size={20}
                            className={
                              active
                                ? "fill-amber-400 text-amber-400"
                                : "text-gray-600"
                            }
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-medium text-amber-300">
                    ({selectedRating} ดาว)
                  </span>
                </div>

                <textarea
                  rows={3}
                  required
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="แชร์ความรู้สึกหลังอ่าน หรือให้กำลังใจนักเขียน..."
                  className="w-full rounded-xl border border-white/10 bg-[#171725] p-3 text-sm text-white outline-none focus:border-purple-500"
                />

                <div className="mt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={commentSubmitting || !commentInput.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:opacity-50"
                  >
                    <Send size={15} />
                    {commentSubmitting ? "กำลังโพสต์..." : "ส่งรีวิว"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#10101b] p-4 text-center text-sm text-gray-400">
                <Link to="/login" className="font-medium text-purple-400 hover:underline">
                  เข้าสู่ระบบ
                </Link>{" "}
                เพื่อให้คะแนนดาวและแสดงความคิดเห็น
              </div>
            )}

            {/* รายการคอมเมนต์ทั้งหมด */}
            <div className="mt-6 space-y-3">
              {comments.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">
                  ยังไม่มีความคิดเห็น เป็นคนแรกที่รีวิวเรื่องนี้เลย!
                </p>
              ) : (
                comments.map((item) => {
                  const canDelete =
                    user?.role === "admin" ||
                    Number(item.user_id) === Number(currentUserId);
                  const reviewerName =
                    item.display_name || item.username || "สมาชิก";

                  return (
                    <div
                      key={item.comment_id}
                      className="rounded-xl border border-white/10 bg-[#10101b] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {/* รูปโปรไฟล์คนคอมเมนต์ */}
                          <Link
                            to={item.username ? `/users/${encodeURIComponent(item.username)}` : "#"}
                            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-600/25 text-purple-300 ring-1 ring-white/10 transition hover:ring-purple-400"
                          >
                            {item.avatar_url ? (
                              <img
                                src={item.avatar_url}
                                alt={reviewerName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <UserRound size={17} />
                            )}
                          </Link>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              {item.username ? (
                                <Link
                                  to={`/users/${encodeURIComponent(item.username)}`}
                                  className="text-sm font-semibold text-white transition hover:text-purple-300"
                                >
                                  {reviewerName}
                                </Link>
                              ) : (
                                <span className="text-sm font-semibold text-white">
                                  {reviewerName}
                                </span>
                              )}

                              {item.username && (
                                <span className="text-xs text-gray-500">
                                  @{item.username}
                                </span>
                              )}

                              {item.role === "admin" && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                  ADMIN
                                </span>
                              )}

                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    size={12}
                                    className={
                                      s <= item.rating
                                        ? "fill-amber-400 text-amber-400"
                                        : "text-gray-700"
                                    }
                                  />
                                ))}
                              </div>
                            </div>
                            <p className="mt-0.5 text-[11px] text-gray-500">
                              {formatDate(item.created_at)}
                            </p>
                          </div>
                        </div>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(item.comment_id)}
                            title="ลบความคิดเห็น"
                            className="rounded-lg p-1.5 text-gray-500 transition hover:bg-red-500/15 hover:text-red-300"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      <p className="mt-2.5 whitespace-pre-wrap break-words pl-12 text-sm text-gray-300">
                        {item.comment_text}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* แถบข้อมูลด้านขวา */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-[#151521] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Eye size={15} className="text-purple-400" />
              ยอดเข้าเล่นทั้งหมด
            </div>
            <p className="mt-2 text-2xl font-bold">
              {Number(game.play_count || 0).toLocaleString()} ครั้ง
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#151521] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Layers3 size={15} className="text-purple-400" />
              จำนวนตอนทั้งหมด
            </div>
            <p className="mt-2 text-2xl font-bold">{chapters.length} ตอน</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#151521] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <BookOpen size={15} className="text-purple-400" />
              เวอร์ชันที่เผยแพร่
            </div>
            <p className="mt-2 text-2xl font-bold">
              {version?.versionNumber ?? "-"}
            </p>
          </div>
        </aside>
      </div>

      {/* Modal รายงานนิยาย */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#171725] p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-400">
                <Flag size={18} />
                <h3 className="text-lg font-bold text-white">
                  รายงานนิยายเรื่องนี้
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mb-4 text-xs text-gray-400">
              เรื่อง:{" "}
              <span className="font-semibold text-gray-200">{game.title}</span>
            </p>

            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  หัวข้อปัญหาที่พบ
                </label>
                <div className="space-y-2">
                  {REPORT_REASONS.map((reason) => (
                    <label
                      key={reason}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                        reportReason === reason
                          ? "border-red-500/50 bg-red-500/15 text-white"
                          : "border-white/10 bg-[#0e0e18] text-gray-300 hover:bg-white/5"
                      }`}
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        value={reason}
                        checked={reportReason === reason}
                        onChange={(e) => setReportReason(e.target.value)}
                        className="accent-red-500"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm text-gray-300">
                  รายละเอียดเพิ่มเติม (ถ้ามี)
                </label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="อธิบายจุดที่พบปัญหา เช่น ตอนที่เท่าไหร่ หรือรายละเอียดการละเมิด..."
                  className="w-full rounded-xl border border-white/10 bg-[#0e0e18] p-3 text-sm text-white outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="rounded-xl bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {reportSubmitting ? "กำลังส่งรายงาน..." : "ส่งรายงาน"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}