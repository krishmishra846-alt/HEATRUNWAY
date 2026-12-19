"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface WinterScene3DProps {
  variant?: "hero" | "orbs";
  className?: string;
}

export function WinterScene3D({ variant = "hero", className = "" }: WinterScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch {
      queueMicrotask(() => setWebglUnsupported(true));
      return;
    }

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 400;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, variant === "hero" ? 2.4 : 0.2, variant === "hero" ? 8.2 : 6.0);

    const ambient = new THREE.AmbientLight(0x93c5fd, 0.8);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const warmLight = new THREE.PointLight(0xf59e0b, 2.2, 18);
    warmLight.position.set(-2.5, 1.5, 3.0);
    scene.add(warmLight);

    const group = new THREE.Group();
    scene.add(group);

    if (variant === "orbs") {
      const orbGeo1 = new THREE.SphereGeometry(1.35, 36, 36);
      const orbMat1 = new THREE.MeshStandardMaterial({
        color: 0x2f6fed,
        roughness: 0.2,
        metalness: 0.35,
        emissive: 0x0b2559,
      });
      const orb1 = new THREE.Mesh(orbGeo1, orbMat1);
      orb1.position.set(-0.9, -0.6, 0);
      group.add(orb1);

      const orbGeo2 = new THREE.SphereGeometry(0.65, 28, 28);
      const orbMat2 = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        roughness: 0.15,
        metalness: 0.4,
        emissive: 0x083344,
      });
      const orb2 = new THREE.Mesh(orbGeo2, orbMat2);
      orb2.position.set(1.25, 1.05, -0.8);
      group.add(orb2);

      const orbGeo3 = new THREE.SphereGeometry(0.38, 24, 24);
      const orbMat3 = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.25,
        metalness: 0.2,
        emissive: 0x78350f,
      });
      const orb3 = new THREE.Mesh(orbGeo3, orbMat3);
      orb3.position.set(1.0, -1.35, 0.5);
      group.add(orb3);
    } else {
      // Hero winter neighborhood 3D blocks + thermal beacons
      const grid = new THREE.GridHelper(16, 20, 0x2f6fed, 0x132746);
      grid.position.y = -1.2;
      group.add(grid);

      const blocks = [
        [-2.8, -0.4, -1.2, 1.1, 1.6, 1.1, 0x1e3a8a],
        [-1.1, -0.1, -0.4, 1.2, 2.2, 1.2, 0xf59e0b],
        [0.8, -0.5, -1.5, 1.4, 1.4, 1.1, 0x22d3ee],
        [2.4, -0.2, 0.2, 1.1, 2.0, 1.0, 0x2f6fed],
        [-0.3, -0.6, 1.5, 1.3, 1.2, 1.2, 0x16a6a1],
      ];

      blocks.forEach(([x, y, z, w, h, d, col]) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.35,
          metalness: 0.4,
          transparent: true,
          opacity: 0.85,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        group.add(mesh);
      });
    }

    // Snow particles
    const snowCount = variant === "hero" ? 220 : 90;
    const snowGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 8;
    }
    snowGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xeaf2ff,
      size: 0.055,
      transparent: true,
      opacity: 0.75,
    });
    const snow = new THREE.Points(snowGeo, snowMat);
    scene.add(snow);

    let targetX = 0;
    let targetY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 0.7;
      targetY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 0.45;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 400;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      const t = clock.getElapsedTime();
      if (!prefersReducedMotion) {
        group.rotation.y += (targetX * 0.45 - group.rotation.y) * 0.04;
        group.rotation.x += (targetY * 0.25 - group.rotation.x) * 0.04;
        group.position.y = Math.sin(t * 0.8) * 0.08;

        const posArr = snowGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < snowCount; i++) {
          posArr[i * 3 + 1] -= 0.012;
          if (posArr[i * 3 + 1] < -4) posArr[i * 3 + 1] = 4;
        }
        snowGeo.attributes.position.needsUpdate = true;
      }
      renderer?.render(scene, camera);
      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      renderer?.dispose();
    };
  }, [variant]);

  if (webglUnsupported) {
    return (
      <div
        className={`bg-gradient-to-br from-[#071124] via-[#132746] to-[#1e3a8a] ${className}`}
        aria-hidden="true"
      />
    );
  }

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
