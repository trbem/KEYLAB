import { MeshStandardMaterial } from 'three';
import { EV63_PALETTE } from '@/lib/ev63-model';

export type Ev63Materials = {
  keycapAlpha: MeshStandardMaterial;
  keycapModifier: MeshStandardMaterial;
  keycapAccent: MeshStandardMaterial;
  keycapSelected: MeshStandardMaterial;
  switchHousing: MeshStandardMaterial;
  switchStem: MeshStandardMaterial;
  plate: MeshStandardMaterial;
  foam: MeshStandardMaterial;
  pcb: MeshStandardMaterial;
  caseTop: MeshStandardMaterial;
  caseBottom: MeshStandardMaterial;
};

/** EV63 材质表：与几何分离，便于统一调整配色与质感。 */
export function createEv63Materials(): Ev63Materials {
  const plastic = (color: string, roughness: number) =>
    new MeshStandardMaterial({ color, roughness, metalness: 0.04, envMapIntensity: 0.85 });
  const metal = (color: string, metalness: number, roughness: number) =>
    new MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1 });
  return {
    keycapAlpha: plastic(EV63_PALETTE.keycapAlpha, 0.5),
    keycapModifier: plastic(EV63_PALETTE.keycapModifier, 0.55),
    keycapAccent: plastic(EV63_PALETTE.keycapAccent, 0.5),
    keycapSelected: new MeshStandardMaterial({
      color: '#efe6ff',
      roughness: 0.35,
      metalness: 0.05,
      emissive: '#6d4bd8',
      emissiveIntensity: 0.6,
      envMapIntensity: 1.1,
    }),
    switchHousing: new MeshStandardMaterial({
      color: EV63_PALETTE.switchHousing,
      roughness: 0.28,
      metalness: 0.04,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.1,
    }),
    switchStem: plastic(EV63_PALETTE.switchStem, 0.42),
    plate: metal(EV63_PALETTE.plate, 0.92, 0.26),
    foam: metal(EV63_PALETTE.foam, 0.05, 0.92),
    pcb: metal(EV63_PALETTE.pcb, 0.35, 0.62),
    caseTop: metal(EV63_PALETTE.caseTop, 0.72, 0.36),
    caseBottom: metal(EV63_PALETTE.caseBottom, 0.62, 0.42),
  };
}

export function disposeEv63Materials(materials: Ev63Materials): void {
  Object.values(materials).forEach((material) => material.dispose());
}
