import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { subscribeCompanion, type CompanionState } from "../services/companion";

const LABELS: Record<CompanionState, string> = {
  idle: "На связи",
  listening: "Слушаю",
  thinking: "Думаю",
  speaking: "Говорю",
};

const ACCENT = 0x6c7cff;
const ACCENT_2 = 0x57e0c8;
const CORE = 0x2a2f6b;

export function NexusCompanion() {
  const [state, setState] = useState<CompanionState>("idle");
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<CompanionState>("idle");

  useEffect(() => subscribeCompanion(setState), []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = 96;
    const height = 96;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
    camera.position.set(0, 0.15, 4.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearAlpha(0);
    host.appendChild(renderer.domElement);

    const root = new THREE.Group();
    scene.add(root);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 4),
      new THREE.MeshStandardMaterial({
        color: CORE,
        emissive: ACCENT,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.45,
      }),
    );
    root.add(core);

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.13, 32, 24),
      new THREE.MeshBasicMaterial({
        color: ACCENT,
        transparent: true,
        opacity: 0.09,
        side: THREE.BackSide,
      }),
    );
    root.add(shell);

    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0x0a0d14,
      emissive: ACCENT_2,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    const eyeGeometry = new THREE.CapsuleGeometry(0.085, 0.16, 4, 12);
    const eyes = [-0.28, 0.28].map((x) => {
      const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eye.position.set(x, 0.22, 0.96);
      eye.rotation.z = x < 0 ? 0.08 : -0.08;
      root.add(eye);
      return eye;
    });

    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.035, 8, 24, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x0a0d14 }),
    );
    mouth.position.set(0, -0.26, 0.97);
    mouth.rotation.z = Math.PI;
    root.add(mouth);

    const ringGroup = new THREE.Group();
    root.add(ringGroup);
    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.6 }),
    );
    ringA.rotation.x = 1.25;
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.008, 8, 96),
      new THREE.MeshBasicMaterial({ color: ACCENT_2, transparent: true, opacity: 0.35 }),
    );
    ringB.rotation.y = 0.8;
    ringB.rotation.x = -0.5;
    ringGroup.add(ringA, ringB);

    const orbitCount = 26;
    const orbitGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(orbitCount * 3);
    for (let index = 0; index < orbitCount; index += 1) {
      const radius = 1.45 + Math.random() * 0.55;
      const angle = Math.random() * Math.PI * 2;
      positions[index * 3] = Math.cos(angle) * radius;
      positions[index * 3 + 1] = (Math.random() - 0.5) * 1.6;
      positions[index * 3 + 2] = Math.sin(angle) * radius;
    }
    orbitGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const orbit = new THREE.Points(
      orbitGeometry,
      new THREE.PointsMaterial({
        color: ACCENT,
        size: 0.045,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    root.add(orbit);

    scene.add(new THREE.AmbientLight(0x8890ff, 1.1));
    const keyLight = new THREE.PointLight(ACCENT, 18, 12);
    keyLight.position.set(2.6, 3, 3.4);
    scene.add(keyLight);
    const fillLight = new THREE.PointLight(ACCENT_2, 10, 12);
    fillLight.position.set(-2.8, -1.6, 2.2);
    scene.add(fillLight);

    let frame = 0;
    let start = performance.now();

    const animate = () => {
      frame = requestAnimationFrame(animate);
      const state = stateRef.current;
      const time = (performance.now() - start) / 1000;
      const speed = state === "thinking" ? 2.6 : state === "listening" ? 1.6 : 1;

      root.position.y = Math.sin(time * 1.5 * speed) * 0.07;
      root.rotation.y = Math.sin(time * 0.42) * 0.28;
      root.rotation.x = Math.sin(time * 0.33) * 0.06;

      ringGroup.rotation.y += 0.0032 * speed;
      ringGroup.rotation.x = Math.sin(time * 0.25) * 0.16;
      orbit.rotation.y -= 0.0018 * speed;
      orbit.rotation.x = Math.sin(time * 0.18) * 0.1;

      const pulse = state === "listening" ? 1 + Math.sin(time * 7) * 0.06 : 1;
      ringA.scale.setScalar(pulse);
      ringB.scale.setScalar(1 + Math.sin(time * 3.2) * 0.03);

      const glow = state === "thinking" ? 0.85 : state === "speaking" ? 0.7 : 0.35;
      const material = core.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = glow + Math.sin(time * 4) * 0.08;
      eyeMaterial.emissiveIntensity = state === "idle" ? 0.85 : 1.5;

      const eyeScale = state === "listening" ? 1.12 : state === "thinking" ? 0.94 : 1;
      eyes.forEach((eye) => eye.scale.set(1, eyeScale, 1));

      if (state === "speaking") {
        const open = 0.45 + Math.abs(Math.sin(time * 11)) * 0.85;
        mouth.scale.set(1, open, 1);
      } else {
        mouth.scale.set(1, state === "idle" ? 0.75 : 0.35, 1);
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleVisibility = () => {
      start = performance.now();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", handleVisibility);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className={`companion companion-${state}`} role="status" aria-live="polite">
      <div className="companion-canvas" ref={hostRef} aria-hidden="true" />
      <span className="companion-label">{LABELS[state]}</span>
    </div>
  );
}
