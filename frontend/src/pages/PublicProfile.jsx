import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  UserRound,
  BookOpen,
  AtSign,
  Calendar,
  Eye,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";

import api from "../api/axios";
import GameArtwork from "../components/GameArtwork";
import LoadingState from "../components/ui/LoadingState";
import { useAuth } from "../context/AuthContext";

export default function PublicProfile() {
  const { username } = useParams();
  const { user: currentUser } = useAuth();

  const [profile, setProfile] = useState(null);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const fetchPublicProfile = async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get(`/users/${encodeURIComponent(username)}`);
        if (!active) return;
        setProfile(res.data?.user || null);
        setGames(res.data?.games || []);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message || "ไม่พบข้อมูลโปรไฟล์ผู้ใช้งานนี้"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPublicProfile();

    return () => {
      active = false;
    };
  }, [username]);

  if (loading) {
    return <LoadingState message="กำลังโหลดโปรไฟล์..." fullPage />;
  }

  if (error || !profile) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center text-white">
        <p className="text-lg text-gray-400">{error || "ไม่พบผู้ใช้งานนี้"}</p>
        <Link
          to="/games"
          className="mt-4 inline-block text-sm text-purple-400 hover:underline"
        >
          ← กลับไปคลังนิยาย
        </Link>
      </main>
    );
  }

  const displayName = profile.display_name || profile.username;
  const isMe = currentUser?.username === profile.username;
  const joinedDate = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString("th-TH", {
        dateStyle: "medium",
      })
    : "-";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 text-white sm:px-6 sm:py-10">
      <Link
        to="/games"
        className="mb-6 inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
      >
        <ArrowLeft size={16} />
        กลับไปคลังนิยาย
      </Link>

      {/* การ์ดโปรไฟล์ */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#171725]">
        {/* ภาพปกพื้นหลัง */}
        <div className="relative z-0 h-36 w-full overflow-hidden bg-gradient-to-r from-purple-900/70 via-indigo-900/50 to-[#171725] sm:h-52">
          {profile.cover_url && (
            <img
              src={profile.cover_url}
              alt={`ภาพปกของ ${displayName}`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="relative z-10 px-5 pb-7 sm:px-8">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-4 sm:-mt-14">
            {/* รูปโปรไฟล์ */}
            <div className="relative z-10 flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#171725] bg-[#252538] text-purple-200 shadow-xl sm:h-28 sm:w-28">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <UserRound size={48} />
              )}
            </div>

            {isMe && (
              <Link
                to="/profile"
                className="rounded-xl border border-purple-500/40 bg-purple-600/20 px-4 py-2 text-sm font-medium text-purple-200 transition hover:bg-purple-600/35"
              >
                แก้ไขโปรไฟล์ของฉัน
              </Link>
            )}
          </div>

          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="break-words text-2xl font-bold sm:text-3xl">
                {displayName}
              </h1>
              {profile.role === "admin" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                  <ShieldCheck size={13} />
                  ผู้ดูแลระบบ
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-gray-400">
              <span className="inline-flex items-center gap-1.5">
                <AtSign size={14} className="text-purple-400" />
                {profile.username}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={14} className="text-purple-400" />
                เข้าร่วมเมื่อ {joinedDate}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ผลงานนิยายที่เผยแพร่แล้ว */}
      <section className="mt-8">
        <h2 className="mb-5 flex items-center gap-2 text-xl font-bold">
          <BookOpen size={21} className="text-purple-400" />
          ผลงานที่เผยแพร่แล้ว ({games.length} เรื่อง)
        </h2>

        {games.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#171725] p-10 text-center text-sm text-gray-400">
            ผู้ใช้งานนี้ยังไม่มีผลงานนิยายที่เผยแพร่
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <Link
                key={g.game_id}
                to={`/games/${g.game_id}`}
                className="group overflow-hidden rounded-2xl border border-white/10 bg-[#171725] transition hover:border-purple-500/50 hover:bg-[#1e1e30]"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#10101b]">
                  <GameArtwork
                    primary={g.thumbnail_url}
                    fallback={g.cover_url}
                    alt={g.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <h3 className="line-clamp-1 font-semibold text-white group-hover:text-purple-300">
                    {g.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs text-gray-400">
                    {g.description || "ไม่มีคำแนะนำเรื่องย่อ"}
                  </p>
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-gray-400">
                    <Eye size={13} className="text-purple-400" />
                    <span>{Number(g.play_count || 0).toLocaleString()} ครั้ง</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}