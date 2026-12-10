import { presentationColors, temperatureColor } from './mapPresentation';
import { useState, useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { type MapFeature, pickMapFeature } from './mapPicking';
import { FeatureReadout } from './FeatureReadout';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ScenarioMods,
  DerivedState,
  buildCity,
  derive,
  home,
  openAreas,
  places,
  routes,
  streetsX,
  streetsZ
} from '../data/cityData';
import { clamp, useAppState } from '../state/AppContext';

export interface MapPickEvent {
  id: string;
  x?: number;
  y?: number;
}

export interface CityMapHandle {
  setMode: (mode: '3d' | '2d') => void;
  zoomBy: (factor: number) => void;
  reset: () => void;
}

interface CityMapProps {
  analysis?: DerivedState;
  selectedRouteId?: string | null;
  onPickRoute?: (id: string) => void;
  on3DAvailable?: (available: boolean) => void;
  showOpenRoutes?: boolean;
  initialMode?: '2d' | '3d';
  mods?: ScenarioMods;
  selectedNodeId: string | null;
  onPickNode: (pick: MapPickEvent | null) => void;
}

const WORLD = { x0: -62, x1: 62, z0: -50, z1: 52 };
const TEX = { x0: -136, x1: 136, z0: -110, z1: 110 };
const PALETTE = {
  paper: '#EFECE3',
  ground: '#E9E5D9',
  street: '#F4F1E7',
  park: '#C3CFB4',
  parkInk: '#8FA089',
  square: '#E4E0D2',
  water: '#C7D6D7',
  block: ['#D9D4C5', '#D5D0C2', '#DCD7C9', '#D1CCBD'],
  route: '#378B75',
  barrier: '#C65B4B',
  ink: '#193F3B',
  canvas: '#F4F1E9'
};

function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function areaAt(x: number, z: number) {
  for (let i = 0; i < openAreas.length; i++) {
    const r = openAreas[i];
    if (x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) {
      return r;
    }
  }
  return null;
}

function onStreet(x: number, z: number): boolean {
  for (let i = 0; i < streetsX.length; i++) {
    if (Math.abs(x - streetsX[i]) < 1.1) return true;
  }
  for (let j = 0; j < streetsZ.length; j++) {
    if (Math.abs(z - streetsZ[j]) < 1.1) return true;
  }
  return false;
}

function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export const CityMap = forwardRef<CityMapHandle, CityMapProps>(function CityMap(
  {
    selectedNodeId,
    onPickNode,
    selectedRouteId = null,
    onPickRoute,
    mods = {},
    analysis,
    initialMode = '3d',
    showOpenRoutes = true,
    on3DAvailable
  },
  ref
) {
  const [hover, setHover] = useState<MapFeature | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { scenario, hour, threshold, layers, highContrast, colorblind } = useAppState();

  const stateRef = useRef({
    highContrast,
    colorblind,
    scenario,
    hour,
    threshold,
    layers,
    selectedNodeId,
    selectedRouteId,
    mods,
    showOpenRoutes,
    analysis
  });
  stateRef.current = {
    highContrast,
    colorblind,
    scenario,
    hour,
    threshold,
    layers,
    selectedNodeId,
    selectedRouteId,
    mods,
    showOpenRoutes,
    analysis
  };

  const routePickRef = useRef(onPickRoute);
  routePickRef.current = onPickRoute;
  const onPickRef = useRef(onPickNode);
  onPickRef.current = onPickNode;

  const controlsRef = useRef<CityMapHandle>({
    setMode: () => {},
    zoomBy: () => {},
    reset: () => {}
  });

  const refreshFnRef = useRef<() => void>(() => {});
  const syncLayersFnRef = useRef<() => void>(() => {});

  useImperativeHandle(ref, () => ({
    setMode: (mode) => { setHover(null); controlsRef.current.setMode(mode); },
    zoomBy: (factor) => { setHover(null); controlsRef.current.zoomBy(factor); },
    reset: () => { setHover(null); controlsRef.current.reset(); }
  }));

  useEffect(() => {
    setHover(null);
    refreshFnRef.current();
  }, [colorblind, highContrast, analysis, mods.air, mods.node, mods.route, mods.sample, scenario, hour, threshold]);

  useEffect(() => {
    setHover(null);
    syncLayersFnRef.current();
  }, [layers, showOpenRoutes]);

  useEffect(() => {
    refreshFnRef.current();
  }, [selectedNodeId, selectedRouteId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    host.innerHTML = '';
    const labelsEl = document.createElement('div');
    labelsEl.className = 'map__labels';
    host.appendChild(labelsEl);

    const force2d = /[?&]fallback=1/.test(window.location.search);
    const available3D = !force2d && canUseWebGL();
    on3DAvailable?.(available3D);
    if (available3D) {
      return mountThree(host, labelsEl);
    }
    return mountPlan(host, labelsEl);

    function mountThree(container: HTMLDivElement, labelsRoot: HTMLDivElement) {
      const city = buildCity();
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(
        container.clientWidth || 800,
        container.clientHeight || 600
      );
      renderer.setClearColor(new THREE.Color(PALETTE.paper), 1);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(PALETTE.paper);

      const target = new THREE.Vector3(0, 0, -1);
      let cameraMode = initialMode;
      const planSize = Math.max(
        116,
        144 / ((container.clientWidth || 800) / (container.clientHeight || 600))
      );
      const cam = {
        az: initialMode === '2d' ? 0 : 0.52,
        el: initialMode === '2d' ? 1.53 : 0.55,
        azT: initialMode === '2d' ? 0 : 0.52,
        elT: initialMode === '2d' ? 1.53 : 0.55,
        size: initialMode === '2d' ? planSize : 84,
        sizeT: initialMode === '2d' ? planSize : 84
      };
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);

      const resize = () => {
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 600;
        const aspect = w / h;
        renderer.setSize(w, h);
        camera.left = (-cam.size * aspect) / 2;
        camera.right = (cam.size * aspect) / 2;
        camera.top = cam.size / 2;
        camera.bottom = -cam.size / 2;
        camera.updateProjectionMatrix();
      };

      const applyCamera = () => {
        const dist = 190;
        camera.position.set(
          target.x + dist * Math.sin(cam.az) * Math.cos(cam.el),
          target.y + dist * Math.sin(cam.el),
          target.z + dist * Math.cos(cam.az) * Math.cos(cam.el)
        );
        camera.lookAt(target);
      };

      scene.add(
        new THREE.HemisphereLight(
          new THREE.Color('#FFFDF6'),
          new THREE.Color('#C9C4B4'),
          1.18
        )
      );
      const sun = new THREE.DirectionalLight(new THREE.Color('#FFF6E6'), 1.28);
      sun.position.set(-46, 72, 38);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -95;
      sun.shadow.camera.right = 95;
      sun.shadow.camera.top = 95;
      sun.shadow.camera.bottom = -95;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 240;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
      scene.add(sun);
      scene.add(sun.target);

      const groundCanvas = document.createElement('canvas');
      const W = 2560;
      const H = Math.round((2560 * (TEX.z1 - TEX.z0)) / (TEX.x1 - TEX.x0));
      groundCanvas.width = W;
      groundCanvas.height = H;
      const gg = groundCanvas.getContext('2d');

      if (gg) {
        const sx = W / (TEX.x1 - TEX.x0);
        const sz = H / (TEX.z1 - TEX.z0);
        const X = (x: number) => (x - TEX.x0) * sx;
        const Y = (z: number) => (z - TEX.z0) * sz;

        gg.fillStyle = PALETTE.ground;
        gg.fillRect(0, 0, W, H);

        gg.fillStyle = '#E3DFD2';
        for (let i = 0; i < streetsX.length - 1; i++) {
          for (let j = 0; j < streetsZ.length - 1; j++) {
            const bx = streetsX[i] + 0.8;
            const bz = streetsZ[j] + 0.8;
            gg.fillRect(X(bx), Y(bz), 12.4 * sx, 10.4 * sz);
          }
        }

        gg.strokeStyle = PALETTE.street;
        gg.lineWidth = 1.5 * sx;
        streetsX.forEach((x) => {
          gg.beginPath();
          gg.moveTo(X(x), Y(WORLD.z0 - 9));
          gg.lineTo(X(x), Y(WORLD.z1 - 10));
          gg.stroke();
        });
        gg.lineWidth = 1.5 * sz;
        streetsZ.forEach((z) => {
          gg.beginPath();
          gg.moveTo(X(WORLD.x0 - 9), Y(z));
          gg.lineTo(X(WORLD.x1 + 9), Y(z));
          gg.stroke();
        });

        gg.strokeStyle = PALETTE.street;
        gg.lineWidth = 2.3 * sx;
        gg.beginPath();
        gg.moveTo(X(0), Y(0));
        gg.lineTo(X(20), Y(18));
        gg.stroke();

        openAreas.forEach((a) => {
          gg.fillStyle = a.type === 'park' ? PALETTE.park : PALETTE.square;
          gg.fillRect(X(a.x), Y(a.z), a.w * sx, a.d * sz);
          gg.strokeStyle =
            a.type === 'park' ? 'rgba(25,63,59,0.22)' : 'rgba(25,63,59,0.12)';
          gg.lineWidth = 1.4;
          gg.strokeRect(X(a.x), Y(a.z), a.w * sx, a.d * sz);
        });

        gg.fillStyle = PALETTE.water;
        gg.fillRect(
          X(TEX.x0),
          Y(41),
          (TEX.x1 - TEX.x0) * sx,
          (TEX.z1 - 41) * sz
        );
        gg.strokeStyle = 'rgba(54,126,155,0.35)';
        gg.lineWidth = 2;
        gg.beginPath();
        gg.moveTo(X(TEX.x0), Y(41));
        gg.lineTo(X(TEX.x1), Y(41));
        gg.stroke();
      }

      const groundTex = new THREE.CanvasTexture(groundCanvas);
      groundTex.anisotropy = 8;
      groundTex.colorSpace = THREE.SRGBColorSpace;
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(TEX.x1 - TEX.x0, TEX.z1 - TEX.z0),
        new THREE.MeshLambertMaterial({ map: groundTex })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      const ovCanvas = document.createElement('canvas');
      ovCanvas.width = 240;
      ovCanvas.height = 196;
      const ovTex = new THREE.CanvasTexture(ovCanvas);
      ovTex.minFilter = THREE.LinearFilter;
      ovTex.magFilter = THREE.LinearFilter;
      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0),
        new THREE.MeshBasicMaterial({
          map: ovTex,
          transparent: true,
          opacity: 0.6,
          depthWrite: false
        })
      );
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.y = 0.04;
      scene.add(overlay);

      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const inst = new THREE.InstancedMesh(
        boxGeo,
        new THREE.MeshLambertMaterial({ color: '#FFFFFF' }),
        city.length
      );
      inst.castShadow = true;
      inst.receiveShadow = true;

      const roofGeo = new THREE.PlaneGeometry(1, 1);
      const roofs = new THREE.InstancedMesh(
        roofGeo,
        new THREE.MeshBasicMaterial({ color: '#EFEBE0' }),
        city.length
      );

      const dummy = new THREE.Object3D();
      const c = new THREE.Color();

      city.forEach((b, idx) => {
        dummy.position.set(b.x + b.w / 2, b.h / 2, b.z + b.d / 2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        c.set(PALETTE.block[b.tone % PALETTE.block.length]);
        inst.setColorAt(idx, c);

        dummy.position.set(b.x + b.w / 2, b.h + 0.02, b.z + b.d / 2);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(b.w * 0.96, b.d * 0.96, 1);
        dummy.updateMatrix();
        roofs.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      roofs.instanceMatrix.needsUpdate = true;
      scene.add(inst);
      scene.add(roofs);

      const routeGroup = new THREE.Group();
      scene.add(routeGroup);
      const nodeGroup = new THREE.Group();
      scene.add(nodeGroup);

      const routeMeshes: Array<{
        id: string;
        mesh: THREE.Mesh;
        mat: THREE.MeshBasicMaterial;
        outline: THREE.Mesh;
        points: THREE.Vector3[];
        solid: THREE.BufferGeometry;
        dashed: THREE.BufferGeometry;
      }> = [];

      routes.forEach((rt) => {
        const pts = rt.path.map((p) => new THREE.Vector3(p[0], 0.14, p[1]));
        const curve = new THREE.CatmullRomCurve3(
          pts,
          false,
          'centripetal',
          0.05
        );
        const geo = new THREE.TubeGeometry(curve, 64, 0.36, 8, false);
        const parts = Array.from({length: 16}, (_, i) => new THREE.TubeGeometry(
          new THREE.LineCurve3(curve.getPointAt(i / 16), curve.getPointAt((i + .62) / 16)), 2, .36, 8, false
        ));
        const dashed = mergeGeometries(parts);
        parts.forEach(part => part.dispose());
        const mat = new THREE.MeshBasicMaterial({
          color: PALETTE.route,
          depthTest: false,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        const outline = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 64, 0.65, 8, false),
          new THREE.MeshBasicMaterial({
            color: PALETTE.ink,
            depthTest: false,
            depthWrite: false
          })
        );
        mesh.renderOrder = 6;
        outline.renderOrder = 7;
        outline.visible = false;
        routeGroup.add(outline, mesh);
        routeMeshes.push({
          id: rt.id,
          mesh,
          mat,
          outline,
          solid: geo,
          dashed,
          points: curve.getPoints(64)
        });
      });

      const nodeMeshes: Record<
        string,
        {
          halo: THREE.Mesh;
          ring: THREE.Mesh;
          dot: THREE.Mesh;
          outline: THREE.Mesh;
        }
      > = {};

      const initDerived = stateRef.current.analysis ?? derive(
        stateRef.current.scenario,
        stateRef.current.hour,
        stateRef.current.threshold,
        stateRef.current.mods
      );

      initDerived.nodes.forEach((n) => {
        const g = new THREE.Group();
        g.position.set(n.x, 0.18, n.z);

        const halo = new THREE.Mesh(
          new THREE.CircleGeometry(1.7, 24),
          new THREE.MeshBasicMaterial({ color: PALETTE.canvas })
        );
        halo.rotation.x = -Math.PI / 2;
        g.add(halo);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.15, 1.65, 28),
          new THREE.MeshBasicMaterial({
            color: PALETTE.route,
            side: THREE.DoubleSide
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.02;
        g.add(ring);

        const dot = new THREE.Mesh(
          new THREE.CircleGeometry(0.68, 20),
          new THREE.MeshBasicMaterial({ color: PALETTE.route })
        );
        dot.rotation.x = -Math.PI / 2;
        dot.position.y = 0.04;
        g.add(dot);

        const outline = new THREE.Mesh(
          new THREE.RingGeometry(1.85, 2.4, 28),
          new THREE.MeshBasicMaterial({
            color: PALETTE.ink,
            side: THREE.DoubleSide
          })
        );
        outline.rotation.x = -Math.PI / 2;
        outline.position.y = 0.03;
        g.add(outline);

        g.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.renderOrder = 10;
            const material = object.material as THREE.MeshBasicMaterial;
            material.depthTest = false;
            material.depthWrite = false;
          }
        });
        nodeGroup.add(g);
        nodeMeshes[n.id] = { halo, ring, dot, outline };
      });

      const homeGroup = new THREE.Group();
      homeGroup.position.set(home.x, 0.2, home.z);
      const homeOuter = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 3.2),
        new THREE.MeshBasicMaterial({ color: PALETTE.ink })
      );
      homeOuter.rotation.x = -Math.PI / 2;
      homeGroup.add(homeOuter);
      const homeInner = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 1.6),
        new THREE.MeshBasicMaterial({ color: PALETTE.canvas })
      );
      homeInner.rotation.x = -Math.PI / 2;
      homeInner.position.y = 0.02;
      homeGroup.add(homeInner);
      scene.add(homeGroup);

      const labelEls = places.map((p) => {
        const el = document.createElement('div');
        el.className =
          'mlabel' +
          (p.tone === 'water'
            ? ' mlabel--water'
            : p.tone === 'park'
              ? ' mlabel--park'
              : '');
        el.textContent = p.name;
        labelsRoot.appendChild(el);
        return { p, el };
      });

      const refreshScene = () => {
        const s = stateRef.current;
        const colors = presentationColors(s.highContrast, s.colorblind);
        const d = s.analysis ?? derive(s.scenario, s.hour, s.threshold, s.mods);
        const og = ovCanvas.getContext('2d');

        if (og) {
          const cw = ovCanvas.width;
          const ch = ovCanvas.height;
          og.clearRect(0, 0, cw, ch);

          for (let y = 0; y < ch; y += 2) {
            for (let x = 0; x < cw; x += 2) {
              const wx = WORLD.x0 + (x / cw) * (WORLD.x1 - WORLD.x0);
              const wz = WORLD.z0 + (y / ch) * (WORLD.z1 - WORLD.z0);
              if (wz > 41) continue;
              const area = areaAt(wx, wz);
              const n = hash(x * 0.37, y * 0.51);
              let off;
              if (area) off = area.type === 'park' ? -5.0 : 0.7;
              else if (onStreet(wx, wz)) off = 1.6;
              else off = 0.3;
              og.fillStyle = temperatureColor(d.air + off + n * 0.9 + (s.mods.sample ?? 0), s.colorblind);
              og.fillRect(x, y, 2, 2);
            }
          }
          ovTex.needsUpdate = true;
        }

        d.nodes.forEach((n) => {
          const m = nodeMeshes[n.id];
          if (!m) return;
          // Transparent objects sort after the thermal overlay, while remaining fully opaque.
          [m.halo, m.ring, m.dot, m.outline].forEach(mesh => {
            (mesh.material as THREE.MeshBasicMaterial).transparent = s.highContrast || s.colorblind;
          });
          const col = n.usable ? colors.route : colors.barrier;
          (m.ring.material as THREE.MeshBasicMaterial).color.set(col);
          (m.dot.material as THREE.MeshBasicMaterial).color.set(col);
          (m.outline.material as THREE.MeshBasicMaterial).color.set(colors.ink);
          m.outline.visible = s.selectedNodeId === n.id;
        });

        d.routes.forEach((r) => {
          const rm = routeMeshes.find((x) => x.id === r.id);
          if (!rm) return;
          rm.mesh.geometry = s.colorblind && !r.passable ? rm.dashed : rm.solid;
          rm.mat.transparent = s.highContrast || s.colorblind;
          (rm.outline.material as THREE.MeshBasicMaterial).transparent = s.highContrast || s.colorblind;
          const passable = r.passable;
          rm.mat.color.set(passable ? colors.route : colors.barrier);
          rm.mesh.visible = passable
            ? s.layers.routes && s.showOpenRoutes
            : s.layers.barriers && s.layers.routes;
          const selected = s.selectedRouteId === r.id;
          (rm.outline.material as THREE.MeshBasicMaterial).color.set(selected ? colors.ink : '#ffffff');
          rm.outline.visible = rm.mesh.visible && (selected || s.highContrast);
          rm.outline.renderOrder = selected ? 7 : 5;
          rm.mesh.renderOrder = selected ? 8 : 6;
        });
      };

      const syncLayers = () => {
        const l = stateRef.current.layers;
        overlay.visible = l.thermal;
        inst.visible = l.buildings;
        roofs.visible = l.buildings;
        routeGroup.visible = l.routes;
        nodeGroup.visible = l.nodes;
        refreshScene();
      };

      refreshFnRef.current = refreshScene;
      syncLayersFnRef.current = syncLayers;

      const v3 = new THREE.Vector3();
      const project = (x: number, z: number, y = 0.2) => {
        v3.set(x, y, z).project(camera);
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 600;
        return {
          x: (v3.x * 0.5 + 0.5) * w,
          y: (-v3.y * 0.5 + 0.5) * h,
          visible: v3.z < 1
        };
      };

      let dragging = false;
      let moved = false;
      let lastX = 0;
      let lastY = 0;
      let startX = 0,
        startY = 0;
      const canvas = renderer.domElement;
      canvas.style.touchAction = 'none';
      canvas.style.cursor = 'grab';

      const pickAt = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const st = stateRef.current;
        return pickMapFeature(
          { x: e.clientX - rect.left, y: e.clientY - rect.top },
          st.layers.nodes
            ? initDerived.nodes
                .map((n) => ({ id: n.id, point: project(n.x, n.z, 0.2) }))
                .filter((n) => n.point.visible)
            : [],
          st.layers.routes
            ? routeMeshes
                .filter((r) => r.mesh.visible)
                .map((r) => ({
                  id: r.id,
                  points: r.points.map((p) => project(p.x, p.z, p.y)),
                  highlighted: r.outline.visible
                }))
            : []
        );
      };

      const onPointerDown = (e: PointerEvent) => {
        setHover(null);
        dragging = true;
        moved = false;
        startX = lastX = e.clientX;
        startY = lastY = e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
        canvas.style.cursor = 'grabbing';
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) {
          if (e.pointerType !== 'touch') setHover(pickAt(e));
          return;
        }
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5)
          moved = true;
        lastX = e.clientX;
        lastY = e.clientY;
        if (cameraMode === '2d') {
          const scale = cam.size / (container.clientHeight || 600);
          target.x -= dx * scale;
          target.z -= dy * scale;
        } else {
          cam.azT -= dx * 0.005;
          cam.elT = clamp(cam.elT + dy * 0.004, 0.22, 1.5);
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!dragging) return;
        dragging = false;
        canvas.style.cursor = 'grab';
        if (moved) return;
        const feature = pickAt(e);
        if (feature?.kind === 'route') routePickRef.current?.(feature.id);
        else if (feature) onPickRef.current({ id: feature.id });
      };

      const onWheel = (e: WheelEvent) => {
        setHover(null);
        e.preventDefault();
        cam.sizeT = clamp(cam.sizeT + e.deltaY * 0.05, 30, 220);
      };

      const onCancel = () => {
        dragging = false;
        moved = true;
        canvas.style.cursor = 'grab';
      };
      const leave = () => setHover(null);
      canvas.addEventListener('pointerleave', leave);
      canvas.addEventListener('pointercancel', onCancel);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });

      const ro = new ResizeObserver(resize);
      ro.observe(container);

      controlsRef.current = {
        setMode: (mode) => {
          cameraMode = mode;
          if (mode === '2d') {
            cam.elT = 1.53;
            cam.azT = 0;
          } else {
            cam.elT = 0.55;
            cam.azT = 0.52;
          }
        },
        zoomBy: (factor) => {
          cam.sizeT = clamp(cam.sizeT * factor, 26, 220);
        },
        reset: () => {
          target.set(0, 0, -1);
          cam.azT = cameraMode === '2d' ? 0 : 0.52;
          cam.elT = cameraMode === '2d' ? 1.53 : 0.55;
          cam.sizeT = cameraMode === '2d' ? planSize : 84;
        }
      };

      let rafId = 0;

      const frame = () => {
        cam.az += (cam.azT - cam.az) * 0.14;
        cam.el += (cam.elT - cam.el) * 0.14;
        cam.size += (cam.sizeT - cam.size) * 0.14;

        if (Math.abs(camera.top - cam.size / 2) > 0.01) {
          const w = container.clientWidth || 800;
          const h = container.clientHeight || 600;
          const aspect = w / h;
          camera.left = (-cam.size * aspect) / 2;
          camera.right = (cam.size * aspect) / 2;
          camera.top = cam.size / 2;
          camera.bottom = -cam.size / 2;
          camera.updateProjectionMatrix();
        }
        applyCamera();

        labelEls.forEach((l) => {
          const p = project(l.p.x, l.p.z, 0.4);
          if (!p.visible) {
            l.el.style.display = 'none';
            return;
          }
          l.el.style.display = '';
          l.el.style.left = `${p.x}px`;
          l.el.style.top = `${p.y}px`;
        });

        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(frame);
      };

      applyCamera();
      syncLayers();
      resize();
      rafId = window.requestAnimationFrame(frame);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro.disconnect();
        canvas.removeEventListener('pointerleave', leave);
        canvas.removeEventListener('pointercancel', onCancel);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('wheel', onWheel);
        routeMeshes.forEach(route => route.dashed.dispose());
        renderer.dispose();
        container.innerHTML = '';
      };
    }

    function mountPlan(container: HTMLDivElement, labelsRoot: HTMLDivElement) {
      const canvas = document.createElement('canvas');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.appendChild(canvas);

      const city = buildCity();
      let zoomFactor = 1;
      let panX = 0,
        panY = 0;
      const projection = () => {
        const w = container.clientWidth || 800,
          h = container.clientHeight || 600;
        const scale = Math.min(w / 126, h / 104) * zoomFactor;
        return {
          scale,
          point: (x: number, z: number) => ({
            x: w / 2 + (x - 2) * scale + panX,
            y: h / 2 + (z - 4) * scale + panY
          })
        };
      };

      const draw = () => {
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 600;
        canvas.width = w * 2;
        canvas.height = h * 2;
        let g: CanvasRenderingContext2D | null = null;
        try {
          g = canvas.getContext('2d');
        } catch {
          g = null;
        }
        if (!g) return;

        g.setTransform(2, 0, 0, 2, 0, 0);
        g.clearRect(0, 0, w, h);
        g.fillStyle = PALETTE.paper;
        g.fillRect(0, 0, w, h);

        const { scale: s, point } = projection();
        const X = (x: number) => point(x, 0).x;
        const Y = (z: number) => point(0, z).y;

        g.fillStyle = PALETTE.ground;
        g.fillRect(
          X(WORLD.x0),
          Y(WORLD.z0),
          (WORLD.x1 - WORLD.x0) * s,
          (WORLD.z1 - WORLD.z0) * s
        );

        const st = stateRef.current;
        const colors = presentationColors(st.highContrast, st.colorblind);
        const d = st.analysis ?? derive(st.scenario, st.hour, st.threshold, st.mods);

        if (st.layers.thermal) {
          const cols = 40;
          const rows = 36;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const x = WORLD.x0 + ((c + 0.5) / cols) * (WORLD.x1 - WORLD.x0);
              const z = WORLD.z0 + ((r + 0.5) / rows) * (WORLD.z1 - WORLD.z0);
              const n = hash(c * 3.7, r * 5.1);
              const area = areaAt(x, z);
              const off = area
                ? area.type === 'park'
                  ? -4.8
                  : 0.7
                : onStreet(x, z)
                  ? 1.6
                  : 0.3;
              g.globalAlpha = 0.5;
              g.fillStyle = temperatureColor(d.air + off + n * 0.8 + (st.mods.sample ?? 0), st.colorblind);
              g.fillRect(
                X(WORLD.x0 + (c / cols) * 124),
                Y(WORLD.z0 + (r / rows) * 102),
                (124 / cols) * s + 1,
                (102 / rows) * s + 1
              );
            }
          }
          g.globalAlpha = 1;
        }

        openAreas.forEach((a) => {
          g.fillStyle = a.type === 'park' ? PALETTE.park : PALETTE.square;
          g.fillRect(X(a.x), Y(a.z), a.w * s, a.d * s);
        });

        g.fillStyle = PALETTE.water;
        g.fillRect(X(WORLD.x0), Y(41), (WORLD.x1 - WORLD.x0) * s, 15 * s);

        g.strokeStyle = PALETTE.street;
        g.lineWidth = 1.5 * s;
        streetsX.forEach((x) => {
          g.beginPath();
          g.moveTo(X(x), Y(WORLD.z0));
          g.lineTo(X(x), Y(42));
          g.stroke();
        });
        streetsZ.forEach((z) => {
          g.beginPath();
          g.moveTo(X(WORLD.x0), Y(z));
          g.lineTo(X(WORLD.x1), Y(z));
          g.stroke();
        });

        if (st.layers.buildings) {
          city
            .slice()
            .sort((a, b) => a.z - b.z)
            .forEach((b) => {
              const base = PALETTE.block[b.tone % PALETTE.block.length];
              g.fillStyle = 'rgba(25,63,59,0.12)';
              const off = Math.min(3, b.h * 0.55);
              g.fillRect(X(b.x) + off, Y(b.z) + off, b.w * s, b.d * s);
              g.fillStyle = base;
              g.fillRect(X(b.x), Y(b.z), b.w * s, b.d * s);
            });
        }

        if (st.layers.routes) {
          const visibleRoutes = d.routes.filter((route) =>
            route.passable ? st.showOpenRoutes : st.layers.barriers
          );
          const selected = visibleRoutes.find(
            (route) => route.id === st.selectedRouteId
          );
          const drawRoute = (route: (typeof visibleRoutes)[number]) => {
            g.beginPath();
            route.path.forEach((p, i) => {
              if (i) g.lineTo(X(p[0]), Y(p[1]));
              else g.moveTo(X(p[0]), Y(p[1]));
            });
            if (st.highContrast) {
              g.strokeStyle = '#ffffff';
              g.lineWidth = 9;
              g.stroke();
            }
            if (route === selected) {
              g.strokeStyle = colors.ink;
              g.lineWidth = 7;
              g.stroke();
            }
            g.setLineDash(st.colorblind && !route.passable ? [10, 6] : []);
            g.strokeStyle = route.passable ? colors.route : colors.barrier;
            g.lineWidth = route === selected || route.passable || st.colorblind ? 3.4 : 1.6;
            g.stroke();
            g.setLineDash([]);
          };
          visibleRoutes.filter((route) => route !== selected).forEach(drawRoute);
          if (selected) drawRoute(selected);
        }

        if (st.layers.nodes) {
          d.nodes.forEach((n) => {
            if (st.selectedNodeId === n.id) {
              g.beginPath();
              g.strokeStyle = colors.ink;
              g.lineWidth = 2.5;
              g.arc(X(n.x), Y(n.z), 11, 0, Math.PI * 2);
              g.stroke();
            }
            g.beginPath();
            g.fillStyle = colors.canvas;
            g.arc(X(n.x), Y(n.z), 7, 0, Math.PI * 2);
            g.fill();
            g.lineWidth = 1.6;
            g.strokeStyle = n.usable ? colors.route : colors.barrier;
            g.stroke();
            g.beginPath();
            g.fillStyle = n.usable ? colors.route : colors.barrier;
            g.arc(X(n.x), Y(n.z), 2.6, 0, Math.PI * 2);
            g.fill();
          });
        }

        labelsRoot.innerHTML = '';
        places.forEach((p) => {
          const el = document.createElement('div');
          el.className =
            'mlabel' +
            (p.tone === 'water'
              ? ' mlabel--water'
              : p.tone === 'park'
                ? ' mlabel--park'
                : '');
          el.textContent = p.name;
          el.style.left = `${X(p.x)}px`;
          el.style.top = `${Y(p.z)}px`;
          labelsRoot.appendChild(el);
        });
      };

      refreshFnRef.current = draw;
      syncLayersFnRef.current = draw;
      controlsRef.current = {
        setMode: () => draw(),
        zoomBy: (factor) => {
          zoomFactor = clamp(zoomFactor / factor, 0.5, 2.5);
          draw();
        },
        reset: () => {
          zoomFactor = 1;
          panX = 0;
          panY = 0;
          draw();
        }
      };

      let pointer: {
        x: number;
        y: number;
        lastX: number;
        lastY: number;
        moved: boolean;
      } | null = null;
      const pickAt = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect(),
          st = stateRef.current;
        const d = st.analysis ?? derive(st.scenario, st.hour, st.threshold, st.mods),
          { point } = projection();
        return pickMapFeature(
          { x: e.clientX - rect.left, y: e.clientY - rect.top },
          st.layers.nodes
            ? d.nodes.map((n) => ({ id: n.id, point: point(n.x, n.z) }))
            : [],
          st.layers.routes
            ? d.routes
                .filter((r) =>
                  r.passable ? st.showOpenRoutes : st.layers.barriers
                )
                .map((r) => ({
                  id: r.id,
                  points: r.path.map(([x, z]) => point(x, z)),
                  highlighted: r.id === st.selectedRouteId
                }))
            : []
        );
      };

      const down = (e: PointerEvent) => {
        setHover(null);
        pointer = {
          x: e.clientX,
          y: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          moved: false
        };
        canvas.setPointerCapture?.(e.pointerId);
      };
      const move = (e: PointerEvent) => {
        if (!pointer) {
          if (e.pointerType !== 'touch') setHover(pickAt(e));
          return;
        }
        if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 5)
          pointer.moved = true;
        if (pointer.moved) {
          panX += e.clientX - pointer.lastX;
          panY += e.clientY - pointer.lastY;
          draw();
        }
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
      };
      const up = (e: PointerEvent) => {
        if (!pointer) return;
        const moved = pointer.moved;
        pointer = null;
        if (moved) return;
        const feature = pickAt(e);
        if (feature?.kind === 'route') routePickRef.current?.(feature.id);
        else if (feature) onPickRef.current({ id: feature.id });
      };
      const cancel = () => {
        pointer = null;
      };
      const wheel = (e: WheelEvent) => {
        setHover(null);
        e.preventDefault();
        zoomFactor = clamp(zoomFactor * Math.exp(-e.deltaY * 0.001), 0.5, 2.5);
        draw();
      };
      canvas.style.touchAction = 'none';
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      const leave = () => setHover(null);
      canvas.addEventListener('pointerleave', leave);
      canvas.addEventListener('pointercancel', cancel);
      canvas.addEventListener('wheel', wheel, { passive: false });
      draw();
      const ro = new ResizeObserver(draw);
      ro.observe(container);

      return () => {
        ro.disconnect();
        canvas.removeEventListener('pointerdown', down);
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        canvas.removeEventListener('pointerleave', leave);
        canvas.removeEventListener('pointercancel', cancel);
        canvas.removeEventListener('wheel', wheel);
        container.innerHTML = '';
      };
    }
  }, []);

  return (
    <>
      <div ref={hostRef} className="map" aria-label="Map of central Torino" />
      {hover && <div role="tooltip" className="map-hover"><FeatureReadout feature={hover} state={analysis ?? derive(scenario, hour, threshold, mods)} /></div>}
    </>
  );
});
