import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCw, Pause, Play, Sparkles, Camera, ZoomIn, ZoomOut } from 'lucide-react';

const HERO_CAMERA_PRESETS = {
  isometric: { label: '3/4 Hero', pos: [17.0, 10.6, 22.8], target: [0, 5.2, 0] },
  facade: { label: 'Facade', pos: [0.4, 6.5, 25.2], target: [0, 5.5, 0] },
  aerial: { label: 'Aerial', pos: [16.5, 19.5, 17.5], target: [0, 4.8, 0] },
};

function createSunsetSkyDome() {
  const geo = new THREE.SphereGeometry(85, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x60a5fa) },
      midColor: { value: new THREE.Color(0xdbeafe) },
      horizonColor: { value: new THREE.Color(0xfed7aa) },
      bottomColor: { value: new THREE.Color(0xcbd5e1) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = horizonColor;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.28, h);
          float t2 = smoothstep(0.28, 0.85, h);
          col = mix(horizonColor, midColor, t1);
          col = mix(col, topColor, t2);
        } else {
          col = mix(horizonColor, bottomColor, smoothstep(0.0, -0.25, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

export function Building3DViewer({
  modelUrl = '/models/pg-hero-building.glb?v=2',
  heightClass = 'h-72 sm:h-[360px]',
  totalRooms = 0,
}) {
  const containerRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const transitionRef = useRef({ active: false, pos: null, target: null });

  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraPreset, setCameraPreset] = useState('isometric');
  const [loadingModel, setLoadingModel] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const applyZoom = (factor) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const nextDist = Math.min(ctrl.maxDistance, Math.max(ctrl.minDistance, offset.length() * factor));
    offset.setLength(nextDist);
    cam.position.copy(ctrl.target.clone().add(offset));
    ctrl.update();
  };

  const applyCameraPreset = (presetKey) => {
    setCameraPreset(presetKey);
    const preset = HERO_CAMERA_PRESETS[presetKey];
    if (!preset) return;
    transitionRef.current = {
      active: true,
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    let scene;
    let camera;
    let controls;
    let pmrem;
    let envRT;
    let frameId;
    let resizeObserver;
    let cancelled = false;

    try {
      const width = container.clientWidth || 640;
      const height = container.clientHeight || 380;

      scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0xdbeafe, 45, 95);

      camera = new THREE.PerspectiveCamera(38, width / height, 0.25, 160);
      camera.position.set(...HERO_CAMERA_PRESETS.isometric.pos);
      cameraRef.current = camera;

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Realistic PBR environment reflections for glass railings, windows, and steel
      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.65;

      // Golden-hour sunset sky dome
      const skyDome = createSunsetSkyDome();
      scene.add(skyDome);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(...HERO_CAMERA_PRESETS.isometric.target);
      controls.minDistance = 12;
      controls.maxDistance = 42;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.minPolarAngle = 0.18;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 0.6;
      controlsRef.current = controls;

      // Golden-hour architectural lighting
      const hemi = new THREE.HemisphereLight(0xf0f7ff, 0x64748b, 0.85);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xffedd5, 2.35);
      sunLight.position.set(18, 22, 16);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 65;
      sunLight.shadow.camera.left = -16;
      sunLight.shadow.camera.right = 16;
      sunLight.shadow.camera.top = 18;
      sunLight.shadow.camera.bottom = -12;
      scene.add(sunLight);

      const skyFill = new THREE.DirectionalLight(0x93c5fd, 0.75);
      skyFill.position.set(-16, 12, -12);
      scene.add(skyFill);

      // Architectural ground plaza surround
      const groundGeo = new THREE.CircleGeometry(46, 64);
      const groundMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.92,
        metalness: 0.04,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.45;
      ground.receiveShadow = true;
      scene.add(ground);

      const loader = new GLTFLoader();
      setLoadingModel(true);
      setLoadError(false);

      loader.load(
        modelUrl,
        (gltf) => {
          if (cancelled) return;
          const root = gltf.scene;

          root.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                mats.forEach((m) => {
                  if (m.transparent && m.opacity < 0.8) {
                    child.castShadow = false;
                    m.depthWrite = false;
                  }
                });
              }
            }
          });

          const box = new THREE.Box3().setFromObject(root);
          const center = box.getCenter(new THREE.Vector3());
          root.position.x -= center.x;
          root.position.z -= center.z;
          root.position.y -= box.min.y + 0.44;

          scene.add(root);
          setLoadingModel(false);
        },
        undefined,
        () => {
          if (!cancelled) {
            setLoadingModel(false);
            setLoadError(true);
          }
        }
      );

      const animate = () => {
        frameId = requestAnimationFrame(animate);

        if (transitionRef.current.active) {
          camera.position.lerp(transitionRef.current.pos, 0.09);
          controls.target.lerp(transitionRef.current.target, 0.09);
          if (
            camera.position.distanceTo(transitionRef.current.pos) < 0.08 &&
            controls.target.distanceTo(transitionRef.current.target) < 0.08
          ) {
            transitionRef.current.active = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(120, entry.contentRect.width);
          const h = Math.max(120, entry.contentRect.height);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObserver.observe(container);
    } catch (_err) {
      setLoadError(true);
      setLoadingModel(false);
    }

    return () => {
      cancelled = true;
      if (frameId) cancelAnimationFrame(frameId);
      if (resizeObserver) resizeObserver.disconnect();
      if (controls) controls.dispose();
      if (envRT) envRT.dispose();
      if (pmrem) pmrem.dispose();
      if (scene) {
        scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }
      if (renderer) renderer.dispose();
    };
  }, [modelUrl]);

  if (loadError) {
    return (
      <div className={`relative w-full overflow-hidden rounded-2xl bg-blue-50 ${heightClass}`}>
        <img
          src="/rooms/room-1.svg"
          alt="PG Residence 3D fallback"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50 via-white to-orange-50/40 shadow-inner ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {loadingModel && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-blue-50/80 backdrop-blur-sm">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-orange-500" />
          <p className="mt-2.5 text-xs font-extrabold text-[#0f294a]">
            Loading Blender 3D Model...
          </p>
        </div>
      )}

      {/* Top Left Blender ArchViz HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-xl border border-orange-400/60 bg-[#0f294a]/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
          <Sparkles className="h-3 w-3 text-orange-400" />
          BLENDER 3D
        </span>
        <span className="rounded-xl border border-blue-200 bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-[#0f294a] shadow-sm backdrop-blur-sm">
          PG Residence • {totalRooms} Live Rooms
        </span>
      </div>

      {/* Top Right Camera Presets */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-xl border border-blue-200/80 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
        <Camera className="ml-1.5 h-3.5 w-3.5 text-[#0f294a]" />
        {Object.entries(HERO_CAMERA_PRESETS).map(([key, preset]) => (
          <button
            key={key}
            type="button"
            onClick={() => applyCameraPreset(key)}
            className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold transition ${
              cameraPreset === key
                ? 'bg-[#0f294a] text-white shadow-sm'
                : 'text-slate-600 hover:bg-blue-50 hover:text-[#0f294a]'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Bottom Controls */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
        <span className="pointer-events-none rounded-lg bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slate-700 backdrop-blur-sm">
          Drag to orbit 360° • Scroll or +/- to zoom
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="btn-3d-slate inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold"
          >
            {autoRotate ? (
              <Pause className="h-3 w-3 text-[#0f294a]" />
            ) : (
              <Play className="h-3 w-3 text-[#0f294a]" />
            )}
            {autoRotate ? 'Pause' : 'Rotate'}
          </button>
          <button
            type="button"
            onClick={() => applyZoom(0.84)}
            className="btn-3d-slate inline-flex items-center justify-center rounded-xl px-2 py-1 text-[11px] font-bold"
            aria-label="Zoom in 3D view"
          >
            <ZoomIn className="h-3.5 w-3.5 text-[#0f294a]" />
          </button>
          <button
            type="button"
            onClick={() => applyZoom(1.18)}
            className="btn-3d-slate inline-flex items-center justify-center rounded-xl px-2 py-1 text-[11px] font-bold"
            aria-label="Zoom out 3D view"
          >
            <ZoomOut className="h-3.5 w-3.5 text-[#0f294a]" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoRotate(true);
              applyCameraPreset('isometric');
            }}
            className="btn-3d-slate inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold"
          >
            <RotateCw className="h-3 w-3 text-[#0f294a]" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
