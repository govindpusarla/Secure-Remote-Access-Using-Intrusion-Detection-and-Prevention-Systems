import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface AuthScene3DProps {
  variant?: 'login' | 'register';
  className?: string;
}

export const AuthScene3D: React.FC<AuthScene3DProps> = ({ variant = 'login', className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04070d, 0.048);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.6, 8.8);

    const primaryHex = variant === 'login' ? 0x00e5ff : 0x10b981;
    const secondaryHex = variant === 'login' ? 0x10b981 : 0x00e5ff;

    // Ambient + directional lights
    const ambient = new THREE.AmbientLight(0x88ccff, 0.65);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(primaryHex, 28, 30);
    keyLight.position.set(3.5, 4, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(secondaryHex, 22, 26);
    rimLight.position.set(-4.5, -2.5, 3);
    scene.add(rimLight);

    const threatLight = new THREE.PointLight(0xf43f5e, 14, 20);
    threatLight.position.set(-3, 2.5, -3);
    scene.add(threatLight);

    // Master hero assembly
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    // Outer geodesic shield lattice
    const outerGeo = new THREE.IcosahedronGeometry(2.05, 1);
    const outerWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(outerGeo),
      new THREE.LineBasicMaterial({ color: primaryHex, transparent: true, opacity: 0.42 })
    );
    coreGroup.add(outerWire);

    // Outer glowing vertex nodes
    const outerVertices = new THREE.Points(
      outerGeo,
      new THREE.PointsMaterial({ color: primaryHex, size: 0.095, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    coreGroup.add(outerVertices);

    // Inner faceted translucent shield core
    const innerGeo = new THREE.IcosahedronGeometry(1.38, 1);
    const innerMesh = new THREE.Mesh(
      innerGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0x071a2d,
        emissive: primaryHex,
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.56,
        roughness: 0.22,
        metalness: 0.72,
        flatShading: true,
      })
    );
    coreGroup.add(innerMesh);

    const innerWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(innerGeo),
      new THREE.LineBasicMaterial({ color: secondaryHex, transparent: true, opacity: 0.58 })
    );
    coreGroup.add(innerWire);

    // Central pulsing crystal kernel
    const kernelGeo = new THREE.OctahedronGeometry(0.58, 0);
    const kernelMesh = new THREE.Mesh(
      kernelGeo,
      new THREE.MeshBasicMaterial({ color: primaryHex, transparent: true, opacity: 0.85, wireframe: false })
    );
    coreGroup.add(kernelMesh);

    const kernelHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 24, 24),
      new THREE.MeshBasicMaterial({
        color: primaryHex,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coreGroup.add(kernelHalo);

    // Tilted counter-rotating defense gyroscope rings
    const ringGroup = new THREE.Group();
    coreGroup.add(ringGroup);

    const makeOrbitalRing = (radius: number, tube: number, color: number, opacity: number, rx: number, ry: number) => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(radius, tube, 12, 128),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      group.add(mesh);

      // Add orbiting node beads
      const beadCount = 3;
      for (let i = 0; i < beadCount; i++) {
        const angle = (i / beadCount) * Math.PI * 2;
        const bead = new THREE.Mesh(
          new THREE.SphereGeometry(0.065, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        bead.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
        group.add(bead);
      }

      group.rotation.set(rx, ry, 0);
      return group;
    };

    const ring1 = makeOrbitalRing(2.62, 0.014, primaryHex, 0.72, Math.PI * 0.42, 0.15);
    const ring2 = makeOrbitalRing(3.05, 0.011, secondaryHex, 0.52, -Math.PI * 0.34, Math.PI * 0.28);
    const ring3 = makeOrbitalRing(3.48, 0.008, 0x38bdf8, 0.28, Math.PI * 0.15, -Math.PI * 0.45);
    ringGroup.add(ring1, ring2, ring3);

    // Impact deflection shockwave rings
    interface PulseRing {
      mesh: THREE.Mesh;
      age: number;
      maxAge: number;
    }
    const pulses: PulseRing[] = [];
    const spawnPulse = (pos: THREE.Vector3, color: number) => {
      const geo = new THREE.RingGeometry(0.08, 0.14, 32);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.lookAt(pos.clone().multiplyScalar(2));
      coreGroup.add(mesh);
      pulses.push({ mesh, age: 0, maxAge: 1.15 });
    };

    // Animated incoming threat probe beams intercepted by the shield
    interface Probe {
      mesh: THREE.Mesh;
      trail: THREE.Line;
      start: THREE.Vector3;
      impact: THREE.Vector3;
      progress: number;
      speed: number;
      delay: number;
    }
    const probes: Probe[] = [];
    const shieldRadius = 2.08;

    const resetProbe = (p: Probe) => {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi)
      );
      p.impact.copy(dir).multiplyScalar(shieldRadius);
      p.start.copy(dir).multiplyScalar(5.8 + Math.random() * 1.4);
      p.progress = 0;
      p.speed = 0.42 + Math.random() * 0.35;
      p.delay = Math.random() * 1.6;
    };

    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const trail = new THREE.Line(
        trailGeo,
        new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
      );
      const probe: Probe = {
        mesh,
        trail,
        start: new THREE.Vector3(),
        impact: new THREE.Vector3(),
        progress: 0,
        speed: 0.5,
        delay: i * 0.75,
      };
      resetProbe(probe);
      probe.delay = i * 0.8;
      coreGroup.add(mesh, trail);
      probes.push(probe);
    }

    // Floating network constellation particles
    const particleCount = 160;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const c1 = new THREE.Color(primaryHex);
    const c2 = new THREE.Color(secondaryHex);
    const cThreat = new THREE.Color(0xf43f5e);

    for (let i = 0; i < particleCount; i++) {
      const r = 4.2 + Math.random() * 7.5;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos(2 * Math.random() - 1);
      pPositions[i * 3] = r * Math.sin(p) * Math.cos(t);
      pPositions[i * 3 + 1] = r * Math.sin(p) * Math.sin(t) * 0.75;
      pPositions[i * 3 + 2] = r * Math.cos(p) - 2;
      const pick = Math.random();
      const col = pick < 0.08 ? cThreat : pick < 0.55 ? c1 : c2;
      pColors[i * 3] = col.r;
      pColors[i * 3 + 1] = col.g;
      pColors[i * 3 + 2] = col.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        size: 0.06,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(particles);

    // Subtle deep cyber horizon grid
    const grid = new THREE.GridHelper(34, 34, primaryHex, 0x0f2a44);
    grid.position.y = -3.8;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m, idx) => {
      m.transparent = true;
      m.opacity = idx === 0 ? 0.22 : 0.14;
    });
    scene.add(grid);

    // Smooth mouse parallax
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      mouse.tx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      mouse.ty = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      mouse.x += (mouse.tx - mouse.x) * 0.045;
      mouse.y += (mouse.ty - mouse.y) * 0.045;

      // Floating hero motion
      coreGroup.position.y = Math.sin(elapsed * 0.7) * 0.18;
      coreGroup.rotation.y = elapsed * 0.14 + mouse.x * 0.35;
      coreGroup.rotation.x = Math.sin(elapsed * 0.32) * 0.08 + mouse.y * 0.22;

      outerWire.rotation.y -= dt * 0.08;
      outerVertices.rotation.y -= dt * 0.08;
      innerMesh.rotation.y += dt * 0.22;
      innerMesh.rotation.x += dt * 0.11;
      innerWire.rotation.copy(innerMesh.rotation);

      kernelMesh.rotation.y -= dt * 0.7;
      kernelMesh.rotation.z += dt * 0.45;
      const pulseScale = 1 + Math.sin(elapsed * 2.6) * 0.1;
      kernelHalo.scale.setScalar(pulseScale);
      kernelMesh.scale.setScalar(0.95 + Math.sin(elapsed * 3.1) * 0.08);

      ring1.rotation.z += dt * 0.36;
      ring2.rotation.z -= dt * 0.28;
      ring2.rotation.x += dt * 0.06;
      ring3.rotation.z += dt * 0.16;

      particles.rotation.y += dt * 0.025;
      particles.rotation.x = mouse.y * 0.08;

      grid.position.z = (elapsed * 0.55) % 1;

      // Update incoming threat probes
      for (const p of probes) {
        if (p.delay > 0) {
          p.delay -= dt;
          p.mesh.visible = false;
          p.trail.visible = false;
          continue;
        }
        p.mesh.visible = true;
        p.trail.visible = true;
        p.progress += dt * p.speed;
        const headPos = new THREE.Vector3().lerpVectors(p.start, p.impact, Math.min(p.progress, 1));
        const tailT = Math.max(0, p.progress - 0.18);
        const tailPos = new THREE.Vector3().lerpVectors(p.start, p.impact, tailT);
        p.mesh.position.copy(headPos);
        const posAttr = p.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, tailPos.x, tailPos.y, tailPos.z);
        posAttr.setXYZ(1, headPos.x, headPos.y, headPos.z);
        posAttr.needsUpdate = true;

        if (p.progress >= 1) {
          spawnPulse(p.impact.clone(), primaryHex);
          resetProbe(p);
        }
      }

      // Expand & fade shield deflection pulses
      for (let i = pulses.length - 1; i >= 0; i--) {
        const pulse = pulses[i];
        pulse.age += dt;
        const t = pulse.age / pulse.maxAge;
        if (t >= 1) {
          coreGroup.remove(pulse.mesh);
          pulse.mesh.geometry.dispose();
          (pulse.mesh.material as THREE.Material).dispose();
          pulses.splice(i, 1);
        } else {
          const s = 1 + t * 5.2;
          pulse.mesh.scale.setScalar(s);
          (pulse.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        }
      }

      camera.position.x = mouse.x * 0.55;
      camera.position.y = 0.6 - mouse.y * 0.4;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  if (webglFailed) {
    return (
      <div className={`relative overflow-hidden ${className}`}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,229,255,0.22),transparent_65%)]" />
        <div className="absolute inset-0 cyber-grid opacity-50" />
      </div>
    );
  }

  return <div ref={containerRef} className={`w-full h-full ${className}`} aria-hidden="true" />;
};
