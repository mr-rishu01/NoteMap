/* ============================================================
   NoteMap — Interactive Hierarchical SVG Mind Map Engine
   Zoom, Pan, Expand/Collapse, Jump-to-Section, SVG/PNG Export
   ============================================================ */

import { downloadFile } from './utils.js';

const BRANCH_COLORS = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0284c7', '#db2777', '#4f46e5'];

function truncate(text, max = 28) {
  const s = String(text || '').replace(/\*\*/g, '').replace(/`/g, '').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function estimateBoxWidth(text, charPx = 7.4, minW = 190, maxW = 340, pad = 44) {
  return Math.max(minW, Math.min(maxW, Math.ceil(String(text || '').length * charPx + pad)));
}

export function buildMindMapData(handbook) {
  const children = (handbook.sections || []).map((sec, i) => {
    const subItems = [];
    if (sec.keyTerms?.length) {
      sec.keyTerms.slice(0, 3).forEach((t) => subItems.push({ label: truncate(t, 28), kind: 'term' }));
    }
    if (sec.formulas?.length) {
      sec.formulas.slice(0, 2).forEach((f) => subItems.push({ label: truncate(f, 34), kind: 'formula' }));
    }
    if (sec.workedExamples?.length) {
      subItems.push({ label: `${sec.workedExamples.length} Worked Ex.`, kind: 'example' });
    }
    if (!subItems.length && sec.bullets?.length) {
      sec.bullets.slice(0, 2).forEach((b) => subItems.push({ label: truncate(b, 30), kind: 'term' }));
    }
    return {
      id: sec.id || `sec-${i + 1}`,
      label: truncate(`${i + 1}. ${sec.title}`, 28),
      fullLabel: sec.title,
      color: BRANCH_COLORS[i % BRANCH_COLORS.length],
      timestamp: sec.timestamp || '',
      children: subItems.map((it, j) => ({ id: `${sec.id}_sub_${j}`, ...it })),
    };
  });

  if (handbook.cheatSheet?.length) {
    children.push({
      id: 'cheatsheet-jump',
      label: '⚡ Rapid Cheat Sheet',
      fullLabel: 'Rapid Revision Cheat Sheet',
      color: '#0f172a',
      children: handbook.cheatSheet.slice(0, 3).map((c, j) => ({
        id: `cs_${j}`,
        label: truncate(c, 32),
        kind: 'term',
      })),
    });
  }

  return {
    id: 'root',
    label: truncate(handbook.title, 30),
    fullLabel: handbook.title,
    children,
  };
}

export class MindMapController {
  constructor(containerEl, svgEl, zoomLabelEl, { onJumpSection } = {}) {
    this.container = containerEl;
    this.svg = svgEl;
    this.zoomLabel = zoomLabelEl;
    this.onJumpSection = onJumpSection;
    this.data = null;
    this.collapsed = new Set();
    this.scale = 1;
    this.panX = 0;
    this.panY = 0;
    this.dragging = false;
    this.dragStart = { x: 0, y: 0 };
    this.bounds = { minX: 0, maxX: 900, minY: 0, maxY: 600 };

    this._bindEvents();
  }

  setHandbook(handbook) {
    this.data = buildMindMapData(handbook);
    this.collapsed.clear();
    this.render();
    this.fitView();
  }

  _bindEvents() {
    this.container.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.mm-node')) return;
      this.dragging = true;
      this.dragStart = { x: e.clientX - this.panX, y: e.clientY - this.panY };
      this.container.setPointerCapture(e.pointerId);
    });
    this.container.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.panX = e.clientX - this.dragStart.x;
      this.panY = e.clientY - this.dragStart.y;
      this._applyTransform();
    });
    this.container.addEventListener('pointerup', () => {
      this.dragging = false;
    });
    this.container.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.zoom(factor);
      },
      { passive: false }
    );
  }

  zoom(factor) {
    this.scale = Math.max(0.35, Math.min(2.2, this.scale * factor));
    this._applyTransform();
  }

  fitView() {
    const cw = this.container.clientWidth || 900;
    const ch = this.container.clientHeight || 600;
    const bw = Math.max(240, this.bounds.maxX - this.bounds.minX + 160);
    const bh = Math.max(240, this.bounds.maxY - this.bounds.minY + 150);
    this.scale = Math.max(0.38, Math.min(1.08, Math.min(cw / bw, (ch - 44) / bh)));
    const cx = (this.bounds.minX + this.bounds.maxX) / 2;
    const cy = (this.bounds.minY + this.bounds.maxY) / 2;
    this.panX = cw / 2 - cx * this.scale;
    this.panY = (ch - 36) / 2 - cy * this.scale;
    this._applyTransform();
  }

  expandAll() {
    this.collapsed.clear();
    this.render();
    this.fitView();
  }

  collapseAll() {
    if (!this.data) return;
    this.data.children.forEach((c) => this.collapsed.add(c.id));
    this.render();
    this.fitView();
  }

  _applyTransform() {
    const g = this.svg.querySelector('#mmRootGroup');
    if (g) g.setAttribute('transform', `translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.scale.toFixed(3)})`);
    if (this.zoomLabel) this.zoomLabel.textContent = `${Math.round(this.scale * 100)}%`;
  }

  _el(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }

  render() {
    if (!this.data) return;
    this.svg.innerHTML = '';

    const g = this._el('g', { id: 'mmRootGroup' });
    const edgeLayer = this._el('g');
    const nodeLayer = this._el('g');
    g.appendChild(edgeLayer);
    g.appendChild(nodeLayer);
    this.svg.appendChild(g);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textInk = isDark ? '#f1f5f9' : '#0f172a';
    const subBg = isDark ? '#1e293b' : '#ffffff';
    const subStroke = isDark ? '#334155' : '#cbd5e1';

    // Split branches symmetrically left & right
    const branches = this.data.children || [];
    const right = [];
    const left = [];
    branches.forEach((b, i) => (i % 2 === 0 ? right : left).push(b));

    const layoutSide = (list, dir) => {
      const leafH = 40;
      const gapBranch = 24;
      const heights = list.map((b) => {
        const open = !this.collapsed.has(b.id);
        const count = open && b.children?.length ? b.children.length : 1;
        return Math.max(54, count * leafH);
      });
      const totalH = heights.reduce((a, b) => a + b, 0) + Math.max(0, list.length - 1) * gapBranch;
      let cursorY = -totalH / 2;

      return list.map((b, idx) => {
        const h = heights[idx];
        const by = cursorY + h / 2;
        const bx = dir * 290;
        cursorY += h + gapBranch;
        return { branch: b, x: bx, y: by, h, dir };
      });
    };

    const placed = [...layoutSide(right, 1), ...layoutSide(left, -1)];
    const rootW = estimateBoxWidth(this.data.label, 8.6, 260, 360, 52);
    const rootH = 62;
    let minX = -rootW / 2;
    let maxX = rootW / 2;
    let minY = -rootH / 2;
    let maxY = rootH / 2;

    const addEdge = (x1, y1, x2, y2, color, width = 2.4) => {
      const mx = (x1 + x2) / 2;
      edgeLayer.appendChild(
        this._el('path', {
          d: `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`,
          fill: 'none',
          stroke: color,
          'stroke-width': width,
          'stroke-opacity': 0.72,
          'stroke-linecap': 'round',
        })
      );
    };

    // Draw branches & subnodes
    for (const item of placed) {
      const { branch, y, dir } = item;
      const bw = estimateBoxWidth(branch.label, 7.6, 232, 310, 58);
      const bh = 46;
      const x = dir * (rootW / 2 + 86 + bw / 2);
      const open = !this.collapsed.has(branch.id);
      minX = Math.min(minX, x - bw / 2 - 14);
      maxX = Math.max(maxX, x + bw / 2 + 14);
      minY = Math.min(minY, y - bh / 2);
      maxY = Math.max(maxY, y + bh / 2);

      // Edge root -> branch
      addEdge(dir * (rootW / 2), 0, x - dir * (bw / 2), y, branch.color, 3);

      // Branch group
      const bg = this._el('g', { class: 'mm-node', style: 'cursor:pointer' });
      bg.appendChild(
        this._el('rect', {
          x: x - bw / 2,
          y: y - bh / 2,
          width: bw,
          height: bh,
          rx: 12,
          fill: subBg,
          stroke: branch.color,
          'stroke-width': 2.2,
        })
      );
      const textOffset = branch.children?.length ? -dir * 8 : 0;
      const t = this._el('text', {
        x: x + textOffset,
        y: y + 5,
        'text-anchor': 'middle',
        fill: textInk,
        'font-family': 'Inter, Noto Sans Devanagari, sans-serif',
        'font-size': 12.6,
        'font-weight': 700,
      });
      t.textContent = branch.label;
      bg.appendChild(t);

      // Expand/collapse indicator dot (positioned clearly outside the edge)
      if (branch.children?.length) {
        const badgeX = x + dir * (bw / 2 + 1);
        bg.appendChild(
          this._el('circle', { cx: badgeX, cy: y, r: 9.5, fill: branch.color, stroke: '#ffffff', 'stroke-width': 1.5 })
        );
        const bt = this._el('text', {
          x: badgeX,
          y: y + 4,
          'text-anchor': 'middle',
          fill: '#fff',
          'font-size': 11,
          'font-weight': 800,
        });
        bt.textContent = open ? '−' : '+';
        bg.appendChild(bt);
      }

      bg.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.collapsed.has(branch.id)) this.collapsed.delete(branch.id);
        else this.collapsed.add(branch.id);
        this.render();
        this._applyTransform();
      });
      bg.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        this.onJumpSection?.(branch.id);
      });
      nodeLayer.appendChild(bg);

      // Subnodes
      if (open && branch.children?.length) {
        const leafGap = 39;
        const startY = y - ((branch.children.length - 1) * leafGap) / 2;
        branch.children.forEach((leaf, li) => {
          const lw = estimateBoxWidth(leaf.label, 6.8, 178, 250, 32);
          const lx = x + dir * (bw / 2 + 54 + lw / 2);
          const ly = startY + li * leafGap;
          const lh = 30;
          minX = Math.min(minX, lx - lw / 2 - 8);
          maxX = Math.max(maxX, lx + lw / 2 + 8);
          minY = Math.min(minY, ly - lh / 2 - 6);
          maxY = Math.max(maxY, ly + lh / 2 + 6);

          addEdge(x + dir * (bw / 2 + 10), y, lx - dir * (lw / 2), ly, branch.color, 1.6);

          const lg = this._el('g');
          lg.appendChild(
            this._el('rect', {
              x: lx - lw / 2,
              y: ly - lh / 2,
              width: lw,
              height: lh,
              rx: 8,
              fill: leaf.kind === 'formula' ? (isDark ? '#312e81' : '#eef2ff') : leaf.kind === 'example' ? (isDark ? '#064e3b' : '#ecfdf5') : subBg,
              stroke: leaf.kind === 'formula' ? '#6366f1' : leaf.kind === 'example' ? '#10b981' : subStroke,
              'stroke-width': 1.2,
            })
          );
          const lt = this._el('text', {
            x: lx,
            y: ly + 4,
            'text-anchor': 'middle',
            fill: textInk,
            'font-family': 'Inter, Noto Sans Devanagari, sans-serif',
            'font-size': 11.2,
            'font-weight': 500,
          });
          lt.textContent = leaf.label;
          lg.appendChild(lt);
          nodeLayer.appendChild(lg);
        });
      }
    }

    // Center Root Node
    const rg = this._el('g', { class: 'mm-node' });
    rg.appendChild(
      this._el('rect', {
        x: -rootW / 2,
        y: -rootH / 2,
        width: rootW,
        height: rootH,
        rx: 16,
        fill: '#2563eb',
        stroke: '#1d4ed8',
        'stroke-width': 2.5,
      })
    );
    const rt = this._el('text', {
      x: 0,
      y: 5,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-family': 'Plus Jakarta Sans, Noto Sans Devanagari, sans-serif',
      'font-size': 14.5,
      'font-weight': 800,
    });
    rt.textContent = this.data.label;
    rg.appendChild(rt);
    nodeLayer.appendChild(rg);

    this.bounds = { minX, maxX, minY, maxY };
    this._applyTransform();
  }

  _buildStandaloneSvgString() {
    const pad = 48;
    const w = Math.ceil(this.bounds.maxX - this.bounds.minX + pad * 2);
    const h = Math.ceil(this.bounds.maxY - this.bounds.minY + pad * 2);
    const clone = this.svg.cloneNode(true);
    const rootG = clone.querySelector('#mmRootGroup');
    if (rootG) rootG.setAttribute('transform', `translate(${-this.bounds.minX + pad}, ${-this.bounds.minY + pad}) scale(1)`);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('width', String(w));
    bg.setAttribute('height', String(h));
    bg.setAttribute('fill', '#ffffff');
    clone.insertBefore(bg, clone.firstChild);
    return { svgString: new XMLSerializer().serializeToString(clone), w, h };
  }

  exportSvg(filename = 'notemap-mindmap.svg') {
    const { svgString } = this._buildStandaloneSvgString();
    downloadFile(filename, svgString, 'image/svg+xml;charset=utf-8');
  }

  exportPng(filename = 'notemap-mindmap.png') {
    const { svgString, w, h } = this._buildStandaloneSvgString();
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) downloadFile(filename, blob, 'image/png');
      }, 'image/png');
    };
    img.src = url;
  }
}
