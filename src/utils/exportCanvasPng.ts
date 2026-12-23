import type {
  CanvasBoard,
  MoodCategory,
  MoodItem,
} from '../types/mood';
import {
  computeContentBounds,
  computeGroupBounds,
  estimateNoteHeight,
  getConnectorGeometry,
  getEffectiveCardHeight,
  getNoteColorPreset,
  getNoteFontPreset,
  GROUP_HEADER_HEIGHT,
} from './canvasLogic';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = url;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const imgRatio = iw / ih;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (imgRatio > boxRatio) {
    sw = ih * boxRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / boxRatio;
    sy = (ih - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export interface ExportPngThemePalette {
  bgHex: string;
  surfaceHex: string;
  textHex: string;
  mutedTextHex: string;
  dotColorCss: string;
  glowCss: string;
  placeholderBgHex: string;
  isDark: boolean;
}

export interface ExportPngOptions {
  board: CanvasBoard;
  items: MoodItem[];
  categories: MoodCategory[];
  isDark: boolean;
  theme?: ExportPngThemePalette;
  scale?: number;
  filename?: string;
}

/**
 * Renders the full mood board canvas (dot grid, groups, media frames, sticky notes,
 * and header title) directly onto an offscreen HTML5 Canvas at high resolution (2x/3x)
 * and triggers a PNG download. Never fails on CORS-restricted remote images.
 */
export async function exportBoardToPng({
  board,
  items,
  categories,
  isDark,
  theme,
  scale = 2,
  filename,
}: ExportPngOptions): Promise<{ width: number; height: number; skippedRemote: number }> {
  const effectiveDark = theme ? theme.isDark : isDark;
  const bgHex = theme?.bgHex || (effectiveDark ? '#0B0B0F' : '#F7F6F3');
  const textHex = theme?.textHex || (effectiveDark ? '#F4F4F5' : '#111113');
  const mutedTextHex = theme?.mutedTextHex || (effectiveDark ? '#A1A1AA' : '#6E6E77');
  const dotColor = theme?.dotColorCss || (effectiveDark ? 'rgba(210, 215, 242, 0.14)' : 'rgba(17, 17, 19, 0.12)');
  const glowCss = theme?.glowCss || (effectiveDark ? 'rgba(123, 120, 255, 0.14)' : 'rgba(17, 17, 19, 0.045)');

  const boardItems = items.filter((it) => Boolean(board.layouts[it.id]));
  const contentBounds = computeContentBounds(boardItems, board.layouts, board.notes);

  const padding = 88;
  const headerSpace = 68;
  const bounds = contentBounds || { x: -400, y: -250, width: 800, height: 500 };

  const worldW = Math.max(760, bounds.width + padding * 2);
  const worldH = Math.max(480, bounds.height + padding * 2 + headerSpace);

  const safeScale = Math.min(3, Math.max(1, scale));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(worldW * safeScale);
  canvas.height = Math.round(worldH * safeScale);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas context');

  ctx.scale(safeScale, safeScale);

  // Ensure webfonts are ready so serif/mono sticky notes & header look crisp
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed with system fallbacks
    }
  }

  // 1. Background + non-tiling ambient glow + dot grid
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, worldW, worldH);

  const glow = ctx.createRadialGradient(worldW * 0.5, 0, 20, worldW * 0.5, 0, worldW * 0.65);
  glow.addColorStop(0, glowCss);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, worldW, worldH);

  ctx.fillStyle = dotColor;
  const dotStep = 24;
  for (let gx = 12; gx < worldW; gx += dotStep) {
    for (let gy = 12; gy < worldH; gy += dotStep) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Editorial board title header
  ctx.fillStyle = textHex;
  ctx.font = '500 26px "Fraunces", Georgia, serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(board.title, 48, 48);

  const metaSummary = `${boardItems.length} ${boardItems.length === 1 ? 'item' : 'items'}${
    board.notes.length > 0 ? ` · ${board.notes.length} ${board.notes.length === 1 ? 'note' : 'notes'}` : ''
  }`;
  ctx.fillStyle = mutedTextHex;
  ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(metaSummary, 48, 68);

  // Translation into world coords
  const ox = padding - bounds.x;
  const oy = padding + headerSpace - bounds.y;
  ctx.save();
  ctx.translate(ox, oy);

  // 3. Group container frames
  for (const group of board.groups) {
    const gb = computeGroupBounds(group.id, boardItems, board.layouts, board.notes);
    if (!gb) continue;
    const memberCount =
      boardItems.filter((i) => board.layouts[i.id]?.groupId === group.id).length +
      board.notes.filter((n) => n.groupId === group.id).length;

    drawRoundedRect(ctx, gb.x, gb.y, gb.width, gb.height, 16);
    ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.4)';
    ctx.fill();
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = `${group.colorHex}99`;
    ctx.stroke();
    ctx.restore();

    // Floating group header tab
    const labelText = `${group.name}  ${memberCount}`;
    ctx.font = '600 12px "Plus Jakarta Sans", -apple-system, sans-serif';
    const tabW = ctx.measureText(labelText).width + 22;
    const tabY = gb.y - GROUP_HEADER_HEIGHT - 8;
    drawRoundedRect(ctx, gb.x, tabY, tabW, 26, 8);
    ctx.fillStyle = group.colorHex;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, gb.x + 11, tabY + 13.5);
  }

  // 3b. Connector lines & arrows behind/between cards and notes
  const nodeBoxes = new Map<string, { x: number; y: number; width: number; height: number }>();
  for (const item of boardItems) {
    const l = board.layouts[item.id];
    if (l) {
      nodeBoxes.set(item.id, {
        x: l.x,
        y: l.y,
        width: l.width,
        height: getEffectiveCardHeight(l, item.aspectRatio, item.mediaType),
      });
    }
  }
  for (const note of board.notes) {
    nodeBoxes.set(note.id, {
      x: note.x,
      y: note.y,
      width: note.width,
      height: estimateNoteHeight(note),
    });
  }
  for (const conn of board.connectors || []) {
    const fromBox = nodeBoxes.get(conn.fromId);
    const toBox = nodeBoxes.get(conn.toId);
    if (!fromBox || !toBox) continue;
    const geo = getConnectorGeometry(fromBox, toBox);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(geo.start.x, geo.start.y);
    ctx.bezierCurveTo(geo.cp1.x, geo.cp1.y, geo.cp2.x, geo.cp2.y, geo.end.x, geo.end.y);
    ctx.strokeStyle = conn.colorHex || '#5E5CE6';
    ctx.lineWidth = 2.2;
    if (conn.style === 'dashed') ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (conn.hasArrow !== false) {
      const len = 10;
      const a = geo.endAngleRad;
      ctx.beginPath();
      ctx.moveTo(geo.end.x, geo.end.y);
      ctx.lineTo(geo.end.x - len * Math.cos(a - 0.45), geo.end.y - len * Math.sin(a - 0.45));
      ctx.lineTo(geo.end.x - len * Math.cos(a + 0.45), geo.end.y - len * Math.sin(a + 0.45));
      ctx.closePath();
      ctx.fillStyle = conn.colorHex || '#5E5CE6';
      ctx.fill();
    }

    if (conn.label?.trim()) {
      ctx.font = '600 11px "Plus Jakarta Sans", -apple-system, sans-serif';
      const lw = ctx.measureText(conn.label.trim()).width + 16;
      drawRoundedRect(ctx, geo.mid.x - lw / 2, geo.mid.y - 11, lw, 22, 11);
      ctx.fillStyle = isDark ? '#191922' : '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = conn.colorHex || '#5E5CE6';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = isDark ? '#F4F4F5' : '#141413';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(conn.label.trim(), geo.mid.x, geo.mid.y + 0.5);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  // 4. Preload images in parallel
  const loadedEntries = await Promise.all(
    boardItems.map(async (item) => {
      const url = item.mediaType === 'image' ? item.mediaUrl : item.posterUrl || '';
      const img = await loadImageSafe(url);
      return [item.id, img] as const;
    })
  );
  const imageMap = new Map<string, HTMLImageElement | null>(loadedEntries);
  let skippedRemote = 0;

  // Sort by zIndex so overlapping cards match canvas view
  const sortedItems = [...boardItems].sort(
    (a, b) => (board.layouts[a.id]?.zIndex || 0) - (board.layouts[b.id]?.zIndex || 0)
  );

  for (const item of sortedItems) {
    const layout = board.layouts[item.id];
    if (!layout) continue;
    const h = getEffectiveCardHeight(layout, item.aspectRatio, item.mediaType);
    const img = imageMap.get(item.id) || null;
    const category = categories.find((c) => c.id === item.categoryId);

    // Card shadow + rounded clip
    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,15,28,0.12)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    drawRoundedRect(ctx, layout.x, layout.y, layout.width, h, 12);
    ctx.fillStyle = isDark ? '#16161C' : '#FFFFFF';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, layout.x, layout.y, layout.width, h, 12);
    ctx.clip();

    if (img) {
      drawCoverImage(ctx, img, layout.x, layout.y, layout.width, h);
    } else {
      if ((item.mediaType === 'image' ? item.mediaUrl : item.posterUrl)?.startsWith('http')) {
        skippedRemote += 1;
      }
      ctx.fillStyle = isDark ? '#1E1E28' : '#ECEAE4';
      ctx.fillRect(layout.x, layout.y, layout.width, h);
      ctx.fillStyle = isDark ? '#A1A1AA' : '#57534E';
      ctx.font = '500 13px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.title, layout.x + layout.width / 2, layout.y + h / 2, layout.width - 24);
      ctx.textAlign = 'left';
    }

    // Quiet media badge for video / audio
    if (item.mediaType === 'video' || item.mediaType === 'audio') {
      const badge = item.mediaType === 'video' ? `▶ ${item.duration || 'VIDEO'}` : '♪ AUDIO';
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      const bw = ctx.measureText(badge).width + 16;
      const bx = layout.x + 10;
      const by = layout.y + h - 30;
      drawRoundedRect(ctx, bx, by, bw, 20, 6);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, bx + 8, by + 10.5);
    }

    ctx.restore();

    // Crisp hairline border around frame
    drawRoundedRect(ctx, layout.x, layout.y, layout.width, h, 12);
    ctx.lineWidth = 1;
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(20,20,32,0.1)';
    ctx.stroke();

    // Caption under card
    if (layout.width >= 180 && category) {
      ctx.textBaseline = 'top';
      ctx.font = '600 11px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillStyle = category.accentHex;
      ctx.fillText(category.name, layout.x, layout.y + h + 6);
      if (layout.width >= 260 && item.feeling && item.feeling !== 'Unsorted') {
        const cw = ctx.measureText(category.name).width;
        ctx.fillStyle = isDark ? '#B4B4BF' : '#71717A';
        ctx.font = '400 11px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(`· ${item.feeling}`, layout.x + cw + 6, layout.y + h + 6, layout.width - cw - 8);
      }
    }
  }

  // 5. Sticky text notes with custom colors & fonts
  const sortedNotes = [...board.notes].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
  for (const note of sortedNotes) {
    const palette = getNoteColorPreset(note.color);
    const fontPreset = getNoteFontPreset(note.font);
    const bg = isDark ? palette.darkBg : palette.lightBg;
    const border = isDark ? palette.darkBorder : palette.lightBorder;
    const textCol = isDark ? palette.darkText : palette.lightText;
    const mutedCol = isDark ? palette.darkMuted : palette.lightMuted;

    ctx.font = `400 13px ${fontPreset.cssFamily}`;
    const noteText = note.text || 'Empty note';
    const lines = wrapCanvasText(ctx, noteText, note.width - 28);
    const lineH = 19;
    const noteH = Math.max(96, 38 + lines.length * lineH + 14);

    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.4)' : 'rgba(15,15,28,0.08)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    drawRoundedRect(ctx, note.x, note.y, note.width, noteH, 12);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, note.x, note.y, note.width, noteH, 12);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = mutedCol;
    ctx.font = '600 10px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('NOTE', note.x + 14, note.y + 12);

    ctx.fillStyle = textCol;
    ctx.font = `400 13px ${fontPreset.cssFamily}`;
    lines.forEach((line, idx) => {
      ctx.fillText(line, note.x + 14, note.y + 32 + idx * lineH, note.width - 28);
    });
  }

  ctx.restore();

  // Trigger download via dataURL / Blob
  const blob: Blob = await new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error('PNG encoding failed'));
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `${board.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stillhouse-board'}-${safeScale}x.png`;
  a.click();
  URL.revokeObjectURL(url);

  return { width: canvas.width, height: canvas.height, skippedRemote };
}
