import * as THREE from 'three';
import {
  applyCadEdgesRecursive,
  CadTextureSet,
  createSocketCapBolt,
} from './cadMaterials';

function makeChamferedDeck(w: number, d: number, h: number, corner = 0.14): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  s.moveTo(-hw + corner, hd);
  s.lineTo(hw - corner, hd);
  s.lineTo(hw, hd - corner);
  s.lineTo(hw, -hd + corner);
  s.lineTo(hw - corner, -hd);
  s.lineTo(-hw + corner, -hd);
  s.lineTo(-hw, -hd + corner);
  s.lineTo(-hw, hd - corner);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Build a CAD-grade 3D mesh group for any Robotics Studio library part. */
export function buildLibraryPart3D(
  libId: string,
  tex: CadTextureSet,
  edgeMat: THREE.LineBasicMaterial
): THREE.Group {
  const g = new THREE.Group();

  const mats = {
    carbon: new THREE.MeshPhysicalMaterial({
      map: tex.carbonMap,
      bumpMap: tex.carbonBump,
      bumpScale: 0.008,
      roughnessMap: tex.carbonRough,
      metalness: 0.34,
      roughness: 0.4,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    }),
    acrylic: new THREE.MeshPhysicalMaterial({
      color: '#DDF0FA',
      roughness: 0.12,
      metalness: 0.06,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
    alu: new THREE.MeshStandardMaterial({
      map: tex.silverBrushedMap,
      bumpMap: tex.steelBump,
      bumpScale: 0.01,
      metalness: 0.9,
      roughness: 0.22,
    }),
    green: new THREE.MeshPhysicalMaterial({
      map: tex.greenAnodizedMap,
      bumpMap: tex.metalBump,
      bumpScale: 0.005,
      metalness: 0.82,
      roughness: 0.26,
      clearcoat: 0.25,
    }),
    orange: new THREE.MeshPhysicalMaterial({
      map: tex.orangeAnodizedMap,
      bumpMap: tex.metalBump,
      bumpScale: 0.004,
      metalness: 0.76,
      roughness: 0.26,
      clearcoat: 0.25,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      bumpMap: tex.steelBump,
      bumpScale: 0.012,
      metalness: 0.94,
      roughness: 0.16,
    }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd4a847, metalness: 0.88, roughness: 0.24 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b2028, metalness: 0.28, roughness: 0.5 }),
    socket: new THREE.MeshStandardMaterial({ color: 0x0b0e12, metalness: 0.5, roughness: 0.65 }),
    rubber: new THREE.MeshStandardMaterial({
      map: tex.tireTread,
      bumpMap: tex.tireBump,
      bumpScale: 0.045,
      metalness: 0.0,
      roughness: 0.94,
    }),
    yellow: new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      metalness: 0.08,
      roughness: 0.24,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
    }),
    yellowDark: new THREE.MeshStandardMaterial({ color: 0xca8a04, metalness: 0.08, roughness: 0.34 }),
    pcbBlue: new THREE.MeshStandardMaterial({ map: tex.pcbBlueMap, metalness: 0.25, roughness: 0.42 }),
    pcbRed: new THREE.MeshStandardMaterial({ map: tex.pcbRedMap, metalness: 0.24, roughness: 0.42 }),
    pcbGreen: new THREE.MeshStandardMaterial({ map: tex.pcbGreenMap, metalness: 0.24, roughness: 0.44 }),
    unoTop: new THREE.MeshStandardMaterial({
      map: tex.unoTop,
      bumpMap: tex.unoBump,
      bumpScale: 0.012,
      metalness: 0.18,
      roughness: 0.36,
    }),
    espTop: new THREE.MeshStandardMaterial({ map: tex.esp32Top, metalness: 0.15, roughness: 0.38 }),
    l9110sTop: new THREE.MeshStandardMaterial({ map: tex.l9110sTop, metalness: 0.12, roughness: 0.4 }),
    hcsr04Face: new THREE.MeshStandardMaterial({ map: tex.hcsr04Face, metalness: 0.1, roughness: 0.38 }),
    servoLabel: new THREE.MeshStandardMaterial({ map: tex.servoLabel, metalness: 0.05, roughness: 0.34 }),
    servoBlue: new THREE.MeshPhysicalMaterial({
      color: '#2563EB',
      roughness: 0.26,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    }),
    lipo: new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      metalness: 0.2,
      roughness: 0.24,
      clearcoat: 0.65,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x08162a,
      metalness: 0.96,
      roughness: 0.06,
      clearcoat: 1.0,
    }),
    gold: new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.92, roughness: 0.18 }),
    ledOn: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }),
  };

  switch (libId) {
    case 'kit_rover_base': {
      const lowerDeck = new THREE.Mesh(makeChamferedDeck(1.42, 1.92, 0.045, 0.16), mats.acrylic);
      lowerDeck.position.y = 0.22;
      const deck = new THREE.Mesh(makeChamferedDeck(1.5, 2.0, 0.06, 0.18), mats.carbon);
      deck.position.y = 0.48;
      g.add(lowerDeck, deck);
      for (const [sx, sz] of [[-0.58, -0.78], [0.58, -0.78], [-0.58, 0.78], [0.58, 0.78]] as Array<[number, number]>) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.26, 6), mats.brass);
        post.position.set(sx, 0.35, sz);
        g.add(post, createSocketCapBolt(sx, 0.56, sz, mats.steel, mats.socket, 'y', 0.042));
      }
      for (const [wx, wz] of [[-0.88, 0.62], [0.88, 0.62], [-0.88, -0.62], [0.88, -0.62]] as Array<[number, number]>) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 28), mats.rubber);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.32, wz);
        const rimLip = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.02, 10, 24), mats.yellow);
        rimLip.rotation.y = Math.PI / 2;
        rimLip.position.set(wx + (wx < 0 ? -0.102 : 0.102), 0.32, wz);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.18, 20), mats.yellow);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(wx, 0.32, wz);
        const hubNut = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.24, 6), mats.steel);
        hubNut.rotation.z = Math.PI / 2;
        hubNut.position.set(wx, 0.32, wz);
        const gb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.2), mats.yellow);
        gb.position.set(Math.sign(wx) * 0.54, 0.32, wz);
        const motorCan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 16), mats.steel);
        motorCan.rotation.x = Math.PI / 2;
        motorCan.position.set(Math.sign(wx) * 0.54, 0.32, wz + (wz < 0 ? 0.22 : -0.22));
        g.add(tire, rim, rimLip, hubNut, gb, motorCan);
      }
      break;
    }

    case 'kit_arm_turret': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.16, 28), mats.dark);
      base.position.y = 0.08;
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.32, 24), mats.orange);
      turret.position.y = 0.32;
      const yokeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.28), mats.green);
      yokeL.position.set(-0.28, 0.68, 0);
      const yokeR = yokeL.clone();
      yokeR.position.x = 0.28;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        g.add(createSocketCapBolt(Math.cos(a) * 0.68, 0.18, Math.sin(a) * 0.68, mats.steel, mats.socket, 'y', 0.036));
      }
      g.add(base, turret, yokeL, yokeR);
      break;
    }

    case 'kit_quad_frame': {
      const pB = new THREE.Mesh(makeChamferedDeck(0.75, 1.15, 0.045, 0.14), mats.carbon);
      const pT = new THREE.Mesh(makeChamferedDeck(0.65, 1.0, 0.04, 0.12), mats.carbon);
      pT.position.y = 0.28;
      g.add(pB, pT);
      for (const ang of [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 1.25), mats.carbon);
        arm.position.set(Math.sin(ang) * 0.62, 0.02, Math.cos(ang) * 0.62);
        arm.rotation.y = ang;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 18), mats.orange);
        pad.position.set(Math.sin(ang) * 1.12, 0.05, Math.cos(ang) * 1.12);
        g.add(arm, pad);
      }
      for (const [sx, sz] of [[-0.25, -0.38], [0.25, -0.38], [-0.25, 0.38], [0.25, 0.38]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), mats.orange);
        post.position.set(sx, 0.15, sz);
        g.add(post);
      }
      break;
    }

    case 'frame_carbon_deck': {
      const plate = new THREE.Mesh(makeChamferedDeck(1.4, 1.4, 0.055, 0.18), mats.carbon);
      g.add(plate);
      for (const sx of [-0.55, 0.55]) {
        for (const sz of [-0.55, 0.55]) {
          g.add(createSocketCapBolt(sx, 0.075, sz, mats.steel, mats.socket, 'y', 0.03));
        }
      }
      break;
    }

    case 'frame_2020_rail': {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.16), mats.alu);
      g.add(rail);
      for (const sz of [-0.082, 0.082]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.015), mats.dark);
        slot.position.z = sz;
        g.add(slot);
      }
      break;
    }

    case 'frame_cnc_link': {
      const s = new THREE.Shape();
      s.moveTo(-0.55, -0.14);
      s.lineTo(0.55, -0.11);
      s.absarc(0.55, 0, 0.11, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-0.55, 0.14);
      s.absarc(-0.55, 0, 0.14, Math.PI / 2, Math.PI * 1.5, false);
      for (const hx of [-0.28, 0, 0.28]) {
        const hole = new THREE.Path();
        hole.absarc(hx, 0, 0.058, 0, Math.PI * 2, true);
        s.holes.push(hole);
      }
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
      const mesh = new THREE.Mesh(geo, mats.green);
      mesh.position.z = -0.03;
      g.add(mesh);
      break;
    }

    case 'frame_hex_plate': {
      const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.055, 8), mats.carbon);
      g.add(hex);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 24), mats.alu);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;
      g.add(ring);
      break;
    }

    case 'motor_servo_mg996r': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.22), [
        mats.dark,
        mats.dark,
        mats.servoLabel,
        mats.dark,
        mats.servoLabel,
        mats.dark,
      ]);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.22), mats.dark);
      ear.position.y = 0.08;
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.428, 0.1, 0.228), mats.alu);
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 18), mats.steel);
      horn.rotation.x = Math.PI / 2;
      horn.position.set(0.11, 0, 0.14);
      g.add(body, ear, band, horn, createSocketCapBolt(0.11, 0, 0.18, mats.brass, mats.socket, 'z', 0.03));
      break;
    }

    case 'motor_tt_gear': {
      const gb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.26, 0.25), mats.yellow);
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 16), mats.steel);
      motor.rotation.z = Math.PI / 2;
      motor.position.x = -0.35;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.44, 12), mats.steel);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.x = 0.16;
      g.add(gb, motor, shaft);
      break;
    }

    case 'motor_nema17': {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mats.dark);
      const capF = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.47, 0.07), mats.alu);
      capF.position.z = 0.2;
      const capB = capF.clone();
      capB.position.z = -0.2;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 14), mats.steel);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.34;
      g.add(cube, capF, capB, shaft);
      break;
    }

    case 'motor_brushless': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20), mats.dark);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 22), mats.orange);
      bell.position.y = 0.14;
      const stator = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16), mats.brass);
      stator.position.y = 0.06;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.14, 12), mats.steel);
      shaft.position.y = 0.28;
      g.add(base, stator, bell, shaft);
      break;
    }

    case 'wheel_65mm': {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 30), mats.rubber);
      tire.rotation.z = Math.PI / 2;
      const rimLipL = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.022, 10, 24), mats.yellow);
      rimLipL.rotation.y = Math.PI / 2;
      rimLipL.position.x = -0.12;
      const rimLipR = rimLipL.clone();
      rimLipR.position.x = 0.12;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.21, 22), mats.yellow);
      rim.rotation.z = Math.PI / 2;
      for (let s = 0; s < 3; s++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.46, 0.056), mats.yellowDark);
        bar.rotation.x = (s / 3) * Math.PI;
        g.add(bar);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.285, 6), mats.steel);
      hub.rotation.z = Math.PI / 2;
      g.add(tire, rim, rimLipL, rimLipR, hub);
      break;
    }

    case 'board_arduino_uno': {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 1.02), [
        mats.pcbBlue,
        mats.pcbBlue,
        mats.unoTop,
        mats.pcbBlue,
        mats.pcbBlue,
        mats.pcbBlue,
      ]);
      const usb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.24), mats.steel);
      usb.position.set(-0.2, 0.1, -0.4);
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.2), mats.dark);
      barrel.position.set(0.24, 0.09, -0.42);
      const mcu = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.5), mats.dark);
      mcu.position.set(0.12, 0.042, 0.1);
      const hdrL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.72), mats.dark);
      hdrL.position.set(-0.33, 0.075, 0.1);
      const hdrR = hdrL.clone();
      hdrR.position.x = 0.33;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.045), mats.ledOn);
      led.position.set(-0.1, 0.04, 0.35);
      led.userData.skipCadEdge = true;
      g.add(pcb, usb, barrel, mcu, hdrL, hdrR, led);
      break;
    }

    case 'board_esp32': {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.82), [
        mats.dark,
        mats.dark,
        mats.espTop,
        mats.dark,
        mats.dark,
        mats.dark,
      ]);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.34), mats.steel);
      rf.position.set(0, 0.05, -0.14);
      const ant = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.09), mats.gold);
      ant.position.set(0, 0.028, -0.36);
      const usb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.1), mats.steel);
      usb.position.set(0, 0.04, 0.38);
      const enBtn = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.045), mats.dark);
      enBtn.position.set(-0.12, 0.035, 0.34);
      const bootBtn = enBtn.clone();
      bootBtn.position.x = 0.12;
      g.add(pcb, rf, ant, usb, enBtn, bootBtn);
      break;
    }

    case 'board_pca9685': {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.42), mats.pcbBlue);
      const pins = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.14), mats.brass);
      pins.position.set(0, 0.08, 0.08);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 14), mats.dark);
      cap.position.set(-0.34, 0.09, -0.08);
      g.add(pcb, pins, cap);
      break;
    }

    case 'board_l298n': {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.68), [
        mats.pcbRed,
        mats.pcbRed,
        mats.l9110sTop,
        mats.pcbRed,
        mats.pcbRed,
        mats.pcbRed,
      ]);
      const term = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.12), mats.pcbGreen);
      term.position.set(0, 0.08, 0.25);
      g.add(pcb, term);
      for (let i = -2; i <= 2; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.28), mats.alu);
        fin.position.set(i * 0.065, 0.18, 0);
        g.add(fin);
      }
      break;
    }

    case 'board_lipo_3s': {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 1.08), mats.lipo);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.3, 0.18), mats.dark);
      g.add(pack, strap);
      break;
    }

    case 'sensor_hcsr04': {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.06), [
        mats.pcbBlue,
        mats.pcbBlue,
        mats.pcbBlue,
        mats.pcbBlue,
        mats.hcsr04Face,
        mats.hcsr04Face,
      ]);
      g.add(pcb);
      for (const sx of [-0.22, 0.22]) {
        const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.19, 24), mats.steel);
        eye.rotation.x = Math.PI / 2;
        eye.position.set(sx, 0, 0.11);
        const lip = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 10, 24), mats.steel);
        lip.position.set(sx, 0, 0.205);
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.03, 18), mats.dark);
        hole.rotation.x = Math.PI / 2;
        hole.position.set(sx, 0, 0.198);
        g.add(eye, lip, hole);
      }
      break;
    }

    case 'sensor_camera': {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.4, 0.28), mats.alu);
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.1, 22), mats.dark);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.z = 0.16;
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.glass);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = 0.17;
      g.add(shell, bezel, lens);
      break;
    }

    case 'sensor_lidar': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.14, 26), mats.alu);
      const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 26), mats.glass);
      optic.position.y = 0.15;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 26), mats.dark);
      cap.position.y = 0.25;
      g.add(base, optic, cap);
      break;
    }

    case 'bolt_m3': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 12), mats.steel);
      shaft.position.y = -0.14;
      g.add(shaft, createSocketCapBolt(0, 0.02, 0, mats.steel, mats.socket, 'y', 0.08));
      break;
    }

    case 'standoff_brass': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 6), mats.brass);
      g.add(post, createSocketCapBolt(0, 0.26, 0, mats.steel, mats.socket, 'y', 0.048));
      break;
    }

    case 'bracket_l': {
      const hArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.36), mats.green);
      const vArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.36), mats.green);
      vArm.position.set(-0.18, 0.18, 0);
      g.add(hArm, vArm, createSocketCapBolt(0.1, 0.045, 0, mats.steel, mats.socket, 'y', 0.03));
      break;
    }

    case 'bearing_block': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.28), mats.alu);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.048, 12, 24), mats.steel);
      ring.position.y = 0.22;
      g.add(base, ring);
      break;
    }

    default: {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.5), mats.alu));
    }
  }

  applyCadEdgesRecursive(g, edgeMat, 28);
  return g;
}
