import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { MapProps } from './RasterMap';
import { cellAt, cellCenter, type RasterGrid } from './raster';
import { rangeFor, sourceColor, routeColor } from './colors';

export function SurfaceMap(
  p: MapProps & { elevation: RasterGrid; onUnavailable: () => void }
) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(p);
  latest.current = p;
  const update = useRef<() => void>(() => {}),
    zoom = useRef<() => void>(() => {}),
    reset = useRef<() => void>(() => {});
  useEffect(() => {
    const container = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      latest.current.onUnavailable();
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setClearColor('#e8ece8');
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      'aria-label',
      '3D source surface. Orbit by dragging; use cell controls to inspect.'
    );
    container.append(canvas);
    const scene = new THREE.Scene(),
      group = new THREE.Group();
    scene.add(group);
    const camera = new THREE.OrthographicCamera(
      -1200,
      1200,
      1200,
      -1200,
      0.1,
      30000
    );
    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = true;
    controls.enableDamping = false;
    const render = () => renderer.render(scene, camera);
    const changed = () => {
      latest.current.onHover(null);
      render();
    };
    controls.addEventListener('change', changed);
    let surface: THREE.Mesh | null = null;
    const dispose = () => {
      for (const child of [...group.children]) {
        group.remove(child);
        if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
          child.geometry.dispose();
          const ms = Array.isArray(child.material)
            ? child.material
            : [child.material];
          ms.forEach((m) => m.dispose());
        }
      }
    };
    const build = () => {
      dispose();
      const q = latest.current,
        g = q.grid,
        e = q.elevation,
        range = rangeFor(g, q.layer);
      const stride = 1;
      const cols = Math.ceil((g.width - 1) / stride) + 1,
        rows = Math.ceil((g.height - 1) / stride) + 1;
      const positions = new Float32Array(cols * rows * 3),
        colors = new Float32Array(cols * rows * 3),
        indices: number[] = [],
        valid = new Uint8Array(cols * rows),
        color = new THREE.Color();
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const col = Math.min(c * stride, g.width - 1),
            row = Math.min(r * stride, g.height - 1),
            i = r * cols + c,
            index = row * g.width + col;
          positions.set(
            [
              (col + 0.5 - g.width / 2) * g.dx,
              Number.isFinite(e.values[index]) ? e.values[index] - e.min : 0,
              (row + 0.5 - g.height / 2) * -g.dy
            ],
            i * 3
          );
          valid[i] = Number.isFinite(e.values[index]) ? 1 : 0;
          color.set(
            Number.isFinite(g.values[index])
              ? sourceColor(g.values[index], range, q.layer, q.colorblind)
              : '#dce0dc'
          );
          colors.set([color.r, color.g, color.b], i * 3);
          if (c && r) {
            const a = i - cols - 1,
              b = i - cols,
              d = i - 1;
            if (valid[a] && valid[b] && valid[d] && valid[i])
              indices.push(a, d, b, b, d, i);
          }
        }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(positions, 3)
      );
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      surface = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          side: THREE.DoubleSide
        })
      );
      group.add(surface);
      const point = (v: [number, number]) => {
        const cell = cellAt(g, ...v);
        const h = cell ? e.values[cell.row * g.width + cell.col] : NaN;
        return new THREE.Vector3(
          v[0] - g.x - (g.width * g.dx) / 2,
          Number.isFinite(h) ? h - e.min + 1 : 1,
          g.y - v[1] - (g.height * -g.dy) / 2
        );
      };
      if (q.network) {
        for (const route of q.network.routes) {
          const points = route.points.map(point),
            geo = new THREE.BufferGeometry().setFromPoints(points);
          const material =
            route.status === 'passable'
              ? new THREE.LineBasicMaterial({
                  color: routeColor(route.status, q.highContrast, q.colorblind),
                  depthTest: false
                })
              : new THREE.LineDashedMaterial({
                  color: routeColor(route.status, q.highContrast, q.colorblind),
                  dashSize: route.status === 'blocked' ? 12 : 3,
                  gapSize: 7,
                  depthTest: false
                });
          const line = new THREE.Line(geo, material);
          line.computeLineDistances();
          line.renderOrder = 3;
          group.add(line);
        }
        for (const node of q.network.destinations) {
          const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(
              q.selectedFeature === node.id ? 12 : 7,
              10,
              8
            ),
            new THREE.MeshBasicMaterial({
              color: q.selectedFeature === node.id ? '#000' : '#fff',
              depthTest: false
            })
          );
          mesh.position.copy(point(node.point));
          mesh.renderOrder = 4;
          group.add(mesh);
        }
        const route = q.network.routes.find((r) => r.id === q.selectedFeature);
        if (route) {
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(route.points.map(point)),
            new THREE.LineBasicMaterial({ color: '#000', depthTest: false })
          );
          line.position.y = 2;
          line.renderOrder = 2;
          group.add(line);
        }
      }
      if (q.selection) {
        const mesh = new THREE.Mesh(
          new THREE.RingGeometry(8, 13, 24),
          new THREE.MeshBasicMaterial({
            color: '#000',
            depthTest: false,
            side: THREE.DoubleSide
          })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.copy(
          point(cellCenter(g, q.selection.col, q.selection.row))
        );
        mesh.renderOrder = 5;
        group.add(mesh);
      }
      render();
    };
    const fit = () => {
      const q = latest.current,
        g = q.grid,
        size = Math.max(g.width * g.dx, g.height * -g.dy);
      camera.position.set(size * 0.65, size * 0.8, size * 0.85);
      controls.target.set(0, (q.elevation.max - q.elevation.min) / 2, 0);
      camera.zoom = q.zoom;
      camera.updateProjectionMatrix();
      controls.update();
      render();
    };
    const resize = () => {
      const w = container.clientWidth || 800,
        h = container.clientHeight || 600,
        g = latest.current.grid;
      renderer.setSize(w, h);
      const size = Math.max(g.width * g.dx, g.height * -g.dy) * 0.7;
      camera.left = (-size * w) / h;
      camera.right = (size * w) / h;
      camera.top = size;
      camera.bottom = -size;
      camera.updateProjectionMatrix();
      render();
    };
    update.current = build;
    zoom.current = () => {
      camera.zoom = latest.current.zoom;
      camera.updateProjectionMatrix();
      render();
    };
    reset.current = fit;
    const raycaster = new THREE.Raycaster();
    const sample = (event: PointerEvent) => {
      if (!surface) return null;
      const box = canvas.getBoundingClientRect();
      raycaster.setFromCamera(
        new THREE.Vector2(
          ((event.clientX - box.left) / box.width) * 2 - 1,
          (-(event.clientY - box.top) / box.height) * 2 + 1
        ),
        camera
      );
      const hit = raycaster.intersectObject(surface)[0];
      if (!hit) return null;
      const g = latest.current.grid;
      return cellAt(
        g,
        g.x + (g.width * g.dx) / 2 + hit.point.x,
        g.y - (g.height * -g.dy) / 2 - hit.point.z
      );
    };
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY };
      latest.current.onHover(null);
    };
    const move = (e: PointerEvent) => {
      if (!e.buttons && e.pointerType !== 'touch')
        latest.current.onHover(sample(e));
    };
    const up = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4)
        latest.current.onSelect(sample(e));
      start = null;
    };
    const leave = () => latest.current.onHover(null);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointerleave', leave);
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    build();
    resize();
    fit();
    return () => {
      observer.disconnect();
      controls.removeEventListener('change', changed);
      controls.dispose();
      dispose();
      renderer.dispose();
      canvas.remove();
      update.current = () => {};
      zoom.current = () => {};
      reset.current = () => {};
    };
  }, []);
  useEffect(
    () => update.current(),
    [
      p.grid,
      p.elevation,
      p.layer,
      p.colorblind,
      p.highContrast,
      p.network,
      p.selectedFeature,
      p.selection
    ]
  );
  useEffect(() => zoom.current(), [p.zoom]);
  useEffect(() => reset.current(), [p.reset]);
  return <div ref={host} className="source-map" />;
}
