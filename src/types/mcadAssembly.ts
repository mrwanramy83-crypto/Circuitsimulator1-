export type McadPartKind =
  | 'flanged_base'
  | 'bearing_ring'
  | 'turret_hub'
  | 'motor_can'
  | 'stepper_nema'
  | 'shoulder_housing'
  | 'machined_link'
  | 'gearbox_drum'
  | 'forearm_tube'
  | 'wrist_clevis'
  | 'wrist_roll_cap'
  | 'gripper_jaw'
  | 'gear_wheel'
  | 'l_bracket'
  | 'box'
  | 'cylinder'
  | 'tube'
  | 'ai_composite';

export type McadJointType = 'fixed' | 'revolute' | 'prismatic';
export type McadAxis = 'x' | 'y' | 'z';
export type McadSimMode = 'kinematic' | 'physics_powered' | 'physics_freefall';

export type McadMaterialPreset =
  | 'gunmetal'
  | 'machined_steel'
  | 'anodized_black'
  | 'anodized_silver'
  | 'brass'
  | 'carbon_fiber'
  | 'petg_orange'
  | 'petg_emerald';

export interface McadAiPrimitive {
  shape: 'box' | 'cylinder' | 'tube' | 'sphere' | 'plate' | 'ring' | 'gear';
  pos: [number, number, number];
  rotDeg: [number, number, number];
  size: [number, number, number]; // width/diameter, height/length, depth/innerDiameter
  color: string;
  metalness: number;
  roughness: number;
}

export interface McadJointSpec {
  type: McadJointType;
  axis: McadAxis;
  /** Attachment point offset in parent part's local space (meters / studio units) */
  anchorLocal: [number, number, number];
  /** Static rotation offset of this part relative to parent (degrees) */
  baseRotDeg?: [number, number, number];
  /** Degrees for revolute, studio units for prismatic */
  min: number;
  max: number;
  /** Commanded setpoint */
  target: number;
  /** Live simulated coordinate (degrees or units) */
  current: number;
  /** Live velocity (deg/s or units/s) */
  velocity: number;
  /** Peak actuator torque (N·m) or force (N) */
  torqueLimitNm: number;
  /** PD proportional gain */
  stiffness: number;
  /** Viscous damping coefficient */
  damping: number;
  /** Mirror offset sign for dual gripper jaws */
  mirrorSign?: 1 | -1;
  /** Optional sync master part id (e.g. right jaw tracks left jaw) */
  followJointId?: string;
}

export interface McadAssemblyPart {
  id: string;
  name: string;
  nameAr: string;
  kind: McadPartKind;
  parentId: string | null;
  explodeOffset: [number, number, number];
  massKg: number;
  material: McadMaterialPreset;
  color: string;
  /** Primary parametric dimensions (scaleX/width, scaleY/height, scaleZ/depth) */
  dimensions: [number, number, number];
  visible: boolean;
  joint: McadJointSpec;
  aiPrimitives?: McadAiPrimitive[];
  aiSummary?: string;
}

export interface SavedAiMcadPart {
  id: string;
  name: string;
  summary: string;
  massKg: number;
  color: string;
  material: McadMaterialPreset;
  dimensions: [number, number, number];
  primitives: McadAiPrimitive[];
  createdAt: number;
}

export interface McadJointTelemetry {
  partId: string;
  name: string;
  gravityTorqueNm: number;
  motorTorqueNm: number;
  limitNm: number;
  current: number;
  target: number;
  overloaded: boolean;
  inertiaKgM2: number;
}

export interface McadAssemblyTelemetry {
  totalMassKg: number;
  centerOfMass: [number, number, number];
  peakGravityTorqueNm: number;
  joints: McadJointTelemetry[];
  overloadedCount: number;
}
