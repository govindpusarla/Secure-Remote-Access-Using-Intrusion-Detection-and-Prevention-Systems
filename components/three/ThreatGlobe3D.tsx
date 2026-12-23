import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Activity, RotateCcw, ShieldAlert, Wifi } from 'lucide-react';
import type { DashboardStats } from '../../types';

interface ThreatGlobe3DProps {
  stats: DashboardStats | null;
  compact?: boolean;
  heightClass?: string;
}

type LayerMode = 'all' | 'threats' | 'sessions';

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function hashIpToCoords(seed: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const lat = ((Math.abs(h) % 116) - 58); // keep away from extreme poles
  const lon = ((Math.abs(h >> 8) % 340) - 170);
  return [lat, lon];
}

export const ThreatGlobe3D: React.FC<ThreatGlobe3DProps> = ({ stats, compact = false, heightClass }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [layer, setLayer] = useState<LayerMode>('all');
  const layerRef = useRef<LayerMode>('all');
  const resetSignalRef = useRef(0);
  const statsRef = useRef<DashboardStats | null>(stats);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    layerRef.current = layer;
  }, [layer]);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  // Build deterministic arc descriptors from live dashboard stats
  const alertCount = stats?.recent_alerts?.length ?? 0;
  const sessionCount = stats?.active_sessions?.length ?? 0;
  const highCount = stats?.alerts_by_severity?.high ?? 0;
  const blockedCount = stats?.totals?.active_blocked_ips ?? 0;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.55, 6.2);

    scene.add(new THREE.AmbientLight(0x88ccff, 0.7));
    const keyLight = new THREE.PointLight(0x00e5ff, 18, 25);
    keyLight.position.set(5, 4, 5);
    scene.add(keyLight);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.x = 0.28;
    scene.add(globeGroup);

    const R = 1.92;

    // Dark glossy inner sphere occlusion core
    const innerSphere = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 48, 48),
      new THREE.MeshBasicMaterial({
        color: 0x050b16,
        transparent: true,
        opacity: 0.92,
      })
    );
    globeGroup.add(innerSphere);

    // Atmospheric Fresnel-like rim halo
    const haloMat = new THREE.ShaderMaterial({
      uniforms: { glowColor: { value: new THREE.Color(0x00e5ff) } },
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
          gl_FragColor = vec4(glowColor, clamp(intensity * 0.9, 0.0, 0.85));
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(R * 1.18, 48, 48), haloMat);
    scene.add(atmosphere);

    // Fibonacci dot-matrix globe surface
    const dotCount = 1250;
    const dotPositions = new Float32Array(dotCount * 3);
    const dotColors = new Float32Array(dotCount * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const cBase = new THREE.Color(0x0ea5e9);
    const cBright = new THREE.Color(0x34d399);
    const cDim = new THREE.Color(0x164e63);

    for (let i = 0; i < dotCount; i++) {
      const y = 1 - (i / (dotCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = golden * i;
      const x = Math.cos(theta) * radiusAtY;
      const z = Math.sin(theta) * radiusAtY;
      dotPositions[i * 3] = x * R;
      dotPositions[i * 3 + 1] = y * R;
      dotPositions[i * 3 + 2] = z * R;

      // Pseudo continent-cluster modulation for a rich organic look
      const wave =
        Math.sin(x * 3.1 + 0.5) * Math.cos(y * 2.8 - 0.3) +
        Math.sin(z * 4.2 + y * 2.1) * 0.55;
      const col = wave > 0.55 ? cBright : wave > 0.05 ? cBase : cDim;
      dotColors[i * 3] = col.r;
      dotColors[i * 3 + 1] = col.g;
      dotColors[i * 3 + 2] = col.b;
    }

    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPositions, 3));
    dotGeo.setAttribute('color', new THREE.BufferAttribute(dotColors, 3));
    const dotPoints = new THREE.Points(
      dotGeo,
      new THREE.PointsMaterial({
        size: 0.042,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    globeGroup.add(dotPoints);

    // Subtle geodesic wireframe shell
    const wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(R * 1.003, 2)),
      new THREE.LineBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.075 })
    );
    globeGroup.add(wire);

    // Tilted orbital defense rings around the globe
    const orbit1 = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.24, 0.009, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending })
    );
    orbit1.rotation.set(Math.PI * 0.42, 0.25, 0);
    globeGroup.add(orbit1);

    const orbit2 = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.34, 0.006, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending })
    );
    orbit2.rotation.set(-Math.PI * 0.33, -0.4, 0);
    globeGroup.add(orbit2);

    // SecureNet Central Gateway beacon (India / central campus gateway)
    const hubPos = latLonToVec3(17.7, 83.3, R * 1.012);
    const hubDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    hubDot.position.copy(hubPos);
    globeGroup.add(hubDot);

    const hubRing = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.145, 32),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hubRing.position.copy(hubPos.clone().multiplyScalar(1.01));
    hubRing.lookAt(hubPos.clone().multiplyScalar(2));
    globeGroup.add(hubRing);

    // Dynamic arcs group
    interface ArcItem {
      group: THREE.Group;
      kind: 'threat' | 'session';
      curve: THREE.QuadraticBezierCurve3;
      packet: THREE.Mesh;
      ring: THREE.Mesh;
      t: number;
      speed: number;
    }

    const arcsGroup = new THREE.Group();
    globeGroup.add(arcsGroup);
    let arcs: ArcItem[] = [];

    const buildArcs = () => {
      // Dispose old arcs
      for (const item of arcs) {
        item.group.traverse((obj) => {
          if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
          const m = (obj as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else if (m) m.dispose();
        });
        arcsGroup.remove(item.group);
      }
      arcs = [];

      const s = statsRef.current;
      type Descriptor = { coords: [number, number]; kind: 'threat' | 'session'; color: number; speed: number };
      const descriptors: Descriptor[] = [];

      if (s?.recent_alerts?.length) {
        s.recent_alerts.slice(0, 8).forEach((al, idx) => {
          const coords = hashIpToCoords(`${al.source_ip}-${al.id}-${idx}`);
          const color = al.severity === 'high' ? 0xf43f5e : al.severity === 'medium' ? 0xf59e0b : 0x38bdf8;
          descriptors.push({ coords, kind: 'threat', color, speed: al.severity === 'high' ? 0.56 : 0.36 });
        });
      }
      // Guarantee rich visual baseline arcs representing monitored edge corridors
      const fallbackThreats: Array<[number, number, number]> = [
        [52.5, 13.4, 0xf43f5e],
        [40.7, -74.0, 0xf43f5e],
        [35.7, 139.7, 0xf59e0b],
        [-23.5, -46.6, 0xf43f5e],
        [55.7, 37.6, 0xf59e0b],
      ];
      while (descriptors.filter((d) => d.kind === 'threat').length < 4) {
        const pick = fallbackThreats[descriptors.length % fallbackThreats.length];
        descriptors.push({ coords: [pick[0], pick[1]], kind: 'threat', color: pick[2], speed: 0.38 });
      }

      if (s?.active_sessions?.length) {
        s.active_sessions.slice(0, 5).forEach((sess, idx) => {
          const coords = hashIpToCoords(`sess-${sess.ip_address}-${sess.id}-${idx}`);
          descriptors.push({ coords, kind: 'session', color: 0x10b981, speed: 0.28 + idx * 0.03 });
        });
      }
      const fallbackSessions: Array<[number, number]> = [
        [28.6, 77.2],
        [12.9, 77.6],
        [51.5, -0.1],
        [1.35, 103.8],
      ];
      while (descriptors.filter((d) => d.kind === 'session').length < 3) {
        const pick = fallbackSessions[descriptors.length % fallbackSessions.length];
        descriptors.push({ coords: pick, kind: 'session', color: 0x10b981, speed: 0.27 });
      }

      descriptors.forEach((desc, idx) => {
        const group = new THREE.Group();
        const start = latLonToVec3(desc.coords[0], desc.coords[1], R * 1.008);
        const end = hubPos.clone();
        const mid = start.clone().add(end).multiplyScalar(0.5);
        const distance = start.distanceTo(end);
        mid.normalize().multiplyScalar(R + Math.min(1.15, distance * 0.36 + 0.25));

        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const pts = curve.getPoints(48);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color: desc.color,
          transparent: true,
          opacity: desc.kind === 'threat' ? 0.62 : 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        group.add(new THREE.Line(lineGeo, lineMat));

        // Source node pin
        const pin = new THREE.Mesh(
          new THREE.SphereGeometry(desc.kind === 'threat' ? 0.044 : 0.036, 10, 10),
          new THREE.MeshBasicMaterial({ color: desc.color })
        );
        pin.position.copy(start);
        group.add(pin);

        // Source pulse ring
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.055, 0.075, 24),
          new THREE.MeshBasicMaterial({
            color: desc.color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ring.position.copy(start.clone().multiplyScalar(1.01));
        ring.lookAt(start.clone().multiplyScalar(2));
        group.add(ring);

        // Traveling data packet
        const packet = new THREE.Mesh(
          new THREE.SphereGeometry(desc.kind === 'threat' ? 0.055 : 0.042, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        group.add(packet);

        arcsGroup.add(group);
        arcs.push({ group, kind: desc.kind, curve, packet, ring, t: (idx * 0.19) % 1, speed: desc.speed });
      });
    };

    buildArcs();
    let lastSig = `${alertCount}-${sessionCount}-${highCount}-${blockedCount}`;

    // Ambient starfield
    const starCount = 220;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 6 + Math.random() * 14;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      starPos[i * 3 + 2] = r * Math.cos(ph);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.045, transparent: true, opacity: 0.48, depthWrite: false })
    );
    scene.add(stars);

    // Drag-to-orbit with smooth inertia
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let velX = 0;
    let velY = 0;
    let lastReset = resetSignalRef.current;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      velY = dx * 0.005;
      velX = dy * 0.004;
      globeGroup.rotation.y += velY;
      globeGroup.rotation.x = Math.max(-0.9, Math.min(0.95, globeGroup.rotation.x + velX));
    };
    const onUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Rebuild arcs if live stats changed significantly
      const cs = statsRef.current;
      const sig = `${cs?.recent_alerts?.length ?? 0}-${cs?.active_sessions?.length ?? 0}-${cs?.alerts_by_severity?.high ?? 0}-${cs?.totals?.active_blocked_ips ?? 0}`;
      if (sig !== lastSig) {
        lastSig = sig;
        buildArcs();
      }

      if (resetSignalRef.current !== lastReset) {
        lastReset = resetSignalRef.current;
        globeGroup.rotation.set(0.28, -2.15, 0);
        velX = 0;
        velY = 0;
      }

      if (!isDragging) {
        globeGroup.rotation.y += dt * 0.12 + velY * 0.92;
        globeGroup.rotation.x = Math.max(-0.9, Math.min(0.95, globeGroup.rotation.x + velX * 0.92));
        velX *= 0.92;
        velY *= 0.92;
      }

      orbit1.rotation.z += dt * 0.22;
      orbit2.rotation.z -= dt * 0.15;
      stars.rotation.y += dt * 0.012;

      const hubPulse = 1 + ((elapsed * 1.1) % 1) * 1.65;
      hubRing.scale.setScalar(hubPulse);
      (hubRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - ((elapsed * 1.1) % 1)) * 0.9;

      const activeLayer = layerRef.current;
      for (const a of arcs) {
        const visible = activeLayer === 'all' || (activeLayer === 'threats' && a.kind === 'threat') || (activeLayer === 'sessions' && a.kind === 'session');
        a.group.visible = visible;
        if (!visible) continue;
        a.t = (a.t + dt * a.speed) % 1;
        a.packet.position.copy(a.curve.getPointAt(a.t));
        const rPulse = 1 + ((elapsed * 0.9 + a.t) % 1) * 1.3;
        a.ring.scale.setScalar(rPulse);
        (a.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - ((elapsed * 0.9 + a.t) % 1)) * 0.72;
      }

      renderer.render(scene, camera);
    };
    // Initial angle facing hub region
    globeGroup.rotation.y = -2.15;
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else if (m) m.dispose();
      });
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, []);

  return (
    <div
      className={`${
        compact
          ? 'relative overflow-hidden rounded-xl bg-[#0d1424] border border-slate-800/80 flex flex-col ' + (heightClass || 'h-[215px]')
          : 'glass-panel hud-corners rounded-2xl relative overflow-hidden flex flex-col ' + (heightClass || 'h-[430px]')
      }`}
    >
      {/* Subtle radial glow behind globe */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(239,68,68,0.12),rgba(13,20,36,0)_62%)]" />
      <div className="pointer-events-none absolute inset-0 cyber-grid opacity-25" />

      {/* Top HUD Bar */}
      {!compact ? (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
              </span>
              <h2 className="font-display text-sm sm:text-base font-semibold text-white tracking-wide">
                3D Global Threat Map
              </h2>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
              Drag to orbit • Real-time IDS vectors &amp; authenticated sessions
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0b1120]/80 border border-slate-700/70 rounded-xl p-1 backdrop-blur">
            {([
              { id: 'all', label: 'All', icon: Activity },
              { id: 'threats', label: 'Threats', icon: ShieldAlert },
              { id: 'sessions', label: 'Sessions', icon: Wifi },
            ] as const).map((item) => {
              const Icon = item.icon;
              const active = layer === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setLayer(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#263349] text-white border border-slate-500/60'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
            <button
              onClick={() => {
                resetSignalRef.current += 1;
              }}
              title="Reset camera angle"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex items-center justify-end px-2.5 pt-2">
          <button
            onClick={() => {
              resetSignalRef.current += 1;
            }}
            title="Reset globe view"
            className="rounded-lg bg-slate-900/70 border border-slate-700/60 p-1 text-slate-400 hover:text-white transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* 3D Canvas */}
      <div className="relative flex-1 min-h-0">
        {webglFailed ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            WebGL unavailable — view tabular telemetry below.
          </div>
        ) : (
          <div ref={containerRef} className="w-full h-full" />
        )}
      </div>

      {/* Bottom Legend HUD */}
      {!compact && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-5 pb-3.5 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-4 text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
              High ({highCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
              Medium ({stats?.alerts_by_severity?.medium ?? 0})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              Sessions ({stats?.totals?.active_sessions ?? 0})
            </span>
          </div>
          <span className="text-slate-300">
            Blocked: <strong className="text-rose-300">{blockedCount}</strong> • Mode:{' '}
            <strong className="uppercase text-emerald-300">{stats?.system?.firewall_mode ?? 'simulation'}</strong>
          </span>
        </div>
      )}
    </div>
  );
};
