import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export const SecureTunnel3D: React.FC<{ className?: string }> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const w = container.clientWidth || 600;
    const h = container.clientHeight || 220;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04070d, 0.085);
    const camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 80);
    camera.position.set(0, 0, 6);

    const rings: THREE.LineLoop[] = [];
    const ringCount = 16;
    for (let i = 0; i < ringCount; i++) {
      const geo = new THREE.CircleGeometry(2.6, 6);
      const pos = geo.attributes.position;
      const pts: THREE.Vector3[] = [];
      for (let v = 1; v < pos.count; v++) {
        pts.push(new THREE.Vector3(pos.getX(v), pos.getY(v), 0));
      }
      geo.dispose();
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? 0x00e5ff : 0x10b981,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
      });
      const loop = new THREE.LineLoop(lineGeo, mat);
      loop.position.z = -i * 2.2;
      loop.rotation.z = i * 0.12;
      scene.add(loop);
      rings.push(loop);
    }

    // Encrypted packet stream
    const count = 140;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 1.9;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = Math.sin(a) * r;
      positions[i * 3 + 2] = -Math.random() * 34;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const packets = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.08,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(packets);

    const mouse = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 0.8;
      mouse.y = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 0.5;
    };
    container.addEventListener('pointermove', onMove, { passive: true });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = container.clientWidth || 1;
      const nh = container.clientHeight || 1;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);

      rings.forEach((r) => {
        r.position.z += dt * 4.5;
        r.rotation.z += dt * 0.14;
        if (r.position.z > 5.5) r.position.z -= ringCount * 2.2;
        const fade = Math.max(0.08, Math.min(0.62, 1 - Math.abs(r.position.z + 10) / 18));
        (r.material as THREE.LineBasicMaterial).opacity = fade;
      });

      const arr = pGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < count; i++) {
        arr[i * 3 + 2] += dt * 11;
        if (arr[i * 3 + 2] > 6) arr[i * 3 + 2] = -34;
      }
      pGeo.attributes.position.needsUpdate = true;

      camera.position.x += (mouse.x - camera.position.x) * 0.05;
      camera.position.y += (-mouse.y - camera.position.y) * 0.05;
      camera.lookAt(0, 0, -10);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      container.removeEventListener('pointermove', onMove);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else if (m) m.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={containerRef} className={`w-full h-full ${className}`} aria-hidden="true" />;
};
