import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  type DomainTreeBranch,
  type EventTreeModel,
  type EventTreeNode,
  type TreeMonthSlot,
  type TreeSentiment,
} from '../utils/eventTreeBuilder';

export type CameraPreset = 'overview' | 'timeline' | 'crown';

interface EventTreeCanvasProps {
  model: EventTreeModel;
  visibleDomains: DomainTreeBranch[];
  visibleMonths: TreeMonthSlot[];
  visibleNodes: EventTreeNode[];
  selectedNodeId: string | null;
  showNodeNotes: boolean;
  cameraPreset: CameraPreset;
  cameraPresetNonce: number;
  onSelectNode: (node: EventTreeNode | null) => void;
  onHoverNode: (node: EventTreeNode | null, screenPos?: { x: number; y: number }) => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function detectSoftwareWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStageDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EAE3D5';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const rings = [470, 410, 320, 220, 120];
  rings.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 0 ? 'rgba(154, 52, 18, 0.42)' : 'rgba(87, 83, 78, 0.22)';
    ctx.lineWidth = idx === 0 ? 3.5 : 1.5;
    ctx.stroke();
  });

  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 120, cy + Math.sin(angle) * 120);
    ctx.lineTo(cx + Math.cos(angle) * 470, cy + Math.sin(angle) * 470);
    ctx.strokeStyle = 'rgba(87, 83, 78, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const inner = i % 6 === 0 ? 444 : 458;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * 470, cy + Math.sin(angle) * 470);
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.30)';
    ctx.lineWidth = i % 6 === 0 ? 2 : 1;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(28, 25, 23, 0.32)');
  grad.addColorStop(0.55, 'rgba(28, 25, 23, 0.11)');
  grad.addColorStop(1, 'rgba(28, 25, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createNodePlaqueTexture(
  node: EventTreeNode,
  maxAnisotropy: number,
  isSelected: boolean
): THREE.CanvasTexture {
  const w = 640;
  const h = 196;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const palette =
    node.sentiment === 'positive'
      ? { border: '#15803D', badgeBg: '#16A34A', softBg: '#F0FDF4', text: '#166534', icon: '✓' }
      : node.sentiment === 'caution'
        ? { border: '#B91C1C', badgeBg: '#DC2626', softBg: '#FEF2F2', text: '#991B1B', icon: '!' }
        : { border: '#B45309', badgeBg: '#D97706', softBg: '#FFFBEB', text: '#92400E', icon: '◆' };

  // Solid crisp card surface
  roundRectPath(ctx, 10, 10, w - 20, h - 20, 22);
  ctx.fillStyle = isSelected ? '#FFFFFF' : '#FBF9F5';
  ctx.fill();
  ctx.lineWidth = isSelected ? 7 : 4;
  ctx.strokeStyle = isSelected ? '#1C1917' : palette.border;
  ctx.stroke();

  // Tinted left accent strip
  roundRectPath(ctx, 14, 14, 104, h - 28, 18);
  ctx.fillStyle = palette.softBg;
  ctx.fill();

  // Vivid Status Icon Circle (Green / Yellow / Red)
  ctx.beginPath();
  ctx.arc(66, h / 2, 34, 0, Math.PI * 2);
  ctx.fillStyle = palette.badgeBg;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.icon, 66, h / 2 + 2);

  // Precise Tree Note (Main Headline)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1C1917';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  const note = node.treeNote.length > 30 ? node.treeNote.slice(0, 29) + '…' : node.treeNote;
  ctx.fillText(note, 134, 72);

  // Sub-line: PD Label + Month
  ctx.fillStyle = palette.text;
  ctx.font = '700 23px "JetBrains Mono", monospace';
  const sub = `${node.pdLabel} · ${node.monthLabel}`;
  ctx.fillText(sub.length > 36 ? sub.slice(0, 35) + '…' : sub, 134, 118);

  // Polarity + Scenario + Date Window
  ctx.fillStyle = '#57534E';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  const line3 = `${node.polarity} · ${node.scenarioId} · ${node.dateWindow}`;
  ctx.fillText(line3.length > 42 ? line3.slice(0, 41) + '…' : line3, 134, 156);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSignpostTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 132;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  roundRectPath(ctx, 8, 8, w - 16, h - 16, 18);
  ctx.fillStyle = '#1C1917';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FBF9F5';
  ctx.font = '700 32px "Fraunces", Georgia, serif';
  ctx.fillText(title.length > 26 ? title.slice(0, 25) + '…' : title, w / 2, 56);

  ctx.fillStyle = '#E5DFD3';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(subtitle.length > 34 ? subtitle.slice(0, 33) + '…' : subtitle, w / 2, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMonthPdTexture(
  monthLabel: string,
  pdLabel: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 460;
  const h = 124;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  roundRectPath(ctx, 8, 8, w - 16, h - 16, 16);
  ctx.fillStyle = '#FBF9F5';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#9A3412';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#9A3412';
  ctx.font = '700 30px "Fraunces", Georgia, serif';
  ctx.fillText(monthLabel, w / 2, 52);

  ctx.fillStyle = '#1C1917';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText(pdLabel.length > 30 ? pdLabel.slice(0, 29) + '…' : pdLabel, w / 2, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).geometry) {
      (obj as THREE.Mesh).geometry.dispose();
    }
    const mat = (obj as THREE.Mesh).material;
    if (mat) {
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        const std = m as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
        if (std.map) std.map.dispose();
        m.dispose();
      }
    }
  });
}

const SENTIMENT_COLORS: Record<
  TreeSentiment,
  { color: number; emissive: number; collar: number }
> = {
  positive: { color: 0x16a34a, emissive: 0x15803d, collar: 0xb48a3e },
  neutral: { color: 0xeab308, emissive: 0xa16207, collar: 0x92400e },
  caution: { color: 0xdc2626, emissive: 0x991b1b, collar: 0x44403c },
};

const DOMAIN_ACCENTS: Record<string, string> = {
  career: '#9A3412',
  finance: '#15803D',
  relationships: '#BE123C',
  family: '#B45309',
  property_legal: '#1E3A8A',
  education_growth: '#0F766E',
  health: '#4D7C0F',
};

export const EventTreeCanvas: React.FC<EventTreeCanvasProps> = ({
  model,
  visibleDomains,
  visibleMonths,
  visibleNodes,
  selectedNodeId,
  showNodeNotes,
  cameraPreset,
  cameraPresetNonce,
  onSelectNode,
  onHoverNode,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const onSelectRef = useRef(onSelectNode);
  const onHoverRef = useRef(onHoverNode);
  onSelectRef.current = onSelectNode;
  onHoverRef.current = onHoverNode;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    treeGroup: THREE.Group;
    clickableProxies: THREE.Mesh[];
    nodeMap: Map<string, { node: EventTreeNode; haloMesh: THREE.Mesh }>;
    requestRender: () => void;
    transitionTarget: {
      camPos: THREE.Vector3;
      lookAt: THREE.Vector3;
      active: boolean;
    };
    isSoftwareGl: boolean;
    treeBounds: { center: THREE.Vector3; radius: number };
    hasSnappedInitialCamera: boolean;
  } | null>(null);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGl();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 640;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3efe6);
    // Keep view crisp without distance haze
    scene.fog = null;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 400);
    camera.position.set(0, 12, 28);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x786552, 1.0);
    hemiLight.position.set(0, 45, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7e8, 1.85);
    keyLight.position.set(18, 32, 22);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 110;
    const d = 32;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.72);
    rimLight.position.set(-20, 18, -24);
    scene.add(rimLight);

    // Ground Stage & Astrolabe Plinth Group
    const stageGroup = new THREE.Group();
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const contactTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 46),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.42,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.03;
    stageGroup.add(contactPlane);

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      roughness: 0.85,
      metalness: 0.05,
    });
    const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.7, 0.36, 48), plinthMat);
    plinthBase.position.y = 0.18;
    plinthBase.receiveShadow = true;
    stageGroup.add(plinthBase);

    const dialTex = createStageDialTexture(maxAnisotropy);
    const dialDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(4.05, 4.05, 0.04, 48),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.62,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    dialDisk.position.y = 0.37;
    dialDisk.receiveShadow = true;
    stageGroup.add(dialDisk);

    const brassRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.08, 0.07, 16, 64),
      new THREE.MeshStandardMaterial({
        color: 0xb08a42,
        roughness: 0.25,
        metalness: 0.85,
      })
    );
    brassRim.rotation.x = Math.PI / 2;
    brassRim.position.y = 0.38;
    stageGroup.add(brassRim);

    scene.add(stageGroup);

    const treeGroup = new THREE.Group();
    scene.add(treeGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 140;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 5.2, 0);

    const transitionTarget = {
      camPos: new THREE.Vector3(0, 12, 28),
      lookAt: new THREE.Vector3(0, 5.2, 0),
      active: false,
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastClockTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.1, Math.max(0.001, (now - lastClockTime) / 1000));
        lastClockTime = now;

        let needsMoreFrames = false;
        if (transitionTarget.active) {
          const lambda = 8.0;
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            transitionTarget.camPos.x,
            lambda,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            transitionTarget.camPos.y,
            lambda,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            transitionTarget.camPos.z,
            lambda,
            dt
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            transitionTarget.lookAt.x,
            lambda,
            dt
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            transitionTarget.lookAt.y,
            lambda,
            dt
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            transitionTarget.lookAt.z,
            lambda,
            dt
          );

          const distPos = camera.position.distanceTo(transitionTarget.camPos);
          const distTarget = controls.target.distanceTo(transitionTarget.lookAt);
          if (distPos < 0.05 && distTarget < 0.05) {
            camera.position.copy(transitionTarget.camPos);
            controls.target.copy(transitionTarget.lookAt);
            transitionTarget.active = false;
          } else {
            needsMoreFrames = true;
          }
        }

        const controlsChanged = controls.update();
        if (controlsChanged && controls.enableDamping) {
          needsMoreFrames = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    const onControlStart = () => {
      transitionTarget.active = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting setup (Layer 1 clickable proxy spheres)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;
    let lastHoveredId: string | null = null;

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;

      const currentRefs = sceneRefs.current;
      if (!currentRefs) return;

      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(currentRefs.clickableProxies, false);
      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as string | undefined;
        const entry = nodeId ? currentRefs.nodeMap.get(nodeId) : undefined;
        if (entry) {
          onSelectRef.current(entry.node);
          return;
        }
      }
      onSelectRef.current(null);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 40) return;
      lastHoverTime = now;

      const currentRefs = sceneRefs.current;
      if (!currentRefs) return;

      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(currentRefs.clickableProxies, false);
      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as string | undefined;
        const entry = nodeId ? currentRefs.nodeMap.get(nodeId) : undefined;
        if (entry) {
          renderer.domElement.style.cursor = 'pointer';
          if (lastHoveredId !== entry.node.id) {
            lastHoveredId = entry.node.id;
          }
          onHoverRef.current(entry.node, { x: e.clientX, y: e.clientY });
          return;
        }
      }
      if (lastHoveredId !== null) {
        lastHoveredId = null;
        renderer.domElement.style.cursor = 'grab';
        onHoverRef.current(null);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      treeGroup,
      clickableProxies: [],
      nodeMap: new Map(),
      requestRender,
      transitionTarget,
      isSoftwareGl,
      treeBounds: { center: new THREE.Vector3(0, 5, 0), radius: 14 },
      hasSnappedInitialCamera: false,
    };

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      disposeObject3D(stageGroup);
      disposeObject3D(treeGroup);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild 3D Event Tree geometry whenever filtered months, domains, nodes, or label settings change
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const { renderer, treeGroup, clickableProxies, nodeMap, requestRender } = refs;
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    disposeObject3D(treeGroup);
    treeGroup.clear();
    clickableProxies.length = 0;
    nodeMap.clear();

    const monthCount = Math.max(1, visibleMonths.length);
    const domainCount = Math.max(1, visibleDomains.length);
    const isSingleDomain = domainCount === 1;

    // Generous horizontal spacing per Month/PD so note plaques never overlap neighbors
    const monthSpacing = isSingleDomain
      ? monthCount <= 3
        ? 7.8
        : monthCount <= 6
          ? 6.4
          : 5.4
      : monthCount <= 3
        ? 6.2
        : 4.8;

    const domainZSpacing = isSingleDomain ? 0 : 6.2;
    const totalWidth = (monthCount - 1) * monthSpacing;
    const startX = -totalWidth / 2;
    const totalDepth = (domainCount - 1) * domainZSpacing;
    const startZ = -totalDepth / 2;

    const monthXMap = new Map<string, number>();
    visibleMonths.forEach((m, idx) => {
      monthXMap.set(m.monthKey, startX + idx * monthSpacing);
    });

    // Shared PBR materials
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x42352c,
      roughness: 0.74,
      metalness: 0.08,
    });
    const boughMat = new THREE.MeshStandardMaterial({
      color: 0x5c4b3f,
      roughness: 0.64,
      metalness: 0.14,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb08a42,
      roughness: 0.24,
      metalness: 0.86,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      roughness: 0.42,
      metalness: 0.35,
    });

    if (isSingleDomain) {
      // === SINGLE-DOMAIN SCULPTED UPRIGHT EVENT TREE ===
      const dom = visibleDomains[0];
      const domAccent = DOMAIN_ACCENTS[dom.domainId] || '#9A3412';

      // Root trunk rising cleanly from center astrolabe pedestal (0, 0.35, 0) up to Heartwood Crown (0, 3.6, 0)
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.35, 0),
        new THREE.Vector3(-0.25, 1.5, 0.12),
        new THREE.Vector3(0.15, 2.6, -0.08),
        new THREE.Vector3(0, 3.65, 0),
      ]);
      const trunkMesh = new THREE.Mesh(
        new THREE.TubeGeometry(trunkCurve, 24, 0.42, 14, false),
        trunkMat
      );
      trunkMesh.castShadow = !refs.isSoftwareGl;
      treeGroup.add(trunkMesh);

      const crownHub = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 18), brassMat);
      crownHub.position.set(0, 3.65, 0);
      treeGroup.add(crownHub);

      // Domain Canopy Crest Plaque right on the trunk fork
      const domTex = createSignpostTexture(
        dom.domainName,
        dom.ledgerLoaded
          ? `${dom.positiveCount}✓  ·  ${dom.neutralCount}◆  ·  ${dom.cautionCount}!`
          : `Baseline ${dom.baselineScore}% · Timeline Skeleton`,
        domAccent,
        maxAnisotropy
      );
      const domSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: domTex, transparent: true })
      );
      domSprite.position.set(0, 2.25, 1.15);
      domSprite.scale.set(4.8, 1.24, 1);
      treeGroup.add(domSprite);

      // Lower Timeline Rail & Month/PD Markers cleanly below the canopy
      const railZ = 2.6;
      if (visibleMonths.length > 0) {
        const railGeo = new THREE.CylinderGeometry(
          0.055,
          0.055,
          Math.max(4, totalWidth + 3),
          12
        );
        railGeo.rotateZ(Math.PI / 2);
        const railMesh = new THREE.Mesh(railGeo, railMat);
        railMesh.position.set(0, 0.18, railZ);
        treeGroup.add(railMesh);
      }

      // Build each Month + PD Main Branch radiating organically from Crown Hub (0, 3.65, 0)
      visibleMonths.forEach((m, mIdx) => {
        const mx = monthXMap.get(m.monthKey) ?? 0;
        const archProgress = monthCount === 1 ? 0.5 : mIdx / (monthCount - 1);
        const branchEndY = 4.9 + Math.sin(archProgress * Math.PI) * 1.45;
        const branchEndZ = ((mIdx % 2 === 0 ? -1 : 1) * 0.45) * (monthCount > 2 ? 1 : 0);

        const branchFork = new THREE.Vector3(mx, branchEndY, branchEndZ);
        const midX = mx * 0.48;
        const midY = 3.9 + Math.abs(archProgress - 0.5) * 0.6;
        const branchCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 3.65, 0),
          new THREE.Vector3(midX, midY, branchEndZ * 0.45),
          branchFork,
        ]);
        const branchMesh = new THREE.Mesh(
          new THREE.TubeGeometry(branchCurve, 20, 0.17, 10, false),
          boughMat
        );
        branchMesh.castShadow = !refs.isSoftwareGl;
        treeGroup.add(branchMesh);

        // Brass junction collar at Month/PD Fork
        const collar = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), brassMat);
        collar.position.copy(branchFork);
        treeGroup.add(collar);

        // Ground Month/PD Pylon + Delicate Plumb Guide + Plaque
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.72, 12), brassMat);
        pylon.position.set(mx, 0.36, railZ);
        treeGroup.add(pylon);

        const guideGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(mx, 0.5, railZ),
          branchFork,
        ]);
        const guideLine = new THREE.Line(
          guideGeo,
          new THREE.LineBasicMaterial({ color: 0xbdb4a4, transparent: true, opacity: 0.42 })
        );
        treeGroup.add(guideLine);

        const mTex = createMonthPdTexture(m.fullLabel, m.primaryPdLabel, maxAnisotropy);
        const mSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: mTex, transparent: true })
        );
        mSprite.position.set(mx, 1.32, railZ + 0.45);
        mSprite.scale.set(4.1, 1.1, 1);
        treeGroup.add(mSprite);

        // Event Nodes growing on this Month/PD Branch
        const monthNodes = visibleNodes.filter(
          (n) => n.domainId === dom.domainId && n.monthKey === m.monthKey
        );

        if (monthNodes.length === 0) {
          // Subtle structural bud cap so timeline branch endpoints still look finished
          const budCap = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.24, 0),
            new THREE.MeshStandardMaterial({
              color: 0xa8a29e,
              roughness: 0.55,
              metalness: 0.25,
            })
          );
          budCap.position.set(branchFork.x, branchFork.y + 0.55, branchFork.z);
          treeGroup.add(budCap);
        } else {
          monthNodes.forEach((node, slotIdx) => {
            const count = monthNodes.length;
            // Stagger vertically into clear non-overlapping tiers + subtle lateral fan
            const tierLift = 2.1 + slotIdx * 2.55;
            const xFan = count === 1 ? 0 : (slotIdx - (count - 1) / 2) * 1.45;
            const zFan =
              count === 1
                ? 0
                : (slotIdx % 2 === 0 ? -1 : 1) * (1.2 + Math.floor(slotIdx / 2) * 0.7);

            const nodePos = new THREE.Vector3(
              branchFork.x + xFan,
              branchFork.y + tierLift,
              branchFork.z + zFan
            );

            const midPt = _vec3A
              .copy(branchFork)
              .lerp(nodePos, 0.5)
              .add(_vec3B.set(xFan * 0.15, 0.55, 0));
            const twigCurve = new THREE.CatmullRomCurve3([
              branchFork.clone(),
              midPt.clone(),
              nodePos.clone(),
            ]);

            const sentTheme = SENTIMENT_COLORS[node.sentiment];
            const twigMat = new THREE.MeshStandardMaterial({
              color: sentTheme.collar,
              roughness: 0.44,
              metalness: 0.45,
            });
            const twigMesh = new THREE.Mesh(
              new THREE.TubeGeometry(twigCurve, 14, 0.075, 8, false),
              twigMat
            );
            treeGroup.add(twigMesh);

            // Multi-part sculpted 3D Event Node
            const nodeGroup = new THREE.Group();
            nodeGroup.position.copy(nodePos);

            const socketMesh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.16, 0.11, 0.28, 12),
              brassMat
            );
            socketMesh.position.y = -0.34;
            nodeGroup.add(socketMesh);

            const ringMat = new THREE.MeshStandardMaterial({
              color: sentTheme.collar,
              roughness: 0.22,
              metalness: 0.85,
            });
            const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 12, 28), ringMat);
            outerRing.rotation.x = Math.PI / 5;
            nodeGroup.add(outerRing);

            const gemGeo =
              node.sentiment === 'positive'
                ? new THREE.OctahedronGeometry(0.45, 0)
                : node.sentiment === 'caution'
                  ? new THREE.TetrahedronGeometry(0.5, 0)
                  : new THREE.DodecahedronGeometry(0.41, 0);

            const isSel = node.id === selectedNodeId;
            const gemMat = new THREE.MeshStandardMaterial({
              color: sentTheme.color,
              emissive: sentTheme.emissive,
              emissiveIntensity: isSel ? 0.72 : 0.34,
              roughness: 0.2,
              metalness: 0.16,
            });
            const gemMesh = new THREE.Mesh(gemGeo, gemMat);
            gemMesh.castShadow = !refs.isSoftwareGl;
            nodeGroup.add(gemMesh);

            const haloMat = new THREE.MeshBasicMaterial({
              color: 0x1c1917,
              transparent: true,
              opacity: isSel ? 0.92 : 0,
            });
            const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.04, 8, 32), haloMat);
            haloMesh.rotation.x = Math.PI / 2;
            nodeGroup.add(haloMesh);

            const proxy = new THREE.Mesh(
              new THREE.SphereGeometry(0.88, 10, 10),
              new THREE.MeshBasicMaterial({ visible: false })
            );
            proxy.layers.set(1);
            proxy.userData.nodeId = node.id;
            nodeGroup.add(proxy);
            clickableProxies.push(proxy);
            nodeMap.set(node.id, { node, haloMesh });

            treeGroup.add(nodeGroup);

            if (showNodeNotes || isSel) {
              const plaqueTex = createNodePlaqueTexture(node, maxAnisotropy, isSel);
              const plaqueSprite = new THREE.Sprite(
                new THREE.SpriteMaterial({ map: plaqueTex, transparent: true })
              );
              plaqueSprite.position.set(nodePos.x, nodePos.y + 1.18, nodePos.z);
              plaqueSprite.scale.set(isSel ? 4.4 : 3.9, isSel ? 1.35 : 1.19, 1);
              treeGroup.add(plaqueSprite);
            }
          });
        }
      });
    } else {
      // === ALL-7-DOMAINS OVERVIEW FOREST CANOPY ===
      const trunkX = Math.min(-totalWidth / 2 - 3.0, -4.5);
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.35, 0),
        new THREE.Vector3(trunkX * 0.35, 1.5, 0),
        new THREE.Vector3(trunkX * 0.78, 2.5, 0),
        new THREE.Vector3(trunkX, 3.4, 0),
      ]);
      const trunkMesh = new THREE.Mesh(
        new THREE.TubeGeometry(trunkCurve, 24, 0.36, 12, false),
        trunkMat
      );
      trunkMesh.castShadow = !refs.isSoftwareGl;
      treeGroup.add(trunkMesh);

      const crownHub = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 16), brassMat);
      crownHub.position.set(trunkX, 3.4, 0);
      treeGroup.add(crownHub);

      const frontZ = startZ + totalDepth + 3.6;
      if (visibleMonths.length > 0) {
        const railGeo = new THREE.CylinderGeometry(
          0.05,
          0.05,
          Math.max(3, totalWidth + 2.5),
          12
        );
        railGeo.rotateZ(Math.PI / 2);
        const railMesh = new THREE.Mesh(railGeo, railMat);
        railMesh.position.set(0, 0.15, frontZ);
        treeGroup.add(railMesh);
      }

      visibleMonths.forEach((m) => {
        const mx = monthXMap.get(m.monthKey) ?? 0;
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 0.7, 12), brassMat);
        pylon.position.set(mx, 0.35, frontZ);
        treeGroup.add(pylon);

        const guideLineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(mx, 0.15, startZ - 1.5),
          new THREE.Vector3(mx, 0.15, frontZ),
        ]);
        const guideLine = new THREE.Line(
          guideLineGeo,
          new THREE.LineBasicMaterial({ color: 0xbdb4a4, transparent: true, opacity: 0.48 })
        );
        treeGroup.add(guideLine);

        const tex = createMonthPdTexture(m.fullLabel, m.primaryPdLabel, maxAnisotropy);
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: tex, transparent: true })
        );
        sprite.position.set(mx, 1.38, frontZ + 0.55);
        sprite.scale.set(3.5, 0.94, 1);
        treeGroup.add(sprite);
      });

      const autoShowNotes = showNodeNotes && visibleNodes.length <= 24;

      visibleDomains.forEach((dom, domIdx) => {
        const dz = startZ + domIdx * domainZSpacing;
        const archRatio = 1 - Math.abs(domIdx - (domainCount - 1) / 2) / domainCount;
        const baseBoughY = 3.4 + archRatio * 2.2;
        const domAccent = DOMAIN_ACCENTS[dom.domainId] || '#9A3412';

        const boughPoints: THREE.Vector3[] = [
          new THREE.Vector3(trunkX, 3.4, 0),
          new THREE.Vector3(trunkX + 1.5, baseBoughY, dz * 0.65),
        ];

        visibleMonths.forEach((m, mIdx) => {
          const mx = monthXMap.get(m.monthKey) ?? 0;
          const gentleLift = Math.sin(((mIdx + 1) / Math.max(1, monthCount)) * Math.PI) * 0.7;
          boughPoints.push(new THREE.Vector3(mx, baseBoughY + gentleLift, dz));
        });

        if (boughPoints.length >= 2) {
          const boughCurve = new THREE.CatmullRomCurve3(boughPoints);
          const boughMesh = new THREE.Mesh(
            new THREE.TubeGeometry(boughCurve, Math.max(20, monthCount * 8), 0.13, 10, false),
            boughMat
          );
          boughMesh.castShadow = !refs.isSoftwareGl;
          treeGroup.add(boughMesh);

          const domLabelPos = boughPoints[1];
          const domTex = createSignpostTexture(
            dom.shortLabel,
            dom.ledgerLoaded
              ? `${dom.positiveCount}✓ · ${dom.neutralCount}◆ · ${dom.cautionCount}!`
              : `Baseline ${dom.baselineScore}%`,
            domAccent,
            maxAnisotropy
          );
          const domSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: domTex, transparent: true })
          );
          domSprite.position.set(domLabelPos.x - 1.4, domLabelPos.y + 0.95, dz);
          domSprite.scale.set(3.8, 0.98, 1);
          treeGroup.add(domSprite);

          visibleMonths.forEach((m, mIdx) => {
            const mx = monthXMap.get(m.monthKey) ?? 0;
            const gentleLift = Math.sin(((mIdx + 1) / Math.max(1, monthCount)) * Math.PI) * 0.7;
            const collar = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), brassMat);
            collar.position.set(mx, baseBoughY + gentleLift, dz);
            treeGroup.add(collar);
          });
        }

        const domVisibleNodes = visibleNodes.filter((n) => n.domainId === dom.domainId);
        const byMonth = new Map<string, EventTreeNode[]>();
        for (const n of domVisibleNodes) {
          const list = byMonth.get(n.monthKey) || [];
          list.push(n);
          byMonth.set(n.monthKey, list);
        }

        byMonth.forEach((monthNodes, mKey) => {
          const mIdx = visibleMonths.findIndex((m) => m.monthKey === mKey);
          const mx = monthXMap.get(mKey) ?? 0;
          const gentleLift =
            mIdx >= 0 ? Math.sin(((mIdx + 1) / Math.max(1, monthCount)) * Math.PI) * 0.7 : 0;
          const junctionY = baseBoughY + gentleLift;

          monthNodes.forEach((node, slotIdx) => {
            const count = monthNodes.length;
            const xOffset = count === 1 ? 0 : (slotIdx - (count - 1) / 2) * 1.15;
            const yLift = 1.65 + slotIdx * 1.35;
            const zOffset = count === 1 ? 0 : (slotIdx % 2 === 0 ? -1 : 1) * 0.95;

            const nodePos = new THREE.Vector3(mx + xOffset, junctionY + yLift, dz + zOffset);
            const midPt = _vec3A
              .set(mx, junctionY, dz)
              .lerp(nodePos, 0.5)
              .add(_vec3B.set(0, 0.45, 0));
            const twigCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(mx, junctionY, dz),
              midPt.clone(),
              nodePos.clone(),
            ]);

            const sentTheme = SENTIMENT_COLORS[node.sentiment];
            const twigMat = new THREE.MeshStandardMaterial({
              color: sentTheme.collar,
              roughness: 0.45,
              metalness: 0.45,
            });
            const twigMesh = new THREE.Mesh(
              new THREE.TubeGeometry(twigCurve, 12, 0.055, 7, false),
              twigMat
            );
            treeGroup.add(twigMesh);

            const nodeGroup = new THREE.Group();
            nodeGroup.position.copy(nodePos);

            const socketMesh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.13, 0.09, 0.24, 12),
              brassMat
            );
            socketMesh.position.y = -0.28;
            nodeGroup.add(socketMesh);

            const ringMat = new THREE.MeshStandardMaterial({
              color: sentTheme.collar,
              roughness: 0.24,
              metalness: 0.85,
            });
            const outerRing = new THREE.Mesh(
              new THREE.TorusGeometry(0.48, 0.05, 12, 28),
              ringMat
            );
            outerRing.rotation.x = Math.PI / 5;
            nodeGroup.add(outerRing);

            const gemGeo =
              node.sentiment === 'positive'
                ? new THREE.OctahedronGeometry(0.38, 0)
                : node.sentiment === 'caution'
                  ? new THREE.TetrahedronGeometry(0.42, 0)
                  : new THREE.DodecahedronGeometry(0.35, 0);

            const isSel = node.id === selectedNodeId;
            const gemMat = new THREE.MeshStandardMaterial({
              color: sentTheme.color,
              emissive: sentTheme.emissive,
              emissiveIntensity: isSel ? 0.68 : 0.32,
              roughness: 0.22,
              metalness: 0.16,
            });
            const gemMesh = new THREE.Mesh(gemGeo, gemMat);
            gemMesh.castShadow = !refs.isSoftwareGl;
            nodeGroup.add(gemMesh);

            const haloMat = new THREE.MeshBasicMaterial({
              color: 0x1c1917,
              transparent: true,
              opacity: isSel ? 0.92 : 0,
            });
            const haloMesh = new THREE.Mesh(
              new THREE.TorusGeometry(0.64, 0.035, 8, 32),
              haloMat
            );
            haloMesh.rotation.x = Math.PI / 2;
            nodeGroup.add(haloMesh);

            const proxy = new THREE.Mesh(
              new THREE.SphereGeometry(0.75, 10, 10),
              new THREE.MeshBasicMaterial({ visible: false })
            );
            proxy.layers.set(1);
            proxy.userData.nodeId = node.id;
            nodeGroup.add(proxy);
            clickableProxies.push(proxy);
            nodeMap.set(node.id, { node, haloMesh });

            treeGroup.add(nodeGroup);

            if (autoShowNotes || isSel) {
              const plaqueTex = createNodePlaqueTexture(node, maxAnisotropy, isSel);
              const plaqueSprite = new THREE.Sprite(
                new THREE.SpriteMaterial({ map: plaqueTex, transparent: true })
              );
              plaqueSprite.position.set(nodePos.x, nodePos.y + 1.05, nodePos.z);
              plaqueSprite.scale.set(isSel ? 3.8 : 3.2, isSel ? 1.16 : 0.98, 1);
              treeGroup.add(plaqueSprite);
            }
          });
        });
      });
    }

    // Compute exact bounding sphere so the tree ALWAYS fits cleanly in the viewport
    const box = new THREE.Box3().setFromObject(treeGroup);
    const sphere = new THREE.Sphere();
    if (!box.isEmpty()) {
      box.getBoundingSphere(sphere);
    } else {
      sphere.center.set(0, 4.5, 0);
      sphere.radius = 10;
    }
    refs.treeBounds = { center: sphere.center.clone(), radius: Math.max(8, sphere.radius) };
    refs.controls.maxDistance = Math.max(85, refs.treeBounds.radius * 4.5);

    // Snap camera immediately on very first render so the tree appears centered right away
    if (!refs.hasSnappedInitialCamera) {
      refs.hasSnappedInitialCamera = true;
      const fovRad = THREE.MathUtils.degToRad(refs.camera.fov);
      const fitDist = (refs.treeBounds.radius / Math.sin(fovRad / 2)) * 0.94;
      refs.camera.position.set(
        refs.treeBounds.center.x,
        refs.treeBounds.center.y + fitDist * 0.24,
        refs.treeBounds.center.z + fitDist * 0.95
      );
      refs.controls.target.copy(refs.treeBounds.center);
      refs.controls.update();
    }

    requestRender();
  }, [model, visibleDomains, visibleMonths, visibleNodes, selectedNodeId, showNodeNotes]);

  // Smooth Camera Preset Choreography anchored to computed bounding sphere
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const { center, radius } = refs.treeBounds;
    const fovRad = THREE.MathUtils.degToRad(refs.camera.fov);
    const fitDist = (radius / Math.sin(fovRad / 2)) * 0.94;

    if (cameraPreset === 'timeline') {
      refs.transitionTarget.camPos.set(
        center.x,
        center.y + fitDist * 0.08,
        center.z + fitDist * 1.02
      );
      refs.transitionTarget.lookAt.copy(center);
    } else if (cameraPreset === 'crown') {
      refs.transitionTarget.camPos.set(
        center.x,
        center.y + fitDist * 0.95,
        center.z + fitDist * 0.34
      );
      refs.transitionTarget.lookAt.copy(center);
    } else {
      refs.transitionTarget.camPos.set(
        center.x - fitDist * 0.14,
        center.y + fitDist * 0.24,
        center.z + fitDist * 0.94
      );
      refs.transitionTarget.lookAt.copy(center);
    }
    refs.transitionTarget.active = true;
    refs.requestRender();
  }, [
    cameraPreset,
    cameraPresetNonce,
    visibleMonths.length,
    visibleDomains.length,
    model.hasRealLedgers,
  ]);

  if (contextLost) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#F3EFE6] text-center p-6 space-y-2">
        <p className="font-serif text-lg font-semibold text-[#1C1917]">
          3D Viewport Context Interrupted
        </p>
        <p className="text-xs text-[#57534E]">
          WebGL rendering context was paused by the browser. Reload or switch tabs to restore.
        </p>
      </div>
    );
  }

  return <div ref={mountRef} className="w-full h-full relative select-none" />;
};
