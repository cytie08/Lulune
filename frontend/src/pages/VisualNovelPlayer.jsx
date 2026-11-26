import LoadingState from "../components/ui/LoadingState";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Home,
  Loader2,
  AlertCircle,
  Save,
  FolderOpen,
  Settings,
  History,
  CheckCircle2,
  Volume2,
  VolumeX,
  Share2,
  Copy,
  Check,
  X,
} from "lucide-react";

import { getPublishedGameForPlay } from "../api/player";
import {
  saveGameToSlot,
  loadGameFromSlot,
  saveAutoGame,
  loadAutoGame,
} from "../api/saveSlots";

import SaveLoadModal from "../components/player/SaveLoadModal";
import PlayerSettingsModal from "../components/player/PlayerSettingsModal";
import DialogueHistoryModal from "../components/player/DialogueHistoryModal";

import {
  loadPlayerSettings,
  savePlayerSettings,
} from "../utils/playerSettings";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const PLAYER_TEXT_SIZE_CLASS = {
  sm: "text-xs md:text-sm",
  md: "text-sm md:text-lg",
  lg: "text-base md:text-xl",
  xl: "text-lg md:text-2xl",
};

const getAssetUrl = (path) => {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  const origin = API_BASE.replace(/\/api\/?$/, "");
  return `${origin}/${String(path).replace(/^\/+/, "")}`;
};

const readValue = (...values) =>
  values.find((value) => value !== undefined && value !== null);

const getNodeType = (node) => node?.data?.nodeType || node?.type;

const findStartNode = (nodes = []) =>
  nodes.find((node) => getNodeType(node) === "start");

const getAsset = (assets, assetId) => {
  if (assetId == null || assetId === "") return null;

  return assets.find(
    (asset) => String(asset.asset_id ?? asset.assetId) === String(assetId),
  );
};

const resolveAsset = (assets, assetId) => {
  const asset = getAsset(assets, assetId);
  return getAssetUrl(asset?.file_path ?? asset?.filePath);
};

const getNodeBackground = (node, assets) => {
  const data = node?.data || {};

  const backgroundId = readValue(
    data.backgroundAssetId,
    data.background_asset_id,
    data.backgroundId,
  );

  return resolveAsset(assets, backgroundId) || getAssetUrl(data.backgroundUrl);
};

const getGameFallbackBackground = (gameData) => {
  const game = gameData?.game || {};
  const assets = gameData?.assets || [];

  const artworkPath = readValue(
    game.thumbnail_url,
    game.thumbnailUrl,
    game.cover_url,
    game.coverUrl,
    game.cover_image,
    game.coverImage,
  );

  if (artworkPath) {
    return getAssetUrl(artworkPath);
  }

  const fallbackAsset =
    assets.find((a) => a.asset_type === "thumbnail") ||
    assets.find((a) => a.asset_type === "cover");

  return fallbackAsset
    ? getAssetUrl(fallbackAsset.file_path ?? fallbackAsset.filePath)
    : null;
};

const getChapterStart = (gameData, index) => {
  const chapter = gameData?.chapters?.[index];
  if (!chapter) return null;

  const startNode = findStartNode(chapter.nodes || []);
  if (!startNode) return null;

  const nodeBg = getNodeBackground(startNode, gameData.assets || []);
  const fallbackBg = getGameFallbackBackground(gameData);

  return {
    chapterIndex: index,
    currentNodeId: String(startNode.id),
    background: nodeBg || fallbackBg,
    history: [],
  };
};

const resolveCharacter = (characters, characterId, expressionId) => {
  if (characterId == null || characterId === "") {
    return null;
  }

  const character = characters.find(
    (item) =>
      String(item.character_id ?? item.characterId) === String(characterId),
  );

  if (!character) return null;

  const expressions = character.expressions || [];

  const expression =
    expressions.find(
      (item) =>
        String(item.expression_id ?? item.expressionId) ===
        String(expressionId),
    ) ||
    expressions.find((item) => Boolean(item.is_default ?? item.isDefault)) ||
    expressions[0];

  if (!expression) return null;

  return getAssetUrl(expression.file_path ?? expression.filePath);
};

const restoreSave = (result) => {
  const savedGameData = result?.gameData;
  const save = result?.save;

  if (!Array.isArray(savedGameData?.chapters) || !save?.saveData) {
    throw new Error("ไฟล์บันทึกไม่ถูกต้อง");
  }

  const chapterIndex = savedGameData.chapters.findIndex(
    (chapter) => Number(chapter.chapterId) === Number(save.saveData.chapterId),
  );

  if (chapterIndex === -1) {
    throw new Error("ไม่พบตอนที่บันทึกไว้");
  }

  const chapter = savedGameData.chapters[chapterIndex];

  const nodeExists = chapter.nodes?.some(
    (node) => String(node.id) === String(save.currentNodeId),
  );

  if (!nodeExists) {
    throw new Error("ไม่พบจุดเนื้อเรื่องที่บันทึกไว้");
  }

  return {
    gameData: savedGameData,
    progress: {
      chapterIndex,
      currentNodeId: String(save.currentNodeId),
      background:
        save.saveData.background ?? getGameFallbackBackground(savedGameData),
      history: Array.isArray(save.saveData.history)
        ? save.saveData.history
        : [],
    },
    save,
  };
};

const buildSavePayload = (gameData, progress) => {
  const chapter = gameData?.chapters?.[progress?.chapterIndex];
  const versionId = gameData?.version?.versionId;

  if (!chapter || !versionId || !progress?.currentNodeId) {
    throw new Error("ยังไม่พร้อมสำหรับบันทึก");
  }

  return {
    versionId,
    currentNodeId: String(progress.currentNodeId),
    saveData: {
      schemaVersion: 1,
      chapterId: chapter.chapterId,
      background: progress.background,
      history: progress.history || [],
    },
  };
};

function upsertMetaTag(attrName, attrValue, content) {
  if (!content) return;
  let tag = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

export default function VisualNovelPlayer() {
  const { gameId } = useParams();
  const [searchParams] = useSearchParams();
  const requestedSlot = searchParams.get("slot");
  const requestedContinue = searchParams.get("continue");

  const [gameData, setGameData] = useState(null);
  const [progress, setProgress] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [modalMode, setModalMode] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const [playerSettings, setPlayerSettings] = useState(loadPlayerSettings);

  const [isMuted, setIsMuted] = useState(false);
  const [activeBgmUrl, setActiveBgmUrl] = useState("");
  const [nodeBgmScale, setNodeBgmScale] = useState(0.5);
  const bgmAudioRef = useRef(null);

  const effectiveBgmVolume = Math.max(
    0,
    Math.min(
      1,
      ((playerSettings.masterVolume ?? 80) / 100) *
        ((playerSettings.bgmVolume ?? 70) / 100) *
        nodeBgmScale,
    ),
  );

  const handleSettingsChange = (newSettings) => {
    const savedSettings = savePlayerSettings(newSettings);
    setPlayerSettings(savedSettings);
  };

  const [typewriter, setTypewriter] = useState({
    key: "",
    count: 0,
  });

  const [autoSaveStatus, setAutoSaveStatus] = useState("");
  const [autoSaveRequest, setAutoSaveRequest] = useState(null);
  const [autoLoading, setAutoLoading] = useState(false);

  const saveGeneration = useRef(0);
  const saveQueue = useRef(Promise.resolve());
  const latestProgress = useRef(null);

  latestProgress.current = progress;

  const cancelPendingAutoSave = () => {
    saveGeneration.current += 1;
    setAutoSaveRequest(null);
    setAutoSaveStatus("");
  };

  useEffect(() => {
    let active = true;

    const loadInitialGame = async () => {
      try {
        setLoading(true);
        setError("");
        setNotice("");
        setGameData(null);
        setProgress(null);
        setModalMode(null);
        setHistoryOpen(false);
        setSettingsOpen(false);
        setAutoSaveRequest(null);
        setAutoSaveStatus("");
        setActiveBgmUrl("");
        setNodeBgmScale(0.5);

        saveGeneration.current += 1;

        const slotNumber = /^[1-3]$/.test(requestedSlot || "")
          ? Number(requestedSlot)
          : null;

        if (requestedContinue === "auto") {
          try {
            const result = await loadAutoGame(gameId);
            if (!active) return;

            const restored = restoreSave(result);
            setGameData(restored.gameData);
            setProgress(restored.progress);
            setNotice("เล่นต่อจากบันทึกอัตโนมัติ");
            setAutoSaveStatus("โหลดบันทึกอัตโนมัติแล้ว");
          } catch (err) {
            if (!active) return;

            if (err.response?.status !== 404) {
              throw err;
            }

            const result = await getPublishedGameForPlay(gameId);
            if (!active) return;

            setGameData(result);
            setProgress(getChapterStart(result, 0));
            setNotice("ไม่พบบันทึกอัตโนมัติ เริ่มต้นเล่นใหม่");
          }
        } else if (slotNumber) {
          const result = await loadGameFromSlot(gameId, slotNumber);
          if (!active) return;

          const restored = restoreSave(result);
          setGameData(restored.gameData);
          setProgress(restored.progress);
          setNotice(`โหลดข้อมูลจากช่องบันทึกที่ ${slotNumber}`);
        } else {
          const result = await getPublishedGameForPlay(gameId);
          if (!active) return;

          setGameData(result);
          setProgress(getChapterStart(result, 0));
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "ไม่สามารถโหลดเรื่องนี้ได้",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadInitialGame();

    return () => {
      active = false;
      saveGeneration.current += 1;
    };
  }, [gameId, requestedSlot, requestedContinue]);

  const chapters = gameData?.chapters || [];
  const assets = useMemo(() => gameData?.assets || [], [gameData]);
  const characters = useMemo(() => gameData?.characters || [], [gameData]);

  const chapterIndex = progress?.chapterIndex ?? 0;
  const currentNodeId = progress?.currentNodeId;
  const background = progress?.background ?? null;
  const history = progress?.history || [];

  const chapter = chapters[chapterIndex];
  const nodes = useMemo(() => chapter?.nodes || [], [chapter]);
  const edges = useMemo(() => chapter?.edges || [], [chapter]);

  const coverImageUrl = useMemo(
    () => getGameFallbackBackground(gameData),
    [gameData],
  );

  const shareUrl = useMemo(() => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const apiOrigin = API_BASE.replace(/\/api\/?$/, "");
    return `${apiOrigin}/api/share/games/${gameId}?redirect=${encodeURIComponent(
      `${origin}/play/${gameId}`,
    )}`;
  }, [gameId]);

  useEffect(() => {
    if (!gameData?.game) return;
    const titleText = `${gameData.game.title || "นิยายภาพ"}${
      chapter?.title ? ` — ${chapter.title}` : ""
    }`;
    const descText =
      gameData.game.description ||
      "เข้ามาอ่านและเลือกเส้นทางของเรื่องราวด้วยตัวคุณเอง!";

    document.title = titleText;
    upsertMetaTag("property", "og:title", titleText);
    upsertMetaTag("property", "og:description", descText);
    upsertMetaTag("property", "og:type", "website");
    upsertMetaTag("property", "og:url", window.location.href);
    if (coverImageUrl) {
      upsertMetaTag("property", "og:image", coverImageUrl);
      upsertMetaTag("name", "twitter:image", coverImageUrl);
    }
    upsertMetaTag("name", "twitter:card", "summary_large_image");
    upsertMetaTag("name", "twitter:title", titleText);
    upsertMetaTag("name", "twitter:description", descText);
  }, [gameData, chapter, coverImageUrl]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      setNotice("คัดลอกลิงก์ไม่สำเร็จ กรุณากดคัดลอกจากช่องข้อความ");
    }
  };

  const nodeMap = useMemo(
    () => new Map(nodes.map((node) => [String(node.id), node])),
    [nodes],
  );

  const currentNode = currentNodeId ? nodeMap.get(String(currentNodeId)) : null;
  const nodeType = getNodeType(currentNode);
  const data = currentNode?.data || {};

  useEffect(() => {
    if (!currentNode) return;

    if (data.bgmStop) {
      setActiveBgmUrl("");
    } else {
      const nextBgm =
        resolveAsset(assets, data.bgmAssetId) || getAssetUrl(data.bgmUrl);
      if (nextBgm) {
        setActiveBgmUrl(nextBgm);
      }
      if (typeof data.bgmVolume === "number") {
        setNodeBgmScale(Math.min(1, Math.max(0, data.bgmVolume / 100)));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentNode, chapterIndex, data, assets]);

  useEffect(() => {
    if (!activeBgmUrl) {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current = null;
      }
      return;
    }

    if (bgmAudioRef.current && bgmAudioRef.current.dataset.src === activeBgmUrl) {
      bgmAudioRef.current.volume = effectiveBgmVolume;
      bgmAudioRef.current.muted = isMuted;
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
    audio.volume = effectiveBgmVolume;
    audio.muted = isMuted;
    audio.play().catch(() => {});
    bgmAudioRef.current = audio;
  }, [activeBgmUrl, effectiveBgmVolume, isMuted]);

  useEffect(() => {
    return () => {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current = null;
      }
    };
  }, []);

  const getNextNode = (sourceId, sourceHandle = "default") => {
    const edge = edges.find(
      (item) =>
        String(item.source) === String(sourceId) &&
        String(item.sourceHandle || "default") === String(sourceHandle),
    );

    return edge ? nodeMap.get(String(edge.target)) : null;
  };

  const requestAutoSave = (nextProgress) => {
    setAutoSaveRequest({
      generation: saveGeneration.current,
      chapterIndex: nextProgress.chapterIndex,
      nodeId: String(nextProgress.currentNodeId),
      progress: nextProgress,
    });
  };

  const enterNode = (node, shouldAutoSave = false) => {
    if (!node || !progress) return;

    const nextBackground = getNodeBackground(node, assets);

    const nextProgress = {
      ...progress,
      currentNodeId: String(node.id),
      background: nextBackground || progress.background,
      history: [
        ...progress.history,
        {
          nodeId: progress.currentNodeId,
          background: progress.background,
        },
      ],
    };

    setProgress(nextProgress);
    setNotice("");

    if (shouldAutoSave) {
      requestAutoSave(nextProgress);
    }
  };

  const startChapter = (index, shouldAutoSave = false) => {
    const nextProgress = getChapterStart(gameData, index);

    if (!nextProgress) {
      setNotice("ไม่พบจุดเริ่มต้นของตอนนี้");
      return;
    }

    cancelPendingAutoSave();
    setActiveBgmUrl("");
    setNodeBgmScale(0.5);
    setProgress(nextProgress);
    setNotice("");

    if (shouldAutoSave) {
      requestAutoSave(nextProgress);
    }
  };

  const handleNext = () => {
    if (!currentNode || nodeType === "choice" || nodeType === "ending") {
      return;
    }

    if (nodeType === "dialogue" && visibleCharacters < text.length) {
      setTypewriter({
        key: `${chapterIndex}:${currentNodeId}`,
        count: text.length,
      });
      return;
    }

    const nextNode = getNextNode(currentNode.id);

    if (nextNode) {
      enterNode(nextNode);
    }
  };

  const handleChoice = (option) => {
    if (!currentNode) return;

    const handleId = readValue(option.id, option.optionId, option.option_id);
    if (handleId == null) return;

    const nextNode = getNextNode(currentNode.id, handleId);

    if (nextNode) {
      enterNode(nextNode, true);
    }
  };

  const handleBack = () => {
    if (!progress || history.length === 0) {
      return;
    }

    cancelPendingAutoSave();

    const previousEntry = history[history.length - 1];

    setProgress({
      ...progress,
      currentNodeId: previousEntry.nodeId,
      background: previousEntry.background,
      history: history.slice(0, -1),
    });

    setNotice("");
  };

  const handleRestart = () => {
    startChapter(0);
  };

  const handleSave = async (slotNumber) => {
    const payload = buildSavePayload(gameData, progress);
    await saveGameToSlot(gameId, slotNumber, payload);
    setNotice(`บันทึกลงช่องที่ ${slotNumber} เรียบร้อยแล้ว`);
  };

  const handleLoad = async (slotNumber) => {
    cancelPendingAutoSave();
    const result = await loadGameFromSlot(gameId, slotNumber);
    const restored = restoreSave(result);

    setGameData(restored.gameData);
    setProgress(restored.progress);
    setNotice(
      `โหลดช่องที่ ${slotNumber} — เวอร์ชัน ${restored.save.versionNumber}`,
    );
  };

  const handleAutoLoad = async () => {
    if (autoLoading) return;

    cancelPendingAutoSave();
    setAutoLoading(true);
    setAutoSaveStatus("กำลังโหลด...");

    try {
      await saveQueue.current;
      const result = await loadAutoGame(gameId);
      const restored = restoreSave(result);

      setGameData(restored.gameData);
      setProgress(restored.progress);

      setModalMode(null);
      setSettingsOpen(false);
      setHistoryOpen(false);

      setNotice("เล่นต่อจากบันทึกอัตโนมัติ");
      setAutoSaveStatus("โหลดบันทึกอัตโนมัติแล้ว");
    } catch (err) {
      setAutoSaveStatus("");
      setNotice(
        err.response?.status === 404
          ? "ยังไม่มีข้อมูลบันทึกอัตโนมัติ"
          : err.response?.data?.message ||
              err.message ||
              "ไม่สามารถโหลดบันทึกอัตโนมัติได้",
      );
    } finally {
      setAutoLoading(false);
    }
  };

  useEffect(() => {
    if (!autoSaveRequest || !gameData || loading || autoLoading) {
      return;
    }

    const request = autoSaveRequest;
    if (request.generation !== saveGeneration.current) {
      return;
    }

    const current = latestProgress.current;
    if (
      !current ||
      current.chapterIndex !== request.chapterIndex ||
      String(current.currentNodeId) !== request.nodeId
    ) {
      return;
    }

    let active = true;

    const timer = setTimeout(() => {
      if (!active || request.generation !== saveGeneration.current) {
        return;
      }

      let payload;
      try {
        payload = buildSavePayload(gameData, request.progress);
      } catch (err) {
        setAutoSaveStatus("บันทึกอัตโนมัติล้มเหลว");
        console.error("Auto Save payload error:", err);
        return;
      }

      setAutoSaveStatus("กำลังบันทึก...");

      const operation = saveQueue.current
        .catch(() => {})
        .then(async () => {
          if (!active || request.generation !== saveGeneration.current) {
            return;
          }

          await saveAutoGame(gameId, payload);

          if (active && request.generation === saveGeneration.current) {
            setAutoSaveStatus("บันทึกอัตโนมัติแล้ว");
          }
        });

      saveQueue.current = operation.catch((err) => {
        console.error("Auto Save error:", err);
        if (active && request.generation === saveGeneration.current) {
          setAutoSaveStatus("บันทึกอัตโนมัติล้มเหลว");
        }
      });
    }, 700);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [autoSaveRequest, gameData, gameId, loading, autoLoading]);

  const options = Array.isArray(data.options) ? data.options : [];
  const speakerId = readValue(data.characterId, data.character_id);
  const expressionId = readValue(data.expressionId, data.expression_id);

  const character = characters.find(
    (item) =>
      String(item.character_id ?? item.characterId) === String(speakerId),
  );

  const speakerName = readValue(
    data.speaker,
    data.characterName,
    character?.character_name,
    character?.characterName,
  );

  const stageCharacters = useMemo(() => {
    if (nodeType !== "dialogue" && nodeType !== "choice") return [];

    if (Array.isArray(data.stageCharacters)) {
      return data.stageCharacters
        .map((c) => {
          const img =
            resolveAsset(assets, c.characterAssetId) ||
            getAssetUrl(c.characterUrl) ||
            resolveCharacter(characters, c.characterId, c.expressionId);
          return img ? { ...c, imageUrl: img } : null;
        })
        .filter(Boolean);
    }

    const directCharAssetUrl =
      resolveAsset(
        assets,
        readValue(data.characterAssetId, data.character_asset_id),
      ) || getAssetUrl(data.characterUrl);

    const singleImg =
      directCharAssetUrl ||
      resolveCharacter(characters, speakerId, expressionId);

    if (!singleImg) return [];

    return [
      {
        id: "single-char",
        name: speakerName || "ตัวละคร",
        imageUrl: singleImg,
        x: data.charX ?? 50,
        y: data.charY ?? 0,
        scale: data.charScale ?? 100,
        rotate: data.charRotate ?? 0,
        flip: Boolean(data.charFlip),
        isSpeaking: true,
      },
    ];
  }, [nodeType, data, assets, characters, speakerId, expressionId, speakerName]);

  const dialogueEntries = useMemo(() => {
    if (!chapter) return [];

    const visitedIds = [
      ...history.map((entry) => entry.nodeId),
      ...(currentNodeId != null ? [currentNodeId] : []),
    ];

    return visitedIds.flatMap((nodeId) => {
      const node = nodeMap.get(String(nodeId));
      if (getNodeType(node) !== "dialogue") {
        return [];
      }

      const nodeData = node.data || {};
      const content = readValue(
        nodeData.text,
        nodeData.dialogue,
        nodeData.content,
        "",
      );

      if (!String(content).trim()) return [];

      const characterId = readValue(
        nodeData.characterId,
        nodeData.character_id,
      );

      const actor = characters.find(
        (item) =>
          String(item.character_id ?? item.characterId) === String(characterId),
      );

      const speaker = readValue(
        nodeData.speaker,
        nodeData.characterName,
        actor?.character_name,
        actor?.characterName,
        "ผู้บรรยาย",
      );

      return [
        {
          nodeId: String(nodeId),
          speaker: String(speaker),
          text: String(content),
        },
      ];
    });
  }, [chapter, history, currentNodeId, nodeMap, characters]);

  const dialogueText = readValue(data.text, data.dialogue, data.content, "");
  const text = String(dialogueText);
  const dialogueKey = `${chapterIndex}:${currentNodeId}`;

  const typewriterDelay =
    playerSettings.textSpeed === 0
      ? 0
      : Math.max(5, Math.round(100 - playerSettings.textSpeed * 0.9));

  const visibleCharacters =
    typewriter.key === dialogueKey ? typewriter.count : 0;

  useEffect(() => {
    if (nodeType !== "dialogue") return;

    if (typewriterDelay === 0 || text.length === 0) {
      setTypewriter({
        key: dialogueKey,
        count: text.length,
      });
      return;
    }

    setTypewriter({
      key: dialogueKey,
      count: 0,
    });

    let count = 0;

    const timer = setInterval(() => {
      count += 1;

      setTypewriter((previous) => {
        if (previous.key === dialogueKey && previous.count >= text.length) {
          clearInterval(timer);
          return previous;
        }

        return {
          key: dialogueKey,
          count,
        };
      });

      if (count >= text.length) {
        clearInterval(timer);
      }
    }, typewriterDelay);

    return () => clearInterval(timer);
  }, [dialogueKey, nodeType, text, typewriterDelay]);

  useEffect(() => {
    if (
      !playerSettings.autoPlay ||
      settingsOpen ||
      historyOpen ||
      shareOpen ||
      modalMode !== null ||
      loading ||
      autoLoading ||
      nodeType !== "dialogue" ||
      visibleCharacters < text.length ||
      !currentNodeId
    ) {
      return;
    }

    const edge = edges.find(
      (item) =>
        String(item.source) === String(currentNodeId) &&
        String(item.sourceHandle || "default") === "default",
    );

    const nextNode = edge ? nodeMap.get(String(edge.target)) : null;
    if (!nextNode) return;

    const timer = setTimeout(() => {
      setProgress((previous) => {
        if (
          !previous ||
          String(previous.currentNodeId) !== String(currentNodeId)
        ) {
          return previous;
        }

        const nextBackground = getNodeBackground(nextNode, assets);

        return {
          ...previous,
          currentNodeId: String(nextNode.id),
          background: nextBackground || previous.background,
          history: [
            ...previous.history,
            {
              nodeId: previous.currentNodeId,
              background: previous.background,
            },
          ],
        };
      });

      setNotice("");
    }, playerSettings.autoPlayDelay);

    return () => clearTimeout(timer);
  }, [
    playerSettings.autoPlay,
    playerSettings.autoPlayDelay,
    settingsOpen,
    historyOpen,
    shareOpen,
    modalMode,
    loading,
    autoLoading,
    nodeType,
    currentNodeId,
    visibleCharacters,
    text,
    edges,
    nodeMap,
    assets,
  ]);

  if (loading) {
    return <LoadingState message="กำลังโหลดเรื่อง..." fullPage />;
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0d0d17] text-white">
        <AlertCircle className="text-red-400" size={36} />
        <p className="text-red-300">{error}</p>
        <Link to="/games" className="text-purple-400 hover:underline">
          กลับไปหน้ารวมเรื่อง
        </Link>
      </div>
    );
  }

  if (!chapter || !currentNode) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0d0d17] text-white">
        <p>ไม่พบจุดเริ่มต้นของเรื่อง</p>
        <Link to="/games" className="text-purple-400 hover:underline">
          กลับไปหน้ารวมเรื่อง
        </Link>
      </div>
    );
  }

  const isEnding = nodeType === "ending";

  const dialogueTextStyle = {
    color: data.textColor || "#f3f4f6",
    fontWeight: data.textBold ? "700" : "400",
    fontStyle: data.textItalic ? "italic" : "normal",
    textDecoration:
      [
        data.textUnderline ? "underline" : "",
        data.textStrike ? "line-through" : "",
      ]
        .filter(Boolean)
        .join(" ") || "none",
    textAlign: data.textAlign || "left",
  };

  const dialogueSizeClass =
    PLAYER_TEXT_SIZE_CLASS[data.textSize] || "text-sm md:text-lg";

  const choicePrompt = data.question ?? data.text;

  return (
    <main className="flex min-h-[calc(100dvh-73px)] flex-col bg-[#090910] text-white lg:h-[calc(100dvh-73px)] lg:overflow-hidden">
      <header className="shrink-0 border-b border-white/10 bg-[#151521] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <Link
              to={`/games/${gameId}`}
              className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-gray-200 transition hover:bg-white/10 hover:text-white sm:text-sm"
            >
              <ArrowLeft size={16} />
              ออกจากการเล่น
            </Link>

            <div className="min-w-0 text-right lg:hidden">
              <h1 className="truncate text-sm font-semibold">
                {gameData.game?.title || "นิยายภาพ"}
              </h1>
              <p className="truncate text-xs text-gray-400">{chapter.title}</p>
            </div>
          </div>

          <div className="hidden min-w-0 flex-1 px-4 text-center lg:block">
            <h1 className="truncate text-sm font-semibold">
              {gameData.game?.title || "นิยายภาพ"}
            </h1>
            <p className="truncate text-xs text-gray-400">{chapter.title}</p>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              title="แชร์ลิงก์นิยายพร้อมรูปปก"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 sm:text-sm"
            >
              <Share2 size={15} />
              แชร์
            </button>

            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
              className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition sm:text-sm ${
                isMuted
                  ? "border-red-500/40 bg-red-500/15 text-red-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {isMuted ? "ปิดเสียง" : "เปิดเสียง"}
            </button>

            <button
              type="button"
              onClick={() => setModalMode("save")}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white/5 px-3 text-xs font-medium text-purple-300 transition hover:bg-white/10 hover:text-purple-200 sm:text-sm"
            >
              <Save size={15} />
              บันทึก
            </button>

            <button
              type="button"
              onClick={() => setModalMode("load")}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white/5 px-3 text-xs font-medium text-purple-300 transition hover:bg-white/10 hover:text-purple-200 sm:text-sm"
            >
              <FolderOpen size={15} />
              โหลด
            </button>

            <button
              type="button"
              onClick={handleAutoLoad}
              disabled={autoLoading}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white/5 px-3 text-xs font-medium text-emerald-300 transition hover:bg-white/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {autoLoading ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <FolderOpen size={15} />
              )}
              โหลดอัตโนมัติ
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white/5 px-3 text-xs font-medium text-purple-300 transition hover:bg-white/10 hover:text-purple-200 sm:text-sm"
            >
              <History size={15} />
              ประวัติ
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-black/40 px-3 text-xs font-medium text-white transition hover:bg-black/60 sm:text-sm"
            >
              <Settings size={15} />
              ตั้งค่า
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white/5 px-3 text-xs font-medium text-gray-300 transition hover:bg-white/10 hover:text-white sm:text-sm"
            >
              <RotateCcw size={15} />
              เริ่มใหม่
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-24 z-40 -translate-x-1/2 rounded-full border border-purple-500/30 bg-[#171725]/95 px-5 py-2 text-xs font-medium text-purple-200 shadow-xl backdrop-blur-md sm:text-sm"
        >
          {notice}
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 items-center justify-center px-3 py-2.5 sm:px-5 sm:py-3">
        <div
          key={`player-stage-${chapterIndex}-${currentNodeId}`}
          className={`relative flex h-full max-h-full min-h-[460px] w-full flex-col justify-end overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b from-[#292044] to-[#11111e] shadow-2xl sm:aspect-video sm:h-auto sm:max-h-full sm:min-h-0 ${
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
                key={`${charItem.id || index}-${
                  shouldBounce ? `${chapterIndex}-${currentNodeId}` : "static"
                }`}
                src={charItem.imageUrl}
                alt={charItem.name || speakerName || "ตัวละคร"}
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
                className={`pointer-events-none absolute h-[75%] max-w-[90%] object-contain object-bottom transition-[filter] duration-200 sm:h-[85%] sm:max-w-[70%] ${
                  isDimmed ? "brightness-75" : "brightness-100"
                } ${shouldBounce ? "animate-vn-bounce" : ""}`}
              />
            );
          })}

          {nodeType === "dialogue" && (
            <div
              onClick={handleNext}
              className="absolute inset-x-2.5 bottom-2 z-30 mx-auto max-h-[240px] max-w-4xl cursor-pointer select-none overflow-y-auto rounded-xl border border-white/15 bg-[#10101b]/80 px-4 py-2.5 shadow-2xl backdrop-blur-md transition hover:border-white/25 sm:inset-x-5 sm:bottom-2.5 sm:max-h-[45%] md:px-5 md:py-3"
            >
              {speakerName && (
                <p
                  style={{
                    textAlign: data.textAlign || "left",
                    color: data.speakerColor || "#d8b4fe",
                  }}
                  className="mb-1 text-sm font-bold tracking-wide md:text-base"
                >
                  {speakerName}
                </p>
              )}

              <p
                style={dialogueTextStyle}
                className={`whitespace-pre-wrap break-words leading-relaxed ${dialogueSizeClass}`}
              >
                {text.slice(0, visibleCharacters)}
              </p>

              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNext();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium text-purple-300 transition hover:bg-white/10 hover:text-purple-200 md:text-sm"
                >
                  อ่านต่อ
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {nodeType === "choice" && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-start gap-3 overflow-y-auto bg-black/55 p-4 py-6 sm:justify-center sm:p-6">
              {choicePrompt && (
                <h2 className="mb-3 max-w-2xl break-words rounded-2xl border border-white/10 bg-[#10101b]/90 px-6 py-3 text-center text-lg font-semibold shadow-lg backdrop-blur-md sm:text-xl">
                  {choicePrompt}
                </h2>
              )}

              {options.map((option, index) => (
                <button
                  type="button"
                  key={option.id || index}
                  onClick={() => handleChoice(option)}
                  className="min-h-11 w-full max-w-lg shrink-0 break-words rounded-xl border border-white/20 bg-[#211a38]/95 px-4 py-3 text-center font-medium shadow-md backdrop-blur-md transition hover:border-purple-400 hover:bg-purple-700/80 sm:px-5"
                >
                  {option.text || option.label || `ตัวเลือกที่ ${index + 1}`}
                </button>
              ))}
            </div>
          )}

          {isEnding && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-start gap-5 overflow-y-auto bg-black/65 p-4 py-8 text-center sm:justify-center sm:p-6">
              <h2 className="max-w-full break-words text-2xl font-bold text-purple-200 sm:text-3xl">
                {data.endingName || data.title || "จบบริบูรณ์"}
              </h2>

              {data.text && (
                <p className="max-w-xl whitespace-pre-wrap break-words text-gray-200">
                  {data.text}
                </p>
              )}

              {chapterIndex < chapters.length - 1 ? (
                <button
                  type="button"
                  onClick={() => startChapter(chapterIndex + 1, true)}
                  className="flex items-center gap-2 rounded-lg bg-purple-600 px-6 py-3 hover:bg-purple-500"
                >
                  ตอนถัดไป
                  <ArrowRight size={18} />
                </button>
              ) : (
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-3 hover:bg-purple-500"
                  >
                    <RotateCcw size={18} />
                    เล่นอีกครั้ง
                  </button>

                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="flex items-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/20 px-5 py-3 text-sky-200 hover:bg-sky-500/30"
                  >
                    <Share2 size={18} />
                    แชร์เรื่องนี้
                  </button>

                  <Link
                    to="/games"
                    className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-5 py-3 hover:bg-white/20"
                  >
                    <Home size={18} />
                    หน้ารวมนิยาย
                  </Link>
                </div>
              )}
            </div>
          )}

          {nodeType === "start" && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-end gap-4 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-6 sm:p-10">
              <div className="max-w-2xl text-center">
                <p className="text-xs font-medium tracking-wider text-purple-300 uppercase">
                  {chapter.title}
                </p>
                <h2 className="mt-1 break-words text-2xl font-bold text-white drop-shadow-md sm:text-3xl">
                  {gameData.game?.title || "นิยายภาพ"}
                </h2>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-2 rounded-xl bg-purple-600 px-7 py-3 font-semibold shadow-lg shadow-purple-600/30 transition hover:scale-105 hover:bg-purple-500"
              >
                เริ่มเรื่อง
                <ArrowRight size={18} />
              </button>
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
                className="flex items-center gap-1.5 rounded-full border border-white/20 bg-purple-600/90 px-6 py-2.5 text-sm font-medium text-white shadow-lg hover:bg-purple-500"
              >
                อ่านต่อ
                <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-1 sm:px-5">
        <button
          type="button"
          onClick={handleBack}
          disabled={history.length === 0}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1 text-sm text-gray-400 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft size={16} />
          ย้อนกลับ
        </button>

        {autoSaveStatus && (
          <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-emerald-300">
            <CheckCircle2 size={14} />
            {autoSaveStatus}
          </span>
        )}
      </div>

      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="presentation"
          onClick={() => setShareOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#171725] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Share2 size={20} className="text-sky-400" />
                <h2 className="text-lg font-bold">แชร์นิยายเรื่องนี้</h2>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mt-1 text-xs text-gray-400">
              ตัวอย่างการ์ดรูปปกที่จะแสดงเมื่อส่งลิงก์ใน LINE / Facebook / X
            </p>

            <div className="mt-3 overflow-hidden rounded-xl border border-white/15 bg-[#0f0f1a]">
              {coverImageUrl ? (
                <img
                  src={coverImageUrl}
                  alt={gameData.game?.title}
                  className="aspect-video w-full object-cover"
                />
              ) : (
                <div className="flex aspect-video w-full items-center justify-center bg-gradient-to-br from-purple-900/40 to-sky-900/40 text-xs text-gray-400">
                  ไม่มีรูปปก
                </div>
              )}
              <div className="p-3">
                <p className="truncate text-sm font-bold text-white">
                  {gameData.game?.title || "นิยายภาพ"}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-gray-400">
                  {gameData.game?.description ||
                    "เข้ามาอ่านและเลือกเส้นทางของเรื่องราวด้วยตัวคุณเอง!"}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0d0d17] px-3 py-2 text-xs text-gray-200 outline-none"
              />
              <button
                type="button"
                onClick={handleCopyShareLink}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  copiedShareLink
                    ? "bg-emerald-600 text-white"
                    : "bg-sky-600 text-white hover:bg-sky-500"
                }`}
              >
                {copiedShareLink ? (
                  <>
                    <Check size={15} />
                    คัดลอกแล้ว!
                  </>
                ) : (
                  <>
                    <Copy size={15} />
                    คัดลอกลิงก์
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalMode && (
        <SaveLoadModal
          open={Boolean(modalMode)}
          mode={modalMode}
          gameId={gameId}
          onClose={() => setModalMode(null)}
          onSave={handleSave}
          onLoad={handleLoad}
        />
      )}

      {settingsOpen && (
        <PlayerSettingsModal
          open={settingsOpen}
          settings={playerSettings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {historyOpen && (
        <DialogueHistoryModal
          open={historyOpen}
          entries={dialogueEntries}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </main>
  );
}