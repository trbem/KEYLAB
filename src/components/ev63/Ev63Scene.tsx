'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Component, ReactNode, Suspense, useCallback, useRef, useState } from 'react';
import { ACESFilmicToneMapping, Vector3 } from 'three';
import useHeroTheme from '@/components/hero/useHeroTheme';
import { HERO_PALETTES } from '@/lib/hero-scene';
import { fitEv63Camera } from '@/lib/ev63-camera';
import Ev63Model, { type Ev63Progress } from './Ev63Model';

const CAMERA_FOV = 38;

type ControlsLike = { target: Vector3; update: () => void };

class EnvironmentBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** 取景：按包围盒投影求距离，拆解进度变化时平滑过渡到新距离与目标点。 */
function CameraRig({ progress }: { progress: number }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const controls = useThree((state) => state.controls) as unknown as ControlsLike | null;
  const readyRef = useRef(false);
  const animatingRef = useRef(false);
  const lastRef = useRef({ distance: 0, target: new Vector3() });

  useFrame((_, delta) => {
    if (!controls) return;
    const fit = fitEv63Camera({
      progress,
      fovDeg: CAMERA_FOV,
      aspect: size.width / Math.max(size.height, 1),
    });
    const nextTarget = new Vector3(...fit.target);
    if (!readyRef.current) {
      readyRef.current = true;
      lastRef.current = { distance: fit.distance, target: nextTarget };
      controls.target.copy(nextTarget);
      const direction = camera.position.clone().sub(nextTarget).normalize();
      camera.position.copy(nextTarget).addScaledVector(direction, fit.distance);
      controls.update();
      return;
    }
    const changed =
      Math.abs(fit.distance - lastRef.current.distance) > 0.002 ||
      lastRef.current.target.distanceTo(nextTarget) > 0.0005;
    if (changed) {
      lastRef.current = { distance: fit.distance, target: nextTarget };
      animatingRef.current = true;
    }
    if (!animatingRef.current) return;
    const factor = Math.min(1, delta * 2.5);
    controls.target.lerp(nextTarget, factor);
    const current = camera.position.distanceTo(controls.target);
    const next = current + (fit.distance - current) * factor;
    camera.position.sub(controls.target).setLength(next).add(controls.target);
    if (
      Math.abs(next - fit.distance) < 0.002 &&
      controls.target.distanceTo(nextTarget) < 0.0005
    ) {
      animatingRef.current = false;
    }
  });

  return null;
}

function HeroEnvironment({ rim }: { rim: string }) {
  return (
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 5, -6]} scale={[12, 6, 1]} />
      <Lightformer form="rect" intensity={1.1} color={rim} position={[-6, 2, 2]} rotation={[0, Math.PI / 2, 0]} scale={[8, 4, 1]} />
      <Lightformer form="rect" intensity={0.8} color={rim} position={[6, 1, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 4, 1]} />
      <Lightformer form="ring" intensity={0.45} color="#ffffff" position={[0, -4, 0]} rotation={[Math.PI / 2, 0, 0]} scale={6} />
    </Environment>
  );
}

export default function Ev63Scene({
  progress,
  selectedId,
  onSelect,
}: {
  progress: Ev63Progress;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const theme = useHeroTheme();
  const rim = HERO_PALETTES[theme].rim;
  const [interacting, setInteracting] = useState(false);

  const handleStart = useCallback(() => setInteracting(true), []);
  const handleEnd = useCallback(() => {
    window.setTimeout(() => setInteracting(false), 3000);
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [0.3, 0.26, 0.44], fov: CAMERA_FOV }}
      gl={{ antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.92;
      }}
    >
      <ambientLight intensity={0.32} />
      <directionalLight
        position={[0.3, 0.5, 0.34]}
        intensity={1.9}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-0.26}
        shadow-camera-right={0.26}
        shadow-camera-top={0.26}
        shadow-camera-bottom={-0.26}
        shadow-camera-near={0.05}
        shadow-camera-far={2}
        shadow-bias={-0.0003}
      />
      <directionalLight position={[-0.42, 0.24, 0.18]} intensity={0.7} color={rim} />
      <directionalLight position={[-0.18, 0.3, -0.5]} intensity={1} color={rim} />
      <EnvironmentBoundary>
        <HeroEnvironment rim={rim} />
      </EnvironmentBoundary>
      <Suspense fallback={null}>
        <Ev63Model progress={progress} selectedId={selectedId} onSelect={onSelect} />
      </Suspense>
      <ContactShadows
        position={[0, 0.0004, 0]}
        opacity={0.5}
        scale={1}
        blur={1.6}
        far={0.3}
        resolution={512}
        color="#03040a"
      />
      <CameraRig progress={progress} />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={0.12}
        maxDistance={1.6}
        maxPolarAngle={Math.PI / 2 - 0.04}
        autoRotate={progress < 0.02 && !interacting}
        autoRotateSpeed={0.5}
        onStart={handleStart}
        onEnd={handleEnd}
      />
    </Canvas>
  );
}
