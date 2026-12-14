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

  // Subtle concentric rings
  const rings = [470, 410, 320, 220, 120];
  rings.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 0 ? 'rgba(154, 52, 18, 0.35)' : 'rgba(87, 83, 78, 0.18)';
    ctx.lineWidth = idx === 0 ? 3 : 1.5;
    ctx.stroke();
  });

  // 12 zodiacal radial spokes
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 120, cy + Math.sin(angle) * 120);
    ctx.lineTo(cx + Math.cos(angle) * 470, cy + Math.sin(angle) * 470);
    ctx.strokeStyle = 'rgba(87, 83, 78, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Degree ticks
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const inner = i % 6 === 0 ? 445 : 458;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * 470, cy + Math.sin(angle) * 470);
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.28)';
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
  grad.addColorStop(0, 'rgba(28, 25, 23, 0.34)');
  grad.addColorStop(0.55, 'rgba(28, 25, 23, 0.12)');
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
  const w = 512;
  const h = 152;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const palette =
    node.sentiment === 'positive'
      ? { border: '#15803D', badgeBg: '#16A34A', text: '#14532D', icon: '✓' }
      : node.sentiment === 'caution'
        ? { border: '#B91C1C', badgeBg: '#DC2626', text: '#991B1B', icon: '!' }
        : { border: '#B45309', badgeBg: '#D97706', text: '#92400E', icon: '◆' };

  // Card background
  roundRectPath(ctx, 8, 8, w - 16, h - 16, 18);
  ctx.fillStyle = isSelected ? '#FFFDF8' : 'rgba(251, 249, 245, 0.96)';
  ctx.fill();
  ctx.lineWidth = isSelected ? 6 : 3;
  ctx.strokeStyle = isSelected ? '#1C1917' : palette.border;
  ctx.stroke();

  // Small status icon circle on the left (Green / Yellow / Red)
  ctx.beginPath();
  ctx.arc(54, h / 2, 26, 0, Math.PI * 2);
  ctx.fillStyle = palette.badgeBg;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.icon, 54, h / 2 + 1);

  // Precise tree note text
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1C1917';
  ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
  const note = node.treeNote.length > 32 ? node.treeNote.slice(0, 31) + '…' : node.treeNote;
  ctx.fillText(note, 96, 62);

  // Sub-line: PD label · Month · Domain
  ctx.fillStyle = palette.text;
  ctx.font = '600 19px "JetBrains Mono", monospace';
  const sub = `${node.pdLabel} · ${node.monthLabel} · ${node.domainShortLabel}`;
  ctx.fillText(sub.length > 40 ? sub.slice(0, 39) + '…' : sub, 96, 98);

  // Polarity + Trigger short
  ctx.fillStyle = '#57534E';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  const line3 = `${node.polarity} · ${node.scenarioId} · ${node.dateWindow}`;
  ctx.fillText(line3.length > 44 ? line3.slice(0, 43) + '…' : line3, 96, 126);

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
  const w = 440;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  roundRectPath(ctx, 6, 6, w - 12, h - 12, 16);
  ctx.fillStyle = 'rgba(28, 25, 23, 0.92)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FBF9F5';
  ctx.font = '700 26px "Fraunces", Georgia, serif';
  ctx.fillText(title.length > 26 ? title.slice(0, 25) + '…' : title, w / 2, 48);

  ctx.fillStyle = '#E5DFD3';
  ctx.font = '600 19px "JetBrains Mono", monospace';
  ctx.fillText(subtitle.length > 34 ? subtitle.slice(0, 33) + '…' : subtitle, w / 2, 84);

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
  const w = 384;
  const h = 104;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  roundRectPath(ctx, 6, 6, w - 12, h - 12, 14);
  ctx.fillStyle = 'rgba(251, 249, 245, 0.96)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#9A3412';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#9A3412';
  ctx.font = '700 24px "Fraunces", Georgia, serif';
  ctx.fillText(monthLabel, w / 2, 44);

  ctx.fillStyle = '#1C1917';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(pdLabel.length > 28 ? pdLabel.slice(0, 27) + '…' : pdLabel, w / 2, 78);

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
  positive: { color: 0x16a34a, emissive: 0x14532d, collar: 0xb48a3e },
  neutral: { color: 0xeab308, emissive: 0x854d0e, collar: 0xa16207 },
  caution: { color: 0xdc2626, emissive: 0x7f1d1d, collar: 0x44403c },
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
    scene.fog = new THREE.FogExp2(0xf3efe6, 0.0085);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 260);
    camera.position.set(0, 14, 30);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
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

    // 3-Point Warm/Cool Museum Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xeef2ff, 0x786552, 0.85);
    hemiLight.position.set(0, 40, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.75);
    keyLight.position.set(16, 28, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 90;
    const d = 28;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    rimLight.position.set(-18, 14, -20);
    scene.add(rimLight);

    // Ground Stage & Astrolabe Plinth Group
    const stageGroup = new THREE.Group();
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const contactTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 42),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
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
    const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 0.36, 48), plinthMat);
    plinthBase.position.y = 0.18;
    plinthBase.receiveShadow = true;
    stageGroup.add(plinthBase);

    const dialTex = createStageDialTexture(maxAnisotropy);
    const dialDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(4.45, 4.45, 0.04, 48),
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
      new THREE.TorusGeometry(4.48, 0.07, 16, 64),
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
    controls.minDistance = 7;
    controls.maxDistance = 68;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 4.8, 0);

    const transitionTarget = {
      camPos: new THREE.Vector3(0, 14, 30),
      lookAt: new THREE.Vector3(0, 4.8, 0),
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
          const lambda = 7.5;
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
      if (moved > 6) return; // Dragged orbit, not a click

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
      if (now - lastHoverTime < 45) return;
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

    // Clear previous tree meshes cleanly
    disposeObject3D(treeGroup);
    treeGroup.clear();
    clickableProxies.length = 0;
    nodeMap.clear();

    const monthCount = Math.max(1, visibleMonths.length);
    const domainCount = Math.max(1, visibleDomains.length);
    const monthSpacing = monthCount <= 3 ? 5.6 : monthCount <= 6 ? 4.4 : 3.5;
    const domainZSpacing = domainCount === 1 ? 0 : domainCount <= 3 ? 4.8 : 3.6;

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
      roughness: 0.78,
      metalness: 0.08,
    });
    const boughMat = new THREE.MeshStandardMaterial({
      color: 0x5c4b3f,
      roughness: 0.68,
      metalness: 0.14,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb08a42,
      roughness: 0.24,
      metalness: 0.86,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      roughness: 0.45,
      metalness: 0.35,
    });

    // 1. Central Root Trunk rising from the Astrolabe Plinth
    const trunkX = Math.min(-totalWidth / 2 - 2.2, -3.5);
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.35, 0),
      new THREE.Vector3(trunkX * 0.35, 1.4, 0),
      new THREE.Vector3(trunkX * 0.78, 2.35, 0),
      new THREE.Vector3(trunkX, 3.1, 0),
    ]);
    const trunkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(trunkCurve, 24, 0.32, 12, false),
      trunkMat
    );
    trunkMesh.castShadow = !refs.isSoftwareGl;
    treeGroup.add(trunkMesh);

    const crownHub = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), brassMat);
    crownHub.position.set(trunkX, 3.1, 0);
    treeGroup.add(crownHub);

    // 2. Chronological Month + PD Spine Markers along X-axis
    const spineY = 0.12;
    const frontZ = startZ + totalDepth + 3.2;

    if (visibleMonths.length > 0) {
      const railGeo = new THREE.CylinderGeometry(
        0.045,
        0.045,
        Math.max(2, totalWidth + 2),
        12
      );
      railGeo.rotateZ(Math.PI / 2);
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.position.set(0, spineY, frontZ);
      treeGroup.add(railMesh);
    }

    visibleMonths.forEach((m) => {
      const mx = monthXMap.get(m.monthKey) ?? 0;

      // Ground pylon
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.7, 12), brassMat);
      pylon.position.set(mx, 0.35, frontZ);
      treeGroup.add(pylon);

      // Subtle vertical timeline guide rod
      const guideLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(mx, 0.15, startZ - 1.2),
        new THREE.Vector3(mx, 0.15, frontZ),
      ]);
      const guideLine = new THREE.Line(
        guideLineGeo,
        new THREE.LineBasicMaterial({ color: 0xbdb4a4, transparent: true, opacity: 0.55 })
      );
      treeGroup.add(guideLine);

      // Month + PD Plaque Sprite
      const tex = createMonthPdTexture(m.fullLabel, m.primaryPdLabel, maxAnisotropy);
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(mx, 1.35, frontZ + 0.5);
      sprite.scale.set(monthSpacing <= 3.6 ? 2.9 : 3.4, 0.85, 1);
      treeGroup.add(sprite);
    });

    // 3. Domain Primary Boughs & Event Tree Nodes
    const autoShowNotes =
      showNodeNotes || visibleNodes.length <= 28 || domainCount === 1 || monthCount <= 3;

    visibleDomains.forEach((dom, domIdx) => {
      const dz = startZ + domIdx * domainZSpacing;
      // Arched height so center domains rise slightly higher like a natural tree canopy
      const archRatio =
        domainCount === 1 ? 1 : 1 - Math.abs(domIdx - (domainCount - 1) / 2) / domainCount;
      const baseBoughY = 3.2 + archRatio * 1.45;
      const domAccent = DOMAIN_ACCENTS[dom.domainId] || '#9A3412';

      // Build smooth curved bough from Trunk Hub -> Domain Anchor -> across all Months
      const boughPoints: THREE.Vector3[] = [
        new THREE.Vector3(trunkX, 3.1, 0),
        new THREE.Vector3(trunkX + 1.1, baseBoughY, dz * 0.65),
      ];

      visibleMonths.forEach((m, mIdx) => {
        const mx = monthXMap.get(m.monthKey) ?? 0;
        const gentleLift = Math.sin(((mIdx + 1) / Math.max(1, monthCount)) * Math.PI) * 0.55;
        boughPoints.push(new THREE.Vector3(mx, baseBoughY + gentleLift, dz));
      });

      if (boughPoints.length >= 2) {
        const boughCurve = new THREE.CatmullRomCurve3(boughPoints);
        const boughGeo = new THREE.TubeGeometry(
          boughCurve,
          Math.max(20, monthCount * 8),
          domainCount === 1 ? 0.14 : 0.11,
          10,
          false
        );
        const boughMesh = new THREE.Mesh(boughGeo, boughMat);
        boughMesh.castShadow = !refs.isSoftwareGl;
        treeGroup.add(boughMesh);

        // Domain Signpost at start of bough
        const domLabelPos = boughPoints[1];
        const domTex = createSignpostTexture(
          dom.shortLabel,
          dom.ledgerLoaded
            ? `${dom.positiveCount}✓ · ${dom.neutralCount}◆ · ${dom.cautionCount}!`
            : `Baseline ${dom.baselineScore}% · No Ledger`,
          domAccent,
          maxAnisotropy
        );
        const domSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: domTex, transparent: true })
        );
        domSprite.position.set(domLabelPos.x - 1.1, domLabelPos.y + 0.85, dz);
        domSprite.scale.set(3.4, 0.88, 1);
        treeGroup.add(domSprite);

        // PD Junction collars along this domain bough
        visibleMonths.forEach((m, mIdx) => {
          const mx = monthXMap.get(m.monthKey) ?? 0;
          const gentleLift = Math.sin(((mIdx + 1) / Math.max(1, monthCount)) * Math.PI) * 0.55;
          const jy = baseBoughY + gentleLift;
          const collar = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), brassMat);
          collar.position.set(mx, jy, dz);
          treeGroup.add(collar);
        });
      }

      // Group visible nodes for this domain by monthKey so siblings fan cleanly without overlapping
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
          mIdx >= 0 ? Math.sin(((mIdx + 1) / Math.max(1, monthCount)) * Math.PI) * 0.55 : 0;
        const junctionY = baseBoughY + gentleLift;

        monthNodes.forEach((node, slotIdx) => {
          const count = monthNodes.length;
          const spreadAngle = count === 1 ? 0 : ((slotIdx / (count - 1)) - 0.5) * 1.15;
          const xOffset = count === 1 ? 0 : ((slotIdx - (count - 1) / 2) * 0.95);
          const yLift = 1.45 + (slotIdx % 2) * 0.85 + (node.sentiment === 'positive' ? 0.35 : 0);
          const zOffset = Math.sin(spreadAngle) * (domainCount === 1 ? 2.1 : 1.05);

          const nodePos = new THREE.Vector3(mx + xOffset, junctionY + yLift, dz + zOffset);

          // Twig curve from Domain-Month-PD Junction to Event Node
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
            roughness: 0.48,
            metalness: 0.45,
          });
          const twigMesh = new THREE.Mesh(
            new THREE.TubeGeometry(twigCurve, 12, 0.045, 7, false),
            twigMat
          );
          treeGroup.add(twigMesh);

          // Multi-Part 3D Event Node Group (Socket + Ring + Semantic Gem + Selection Halo)
          const nodeGroup = new THREE.Group();
          nodeGroup.position.copy(nodePos);

          // Part 1: Brass stem socket
          const socketMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.08, 0.22, 12),
            brassMat
          );
          socketMesh.position.y = -0.24;
          nodeGroup.add(socketMesh);

          // Part 2: Outer beveled ring
          const ringMat = new THREE.MeshStandardMaterial({
            color: sentTheme.collar,
            roughness: 0.24,
            metalness: 0.85,
          });
          const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 12, 28), ringMat);
          outerRing.rotation.x = Math.PI / 5;
          nodeGroup.add(outerRing);

          // Part 3: Semantic Gem Geometry (Green Octahedron / Yellow Dodecahedron / Red Tetrahedron)
          const gemGeo =
            node.sentiment === 'positive'
              ? new THREE.OctahedronGeometry(0.3, 0)
              : node.sentiment === 'caution'
                ? new THREE.TetrahedronGeometry(0.34, 0)
                : new THREE.DodecahedronGeometry(0.27, 0);

          const isSel = node.id === selectedNodeId;
          const gemMat = new THREE.MeshStandardMaterial({
            color: sentTheme.color,
            emissive: sentTheme.emissive,
            emissiveIntensity: isSel ? 0.65 : 0.28,
            roughness: 0.22,
            metalness: 0.18,
          });
          const gemMesh = new THREE.Mesh(gemGeo, gemMat);
          gemMesh.castShadow = !refs.isSoftwareGl;
          nodeGroup.add(gemMesh);

          // Part 4: Selection Halo
          const haloMat = new THREE.MeshBasicMaterial({
            color: 0x1c1917,
            transparent: true,
            opacity: isSel ? 0.9 : 0,
          });
          const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.03, 8, 32), haloMat);
          haloMesh.rotation.x = Math.PI / 2;
          nodeGroup.add(haloMesh);

          // Layer-1 Invisible Raycast Proxy
          const proxy = new THREE.Mesh(
            new THREE.SphereGeometry(0.62, 10, 10),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          proxy.layers.set(1);
          proxy.userData.nodeId = node.id;
          nodeGroup.add(proxy);
          clickableProxies.push(proxy);
          nodeMap.set(node.id, { node, haloMesh });

          treeGroup.add(nodeGroup);

          // Precise Tree Note + Status Icon Plaque Sprite
          if (autoShowNotes || isSel) {
            const plaqueTex = createNodePlaqueTexture(node, maxAnisotropy, isSel);
            const plaqueSprite = new THREE.Sprite(
              new THREE.SpriteMaterial({ map: plaqueTex, transparent: true })
            );
            plaqueSprite.position.set(nodePos.x, nodePos.y + 0.95, nodePos.z);
            plaqueSprite.scale.set(isSel ? 3.5 : 3.0, isSel ? 1.04 : 0.89, 1);
            treeGroup.add(plaqueSprite);
          }
        });
      });
    });

    requestRender();
  }, [model, visibleDomains, visibleMonths, visibleNodes, selectedNodeId, showNodeNotes]);

  // Smooth Camera Preset Choreography
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const monthCount = Math.max(1, visibleMonths.length);
    const domainCount = Math.max(1, visibleDomains.length);
    const spanFactor = Math.max(18, monthCount * 3.8);

    if (cameraPreset === 'timeline') {
      refs.transitionTarget.camPos.set(0, 6.8, spanFactor * 0.95 + domainCount * 1.4);
      refs.transitionTarget.lookAt.set(0, 4.2, 0);
    } else if (cameraPreset === 'crown') {
      refs.transitionTarget.camPos.set(0, spanFactor * 1.05, 8);
      refs.transitionTarget.lookAt.set(0, 3.6, 0);
    } else {
      refs.transitionTarget.camPos.set(
        -spanFactor * 0.28,
        11.5 + domainCount * 0.9,
        spanFactor * 0.85 + domainCount * 1.6
      );
      refs.transitionTarget.lookAt.set(0, 4.4, 0);
    }
    refs.transitionTarget.active = true;
    refs.requestRender();
  }, [cameraPreset, cameraPresetNonce, visibleMonths.length, visibleDomains.length]);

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
