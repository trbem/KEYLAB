'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Component, ReactNode, Suspense, useCallback, useRef, useState } from 'react';
import { ACESFilmicToneMapping, Vector3 } from 'three';
import { fitCameraDistance, HERO_PALETTES } from '@/lib/hero-scene';
import HeroKeyboard, { type HeroFrame, type HeroMode } from './HeroKeyboard';
import useHeroTheme from './useHeroTheme';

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

/** 按当前包围球半径与画布宽高比取景；只在取景目标变化时调整距离，不干扰用户缩放。 */
function CameraRig({ frameRef }: { frameRef: { current: HeroFrame } }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const controls = useThree((state) => state.controls) as unknown as ControlsLike | null;
  const desiredRef = useRef<number | null>(null);
  const animatingRef = useRef(false);

  useFrame((_, dt) => {
    if (!controls) return;
    const aspect = size.width / Math.max(size.height, 1);
    const desired = fitCameraDistance(frameRef.current.radius, 38, aspect, 1.12);
    if (desiredRef.current === null) {
      desiredRef.current = desired;
      camera.position.setLength(desired);
      return;
    }
    if (Math.abs(desired - desiredRef.current) > 0.004) {
      desiredRef.current = desired;
      animatingRef.current = true;
    }
    if (!animatingRef.current) return;
    const current = camera.position.distanceTo(controls.target);
    const next = current + (desired - current) * Math.min(1, dt * 2.5);
    camera.position.sub(controls.target).setLength(next).add(controls.target);
    if (Math.abs(next - desired) < 0.004) animatingRef.current = false;
  });

  return null;
}

function HeroEnvironment({ rim }: { rim: string }) {
  return (
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[0, 5, -6]} scale={[12, 6, 1]} />
      <Lightformer form="rect" intensity={1.1} color={rim} position={[-6, 2, 2]} rotation={[0, Math.PI / 2, 0]} scale={[8, 4, 1]} />
      <Lightformer form="rect" intensity={0.9} color={rim} position={[6, 1, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 4, 1]} />
      <Lightformer form="ring" intensity={0.5} color="#ffffff" position={[0, -4, 0]} rotation={[Math.PI / 2, 0, 0]} scale={6} />
    </Environment>
  );
}

export default function HeroScene({ mode }: { mode: HeroMode }) {
  const theme = useHeroTheme();
  const palette = HERO_PALETTES[theme];
  const frameRef = useRef<HeroFrame>({ radius: 3.4 });
  const onFrame = useCallback((frame: HeroFrame) => {
    frameRef.current = frame;
  }, []);
  const [interacting, setInteracting] = useState(false);

  const handleStart = useCallback(() => setInteracting(true), []);
  const handleEnd = useCallback(() => {
    window.setTimeout(() => setInteracting(false), 3000);
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [6, 5, 7], fov: 38 }}
      gl={{ antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[4, 6, 5]}
        intensity={2.2}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-bias={-0.0006}
      />
      <directionalLight position={[-6, 3, 2]} intensity={0.75} color={palette.rim} />
      <directionalLight position={[-2, 4, -7]} intensity={1.1} color={palette.rim} />
      <EnvironmentBoundary>
        <HeroEnvironment rim={palette.rim} />
      </EnvironmentBoundary>
      <Suspense fallback={null}>
        <HeroKeyboard mode={mode} theme={theme} onFrame={onFrame} />
      </Suspense>
      <ContactShadows
        position={[0, -0.55, 0]}
        opacity={0.35}
        scale={14}
        blur={2.6}
        far={1.5}
        resolution={512}
        color="#05060d"
      />
      <CameraRig frameRef={frameRef} />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={2.2}
        maxDistance={26}
        autoRotate={mode === 'assembled' && !interacting}
        autoRotateSpeed={0.6}
        onStart={handleStart}
        onEnd={handleEnd}
      />
    </Canvas>
  );
}
