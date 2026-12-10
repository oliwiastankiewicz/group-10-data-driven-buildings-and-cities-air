import { useEffect, useRef } from 'react';
import type { Cell, NetworkDisplay, RasterGrid } from './raster';
import { cellAt, cellCenter } from './raster';
import { rangeFor, sourceColor, routeColor } from './colors';
import type { SourceLayer } from './assets';
import { pickMapFeature } from '../components/mapPicking';
export interface MapProps {
  grid: RasterGrid;
  layer: SourceLayer;
  colorblind: boolean;
  highContrast: boolean;
  selection: Cell | null;
  onSelect: (cell: Cell | null) => void;
  onHover: (cell: Cell | null) => void;
  network: NetworkDisplay | null;
  selectedFeature: string;
  onFeature: (id: string) => void;
  zoom: number;
  reset: number;
}
export function RasterMap(p: MapProps) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(p);
  latest.current = p;
  const frame = useRef({ panX: 0, panY: 0, width: 800, height: 600 });
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    const container = host.current!;
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute(
      'aria-label',
      'Source raster map. Use arrow keys to inspect cells.'
    );
    canvas.style.touchAction = 'none';
    container.append(canvas);
    const source = document.createElement('canvas');
    let sourceGrid: RasterGrid | null = null,
      sourceKey = '';
    const projection = () => {
      const { grid, zoom } = latest.current,
        f = frame.current;
      const scale =
        Math.min(
          f.width / (grid.width * grid.dx),
          f.height / (grid.height * -grid.dy)
        ) *
        0.94 *
        zoom;
      return {
        scale,
        left: (f.width - grid.width * grid.dx * scale) / 2 + f.panX,
        top: (f.height + grid.height * grid.dy * scale) / 2 + f.panY
      };
    };
    const draw = () => {
      const q = latest.current,
        g = q.grid,
        f = frame.current;
      f.width = container.clientWidth || 800;
      f.height = container.clientHeight || 600;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = f.width * dpr;
      canvas.height = f.height * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, f.width, f.height);
      const key = q.layer + q.colorblind;
      if (sourceGrid !== g || sourceKey !== key) {
        sourceGrid = g;
        sourceKey = key;
        source.width = g.width;
        source.height = g.height;
        const sc = source.getContext('2d')!;
        const image = sc.createImageData(g.width, g.height),
          range = rangeFor(g, q.layer);
        for (let i = 0; i < g.values.length; i++) {
          const value = g.values[i];
          if (!Number.isFinite(value)) continue;
          const color = sourceColor(value, range, q.layer, q.colorblind);
          const rgb = color.startsWith('#')
            ? [1, 3, 5].map((j) => parseInt(color.slice(j, j + 2), 16))
            : color.match(/[\d.]+/g)!.map(Number);
          image.data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
        }
        sc.putImageData(image, 0, 0);
      }
      const { scale, left, top } = projection();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        source,
        left,
        top,
        g.width * g.dx * scale,
        g.height * -g.dy * scale
      );
      const project = (point: [number, number]) => ({
        x: left + (point[0] - g.x) * scale,
        y: top + (g.y - point[1]) * scale
      });
      if (q.network) {
        for (const route of q.network.routes) {
          ctx.beginPath();
          route.points.forEach((point, i) => {
            const a = project(point);
            if (i) ctx.lineTo(a.x, a.y);
            else ctx.moveTo(a.x, a.y);
          });
          ctx.setLineDash([]);
          ctx.strokeStyle = q.selectedFeature === route.id ? '#000' : '#fff';
          ctx.lineWidth = q.selectedFeature === route.id ? 8 : 6;
          ctx.stroke();
          ctx.setLineDash(
            route.status === 'passable'
              ? []
              : route.status === 'blocked'
                ? [10, 6]
                : [2, 5]
          );
          ctx.strokeStyle = routeColor(
            route.status,
            q.highContrast,
            q.colorblind
          );
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        for (const node of q.network.destinations) {
          const a = project(node.point);
          ctx.beginPath();
          ctx.arc(
            a.x,
            a.y,
            q.selectedFeature === node.id ? 9 : 6,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.strokeStyle = '#000';
          ctx.lineWidth = q.selectedFeature === node.id ? 3 : 1.5;
          ctx.stroke();
        }
      }
      if (q.selection) {
        const a = project(cellCenter(g, q.selection.col, q.selection.row));
        ctx.beginPath();
        ctx.arc(a.x, a.y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    };
    redraw.current = draw;
    const sample = (event: PointerEvent) => {
      const r = canvas.getBoundingClientRect(),
        a = projection(),
        g = latest.current.grid;
      return cellAt(
        g,
        g.x + (event.clientX - r.left - a.left) / a.scale,
        g.y - (event.clientY - r.top - a.top) / a.scale
      );
    };
    let drag: {
      x: number;
      y: number;
      lastX: number;
      lastY: number;
      moved: boolean;
    } | null = null;
    const down = (e: PointerEvent) => {
      latest.current.onHover(null);
      drag = {
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false
      };
      canvas.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) {
        if (e.pointerType !== 'touch') latest.current.onHover(sample(e));
        return;
      }
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4)
        drag.moved = true;
      if (drag.moved) {
        frame.current.panX += e.clientX - drag.lastX;
        frame.current.panY += e.clientY - drag.lastY;
        draw();
      }
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) return;
      const q = latest.current;
      q.onSelect(sample(e));
      if (q.network) {
        const a = projection(),
          g = q.grid,
          r = canvas.getBoundingClientRect();
        const project = (v: [number, number]) => ({
          x: a.left + (v[0] - g.x) * a.scale,
          y: a.top + (g.y - v[1]) * a.scale
        });
        const feature = pickMapFeature(
          { x: e.clientX - r.left, y: e.clientY - r.top },
          q.network.destinations.map((n) => ({
            id: n.id,
            point: project(n.point)
          })),
          q.network.routes.map((n) => ({
            id: n.id,
            points: n.points.map(project)
          }))
        );
        if (feature) q.onFeature(feature.id);
      }
    };
    const leave = () => latest.current.onHover(null),
      cancel = () => {
        drag = null;
        leave();
      };
    const key = (e: KeyboardEvent) => {
      const q = latest.current,
        g = q.grid,
        s = q.selection ?? {
          col: Math.floor(g.width / 2),
          row: Math.floor(g.height / 2)
        };
      let { col, row } = s;
      if (e.key === 'ArrowLeft') col--;
      else if (e.key === 'ArrowRight') col++;
      else if (e.key === 'ArrowUp') row--;
      else if (e.key === 'ArrowDown') row++;
      else return;
      e.preventDefault();
      q.onSelect({
        col: Math.max(0, Math.min(g.width - 1, col)),
        row: Math.max(0, Math.min(g.height - 1, row))
      });
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('keydown', key);
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    draw();
    return () => {
      observer.disconnect();
      canvas.remove();
      redraw.current = () => {};
    };
  }, []);
  useEffect(() => {
    frame.current.panX = 0;
    frame.current.panY = 0;
  }, [p.grid.width, p.grid.height, p.grid.x, p.grid.y, p.reset]);
  useEffect(() => redraw.current(), [p]);
  return <div ref={host} className="source-map" />;
}
