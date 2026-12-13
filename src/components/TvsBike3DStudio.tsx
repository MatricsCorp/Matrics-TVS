import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Layers,
  Lightbulb,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import {
  buildTvsBike3D,
  BuiltTvsBike,
  createContactShadowTexture,
  TVS_3D_CATALOG,
  TvsPaintFinish,
} from '../three/tvsBikeModels';
import { detectSoftwareWebGL } from '../three/tvsThumbnailRenderer';
import { formatINR } from '../utils/format';

export type CameraPresetId = 'hero' | 'side' | 'front' | 'cockpit' | 'rear';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'hero', label: 'Hero 3/4', position: [2.35, 1.05, 2.05], target: [0.02, 0.5, 0] },
  { id: 'side', label: 'Side Profile', position: [0.02, 0.65, 2.85], target: [0.02, 0.5, 0] },
  { id: 'front', label: 'Front DRL', position: [2.45, 0.85, 0.45], target: [0.25, 0.56, 0] },
  { id: 'cockpit', label: 'Cockpit TFT', position: [-0.85, 1.38, 0.65], target: [0.42, 0.86, 0] },
  { id: 'rear', label: 'Rear Exhaust', position: [-2.15, 0.92, 1.45], target: [-0.15, 0.48, 0] },
];

export interface TvsBike3DStudioProps {
  selectedModel: string;
  onSelectModel: (modelName: string) => void;
  availableModels: Array<{
    model: string;
    variant: string;
    price: number;
    inStockCount: number;
    category: string;
  }>;
  onBookTestRide: (modelName: string) => void;
  onEstimateEmi: (modelName: string) => void;
}

// Reusable module-scope vectors to avoid GC inside the render loop
const _goalCamPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();

function createTurntableFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 512;
    const cy = 512;
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 512);
    bg.addColorStop(0, '#182442');
    bg.addColorStop(0.55, '#101a33');
    bg.addColorStop(1, '#0b1224');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle precision engineering radial rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 2;
    for (const r of [160, 290, 410, 470]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // TVS Racing Red accent ring around turntable perimeter
    ctx.strokeStyle = 'rgba(217, 27, 56, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 488, 0, Math.PI * 2);
    ctx.stroke();

    // Fine degree ticks around the showroom platform
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const inner = i % 6 === 0 ? 446 : 458;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * 470, cy + Math.sin(a) * 470);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function TvsBike3DStudio({
  selectedModel,
  onSelectModel,
  availableModels,
  onBookTestRide,
  onEstimateEmi,
}: TvsBike3DStudioProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  const spec = TVS_3D_CATALOG[selectedModel] || TVS_3D_CATALOG['TVS Apache RTR 160'];
  const activeCatalogMeta = useMemo(
    () => availableModels.find((m) => m.model === selectedModel) || availableModels[0],
    [availableModels, selectedModel]
  );

  // Interactive UI controls state
  const [selectedFinishId, setSelectedFinishId] = useState<string>(spec.defaultFinishId);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('hero');
  const [explodeTarget, setExplodeTarget] = useState<number>(0);
  const [wheelSpinEnabled, setWheelSpinEnabled] = useState<boolean>(false);
  const [lightsEnabled, setLightsEnabled] = useState<boolean>(true);
  const [autoRotateEnabled, setAutoRotateEnabled] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  // Reset paint finish cleanly when user switches TVS model
  useEffect(() => {
    const nextSpec = TVS_3D_CATALOG[selectedModel] || TVS_3D_CATALOG['TVS Apache RTR 160'];
    setSelectedFinishId(nextSpec.defaultFinishId);
  }, [selectedModel]);

  const activeFinish: TvsPaintFinish = useMemo(() => {
    return (
      spec.finishes.find((f) => f.id === selectedFinishId) ||
      spec.finishes[0]
    );
  }, [spec, selectedFinishId]);

  // Keyboard shortcut 'H' to toggle HUD Zen Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mutable bridge refs so React state updates never recreate the WebGL context
  const sceneBridgeRef = useRef<{
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    bikeHost: THREE.Group | null;
    currentBike: BuiltTvsBike | null;
    controls: OrbitControls | null;
    camera: THREE.PerspectiveCamera | null;
    requestRender: () => void;
    triggerCameraPreset: (preset: CameraPreset) => void;
  }>({
    isSoftwareGl: false,
    maxAnisotropy: 4,
    bikeHost: null,
    currentBike: null,
    controls: null,
    camera: null,
    requestRender: () => {},
    triggerCameraPreset: () => {},
  });

  const liveFlagsRef = useRef({
    explodeTarget: 0,
    explodeCurrent: 0,
    wheelSpinEnabled: false,
    autoRotateEnabled: true,
    lightsEnabled: true,
  });

  useEffect(() => {
    liveFlagsRef.current.explodeTarget = explodeTarget / 100;
    liveFlagsRef.current.wheelSpinEnabled = wheelSpinEnabled;
    liveFlagsRef.current.autoRotateEnabled = autoRotateEnabled;
    liveFlagsRef.current.lightsEnabled = lightsEnabled;

    const bridge = sceneBridgeRef.current;
    if (bridge.controls && !bridge.isSoftwareGl) {
      bridge.controls.autoRotate = autoRotateEnabled;
    }
    bridge.currentBike?.setLightsEnabled(lightsEnabled);
    bridge.requestRender();
  }, [explodeTarget, wheelSpinEnabled, autoRotateEnabled, lightsEnabled]);

  // Update paint finish dynamically without rebuilding geometry
  useEffect(() => {
    const bridge = sceneBridgeRef.current;
    if (bridge.currentBike) {
      bridge.currentBike.setPaintFinish(activeFinish);
      bridge.requestRender();
    }
  }, [activeFinish]);

  // Swap 3D bike model cleanly when selectedModel changes
  useEffect(() => {
    const bridge = sceneBridgeRef.current;
    if (!bridge.bikeHost) return;

    if (bridge.currentBike) {
      bridge.bikeHost.remove(bridge.currentBike.root);
      bridge.currentBike.dispose();
      bridge.currentBike = null;
    }

    const nextSpec = TVS_3D_CATALOG[selectedModel] || TVS_3D_CATALOG['TVS Apache RTR 160'];
    const initialFinish =
      nextSpec.finishes.find((f) => f.id === nextSpec.defaultFinishId) || nextSpec.finishes[0];

    const built = buildTvsBike3D({
      modelName: selectedModel,
      finishId: initialFinish.id,
      isSoftwareGl: bridge.isSoftwareGl,
      maxAnisotropy: bridge.maxAnisotropy,
    });
    built.setLightsEnabled(liveFlagsRef.current.lightsEnabled);
    built.setExplodeFactor(liveFlagsRef.current.explodeCurrent);

    bridge.bikeHost.add(built.root);
    bridge.currentBike = built;
    bridge.requestRender();
  }, [selectedModel]);

  // Mount Three.js studio scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // WebGL context loss safety
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Scene, Studio Environment & Horizon Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1328);
    scene.fog = new THREE.FogExp2(0x0b1328, 0.085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 45);
    camera.position.set(...CAMERA_PRESETS[0].position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS[0].target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.45;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.autoRotate = !isSoftwareGl && liveFlagsRef.current.autoRotateEnabled;
    controls.autoRotateSpeed = 0.95;

    // 3-Point Warm/Cool Automotive Studio Lighting + GPU Overhead Softboxes
    const hemiLight = new THREE.HemisphereLight(0xd9e8ff, 0x1a2744, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.2);
    keyLight.position.set(3.8, 5.4, 3.6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 15;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -2.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc2d8ff, 1.35);
    rimLight.position.set(-4.2, 3.2, -3.2);
    scene.add(rimLight);

    const redAccentRim = new THREE.PointLight(0xd91b38, 1.4, 7.5, 2);
    redAccentRim.position.set(-2.2, 1.4, -2.0);
    scene.add(redAccentRim);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const overheadSoftbox = new THREE.RectAreaLight(0xffffff, 2.6, 3.6, 1.4);
      overheadSoftbox.position.set(0, 3.1, 0.4);
      overheadSoftbox.lookAt(0, 0.5, 0);
      scene.add(overheadSoftbox);
    }

    // Showroom Floor + Turntable Podium + Radial Contact Shadow (zero Z-fighting)
    const floorTex = createTurntableFloorTexture(maxAnisotropy);
    const podiumGeo = new THREE.CylinderGeometry(1.85, 1.92, 0.06, 64);
    const podiumMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.34,
      metalness: 0.42,
      envMapIntensity: 1.0,
    });
    const podium = new THREE.Mesh(podiumGeo, podiumMat);
    podium.position.y = -0.03; // Top surface sits mathematically flush at y = 0!
    podium.receiveShadow = true;
    scene.add(podium);

    const outerFloorGeo = new THREE.CircleGeometry(14, 48);
    const outerFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0a1124,
      roughness: 0.72,
      metalness: 0.25,
    });
    const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.061;
    outerFloor.receiveShadow = true;
    scene.add(outerFloor);

    const contactTex = createContactShadowTexture();
    const contactGeo = new THREE.PlaneGeometry(2.3, 1.12);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.002;
    scene.add(contactShadow);

    // Subtle Architectural Studio Backdrop Arc
    const arcGeo = new THREE.CylinderGeometry(7.2, 7.2, 4.4, 48, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0x101c38,
      roughness: 0.85,
      metalness: 0.15,
      side: THREE.BackSide,
    });
    const studioArc = new THREE.Mesh(arcGeo, arcMat);
    studioArc.position.y = 2.0;
    scene.add(studioArc);

    // Bike host group
    const bikeHost = new THREE.Group();
    scene.add(bikeHost);

    // Build initial bike
    const initialSpec = TVS_3D_CATALOG[selectedModel] || TVS_3D_CATALOG['TVS Apache RTR 160'];
    const initialBike = buildTvsBike3D({
      modelName: selectedModel,
      finishId: initialSpec.defaultFinishId,
      isSoftwareGl,
      maxAnisotropy,
    });
    initialBike.setLightsEnabled(liveFlagsRef.current.lightsEnabled);
    bikeHost.add(initialBike.root);

    // Camera transition state
    let transitionActive = false;
    const cancelTransition = () => {
      transitionActive = false;
    };
    controls.addEventListener('start', cancelTransition);

    // Coalesced On-Demand & Software-WebGL-Safe Paced Render Loop
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const dt = Math.min(clock.getDelta(), 0.05);
        let keepAnimating = false;

        // Smooth camera preset damping
        if (transitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _goalCamPos.x, 6.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _goalCamPos.y, 6.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _goalCamPos.z, 6.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _goalTarget.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _goalTarget.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _goalTarget.z, 6.5, dt);

          if (
            camera.position.distanceTo(_goalCamPos) < 0.015 &&
            controls.target.distanceTo(_goalTarget) < 0.015
          ) {
            camera.position.copy(_goalCamPos);
            controls.target.copy(_goalTarget);
            transitionActive = false;
          } else {
            keepAnimating = true;
          }
        }

        // Smooth Exploded Engineering View damping
        const flags = liveFlagsRef.current;
        if (Math.abs(flags.explodeCurrent - flags.explodeTarget) > 0.0015) {
          flags.explodeCurrent = THREE.MathUtils.damp(
            flags.explodeCurrent,
            flags.explodeTarget,
            7.5,
            dt
          );
          sceneBridgeRef.current.currentBike?.setExplodeFactor(flags.explodeCurrent);
          keepAnimating = true;
        } else if (flags.explodeCurrent !== flags.explodeTarget) {
          flags.explodeCurrent = flags.explodeTarget;
          sceneBridgeRef.current.currentBike?.setExplodeFactor(flags.explodeCurrent);
        }

        // Dyno Wheel Spin mode
        if (flags.wheelSpinEnabled) {
          sceneBridgeRef.current.currentBike?.spinWheels(dt * 8.5);
          keepAnimating = true;
        }

        // Auto-rotate turntable on GPU (paused on software WebGL per skill guidelines)
        if (!isSoftwareGl && flags.autoRotateEnabled && !transitionActive) {
          keepAnimating = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || keepAnimating)) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    const onControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('change', onControlsChange);

    // Expose imperative bridge
    sceneBridgeRef.current = {
      isSoftwareGl,
      maxAnisotropy,
      bikeHost,
      currentBike: initialBike,
      controls,
      camera,
      requestRender,
      triggerCameraPreset(preset: CameraPreset) {
        _goalCamPos.set(...preset.position);
        _goalTarget.set(...preset.target);
        transitionActive = true;
        requestRender();
      },
    };

    // Pre-warm shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 320);
        const h = Math.max(entry.contentRect.height, 320);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      if (sceneBridgeRef.current.currentBike) {
        sceneBridgeRef.current.currentBike.dispose();
        sceneBridgeRef.current.currentBike = null;
      }
      sceneBridgeRef.current.bikeHost = null;

      podiumGeo.dispose();
      podiumMat.dispose();
      floorTex.dispose();
      outerFloorGeo.dispose();
      outerFloorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      contactTex.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      envTexture.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPreset = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    sceneBridgeRef.current.triggerCameraPreset(preset);
  };

  const handleResetView = () => {
    setExplodeTarget(0);
    setActivePreset('hero');
    sceneBridgeRef.current.triggerCameraPreset(CAMERA_PRESETS[0]);
  };

  return (
    <div className="relative w-full h-[540px] sm:h-[600px] lg:h-[640px] rounded-2xl overflow-hidden bg-[#0b1328] border border-slate-800 select-none">
      {/* Dedicated isolated WebGL canvas container (zero sibling React HUD inside) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Graceful Fallback if WebGL Context Unavailable */}
      {webglUnavailable && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0b1328] text-white p-8 text-center">
          <div className="font-display text-xl font-bold">{spec.modelName}</div>
          <p className="text-sm text-slate-300 mt-2 max-w-md">
            Interactive 3D rendering requires WebGL support. Use the lineup cards below to explore specifications, estimate EMI, or book a test ride.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Unboxed Spec Readout (Zero Pills, Zero Pulsating Dots, No backdrop-blur) */}
      <div className="pointer-events-none absolute top-5 left-5 sm:top-6 sm:left-6 z-10 max-w-md">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300">
          <span className="text-[#fb7185] font-semibold">360° Interactive Studio</span>
          <span aria-hidden="true">·</span>
          <span>{activeCatalogMeta?.category || 'TVS 2027'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-emerald-400">
            {activeCatalogMeta && activeCatalogMeta.inStockCount > 0
              ? `${activeCatalogMeta.inStockCount} VIN Ready`
              : 'Priority Order'}
          </span>
        </div>
        <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
          {spec.modelName}
        </h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 mt-1.5 font-mono tabular-nums">
          <span>{spec.engineOrMotorLabel}</span>
          <span aria-hidden="true" className="text-slate-600">/</span>
          <span>{spec.kerbWeightLabel}</span>
          <span aria-hidden="true" className="text-slate-600">/</span>
          <span className="text-white font-semibold">
            {activeCatalogMeta ? formatINR(activeCatalogMeta.price) : ''}
          </span>
        </div>
      </div>

      {/* Minimal Top-Right Quick Action Pair (Clean & Compact, Does Not Cover Bike) */}
      <div className="absolute top-5 right-5 sm:top-6 sm:right-6 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onEstimateEmi(spec.modelName)}
          className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold text-slate-100 bg-[#131f3d] hover:bg-[#1b2c54] border border-white/15 rounded-lg transition-colors whitespace-nowrap"
        >
          Estimate EMI
        </button>
        <button
          type="button"
          onClick={() => onBookTestRide(spec.modelName)}
          className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-lg transition-colors whitespace-nowrap"
        >
          Book Test Ride
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion, Solid Translucent Surface, No backdrop-blur) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(940px,94%)] flex flex-col items-center">
        {/* Collapse / Expand Toggle Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          aria-expanded={!dockCollapsed}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-slate-200 bg-[#0f1a36]/95 hover:bg-[#17254a] border border-white/15 rounded-full transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Show 3D Controls (H)
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Hide Controls (H)
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-xl bg-[#0e1832]/95 border border-white/15 px-3.5 py-3 sm:px-4 sm:py-3.5 text-white space-y-2.5 shadow-2xl">
            {/* Row 1: Model Switcher Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-white/10">
              {availableModels.map((item) => {
                const isSelected = item.model === selectedModel;
                const shortLabel = item.model.replace(/^TVS\s+/i, '');
                return (
                  <button
                    key={item.model}
                    type="button"
                    onClick={() => onSelectModel(item.model)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#d91b38] text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Row 2: Paint Swatches | Camera Angles | Exploded Slider | Mechanical Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              {/* Factory Paint Swatches */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 whitespace-nowrap">Finish</span>
                <div className="flex items-center gap-1.5">
                  {spec.finishes.map((fin) => {
                    const active = fin.id === activeFinish.id;
                    return (
                      <button
                        key={fin.id}
                        type="button"
                        title={fin.label}
                        aria-label={`Select paint finish ${fin.label}`}
                        onClick={() => setSelectedFinishId(fin.id)}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${
                          active
                            ? 'border-white scale-110'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: fin.hex }}
                      />
                    );
                  })}
                </div>
                <span className="hidden md:inline text-[11px] text-slate-300 font-medium whitespace-nowrap">
                  {activeFinish.label}
                </span>
              </div>

              {/* Camera Angle Presets */}
              <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg border border-white/10">
                {CAMERA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      activePreset === preset.id
                        ? 'bg-white text-[#0f1f4b] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Exploded Engineering View Slider */}
              <label className="flex items-center gap-2 text-[11px] text-slate-300 whitespace-nowrap">
                <Layers className="w-3.5 h-3.5 text-[#fb7185]" />
                <span>Explode</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={explodeTarget}
                  onChange={(e) => setExplodeTarget(Number(e.target.value))}
                  aria-label="Exploded engineering view percentage"
                  className="w-20 sm:w-24 accent-[#d91b38] cursor-pointer"
                />
                <span className="font-mono tabular-nums w-8 text-right text-slate-200">
                  {explodeTarget}%
                </span>
              </label>

              {/* Mechanical & Showroom Toggles */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setWheelSpinEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                    wheelSpinEnabled
                      ? 'bg-[#d91b38] border-[#d91b38] text-white'
                      : 'bg-white/5 border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  Spin
                </button>
                <button
                  type="button"
                  onClick={() => setLightsEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                    lightsEnabled
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-white/5 border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  DRL
                </button>
                <button
                  type="button"
                  onClick={() => setAutoRotateEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                    autoRotateEnabled
                      ? 'bg-white/15 border-white/30 text-white'
                      : 'bg-white/5 border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Orbit
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  title="Reset camera and exploded view"
                  aria-label="Reset 3D view"
                  className="p-1.5 text-slate-300 hover:text-white bg-white/5 border border-white/12 rounded-md transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
