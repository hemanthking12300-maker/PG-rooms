import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCw, Pause, Play, Sparkles, Camera, CheckCircle2, ZoomIn, ZoomOut } from 'lucide-react';

const CAMERA_PRESETS = {
  isometric: { label: 'Isometric', pos: [5.5, 4.4, 5.9], target: [0, 0.65, 0] },
  interior: { label: 'Interior', pos: [2.1, 2.15, 3.8], target: [0, 0.75, -0.45] },
  floorplan: { label: 'Floorplan', pos: [0, 7.8, 0.01], target: [0, 0, 0] },
};

function getCapacityFromSharing(sharingType, fallbackCapacity) {
  const parsed = parseInt(sharingType, 10);
  if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 5) return parsed;
  return Math.min(5, Math.max(1, Number(fallbackCapacity) || 4));
}

export function Room3DViewer({
  sharingType = '4-Sharing',
  roomCapacity = 4,
  occupiedCount = 0,
  roomNumber = '',
  heightClass = 'h-72 sm:h-80 lg:h-96',
  fallbackImage = '/rooms/room-1.svg',
  bookingAnimationTick = 0,
}) {
  const containerRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const transitionRef = useRef({ active: false, pos: null, target: null });
  const bookingPulseRef = useRef({ active: false, startTime: 0 });
  const nextBedWorldRef = useRef(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraPreset, setCameraPreset] = useState('isometric');
  const [loadingModel, setLoadingModel] = useState(true);
  const [webglError, setWebglError] = useState(false);

  const capacity = getCapacityFromSharing(sharingType, roomCapacity);
  const occupied = Math.min(capacity, Math.max(0, Number(occupiedCount) || 0));

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (bookingAnimationTick > 0) {
      bookingPulseRef.current = { active: true, startTime: performance.now() };
      const targetPos = nextBedWorldRef.current || new THREE.Vector3(0, 0.5, 0);
      transitionRef.current = {
        active: true,
        pos: new THREE.Vector3(targetPos.x * 0.5 + 3.8, 3.0, targetPos.z * 0.5 + 4.2),
        target: new THREE.Vector3(targetPos.x * 0.5, 0.55, targetPos.z * 0.5),
      };
      setAutoRotate(false);
    }
  }, [bookingAnimationTick, capacity, occupied]);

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
    const preset = CAMERA_PRESETS[presetKey];
    if (!preset) return;
    transitionRef.current = {
      active: true,
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
    if (presetKey === 'floorplan') {
      setAutoRotate(false);
    }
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

    const beacons = [];
    let nextFreeHalo = null;
    let bookingWave = null;

    try {
      const width = container.clientWidth || 520;
      const height = container.clientHeight || 340;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0xeef4ff);

      camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      camera.position.set(...CAMERA_PRESETS.isometric.pos);
      cameraRef.current = camera;

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Studio PBR Environment Reflections
      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.62;

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(...CAMERA_PRESETS.isometric.target);
      controls.minDistance = 3.2;
      controls.maxDistance = 12.5;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.minPolarAngle = 0.12;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 0.7;
      controlsRef.current = controls;

      // Architectural Studio Lighting
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.88);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xfff7ed, 2.05);
      sunLight.position.set(5.5, 8.5, 5.2);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.camera.near = 0.5;
      sunLight.shadow.camera.far = 25;
      sunLight.shadow.camera.left = -5;
      sunLight.shadow.camera.right = 5;
      sunLight.shadow.camera.top = 5;
      sunLight.shadow.camera.bottom = -5;
      scene.add(sunLight);

      const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.68);
      fillLight.position.set(-5.5, 4.5, -3.5);
      scene.add(fillLight);

      const warmLampLight = new THREE.PointLight(0xfdba74, 0.85, 6.5);
      warmLampLight.position.set(0.5, 1.35, 1.1);
      scene.add(warmLampLight);

      // Clean Shadow Catcher Floor Disc
      const groundMesh = new THREE.Mesh(
        new THREE.CircleGeometry(7.2, 48),
        new THREE.ShadowMaterial({ opacity: 0.14 })
      );
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.y = -0.26;
      groundMesh.receiveShadow = true;
      scene.add(groundMesh);

      // Load Blender-Built Room Model
      const loader = new GLTFLoader();
      setLoadingModel(true);
      setWebglError(false);

      const modelPath = `/models/pg-room-${capacity}.glb?v=1`;
      loader.load(
        modelPath,
        (gltf) => {
          if (cancelled) return;
          const root = gltf.scene;

          const bedBlankets = {};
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
              const match = /^Bed_Blanket_(\d+)/.exec(child.name);
              if (match) {
                bedBlankets[Number(match[1])] = child;
              }
            }
          });

          // Seat model cleanly centered at origin
          const box = new THREE.Box3().setFromObject(root);
          const center = box.getCenter(new THREE.Vector3());
          root.position.x -= center.x;
          root.position.z -= center.z;
          root.position.y -= box.min.y + 0.25;
          scene.add(root);
          root.updateMatrixWorld(true);

          // Apply live occupancy status & indicators to every Blender bed slot
          for (let slotNum = 1; slotNum <= capacity; slotNum += 1) {
            const blanketMesh = bedBlankets[slotNum];
            if (!blanketMesh) continue;

            const idx = slotNum - 1;
            const isOccupied = idx < occupied;
            const isNextFree = !isOccupied && idx === occupied;

            const nextMat = blanketMesh.material.clone();
            nextMat.color.setHex(
              isOccupied ? 0x334155 : isNextFree ? 0xea580c : 0x1d4ed8
            );
            blanketMesh.material = nextMat;

            const bedBox = new THREE.Box3().setFromObject(blanketMesh);
            const bedCenter = bedBox.getCenter(new THREE.Vector3());

            // Floating Occupancy Status Pin
            const beacon = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.075, 0),
              new THREE.MeshStandardMaterial({
                color: isOccupied ? 0xf43f5e : 0x10b981,
                emissive: isOccupied ? 0xe11d48 : 0x10b981,
                emissiveIntensity: isOccupied ? 0.65 : 0.95,
                roughness: 0.2,
              })
            );
            beacon.position.set(bedCenter.x, bedBox.max.y + 0.34, bedCenter.z);
            scene.add(beacon);
            beacons.push({ mesh: beacon, baseY: beacon.position.y, phase: idx * 1.15 });

            // Highlight Next Free Bed with Emerald Halo Ring + Booking Pulse Wave
            if (isNextFree) {
              nextBedWorldRef.current = bedCenter.clone();
              const halo = new THREE.Mesh(
                new THREE.RingGeometry(0.55, 0.66, 36),
                new THREE.MeshBasicMaterial({
                  color: 0x10b981,
                  side: THREE.DoubleSide,
                  transparent: true,
                  opacity: 0.85,
                })
              );
              halo.rotation.x = -Math.PI / 2;
              halo.position.set(bedCenter.x, 0.14, bedCenter.z);
              scene.add(halo);
              nextFreeHalo = halo;

              const wave = new THREE.Mesh(
                new THREE.RingGeometry(0.45, 0.56, 36),
                new THREE.MeshBasicMaterial({
                  color: 0xf97316,
                  side: THREE.DoubleSide,
                  transparent: true,
                  opacity: 0,
                })
              );
              wave.rotation.x = -Math.PI / 2;
              wave.position.set(bedCenter.x, 0.15, bedCenter.z);
              scene.add(wave);
              bookingWave = wave;
            }
          }

          setLoadingModel(false);
        },
        undefined,
        () => {
          if (!cancelled) {
            setLoadingModel(false);
            setWebglError(true);
          }
        }
      );

      const startTimeMs = performance.now();
      const animate = () => {
        frameId = requestAnimationFrame(animate);
        const t = (performance.now() - startTimeMs) / 1000;

        if (transitionRef.current.active) {
          camera.position.lerp(transitionRef.current.pos, 0.09);
          controls.target.lerp(transitionRef.current.target, 0.09);
          if (
            camera.position.distanceTo(transitionRef.current.pos) < 0.05 &&
            controls.target.distanceTo(transitionRef.current.target) < 0.05
          ) {
            transitionRef.current.active = false;
          }
        }

        for (const b of beacons) {
          b.mesh.position.y = b.baseY + Math.sin(t * 2.2 + b.phase) * 0.055;
          b.mesh.rotation.y = t * 1.4 + b.phase;
        }

        if (nextFreeHalo) {
          const s = 1 + Math.sin(t * 3.0) * 0.06;
          nextFreeHalo.scale.set(s, s, 1);
          nextFreeHalo.material.opacity = 0.55 + Math.sin(t * 3.0) * 0.25;
        }

        if (bookingWave && bookingPulseRef.current.active) {
          const elapsed = (performance.now() - bookingPulseRef.current.startTime) / 1000;
          if (elapsed < 2.4) {
            const p = (elapsed % 1.2) / 1.2;
            const scale = 1 + p * 2.4;
            bookingWave.scale.set(scale, scale, 1);
            bookingWave.material.opacity = (1 - p) * 0.85;
          } else {
            bookingWave.material.opacity = 0;
            bookingPulseRef.current.active = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(100, entry.contentRect.width);
          const h = Math.max(100, entry.contentRect.height);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObserver.observe(container);
    } catch (_err) {
      setWebglError(true);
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
  }, [capacity, occupied]);

  if (webglError) {
    return (
      <div className={`relative w-full overflow-hidden rounded-2xl bg-blue-50 ${heightClass}`}>
        <img
          src={fallbackImage}
          alt={`${sharingType} 3D architectural view`}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/90 via-white to-slate-100 shadow-inner ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {loadingModel && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-blue-50/80 backdrop-blur-sm">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-orange-500" />
          <p className="mt-2 text-xs font-extrabold text-[#0f294a]">
            Loading Blender {sharingType} Model...
          </p>
        </div>
      )}

      {/* Top Left Blender ArchViz HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-xl border border-orange-400/50 bg-[#0f294a]/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
          <Sparkles className="h-3 w-3 text-orange-400" />
          BLENDER 3D
        </span>
        <span className="rounded-xl border border-blue-200 bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-[#0f294a] shadow-sm backdrop-blur-sm">
          {roomNumber ? `Room ${roomNumber} • ` : ''}
          {sharingType} ({occupied}/{capacity})
        </span>
        {bookingAnimationTick > 0 && (
          <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow animate-fade-in">
            <CheckCircle2 className="h-3 w-3" />
            Bed Highlighted
          </span>
        )}
      </div>

      {/* Top Right Camera Presets */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-xl border border-blue-200/80 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
        <Camera className="ml-1.5 h-3.5 w-3.5 text-[#0f294a]" />
        {Object.entries(CAMERA_PRESETS).map(([key, preset]) => (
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
          Drag to orbit 360° • Orange Bed / Emerald Ring = Next Free Bed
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
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5 text-[#0f294a]" />
          </button>
          <button
            type="button"
            onClick={() => applyZoom(1.18)}
            className="btn-3d-slate inline-flex items-center justify-center rounded-xl px-2 py-1 text-[11px] font-bold"
            aria-label="Zoom out 3D view"
            title="Zoom out"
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
