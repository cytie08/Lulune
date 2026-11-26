import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Image as ImageIcon,
  GitBranch,
  Flag,
  Plus,
  Trash2,
  UserRound,
  Move,
  Maximize2,
  Upload,
  Sparkles,
  ChevronUp,
  ChevronDown,
  Loader2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  Type,
  FlipHorizontal,
  Layers,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  FolderOpen,
  ArrowLeft,
  CornerDownRight,
  Repeat,
  Home,
  Mic,
  BringToFront,
  Pencil,
  Check,
  RotateCw,
  RotateCcw,
  Eye,
  EyeOff,
  Pipette,
  Music,
  Volume2,
  VolumeX,
  Play,
  Square,
  Zap,
} from 'lucide-react';
import { getAssetUrl } from './AssetPicker';
import { randomUUID } from './uuid';
import { uploadAsset, deleteAsset } from '../../api/assets';

const DEFAULT_PRESET_COLORS = [
  '#ffffff',
  '#f3f4f6',
  '#d8b4fe',
  '#f472b6',
  '#38bdf8',
  '#facc15',
  '#34d399',
  '#fb7185',
];

const RECENT_COLORS_STORAGE_KEY = 'dekd_vn_recent_colors_v1';

function loadRecentColors() {
  try {
    const raw = localStorage.getItem(RECENT_COLORS_STORAGE_KEY);
    if (!raw) return ['#d8b4fe', '#f472b6', '#38bdf8', '#facc15'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return ['#d8b4fe', '#f472b6', '#38bdf8', '#facc15'];
  }
}

function saveRecentColorToStorage(hexColor, currentList) {
  const normalized = String(hexColor || '').trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/i.test(normalized)) return currentList;

  const next = [
    normalized,
    ...currentList.filter((c) => c.toLowerCase() !== normalized),
  ].slice(0, 8);

  try {
    localStorage.setItem(RECENT_COLORS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

const TEXT_SIZES = [
  { label: 'เล็ก (กระซิบ)', value: 'sm', previewClass: 'text-xs sm:text-xs' },
  { label: 'ปกติ', value: 'md', previewClass: 'text-xs sm:text-sm' },
  { label: 'ใหญ่ (เน้นเสียง)', value: 'lg', previewClass: 'text-sm sm:text-base' },
  { label: 'ใหญ่มาก (ตะโกน!)', value: 'xl', previewClass: 'text-base sm:text-lg' },
];

export function getNodeStageCharacters(data = {}) {
  if (Array.isArray(data.stageCharacters)) {
    return data.stageCharacters;
  }
  if (
    data.characterAssetId ||
    data.characterUrl ||
    data.characterId
  ) {
    return [
      {
        id: 'legacy-char-1',
        name: data.speaker || 'ตัวละคร',
        characterAssetId: data.characterAssetId ?? null,
        characterUrl: data.characterUrl ?? '',
        characterId: data.characterId ?? null,
        expressionId: data.expressionId ?? null,
        x: data.charX ?? 50,
        y: data.charY ?? 0,
        scale: data.charScale ?? 100,
        rotate: data.charRotate ?? 0,
        flip: Boolean(data.charFlip),
        isSpeaking: true,
      },
    ];
  }
  return [];
}

export function resolveStageCharacterUrl(charItem, assets = [], characters = []) {
  if (!charItem) return null;

  if (charItem.characterAssetId != null && charItem.characterAssetId !== '') {
    const foundAsset = assets.find(
      (a) => Number(a.asset_id ?? a.assetId) === Number(charItem.characterAssetId)
    );
    if (foundAsset) return getAssetUrl(foundAsset.file_path ?? foundAsset.filePath);
  }

  if (charItem.characterUrl) {
    return getAssetUrl(charItem.characterUrl);
  }

  if (charItem.characterId != null && charItem.characterId !== '') {
    const selectedCharacter = characters.find(
      (c) => Number(c.character_id ?? c.characterId) === Number(charItem.characterId)
    );
    const expressions = selectedCharacter?.expressions || [];
    const activeExpression =
      expressions.find(
        (ex) => Number(ex.expression_id ?? ex.expressionId) === Number(charItem.expressionId)
      ) ||
      expressions.find((ex) => Boolean(ex.is_default ?? ex.isDefault)) ||
      expressions[0];

    if (activeExpression) {
      return getAssetUrl(activeExpression.file_path ?? activeExpression.filePath);
    }
  }

  return null;
}

async function prepareImageForUpload(file) {
  const MAX_BYTES = 9.5 * 1024 * 1024;
  if (!file.type.startsWith('image/') || file.size <= MAX_BYTES) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      const maxDim = 2560;

      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      const outputType = file.type === 'image/png' ? 'image/png' : 'image/webp';
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name, { type: outputType }));
        },
        outputType,
        0.92
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

function orderNodesInScope(scopeNodes, edges, startIds = []) {
  if (scopeNodes.length <= 1) return scopeNodes;

  const scopeMap = new Map(scopeNodes.map((n) => [n.id, n]));
  const visited = new Set();
  const ordered = [];

  const traverse = (nodeId) => {
    let curr = scopeMap.get(nodeId);
    while (curr && !visited.has(curr.id)) {
      visited.add(curr.id);
      ordered.push(curr);

      if (curr.data?.nodeType === 'choice' || curr.data?.nodeType === 'ending') {
        break;
      }

      const nextEdge = edges.find(
        (e) =>
          e.source === curr.id &&
          (e.sourceHandle || 'default') === 'default' &&
          scopeMap.has(e.target)
      );
      curr = nextEdge ? scopeMap.get(nextEdge.target) : null;
    }
  };

  for (const id of startIds) {
    traverse(id);
  }

  for (const node of scopeNodes) {
    if (!visited.has(node.id)) {
      traverse(node.id);
    }
  }

  return ordered;
}

export function getDekDTextStyle(data = {}) {
  return {
    color: data.textColor || '#f3f4f6',
    fontWeight: data.textBold ? '700' : '400',
    fontStyle: data.textItalic ? 'italic' : 'normal',
    textDecoration:
      [
        data.textUnderline ? 'underline' : '',
        data.textStrike ? 'line-through' : '',
      ]
        .filter(Boolean)
        .join(' ') || 'none',
    textAlign: data.textAlign || 'left',
  };
}

export function getDekDTextSizeClass(size) {
  return (
    TEXT_SIZES.find((s) => s.value === size)?.previewClass ||
    'text-xs sm:text-sm'
  );
}

function CustomColorPalette({
  label,
  value,
  recentColors,
  onSelectColor,
  onSaveRecent,
  onClose,
}) {
  const safeHex = /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#d8b4fe';
  const [hexDraft, setHexDraft] = useState(safeHex);

  useEffect(() => {
    setHexDraft(safeHex);
  }, [safeHex]);

  const handleHexInputChange = (raw) => {
    setHexDraft(raw);
    const formatted = raw.startsWith('#') ? raw : `#${raw}`;
    if (/^#[0-9a-f]{6}$/i.test(formatted)) {
      onSelectColor(formatted.toLowerCase());
    }
  };

  const handleApplyAndSave = () => {
    const formatted = hexDraft.startsWith('#') ? hexDraft : `#${hexDraft}`;
    if (/^#[0-9a-f]{6}$/i.test(formatted)) {
      const clean = formatted.toLowerCase();
      onSelectColor(clean);
      onSaveRecent(clean);
    }
    if (onClose) onClose();
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-60 space-y-2.5 rounded-xl border border-white/15 bg-[#181828] p-3 text-xs shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-gray-200">{label}</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 text-gray-400 hover:bg-white/10 hover:text-white"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <label
          title="คลิกเพื่อเปิดแถบดูด/เลือกสีอิสระ"
          className="relative flex h-8 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/20 shadow-inner"
          style={{ backgroundColor: safeHex }}
        >
          <Pipette
            size={13}
            className="pointer-events-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          />
          <input
            type="color"
            value={safeHex}
            onChange={(e) => {
              const picked = e.target.value.toLowerCase();
              setHexDraft(picked);
              onSelectColor(picked);
            }}
            onBlur={(e) => onSaveRecent(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>

        <input
          type="text"
          value={hexDraft}
          maxLength={7}
          onChange={(e) => handleHexInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleApplyAndSave();
            }
          }}
          placeholder="#d8b4fe"
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0e0e18] px-2.5 py-1.5 font-mono text-xs uppercase text-white outline-none focus:border-purple-500"
        />

        <button
          type="button"
          onClick={handleApplyAndSave}
          title="บันทึกสีนี้ลงจานสีที่ใช้ไว้"
          className="rounded-lg bg-purple-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-purple-500"
        >
          ใช้สี
        </button>
      </div>

      {recentColors.length > 0 && (
        <div>
          <span className="mb-1 block text-[10px] font-medium text-gray-400">
            จานสีที่ใช้ไว้
          </span>
          <div className="flex flex-wrap gap-1.5">
            {recentColors.map((col) => {
              const isCur = safeHex.toLowerCase() === col.toLowerCase();
              return (
                <button
                  key={col}
                  type="button"
                  title={col.toUpperCase()}
                  onClick={() => {
                    setHexDraft(col);
                    onSelectColor(col);
                    onSaveRecent(col);
                  }}
                  style={{ backgroundColor: col }}
                  className={`h-5 w-5 rounded-md border transition ${
                    isCur
                      ? 'scale-110 border-white ring-2 ring-purple-500'
                      : 'border-white/20 hover:scale-110'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}

      <div>
        <span className="mb-1 block text-[10px] font-medium text-gray-400">
          สีแนะนำ
        </span>
        <div className="flex flex-wrap gap-1.5">
          {DEFAULT_PRESET_COLORS.map((col) => {
            const isCur = safeHex.toLowerCase() === col.toLowerCase();
            return (
              <button
                key={col}
                type="button"
                title={col.toUpperCase()}
                onClick={() => {
                  setHexDraft(col);
                  onSelectColor(col);
                  onSaveRecent(col);
                }}
                style={{ backgroundColor: col }}
                className={`h-4 w-4 rounded-full border transition ${
                  isCur
                    ? 'scale-110 border-white ring-2 ring-purple-500'
                    : 'border-black/40 opacity-85 hover:opacity-100'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function RailIconButton({
  icon: Icon,
  label,
  active,
  accent = 'purple',
  onClick,
  disabled,
  dashed,
}) {
  const activeStyles = {
    purple: 'bg-purple-600 text-white shadow-lg shadow-purple-900/50',
    sky: 'bg-sky-600 text-white shadow-lg shadow-sky-900/50',
    indigo: 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50',
    emerald: 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/50',
  };

  return (
    <div className="group relative flex items-center justify-center">
      {active && (
        <span className="absolute -left-2 h-5 w-1 rounded-r-full bg-white" />
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={label}
        className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 disabled:opacity-50 ${
          active
            ? activeStyles[accent]
            : dashed
            ? 'border border-dashed border-purple-400/50 bg-purple-500/10 text-purple-300 hover:border-purple-400 hover:bg-purple-500/20 hover:text-white'
            : 'text-gray-400 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Icon size={17} strokeWidth={2} />
      </button>

      <span className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded-lg border border-white/15 bg-[#1b1b2b] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
        {label}
      </span>
    </div>
  );
}

export default function DekDCanvaEditor({
  gameId,
  nodes,
  edges,
  assets,
  characters,
  selectedNodeId,
  onSelectNode,
  onUpdateNode,
  onInsertNodeAfter,
  onDeleteNode,
  onMoveNodeOrder,
  onConnectChoice,
  onRemoveChoiceOption,
  onAssetUploaded,
  onAssetDeleted,
}) {
  const [activeBranch, setActiveBranch] = useState(null);
  const pendingNewNodeRef = useRef(null);
  const fallbackAfterDeleteIdRef = useRef(null);

  const nodeCardRefs = useRef({});
  const nodeTextareaRefs = useRef({});
  const autoScrollTargetIdRef = useRef(null);

  const [recentColors, setRecentColors] = useState(loadRecentColors);
  const [openSpeakerColorNodeId, setOpenSpeakerColorNodeId] = useState(null);
  const [openFormatNodeId, setOpenFormatNodeId] = useState(null);
  const [openTextColorNodeId, setOpenTextColorNodeId] = useState(null);

  const [effectPulseKey, setEffectPulseKey] = useState(0);

  const handleRememberColor = (hex) => {
    setRecentColors((prev) => saveRecentColorToStorage(hex, prev));
  };

  const mainNodes = useMemo(() => {
    const startNode = nodes.find((n) => n.data?.nodeType === 'start');
    const rawMain = nodes.filter(
      (n) => !n.data?.branchOptionId && !n.data?.branchChoiceId
    );
    return orderNodesInScope(rawMain, edges, startNode ? [startNode.id] : []);
  }, [nodes, edges]);

  const mainNodeIds = useMemo(
    () => new Set(mainNodes.map((n) => n.id)),
    [mainNodes]
  );

  const getNodesForOption = (choiceNodeId, optionId) => {
    const taggedNodes = nodes.filter(
      (n) =>
        n.data?.branchChoiceId === choiceNodeId &&
        n.data?.branchOptionId === optionId
    );

    const firstEdge = edges.find(
      (e) => e.source === choiceNodeId && e.sourceHandle === optionId
    );

    if (taggedNodes.length === 0 && firstEdge && !mainNodeIds.has(firstEdge.target)) {
      const legacyBranch = [];
      const visited = new Set();
      let curr = nodes.find((n) => n.id === firstEdge.target);

      while (curr && !visited.has(curr.id) && !mainNodeIds.has(curr.id)) {
        visited.add(curr.id);
        legacyBranch.push(curr);
        if (curr.data?.nodeType === 'choice' || curr.data?.nodeType === 'ending') {
          break;
        }
        const nextEdge = edges.find(
          (e) => e.source === curr.id && (e.sourceHandle || 'default') === 'default'
        );
        curr = nextEdge ? nodes.find((n) => n.id === nextEdge.target) : null;
      }
      return legacyBranch;
    }

    return orderNodesInScope(
      taggedNodes,
      edges,
      firstEdge ? [firstEdge.target] : []
    );
  };

  const activeBranchMeta = useMemo(() => {
    if (!activeBranch) return null;
    const choiceNode = nodes.find((n) => n.id === activeBranch.choiceNodeId);
    const option = choiceNode?.data?.options?.find(
      (o) => o.id === activeBranch.optionId
    );
    if (!choiceNode || !option) return null;

    const branchNodes = getNodesForOption(choiceNode.id, option.id);

    let mergeTargetId = '';
    if (branchNodes.length > 0) {
      const lastNode = branchNodes[branchNodes.length - 1];
      const mergeEdge = edges.find(
        (e) =>
          e.source === lastNode.id &&
          (e.sourceHandle || 'default') === 'default' &&
          mainNodeIds.has(e.target)
      );
      if (mergeEdge) mergeTargetId = mergeEdge.target;
    } else {
      const directEdge = edges.find(
        (e) =>
          e.source === choiceNode.id &&
          e.sourceHandle === option.id &&
          mainNodeIds.has(e.target)
      );
      if (directEdge) mergeTargetId = directEdge.target;
    }

    return {
      choiceNode,
      option,
      branchNodes,
      mergeTargetId,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranch, nodes, edges, mainNodeIds]);

  useEffect(() => {
    if (activeBranch && !activeBranchMeta) {
      setActiveBranch(null);
    }
  }, [activeBranch, activeBranchMeta]);

  useEffect(() => {
    const pending = pendingNewNodeRef.current;
    if (!pending) return;

    const newNode = nodes.find((n) => n.id === selectedNodeId);
    if (newNode && newNode.id !== pending.afterId) {
      pendingNewNodeRef.current = null;
      autoScrollTargetIdRef.current = newNode.id;

      const updates = {};
      if (pending.choiceNodeId && pending.optionId) {
        updates.branchChoiceId = pending.choiceNodeId;
        updates.branchOptionId = pending.optionId;
      }
      if (pending.inheritStageCharacters && pending.inheritStageCharacters.length > 0) {
        updates.stageCharacters = pending.inheritStageCharacters.map((c) => ({
          ...c,
          id: randomUUID(),
        }));
      }

      if (Object.keys(updates).length > 0) {
        onUpdateNode(newNode.id, updates);
      }

      if (pending.isFirstInBranch) {
        onConnectChoice(pending.choiceNodeId, pending.optionId, newNode.id);
      } else if (pending.prevBranchNodeId) {
        onConnectChoice(pending.prevBranchNodeId, 'default', newNode.id);
      }
    }
  }, [nodes, selectedNodeId, onUpdateNode, onConnectChoice]);

  useEffect(() => {
    const targetId = autoScrollTargetIdRef.current;
    if (!targetId) return;

    const cardEl = nodeCardRefs.current[targetId];
    if (cardEl) {
      autoScrollTargetIdRef.current = null;
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const textareaEl = nodeTextareaRefs.current[targetId];
      if (textareaEl) {
        setTimeout(() => {
          textareaEl.focus();
        }, 120);
      }
    }
  }, [nodes, selectedNodeId]);

  const visibleNodes = useMemo(() => {
    if (activeBranchMeta) {
      return activeBranchMeta.branchNodes;
    }
    return mainNodes;
  }, [activeBranchMeta, mainNodes]);

  const [localAssets, setLocalAssets] = useState(assets);
  useEffect(() => {
    setLocalAssets(assets);
  }, [assets]);

  const [editingAssetId, setEditingAssetId] = useState(null);
  const [editingAssetName, setEditingAssetName] = useState('');

  const handleStartRenameAsset = (e, asset) => {
    e.stopPropagation();
    setEditingAssetId(asset.asset_id);
    setEditingAssetName(asset.asset_name || '');
  };

  const handleConfirmRenameAsset = (e, assetId) => {
    if (e) e.stopPropagation();
    const trimmed = editingAssetName.trim();
    if (trimmed) {
      setLocalAssets((prev) =>
        prev.map((item) =>
          Number(item.asset_id) === Number(assetId)
            ? { ...item, asset_name: trimmed }
            : item
        )
      );
    }
    setEditingAssetId(null);
    setEditingAssetName('');
  };

  const activeNode = useMemo(() => {
    if (visibleNodes.length === 0) return null;

    if (fallbackAfterDeleteIdRef.current) {
      const prevTarget = visibleNodes.find(
        (n) => n.id === fallbackAfterDeleteIdRef.current
      );
      if (prevTarget) return prevTarget;
    }

    const found = visibleNodes.find((n) => n.id === selectedNodeId);
    if (found) return found;
    return (
      visibleNodes.find((n) => n.data?.nodeType !== 'start') ||
      visibleNodes[0] ||
      null
    );
  }, [visibleNodes, selectedNodeId]);

  const activeNodeId = activeNode?.id;

  useEffect(() => {
    if (fallbackAfterDeleteIdRef.current) {
      const targetId = fallbackAfterDeleteIdRef.current;
      fallbackAfterDeleteIdRef.current = null;
      if (targetId && targetId !== selectedNodeId) {
        onSelectNode(targetId);
      }
      return;
    }

    if (activeNodeId && activeNodeId !== selectedNodeId) {
      onSelectNode(activeNodeId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNodeId, selectedNodeId]);

  useEffect(() => {
    setEffectPulseKey((prev) => prev + 1);
  }, [activeNodeId]);

  const [canvaTab, setCanvaTab] = useState('character');
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [charBarExpanded, setCharBarExpanded] = useState(false);
  const [hideStageOverlay, setHideStageOverlay] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [deletingAssetId, setDeletingAssetId] = useState(null);
  const fileInputRef = useRef(null);

  const previewAudioRef = useRef(null);
  const [playingPreviewKey, setPlayingPreviewKey] = useState(null);

  const togglePreviewAudioUrl = (e, key, rawUrl, volumePercent = 50) => {
    if (e) e.stopPropagation();
    if (!rawUrl) return;

    if (playingPreviewKey === key) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setPlayingPreviewKey(null);
      return;
    }

    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }

    const audio = new Audio(getAssetUrl(rawUrl));
    audio.volume = Math.min(1, Math.max(0, (volumePercent ?? 50) / 100));
    audio.onended = () => setPlayingPreviewKey(null);
    audio.onerror = () => {
      setPlayingPreviewKey(null);
      alert('ไม่สามารถเล่นไฟล์เสียงนี้ได้ กรุณาตรวจสอบไฟล์อีกครั้ง');
    };
    audio.play().catch(() => setPlayingPreviewKey(null));
    previewAudioRef.current = audio;
    setPlayingPreviewKey(key);
  };

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
    };
  }, []);

  const activeData = activeNode?.data || {};
  const activeType = activeData.nodeType;
  const canHaveCharacters = activeType === 'dialogue' || activeType === 'choice';

  const stageCharacters = useMemo(
    () => (canHaveCharacters ? getNodeStageCharacters(activeData) : []),
    [canHaveCharacters, activeData]
  );

  const [selectedStageCharId, setSelectedStageCharId] = useState(null);

  useEffect(() => {
    if (stageCharacters.length === 0) {
      setSelectedStageCharId(null);
      return;
    }
    if (!stageCharacters.some((c) => c.id === selectedStageCharId)) {
      const speaking = stageCharacters.find((c) => c.isSpeaking);
      setSelectedStageCharId(speaking?.id || stageCharacters[stageCharacters.length - 1].id);
    }
  }, [stageCharacters, selectedStageCharId]);

  const selectedStageChar = useMemo(
    () => stageCharacters.find((c) => c.id === selectedStageCharId) || null,
    [stageCharacters, selectedStageCharId]
  );

  const updateStageCharacters = (nodeId, nextList, extraUpdates = {}) => {
    const primary = nextList.find((c) => c.isSpeaking) || nextList[0] || null;
    onUpdateNode(nodeId, {
      stageCharacters: nextList,
      characterAssetId: primary?.characterAssetId ?? null,
      characterUrl: primary?.characterUrl ?? '',
      characterId: primary?.characterId ?? null,
      expressionId: primary?.expressionId ?? null,
      charX: primary?.x ?? 50,
      charY: primary?.y ?? 0,
      charScale: primary?.scale ?? 100,
      charRotate: primary?.rotate ?? 0,
      charFlip: Boolean(primary?.flip),
      ...extraUpdates,
    });
  };

  const handleRenameStageChar = (charId, newCharName) => {
    if (!activeNode || !canHaveCharacters) return;
    const nextList = stageCharacters.map((c) =>
      c.id === charId ? { ...c, name: newCharName } : c
    );
    const target = nextList.find((c) => c.id === charId);
    const extra =
      activeType === 'dialogue' && target?.isSpeaking && newCharName.trim()
        ? { speaker: newCharName }
        : {};
    updateStageCharacters(activeNode.id, nextList, extra);
  };

  const addCharacterToStage = (charPayload) => {
    if (!activeNode || !canHaveCharacters) return;

    const currentList = getNodeStageCharacters(activeData);
    const autoPositions = [50, 26, 74, 15, 85];
    const nextX =
      currentList.length === 0
        ? 50
        : currentList.length === 1
        ? currentList[0].x > 50
          ? 28
          : 72
        : autoPositions[currentList.length % autoPositions.length];

    const rawName = charPayload.name || 'ตัวละคร';
    const cleanCharName = rawName.split(/[-_]/)[0].trim() || rawName;

    const newCharId = randomUUID();
    const newChar = {
      id: newCharId,
      name: cleanCharName,
      characterAssetId: charPayload.characterAssetId ?? null,
      characterUrl: charPayload.characterUrl ?? '',
      characterId: charPayload.characterId ?? null,
      expressionId: charPayload.expressionId ?? null,
      x: nextX,
      y: 0,
      scale: 100,
      rotate: 0,
      flip: false,
      isSpeaking: true,
    };

    const nextList = [
      ...currentList.map((c) => ({ ...c, isSpeaking: false })),
      newChar,
    ];

    updateStageCharacters(
      activeNode.id,
      nextList,
      activeType === 'dialogue' ? { speaker: newChar.name } : {}
    );
    setSelectedStageCharId(newCharId);
  };

  const setStageCharAsSpeaker = (charItem) => {
    if (!activeNode || !canHaveCharacters) return;
    const nextList = stageCharacters.map((c) => ({
      ...c,
      isSpeaking: c.id === charItem.id,
    }));
    updateStageCharacters(
      activeNode.id,
      nextList,
      activeType === 'dialogue'
        ? { speaker: charItem.name || activeData.speaker }
        : {}
    );
    setSelectedStageCharId(charItem.id);
  };

  const bringStageCharToFront = (charId) => {
    if (!activeNode || !canHaveCharacters) return;
    const target = stageCharacters.find((c) => c.id === charId);
    if (!target) return;
    const others = stageCharacters.filter((c) => c.id !== charId);
    updateStageCharacters(activeNode.id, [...others, target]);
  };

  const removeStageChar = (charId) => {
    if (!activeNode || !canHaveCharacters) return;
    const nextList = stageCharacters.filter((c) => c.id !== charId);
    if (nextList.length > 0 && !nextList.some((c) => c.isSpeaking)) {
      nextList[nextList.length - 1].isSpeaking = true;
    }
    updateStageCharacters(activeNode.id, nextList);
  };

  const clearAllStageCharacters = () => {
    if (!activeNode) return;
    updateStageCharacters(
      activeNode.id,
      [],
      activeType === 'dialogue' ? { speaker: 'ผู้บรรยาย' } : {}
    );
  };

  const handleDirectUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      const targetType =
        canvaTab === 'background'
          ? 'background'
          : canvaTab === 'audio'
          ? 'bgm'
          : 'character';
      let lastCreated = null;

      for (const rawFile of files) {
        const file =
          targetType === 'bgm'
            ? rawFile
            : await prepareImageForUpload(rawFile);
        const cleanName = rawFile.name.replace(/\.[^.]+$/, '');
        const created = await uploadAsset(gameId, {
          image: file,
          file,
          asset_name: cleanName,
          asset_type: targetType,
        });
        setLocalAssets((prev) => [created, ...prev]);
        if (onAssetUploaded) onAssetUploaded(created);
        lastCreated = created;
      }

      if (lastCreated && activeNode && activeNode.data?.nodeType !== 'start') {
        if (targetType === 'background') {
          onUpdateNode(activeNode.id, {
            backgroundAssetId: lastCreated.asset_id,
            backgroundUrl: lastCreated.file_path,
          });
        } else if (targetType === 'bgm') {
          onUpdateNode(activeNode.id, {
            bgmStop: false,
            bgmAssetId: lastCreated.asset_id,
            bgmUrl: lastCreated.file_path,
            bgmVolume: activeData.bgmVolume ?? 50,
          });
        } else if (canHaveCharacters) {
          addCharacterToStage({
            name: lastCreated.asset_name,
            characterAssetId: lastCreated.asset_id,
            characterUrl: lastCreated.file_path,
          });
        }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'อัปโหลดไฟล์ไม่สำเร็จ');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteAssetItem = async (e, asset) => {
    e.stopPropagation();
    if (deletingAssetId) return;

    const ok = window.confirm(`ต้องการลบไฟล์ "${asset.asset_name}" ใช่หรือไม่?`);
    if (!ok) return;

    setDeletingAssetId(asset.asset_id);
    try {
      await deleteAsset(gameId, asset.asset_id);
      setLocalAssets((prev) =>
        prev.filter((item) => Number(item.asset_id) !== Number(asset.asset_id))
      );
      if (onAssetDeleted) onAssetDeleted(asset.asset_id);

      if (activeNode) {
        const nextChars = stageCharacters.filter(
          (c) => Number(c.characterAssetId) !== Number(asset.asset_id)
        );
        const bgRemoved =
          Number(activeData.backgroundAssetId) === Number(asset.asset_id);
        const bgmRemoved =
          Number(activeData.bgmAssetId) === Number(asset.asset_id);

        updateStageCharacters(activeNode.id, nextChars, {
          ...(bgRemoved ? { backgroundAssetId: null, backgroundUrl: '' } : {}),
          ...(bgmRemoved ? { bgmAssetId: null, bgmUrl: '' } : {}),
        });
      }
    } catch (err) {
      alert(err.response?.data?.message || 'ไม่สามารถลบไฟล์ได้');
    } finally {
      setDeletingAssetId(null);
    }
  };

  const currentStageState = useMemo(() => {
    let bgUrl = null;

    let contextNodes = visibleNodes;
    if (activeBranchMeta) {
      const choiceIdx = mainNodes.findIndex(
        (n) => n.id === activeBranchMeta.choiceNode.id
      );
      const beforeChoice =
        choiceIdx >= 0 ? mainNodes.slice(0, choiceIdx + 1) : mainNodes;
      contextNodes = [...beforeChoice, ...visibleNodes];
    }

    for (const node of contextNodes) {
      const d = node.data || {};
      if (d.backgroundAssetId != null && d.backgroundAssetId !== '') {
        const foundBg = localAssets.find(
          (a) => Number(a.asset_id) === Number(d.backgroundAssetId)
        );
        if (foundBg) bgUrl = getAssetUrl(foundBg.file_path);
      } else if (d.backgroundUrl) {
        bgUrl = getAssetUrl(d.backgroundUrl);
      }
      if (activeNode && node.id === activeNode.id) break;
    }
    return { bgUrl };
  }, [activeBranchMeta, mainNodes, visibleNodes, localAssets, activeNode]);

  const stageRef = useRef(null);
  const charBoxRefs = useRef({});
  const [transformSession, setTransformSession] = useState(null);

  const getPointerCoords = (e) => {
    if (e.touches && e.touches[0]) {
      return { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY };
    }
    return { clientX: e.clientX, clientY: e.clientY };
  };

  const handleCharacterMoveDown = (e, charItem) => {
    if (!activeNodeId || !canHaveCharacters) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedStageCharId(charItem.id);

    const { clientX, clientY } = getPointerCoords(e);
    setTransformSession({
      mode: 'move',
      charId: charItem.id,
      startX: clientX,
      startY: clientY,
      origX: charItem.x ?? 50,
      origY: charItem.y ?? 0,
    });
  };

  const handleResizePointerDown = (e, charItem) => {
    if (!activeNodeId || !canHaveCharacters) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedStageCharId(charItem.id);

    const { clientX, clientY } = getPointerCoords(e);
    const boxEl = charBoxRefs.current[charItem.id];
    const rect = boxEl?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : clientX;
    const centerY = rect ? rect.top + rect.height / 2 : clientY;
    const startDist = Math.max(
      24,
      Math.hypot(clientX - centerX, clientY - centerY)
    );

    setTransformSession({
      mode: 'resize',
      charId: charItem.id,
      centerX,
      centerY,
      startDist,
      startScale: charItem.scale ?? 100,
    });
  };

  const handleRotatePointerDown = (e, charItem) => {
    if (!activeNodeId || !canHaveCharacters) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedStageCharId(charItem.id);

    const { clientX, clientY } = getPointerCoords(e);
    const boxEl = charBoxRefs.current[charItem.id];
    const rect = boxEl?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : clientX;
    const centerY = rect ? rect.top + rect.height / 2 : clientY;
    const startAngle =
      (Math.atan2(clientY - centerY, clientX - centerX) * 180) / Math.PI;

    setTransformSession({
      mode: 'rotate',
      charId: charItem.id,
      centerX,
      centerY,
      startAngle,
      startRotate: charItem.rotate ?? 0,
    });
  };

  useEffect(() => {
    if (!transformSession || !activeNodeId) return;

    const handlePointerMove = (e) => {
      const { clientX, clientY } = getPointerCoords(e);

      if (transformSession.mode === 'move') {
        if (!stageRef.current) return;
        const rect = stageRef.current.getBoundingClientRect();
        const deltaXPercent =
          ((clientX - transformSession.startX) / rect.width) * 100;
        const deltaYPercent =
          ((transformSession.startY - clientY) / rect.height) * 100;

        const clampedX = Math.max(
          0,
          Math.min(100, Math.round((transformSession.origX + deltaXPercent) * 10) / 10)
        );
        const clampedY = Math.max(
          -40,
          Math.min(85, Math.round((transformSession.origY + deltaYPercent) * 10) / 10)
        );

        const nextList = stageCharacters.map((c) =>
          c.id === transformSession.charId
            ? { ...c, x: clampedX, y: clampedY }
            : c
        );
        updateStageCharacters(activeNodeId, nextList);
      } else if (transformSession.mode === 'resize') {
        const currentDist = Math.max(
          10,
          Math.hypot(
            clientX - transformSession.centerX,
            clientY - transformSession.centerY
          )
        );
        const ratio = currentDist / transformSession.startDist;
        const nextScale = Math.max(
          25,
          Math.min(220, Math.round(transformSession.startScale * ratio))
        );

        const nextList = stageCharacters.map((c) =>
          c.id === transformSession.charId ? { ...c, scale: nextScale } : c
        );
        updateStageCharacters(activeNodeId, nextList);
      } else if (transformSession.mode === 'rotate') {
        const currentAngle =
          (Math.atan2(
            clientY - transformSession.centerY,
            clientX - transformSession.centerX
          ) *
            180) /
          Math.PI;
        let nextRotate = Math.round(
          transformSession.startRotate +
            (currentAngle - transformSession.startAngle)
        );
        if (Math.abs(nextRotate % 360) <= 4) {
          nextRotate = 0;
        }
        const nextList = stageCharacters.map((c) =>
          c.id === transformSession.charId ? { ...c, rotate: nextRotate } : c
        );
        updateStageCharacters(activeNodeId, nextList);
      }
    };

    const handlePointerUp = () => setTransformSession(null);

    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);
    window.addEventListener('touchmove', handlePointerMove, { passive: true });
    window.addEventListener('touchend', handlePointerUp);

    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerUp);
      window.removeEventListener('touchmove', handlePointerMove);
      window.removeEventListener('touchend', handlePointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transformSession, activeNodeId, stageCharacters]);

  const handleSelectCanvaCharacterAsset = (asset) => {
    if (editingAssetId === asset.asset_id) return;
    if (!activeNode) {
      if (activeBranchMeta) {
        handleCreateFirstBranchNode('dialogue');
      }
      return;
    }
    if (activeType === 'start') {
      handleInsertAfterCurrent(activeNode.id, 'dialogue');
      return;
    }
    addCharacterToStage({
      name: asset.asset_name,
      characterAssetId: asset.asset_id,
      characterUrl: asset.file_path,
    });
  };

  const handleSelectCanvaBackgroundAsset = (asset) => {
    if (editingAssetId === asset.asset_id) return;
    if (!activeNode) {
      if (activeBranchMeta) {
        handleCreateFirstBranchNode('scene');
      }
      return;
    }
    if (activeType === 'start') {
      handleInsertAfterCurrent(activeNode.id, 'dialogue');
      return;
    }
    onUpdateNode(activeNode.id, {
      backgroundAssetId: asset.asset_id,
      backgroundUrl: asset.file_path,
    });
  };

  const handleCreateFirstBranchNode = (nodeType = 'dialogue') => {
    if (!activeBranchMeta) return;
    const sourceChoice = activeBranchMeta.choiceNode;
    const prevStageChars =
      (nodeType === 'dialogue' || nodeType === 'choice') &&
      (sourceChoice?.data?.nodeType === 'dialogue' ||
        sourceChoice?.data?.nodeType === 'choice')
        ? getNodeStageCharacters(sourceChoice.data)
        : [];

    pendingNewNodeRef.current = {
      afterId: activeBranchMeta.choiceNode.id,
      choiceNodeId: activeBranchMeta.choiceNode.id,
      optionId: activeBranchMeta.option.id,
      isFirstInBranch: true,
      inheritStageCharacters: prevStageChars,
    };
    onInsertNodeAfter(activeBranchMeta.choiceNode.id, nodeType);
  };

  const handleInsertAfterCurrent = (afterNodeId, nodeType) => {
    const sourceNode = nodes.find((n) => n.id === afterNodeId);
    const prevStageChars =
      (nodeType === 'dialogue' || nodeType === 'choice') &&
      (sourceNode?.data?.nodeType === 'dialogue' ||
        sourceNode?.data?.nodeType === 'choice')
        ? getNodeStageCharacters(sourceNode.data)
        : [];

    pendingNewNodeRef.current = {
      afterId: afterNodeId,
      choiceNodeId: activeBranchMeta?.choiceNode.id || null,
      optionId: activeBranchMeta?.option.id || null,
      isFirstInBranch: false,
      prevBranchNodeId: activeBranchMeta ? afterNodeId : null,
      inheritStageCharacters: prevStageChars,
    };
    onInsertNodeAfter(afterNodeId, nodeType);
  };

  const handleDeleteCard = (nodeId, idx) => {
    const prevNode = idx > 0 ? visibleNodes[idx - 1] : visibleNodes[1] || null;
    if (prevNode && prevNode.id !== nodeId) {
      fallbackAfterDeleteIdRef.current = prevNode.id;
      onSelectNode(prevNode.id);
    }
    onDeleteNode(nodeId);
  };

  const handleSetBranchMergeTarget = (targetNodeId) => {
    if (!activeBranchMeta) return;
    const { choiceNode, option, branchNodes } = activeBranchMeta;

    if (branchNodes.length === 0) {
      onConnectChoice(choiceNode.id, option.id, targetNodeId);
    } else {
      const lastBranchNode = branchNodes[branchNodes.length - 1];
      onConnectChoice(lastBranchNode.id, 'default', targetNodeId);
    }
  };

  const characterAssets = localAssets.filter((a) => a.asset_type === 'character');
  const backgroundAssets = localAssets.filter((a) => a.asset_type === 'background');
  const bgmAssets = localAssets.filter((a) => a.asset_type === 'bgm');

  const toggleLeftTab = (tabName) => {
    if (canvaTab === tabName && leftDrawerOpen) {
      setLeftDrawerOpen(false);
    } else {
      setCanvaTab(tabName);
      setLeftDrawerOpen(true);
    }
  };

  const renderNodeAudioAndEffectPanel = (
    node,
    d,
    allowCharBounce = false
  ) => {
    const selectedBgm =
      d.bgmAssetId != null && d.bgmAssetId !== ''
        ? bgmAssets.find((b) => Number(b.asset_id) === Number(d.bgmAssetId))
        : null;

    const bgmPlayUrl = selectedBgm?.file_path || d.bgmUrl || '';
    const bgmVolPercent = typeof d.bgmVolume === 'number' ? d.bgmVolume : 50;
    const hasBgmSet = Boolean(d.bgmStop || selectedBgm || bgmPlayUrl);

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-2 space-y-2 rounded-xl border border-white/10 bg-[#0b0b14] p-2.5"
      >
        {hasBgmSet && (
          <div className="space-y-1.5">
            {d.bgmStop && (
              <div className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-200">
                <VolumeX size={11} />
                ปิดเพลง BGM ในหน้านี้
                <button
                  type="button"
                  onClick={() =>
                    onUpdateNode(node.id, {
                      bgmStop: false,
                      bgmAssetId: null,
                      bgmUrl: '',
                    })
                  }
                  title="ยกเลิกคำสั่งปิดเพลง"
                  className="ml-0.5 rounded-full p-0.5 hover:bg-red-500/30"
                >
                  <X size={10} />
                </button>
              </div>
            )}

            {!d.bgmStop && (selectedBgm || bgmPlayUrl) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                <div className="flex min-w-0 items-center gap-1.5 font-semibold">
                  <Music size={12} className="shrink-0 text-emerald-400" />
                  <span className="max-w-[135px] truncate">
                    BGM: {selectedBgm?.asset_name || 'เพลงที่เลือก'}
                  </span>
                  {bgmPlayUrl && (
                    <button
                      type="button"
                      onClick={(e) =>
                        togglePreviewAudioUrl(
                          e,
                          `node-bgm-${node.id}`,
                          bgmPlayUrl,
                          bgmVolPercent
                        )
                      }
                      title="ทดลองฟังเพลงนี้ตามระดับเสียงที่ตั้งไว้"
                      className="rounded-full bg-emerald-500/30 p-1 text-white hover:bg-emerald-500"
                    >
                      {playingPreviewKey === `node-bgm-${node.id}` ? (
                        <Square size={9} />
                      ) : (
                        <Play size={9} />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Volume2 size={11} className="text-emerald-300" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={bgmVolPercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateNode(node.id, { bgmVolume: val });
                      if (
                        playingPreviewKey === `node-bgm-${node.id}` &&
                        previewAudioRef.current
                      ) {
                        previewAudioRef.current.volume = val / 100;
                      }
                    }}
                    title={`ความดังเพลงพื้นหลัง ${bgmVolPercent}%`}
                    className="h-1 w-20 cursor-pointer accent-emerald-400"
                  />
                  <span className="w-8 text-right font-mono text-[10px] text-emerald-300">
                    {bgmVolPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateNode(node.id, {
                        bgmStop: false,
                        bgmAssetId: null,
                        bgmUrl: '',
                      })
                    }
                    title="นำเพลง BGM ออกจากหน้านี้"
                    className="rounded-full p-0.5 text-emerald-300 hover:bg-emerald-500/30 hover:text-white"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <select
            value={d.bgmStop ? '__STOP__' : (d.bgmAssetId ?? '')}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__STOP__') {
                onUpdateNode(node.id, { bgmStop: true, bgmAssetId: null, bgmUrl: '' });
              } else if (!val) {
                onUpdateNode(node.id, { bgmStop: false, bgmAssetId: null, bgmUrl: '' });
              } else {
                const found = bgmAssets.find((a) => Number(a.asset_id) === Number(val));
                onUpdateNode(node.id, {
                  bgmStop: false,
                  bgmAssetId: Number(val),
                  bgmUrl: found?.file_path || '',
                  bgmVolume: d.bgmVolume ?? 50,
                });
              }
            }}
            title="เลือกเพลงประกอบฉาก (BGM - เล่นวนต่อเนื่อง)"
            className="w-full truncate rounded-lg border border-white/10 bg-[#151522] px-2 py-1 text-[11px] text-emerald-300 outline-none focus:border-emerald-500"
          >
            <option value="">🎵 เพลงพื้นหลัง (BGM): ใช้เพลงเดิมต่อเนื่อง</option>
            <option value="__STOP__">🔇 หยุดเพลงพื้นหลัง (BGM)</option>
            {bgmAssets.map((b) => (
              <option key={b.asset_id} value={b.asset_id}>
                🎵 {b.asset_name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-gray-400">
            <Zap size={11} className="text-purple-400" />
            เอฟเฟกต์:
          </span>

          <button
            type="button"
            onClick={() => {
              const nextVal = !d.screenShake;
              onUpdateNode(node.id, { screenShake: nextVal });
              if (nextVal) {
                onSelectNode(node.id);
                setEffectPulseKey((prev) => prev + 1);
              }
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
              d.screenShake
                ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                : 'border-white/10 bg-[#151522] text-gray-400 hover:border-white/25 hover:text-white'
            }`}
          >
            💥 จอสั่น (ตกใจ/ฟ้าผ่า)
          </button>

          {allowCharBounce && (
            <button
              type="button"
              onClick={() => {
                const nextVal = !d.charBounce;
                onUpdateNode(node.id, { charBounce: nextVal });
                if (nextVal) {
                  onSelectNode(node.id);
                  setEffectPulseKey((prev) => prev + 1);
                }
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                d.charBounce
                  ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                  : 'border-white/10 bg-[#151522] text-gray-400 hover:border-white/25 hover:text-white'
              }`}
            >
              🦘 ตัวละครเด้งตอนพูด
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-[calc(100dvh-73px)] w-full overflow-x-auto overflow-y-hidden bg-[#09090f]">
      <div className="flex h-full min-w-[740px] flex-row overflow-hidden">
        <div className="z-20 flex h-full shrink-0 border-r border-white/10 bg-[#12121e]">
          <nav
            aria-label="แถบเครื่องมือ Canva"
            className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-white/10 bg-[#0b0b14] py-3"
          >
            <RailIconButton
              icon={UserRound}
              label="ตัวละคร"
              active={leftDrawerOpen && canvaTab === 'character'}
              accent="purple"
              onClick={() => toggleLeftTab('character')}
            />

            <RailIconButton
              icon={ImageIcon}
              label="ฉากหลัง"
              active={leftDrawerOpen && canvaTab === 'background'}
              accent="sky"
              onClick={() => toggleLeftTab('background')}
            />

            <RailIconButton
              icon={Music}
              label="เพลงพื้นหลัง (BGM)"
              active={leftDrawerOpen && canvaTab === 'audio'}
              accent="emerald"
              onClick={() => toggleLeftTab('audio')}
            />

            <RailIconButton
              icon={Layers}
              label="รูปภาพทั้งหมด"
              active={leftDrawerOpen && canvaTab === 'all'}
              accent="indigo"
              onClick={() => toggleLeftTab('all')}
            />

            <div className="my-1 h-px w-6 bg-white/10" />

            <RailIconButton
              icon={uploading ? Loader2 : Upload}
              label={
                uploading
                  ? 'กำลังอัปโหลด...'
                  : canvaTab === 'audio'
                  ? 'อัปโหลดเพลง BGM'
                  : 'อัปโหลดรูปภาพ'
              }
              disabled={uploading}
              dashed
              onClick={() => fileInputRef.current?.click()}
            />

            <div className="mt-auto">
              <RailIconButton
                icon={leftDrawerOpen ? PanelLeftClose : PanelLeftOpen}
                label={leftDrawerOpen ? 'พับเก็บคลังสื่อ' : 'เปิดคลังสื่อ'}
                onClick={() => setLeftDrawerOpen((prev) => !prev)}
              />
            </div>
          </nav>

          {leftDrawerOpen && (
            <aside className="flex h-full w-36 flex-col overflow-hidden md:w-44 xl:w-48">
              <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-2.5 py-2">
                <span className="truncate text-xs font-bold tracking-wide text-white">
                  {canvaTab === 'character' && 'คลังตัวละคร'}
                  {canvaTab === 'background' && 'คลังฉากหลัง'}
                  {canvaTab === 'audio' && 'คลังเพลง BGM'}
                  {canvaTab === 'all' && 'รูปทั้งหมด'}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    title={canvaTab === 'audio' ? 'เพิ่มเพลง BGM ใหม่' : 'เพิ่มรูปภาพใหม่'}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-purple-600 text-white transition hover:bg-purple-500 disabled:opacity-50"
                  >
                    <Plus size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftDrawerOpen(false)}
                    title="พับเก็บแผงซ้าย"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-gray-400 hover:bg-white/10 hover:text-white"
                  >
                    <PanelLeftClose size={13} />
                  </button>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept={
                  canvaTab === 'audio'
                    ? 'audio/*'
                    : 'image/jpeg,image/png,image/webp'
                }
                multiple
                onChange={handleDirectUpload}
                className="hidden"
              />

              <div className="flex-1 overflow-y-auto p-2">
                {canvaTab === 'audio' && (
                  <div className="space-y-2.5">
                    {bgmAssets.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3 text-gray-400 transition hover:border-emerald-400 hover:text-emerald-200"
                      >
                        <Upload size={16} className="text-emerald-400" />
                        <span className="text-[11px]">อัปโหลดเพลง BGM</span>
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        {bgmAssets.map((audioAsset) => {
                          const previewKey = `drawer-${audioAsset.asset_id}`;
                          const isPlaying = playingPreviewKey === previewKey;
                          const isActiveAudio =
                            Number(activeData.bgmAssetId) === Number(audioAsset.asset_id);

                          return (
                            <div
                              key={audioAsset.asset_id}
                              onClick={() => {
                                if (!activeNode || activeType === 'start') return;
                                onUpdateNode(activeNode.id, {
                                  bgmStop: false,
                                  bgmAssetId: audioAsset.asset_id,
                                  bgmUrl: audioAsset.file_path,
                                  bgmVolume: activeData.bgmVolume ?? 50,
                                });
                              }}
                              title="คลิกเพื่อใส่เพลง BGM นี้ในหน้าปัจจุบัน"
                              className={`group flex cursor-pointer items-center gap-1.5 rounded-lg border bg-[#191928] p-1.5 transition ${
                                isActiveAudio
                                  ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                                  : 'border-white/10 hover:border-emerald-400'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) =>
                                  togglePreviewAudioUrl(
                                    e,
                                    previewKey,
                                    audioAsset.file_path,
                                    activeData.bgmVolume ?? 50
                                  )
                                }
                                title={isPlaying ? 'หยุดฟัง' : 'ทดลองฟัง'}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600/30 text-emerald-300 transition hover:bg-emerald-600 hover:text-white"
                              >
                                {isPlaying ? <Square size={10} /> : <Play size={10} />}
                              </button>

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[10px] font-medium text-gray-200">
                                  {audioAsset.asset_name}
                                </p>
                                <span className="text-[9px] font-bold uppercase text-emerald-400">
                                  BGM
                                </span>
                              </div>

                              <button
                                type="button"
                                title="ลบไฟล์เพลงนี้"
                                disabled={deletingAssetId === audioAsset.asset_id}
                                onClick={(e) => handleDeleteAssetItem(e, audioAsset)}
                                className="rounded p-1 text-red-400 opacity-0 transition hover:bg-red-600 hover:text-white group-hover:opacity-100"
                              >
                                <Trash2 size={10} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {(canvaTab === 'character' || canvaTab === 'all') && (
                  <div className="mb-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-gray-400">
                        ตัวละคร ({characterAssets.length})
                      </span>
                      {stageCharacters.length > 0 && (
                        <button
                          type="button"
                          onClick={clearAllStageCharacters}
                          className="text-[10px] text-red-400 hover:underline"
                        >
                          เอาออกหมด
                        </button>
                      )}
                    </div>

                    {characterAssets.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3 text-gray-400 transition hover:border-purple-400 hover:text-purple-200"
                      >
                        <Upload size={16} className="text-purple-400" />
                        <span className="text-[11px]">อัปโหลดตัวละคร</span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {characterAssets.map((asset) => {
                          const countOnStage = stageCharacters.filter(
                            (c) => Number(c.characterAssetId) === Number(asset.asset_id)
                          ).length;
                          const isRenaming = editingAssetId === asset.asset_id;

                          return (
                            <div
                              key={asset.asset_id}
                              onClick={() =>
                                handleSelectCanvaCharacterAsset(asset)
                              }
                              title="คลิกเพื่อเพิ่มรูปนี้เข้าฉาก"
                              className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-[#191928] p-1 text-left transition ${
                                countOnStage > 0
                                  ? 'border-purple-500 ring-1 ring-purple-500/40'
                                  : 'border-white/10 hover:border-purple-400'
                              }`}
                            >
                              {countOnStage > 0 && (
                                <span className="absolute left-1 top-1 z-10 rounded bg-purple-600 px-1 py-0.5 text-[9px] font-bold text-white shadow">
                                  {countOnStage}
                                </span>
                              )}

                              <div className="absolute right-1 top-1 z-10 flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                                <button
                                  type="button"
                                  title="เปลี่ยนชื่อรูปภาพ"
                                  onClick={(e) => handleStartRenameAsset(e, asset)}
                                  className="rounded bg-black/80 p-1 text-sky-300 hover:bg-sky-600 hover:text-white"
                                >
                                  <Pencil size={10} />
                                </button>
                                <button
                                  type="button"
                                  title="ลบรูปภาพนี้"
                                  disabled={deletingAssetId === asset.asset_id}
                                  onClick={(e) => handleDeleteAssetItem(e, asset)}
                                  className="rounded bg-black/80 p-1 text-red-400 hover:bg-red-600 hover:text-white"
                                >
                                  {deletingAssetId === asset.asset_id ? (
                                    <Loader2 size={10} className="animate-spin" />
                                  ) : (
                                    <Trash2 size={10} />
                                  )}
                                </button>
                              </div>

                              <div className="flex h-14 w-full items-center justify-center overflow-hidden rounded bg-black/30">
                                <img
                                  src={getAssetUrl(asset.file_path)}
                                  alt={asset.asset_name}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-full w-full object-contain transition group-hover:scale-105"
                                />
                              </div>

                              {isRenaming ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-1 flex items-center gap-0.5"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingAssetName}
                                    onChange={(e) =>
                                      setEditingAssetName(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        handleConfirmRenameAsset(e, asset.asset_id);
                                      } else if (e.key === 'Escape') {
                                        setEditingAssetId(null);
                                      }
                                    }}
                                    className="min-w-0 flex-1 rounded bg-black/80 px-1 py-0.5 text-[10px] text-white outline-none ring-1 ring-purple-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      handleConfirmRenameAsset(e, asset.asset_id)
                                    }
                                    className="rounded bg-emerald-600 p-0.5 text-white hover:bg-emerald-500"
                                  >
                                    <Check size={10} />
                                  </button>
                                </div>
                              ) : (
                                <span className="mt-1 truncate text-[10px] font-medium text-gray-200">
                                  {asset.asset_name}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {characters.length > 0 && (
                      <div className="mt-3 border-t border-white/10 pt-2.5">
                        <span className="mb-1.5 block text-[10px] font-semibold text-gray-400">
                          ตัวละครแยกสีหน้า ({characters.length})
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {characters.map((c) => {
                            const defExp =
                              c.expressions?.find((ex) => ex.is_default) ||
                              c.expressions?.[0];
                            if (!defExp) return null;
                            return (
                              <button
                                key={c.character_id}
                                type="button"
                                onClick={() =>
                                  addCharacterToStage({
                                    name: c.character_name,
                                    characterId: c.character_id,
                                    expressionId: defExp.expression_id,
                                  })
                                }
                                className="flex flex-col overflow-hidden rounded-lg border border-white/10 bg-[#191928] p-1 text-left hover:border-purple-400"
                              >
                                <div className="flex h-14 w-full items-center justify-center rounded bg-black/30">
                                  <img
                                    src={getAssetUrl(defExp.file_path)}
                                    alt={c.character_name}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-full w-full object-contain"
                                  />
                                </div>
                                <span className="mt-1 truncate text-[10px] text-purple-200">
                                  + {c.character_name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(canvaTab === 'background' || canvaTab === 'all') && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-gray-400">
                        ฉากหลัง ({backgroundAssets.length})
                      </span>
                      {activeData.backgroundAssetId && (
                        <button
                          type="button"
                          onClick={() =>
                            activeNode &&
                            onUpdateNode(activeNode.id, {
                              backgroundAssetId: null,
                              backgroundUrl: '',
                            })
                          }
                          className="text-[10px] text-red-400 hover:underline"
                        >
                          ล้างฉาก
                        </button>
                      )}
                    </div>

                    {backgroundAssets.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCanvaTab('background');
                          fileInputRef.current?.click();
                        }}
                        className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3 text-gray-400 transition hover:border-sky-400 hover:text-sky-200"
                      >
                        <Upload size={16} className="text-sky-400" />
                        <span className="text-[11px]">อัปโหลดฉากหลัง</span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {backgroundAssets.map((bg) => {
                          const isUsed =
                            Number(activeData.backgroundAssetId) ===
                            Number(bg.asset_id);
                          const isRenaming = editingAssetId === bg.asset_id;

                          return (
                            <div
                              key={bg.asset_id}
                              onClick={() =>
                                handleSelectCanvaBackgroundAsset(bg)
                              }
                              className={`group relative cursor-pointer overflow-hidden rounded-lg border bg-[#191928] text-left transition ${
                                isUsed
                                  ? 'border-sky-500 ring-1 ring-sky-500/40'
                                  : 'border-white/10 hover:border-sky-400'
                              }`}
                            >
                              <div className="absolute right-1 top-1 z-10 flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                                <button
                                  type="button"
                                  title="เปลี่ยนชื่อฉากหลัง"
                                  onClick={(e) => handleStartRenameAsset(e, bg)}
                                  className="rounded bg-black/80 p-1 text-sky-300 hover:bg-sky-600 hover:text-white"
                                >
                                  <Pencil size={10} />
                                </button>
                                <button
                                  type="button"
                                  title="ลบรูปภาพนี้"
                                  disabled={deletingAssetId === bg.asset_id}
                                  onClick={(e) => handleDeleteAssetItem(e, bg)}
                                  className="rounded bg-black/80 p-1 text-red-400 hover:bg-red-600 hover:text-white"
                                >
                                  {deletingAssetId === bg.asset_id ? (
                                    <Loader2 size={10} className="animate-spin" />
                                  ) : (
                                    <Trash2 size={10} />
                                  )}
                                </button>
                              </div>

                              <img
                                src={getAssetUrl(bg.file_path)}
                                alt={bg.asset_name}
                                loading="lazy"
                                decoding="async"
                                className="h-12 w-full object-cover transition group-hover:scale-105"
                              />

                              {isRenaming ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center gap-0.5 px-1 py-1"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingAssetName}
                                    onChange={(e) =>
                                      setEditingAssetName(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        handleConfirmRenameAsset(e, bg.asset_id);
                                      } else if (e.key === 'Escape') {
                                        setEditingAssetId(null);
                                      }
                                    }}
                                    className="min-w-0 flex-1 rounded bg-black/80 px-1 py-0.5 text-[10px] text-white outline-none ring-1 ring-sky-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      handleConfirmRenameAsset(e, bg.asset_id)
                                    }
                                    className="rounded bg-emerald-600 p-0.5 text-white hover:bg-emerald-500"
                                  >
                                    <Check size={10} />
                                  </button>
                                </div>
                              ) : (
                                <span className="block truncate px-1.5 py-1 text-[10px] text-gray-200">
                                  {bg.asset_name}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>

        <section className="flex h-full min-w-[300px] flex-1 flex-col overflow-hidden border-r border-white/10 bg-[#0d0d17] p-3">
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Sparkles size={15} className="shrink-0 text-purple-400" />
              <h2 className="truncate text-xs font-semibold text-white">
                เวทีพรีวิวฉาก
              </h2>
              {selectedStageChar && (
                <span className="hidden truncate rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] text-purple-200 md:inline">
                  {selectedStageChar.name} • {selectedStageChar.scale ?? 100}%
                  {selectedStageChar.rotate ? ` • ${selectedStageChar.rotate}°` : ''}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHideStageOverlay((prev) => !prev)}
                title="ซ่อน/แสดงกล่องข้อความบนเวทีชั่วคราว"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition ${
                  hideStageOverlay
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                    : 'border-white/15 bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                {hideStageOverlay ? <Eye size={12} /> : <EyeOff size={12} />}
                <span className="hidden xl:inline">
                  {hideStageOverlay ? 'แสดงกล่องข้อความ' : 'ซ่อนกล่องข้อความ'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRightPanelOpen((prev) => !prev)}
                title={rightPanelOpen ? 'พับเก็บแผงบทนิยายด้านขวา (ขยายเวที)' : 'เปิดแผงบทนิยายด้านขวา'}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-gray-200 transition hover:bg-white/10"
              >
                {rightPanelOpen ? (
                  <>
                    <PanelRightClose size={13} />
                    <span className="hidden xl:inline">พับแผงขวา</span>
                  </>
                ) : (
                  <>
                    <PanelRightOpen size={13} />
                    <span>เปิดแผงบทนิยาย</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {canHaveCharacters && stageCharacters.length > 0 && (
            <div className="mb-2 shrink-0 rounded-xl border border-white/10 bg-[#161624] px-2.5 py-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-semibold text-gray-400">
                    ในฉาก ({stageCharacters.length}):
                  </span>
                  {stageCharacters.map((c) => {
                    const isSel = c.id === selectedStageCharId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedStageCharId(c.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                          isSel
                            ? 'border-purple-500 bg-purple-600/30 text-white'
                            : 'border-white/10 bg-[#10101b] text-gray-300 hover:border-white/25'
                        }`}
                      >
                        <span className="max-w-[75px] truncate">
                          {c.name || 'ตัวละคร'}
                        </span>
                        {c.isSpeaking && (
                          <span className="rounded bg-emerald-500/20 px-1 text-[9px] text-emerald-300">
                            {activeType === 'choice' ? 'ถาม' : 'พูด'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedStageChar && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setStageCharAsSpeaker(selectedStageChar)}
                      title={
                        activeType === 'choice'
                          ? 'ตั้งตัวละครนี้เป็นผู้ถาม'
                          : 'ตั้งตัวละครนี้เป็นผู้พูด'
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] transition ${
                        selectedStageChar.isSpeaking
                          ? 'border-emerald-500 bg-emerald-600/25 text-emerald-200'
                          : 'border-white/15 text-gray-300 hover:bg-white/10'
                      }`}
                    >
                      <Mic size={11} />
                      <span className="hidden md:inline">
                        {activeType === 'choice' ? 'เป็นผู้ถาม' : 'เป็นผู้พูด'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const nextList = stageCharacters.map((c) =>
                          c.id === selectedStageChar.id
                            ? { ...c, flip: !c.flip }
                            : c
                        );
                        updateStageCharacters(activeNode.id, nextList);
                      }}
                      title="พลิกซ้าย-ขวา"
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] transition ${
                        selectedStageChar.flip
                          ? 'border-purple-500 bg-purple-600/30 text-purple-200'
                          : 'border-white/15 text-gray-300 hover:bg-white/10'
                      }`}
                    >
                      <FlipHorizontal size={11} />
                    </button>

                    <button
                      type="button"
                      onClick={() => removeStageChar(selectedStageChar.id)}
                      title="เอาตัวละครนี้ออกจากฉาก"
                      className="rounded-md border border-red-500/30 p-1 text-red-400 hover:bg-red-500/15"
                    >
                      <X size={11} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setCharBarExpanded((prev) => !prev)}
                      title={charBarExpanded ? 'ย่อเหลือบรรทัดเดียว' : 'ขยายแถบแก้ไขชื่อ/ขนาด'}
                      className="inline-flex items-center gap-0.5 rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-purple-200 hover:bg-white/15"
                    >
                      <span>{charBarExpanded ? 'ย่อ' : 'ปรับ'}</span>
                      {charBarExpanded ? (
                        <ChevronUp size={11} />
                      ) : (
                        <ChevronDown size={11} />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {charBarExpanded && selectedStageChar && (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-gray-400">ชื่อ:</span>
                    <input
                      type="text"
                      value={selectedStageChar.name || ''}
                      onChange={(e) =>
                        handleRenameStageChar(
                          selectedStageChar.id,
                          e.target.value
                        )
                      }
                      placeholder="ชื่อตัวละคร"
                      className="w-24 rounded-md border border-white/15 bg-[#10101b] px-2 py-0.5 text-xs font-semibold text-purple-200 outline-none focus:border-purple-500"
                    />
                  </div>

                  <div className="flex min-w-[110px] flex-1 items-center gap-1.5">
                    <Maximize2 size={11} className="shrink-0 text-purple-400" />
                    <input
                      type="range"
                      min={25}
                      max={220}
                      value={selectedStageChar.scale ?? 100}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const nextList = stageCharacters.map((c) =>
                          c.id === selectedStageChar.id
                            ? { ...c, scale: val }
                            : c
                        );
                        updateStageCharacters(activeNode.id, nextList);
                      }}
                      className="w-full accent-purple-500"
                    />
                    <span className="w-8 text-right font-mono text-[10px] text-purple-300">
                      {selectedStageChar.scale ?? 100}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const nextList = stageCharacters.map((c) =>
                          c.id === selectedStageChar.id
                            ? { ...c, scale: 100, rotate: 0, flip: false }
                            : c
                        );
                        updateStageCharacters(activeNode.id, nextList);
                      }}
                      title="รีเซ็ตขนาดและการหมุน"
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10px] text-gray-300 hover:bg-white/10"
                    >
                      <RotateCcw size={10} />
                      รีเซ็ต
                    </button>

                    {stageCharacters.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          bringStageCharToFront(selectedStageChar.id)
                        }
                        title="นำตัวละครนี้มาอยู่ด้านหน้า"
                        className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10px] text-gray-300 hover:bg-white/10"
                      >
                        <BringToFront size={10} />
                        หน้าสุด
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
            <div
              key={`stage-${activeNodeId}-${effectPulseKey}`}
              ref={stageRef}
              className={`relative aspect-video max-h-full w-full max-w-4xl select-none overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-[#251a40] to-[#10101c] shadow-2xl transition-all duration-200 ${
                activeData.screenShake ? 'animate-vn-shake' : ''
              }`}
            >
              {currentStageState.bgUrl ? (
                <img
                  src={currentStageState.bgUrl}
                  alt="ฉากหลัง"
                  decoding="async"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-gray-500">
                  คลิกรูปตัวละครจากแถบซ้ายมือเพื่อเพิ่มลงฉาก
                </div>
              )}

              {stageCharacters.map((charItem, index) => {
                const imgUrl = resolveStageCharacterUrl(
                  charItem,
                  localAssets,
                  characters
                );
                if (!imgUrl) return null;

                const isCharSelected = charItem.id === selectedStageCharId;
                const isTransformingThis = transformSession?.charId === charItem.id;
                const hasMultiple = stageCharacters.length > 1;
                const isDimmed = hasMultiple && !charItem.isSpeaking;
                const rotateDeg = charItem.rotate ?? 0;
                const shouldBounce =
                  Boolean(activeData.charBounce) &&
                  (charItem.isSpeaking || stageCharacters.length === 1);

                return (
                  <div
                    key={`${charItem.id}-${shouldBounce ? effectPulseKey : 'static'}`}
                    ref={(el) => {
                      charBoxRefs.current[charItem.id] = el;
                    }}
                    onMouseDown={(e) => handleCharacterMoveDown(e, charItem)}
                    onTouchStart={(e) => handleCharacterMoveDown(e, charItem)}
                    style={{
                      left: `${charItem.x ?? 50}%`,
                      bottom: `${charItem.y ?? 0}%`,
                      zIndex: isCharSelected ? 25 : 10 + index,
                      transform: `translate3d(-50%, 0, 0) scale(${
                        (charItem.scale ?? 100) / 100
                      }) rotate(${rotateDeg}deg)`,
                      transformOrigin: 'bottom center',
                    }}
                    title={`คลิกลากเพื่อย้าย ${charItem.name}`}
                    className={`group absolute flex h-[86%] cursor-grab items-end justify-center transition-[filter] duration-150 will-change-transform active:cursor-grabbing ${
                      isCharSelected
                        ? 'ring-2 ring-purple-400'
                        : 'hover:ring-1 hover:ring-white/50'
                    } ${isDimmed ? 'brightness-75' : 'brightness-100'} ${
                      shouldBounce ? 'animate-vn-bounce' : ''
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={charItem.name}
                      decoding="async"
                      draggable={false}
                      style={{
                        transform: charItem.flip ? 'scaleX(-1)' : 'none',
                      }}
                      className="h-full max-w-none object-contain object-bottom"
                    />

                    {isCharSelected && (
                      <>
                        <div
                          onMouseDown={(e) => handleRotatePointerDown(e, charItem)}
                          onTouchStart={(e) => handleRotatePointerDown(e, charItem)}
                          title="ลากเพื่อหมุนตัวละคร"
                          className="absolute -top-9 left-1/2 z-30 flex -translate-x-1/2 cursor-alias flex-col items-center"
                        >
                          <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-purple-400 bg-[#151525] text-purple-200 shadow-lg hover:scale-110 hover:bg-purple-600 hover:text-white">
                            <RotateCw size={12} />
                          </div>
                          <div className="h-3 w-0.5 bg-purple-400" />
                        </div>

                        <div
                          onMouseDown={(e) => handleResizePointerDown(e, charItem)}
                          onTouchStart={(e) => handleResizePointerDown(e, charItem)}
                          title="ลากมุมเพื่อย่อ/ขยาย"
                          className="absolute -left-2 -top-2 z-30 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-purple-500 bg-white shadow-md hover:scale-125"
                        />
                        <div
                          onMouseDown={(e) => handleResizePointerDown(e, charItem)}
                          onTouchStart={(e) => handleResizePointerDown(e, charItem)}
                          title="ลากมุมเพื่อย่อ/ขยาย"
                          className="absolute -right-2 -top-2 z-30 h-4 w-4 cursor-nesw-resize rounded-full border-2 border-purple-500 bg-white shadow-md hover:scale-125"
                        />
                        <div
                          onMouseDown={(e) => handleResizePointerDown(e, charItem)}
                          onTouchStart={(e) => handleResizePointerDown(e, charItem)}
                          title="ลากมุมเพื่อย่อ/ขยาย"
                          className="absolute -bottom-2 -left-2 z-30 h-4 w-4 cursor-nesw-resize rounded-full border-2 border-purple-500 bg-white shadow-md hover:scale-125"
                        />
                        <div
                          onMouseDown={(e) => handleResizePointerDown(e, charItem)}
                          onTouchStart={(e) => handleResizePointerDown(e, charItem)}
                          title="ลากมุมเพื่อย่อ/ขยาย"
                          className="absolute -bottom-2 -right-2 z-30 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-purple-500 bg-white shadow-md hover:scale-125"
                        />

                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            const nextList = stageCharacters.map((c) =>
                              c.id === charItem.id ? { ...c, flip: !c.flip } : c
                            );
                            updateStageCharacters(activeNode.id, nextList);
                          }}
                          title="พลิกกลับด้านซ้าย-ขวา"
                          className="absolute -right-2 top-3 z-30 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#141422]/95 text-purple-200 shadow-lg hover:bg-purple-600 hover:text-white"
                        >
                          <FlipHorizontal size={13} />
                        </button>
                      </>
                    )}

                    <div
                      className={`pointer-events-none absolute top-2 flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow transition ${
                        isCharSelected
                          ? 'bg-purple-600 text-white opacity-100'
                          : 'bg-black/80 text-gray-200 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Move size={10} />
                      {isTransformingThis && transformSession?.mode === 'rotate'
                        ? `${rotateDeg}°`
                        : isTransformingThis && transformSession?.mode === 'resize'
                        ? `${charItem.scale ?? 100}%`
                        : charItem.name}
                      {charItem.isSpeaking && hasMultiple ? ' 💬' : ''}
                    </div>
                  </div>
                );
              })}

              {!hideStageOverlay &&
                activeNode &&
                (activeType !== 'scene' || Boolean(activeData.sceneName?.trim())) && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-30 rounded-xl border border-white/15 bg-[#0f0f1a]/85 px-3.5 py-2 backdrop-blur-md">
                    {activeType === 'dialogue' && (
                      <>
                        <p
                          style={{
                            textAlign: activeData.textAlign || 'left',
                            color: activeData.speakerColor || '#d8b4fe',
                          }}
                          className="mb-0.5 text-xs font-bold"
                        >
                          {activeData.speaker || 'ผู้บรรยาย'}
                        </p>
                        <p
                          style={getDekDTextStyle(activeData)}
                          className={`line-clamp-2 whitespace-pre-wrap leading-snug ${getDekDTextSizeClass(
                            activeData.textSize
                          )}`}
                        >
                          {activeData.text || 'พิมพ์ข้อความบทพูดทางฝั่งขวา...'}
                        </p>
                      </>
                    )}

                    {activeType === 'scene' && (
                      <p className="text-center text-xs font-medium text-sky-200">
                        {activeData.sceneName}
                      </p>
                    )}

                    {activeType === 'choice' && (
                      <div className="text-center">
                        {activeData.question && (
                          <p className="mb-1 text-xs font-semibold text-amber-200">
                            {activeData.question}
                          </p>
                        )}
                        <div className="flex flex-wrap justify-center gap-1.5">
                          {(activeData.options || []).map((opt) => (
                            <span
                              key={opt.id}
                              className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-100"
                            >
                              {opt.text}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeType === 'ending' && (
                      <p className="text-center text-xs font-bold text-rose-300">
                        🏁 {activeData.endingName || 'จบบริบูรณ์'}
                      </p>
                    )}

                    {activeType === 'start' && (
                      <p className="text-center text-xs text-emerald-300">
                        ▶ จุดเริ่มต้นของตอนนี้
                      </p>
                    )}
                  </div>
                )}
            </div>
          </div>
        </section>

        {rightPanelOpen && (
          <section className="flex h-full w-[310px] shrink-0 flex-col overflow-hidden bg-[#09090f] p-3 md:w-[370px] xl:w-[440px]">
            {activeBranchMeta ? (
              <div className="mb-3 shrink-0 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-amber-200">
                    <CornerDownRight size={15} className="shrink-0 text-amber-400" />
                    <span>
                      เส้นทาง:{' '}
                      <strong className="text-white">
                        “{activeBranchMeta.option.text}”
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const parentChoiceId = activeBranchMeta.choiceNode.id;
                      setActiveBranch(null);
                      onSelectNode(parentChoiceId);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-black transition hover:bg-amber-400"
                  >
                    <ArrowLeft size={13} />
                    กลับเส้นหลัก
                  </button>
                </div>
              </div>
            ) : (
              <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-purple-500/15 px-2.5 py-1 text-xs font-bold text-purple-300">
                    <Home size={13} />
                    เส้นเรื่องหลัก
                  </span>
                  <span className="text-xs text-gray-400">
                    ({Math.max(0, visibleNodes.length - 1)} หน้า)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setRightPanelOpen(false)}
                  title="พับเก็บแผงบทนิยายด้านขวา"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-gray-400 hover:bg-white/10 hover:text-white"
                >
                  <PanelRightClose size={13} />
                  พับเก็บ
                </button>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {activeBranchMeta && visibleNodes.length === 0 && (
                <div className="mb-3 flex flex-col items-center justify-center rounded-2xl border border-dashed border-amber-500/40 bg-[#151522] p-5 text-center">
                  <p className="mb-1 text-sm font-semibold text-white">
                    เส้นทาง “{activeBranchMeta.option.text}” ยังว่างอยู่
                  </p>
                  <p className="mb-3.5 text-xs text-gray-400">
                    สร้างหน้าแรกของเส้นทางนี้ หรือเลือกวนกลับเส้นหลักด้านล่างได้เลย
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCreateFirstBranchNode('dialogue')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-500"
                    >
                      <MessageSquare size={13} /> + สร้างบทพูดแรก
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateFirstBranchNode('scene')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      <ImageIcon size={13} /> + เปลี่ยนฉาก
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pb-6">
                {visibleNodes.map((node, idx) => {
                  const d = node.data || {};
                  const nType = d.nodeType;
                  const isSelected = node.id === activeNode?.id;
                  const pageNumber = activeBranchMeta ? idx + 1 : idx;

                  const nodeChars =
                    nType === 'dialogue' || nType === 'choice'
                      ? getNodeStageCharacters(d)
                      : [];
                  const speakingChar =
                    nodeChars.find((c) => c.isSpeaking) || nodeChars[0] || null;
                  const avatarUrl = speakingChar
                    ? resolveStageCharacterUrl(
                        speakingChar,
                        localAssets,
                        characters
                      )
                    : null;

                  const hasCustomFormatting = Boolean(
                    d.textBold ||
                      d.textItalic ||
                      d.textUnderline ||
                      d.textStrike ||
                      (d.textAlign && d.textAlign !== 'left') ||
                      (d.textSize && d.textSize !== 'md') ||
                      (d.textColor && d.textColor !== '#f3f4f6')
                  );
                  const isFormatOpen = openFormatNodeId === node.id;
                  const isSpeakerColorOpen = openSpeakerColorNodeId === node.id;
                  const isTextColorOpen = openTextColorNodeId === node.id;

                  if (nType === 'start') {
                    return (
                      <div
                        key={node.id}
                        ref={(el) => {
                          nodeCardRefs.current[node.id] = el;
                        }}
                        onClick={() => onSelectNode(node.id)}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2 text-xs transition ${
                          isSelected
                            ? 'border-emerald-500/70 bg-emerald-500/10 text-emerald-200'
                            : 'border-white/10 bg-[#151522]/60 text-gray-400'
                        }`}
                      >
                        <span>▶ จุดเริ่มต้นของตอน</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInsertAfterCurrent(node.id, 'dialogue');
                          }}
                          className="rounded-lg bg-purple-600/80 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-purple-500"
                        >
                          + บทพูดแรก
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={node.id}
                      ref={(el) => {
                        nodeCardRefs.current[node.id] = el;
                      }}
                      onClick={() => onSelectNode(node.id)}
                      className={`rounded-2xl border p-3.5 transition ${
                        isSelected
                          ? 'border-purple-500/80 bg-[#181828] shadow-lg shadow-purple-950/30'
                          : 'border-white/10 bg-[#141420] hover:border-white/20'
                      }`}
                    >
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/10 text-[11px] font-bold text-gray-200">
                            {pageNumber}
                          </span>
                          <span className="text-xs font-semibold text-gray-300">
                            {nType === 'dialogue' && 'บทพูด / บรรยาย'}
                            {nType === 'scene' && 'เปลี่ยนฉาก'}
                            {nType === 'choice' && 'ทางเลือกผู้เล่น'}
                            {nType === 'ending' && 'ฉากจบ'}
                          </span>
                          {nodeChars.length > 1 && (
                            <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-200">
                              {nodeChars.length} ตัว
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMoveNodeOrder(node.id, 'up');
                            }}
                            disabled={activeBranchMeta ? idx === 0 : idx <= 1}
                            title="เลื่อนขึ้น"
                            className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                          >
                            <ChevronUp size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMoveNodeOrder(node.id, 'down');
                            }}
                            disabled={idx === visibleNodes.length - 1}
                            title="เลื่อนลง"
                            className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                          >
                            <ChevronDown size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCard(node.id, idx);
                            }}
                            title="ลบหน้านี้"
                            className="rounded p-1 text-gray-400 hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {nType === 'dialogue' && (
                        <div className="space-y-2">
                          {nodeChars.length > 1 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-gray-400">
                                คนพูด:
                              </span>
                              {nodeChars.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const nextList = nodeChars.map((item) => ({
                                      ...item,
                                      isSpeaking: item.id === c.id,
                                    }));
                                    updateStageCharacters(node.id, nextList, {
                                      speaker: c.name,
                                    });
                                    setSelectedStageCharId(c.id);
                                  }}
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                                    c.isSpeaking
                                      ? 'bg-purple-600 text-white'
                                      : 'bg-white/5 text-gray-300 hover:bg-white/15'
                                  }`}
                                >
                                  {c.name}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="relative flex items-center gap-1.5">
                            {avatarUrl ? (
                              <img
                                src={avatarUrl}
                                alt={d.speaker}
                                loading="lazy"
                                decoding="async"
                                className="h-8 w-8 shrink-0 rounded-full border border-purple-500/40 bg-black/40 object-cover object-top"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/30 text-gray-400">
                                <UserRound size={14} />
                              </div>
                            )}

                            <div className="flex min-w-0 flex-1 items-center rounded-lg border border-white/10 bg-[#0e0e18] pr-1.5 focus-within:border-purple-500">
                              <input
                                type="text"
                                value={d.speaker || ''}
                                style={{ color: d.speakerColor || '#d8b4fe' }}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextChars = nodeChars.map((c) =>
                                    c.isSpeaking ? { ...c, name: val } : c
                                  );
                                  updateStageCharacters(node.id, nextChars, {
                                    speaker: val,
                                  });
                                }}
                                placeholder="ชื่อผู้พูด / ผู้บรรยาย"
                                className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-xs font-bold outline-none"
                              />

                              <button
                                type="button"
                                title="เลือกสีชื่อ / โค้ดสี"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenTextColorNodeId(null);
                                  setOpenSpeakerColorNodeId(
                                    isSpeakerColorOpen ? null : node.id
                                  );
                                }}
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/25 transition hover:scale-110"
                                style={{
                                  backgroundColor: d.speakerColor || '#d8b4fe',
                                }}
                              />
                            </div>

                            <button
                              type="button"
                              title="สลับเป็นโหมดผู้บรรยาย (ซ่อนตัวละครชั่วคราว)"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateStageCharacters(node.id, [], {
                                  speaker: 'ผู้บรรยาย',
                                });
                              }}
                              className="shrink-0 rounded-lg border border-white/10 bg-[#0e0e18] px-2 py-1.5 text-[11px] text-gray-300 transition hover:border-purple-400 hover:text-white"
                            >
                              ผู้บรรยาย
                            </button>

                            {isSpeakerColorOpen && (
                              <div className="absolute right-0 top-10 z-30">
                                <CustomColorPalette
                                  label="สีชื่อผู้พูด"
                                  value={d.speakerColor || '#d8b4fe'}
                                  recentColors={recentColors}
                                  onSelectColor={(col) =>
                                    onUpdateNode(node.id, { speakerColor: col })
                                  }
                                  onSaveRecent={handleRememberColor}
                                  onClose={() => setOpenSpeakerColorNodeId(null)}
                                />
                              </div>
                            )}
                          </div>

                          <div className="relative rounded-xl border border-white/10 bg-[#0e0e18] focus-within:border-purple-500">
                            <textarea
                              ref={(el) => {
                                nodeTextareaRefs.current[node.id] = el;
                              }}
                              rows={isSelected ? 3 : 2}
                              value={d.text || ''}
                              style={getDekDTextStyle(d)}
                              onChange={(e) =>
                                onUpdateNode(node.id, { text: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  handleInsertAfterCurrent(node.id, 'dialogue');
                                }
                              }}
                              placeholder="พิมพ์บทพูดหรือบทบรรยาย... (Enter ขึ้นหน้าใหม่ / Shift+Enter ขึ้นบรรทัดใหม่)"
                              className={`w-full resize-none bg-transparent px-3 pb-7 pt-2.5 leading-relaxed outline-none ${getDekDTextSizeClass(
                                d.textSize
                              )}`}
                            />

                            <div className="absolute bottom-1.5 right-2 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenSpeakerColorNodeId(null);
                                  if (isFormatOpen) {
                                    setOpenFormatNodeId(null);
                                    setOpenTextColorNodeId(null);
                                  } else {
                                    setOpenFormatNodeId(node.id);
                                  }
                                }}
                                title="จัดรูปแบบตัวอักษร (ตัวหนา / เอียง / สี / ขนาด)"
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition ${
                                  isFormatOpen || hasCustomFormatting
                                    ? 'bg-purple-600/30 text-purple-200 ring-1 ring-purple-500/50'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-gray-200'
                                }`}
                              >
                                <Type size={11} />
                                <span>จัดรูปแบบ</span>
                                {hasCustomFormatting && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isFormatOpen && (
                            <div className="relative flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#0e0e18] p-2">
                              <button
                                type="button"
                                title="ตัวหนา (Bold)"
                                onClick={() =>
                                  onUpdateNode(node.id, { textBold: !d.textBold })
                                }
                                className={`rounded-md p-1.5 transition ${
                                  d.textBold
                                    ? 'bg-purple-600 text-white'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <Bold size={13} />
                              </button>

                              <button
                                type="button"
                                title="ตัวเอียง / ความคิดในใจ (Italic)"
                                onClick={() =>
                                  onUpdateNode(node.id, {
                                    textItalic: !d.textItalic,
                                  })
                                }
                                className={`rounded-md p-1.5 transition ${
                                  d.textItalic
                                    ? 'bg-purple-600 text-white'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <Italic size={13} />
                              </button>

                              <button
                                type="button"
                                title="ขีดเส้นใต้ (Underline)"
                                onClick={() =>
                                  onUpdateNode(node.id, {
                                    textUnderline: !d.textUnderline,
                                  })
                                }
                                className={`rounded-md p-1.5 transition ${
                                  d.textUnderline
                                    ? 'bg-purple-600 text-white'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <Underline size={13} />
                              </button>

                              <button
                                type="button"
                                title="ขีดฆ่า (Strikethrough)"
                                onClick={() =>
                                  onUpdateNode(node.id, {
                                    textStrike: !d.textStrike,
                                  })
                                }
                                className={`rounded-md p-1.5 transition ${
                                  d.textStrike
                                    ? 'bg-purple-600 text-white'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <Strikethrough size={13} />
                              </button>

                              <div className="mx-0.5 h-3.5 w-px bg-white/10" />

                              <button
                                type="button"
                                title="จัดชิดซ้าย"
                                onClick={() =>
                                  onUpdateNode(node.id, { textAlign: 'left' })
                                }
                                className={`rounded-md p-1.5 transition ${
                                  (d.textAlign || 'left') === 'left'
                                    ? 'bg-purple-600 text-white'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <AlignLeft size={13} />
                              </button>

                              <button
                                type="button"
                                title="จัดกึ่งกลาง"
                                onClick={() =>
                                  onUpdateNode(node.id, { textAlign: 'center' })
                                }
                                className={`rounded-md p-1.5 transition ${
                                  d.textAlign === 'center'
                                    ? 'bg-purple-600 text-white'
                                    : 'text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <AlignCenter size={13} />
                              </button>

                              <select
                                value={d.textSize || 'md'}
                                onChange={(e) =>
                                  onUpdateNode(node.id, {
                                    textSize: e.target.value,
                                  })
                                }
                                className="rounded-md border border-white/10 bg-[#171725] px-1.5 py-1 text-[11px] text-gray-200 outline-none focus:border-purple-500"
                              >
                                {TEXT_SIZES.map((sz) => (
                                  <option key={sz.value} value={sz.value}>
                                    {sz.label}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenTextColorNodeId(
                                    isTextColorOpen ? null : node.id
                                  );
                                }}
                                title="เลือกสีข้อความ / โค้ดสี"
                                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#171725] px-2 py-1 text-[11px] text-gray-200 hover:border-purple-400"
                              >
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-white/30"
                                  style={{
                                    backgroundColor: d.textColor || '#f3f4f6',
                                  }}
                                />
                                <span className="font-mono text-[10px] uppercase text-gray-300">
                                  {d.textColor || '#F3F4F6'}
                                </span>
                              </button>

                              {isTextColorOpen && (
                                <div className="absolute right-0 top-11 z-30">
                                  <CustomColorPalette
                                    label="สีข้อความบทพูด"
                                    value={d.textColor || '#f3f4f6'}
                                    recentColors={recentColors}
                                    onSelectColor={(col) =>
                                      onUpdateNode(node.id, { textColor: col })
                                    }
                                    onSaveRecent={handleRememberColor}
                                    onClose={() => setOpenTextColorNodeId(null)}
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {renderNodeAudioAndEffectPanel(node, d, true)}
                        </div>
                      )}

                      {nType === 'scene' && (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={d.sceneName || ''}
                            onChange={(e) =>
                              onUpdateNode(node.id, { sceneName: e.target.value })
                            }
                            placeholder="ข้อความบอกฉาก (เช่น ห้องเรียนตอนเย็น หรือเว้นว่างไว้)"
                            className="w-full rounded-xl border border-white/10 bg-[#0e0e18] px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                          />
                          <p className="text-[11px] text-gray-400">
                            * คลิกเลือกรูปภาพฉากหลังจากแถบซ้ายมือได้ทันที
                          </p>

                          {renderNodeAudioAndEffectPanel(node, d, false)}
                        </div>
                      )}

                      {nType === 'choice' && (
                        <div className="space-y-2.5">
                          {nodeChars.length > 1 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-gray-400">
                                คนถาม:
                              </span>
                              {nodeChars.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const nextList = nodeChars.map((item) => ({
                                      ...item,
                                      isSpeaking: item.id === c.id,
                                    }));
                                    updateStageCharacters(node.id, nextList);
                                    setSelectedStageCharId(c.id);
                                  }}
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                                    c.isSpeaking
                                      ? 'bg-amber-500 text-black font-bold'
                                      : 'bg-white/5 text-gray-300 hover:bg-white/15'
                                  }`}
                                >
                                  {c.name}
                                </button>
                              ))}
                            </div>
                          )}

                          <input
                            type="text"
                            value={d.question || ''}
                            onChange={(e) =>
                              onUpdateNode(node.id, { question: e.target.value })
                            }
                            placeholder="ข้อความคำถามบนหน้าจอ (เว้นว่างได้)..."
                            className="w-full rounded-xl border border-white/10 bg-[#0e0e18] px-3 py-2 text-xs font-medium text-amber-200 outline-none focus:border-amber-500"
                          />

                          <div className="space-y-2">
                            {(d.options || []).map((opt, optIdx) => {
                              const optNodes = getNodesForOption(node.id, opt.id);
                              const branchCount = optNodes.length;

                              let mergedTargetNode = null;
                              if (optNodes.length > 0) {
                                const lastOptNode = optNodes[optNodes.length - 1];
                                const mEdge = edges.find(
                                  (e) =>
                                    e.source === lastOptNode.id &&
                                    (e.sourceHandle || 'default') === 'default' &&
                                    mainNodeIds.has(e.target)
                                );
                                if (mEdge) {
                                  mergedTargetNode = mainNodes.find(
                                    (item) => item.id === mEdge.target
                                  );
                                }
                              } else {
                                const dEdge = edges.find(
                                  (e) =>
                                    e.source === node.id &&
                                    e.sourceHandle === opt.id &&
                                    mainNodeIds.has(e.target)
                                );
                                if (dEdge) {
                                  mergedTargetNode = mainNodes.find(
                                    (item) => item.id === dEdge.target
                                  );
                                }
                              }

                              return (
                                <div
                                  key={opt.id}
                                  className="space-y-2 rounded-xl border border-amber-500/20 bg-[#0e0e18] p-2.5"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-bold text-amber-400">
                                      #{optIdx + 1}
                                    </span>
                                    <input
                                      type="text"
                                      value={opt.text}
                                      onChange={(e) => {
                                        const nextOpts = (d.options || []).map(
                                          (item) =>
                                            item.id === opt.id
                                              ? { ...item, text: e.target.value }
                                              : item
                                        );
                                        onUpdateNode(node.id, { options: nextOpts });
                                      }}
                                      placeholder="ข้อความปุ่มตัวเลือก"
                                      className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#171725] px-2.5 py-1 text-xs text-white outline-none focus:border-amber-500"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onRemoveChoiceOption(node.id, opt.id)
                                      }
                                      title="ลบตัวเลือกนี้"
                                      className="p-1 text-red-400 hover:text-red-300"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveBranch({
                                          choiceNodeId: node.id,
                                          optionId: opt.id,
                                        });
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500 hover:text-black"
                                    >
                                      <FolderOpen size={13} />
                                      {branchCount > 0
                                        ? `เขียนเส้นเรื่องข้อนี้ (${branchCount} หน้า)`
                                        : 'เขียนเส้นเรื่องข้อนี้'}
                                    </button>

                                    {mergedTargetNode && (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                                        <Repeat size={10} />
                                        วนกลับ:{' '}
                                        {mergedTargetNode.data?.text?.slice(0, 12) ||
                                          mergedTargetNode.data?.sceneName?.slice(
                                            0,
                                            12
                                          ) ||
                                          'เส้นหลัก'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateNode(node.id, {
                                options: [
                                  ...(d.options || []),
                                  { id: randomUUID(), text: 'ตัวเลือกใหม่' },
                                ],
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                          >
                            <Plus size={13} />
                            เพิ่มตัวเลือก
                          </button>
                        </div>
                      )}

                      {nType === 'ending' && (
                        <input
                          type="text"
                          value={d.endingName || ''}
                          onChange={(e) =>
                            onUpdateNode(node.id, { endingName: e.target.value })
                          }
                          placeholder="ชื่อฉากจบ (เช่น จบแบบที่ 1: รักนิรันดร์)"
                          className="w-full rounded-xl border border-white/10 bg-[#0e0e18] px-3 py-2 text-xs font-semibold text-rose-200 outline-none focus:border-rose-500"
                        />
                      )}

                      {isSelected && nType !== 'ending' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
                          <span className="text-[10px] text-gray-500">เพิ่มต่อ:</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInsertAfterCurrent(node.id, 'dialogue');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-purple-500/40 bg-purple-600/20 px-2 py-1 text-[11px] font-medium text-purple-200 transition hover:bg-purple-600 hover:text-white"
                          >
                            <MessageSquare size={11} /> บทพูด
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInsertAfterCurrent(node.id, 'scene');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] text-sky-300 transition hover:bg-sky-600/30"
                          >
                            <ImageIcon size={11} /> ฉาก
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInsertAfterCurrent(node.id, 'choice');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300 transition hover:bg-amber-600/30"
                          >
                            <GitBranch size={11} /> ทางเลือก
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInsertAfterCurrent(node.id, 'ending');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 transition hover:bg-rose-600/30"
                          >
                            <Flag size={11} /> ฉากจบ
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {activeBranchMeta &&
                  visibleNodes[visibleNodes.length - 1]?.data?.nodeType !==
                    'ending' && (
                    <div className="mt-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <Repeat size={14} />
                        เมื่อเล่นจบเส้นทาง “{activeBranchMeta.option.text}” แล้วให้ทำอะไรต่อ?
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={activeBranchMeta.mergeTargetId || ''}
                          onChange={(e) =>
                            handleSetBranchMergeTarget(e.target.value)
                          }
                          className="min-w-[180px] flex-1 rounded-xl border border-emerald-500/30 bg-[#0e0e18] px-3 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
                        >
                          <option value="">
                            -- เลือกจุดที่จะวนกลับเข้าเส้นเรื่องหลัก --
                          </option>
                          {mainNodes.map((targetNode, mainIdx) => {
                            if (
                              targetNode.id === activeBranchMeta.choiceNode.id ||
                              targetNode.data?.nodeType === 'start'
                            ) {
                              return null;
                            }
                            const label =
                              targetNode.data?.text?.slice(0, 26) ||
                              targetNode.data?.sceneName?.slice(0, 26) ||
                              targetNode.data?.speaker ||
                              targetNode.data?.endingName ||
                              'หน้าเนื้อเรื่อง';
                            return (
                              <option key={targetNode.id} value={targetNode.id}>
                                วนกลับไปเส้นหลัก หน้าที่ {mainIdx} : {label}
                              </option>
                            );
                          })}
                        </select>

                        {visibleNodes.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              handleInsertAfterCurrent(
                                visibleNodes[visibleNodes.length - 1].id,
                                'ending'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500 hover:text-white"
                          >
                            <Flag size={13} /> จบที่เส้นทางนี้เลย
                          </button>
                        )}
                      </div>
                    </div>
                  )}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}