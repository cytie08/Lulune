import GameArtwork from "./GameArtwork";
import { Link } from "react-router-dom";
import { UserRound, Play, Star } from "lucide-react";

export default function GameCard({ game, creatorMode = false }) {
  const detailPath = creatorMode
    ? `/creator/games/${game.game_id}/edit`
    : `/games/${game.game_id}`;

  const playCount = Number(game.play_count || 0);
  const avgRating = Number(game.average_rating || 0);

  return (
    <Link
      to={detailPath}
      className="group flex w-full max-w-[220px] flex-col min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#171725] transition hover:-translate-y-1 hover:border-purple-500/40 focus-visible:outline-2 focus-visible:outline-purple-400"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-purple-900/50 to-indigo-950">
        <GameArtwork
          primary={game.cover_url}
          fallback={game.thumbnail_url}
          alt={game.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />

        {creatorMode ? (
          <span
            className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-md ${
              game.status === "published"
                ? "bg-emerald-500/95 text-white"
                : "bg-amber-500/95 text-black"
            }`}
          >
            {game.status === "published" ? "เผยแพร่แล้ว" : "ฉบับร่าง"}
          </span>
        ) : (
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
            <span className="inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-gray-200 backdrop-blur-sm">
              <Play size={10} className="fill-purple-400 text-purple-400" />
              {playCount.toLocaleString()}
            </span>

            {avgRating > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
                <Star size={10} className="fill-amber-400 text-amber-400" />
                {avgRating.toFixed(1)}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-1 text-sm font-semibold text-white group-hover:text-purple-300">
          {game.title}
        </h3>

        <p className="mt-1 line-clamp-1 text-xs text-gray-400">
          {game.description || "ไม่มีคำแนะนำเรื่องย่อ"}
        </p>

        {!creatorMode && game.creator_username && (
          <div className="mt-2 flex min-w-0 items-center gap-1.5 text-[11px] text-gray-500">
            <UserRound size={12} className="shrink-0" />
            <span className="min-w-0 truncate" title={game.creator_username}>
              {game.creator_username}
            </span>
          </div>
        )}

        <div className="mt-auto pt-2.5 flex items-center gap-1 text-xs font-medium text-purple-400">
          {creatorMode ? "จัดการนิยาย" : "ดูรายละเอียด"}
          <span aria-hidden="true">→</span>
        </div>
      </div>
    </Link>
  );
}