import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw } from 'lucide-react';
import { buildKitsunePenguin, MOOD_VISUALS } from '../scene/kitsunePenguin';
import type { KitsuneAnimation, MoodState } from '../types';

interface KitsuneScene3DProps {
  mood: MoodState;
  activeAnim: KitsuneAnimation;
  onChangeAnim: (anim: KitsuneAnimation) => void;
  bgColor: string;
}

const ANIM_OPTIONS: Array<{ id: KitsuneAnimation; label: string }> = [
  { id: 'idle', label: 'Riposo' },
  { id: 'wave', label: 'Saluto' },
  { id: 'dance', label: 'Danza' },
  { id: 'spin', label: 'Piroetta' },
];

const DEFAULT_CAM_POS = new THREE.Vector3(0.45, 2.05, 5.15);
const DEFAULT_TARGET = new THREE.Vector3(0, 1.38, -0.08);

export const KitsuneScene3D: React.FC<KitsuneScene3DProps> = ({
  mood,
  activeAnim,
  onChangeAnim,
  bgColor,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef<MoodState>(mood);
  const animRef = useRef<KitsuneAnimation>(activeAnim);
  const bgColorRef = useRef<string>(bgColor);
  const burstRef = useRef<number>(0);
  const resetCamRef = useRef<(() => void) | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    animRef.current = activeAnim;
  }, [activeAnim]);

  useEffect(() => {
    bgColorRef.current = bgColor;
  }, [bgColor]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    // Detect software WebGL strictly from renderer string
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: true,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 640, mount.clientHeight || 480);

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Scene & Studio Environment
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(bgColorRef.current || '#181c24', 0.045);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Camera & OrbitControls
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.copy(DEFAULT_CAM_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 8.5;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.update();

    let camResetting = false;
    controls.addEventListener('start', () => {
      camResetting = false;
    });
    resetCamRef.current = () => {
      camResetting = true;
    };

    // 3-Point Warm / Cool Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xdceaff, 0x262936, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    keyLight.position.set(3.8, 5.6, 4.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    const d = 2.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9bc4f2, 0.8);
    fillLight.position.set(-4.2, 2.5, 2.2);
    scene.add(fillLight);

    // Crisp rim backlight to carve out all 9 fanned kitsune tails
    const rimLight = new THREE.DirectionalLight(0xc2ebff, 1.55);
    rimLight.position.set(-0.6, 4.0, -4.8);
    scene.add(rimLight);

    // Build procedural Kitsune-Penguin 3D rig
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rig = buildKitsunePenguin(maxAniso);
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize observer so stage stays crisp on tablet rotation / window resize
    const handleResize = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    // Pointer click-to-bounce interaction (distinguished from drag)
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist < 6) {
        burstRef.current = 1.0;
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Animation loop (paced properly with afterDraw on software WebGL)
    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();
    const fogColor = new THREE.Color();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Update fog color smoothly with active theme
      if (scene.fog instanceof THREE.FogExp2 && bgColorRef.current) {
        fogColor.set(bgColorRef.current);
        scene.fog.color.lerp(fogColor, Math.min(1, delta * 6));
      }

      // Decay interactive tap burst
      if (burstRef.current > 0) {
        burstRef.current = Math.max(0, burstRef.current - delta * 2.4);
      }

      // Smooth damped camera reset
      if (camResetting) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, DEFAULT_CAM_POS.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, DEFAULT_CAM_POS.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, DEFAULT_CAM_POS.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, DEFAULT_TARGET.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, DEFAULT_TARGET.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, DEFAULT_TARGET.z, 7, delta);
        if (camera.position.distanceTo(DEFAULT_CAM_POS) < 0.02) {
          camResetting = false;
        }
      }

      controls.update();
      rig.update(delta, elapsed, animRef.current, moodRef.current, burstRef.current);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      rig.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const moodHex = `#${MOOD_VISUALS[mood].hex.toString(16).padStart(6, '0')}`;

  return (
    <div
      className="relative flex min-h-[460px] flex-1 flex-col overflow-hidden rounded-2xl border lg:min-h-[580px]"
      style={{
        background: `radial-gradient(circle at 50% 38%, color-mix(in srgb, ${moodHex} 14%, var(--db-surface)) 0%, var(--db-bg) 78%)`,
        borderColor: 'var(--db-border)',
      }}
    >
      {/* Minimal top-left studio label (zero clutter) */}
      <div className="pointer-events-none absolute left-5 top-5 z-10 flex flex-col gap-0.5">
        <span
          className="text-sm font-semibold tracking-tight"
          style={{ color: 'var(--db-text)' }}
        >
          Kitsune Pinguino 3D
        </span>
        <span className="text-xs" style={{ color: 'var(--db-muted)' }}>
          Nove code · Stato {MOOD_VISUALS[mood].label} · Trascina per ruotare
        </span>
      </div>

      {/* Camera reset button (top-right, clean icon) */}
      <button
        type="button"
        onClick={() => resetCamRef.current?.()}
        aria-label="Ripristina inquadratura"
        className="absolute right-4 top-4 z-10 inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition-colors cursor-pointer"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--db-surface) 88%, transparent)',
          borderColor: 'var(--db-border)',
          color: 'var(--db-text)',
        }}
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
      </button>

      {/* Isolated 3D WebGL viewport */}
      <div ref={containerRef} className="h-full w-full flex-1 cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-6 text-center text-sm"
          style={{ backgroundColor: 'var(--db-bg)', color: 'var(--db-muted)' }}
        >
          WebGL non disponibile su questo browser. Puoi comunque caricare immagini o GIF
          personalizzate da Tablet Setup.
        </div>
      )}

      {/* Sleek single-row bottom animation dock (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
        <div
          className="pointer-events-auto flex items-center gap-1 rounded-xl border p-1"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--db-bg) 92%, transparent)',
            borderColor: 'var(--db-border)',
          }}
          role="tablist"
          aria-label="Animazioni 3D mascotte"
        >
          {ANIM_OPTIONS.map((opt) => {
            const active = activeAnim === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeAnim(opt.id)}
                className="min-h-[38px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer sm:px-4"
                style={{
                  backgroundColor: active ? 'var(--db-accent)' : 'transparent',
                  color: active ? 'var(--db-accent-fg)' : 'var(--db-muted)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
