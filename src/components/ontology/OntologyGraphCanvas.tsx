import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CircleDashed,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Scan,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { MoodItem } from '../../types/mood';
import type {
  CertificationStatus,
  OntologyGraphNode,
  OntologyRelation,
  OntologyState,
  OntologyTerm,
} from '../../types/ontology';
import { computeOntologyGraphLayout } from '../../utils/ontologyLogic';

interface OntologyGraphCanvasProps {
  ontology: OntologyState;
  items: MoodItem[];
  isDark: boolean;
  onToggleCertification: (termId: string, next: CertificationStatus) => void;
  onMaterializeTerm: (term: OntologyTerm) => void;
  onOpenItemLightbox: (item: MoodItem) => void;
  onFocusItemOnBoard: (itemId: string) => void;
}

type GraphLayer = 'all' | 'semantic' | 'items';

export function OntologyGraphCanvas({
  ontology,
  items,
  isDark,
  onToggleCertification,
  onMaterializeTerm,
  onOpenItemLightbox,
  onFocusItemOnBoard,
}: OntologyGraphCanvasProps) {
  const [layer, setLayer] = useState<GraphLayer>('all');
  const [zoneFilter, setZoneFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedRelation, setSelectedRelation] = useState<OntologyRelation | null>(null);
  const [nodeOverrides, setNodeOverrides] = useState<Record<string, { x: number; y: number }>>({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | { kind: 'node'; nodeId: string; startX: number; startY: number; origX: number; origY: number; moved: boolean }
    | null
  >(null);

  const zones = useMemo(
    () => Array.from(new Set(ontology.terms.map((t) => t.zoneName))).sort(),
    [ontology.terms]
  );

  const baseGraph = useMemo(
    () => computeOntologyGraphLayout(ontology, items, layer, zoneFilter, searchQuery),
    [ontology, items, layer, zoneFilter, searchQuery]
  );

  const nodes = useMemo<OntologyGraphNode[]>(
    () =>
      baseGraph.nodes.map((n) => {
        const ov = nodeOverrides[n.id];
        return ov ? { ...n, x: ov.x, y: ov.y } : n;
      }),
    [baseGraph.nodes, nodeOverrides]
  );

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const edges = baseGraph.edges;

  const activeFocusId = hoveredNodeId || selectedNodeId;
  const connectedIds = useMemo(() => {
    if (!activeFocusId) return null;
    const set = new Set<string>([activeFocusId]);
    for (const e of edges) {
      if (e.sourceId === activeFocusId) set.add(e.targetId);
      if (e.targetId === activeFocusId) set.add(e.sourceId);
    }
    return set;
  }, [activeFocusId, edges]);

  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) || null : null;
  const selectedTerm =
    selectedNode?.kind === 'term'
      ? ontology.terms.find((t) => t.id === selectedNode.id) || null
      : null;
  const selectedItem =
    selectedNode?.kind === 'item'
      ? items.find((i) => i.id === selectedNode.id) || null
      : null;

  useEffect(() => {
    if (selectedNodeId && !nodeMap.has(selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [nodeMap, selectedNodeId]);

  const handleFitView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleResetPositions = () => {
    setNodeOverrides({});
    handleFitView();
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.kind === 'pan') {
      setPan({
        x: drag.origPanX + (e.clientX - drag.startX),
        y: drag.origPanY + (e.clientY - drag.startY),
      });
    } else if (drag.kind === 'node') {
      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      setNodeOverrides((prev) => ({
        ...prev,
        [drag.nodeId]: { x: Math.round(drag.origX + dx), y: Math.round(drag.origY + dy) },
      }));
    }
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      data-testid="ontology-graph-canvas"
      className="relative w-full h-[calc(100vh-250px)] min-h-[480px] max-h-[600px] rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface)] overflow-hidden select-none"
    >
      {/* Top Graph Controls Bar */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {/* Layer Segmented Switch (Auto Ontology Exploration style) */}
          <div
            role="tablist"
            aria-label="Ontology graph layer"
            className="stitch-glass inline-flex items-center gap-0.5 p-1 rounded-xl text-xs"
          >
            {(
              [
                { id: 'all', label: 'All Layers' },
                { id: 'semantic', label: 'Semantic Terms' },
                { id: 'items', label: 'Archive Items' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={layer === opt.id}
                data-tactile="pop"
                onClick={() => setLayer(opt.id)}
                className={`sh-press px-2.5 py-1 rounded-lg font-medium whitespace-nowrap ${
                  layer === opt.id
                    ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] shadow-xs'
                    : 'text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Search inside graph */}
          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-[var(--sh-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter concepts or items..."
              aria-label="Filter ontology graph"
              className="stitch-glass pl-8 pr-3 py-1.5 w-48 sm:w-56 rounded-xl text-xs text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
            />
          </div>
        </div>

        {/* Zone filter + legend */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <select
            aria-label="Filter by mood zone"
            value={zoneFilter || ''}
            onChange={(e) => setZoneFilter(e.target.value || null)}
            className="stitch-glass px-2.5 py-1.5 rounded-xl text-xs text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
          >
            <option value="">All Zones ({zones.length})</option>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleResetPositions}
            title="Reset graph layout"
            className="stitch-glass sh-press px-2.5 py-1.5 rounded-xl text-xs font-medium text-[var(--sh-muted)] hover:text-[var(--sh-text)] whitespace-nowrap"
          >
            Reset Layout
          </button>
        </div>
      </div>

      {/* Interactive SVG Knowledge Graph */}
      <svg
        ref={svgRef}
        viewBox="-600 -400 1200 800"
        onPointerDown={(e) => {
          if (e.target === svgRef.current || (e.target as SVGElement).dataset.bg === '1') {
            setSelectedNodeId(null);
            dragRef.current = {
              kind: 'pan',
              startX: e.clientX,
              startY: e.clientY,
              origPanX: pan.x,
              origPanY: pan.y,
            };
          }
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY > 0 ? -0.08 : 0.08;
          setZoom((z) => Math.max(0.55, Math.min(2.1, Math.round((z + delta) * 100) / 100)));
        }}
        className="w-full h-full cursor-grab active:cursor-grabbing stitch-dot-grid"
        style={{ backgroundSize: '20px 20px' }}
      >
        <defs>
          <marker
            id="ont-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path
              d="M 0 1.5 L 8 5 L 0 8.5 z"
              fill={isDark ? 'rgba(244,244,245,0.45)' : 'rgba(17,17,19,0.35)'}
            />
          </marker>
        </defs>

        <rect data-bg="1" x="-2000" y="-2000" width="4000" height="4000" fill="transparent" />

        <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
          {/* Edges */}
          {edges.map((edge) => {
            const src = nodeMap.get(edge.sourceId);
            const tgt = nodeMap.get(edge.targetId);
            if (!src || !tgt) return null;

            const isRelFocused =
              selectedRelation?.id === edge.id ||
              (activeFocusId &&
                (edge.sourceId === activeFocusId || edge.targetId === activeFocusId));
            const dimmed = Boolean(activeFocusId && !isRelFocused);
            const isTermLink = edge.sourceKind === 'term' && edge.targetKind === 'term';

            // Offset endpoint slightly outside node boundary
            const dx = tgt.x - src.x;
            const dy = tgt.y - src.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const sx = src.x + (dx / len) * (src.radius + 4);
            const sy = src.y + (dy / len) * (src.radius + 4);
            const tx = tgt.x - (dx / len) * (tgt.radius + 6);
            const ty = tgt.y - (dy / len) * (tgt.radius + 6);
            const mx = (sx + tx) / 2;
            const my = (sy + ty) / 2;

            return (
              <g
                key={edge.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedRelation(edge);
                }}
                className="cursor-pointer group"
                style={{ opacity: dimmed ? 0.16 : isRelFocused ? 1 : 0.72 }}
              >
                <line
                  x1={sx}
                  y1={sy}
                  x2={tx}
                  y2={ty}
                  stroke="transparent"
                  strokeWidth={14}
                />
                <line
                  x1={sx}
                  y1={sy}
                  x2={tx}
                  y2={ty}
                  stroke={
                    isRelFocused
                      ? src.colorHex
                      : isDark
                      ? 'rgba(244,244,245,0.24)'
                      : 'rgba(17,17,19,0.2)'
                  }
                  strokeWidth={isRelFocused ? 2.2 : isTermLink ? 1.5 : 1.1}
                  strokeDasharray={edge.relationType === 'CONTRASTS_WITH' ? '5 4' : undefined}
                  markerEnd="url(#ont-arrow)"
                />
                {(isTermLink || isRelFocused) && (
                  <g transform={`translate(${mx} ${my})`}>
                    <rect
                      x={-44}
                      y={-10}
                      width={88}
                      height={20}
                      rx={6}
                      fill={isDark ? '#18181F' : '#FFFFFF'}
                      stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(17,17,19,0.12)'}
                      strokeWidth={0.9}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={9}
                      fontWeight={600}
                      fill={isDark ? '#D4D4D8' : '#3F3F46'}
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            const isNeighbor = connectedIds ? connectedIds.has(node.id) : true;
            const fillTint = isDark
              ? `color-mix(in srgb, ${node.colorHex} 22%, #18181F)`
              : `color-mix(in srgb, ${node.colorHex} 14%, #FFFFFF)`;
            const bandColor = isDark ? '#16161D' : '#FFFFFF';
            const labelColor = isDark ? '#F4F4F5' : '#111113';
            const subLabelColor = isDark ? '#A1A1AA' : '#6E6E77';

            return (
              <g
                key={node.id}
                transform={`translate(${node.x} ${node.y})`}
                onPointerEnter={() => setHoveredNodeId(node.id)}
                onPointerLeave={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragRef.current = {
                    kind: 'node',
                    nodeId: node.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: node.x,
                    origY: node.y,
                    moved: false,
                  };
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNodeId(node.id);
                }}
                className="cursor-pointer"
                style={{ opacity: isNeighbor ? 1 : 0.22 }}
              >
                {node.kind === 'term' ? (
                  <>
                    {/* Outer halo on focus/selection */}
                    {isSelected && (
                      <circle
                        r={node.radius + 8}
                        fill="none"
                        stroke={node.colorHex}
                        strokeOpacity={0.35}
                        strokeWidth={6}
                      />
                    )}
                    {/* Auto Ontology Exploration Node: Accent Ring -> Band -> Tinted Disc */}
                    <circle
                      r={node.radius}
                      fill={fillTint}
                      stroke={node.colorHex}
                      strokeWidth={3.5}
                    />
                    <circle
                      r={Math.max(8, node.radius - 5)}
                      fill="none"
                      stroke={bandColor}
                      strokeWidth={2}
                      opacity={0.75}
                    />
                    {node.certification === 'certified' && (
                      <g transform={`translate(${node.radius * 0.68} ${-node.radius * 0.68})`}>
                        <circle r={8} fill="#16A34A" stroke={bandColor} strokeWidth={1.8} />
                        <path
                          d="M -3 0.2 L -0.8 2.4 L 3.4 -2.2"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth={1.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}
                    <text
                      y={node.radius + 14}
                      textAnchor="middle"
                      fontSize={11.5}
                      fontWeight={600}
                      fill={labelColor}
                    >
                      {node.label.length > 26 ? `${node.label.slice(0, 24)}…` : node.label}
                    </text>
                    <text
                      y={node.radius + 27}
                      textAnchor="middle"
                      fontSize={9.5}
                      fill={subLabelColor}
                    >
                      {node.subtitle}
                    </text>
                  </>
                ) : (
                  <>
                    {/* Data / Archive Item Node: Rounded square (Auto Ontology square grammar) */}
                    {isSelected && (
                      <rect
                        x={-node.radius - 6}
                        y={-node.radius - 6}
                        width={(node.radius + 6) * 2}
                        height={(node.radius + 6) * 2}
                        rx={14}
                        fill="none"
                        stroke={node.colorHex}
                        strokeOpacity={0.35}
                        strokeWidth={5}
                      />
                    )}
                    <rect
                      x={-node.radius}
                      y={-node.radius}
                      width={node.radius * 2}
                      height={node.radius * 2}
                      rx={10}
                      fill={fillTint}
                      stroke={node.colorHex}
                      strokeWidth={2.5}
                    />
                    <text
                      y={2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={9.5}
                      fontWeight={700}
                      fill={node.colorHex}
                    >
                      {node.mediaType === 'video'
                        ? 'VID'
                        : node.mediaType === 'audio'
                        ? 'AUD'
                        : 'IMG'}
                    </text>
                    <text
                      y={node.radius + 14}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={500}
                      fill={labelColor}
                    >
                      {node.label.length > 24 ? `${node.label.slice(0, 22)}…` : node.label}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Empty State */}
      {nodes.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
          <p className="font-display text-lg text-[var(--sh-text)]">No matching ontology nodes</p>
          <p className="text-xs text-[var(--sh-muted)] mt-1">
            Clear your search filter or compile the ontology from your mood archive.
          </p>
        </div>
      )}

      {/* Bottom-left Legend / Zoom Controls */}
      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2">
        <div className="stitch-glass inline-flex items-center gap-1 px-1.5 py-1 rounded-full text-xs">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Math.round((z - 0.15) * 100) / 100))}
            aria-label="Zoom out ontology graph"
            className="sh-press w-7 h-7 rounded-full flex items-center justify-center text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono tabular-nums text-[11px] min-w-[38px] text-center text-[var(--sh-muted)]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.1, Math.round((z + 0.15) * 100) / 100))}
            aria-label="Zoom in ontology graph"
            className="sh-press w-7 h-7 rounded-full flex items-center justify-center text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            aria-label="Fit ontology graph"
            title="Reset zoom and center"
            className="sh-press w-7 h-7 rounded-full flex items-center justify-center text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Scan className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="stitch-glass hidden sm:inline-flex items-center gap-3 px-3 py-1.5 rounded-full text-[11px] text-[var(--sh-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#58762d]" />
            <span>Semantic Term</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] border-2 border-[#4c6bba]" />
            <span>Archive Item</span>
          </span>
          <span className="font-mono tabular-nums">
            {nodes.length} nodes · {edges.length} edges
          </span>
        </div>
      </div>

      {/* Bottom-right Auto Ontology Informational Window (NodeInfoCard) */}
      {selectedNode && (
        <div
          data-testid="ontology-node-info-card"
          className="stitch-glass sh-animate-pop absolute bottom-3 right-3 z-20 w-[340px] max-w-[calc(100%-24px)] rounded-2xl p-4 text-xs space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                {selectedNode.kind === 'term' ? 'Semantic Concept' : 'Archive Reference'}
              </p>
              <h3 className="font-display text-base font-semibold text-[var(--sh-text)] truncate mt-0.5">
                {selectedNode.label}
              </h3>
              <p className="text-[11px] text-[var(--sh-muted)]">{selectedNode.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNodeId(null)}
              aria-label="Close node details"
              className="sh-press p-1 rounded-lg text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-[var(--sh-text)]/90 leading-relaxed line-clamp-3">
            {selectedNode.description}
          </p>

          {selectedTerm && selectedTerm.synonyms.length > 0 && (
            <p className="text-[11px] text-[var(--sh-muted)]">
              <span className="font-semibold text-[var(--sh-text)]">Synonyms: </span>
              {selectedTerm.synonyms.join(' · ')}
            </p>
          )}

          {/* Connected stats row */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-xl border border-[var(--sh-border)] px-2.5 py-2 flex items-center justify-between">
              <span className="text-[var(--sh-muted)]">Connections</span>
              <span className="font-mono tabular-nums font-semibold text-[var(--sh-text)]">
                {selectedNode.degree}
              </span>
            </div>
            <div className="rounded-xl border border-[var(--sh-border)] px-2.5 py-2 flex items-center justify-between">
              <span className="text-[var(--sh-muted)]">Zone</span>
              <span className="font-medium text-[var(--sh-text)] truncate max-w-[85px]">
                {selectedNode.zoneName}
              </span>
            </div>
          </div>

          {selectedTerm && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                data-tactile="success"
                onClick={() =>
                  onToggleCertification(
                    selectedTerm.id,
                    selectedTerm.certification === 'certified' ? 'draft' : 'certified'
                  )
                }
                className={`sh-press flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border ${
                  selectedTerm.certification === 'certified'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--sh-border)] text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                {selectedTerm.certification === 'certified' ? (
                  <>
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>Certified</span>
                  </>
                ) : (
                  <>
                    <CircleDashed className="w-3.5 h-3.5" />
                    <span>Certify Concept</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-tactile="success"
                onClick={() => onMaterializeTerm(selectedTerm)}
                className="sh-press flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] hover:opacity-90"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Send to Board</span>
              </button>
            </div>
          )}

          {selectedItem && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenItemLightbox(selectedItem)}
                className="sh-press flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--sh-border)] text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Inspect</span>
              </button>
              <button
                type="button"
                onClick={() => onFocusItemOnBoard(selectedItem.id)}
                className="sh-press flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] hover:opacity-90"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Open on Board</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Relationship Modal (Auto Ontology Hop / Evidence Inspector) */}
      {selectedRelation && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setSelectedRelation(null)}
        >
          <div
            role="dialog"
            aria-label="Relationship evidence"
            data-testid="ontology-relationship-modal"
            onClick={(e) => e.stopPropagation()}
            className="stitch-glass sh-animate-pop w-full max-w-lg rounded-2xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                  Ontology Relationship
                </p>
                <h3 className="font-display text-lg font-semibold text-[var(--sh-text)] mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>{nodeMap.get(selectedRelation.sourceId)?.label || selectedRelation.sourceId}</span>
                  <ArrowRight className="w-4 h-4 text-[var(--sh-accent)]" />
                  <span>{nodeMap.get(selectedRelation.targetId)?.label || selectedRelation.targetId}</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRelation(null)}
                aria-label="Close relationship details"
                className="sh-press p-1.5 rounded-lg text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-[var(--sh-border)]">
              <span className="text-[var(--sh-muted)]">Predicate</span>
              <span className="font-mono font-semibold text-[var(--sh-text)]">
                {selectedRelation.relationType} ({selectedRelation.label})
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                Grounding Evidence
              </p>
              <ul className="space-y-1.5">
                {selectedRelation.evidence.map((ev, i) => (
                  <li
                    key={i}
                    className="px-3 py-2 rounded-xl border border-[var(--sh-border)] text-[var(--sh-text)] bg-[var(--sh-surface)]/50"
                  >
                    {ev}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedRelation(null)}
                className="sh-press px-4 py-2 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] font-medium hover:opacity-90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
