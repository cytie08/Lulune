import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  getDekDTextSizeClass,
  getDekDTextStyle,
  getNodeStageCharacters,
  resolveStageCharacterUrl,
} from "./DekDCanvaEditor";
import { getAssetUrl } from "./AssetPicker";

export default function StoryPreview({
  nodes = [],
  edges = [],
  assets = [],
  characters = [],
  onClose,
}) {
  const startNode = useMemo(
    () => nodes.find((n) => n.data?.nodeType === "start") || nodes[0] || null,
    [nodes]
  );

  const [currentNodeId, setCurrentNodeId] = useState(startNode?.id || null);
  const [history, setHistory] = useState([]);
  const [background, setBackground] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [activeBgmUrl, setActiveBgmUrl] = useState("");
  const [activeBgmVolume, setActiveBgmVolume] = useState(0.5);
  const [pulseKey, setPulseKey] = useState(0);

  const bgmAudioRef = useRef(null);

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [String(n.id), n])),
    [nodes]
  );

  const currentNode = currentNodeId ? nodeMap.get(String(currentNodeId)) : null;
  const data = currentNode?.data || {};
  const nodeType = data.nodeType;

  const resolveNodeBackground = (node) => {
    const d = node?.data || {};
    if (d.backgroundAssetId != null && d.backgroundAssetId !== "") {
      const found = assets.find(
        (a) => Number(a.asset_id ?? a.assetId) === Number(d.backgroundAssetId)
      );
      if (found) return getAssetUrl(found.file_path ?? found.filePath);
    }
    if (d.backgroundUrl) return getAssetUrl(d.backgroundUrl);
    return null;
  };

  const resolveAudioAssetUrl = (assetId, fallbackUrl) => {
    if (assetId != null && assetId !== "") {
      const found = assets.find(
        (a) => Number(a.asset_id ?? a.assetId) === Number(assetId)
      );
      if (found) return getAssetUrl(found.file_path ?? found.filePath);
    }
    if (fallbackUrl) return getAssetUrl(fallbackUrl);
    return "";
  };

  useEffect(() => {
    if (!startNode) return;
    setCurrentNodeId(startNode.id);
    setBackground(resolveNodeBackground(startNode));
    setHistory([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNode?.id]);

  useEffect(() => {
    if (!currentNode) return;
    setPulseKey((prev) => prev + 1);

    if (data.bgmStop) {
      setActiveBgmUrl("");
    } else {
      const nextBgm = resolveAudioAssetUrl(data.bgmAssetId, data.bgmUrl);
      if (nextBgm) {
        setActiveBgmUrl(nextBgm);
      }
      if (typeof data.bgmVolume === "number") {
        setActiveBgmVolume(Math.min(1, Math.max(0, data.bgmVolume / 100)));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentNodeId, currentNode]);

  useEffect(() => {
    if (!activeBgmUrl) {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current = null;
      }
      return;
    }

    if (bgmAudioRef.current && bgmAudioRef.current.dataset.src === activeBgmUrl) {
      bgmAudioRef.current.muted = isMuted;
      bgmAudioRef.current.volume = activeBgmVolume;
      if (!isMuted && bgmAudioRef.current.paused) {
        bgmAudioRef.current.play().catch(() => {});
      }
      return;
    }

    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
    }

    const audio = new Audio(activeBgmUrl);
    audio.dataset.src = activeBgmUrl;
    audio.loop = true;
    audio.volume = activeBgmVolume;
    audio.muted = isMuted;
    audio.play().catch(() => {});
    bgmAudioRef.current = audio;
  }, [activeBgmUrl, activeBgmVolume, isMuted]);

  useEffect(() => {
    return () => {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current = null;
      }
    };
  }, []);

  const goToNode = (nextNode) => {
    if (!nextNode) return;
    const nextBg = resolveNodeBackground(nextNode);
    setHistory((prev) => [...prev, { nodeId: currentNodeId, background }]);
    if (nextBg) setBackground(nextBg);
    setCurrentNodeId(nextNode.id);
  };

  const handleNext = () => {
    if (!currentNode || nodeType === "choice" || nodeType === "ending") return;
    const edge = edges.find(
      (e) =>
        String(e.source) === String(currentNode.id) &&
        String(e.sourceHandle || "default") === "default"
    );
    const nextNode = edge ? nodeMap.get(String(edge.target)) : null;
    if (nextNode) goToNode(nextNode);
  };

  const handleChoice = (optionId) => {
    if (!currentNode) return;
    const edge = edges.find(
      (e) =>
        String(e.source) === String(currentNode.id) &&
        String(e.sourceHandle) === String(optionId)
    );
    const nextNode = edge ? nodeMap.get(String(edge.target)) : null;
    if (nextNode) goToNode(nextNode);
  };

  const handleBack = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBackground(prev.background);
    setCurrentNodeId(prev.nodeId);
  };

  const handleRestart = () => {
    if (!startNode) return;
    setActiveBgmUrl("");
    setActiveBgmVolume(0.5);
    setHistory([]);
    setBackground(resolveNodeBackground(startNode));
    setCurrentNodeId(startNode.id);
  };

  const stageCharacters = useMemo(() => {
    if (nodeType !== "dialogue" && nodeType !== "choice") return [];
    return getNodeStageCharacters(data)
      .map((c) => {
        const img = resolveStageCharacterUrl(c, assets, characters);
        return img ? { ...c, imageUrl: img } : null;
      })
      .filter(Boolean);
  }, [nodeType, data, assets, characters]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#090910]/95 text-white backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#151521] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-purple-600/30 px-2.5 py-1 text-xs font-bold text-purple-200">
            โหมดทดลองเล่น (Preview)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              isMuted
                ? "border-red-500/40 bg-red-500/15 text-red-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
            }`}
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {isMuted ? "ปิดเสียง" : "เปิดเสียง"}
          </button>

          <button
            type="button"
            onClick={handleBack}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-gray-200 hover:bg-white/10 disabled:opacity-40"
          >
            <ArrowLeft size={14} />
            ย้อนกลับ
          </button>

          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-gray-200 hover:bg-white/10"
          >
            <RotateCcw size={14} />
            เริ่มใหม่
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <X size={15} />
            ปิดทดลองเล่น
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <div
          key={`preview-stage-${currentNodeId}-${pulseKey}`}
          className={`relative flex aspect-video max-h-full w-full max-w-5xl flex-col justify-end overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-[#292044] to-[#11111e] shadow-2xl ${
            data.screenShake ? "animate-vn-shake" : ""
          }`}
        >
          {background && (
            <img
              src={background}
              alt="ฉากหลัง"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}

          {stageCharacters.map((charItem, index) => {
            const hasMultiple = stageCharacters.length > 1;
            const isDimmed = hasMultiple && !charItem.isSpeaking;
            const shouldBounce =
              Boolean(data.charBounce) &&
              (charItem.isSpeaking || stageCharacters.length === 1);

            return (
              <img
                key={`${charItem.id || index}-${shouldBounce ? pulseKey : "static"}`}
                src={charItem.imageUrl}
                alt={charItem.name || "ตัวละคร"}
                style={{
                  left: `${charItem.x ?? 50}%`,
                  bottom: `${charItem.y ?? 0}%`,
                  zIndex: 10 + index,
                  transform: `translateX(-50%) scale(${
                    (charItem.scale ?? 100) / 100
                  }) rotate(${charItem.rotate ?? 0}deg) scaleX(${
                    charItem.flip ? -1 : 1
                  })`,
                  transformOrigin: "bottom center",
                }}
                className={`pointer-events-none absolute h-[85%] max-w-[75%] object-contain object-bottom transition-[filter] duration-200 ${
                  isDimmed ? "brightness-75" : "brightness-100"
                } ${shouldBounce ? "animate-vn-bounce" : ""}`}
              />
            );
          })}

          {nodeType === "start" && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/50 p-6">
              <p className="text-sm text-purple-300">จุดเริ่มต้นของตอนนี้</p>
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-2 rounded-xl bg-purple-600 px-7 py-3 font-semibold text-white shadow-lg hover:bg-purple-500"
              >
                เริ่มเรื่อง
                <ArrowRight size={18} />
              </button>
            </div>
          )}

          {nodeType === "dialogue" && (
            <div
              onClick={handleNext}
              className="absolute inset-x-4 bottom-3 z-30 mx-auto max-w-4xl cursor-pointer rounded-xl border border-white/15 bg-[#10101b]/85 px-5 py-3.5 shadow-2xl backdrop-blur-md hover:border-white/30"
            >
              {data.speaker && (
                <p
                  style={{
                    textAlign: data.textAlign || "left",
                    color: data.speakerColor || "#d8b4fe",
                  }}
                  className="mb-1 text-sm font-bold md:text-base"
                >
                  {data.speaker}
                </p>
              )}
              <p
                style={getDekDTextStyle(data)}
                className={`whitespace-pre-wrap leading-relaxed ${getDekDTextSizeClass(
                  data.textSize
                )}`}
              >
                {data.text || ""}
              </p>
              <div className="mt-1.5 flex justify-end">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-300">
                  คลิกเพื่ออ่านต่อ <ArrowRight size={14} />
                </span>
              </div>
            </div>
          )}

          {nodeType === "scene" && (
            <div className="absolute inset-x-0 bottom-6 z-30 flex flex-col items-center gap-3 px-6">
              {data.sceneName?.trim() && (
                <div className="max-w-xl rounded-xl border border-white/15 bg-[#0f0f1a]/90 px-6 py-3 text-center text-sm font-medium text-sky-200 backdrop-blur-md">
                  {data.sceneName}
                </div>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-1.5 rounded-full bg-purple-600 px-6 py-2.5 text-sm font-medium text-white shadow-lg hover:bg-purple-500"
              >
                อ่านต่อ <ArrowRight size={16} />
              </button>
            </div>
          )}

          {nodeType === "choice" && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/55 p-6">
              {data.question && (
                <h2 className="mb-2 max-w-2xl rounded-2xl border border-white/10 bg-[#10101b]/90 px-6 py-3 text-center text-lg font-semibold">
                  {data.question}
                </h2>
              )}
              {(data.options || []).map((opt, idx) => (
                <button
                  key={opt.id || idx}
                  type="button"
                  onClick={() => handleChoice(opt.id)}
                  className="w-full max-w-lg rounded-xl border border-white/20 bg-[#211a38]/95 px-5 py-3 text-center font-medium hover:border-purple-400 hover:bg-purple-700/80"
                >
                  {opt.text || `ตัวเลือกที่ ${idx + 1}`}
                </button>
              ))}
            </div>
          )}

          {nodeType === "ending" && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/65 p-6 text-center">
              <h2 className="text-2xl font-bold text-purple-200 sm:text-3xl">
                {data.endingName || "จบบริบูรณ์"}
              </h2>
              <button
                type="button"
                onClick={handleRestart}
                className="flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-semibold hover:bg-purple-500"
              >
                <RotateCcw size={16} />
                ทดลองเล่นอีกครั้ง
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}