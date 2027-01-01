export type ImaginedTerrainKind =
  | 'flat_grid'
  | 'dunes'
  | 'rocky_craters'
  | 'snow_alpine'
  | 'cyber_city'
  | 'industrial_floor'
  | 'lunar'
  | 'forest_hills';

export type ImaginedWeatherKind = 'none' | 'dust' | 'rain' | 'snow' | 'sparks';

export type ImaginedPropKind =
  | 'boulder'
  | 'crater'
  | 'tree_pine'
  | 'building_neon'
  | 'crate'
  | 'ramp'
  | 'arch_gate'
  | 'pillar'
  | 'shelf_rack'
  | 'wall'
  | 'moving_gate'
  | 'water_pool'
  | 'solar_panel'
  | 'flag_post';

export interface ImaginedPropSpec {
  kind: ImaginedPropKind;
  x: number; // -10 .. +10
  z: number; // -10 .. +10
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotYDeg: number;
  color: string;
  accentColor?: string;
  moving?: boolean;
}

export interface ImaginedWorldSpec {
  title: string;
  description: string;
  terrain: ImaginedTerrainKind;
  terrainHeight: number; // 0 .. 2.2
  terrainFrequency: number; // 0.15 .. 0.65
  groundColor: string;
  groundSecondaryColor: string;
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number; // 0.005 .. 0.06
  sunColor: string;
  sunIntensity: number; // 0.3 .. 2.8
  ambientIntensity: number; // 0.2 .. 1.4
  gravityMps2: number; // 1.62 .. 12
  friction: number; // 0.15 .. 1.0
  weather: ImaginedWeatherKind;
  starsVisible: boolean;
  props: ImaginedPropSpec[];
}
