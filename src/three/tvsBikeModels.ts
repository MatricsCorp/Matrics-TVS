import * as THREE from 'three';

export type TvsArchetype =
  | 'apache'
  | 'raider'
  | 'starcity'
  | 'ntorq'
  | 'jupiter'
  | 'iqube'
  | 'xl100';

export interface TvsPaintFinish {
  id: string;
  label: string;
  hex: string;
  secondaryHex: string;
  stripeHex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface TvsModel3DSpec {
  modelName: string;
  archetype: TvsArchetype;
  defaultFinishId: string;
  finishes: TvsPaintFinish[];
  wheelbaseLabel: string;
  kerbWeightLabel: string;
  engineOrMotorLabel: string;
}

export const TVS_3D_CATALOG: Record<string, TvsModel3DSpec> = {
  'TVS Apache RTR 160': {
    modelName: 'TVS Apache RTR 160',
    archetype: 'apache',
    defaultFinishId: 'racing-red',
    wheelbaseLabel: '1,357 mm',
    kerbWeightLabel: '146 kg',
    engineOrMotorLabel: '159.7 cc Oil-Cooled 4V',
    finishes: [
      { id: 'racing-red', label: 'Racing Red', hex: '#cf1632', secondaryHex: '#111827', stripeHex: '#f8fafc', metalness: 0.45, roughness: 0.22, clearcoat: 1.0 },
      { id: 'knight-black', label: 'Knight Black', hex: '#141824', secondaryHex: '#1f2937', stripeHex: '#d91b38', metalness: 0.55, roughness: 0.28, clearcoat: 0.9 },
      { id: 'metallic-blue', label: 'Metallic Blue', hex: '#123d8a', secondaryHex: '#0f172a', stripeHex: '#d91b38', metalness: 0.62, roughness: 0.2, clearcoat: 1.0 },
      { id: 'pearl-white', label: 'Pearl White', hex: '#edf2f7', secondaryHex: '#111827', stripeHex: '#d91b38', metalness: 0.25, roughness: 0.18, clearcoat: 1.0 },
    ],
  },
  'TVS Raider 125': {
    modelName: 'TVS Raider 125',
    archetype: 'raider',
    defaultFinishId: 'fiery-yellow',
    wheelbaseLabel: '1,326 mm',
    kerbWeightLabel: '123 kg',
    engineOrMotorLabel: '124.8 cc Air & Oil-Cooled 3V',
    finishes: [
      { id: 'fiery-yellow', label: 'Fiery Yellow', hex: '#f5b800', secondaryHex: '#111827', stripeHex: '#111827', metalness: 0.32, roughness: 0.22, clearcoat: 1.0 },
      { id: 'striking-red', label: 'Striking Red', hex: '#d91b38', secondaryHex: '#111827', stripeHex: '#e2e8f0', metalness: 0.45, roughness: 0.22, clearcoat: 1.0 },
      { id: 'blazing-blue', label: 'Blazing Blue', hex: '#1546a0', secondaryHex: '#111827', stripeHex: '#38bdf8', metalness: 0.58, roughness: 0.22, clearcoat: 1.0 },
      { id: 'wicked-black', label: 'Wicked Black', hex: '#1a1f2e', secondaryHex: '#0f172a', stripeHex: '#d91b38', metalness: 0.4, roughness: 0.42, clearcoat: 0.45 },
    ],
  },
  'TVS StaR City+': {
    modelName: 'TVS StaR City+',
    archetype: 'starcity',
    defaultFinishId: 'midnight-navy',
    wheelbaseLabel: '1,260 mm',
    kerbWeightLabel: '116 kg',
    engineOrMotorLabel: '109.7 cc ET-Fi Eco-Thrust',
    finishes: [
      { id: 'midnight-navy', label: 'Midnight Blue', hex: '#13306d', secondaryHex: '#1e293b', stripeHex: '#cbd5e1', metalness: 0.55, roughness: 0.22, clearcoat: 1.0 },
      { id: 'red-black', label: 'Dual-Tone Red', hex: '#b91c1c', secondaryHex: '#111827', stripeHex: '#f1f5f9', metalness: 0.48, roughness: 0.24, clearcoat: 1.0 },
      { id: 'grey-black', label: 'Titanium Grey', hex: '#475569', secondaryHex: '#0f172a', stripeHex: '#d91b38', metalness: 0.65, roughness: 0.26, clearcoat: 0.9 },
    ],
  },
  'TVS NTorq 125': {
    modelName: 'TVS NTorq 125',
    archetype: 'ntorq',
    defaultFinishId: 'race-xp-red',
    wheelbaseLabel: '1,285 mm',
    kerbWeightLabel: '118 kg',
    engineOrMotorLabel: '124.8 cc RT-Fi RaceXP',
    finishes: [
      { id: 'race-xp-red', label: 'RaceXP Red', hex: '#d91b38', secondaryHex: '#141925', stripeHex: '#ffffff', metalness: 0.42, roughness: 0.24, clearcoat: 1.0 },
      { id: 'stealth-black', label: 'Stealth Matte', hex: '#1e2433', secondaryHex: '#0f172a', stripeHex: '#ef4444', metalness: 0.35, roughness: 0.48, clearcoat: 0.35 },
      { id: 'marine-blue', label: 'Marine Blue', hex: '#1d4ed8', secondaryHex: '#0f172a', stripeHex: '#facc15', metalness: 0.55, roughness: 0.22, clearcoat: 1.0 },
      { id: 'race-yellow', label: 'Neon Yellow', hex: '#ca8a04', secondaryHex: '#111827', stripeHex: '#f8fafc', metalness: 0.38, roughness: 0.25, clearcoat: 0.95 },
    ],
  },
  'TVS Jupiter': {
    modelName: 'TVS Jupiter',
    archetype: 'jupiter',
    defaultFinishId: 'dawn-blue',
    wheelbaseLabel: '1,275 mm',
    kerbWeightLabel: '108 kg',
    engineOrMotorLabel: '113.3 cc iGO Assist',
    finishes: [
      { id: 'dawn-blue', label: 'Dawn Blue', hex: '#1e4e8c', secondaryHex: '#d4c3a3', stripeHex: '#e2e8f0', metalness: 0.58, roughness: 0.2, clearcoat: 1.0 },
      { id: 'copper-bronze', label: 'Galactic Copper', hex: '#8f4f28', secondaryHex: '#27272a', stripeHex: '#fde68a', metalness: 0.68, roughness: 0.22, clearcoat: 1.0 },
      { id: 'starlight-white', label: 'Pristine White', hex: '#f1f5f9', secondaryHex: '#7c4a2d', stripeHex: '#cbd5e1', metalness: 0.25, roughness: 0.18, clearcoat: 1.0 },
      { id: 'titanium-grey', label: 'Titanium Matte', hex: '#4b5563', secondaryHex: '#1f2937', stripeHex: '#cbd5e1', metalness: 0.5, roughness: 0.44, clearcoat: 0.4 },
    ],
  },
  'TVS iQube S': {
    modelName: 'TVS iQube S',
    archetype: 'iqube',
    defaultFinishId: 'pearl-ev',
    wheelbaseLabel: '1,301 mm',
    kerbWeightLabel: '118.8 kg',
    engineOrMotorLabel: '4.4 kW Hub BLDC · 3.4 kWh IP67',
    finishes: [
      { id: 'pearl-ev', label: 'Pearl White EV', hex: '#f3f7fc', secondaryHex: '#172554', stripeHex: '#10b981', metalness: 0.25, roughness: 0.16, clearcoat: 1.0 },
      { id: 'starlight-blue', label: 'Starlight Blue', hex: '#1d4f8c', secondaryHex: '#0f172a', stripeHex: '#34d399', metalness: 0.62, roughness: 0.2, clearcoat: 1.0 },
      { id: 'copper-ev', label: 'Copper Bronze', hex: '#9a5b32', secondaryHex: '#1e293b', stripeHex: '#34d399', metalness: 0.68, roughness: 0.22, clearcoat: 1.0 },
      { id: 'titanium-ev', label: 'Titanium Grey', hex: '#525f73', secondaryHex: '#0f172a', stripeHex: '#10b981', metalness: 0.55, roughness: 0.36, clearcoat: 0.65 },
    ],
  },
  'TVS XL100': {
    modelName: 'TVS XL100',
    archetype: 'xl100',
    defaultFinishId: 'mineral-purple',
    wheelbaseLabel: '1,228 mm',
    kerbWeightLabel: '89 kg',
    engineOrMotorLabel: '99.7 cc ET-Fi Heavy Duty',
    finishes: [
      { id: 'mineral-purple', label: 'Mineral Purple', hex: '#382468', secondaryHex: '#181c24', stripeHex: '#cbd5e1', metalness: 0.54, roughness: 0.24, clearcoat: 0.95 },
      { id: 'coral-red', label: 'Heavy-Duty Red', hex: '#b91c1c', secondaryHex: '#1f2937', stripeHex: '#e2e8f0', metalness: 0.42, roughness: 0.26, clearcoat: 0.95 },
      { id: 'forest-green', label: 'Mint Green', hex: '#166534', secondaryHex: '#1f2937', stripeHex: '#e2e8f0', metalness: 0.45, roughness: 0.26, clearcoat: 0.95 },
    ],
  },
};

export interface BuiltTvsBike {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  setPaintFinish: (finish: TvsPaintFinish) => void;
  setLightsEnabled: (enabled: boolean) => void;
  setExplodeFactor: (factor: number) => void;
  spinWheels: (deltaRadians: number) => void;
  dispose: () => void;
}

/** Procedural canvas texture helpers (zero external file dependencies) */
function createTyreTreadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#24272d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#101216';
    ctx.lineWidth = 6;
    for (let y = 0; y < 256; y += 22) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(128, y + 12);
      ctx.lineTo(236, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#15181e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCarbonWeaveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#171b24';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = alt ? '#232936' : '#11151d';
        ctx.fillRect(x, y, 7, 4);
        ctx.fillStyle = alt ? '#1a202c' : '#2a3140';
        ctx.fillRect(x, y + 4, 7, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBrakeRotorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c4cdd9';
    ctx.fillRect(0, 0, 256, 256);
    const cx = 128;
    const cy = 128;
    // Brushed radial grain rings
    for (let r = 45; r < 124; r += 3) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(51,65,85,0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Inner dark carrier ring
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fillStyle = '#1f2937';
    ctx.fill();
    // Ventilation drilled holes
    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      for (const rad of [74, 92, 108]) {
        const offset = rad === 92 ? 0.08 : 0;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a + offset) * rad, cy + Math.sin(a + offset) * rad, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createDashboardTexture(isEv: boolean, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#060c1d';
    ctx.fillRect(0, 0, 256, 144);
    ctx.strokeStyle = isEv ? '#10b981' : '#d91b38';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 136);

    // RPM / Power Bar
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = isEv
        ? i < 11 ? '#10b981' : '#1e293b'
        : i < 9 ? '#38bdf8' : i < 12 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(16 + i * 16, 18, 12, 18);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px monospace';
    ctx.fillText(isEv ? '68' : '114', 20, 96);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('KM/H', 132, 92);

    ctx.fillStyle = isEv ? '#34d399' : '#fb7185';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(isEv ? 'SOC 94% · 98 KM' : 'SPORT · GEAR 5', 20, 126);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 256);
    const grad = ctx.createRadialGradient(256, 128, 18, 256, 128, 220);
    grad.addColorStop(0, 'rgba(8, 16, 38, 0.52)');
    grad.addColorStop(0.55, 'rgba(15, 31, 75, 0.24)');
    grad.addColorStop(1, 'rgba(15, 31, 75, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Shared material bundle created per bike instance so disposal is 100% clean */
interface BikeMaterialKit {
  paint: THREE.MeshPhysicalMaterial;
  secondaryPaint: THREE.MeshPhysicalMaterial;
  stripe: THREE.MeshPhysicalMaterial;
  frameMetal: THREE.MeshStandardMaterial;
  darkAluminum: THREE.MeshStandardMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  goldFork: THREE.MeshPhysicalMaterial;
  carbon: THREE.MeshStandardMaterial;
  tyreRubber: THREE.MeshStandardMaterial;
  seatLeather: THREE.MeshStandardMaterial;
  brakeDisc: THREE.MeshStandardMaterial;
  caliperRed: THREE.MeshStandardMaterial;
  tintedGlass: THREE.MeshPhysicalMaterial;
  headlampLens: THREE.MeshPhysicalMaterial;
  drlEmissive: THREE.MeshStandardMaterial;
  tailEmissive: THREE.MeshStandardMaterial;
  evAccentEmissive: THREE.MeshStandardMaterial;
  dashboardScreen: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  allMaterials: THREE.Material[];
}

function createBikeMaterialKit(
  finish: TvsPaintFinish,
  isEv: boolean,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): BikeMaterialKit {
  const treadTex = createTyreTreadTexture(maxAnisotropy);
  const carbonTex = createCarbonWeaveTexture(maxAnisotropy);
  const rotorTex = createBrakeRotorTexture(maxAnisotropy);
  const dashTex = createDashboardTexture(isEv, maxAnisotropy);

  const paint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(finish.hex),
    metalness: finish.metalness,
    roughness: finish.roughness,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });

  const secondaryPaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(finish.secondaryHex),
    metalness: 0.35,
    roughness: 0.38,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.0,
  });

  const stripe = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(finish.stripeHex),
    metalness: 0.3,
    roughness: 0.2,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const frameMetal = new THREE.MeshStandardMaterial({
    color: 0x1c2433,
    metalness: 0.72,
    roughness: 0.38,
  });

  const darkAluminum = new THREE.MeshStandardMaterial({
    color: 0x3b4455,
    metalness: 0.82,
    roughness: 0.32,
  });

  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xe6edf6,
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.4,
    envMapIntensity: 1.5,
  });

  const goldFork = new THREE.MeshPhysicalMaterial({
    color: 0xd4a238,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.5,
    envMapIntensity: 1.3,
  });

  const carbon = new THREE.MeshStandardMaterial({
    map: carbonTex,
    metalness: 0.35,
    roughness: 0.36,
  });

  const tyreRubber = new THREE.MeshStandardMaterial({
    color: 0x1a1d24,
    bumpMap: treadTex,
    bumpScale: 0.015,
    roughness: 0.88,
    metalness: 0.04,
  });

  const seatLeather = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.78,
    metalness: 0.05,
  });

  const brakeDisc = new THREE.MeshStandardMaterial({
    map: rotorTex,
    metalness: 0.88,
    roughness: 0.24,
  });

  const caliperRed = new THREE.MeshStandardMaterial({
    color: 0xd91b38,
    metalness: 0.55,
    roughness: 0.28,
  });

  const tintedGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0e1629,
    metalness: 0.1,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.92,
    ior: 1.52,
    thickness: 0.2,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const headlampLens = new THREE.MeshPhysicalMaterial({
    color: 0xeff6ff,
    metalness: 0.05,
    roughness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.85,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.9,
    ior: 1.5,
    thickness: 0.15,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const drlEmissive = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(isEv ? 0xdffef5 : 0xf4f9ff),
    emissiveIntensity: 2.2,
    roughness: 0.12,
    metalness: 0.1,
  });

  const tailEmissive = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: new THREE.Color(0xff1e38),
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.1,
  });

  const evAccentEmissive = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: new THREE.Color(0x10b981),
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.2,
  });

  const dashboardScreen = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: dashTex,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.1,
  });

  return {
    paint,
    secondaryPaint,
    stripe,
    frameMetal,
    darkAluminum,
    chrome,
    goldFork,
    carbon,
    tyreRubber,
    seatLeather,
    brakeDisc,
    caliperRed,
    tintedGlass,
    headlampLens,
    drlEmissive,
    tailEmissive,
    evAccentEmissive,
    dashboardScreen,
    textures: [treadTex, carbonTex, rotorTex, dashTex],
    allMaterials: [
      paint,
      secondaryPaint,
      stripe,
      frameMetal,
      darkAluminum,
      chrome,
      goldFork,
      carbon,
      tyreRubber,
      seatLeather,
      brakeDisc,
      caliperRed,
      tintedGlass,
      headlampLens,
      drlEmissive,
      tailEmissive,
      evAccentEmissive,
      dashboardScreen,
    ],
  };
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/** Extrudes a centered 2D shape along Z with smooth automotive bevels */
function createBeveledExtrude(
  shape: THREE.Shape,
  depth: number,
  bevelThickness = 0.03,
  bevelSize = 0.025,
  bevelSegments = 5
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a detailed two-wheeler wheel assembly (Tyre + Rim + Spokes + Brake Disc + Optional Hub Motor) */
function buildWheelAssembly(opts: {
  outerRadius: number;
  tyreTubeRadius: number;
  spokeStyle: 'y-racing' | 'twin-5' | 'scooter-5' | 'wire' | 'ev-hub';
  hasDiscBrake: boolean;
  hasRimStripe: boolean;
  kit: BikeMaterialKit;
}): THREE.Group {
  const { outerRadius, tyreTubeRadius, spokeStyle, hasDiscBrake, hasRimStripe, kit } = opts;
  const group = new THREE.Group();
  const torusMajor = outerRadius - tyreTubeRadius;

  // Vulcanized treaded tyre
  const tyreGeo = new THREE.TorusGeometry(torusMajor, tyreTubeRadius, 22, 48);
  tyreGeo.scale(1, 1, 1.18); // wider road contact patch
  const tyre = new THREE.Mesh(tyreGeo, kit.tyreRubber);
  group.add(tyre);

  // Outer alloy rim hoop
  const rimRadius = torusMajor - tyreTubeRadius * 0.62;
  const rimGeo = new THREE.TorusGeometry(rimRadius, tyreTubeRadius * 0.34, 14, 42);
  rimGeo.scale(1, 1, 1.35);
  const rimMat = spokeStyle === 'wire' ? kit.chrome : kit.frameMetal;
  const rim = new THREE.Mesh(rimGeo, rimMat);
  group.add(rim);

  // TVS Racing rim pinstripe (both sides)
  if (hasRimStripe) {
    const stripeGeo = new THREE.TorusGeometry(rimRadius + tyreTubeRadius * 0.16, 0.0045, 8, 40);
    for (const side of [-1, 1]) {
      const sMesh = new THREE.Mesh(stripeGeo, kit.caliperRed);
      sMesh.position.z = side * tyreTubeRadius * 0.56;
      group.add(sMesh);
    }
  }

  // Center Hub (LatheGeometry stepped aluminum hub, or large BLDC Hub Motor for iQube EV)
  const hubRadius = spokeStyle === 'ev-hub' ? rimRadius * 0.56 : rimRadius * 0.25;
  const hubWidth = tyreTubeRadius * 1.45;
  const hubMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(hubRadius, hubRadius, hubWidth, 24),
    spokeStyle === 'ev-hub' ? kit.darkAluminum : kit.frameMetal
  );
  hubMesh.rotation.x = Math.PI / 2;
  group.add(hubMesh);

  if (spokeStyle === 'ev-hub') {
    // Glowing emerald EV motor collar ring + brushed fins
    const evRingGeo = new THREE.TorusGeometry(hubRadius * 0.82, 0.008, 10, 32);
    for (const side of [-1, 1]) {
      const evRing = new THREE.Mesh(evRingGeo, kit.evAccentEmissive);
      evRing.position.z = side * (hubWidth * 0.5 + 0.003);
      group.add(evRing);
    }
  }

  // Axle bolt cap
  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, hubWidth + 0.03, 12),
    kit.chrome
  );
  axle.rotation.x = Math.PI / 2;
  group.add(axle);

  // Spokes
  const spokeLen = rimRadius - hubRadius + 0.015;
  const spokeMid = hubRadius + spokeLen * 0.48;
  if (spokeStyle === 'y-racing') {
    // 5 Y-shaped split racing spokes (10 angled struts)
    const strutGeo = new THREE.BoxGeometry(0.017, spokeLen, 0.022);
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i / 5) * Math.PI * 2;
      for (const sgn of [-1, 1]) {
        const strut = new THREE.Mesh(strutGeo, kit.frameMetal);
        const angle = baseAngle + sgn * 0.14;
        strut.position.set(Math.cos(angle) * spokeMid, Math.sin(angle) * spokeMid, 0);
        strut.rotation.z = angle - Math.PI / 2 + sgn * 0.14;
        group.add(strut);
      }
    }
  } else if (spokeStyle === 'wire') {
    // 14 crisp chrome wire spokes
    const wireGeo = new THREE.CylinderGeometry(0.0035, 0.0035, spokeLen, 6);
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const wire = new THREE.Mesh(wireGeo, kit.chrome);
      wire.position.set(
        Math.cos(angle) * spokeMid,
        Math.sin(angle) * spokeMid,
        (i % 2 === 0 ? 1 : -1) * 0.015
      );
      wire.rotation.z = angle - Math.PI / 2 + 0.18;
      group.add(wire);
    }
  } else {
    // 5 sculpted alloy blades (twin-5 / scooter-5 / ev-hub)
    const count = spokeStyle === 'ev-hub' ? 6 : 5;
    const bladeGeo = new THREE.BoxGeometry(spokeStyle === 'scooter-5' ? 0.028 : 0.022, spokeLen, 0.024);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, spokeStyle === 'scooter-5' ? kit.darkAluminum : kit.frameMetal);
      blade.position.set(Math.cos(angle) * spokeMid, Math.sin(angle) * spokeMid, 0);
      blade.rotation.z = angle - Math.PI / 2 + 0.12;
      group.add(blade);
    }
  }

  // Perforated Petal / Round Disc Brake Rotor on +Z side
  if (hasDiscBrake) {
    const discRadius = rimRadius * 0.68;
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(discRadius, discRadius, 0.007, 32),
      kit.brakeDisc
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.z = hubWidth * 0.5 + 0.01;
    group.add(disc);
  }

  return group;
}

/** Builds a helical coil spring using TubeGeometry along a spiral curve */
function buildCoilSpring(
  radius: number,
  height: number,
  turns: number,
  wireRadius: number,
  material: THREE.Material
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const totalSteps = turns * 16;
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const angle = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, (t - 0.5) * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, totalSteps, wireRadius, 8, false);
  return new THREE.Mesh(geo, material);
}

/** Builds a curved tubular handlebar with grips, levers, mirrors & SmartXonnect TFT cluster */
function buildCockpitAndHandlebars(opts: {
  x: number;
  y: number;
  width: number;
  clipOn: boolean;
  isScooter: boolean;
  kit: BikeMaterialKit;
}): THREE.Group {
  const { x, y, width, clipOn, isScooter, kit } = opts;
  const group = new THREE.Group();
  group.position.set(x, y, 0);

  // Curved bar tube
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, clipOn ? -0.04 : 0.03, -width / 2),
    new THREE.Vector3(-0.02, clipOn ? -0.01 : 0.04, -width * 0.22),
    new THREE.Vector3(0.01, 0, 0),
    new THREE.Vector3(-0.02, clipOn ? -0.01 : 0.04, width * 0.22),
    new THREE.Vector3(-0.07, clipOn ? -0.04 : 0.03, width / 2),
  ]);
  const bar = new THREE.Mesh(
    new THREE.TubeGeometry(barCurve, 28, 0.013, 10, false),
    isScooter ? kit.frameMetal : kit.darkAluminum
  );
  group.add(bar);

  // Rubber grips, brake levers, bar-end weights & rear-view mirrors
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.125, 14),
      kit.tyreRubber
    );
    grip.rotation.x = Math.PI / 2;
    grip.rotation.z = side * 0.12;
    grip.position.set(-0.06, clipOn ? -0.036 : 0.032, side * (width / 2 - 0.045));
    group.add(grip);

    // Bar-end anodized weight
    const barEnd = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.015, 0.026, 12),
      kit.chrome
    );
    barEnd.rotation.x = Math.PI / 2;
    barEnd.position.set(-0.072, clipOn ? -0.04 : 0.03, side * (width / 2 + 0.02));
    group.add(barEnd);

    // Lever
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.11), kit.chrome);
    lever.position.set(0.005, clipOn ? -0.032 : 0.032, side * (width / 2 - 0.075));
    lever.rotation.y = side * -0.18;
    group.add(lever);

    // Stalk mirror
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, 0.03, side * (width * 0.34)),
      new THREE.Vector3(0.01, 0.13, side * (width * 0.44)),
      new THREE.Vector3(-0.01, 0.16, side * (width * 0.56)),
    ]);
    const stalk = new THREE.Mesh(new THREE.TubeGeometry(stalkCurve, 12, 0.0055, 8, false), kit.frameMetal);
    group.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.056, 0.105), kit.secondaryPaint);
    mirrorHousing.position.set(-0.015, 0.165, side * (width * 0.6));
    mirrorHousing.rotation.y = side * 0.25;
    group.add(mirrorHousing);

    const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.046), kit.chrome);
    mirrorFace.position.set(-0.03, 0.165, side * (width * 0.6));
    mirrorFace.rotation.y = -Math.PI / 2 + side * 0.25;
    group.add(mirrorFace);
  }

  // SmartXonnect TFT / LCD Instrument Console
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.095, 0.155), kit.frameMetal);
  bezel.position.set(0.065, 0.055, 0);
  bezel.rotation.z = -0.58;
  group.add(bezel);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.135, 0.078), kit.dashboardScreen);
  screen.position.set(0.042, 0.068, 0);
  screen.rotation.y = -Math.PI / 2;
  screen.rotation.x = 0;
  // Orient screen cleanly facing rider (-X, +Y)
  screen.rotation.set(0, -Math.PI / 2, 0);
  const screenHolder = new THREE.Group();
  screenHolder.position.set(0.042, 0.071, 0);
  screenHolder.rotation.z = -0.58;
  screen.position.set(-0.024, 0, 0);
  screenHolder.add(screen);
  group.add(screenHolder);

  return group;
}

/** MOTORCYCLE BUILDER (Apache RTR 160 4V, Raider 125, StaR City+) */
function buildMotorcycleModel(
  archetype: 'apache' | 'raider' | 'starcity',
  kit: BikeMaterialKit
): {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }>;
} {
  const root = new THREE.Group();
  const explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }> = [];
  const registerExplode = (obj: THREE.Object3D, dx: number, dy: number, dz: number) => {
    explodeTargets.push({
      obj,
      base: obj.position.clone(),
      delta: new THREE.Vector3(dx, dy, dz),
    });
  };

  const isApache = archetype === 'apache';
  const isRaider = archetype === 'raider';
  const isCommuter = archetype === 'starcity';

  const wheelRadius = 0.31;
  const tyreTube = isApache ? 0.07 : isRaider ? 0.064 : 0.056;
  const halfWB = isApache ? 0.68 : isRaider ? 0.665 : 0.64;
  const xRear = -halfWB;
  const xFront = halfWB;

  // Subgroups for clean Exploded View separation
  const powertrainGroup = new THREE.Group();
  const bodyworkGroup = new THREE.Group();
  const seatGroup = new THREE.Group();
  const frontForkGroup = new THREE.Group();
  const rearAssemblyGroup = new THREE.Group();
  const exhaustGroup = new THREE.Group();

  root.add(powertrainGroup, bodyworkGroup, seatGroup, frontForkGroup, rearAssemblyGroup, exhaustGroup);

  // 1. WHEELS (strictly grounded at y = wheelRadius so bottom contact sits at y = 0!)
  const frontWheel = buildWheelAssembly({
    outerRadius: wheelRadius,
    tyreTubeRadius: tyreTube,
    spokeStyle: isApache ? 'y-racing' : 'twin-5',
    hasDiscBrake: true,
    hasRimStripe: isApache,
    kit,
  });
  frontWheel.position.set(xFront, wheelRadius, 0);
  frontForkGroup.add(frontWheel);

  const rearWheel = buildWheelAssembly({
    outerRadius: wheelRadius,
    tyreTubeRadius: tyreTube * 1.12,
    spokeStyle: isApache ? 'y-racing' : 'twin-5',
    hasDiscBrake: isApache,
    hasRimStripe: isApache,
    kit,
  });
  rearWheel.position.set(xRear, wheelRadius, 0);
  rearAssemblyGroup.add(rearWheel);

  // 2. TRELLIS / DOUBLE-CRADLE CHASSIS FRAME
  const headX = xFront - 0.25;
  const headY = 0.85;
  for (const side of [-1, 1]) {
    const mainRail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(headX, headY - 0.03, side * 0.04),
      new THREE.Vector3(0.14, 0.72, side * 0.105),
      new THREE.Vector3(-0.14, 0.44, side * 0.11),
      new THREE.Vector3(0.05, 0.27, side * 0.085),
      new THREE.Vector3(0.32, 0.44, side * 0.075),
      new THREE.Vector3(headX - 0.02, headY - 0.11, side * 0.04),
    ]);
    powertrainGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(mainRail, 32, 0.017, 10, false), kit.frameMetal)
    );

    // Rear subframe rail
    const subRail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.56, side * 0.1),
      new THREE.Vector3(-0.46, 0.7, side * 0.085),
      new THREE.Vector3(-0.78, isCommuter ? 0.74 : 0.84, side * 0.07),
    ]);
    powertrainGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(subRail, 16, 0.013, 8, false), kit.frameMetal)
    );
  }

  // Steering head tube
  const headTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.17, 16), kit.frameMetal);
  headTube.position.set(headX, headY - 0.04, 0);
  headTube.rotation.z = 0.41;
  powertrainGroup.add(headTube);

  // 3. ENGINE BLOCK, COOLING FINS & OIL COOLER
  const crankcaseShape = new THREE.Shape();
  crankcaseShape.moveTo(-0.16, 0.29);
  crankcaseShape.quadraticCurveTo(-0.18, 0.43, -0.05, 0.47);
  crankcaseShape.lineTo(0.16, 0.44);
  crankcaseShape.quadraticCurveTo(0.24, 0.36, 0.18, 0.27);
  crankcaseShape.lineTo(-0.08, 0.25);
  crankcaseShape.closePath();

  const crankcase = new THREE.Mesh(
    createBeveledExtrude(crankcaseShape, 0.18, 0.025, 0.02, 4),
    kit.darkAluminum
  );
  powertrainGroup.add(crankcase);

  // Clutch & Stator side covers (machined metallic medallions)
  for (const side of [-1, 1]) {
    const cover = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.038, 22),
      side === 1 ? kit.frameMetal : kit.darkAluminum
    );
    cover.rotation.x = Math.PI / 2;
    cover.position.set(side === 1 ? 0.03 : -0.01, 0.35, side * 0.115);
    powertrainGroup.add(cover);

    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.012, 16),
      kit.chrome
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(side === 1 ? 0.03 : -0.01, 0.35, side * 0.136);
    powertrainGroup.add(badge);
  }

  // Tilted Cylinder Barrel + Stacked Cooling Fins + DOHC Head
  const cylGroup = new THREE.Group();
  cylGroup.position.set(0.09, 0.52, 0);
  cylGroup.rotation.z = -0.22;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.18, 18), kit.darkAluminum);
  cylGroup.add(barrel);
  for (let i = 0; i < 7; i++) {
    const fin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.092, 0.007, 18),
      i % 2 === 0 ? kit.chrome : kit.darkAluminum
    );
    fin.position.y = -0.065 + i * 0.022;
    cylGroup.add(fin);
  }
  const cylHead = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.065, 0.145), kit.frameMetal);
  cylHead.position.y = 0.115;
  cylGroup.add(cylHead);
  powertrainGroup.add(cylGroup);

  // Oil-Cooler Radiator (Apache / Raider)
  if (!isCommuter) {
    const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.16, 0.18), kit.frameMetal);
    radiator.position.set(0.32, 0.54, 0);
    radiator.rotation.z = 0.25;
    powertrainGroup.add(radiator);
  }

  // Footpegs & Gear/Brake pedals
  for (const side of [-1, 1]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.085, 10), kit.chrome);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(-0.08, 0.29, side * 0.175);
    powertrainGroup.add(peg);
  }

  // 4. REAR SWINGARM, CHAIN & SUSPENSION
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.028), kit.darkAluminum);
    arm.position.set((xRear - 0.14) / 2, wheelRadius + 0.03, side * 0.125);
    arm.rotation.z = -0.1;
    rearAssemblyGroup.add(arm);
  }
  // Rear brake caliper (Apache)
  if (isApache) {
    const rearCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.048, 0.045), kit.caliperRed);
    rearCaliper.position.set(xRear + 0.08, wheelRadius + 0.12, 0.072);
    rearAssemblyGroup.add(rearCaliper);
  }
  // Rear drive sprocket & chain guard on -Z side
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 20), kit.darkAluminum);
  sprocket.rotation.x = Math.PI / 2;
  sprocket.position.set(xRear, wheelRadius, -0.095);
  rearAssemblyGroup.add(sprocket);

  const chainGuard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.038, 0.025), kit.frameMetal);
  chainGuard.position.set((xRear - 0.12) / 2, wheelRadius + 0.08, -0.105);
  chainGuard.rotation.z = -0.06;
  rearAssemblyGroup.add(chainGuard);

  // Rear suspension: Monoshock (Apache/Raider) or Twin Chrome Shocks (StaR City+)
  if (!isCommuter) {
    const monoGroup = new THREE.Group();
    monoGroup.position.set(-0.24, 0.48, 0);
    monoGroup.rotation.z = -0.45;
    const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 12), kit.chrome);
    monoGroup.add(damper);
    monoGroup.add(buildCoilSpring(0.034, 0.2, 7, 0.007, kit.caliperRed));
    rearAssemblyGroup.add(monoGroup);
  } else {
    for (const side of [-1, 1]) {
      const twinShock = new THREE.Group();
      twinShock.position.set(xRear + 0.1, wheelRadius + 0.21, side * 0.125);
      twinShock.rotation.z = -0.32;
      twinShock.add(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 10), kit.chrome));
      twinShock.add(buildCoilSpring(0.026, 0.24, 8, 0.0055, kit.chrome));
      rearAssemblyGroup.add(twinShock);
    }
  }

  // 5. FRONT USD / TELESCOPIC FORKS, FENDER, HEADLAMP & COCKPIT
  const forkTop = new THREE.Vector3(headX, headY + 0.03, 0);
  const forkBot = new THREE.Vector3(xFront, wheelRadius, 0);
  const forkVec = new THREE.Vector3().subVectors(forkTop, forkBot);
  const forkLen = forkVec.length();
  const forkMid = new THREE.Vector3().addVectors(forkTop, forkBot).multiplyScalar(0.5);
  const forkAngle = Math.atan2(forkVec.y, forkVec.x) - Math.PI / 2;

  for (const side of [-1, 1]) {
    // Upper outer fork stanchion (Gold USD on Apache!)
    const upperFork = new THREE.Mesh(
      new THREE.CylinderGeometry(isApache ? 0.025 : 0.02, isApache ? 0.023 : 0.02, forkLen * 0.58, 16),
      isApache ? kit.goldFork : kit.chrome
    );
    upperFork.position.set(
      THREE.MathUtils.lerp(forkBot.x, forkTop.x, 0.72),
      THREE.MathUtils.lerp(forkBot.y, forkTop.y, 0.72),
      side * 0.102
    );
    upperFork.rotation.z = forkAngle;
    frontForkGroup.add(upperFork);

    // Lower slider leg
    const lowerFork = new THREE.Mesh(
      new THREE.CylinderGeometry(isApache ? 0.019 : 0.025, isApache ? 0.021 : 0.026, forkLen * 0.52, 16),
      isApache ? kit.chrome : kit.darkAluminum
    );
    lowerFork.position.set(
      THREE.MathUtils.lerp(forkBot.x, forkTop.x, 0.25),
      THREE.MathUtils.lerp(forkBot.y, forkTop.y, 0.25),
      side * 0.102
    );
    lowerFork.rotation.z = forkAngle;
    frontForkGroup.add(lowerFork);
  }

  // Front Disc Brake Caliper
  const frontCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.072, 0.048), kit.caliperRed);
  frontCaliper.position.set(xFront - 0.11, wheelRadius + 0.04, 0.078);
  frontCaliper.rotation.z = 0.4;
  frontForkGroup.add(frontCaliper);

  // Upper & lower triple clamps
  for (const frac of [0.82, 0.98]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.024, 0.24), kit.frameMetal);
    clamp.position.set(
      THREE.MathUtils.lerp(forkBot.x, forkTop.x, frac),
      THREE.MathUtils.lerp(forkBot.y, forkTop.y, frac),
      0
    );
    clamp.rotation.z = forkAngle;
    frontForkGroup.add(clamp);
  }

  // Sculpted Hugging Front Fender (Torus arc segment)
  const fenderArc = new THREE.Mesh(
    new THREE.TorusGeometry(wheelRadius + 0.035, 0.042, 10, 26, Math.PI * 0.52),
    kit.paint
  );
  fenderArc.scale.set(1, 1, 1.55);
  fenderArc.position.set(xFront, wheelRadius, 0);
  fenderArc.rotation.z = Math.PI * 0.34;
  frontForkGroup.add(fenderArc);

  // Sculpted Headlamp Cowl + Signature LED DRLs + Smoked Flyscreen
  const cowlGroup = new THREE.Group();
  cowlGroup.position.set(headX + 0.12, headY - 0.05, 0);
  cowlGroup.rotation.z = -0.2;

  const cowlShape = new THREE.Shape();
  cowlShape.moveTo(-0.08, -0.11);
  cowlShape.lineTo(0.11, -0.05);
  cowlShape.quadraticCurveTo(0.16, 0.03, 0.07, 0.12);
  cowlShape.lineTo(-0.07, 0.1);
  cowlShape.closePath();

  const cowlMesh = new THREE.Mesh(createBeveledExtrude(cowlShape, 0.14, 0.025, 0.02, 4), kit.paint);
  cowlGroup.add(cowlMesh);

  // Smoked Aero Flyscreen (Apache / Raider)
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.014, 0.15),
    kit.tintedGlass
  );
  visor.position.set(0.01, 0.15, 0);
  visor.rotation.z = 0.65;
  cowlGroup.add(visor);

  // Glowing Headlamp Lens & Twin Fang / X-Style LED DRLs
  const lensMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 18, 14, -Math.PI / 2, Math.PI, 0, Math.PI),
    kit.headlampLens
  );
  lensMesh.position.set(0.1, 0.01, 0);
  lensMesh.scale.set(0.7, 1.0, 1.15);
  cowlGroup.add(lensMesh);

  const projectorCore = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.055, 0.08), kit.drlEmissive);
  projectorCore.position.set(0.125, 0.01, 0);
  cowlGroup.add(projectorCore);

  // Model-accurate LED DRL signatures (Apache twin fangs, Raider X-DRL, StaR City+ eyebrow DRL)
  if (isRaider) {
    // Raider 125 signature angular X-shaped split DRL
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.068, 0.013), kit.drlEmissive);
      upperArm.position.set(0.125, 0.042, side * 0.044);
      upperArm.rotation.x = side * 0.62;
      cowlGroup.add(upperArm);

      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.068, 0.013), kit.drlEmissive);
      lowerArm.position.set(0.125, -0.022, side * 0.044);
      lowerArm.rotation.x = side * -0.62;
      cowlGroup.add(lowerArm);
    }
  } else if (isCommuter) {
    // StaR City+ sleek upper eyebrow LED DRL strip
    const eyebrow = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.135), kit.drlEmissive);
    eyebrow.position.set(0.12, 0.072, 0);
    cowlGroup.add(eyebrow);
  } else {
    // Apache RTR 160 4V signature twin fang DRL strips
    for (const side of [-1, 1]) {
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.095, 0.014), kit.drlEmissive);
      drl.position.set(0.12, 0.048, side * 0.064);
      drl.rotation.z = -0.32;
      drl.rotation.x = side * 0.28;
      cowlGroup.add(drl);
    }
  }

  frontForkGroup.add(cowlGroup);

  // Handlebars & SmartXonnect Cockpit
  frontForkGroup.add(
    buildCockpitAndHandlebars({
      x: headX - 0.02,
      y: headY + 0.06,
      width: isApache ? 0.66 : 0.7,
      clipOn: isApache,
      isScooter: false,
      kit,
    })
  );

  // 6. SCULPTED FUEL TANK, AERO SHROUDS & UNDERBELLY ENGINE COWL
  const tankShape = new THREE.Shape();
  if (isApache) {
    tankShape.moveTo(-0.22, 0.68);
    tankShape.quadraticCurveTo(-0.08, 0.92, 0.14, 0.94);
    tankShape.quadraticCurveTo(0.32, 0.94, 0.38, 0.81);
    tankShape.quadraticCurveTo(0.33, 0.67, 0.14, 0.63);
    tankShape.lineTo(-0.16, 0.63);
    tankShape.closePath();
  } else if (isRaider) {
    tankShape.moveTo(-0.21, 0.67);
    tankShape.quadraticCurveTo(-0.05, 0.9, 0.17, 0.91);
    tankShape.lineTo(0.36, 0.79);
    tankShape.lineTo(0.24, 0.65);
    tankShape.lineTo(-0.15, 0.63);
    tankShape.closePath();
  } else {
    // Classic commuter teardrop tank
    tankShape.moveTo(-0.2, 0.66);
    tankShape.quadraticCurveTo(-0.04, 0.86, 0.18, 0.87);
    tankShape.quadraticCurveTo(0.34, 0.86, 0.35, 0.73);
    tankShape.quadraticCurveTo(0.22, 0.64, -0.14, 0.64);
    tankShape.closePath();
  }

  const tankMesh = new THREE.Mesh(
    createBeveledExtrude(tankShape, isApache ? 0.24 : 0.21, 0.058, 0.046, 6),
    kit.paint
  );
  bodyworkGroup.add(tankMesh);

  // Racing Tank Center Spine & Aviation Fuel Cap
  const tankSpine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.026, 0.07), kit.carbon);
  tankSpine.position.set(0.08, isCommuter ? 0.885 : 0.945, 0);
  tankSpine.rotation.z = 0.08;
  bodyworkGroup.add(tankSpine);

  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.018, 18), kit.chrome);
  fuelCap.position.set(0.14, isCommuter ? 0.895 : 0.955, 0);
  bodyworkGroup.add(fuelCap);

  // Sculpted Tank Side Aero Shrouds & Racing Stripes
  if (!isCommuter) {
    const shroudShape = new THREE.Shape();
    shroudShape.moveTo(0.02, 0.64);
    shroudShape.lineTo(0.34, 0.78);
    shroudShape.lineTo(0.45, 0.65);
    shroudShape.lineTo(0.25, 0.54);
    shroudShape.closePath();

    const shroudGeo = createBeveledExtrude(shroudShape, 0.028, 0.012, 0.01, 3);
    for (const side of [-1, 1]) {
      const shroud = new THREE.Mesh(shroudGeo, kit.paint);
      shroud.position.z = side * 0.165;
      shroud.rotation.y = side * -0.14;
      bodyworkGroup.add(shroud);

      const stripeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.026, 0.01), kit.stripe);
      stripeAccent.position.set(0.18, 0.72, side * 0.184);
      stripeAccent.rotation.z = -0.25;
      stripeAccent.rotation.y = side * -0.14;
      bodyworkGroup.add(stripeAccent);
    }

    // Underbelly Engine Cowl (Belly Pan)
    const bellyShape = new THREE.Shape();
    bellyShape.moveTo(-0.14, 0.21);
    bellyShape.lineTo(0.28, 0.22);
    bellyShape.lineTo(0.33, 0.34);
    bellyShape.lineTo(0.14, 0.29);
    bellyShape.lineTo(-0.1, 0.27);
    bellyShape.closePath();
    const bellyPan = new THREE.Mesh(
      createBeveledExtrude(bellyShape, 0.2, 0.018, 0.015, 3),
      kit.paint
    );
    bodyworkGroup.add(bellyPan);
  } else {
    // Commuter side graphic stripe & utility side panel
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.01), kit.stripe);
      stripe.position.set(0.08, 0.77, side * 0.155);
      stripe.rotation.z = 0.08;
      bodyworkGroup.add(stripe);
    }
  }

  // Mid side panels under seat
  for (const side of [-1, 1]) {
    const midPanel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.025), kit.secondaryPaint);
    midPanel.position.set(-0.24, 0.58, side * 0.125);
    midPanel.rotation.z = 0.22;
    bodyworkGroup.add(midPanel);
  }

  // 7. CONTOURED SEAT, TAIL COWL & LED TAILLAMP
  const seatShape = new THREE.Shape();
  if (!isCommuter) {
    // Split sport step-up seat
    seatShape.moveTo(-0.74, 0.85);
    seatShape.lineTo(-0.46, 0.82);
    seatShape.lineTo(-0.42, 0.72);
    seatShape.quadraticCurveTo(-0.26, 0.67, -0.14, 0.71);
    seatShape.lineTo(-0.18, 0.63);
    seatShape.lineTo(-0.68, 0.74);
    seatShape.closePath();
  } else {
    // Long contoured commuter seat
    seatShape.moveTo(-0.74, 0.77);
    seatShape.quadraticCurveTo(-0.44, 0.75, -0.15, 0.72);
    seatShape.lineTo(-0.18, 0.64);
    seatShape.lineTo(-0.72, 0.68);
    seatShape.closePath();
  }
  const seatMesh = new THREE.Mesh(
    createBeveledExtrude(seatShape, 0.2, 0.032, 0.025, 4),
    kit.seatLeather
  );
  seatGroup.add(seatMesh);

  // Sculpted Tail Cowl flanking rear seat
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.88, isCommuter ? 0.75 : 0.88);
  tailShape.lineTo(-0.46, isCommuter ? 0.68 : 0.72);
  tailShape.lineTo(-0.5, isCommuter ? 0.62 : 0.64);
  tailShape.lineTo(-0.82, isCommuter ? 0.68 : 0.78);
  tailShape.closePath();
  const tailCowl = new THREE.Mesh(
    createBeveledExtrude(tailShape, 0.21, 0.022, 0.018, 4),
    kit.paint
  );
  seatGroup.add(tailCowl);

  // Glowing LED Tail Lamp
  const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.12), kit.tailEmissive);
  tailLamp.position.set(-0.88, isCommuter ? 0.72 : 0.84, 0);
  tailLamp.rotation.z = 0.25;
  seatGroup.add(tailLamp);

  // Rear Split Grab Rails
  for (const side of [-1, 1]) {
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.6, isCommuter ? 0.74 : 0.84, side * 0.11),
      new THREE.Vector3(-0.74, isCommuter ? 0.76 : 0.87, side * 0.125),
      new THREE.Vector3(-0.85, isCommuter ? 0.75 : 0.86, side * 0.09),
    ]);
    seatGroup.add(new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 14, 0.012, 8, false), kit.darkAluminum));
  }

  // Rear Number Plate Hanger & Tyre Hugger
  const tailTidy = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.09), kit.frameMetal);
  tailTidy.position.set(-0.89, isCommuter ? 0.62 : 0.72, 0);
  tailTidy.rotation.z = 0.88;
  seatGroup.add(tailTidy);

  // 8. CURVED HEADER PIPE & UPSWEPT SCULPTED EXHAUST MUFFLER (+Z side)
  const headerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.21, 0.56, 0.04),
    new THREE.Vector3(0.32, 0.42, 0.08),
    new THREE.Vector3(0.22, 0.24, 0.11),
    new THREE.Vector3(-0.08, 0.23, 0.145),
    new THREE.Vector3(-0.28, 0.28, 0.17),
  ]);
  exhaustGroup.add(new THREE.Mesh(new THREE.TubeGeometry(headerCurve, 32, 0.022, 12, false), kit.darkAluminum));

  // Tapered Muffler Canister (LatheGeometry)
  const mufflerPts = [
    new THREE.Vector2(0.024, 0),
    new THREE.Vector2(0.056, 0.07),
    new THREE.Vector2(0.068, 0.42),
    new THREE.Vector2(0.052, 0.5),
    new THREE.Vector2(0.02, 0.5),
  ];
  const mufflerGeo = new THREE.LatheGeometry(mufflerPts, 20);
  mufflerGeo.rotateZ(Math.PI / 2 - (isCommuter ? 0.12 : 0.28));
  const muffler = new THREE.Mesh(mufflerGeo, isCommuter ? kit.chrome : kit.frameMetal);
  muffler.position.set(-0.26, 0.27, 0.175);
  exhaustGroup.add(muffler);

  // Brushed Chrome Heat Shield on Exhaust
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.068, 0.018), kit.chrome);
  shield.position.set(-0.5, isCommuter ? 0.31 : 0.35, 0.24);
  shield.rotation.z = isCommuter ? -0.12 : -0.28;
  exhaustGroup.add(shield);

  // Apache Dual-Barrel Exhaust End-Caps
  if (isApache) {
    for (const dy of [-0.022, 0.022]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 14), kit.chrome);
      tip.rotation.z = Math.PI / 2 - 0.28;
      tip.position.set(-0.74, 0.42 + dy, 0.175);
      exhaustGroup.add(tip);
    }
  }

  // Register smooth exploded-view engineering vectors
  registerExplode(bodyworkGroup, 0, 0.34, 0);
  registerExplode(seatGroup, -0.14, 0.26, 0);
  registerExplode(frontForkGroup, 0.26, 0.04, 0);
  registerExplode(rearAssemblyGroup, -0.22, 0, 0);
  registerExplode(exhaustGroup, -0.05, -0.04, 0.28);

  return { root, frontWheel, rearWheel, explodeTargets };
}

/** SCOOTER & ELECTRIC EV BUILDER (TVS NTorq 125, TVS Jupiter, TVS iQube S) */
function buildScooterModel(
  archetype: 'ntorq' | 'jupiter' | 'iqube',
  kit: BikeMaterialKit
): {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }>;
} {
  const root = new THREE.Group();
  const explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }> = [];
  const registerExplode = (obj: THREE.Object3D, dx: number, dy: number, dz: number) => {
    explodeTargets.push({
      obj,
      base: obj.position.clone(),
      delta: new THREE.Vector3(dx, dy, dz),
    });
  };

  const isEv = archetype === 'iqube';
  const isNtorq = archetype === 'ntorq';
  const isJupiter = archetype === 'jupiter';

  const wheelRadius = 0.235;
  const tyreTube = isNtorq ? 0.068 : 0.062;
  const halfWB = isEv ? 0.65 : 0.635;
  const xRear = -halfWB;
  const xFront = halfWB;

  const chassisGroup = new THREE.Group();
  const bodyworkGroup = new THREE.Group();
  const seatGroup = new THREE.Group();
  const frontForkGroup = new THREE.Group();
  const rearAssemblyGroup = new THREE.Group();
  const exhaustOrBatteryGroup = new THREE.Group();

  root.add(chassisGroup, bodyworkGroup, seatGroup, frontForkGroup, rearAssemblyGroup, exhaustOrBatteryGroup);

  // 1. 12-INCH WHEELS (strictly grounded at y = wheelRadius -> bottom at y = 0!)
  const frontWheel = buildWheelAssembly({
    outerRadius: wheelRadius,
    tyreTubeRadius: tyreTube,
    spokeStyle: isNtorq ? 'y-racing' : 'scooter-5',
    hasDiscBrake: true,
    hasRimStripe: isNtorq,
    kit,
  });
  frontWheel.position.set(xFront, wheelRadius, 0);
  frontForkGroup.add(frontWheel);

  const rearWheel = buildWheelAssembly({
    outerRadius: wheelRadius,
    tyreTubeRadius: tyreTube * 1.06,
    spokeStyle: isEv ? 'ev-hub' : isNtorq ? 'y-racing' : 'scooter-5',
    hasDiscBrake: false,
    hasRimStripe: isNtorq,
    kit,
  });
  rearWheel.position.set(xRear, wheelRadius, 0);
  rearAssemblyGroup.add(rearWheel);

  // 2. STEP-THROUGH TUBULAR CHASSIS & FLOORBOARD
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(xFront - 0.16, 0.86, 0),
    new THREE.Vector3(xFront - 0.22, 0.26, 0),
    new THREE.Vector3(-0.18, 0.25, 0),
    new THREE.Vector3(-0.52, 0.56, 0),
  ]);
  chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 26, 0.026, 10, false), kit.frameMetal));

  // Textured Flat Floorboard Deck
  const floorboard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.065, 0.39), kit.frameMetal);
  floorboard.position.set(0.08, 0.255, 0);
  chassisGroup.add(floorboard);

  // Floorboard ribbed grip strips
  for (const dz of [-0.13, -0.05, 0.05, 0.13]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.022), kit.tyreRubber);
    rib.position.set(0.08, 0.292, dz);
    chassisGroup.add(rib);
  }

  // CVT Engine Case (ICE) or Rear Swingarm (EV)
  const cvtCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.13, 0.14),
    kit.darkAluminum
  );
  cvtCase.position.set(xRear + 0.18, wheelRadius + 0.03, -0.09);
  rearAssemblyGroup.add(cvtCase);

  // Rear shock absorber
  const shock = new THREE.Group();
  shock.position.set(xRear + 0.08, wheelRadius + 0.17, -0.11);
  shock.rotation.z = -0.22;
  shock.add(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.26, 10), kit.chrome));
  shock.add(buildCoilSpring(0.026, 0.18, 7, 0.0055, isNtorq ? kit.caliperRed : kit.chrome));
  rearAssemblyGroup.add(shock);

  // 3. FRONT FORK, FENDER & HANDLEBAR NACELLE
  const stemTop = new THREE.Vector3(xFront - 0.19, 0.96, 0);
  const stemBot = new THREE.Vector3(xFront, wheelRadius, 0);
  const stemVec = new THREE.Vector3().subVectors(stemTop, stemBot);
  const stemAngle = Math.atan2(stemVec.y, stemVec.x) - Math.PI / 2;

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.34, 12), kit.darkAluminum);
    leg.position.set(xFront - 0.03, wheelRadius + 0.14, side * 0.085);
    leg.rotation.z = stemAngle;
    frontForkGroup.add(leg);
  }

  // Front caliper
  const fCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.042), isEv ? kit.darkAluminum : kit.caliperRed);
  fCaliper.position.set(xFront - 0.085, wheelRadius + 0.04, 0.07);
  frontForkGroup.add(fCaliper);

  // Sculpted Front Fender
  const fFender = new THREE.Mesh(
    new THREE.TorusGeometry(wheelRadius + 0.03, 0.042, 10, 24, Math.PI * 0.56),
    kit.paint
  );
  fFender.scale.set(1, 1, 1.8);
  fFender.position.set(xFront, wheelRadius, 0);
  fFender.rotation.z = Math.PI * 0.34;
  frontForkGroup.add(fFender);

  // Steering Nacelle / Handlebar Fairing
  const nacelleShape = new THREE.Shape();
  nacelleShape.moveTo(-0.08, -0.055);
  nacelleShape.lineTo(0.11, -0.04);
  nacelleShape.quadraticCurveTo(0.14, 0.03, 0.06, 0.08);
  nacelleShape.lineTo(-0.07, 0.065);
  nacelleShape.closePath();

  const nacelle = new THREE.Mesh(
    createBeveledExtrude(nacelleShape, 0.32, 0.024, 0.02, 4),
    kit.paint
  );
  nacelle.position.set(stemTop.x + 0.02, stemTop.y + 0.01, 0);
  frontForkGroup.add(nacelle);

  // NTorq smoked fighter visor on handlebar cowl
  if (isNtorq || isEv) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.2), kit.tintedGlass);
    visor.position.set(stemTop.x + 0.06, stemTop.y + 0.115, 0);
    visor.rotation.z = 0.65;
    frontForkGroup.add(visor);
  }

  // Handlebar-mounted LED Headlamp (Jupiter & iQube)
  if (!isNtorq) {
    const barHeadlamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.068, isEv ? 0.22 : 0.17),
      kit.drlEmissive
    );
    barHeadlamp.position.set(stemTop.x + 0.145, stemTop.y + 0.015, 0);
    frontForkGroup.add(barHeadlamp);
  }

  // Grips, Mirrors & Illuminated TFT / SmartXonnect Console
  frontForkGroup.add(
    buildCockpitAndHandlebars({
      x: stemTop.x - 0.03,
      y: stemTop.y + 0.01,
      width: 0.64,
      clipOn: false,
      isScooter: true,
      kit,
    })
  );

  // 4. SCULPTED FRONT APRON / LEG SHIELD & SIGNATURE DRLs
  const apronShape = new THREE.Shape();
  apronShape.moveTo(0.32, 0.24);
  apronShape.lineTo(0.41, 0.87);
  apronShape.quadraticCurveTo(0.56, 0.87, 0.64, 0.68);
  apronShape.quadraticCurveTo(0.68, 0.45, 0.52, 0.26);
  apronShape.closePath();

  const apron = new THREE.Mesh(
    createBeveledExtrude(apronShape, 0.34, 0.048, 0.04, 6),
    kit.paint
  );
  bodyworkGroup.add(apron);

  // Inner dark leg-shield back panel
  const innerApron = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.34), kit.secondaryPaint);
  innerApron.position.set(0.36, 0.56, 0);
  innerApron.rotation.z = 0.13;
  bodyworkGroup.add(innerApron);

  // Signature Front Apron Styling per Scooter Model
  if (isEv) {
    // TVS iQube iconic U-shaped glowing LED Lightbar + emerald badge strip
    const uBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, 0.28), kit.drlEmissive);
    uBar.position.set(0.67, 0.66, 0);
    bodyworkGroup.add(uBar);
    for (const side of [-1, 1]) {
      const uSide = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.085, 0.024), kit.drlEmissive);
      uSide.position.set(0.655, 0.7, side * 0.13);
      bodyworkGroup.add(uSide);
    }
    const evCollar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.2), kit.evAccentEmissive);
    evCollar.position.set(0.675, 0.56, 0);
    bodyworkGroup.add(evCollar);
  } else if (isNtorq) {
    // NTorq Signature T-shaped LED DRL & carbon aero nose
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.2), kit.carbon);
    nose.position.set(0.64, 0.63, 0);
    nose.rotation.z = 0.25;
    bodyworkGroup.add(nose);

    const tHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.22), kit.drlEmissive);
    tHoriz.position.set(0.668, 0.69, 0);
    bodyworkGroup.add(tHoriz);

    const tVert = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.026), kit.drlEmissive);
    tVert.position.set(0.676, 0.625, 0);
    tVert.rotation.z = 0.24;
    bodyworkGroup.add(tVert);
  } else if (isJupiter) {
    // Jupiter 110 iconic full-width horizontal Infinity LED DRL light bar with chrome bezel
    const bezelBar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.052, 0.34), kit.chrome);
    bezelBar.position.set(0.66, 0.62, 0);
    bodyworkGroup.add(bezelBar);

    const infinityBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, 0.31), kit.drlEmissive);
    infinityBar.position.set(0.672, 0.62, 0);
    bodyworkGroup.add(infinityBar);
  }

  // 5. SCULPTED REAR BODY SIDE PANELS
  const rearBodyShape = new THREE.Shape();
  rearBodyShape.moveTo(-0.86, 0.52);
  rearBodyShape.quadraticCurveTo(-0.78, 0.72, -0.42, 0.71);
  rearBodyShape.lineTo(-0.1, 0.66);
  rearBodyShape.lineTo(-0.18, 0.3);
  rearBodyShape.quadraticCurveTo(-0.48, 0.34, -0.82, 0.44);
  rearBodyShape.closePath();

  const rearBody = new THREE.Mesh(
    createBeveledExtrude(rearBodyShape, 0.35, 0.055, 0.045, 6),
    kit.paint
  );
  bodyworkGroup.add(rearBody);

  // Side accent trim strips on rear panels
  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.026, 0.014),
      isEv ? kit.evAccentEmissive : isJupiter ? kit.chrome : kit.stripe
    );
    trim.position.set(-0.48, 0.56, side * 0.226);
    trim.rotation.z = 0.14;
    bodyworkGroup.add(trim);
  }

  // Lower floorboard side skirts
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.026), kit.secondaryPaint);
    skirt.position.set(0.08, 0.24, side * 0.195);
    bodyworkGroup.add(skirt);
  }

  // 6. WIDE CONTOURED SCOOTER SEAT, GRAB RAIL & LED TAIL LAMP
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.79, 0.76);
  seatShape.quadraticCurveTo(-0.46, 0.79, -0.13, 0.72);
  seatShape.quadraticCurveTo(-0.08, 0.68, -0.12, 0.64);
  seatShape.lineTo(-0.76, 0.68);
  seatShape.closePath();

  const seat = new THREE.Mesh(
    createBeveledExtrude(seatShape, 0.31, 0.04, 0.032, 5),
    kit.seatLeather
  );
  seatGroup.add(seat);

  // Ergonomic Rear Grab Rail
  const grabCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.68, 0.74, -0.145),
    new THREE.Vector3(-0.87, 0.77, -0.12),
    new THREE.Vector3(-0.92, 0.78, 0),
    new THREE.Vector3(-0.87, 0.77, 0.12),
    new THREE.Vector3(-0.68, 0.74, 0.145),
  ]);
  seatGroup.add(new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 22, 0.015, 10, false), isJupiter ? kit.chrome : kit.darkAluminum));

  // Glowing LED Tail Lamp
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.072, 0.2), kit.tailEmissive);
  tailLight.position.set(-0.895, 0.56, 0);
  tailLight.rotation.z = 0.22;
  bodyworkGroup.add(tailLight);

  // Rear mudflap / plate holder
  const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.13), kit.frameMetal);
  mudflap.position.set(-0.88, 0.38, 0);
  mudflap.rotation.z = 1.05;
  bodyworkGroup.add(mudflap);

  // 7. EXHAUST (ICE SCOOTERS) OR IP67 UNDER-FLOOR BATTERY PACK (iQUBE EV)
  if (isEv) {
    // Precision IP67 Waterproof Lithium-Ion Battery Pack housed under floorboard
    const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.11, 0.32), kit.darkAluminum);
    packBody.position.set(0.06, 0.2, 0);
    exhaustOrBatteryGroup.add(packBody);

    // Glowing emerald thermal-management indicator strips on battery pack
    for (const side of [-1, 1]) {
      const cellStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.014), kit.evAccentEmissive);
      cellStrip.position.set(0.06, 0.2, side * 0.165);
      exhaustOrBatteryGroup.add(cellStrip);
    }
  } else {
    // Stubby sport / commuter scooter muffler on +Z side
    const scootMuffler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.062, 0.42, 18),
      kit.frameMetal
    );
    scootMuffler.rotation.z = Math.PI / 2 - 0.18;
    scootMuffler.position.set(xRear + 0.04, wheelRadius + 0.04, 0.175);
    exhaustOrBatteryGroup.add(scootMuffler);

    const scootShield = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.064, 0.018),
      isNtorq ? kit.carbon : kit.chrome
    );
    scootShield.position.set(xRear + 0.04, wheelRadius + 0.045, 0.235);
    scootShield.rotation.z = -0.18;
    exhaustOrBatteryGroup.add(scootShield);

    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.04, 16), kit.chrome);
    endCap.rotation.z = Math.PI / 2 - 0.18;
    endCap.position.set(xRear - 0.17, wheelRadius + 0.078, 0.175);
    exhaustOrBatteryGroup.add(endCap);
  }

  // Exploded Engineering View offsets
  registerExplode(bodyworkGroup, 0, 0.32, 0);
  registerExplode(seatGroup, -0.12, 0.42, 0);
  registerExplode(frontForkGroup, 0.24, 0.03, 0);
  registerExplode(rearAssemblyGroup, -0.22, 0, 0);
  registerExplode(exhaustOrBatteryGroup, 0, isEv ? -0.16 : -0.02, isEv ? 0.22 : 0.26);

  return { root, frontWheel, rearWheel, explodeTargets };
}

/** HEAVY-DUTY UTILITY MOPED BUILDER (TVS XL100) */
function buildXl100Model(kit: BikeMaterialKit): {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }>;
} {
  const root = new THREE.Group();
  const explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }> = [];
  const registerExplode = (obj: THREE.Object3D, dx: number, dy: number, dz: number) => {
    explodeTargets.push({
      obj,
      base: obj.position.clone(),
      delta: new THREE.Vector3(dx, dy, dz),
    });
  };

  const wheelRadius = 0.285;
  const tyreTube = 0.048;
  const halfWB = 0.615;
  const xRear = -halfWB;
  const xFront = halfWB;

  const chassisGroup = new THREE.Group();
  const bodyworkGroup = new THREE.Group();
  const seatGroup = new THREE.Group();
  const frontForkGroup = new THREE.Group();
  const rearAssemblyGroup = new THREE.Group();
  const exhaustGroup = new THREE.Group();

  root.add(chassisGroup, bodyworkGroup, seatGroup, frontForkGroup, rearAssemblyGroup, exhaustGroup);

  const frontWheel = buildWheelAssembly({
    outerRadius: wheelRadius,
    tyreTubeRadius: tyreTube,
    spokeStyle: 'wire',
    hasDiscBrake: false,
    hasRimStripe: false,
    kit,
  });
  frontWheel.position.set(xFront, wheelRadius, 0);
  frontForkGroup.add(frontWheel);

  const rearWheel = buildWheelAssembly({
    outerRadius: wheelRadius,
    tyreTubeRadius: tyreTube * 1.08,
    spokeStyle: 'wire',
    hasDiscBrake: false,
    hasRimStripe: false,
    kit,
  });
  rearWheel.position.set(xRear, wheelRadius, 0);
  rearAssemblyGroup.add(rearWheel);

  // Open step-through tubular spine + heavy-duty flat cargo deck
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(xFront - 0.18, 0.84, 0),
    new THREE.Vector3(0.24, 0.42, 0),
    new THREE.Vector3(-0.18, 0.38, 0),
    new THREE.Vector3(-0.48, 0.68, 0),
  ]);
  chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(spine, 24, 0.026, 12, false), kit.paint));

  const cargoDeck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.038, 0.38), kit.frameMetal);
  cargoDeck.position.set(0.08, 0.31, 0);
  chassisGroup.add(cargoDeck);

  // Iconic XL100 Heavy Duty front tubular leg guard protecting the step-through bay
  const legGuardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 0.32, -0.17),
    new THREE.Vector3(0.36, 0.56, -0.17),
    new THREE.Vector3(0.38, 0.58, 0),
    new THREE.Vector3(0.36, 0.56, 0.17),
    new THREE.Vector3(0.32, 0.32, 0.17),
  ]);
  chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(legGuardCurve, 24, 0.012, 8, false), kit.frameMetal));

  // Compact horizontal 99.7cc engine
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.18), kit.darkAluminum);
  engine.position.set(-0.16, 0.31, 0);
  chassisGroup.add(engine);

  // Teardrop under-spine fuel tank
  const tankShape = new THREE.Shape();
  tankShape.moveTo(0.18, 0.56);
  tankShape.quadraticCurveTo(0.32, 0.72, 0.44, 0.75);
  tankShape.lineTo(0.47, 0.64);
  tankShape.lineTo(0.26, 0.49);
  tankShape.closePath();
  bodyworkGroup.add(new THREE.Mesh(createBeveledExtrude(tankShape, 0.16, 0.03, 0.025, 4), kit.paint));

  // Front forks, classic round chrome headlamp & metal fender
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.62, 12), kit.chrome);
    leg.position.set(xFront - 0.1, wheelRadius + 0.28, side * 0.08);
    leg.rotation.z = 0.32;
    frontForkGroup.add(leg);
  }

  const fFender = new THREE.Mesh(
    new THREE.TorusGeometry(wheelRadius + 0.025, 0.034, 10, 22, Math.PI * 0.55),
    kit.paint
  );
  fFender.scale.set(1, 1, 1.5);
  fFender.position.set(xFront, wheelRadius, 0);
  fFender.rotation.z = Math.PI * 0.35;
  frontForkGroup.add(fFender);

  const headlampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.12, 18), kit.paint);
  headlampBody.rotation.z = Math.PI / 2;
  headlampBody.position.set(xFront - 0.08, 0.82, 0);
  frontForkGroup.add(headlampBody);

  const headlampGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.02, 18), kit.drlEmissive);
  headlampGlass.rotation.z = Math.PI / 2;
  headlampGlass.position.set(xFront - 0.015, 0.82, 0);
  frontForkGroup.add(headlampGlass);

  frontForkGroup.add(
    buildCockpitAndHandlebars({
      x: xFront - 0.19,
      y: 0.94,
      width: 0.66,
      clipOn: false,
      isScooter: false,
      kit,
    })
  );

  // Split Rider Saddle + Detachable Heavy-Duty Rear Utility Platform
  const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.085, 0.25), kit.seatLeather);
  riderSeat.position.set(-0.24, 0.74, 0);
  seatGroup.add(riderSeat);

  const rearCargoSeat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.3), kit.seatLeather);
  rearCargoSeat.position.set(-0.62, 0.72, 0);
  seatGroup.add(rearCargoSeat);

  const rearRack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.34), kit.chrome);
  rearRack.position.set(-0.62, 0.675, 0);
  seatGroup.add(rearRack);

  // Rear chrome fender & twin shocks
  const rFender = new THREE.Mesh(
    new THREE.TorusGeometry(wheelRadius + 0.025, 0.036, 10, 22, Math.PI * 0.62),
    kit.paint
  );
  rFender.scale.set(1, 1, 1.55);
  rFender.position.set(xRear, wheelRadius, 0);
  rFender.rotation.z = Math.PI * 0.28;
  rearAssemblyGroup.add(rFender);

  for (const side of [-1, 1]) {
    const shock = new THREE.Group();
    shock.position.set(xRear + 0.06, wheelRadius + 0.18, side * 0.11);
    shock.rotation.z = -0.22;
    shock.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 10), kit.chrome));
    shock.add(buildCoilSpring(0.024, 0.21, 7, 0.005, kit.chrome));
    rearAssemblyGroup.add(shock);
  }

  // Tail lamp
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.09), kit.tailEmissive);
  tail.position.set(xRear - 0.27, 0.56, 0);
  rearAssemblyGroup.add(tail);

  // Chrome exhaust pipe
  const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.58, 16), kit.chrome);
  exh.rotation.z = Math.PI / 2 - 0.08;
  exh.position.set(-0.46, 0.3, 0.145);
  exhaustGroup.add(exh);

  registerExplode(bodyworkGroup, 0.04, 0.28, 0);
  registerExplode(seatGroup, -0.1, 0.34, 0);
  registerExplode(frontForkGroup, 0.24, 0.03, 0);
  registerExplode(rearAssemblyGroup, -0.22, 0, 0);
  registerExplode(exhaustGroup, 0, -0.02, 0.24);

  return { root, frontWheel, rearWheel, explodeTargets };
}

/** Master Factory: Builds any TVS model in the catalog with full live interactive hooks */
export function buildTvsBike3D(opts: {
  modelName: string;
  finishId?: string;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}): BuiltTvsBike {
  const spec = TVS_3D_CATALOG[opts.modelName] || TVS_3D_CATALOG['TVS Apache RTR 160'];
  const finish =
    spec.finishes.find((f) => f.id === opts.finishId) ||
    spec.finishes.find((f) => f.id === spec.defaultFinishId) ||
    spec.finishes[0];

  const isEv = spec.archetype === 'iqube';
  const kit = createBikeMaterialKit(finish, isEv, opts.isSoftwareGl, opts.maxAnisotropy);

  let built: {
    root: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    explodeTargets: Array<{ obj: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }>;
  };

  if (spec.archetype === 'apache' || spec.archetype === 'raider' || spec.archetype === 'starcity') {
    built = buildMotorcycleModel(spec.archetype, kit);
  } else if (spec.archetype === 'xl100') {
    built = buildXl100Model(kit);
  } else {
    built = buildScooterModel(spec.archetype, kit);
  }

  enableShadows(built.root, true, true);

  return {
    root: built.root,
    frontWheel: built.frontWheel,
    rearWheel: built.rearWheel,
    setPaintFinish(nextFinish: TvsPaintFinish) {
      kit.paint.color.set(nextFinish.hex);
      kit.paint.metalness = nextFinish.metalness;
      kit.paint.roughness = nextFinish.roughness;
      kit.paint.clearcoat = nextFinish.clearcoat;
      kit.secondaryPaint.color.set(nextFinish.secondaryHex);
      kit.stripe.color.set(nextFinish.stripeHex);
    },
    setLightsEnabled(enabled: boolean) {
      kit.drlEmissive.emissiveIntensity = enabled ? 2.4 : 0.08;
      kit.tailEmissive.emissiveIntensity = enabled ? 2.1 : 0.1;
      kit.evAccentEmissive.emissiveIntensity = enabled ? 1.5 : 0.15;
      kit.dashboardScreen.emissiveIntensity = enabled ? 0.95 : 0.15;
    },
    setExplodeFactor(factor: number) {
      const clamped = THREE.MathUtils.clamp(factor, 0, 1);
      for (const item of built.explodeTargets) {
        item.obj.position.set(
          item.base.x + item.delta.x * clamped,
          item.base.y + item.delta.y * clamped,
          item.base.z + item.delta.z * clamped
        );
      }
    },
    spinWheels(deltaRadians: number) {
      built.frontWheel.rotation.z -= deltaRadians;
      built.rearWheel.rotation.z -= deltaRadians;
    },
    dispose() {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      built.root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const geo = (child as THREE.Mesh).geometry;
          if (geo && !disposedGeos.has(geo)) {
            disposedGeos.add(geo);
            geo.dispose();
          }
        }
      });
      for (const mat of kit.allMaterials) {
        mat.dispose();
      }
      for (const tex of kit.textures) {
        tex.dispose();
      }
    },
  };
}
