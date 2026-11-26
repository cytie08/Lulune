import LoadingState from "../components/ui/LoadingState";
import { useToast } from "../components/ui/ToastProvider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  useUpdateNodeInternals,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowLeft,
  Save,
  Eye,
  Workflow,
  PenTool,
  AlertCircle,
  LayoutGrid,
} from "lucide-react";
import { getMyGame } from "../api/games";
import { getStoryGraph, saveStoryGraph } from "../api/story";
import NodePalette from "../components/editor/NodePalette";
import StoryNode from "../components/editor/StoryNode";
import NodeProperties from "../components/editor/NodeProperties";
import DekDCanvaEditor from "../components/editor/DekDCanvaEditor";
import StoryPreview from "../components/editor/StoryPreview";
import { randomUUID } from "../components/editor/uuid";
import { getAssets } from "../api/assets";
import { getCharacters } from "../api/characters";

const nodeTypes = {
  story: StoryNode,
};

const initialData = {
  start: { label: "เริ่มต้น" },
  dialogue: {
    speaker: "ผู้บรรยาย",
    text: "",
    charX: 50,
    charY: 0,
    charScale: 100,
    textBold: false,
    textItalic: false,
    textUnderline: false,
    textStrike: false,
    textColor: "#f3f4f6",
    textSize: "md",
    textAlign: "left",
  },
  choice: { question: "คุณจะเลือกทำอะไร?", options: [] },
  scene: { sceneName: "", backgroundUrl: "" },
  ending: { endingName: "จบบริบูรณ์" },
};

const toFlowNode = (node) => ({
  id: String(node.id),
  type: "story",
  position: node.position,
  data: {
    ...node.data,
    nodeType: node.type,
  },
});

const toApiNode = (node) => {
  const { nodeType, ...data } = node.data;
  return {
    id: String(node.id),
    type: nodeType,
    position: node.position,
    data,
  };
};

// จัดเรียงตำแหน่งกล่องโหนดตามเส้นทางจริง แยกกิ่งตัวเลือกบน-ล่างอัตโนมัติ
function autoLayoutNodes(nodes, edges) {
  if (!nodes || nodes.length === 0) return nodes;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const startNode =
    nodes.find((n) => n.data?.nodeType === "start") || nodes[0];

  const colMap = new Map();
  const rowMap = new Map();
  const occupiedRows = new Map();

  const claimRow = (col, preferredRow) => {
    if (!occupiedRows.has(col)) occupiedRows.set(col, new Set());
    const used = occupiedRows.get(col);
    let r = preferredRow;
    while (used.has(r)) {
      r += 1;
    }
    used.add(r);
    return r;
  };

  const getOrderedOutgoing = (node) => {
    const out = edges.filter((e) => e.source === node.id);
    if (node.data?.nodeType === "choice" && Array.isArray(node.data.options)) {
      const optOrder = new Map(
        node.data.options.map((opt, idx) => [opt.id, idx])
      );
      return out
        .filter((e) => optOrder.has(e.sourceHandle))
        .sort(
          (a, b) =>
            (optOrder.get(a.sourceHandle) ?? 99) -
            (optOrder.get(b.sourceHandle) ?? 99)
        );
    }
    return out;
  };

  const visited = new Set();

  const layoutDfs = (nodeId, col, preferredRow) => {
    const node = nodeMap.get(nodeId);
    if (!node) return;

    if (visited.has(nodeId)) {
      const prevCol = colMap.get(nodeId) ?? 0;
      if (col > prevCol) {
        const shift = col - prevCol;
        const shiftSubtree = (id, seen = new Set()) => {
          if (seen.has(id)) return;
          seen.add(id);
          colMap.set(id, (colMap.get(id) ?? 0) + shift);
          const nexts = getOrderedOutgoing(nodeMap.get(id));
          for (const e of nexts) {
            if (visited.has(e.target)) shiftSubtree(e.target, seen);
          }
        };
        shiftSubtree(nodeId);
      }
      return;
    }

    visited.add(nodeId);
    const assignedRow = claimRow(col, preferredRow);
    colMap.set(nodeId, col);
    rowMap.set(nodeId, assignedRow);

    const outgoing = getOrderedOutgoing(node);
    if (outgoing.length === 0) return;

    if (outgoing.length === 1) {
      layoutDfs(outgoing[0].target, col + 1, assignedRow);
    } else {
      const startOffset = -Math.floor((outgoing.length - 1) / 2);
      outgoing.forEach((edge, idx) => {
        layoutDfs(edge.target, col + 1, assignedRow + startOffset + idx);
      });
    }
  };

  layoutDfs(startNode.id, 0, 0);

  let unvisitedRow = (occupiedRows.get(0)?.size || 1) + 1;
  for (const node of nodes) {
    if (!visited.has(node.id)) {
      layoutDfs(node.id, 0, unvisitedRow);
      unvisitedRow += 1;
    }
  }

  let minRow = 0;
  for (const r of rowMap.values()) {
    if (r < minRow) minRow = r;
  }

  const X_GAP = 290;
  const Y_GAP = 210;

  return nodes.map((node) => {
    const c = colMap.get(node.id) ?? 0;
    const r = (rowMap.get(node.id) ?? 0) - minRow;
    return {
      ...node,
      position: {
        x: 80 + c * X_GAP,
        y: 100 + r * Y_GAP,
      },
    };
  });
}

function validateStory(nodes, edges) {
  const starts = nodes.filter((node) => node.data.nodeType === "start");
  if (starts.length !== 1) {
    return "เนื้อเรื่องต้องมีจุดเริ่มต้น (Start) เพียง 1 จุดเท่านั้น";
  }

  const nodeIds = new Set(nodes.map((node) => node.id));
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      return "พบเส้นเชื่อมต่อที่อ้างอิงถึงโหนดที่ถูกลบไปแล้ว";
    }
  }
  return null;
}

function StoryEditorContent() {
  const { notify } = useToast();
  const { gameId, chapterId } = useParams();

  const [game, setGame] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [assets, setAssets] = useState([]);
  const [characters, setCharacters] = useState([]);

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [mode, setMode] = useState("script");
  const [preview, setPreview] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const updateNodeInternals = useUpdateNodeInternals();

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const [gameData, graph, assetData, characterData] = await Promise.all([
          getMyGame(gameId),
          getStoryGraph(chapterId),
          getAssets(gameId),
          getCharacters(gameId),
        ]);

        if (!active) return;

        setGame(gameData);
        setAssets(assetData);
        setCharacters(characterData);

        const seenNodeIds = new Set();
        let loadedNodes = (graph.nodes || [])
          .map(toFlowNode)
          .filter((n) => {
            if (!n.id || seenNodeIds.has(n.id)) return false;
            seenNodeIds.add(n.id);
            return true;
          });

        if (loadedNodes.length === 0) {
          loadedNodes = [
            {
              id: randomUUID(),
              type: "story",
              position: { x: 80, y: 120 },
              data: { label: "เริ่มต้น", nodeType: "start" },
            },
          ];
          setDirty(true);
        } else {
          setDirty(false);
        }

        const nodeTypeMap = new Map(
          loadedNodes.map((n) => [n.id, n.data?.nodeType])
        );
        const validIds = new Set(loadedNodes.map((n) => n.id));
        const seenEdgeIds = new Set();

        const cleanEdges = (graph.edges || [])
          .filter((edge) => {
            const sourceId = String(edge.source);
            const targetId = String(edge.target);
            if (!validIds.has(sourceId) || !validIds.has(targetId)) {
              return false;
            }
            if (
              nodeTypeMap.get(sourceId) === "choice" &&
              (edge.sourceHandle || "default") === "default"
            ) {
              return false;
            }
            const edgeKey = `${sourceId}:${edge.sourceHandle || "default"}`;
            if (seenEdgeIds.has(edgeKey)) return false;
            seenEdgeIds.add(edgeKey);
            return true;
          })
          .map((edge) => ({
            ...edge,
            id: String(edge.id || randomUUID()),
            source: String(edge.source),
            target: String(edge.target),
            type: "smoothstep",
          }));

        setNodes(loadedNodes);
        setEdges(cleanEdges);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message || "ไม่สามารถโหลดข้อมูลบทเรื่องได้"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [gameId, chapterId]);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId),
    [nodes, selectedNodeId]
  );

  const handleAutoLayout = useCallback(
    (markDirty = true) => {
      setNodes((currentNodes) => autoLayoutNodes(currentNodes, edges));
      if (markDirty) setDirty(true);
    },
    [edges]
  );

  const handleSwitchMode = (nextMode) => {
    if (nextMode === "visual") {
      setNodes((currentNodes) => autoLayoutNodes(currentNodes, edges));
    }
    setMode(nextMode);
  };

  const onNodesChange = useCallback((changes) => {
    setNodes((current) => applyNodeChanges(changes, current));
    if (
      changes.some((change) =>
        ["position", "remove", "add"].includes(change.type)
      )
    ) {
      setDirty(true);
    }
  }, []);

  const onEdgesChange = useCallback((changes) => {
    setEdges((current) => applyEdgeChanges(changes, current));
    if (changes.some((change) => ["remove", "add"].includes(change.type))) {
      setDirty(true);
    }
  }, []);

  const addNode = useCallback(
    (type) => {
      if (
        type === "start" &&
        nodes.some((node) => node.data.nodeType === "start")
      ) {
        setError("อนุญาตให้มีจุดเริ่มต้น (Start) ได้เพียง 1 จุดเท่านั้น");
        return;
      }

      const id = randomUUID();
      const data =
        type === "choice"
          ? {
              question: "คุณจะเลือกทำอะไร?",
              options: [
                { id: randomUUID(), text: "ตัวเลือกที่ 1" },
                { id: randomUUID(), text: "ตัวเลือกที่ 2" },
              ],
            }
          : { ...initialData[type] };

      const newNode = {
        id,
        type: "story",
        position: {
          x: 100 + (nodes.length % 4) * 280,
          y: 100 + Math.floor(nodes.length / 4) * 200,
        },
        data: {
          ...data,
          nodeType: type,
        },
      };

      setNodes((current) => [...current, newNode]);
      setSelectedNodeId(id);
      setDirty(true);
      setError("");
    },
    [nodes]
  );

  const insertNodeAfter = useCallback(
    (afterNodeId, type) => {
      const sourceNode = nodes.find((n) => n.id === afterNodeId);
      if (!sourceNode) return;

      const newId = randomUUID();
      const inheritedChar =
        type === "dialogue" && sourceNode.data?.nodeType === "dialogue"
          ? {
              characterId: sourceNode.data.characterId ?? null,
              expressionId: sourceNode.data.expressionId ?? null,
              speaker: sourceNode.data.speaker || "ผู้บรรยาย",
              charX: sourceNode.data.charX ?? 50,
              charY: sourceNode.data.charY ?? 0,
              charScale: sourceNode.data.charScale ?? 100,
              textColor: sourceNode.data.textColor || "#f3f4f6",
              textSize: sourceNode.data.textSize || "md",
              textAlign: sourceNode.data.textAlign || "left",
            }
          : {};

      const baseData =
        type === "choice"
          ? {
              question: "คุณจะเลือกทำอะไร?",
              options: [
                { id: randomUUID(), text: "ตัวเลือกที่ 1" },
                { id: randomUUID(), text: "ตัวเลือกที่ 2" },
              ],
            }
          : { ...initialData[type], ...inheritedChar };

      const newNode = {
        id: newId,
        type: "story",
        position: {
          x: (sourceNode.position?.x || 100) + 280,
          y: sourceNode.position?.y || 100,
        },
        data: {
          ...baseData,
          nodeType: type,
        },
      };

      const isFromChoice = sourceNode.data?.nodeType === "choice";

      let nextEdges = edges;
      if (!isFromChoice) {
        const oldOutgoing = edges.find(
          (e) =>
            e.source === afterNodeId &&
            (e.sourceHandle || "default") === "default"
        );
        const filtered = edges.filter((e) => e.id !== oldOutgoing?.id);

        nextEdges = [
          ...filtered,
          {
            id: randomUUID(),
            source: afterNodeId,
            target: newId,
            sourceHandle: "default",
            type: "smoothstep",
          },
        ];

        if (oldOutgoing && type !== "ending" && type !== "choice") {
          nextEdges.push({
            id: randomUUID(),
            source: newId,
            target: oldOutgoing.target,
            sourceHandle: "default",
            type: "smoothstep",
          });
        }
      }

      setNodes((currNodes) => {
        if (currNodes.some((n) => n.id === newId)) return currNodes;
        return autoLayoutNodes([...currNodes, newNode], nextEdges);
      });
      setEdges(nextEdges);

      setSelectedNodeId(newId);
      setDirty(true);
      setError("");
    },
    [nodes, edges]
  );

  const moveNodeOrder = useCallback(
    (nodeId, direction) => {
      const incoming = edges.find(
        (e) =>
          e.target === nodeId && (e.sourceHandle || "default") === "default"
      );
      const outgoing = edges.find(
        (e) =>
          e.source === nodeId && (e.sourceHandle || "default") === "default"
      );

      if (direction === "up" && incoming) {
        const prevId = incoming.source;
        const prevNode = nodes.find((n) => n.id === prevId);
        if (!prevNode || prevNode.data?.nodeType === "start") return;

        const prevIncoming = edges.find(
          (e) =>
            e.target === prevId && (e.sourceHandle || "default") === "default"
        );
        if (!prevIncoming) return;

        const rest = edges.filter(
          (e) =>
            e.id !== prevIncoming.id &&
            e.id !== incoming.id &&
            e.id !== outgoing?.id
        );
        const rebuilt = [
          ...rest,
          {
            id: randomUUID(),
            source: prevIncoming.source,
            target: nodeId,
            sourceHandle: "default",
            type: "smoothstep",
          },
          {
            id: randomUUID(),
            source: nodeId,
            target: prevId,
            sourceHandle: "default",
            type: "smoothstep",
          },
        ];
        if (outgoing) {
          rebuilt.push({
            id: randomUUID(),
            source: prevId,
            target: outgoing.target,
            sourceHandle: "default",
            type: "smoothstep",
          });
        }

        setEdges(rebuilt);
        setNodes((currNodes) => autoLayoutNodes(currNodes, rebuilt));
        setDirty(true);
      } else if (direction === "down" && outgoing) {
        moveNodeOrder(outgoing.target, "up");
      }
    },
    [edges, nodes]
  );

  const updateNode = useCallback(
    (nodeId, changes) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === nodeId
            ? { ...node, data: { ...node.data, ...changes } }
            : node
        )
      );
      updateNodeInternals(nodeId);
      setDirty(true);
    },
    [updateNodeInternals]
  );

  const removeOption = useCallback(
    (nodeId, optionId) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  options: (node.data.options || []).filter(
                    (option) => option.id !== optionId
                  ),
                },
              }
            : node
        )
      );
      setEdges((current) =>
        current.filter(
          (edge) => !(edge.source === nodeId && edge.sourceHandle === optionId)
        )
      );
      updateNodeInternals(nodeId);
      setDirty(true);
    },
    [updateNodeInternals]
  );

  const deleteNode = useCallback(
    (nodeId) => {
      const incoming = edges.filter((e) => e.target === nodeId);
      const outgoing = edges.find(
        (e) =>
          e.source === nodeId && (e.sourceHandle || "default") === "default"
      );

      const remaining = edges.filter(
        (edge) => edge.source !== nodeId && edge.target !== nodeId
      );
      if (outgoing && incoming.length > 0) {
        for (const inc of incoming) {
          remaining.push({
            id: randomUUID(),
            source: inc.source,
            target: outgoing.target,
            sourceHandle: inc.sourceHandle || "default",
            type: "smoothstep",
          });
        }
      }

      setEdges(remaining);
      setNodes((currNodes) =>
        autoLayoutNodes(
          currNodes.filter((node) => node.id !== nodeId),
          remaining
        )
      );

      setSelectedNodeId(null);
      setDirty(true);
    },
    [edges]
  );

  const connectNodes = useCallback(
    (connection) => {
      const sourceNode = nodes.find((node) => node.id === connection.source);
      const targetNode = nodes.find((node) => node.id === connection.target);

      if (
        !sourceNode ||
        !targetNode ||
        sourceNode.id === targetNode.id ||
        sourceNode.data.nodeType === "ending" ||
        targetNode.data.nodeType === "start"
      ) {
        return;
      }

      const handle = connection.sourceHandle || "default";
      if (
        sourceNode.data.nodeType === "choice" &&
        !sourceNode.data.options?.some((option) => option.id === handle)
      ) {
        return;
      }

      setEdges((current) => {
        const remaining = current.filter(
          (edge) =>
            !(
              edge.source === connection.source && edge.sourceHandle === handle
            )
        );
        return addEdge(
          {
            ...connection,
            id: randomUUID(),
            sourceHandle: handle,
            type: "smoothstep",
          },
          remaining
        );
      });
      setDirty(true);
    },
    [nodes]
  );

  const connectFromForm = useCallback(
    (source, sourceHandle, target) => {
      const remaining = edges.filter(
        (edge) =>
          !(edge.source === source && edge.sourceHandle === sourceHandle)
      );
      const nextEdges = !target
        ? remaining
        : [
            ...remaining,
            {
              id: randomUUID(),
              source,
              target,
              sourceHandle,
              type: "smoothstep",
            },
          ];

      setEdges(nextEdges);
      setNodes((currNodes) => autoLayoutNodes(currNodes, nextEdges));
      setDirty(true);
    },
    [edges]
  );

  const save = async () => {
    const uniqueMap = new Map();
    for (const n of nodes) {
      if (n.id && !uniqueMap.has(String(n.id))) {
        uniqueMap.set(String(n.id), n);
      }
    }
    const cleanNodes = Array.from(uniqueMap.values());
    const validIds = new Set(cleanNodes.map((n) => String(n.id)));

    const cleanEdges = edges
      .filter(
        (e) =>
          validIds.has(String(e.source)) && validIds.has(String(e.target))
      )
      .map((edge) => ({
        id: String(edge.id || randomUUID()),
        source: String(edge.source),
        target: String(edge.target),
        sourceHandle: edge.sourceHandle || "default",
      }));

    const validationError = validateStory(cleanNodes, cleanEdges);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const layoutedNodes = autoLayoutNodes(cleanNodes, cleanEdges);
      setNodes(layoutedNodes);
      setEdges(
        cleanEdges.map((edge) => ({
          ...edge,
          type: "smoothstep",
        }))
      );

      await saveStoryGraph(
        chapterId,
        layoutedNodes.map(toApiNode),
        cleanEdges
      );

      setDirty(false);
      setMessage("บันทึกเนื้อเรื่องเรียบร้อยแล้ว");
      notify("บันทึกเนื้อเรื่องเรียบร้อยแล้ว", "success");
    } catch (err) {
      setError(err.response?.data?.message || "ไม่สามารถบันทึกเนื้อเรื่องได้");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState message="กำลังโหลดหน้าแต่งเรื่อง..." fullPage />;
  }

  if (!game) {
    return (
      <div className="p-12 text-center text-red-400">
        {error || "ไม่พบข้อมูลเรื่อง"}
      </div>
    );
  }

  return (
    <main className="flex min-h-[calc(100dvh-73px)] min-w-0 flex-col bg-[#09090f] text-white">
      <header className="flex min-w-0 flex-col gap-4 border-b border-white/10 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <Link
            to={`/creator/games/${gameId}/chapters`}
            className="mb-1 inline-flex items-center gap-2 text-xs text-gray-400 hover:text-white"
          >
            <ArrowLeft size={14} />
            กลับไปหน้าจัดการตอน
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="break-words text-sm font-bold sm:text-base">
              {game.title} — ตอนที่ {chapterId}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] ${
                dirty
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-emerald-500/15 text-emerald-300"
              }`}
            >
              {dirty ? "● มีการแก้ไขที่ยังไม่บันทึก" : "✓ บันทึกล่าสุดแล้ว"}
            </span>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <button
            type="button"
            onClick={() => handleSwitchMode("script")}
            className={`flex min-w-0 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium sm:px-4 ${
              mode === "script"
                ? "bg-purple-600 text-white"
                : "bg-[#171725] text-gray-300 hover:text-white"
            }`}
          >
            <PenTool size={16} />
            เขียนบท & แต่งฉาก
          </button>

          <button
            type="button"
            onClick={() => handleSwitchMode("visual")}
            className={`flex min-w-0 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium sm:px-4 ${
              mode === "visual"
                ? "bg-purple-600 text-white"
                : "bg-[#171725] text-gray-300 hover:text-white"
            }`}
          >
            <Workflow size={16} />
            ผังเส้นทาง (Flow)
          </button>

          {mode === "visual" && (
            <button
              type="button"
              onClick={() => handleAutoLayout(true)}
              className="flex min-w-0 items-center justify-center gap-2 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3.5 py-2 text-sm text-purple-200 hover:bg-purple-500/20 sm:px-4"
            >
              <LayoutGrid size={16} />
              จัดเรียงผังอัตโนมัติ
            </button>
          )}

          <button
            type="button"
            onClick={() => setPreview(true)}
            className="flex min-w-0 items-center justify-center gap-2 rounded-lg border border-white/15 px-3.5 py-2 text-sm text-gray-200 hover:bg-white/10 sm:px-4"
          >
            <Eye size={16} />
            ทดลองเล่น
          </button>

          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="flex min-w-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? "กำลังบันทึก..." : "บันทึกตอน"}
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mx-4 mt-4 flex min-w-0 items-start gap-2 break-words rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {message && (
        <p role="status" className="mx-4 mt-4 break-words text-sm text-emerald-400">
          {message}
        </p>
      )}

      {mode === "script" ? (
        <DekDCanvaEditor
          gameId={gameId}
          nodes={nodes}
          edges={edges}
          assets={assets}
          characters={characters}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onUpdateNode={updateNode}
          onInsertNodeAfter={insertNodeAfter}
          onDeleteNode={deleteNode}
          onMoveNodeOrder={moveNodeOrder}
          onConnectChoice={connectFromForm}
          onRemoveChoiceOption={removeOption}
          onAssetUploaded={(newAsset) =>
            setAssets((prev) => [newAsset, ...prev])
          }
        />
      ) : (
        <div className="flex min-w-0 flex-1 flex-col lg:min-h-[650px] lg:flex-row">
          <div className="min-w-0 shrink-0 overflow-x-auto lg:overflow-visible">
            <NodePalette onAdd={addNode} />
          </div>

          <div className="relative h-[55dvh] min-h-[350px] min-w-0 flex-none overflow-hidden sm:h-[65dvh] lg:h-auto lg:min-h-[550px] lg:flex-1">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={connectNodes}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
              colorMode="dark"
              deleteKeyCode={null}
              className="bg-[#0d0d17]"
            >
              <Background color="#343044" gap={20} />
              <Controls />
              <MiniMap nodeColor="#8b5cf6" maskColor="rgba(0,0,0,0.6)" />
            </ReactFlow>
          </div>

          <div className="min-w-0 shrink-0 overflow-x-auto lg:overflow-visible">
            <NodeProperties
              node={selectedNode}
              onUpdate={updateNode}
              onDelete={deleteNode}
              onRemoveOption={removeOption}
              assets={assets}
              characters={characters}
            />
          </div>
        </div>
      )}

      {preview && (
        <StoryPreview
          nodes={nodes}
          edges={edges}
          assets={assets}
          characters={characters}
          onClose={() => setPreview(false)}
        />
      )}
    </main>
  );
}

export default function StoryEditor() {
  return (
    <ReactFlowProvider>
      <StoryEditorContent />
    </ReactFlowProvider>
  );
}