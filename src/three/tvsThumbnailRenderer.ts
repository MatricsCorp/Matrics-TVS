import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildTvsBike3D,
  createContactShadowTexture,
  TVS_3D_CATALOG,
} from './tvsBikeModels';

let cachedThumbnails: Record<string, string> | null = null;
let inflightPromise: Promise<Record<string, string>> | null = null;

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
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

/**
 * Generates crisp 3D studio renders for every TVS model using a single temporary
 * offscreen WebGL context that is disposed immediately after capture.
 */
export function getTvsBike3DThumbnails(modelNames: string[]): Promise<Record<string, string>> {
  if (cachedThumbnails) {
    return Promise.resolve(cachedThumbnails);
  }
  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = new Promise((resolve) => {
    const run = () => {
      const results: Record<string, string> = {};
      let renderer: THREE.WebGLRenderer | null = null;
      try {
        const isSoftwareGl = detectSoftwareWebGL();
        const width = isSoftwareGl ? 440 : 600;
        const height = isSoftwareGl ? 275 : 375;

        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
        renderer.setSize(width, height, false);
        renderer.setPixelRatio(1);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        pmrem.dispose();

        const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30);
        camera.position.set(2.35, 1.05, 2.05);
        camera.lookAt(0.02, 0.48, 0);

        // Balanced 3-point warm/cool studio lighting
        const hemi = new THREE.HemisphereLight(0xdfeaff, 0x3b4861, 1.0);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.2);
        keyLight.position.set(3.8, 5.2, 3.6);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0xcfe0ff, 1.25);
        rimLight.position.set(-3.5, 3.0, -2.8);
        scene.add(rimLight);

        // Ground contact shadow plane
        const shadowTex = createContactShadowTexture();
        const shadowGeo = new THREE.PlaneGeometry(2.35, 1.15);
        const shadowMat = new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        });
        const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.y = 0.002;
        scene.add(shadowPlane);

        const maxAniso = renderer.capabilities.getMaxAnisotropy();

        for (const modelName of modelNames) {
          const spec = TVS_3D_CATALOG[modelName];
          if (!spec) continue;

          const bike = buildTvsBike3D({
            modelName,
            finishId: spec.defaultFinishId,
            isSoftwareGl,
            maxAnisotropy: maxAniso,
          });
          // Slight dynamic hero yaw
          bike.root.rotation.y = -0.14;
          scene.add(bike.root);

          renderer.render(scene, camera);
          results[modelName] = renderer.domElement.toDataURL('image/png');

          scene.remove(bike.root);
          bike.dispose();
        }

        // Clean up temporary offscreen resources completely
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        envTex.dispose();
      } catch {
        // Fallback handled gracefully by caller UI
      } finally {
        if (renderer) {
          renderer.dispose();
          const gl = renderer.getContext();
          gl?.getExtension('WEBGL_lose_context')?.loseContext();
        }
      }

      cachedThumbnails = results;
      resolve(results);
    };

    // Defer slightly so initial React paint is instant
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
        run,
        { timeout: 400 }
      );
    } else {
      setTimeout(run, 50);
    }
  });

  return inflightPromise;
}
