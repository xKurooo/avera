"use client";

// Papan Outfit 3D Interaktif (Three.js / WebGL):
// - Mendukung 2 postur anatomi Manekin 3D sesuai segmen:
//   1. Postur Maskulin (segment = "pria"): bahu bidang, dada & pinggang lurus (V-taper), kemeja & celana lurus.
//   2. Postur Feminin (segment = "wanita" | "hijab"): kurva dress form anggun, serta tudung hijab 3D khusus segmen berhijab.
// - Putaran 360° penuh dengan sentuhan jari atau mouse (beserta inersia lembut).
// - Untuk kartu mini (compact) di daftar Tersimpan, dipotret satu kali memakai offscreen renderer bersama.

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import * as THREE from "three";
import { Rotate3d } from "lucide-react";
import { copy } from "@/lib/copy";
import type { AccessoryType, Category, StyleSegment } from "@/lib/types";

export interface BoardItem {
  id: string;
  name: string;
  category: Category;
  accessoryType?: AccessoryType;
  colorName: string;
  colorHex: string;
  photo?: string;
  deleted?: boolean;
}

interface OutfitBoardProps {
  items: BoardItem[];
  segment?: StyleSegment;
  loading?: boolean;
  compact?: boolean;
}

interface ThemePalette {
  ivory: string;
  batter: string;
  caramel: string;
  cocoa: string;
}

function readThemePalette(): ThemePalette {
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string) => styles.getPropertyValue(name).trim() || "rgb(248, 241, 227)";
  return {
    ivory: pick("--ivory"),
    batter: pick("--batter"),
    caramel: pick("--caramel"),
    cocoa: pick("--cocoa"),
  };
}

function applyFabricDrape(
  geometry: THREE.BufferGeometry,
  folds: number,
  amplitude: number,
  yMin: number,
  yMax: number,
) {
  const pos = geometry.attributes.position;
  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;
    const angle = Math.atan2(z, x);
    const t = Math.max(0, Math.min(1, (yMax - y) / span));
    const wave = 1 + amplitude * t * Math.sin(angle * folds);
    pos.setX(i, x * wave);
    pos.setZ(i, z * wave);
  }
  geometry.computeVertexNormals();
}

function buildMannequinScene(
  items: BoardItem[],
  segment: StyleSegment,
  theme: ThemePalette,
): {
  root: THREE.Group;
  dispose: () => void;
} {
  const isMale = segment === "pria";
  const allowHijab = segment === "hijab";

  const disposables: { dispose: () => void }[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const root = new THREE.Group();

  const linenColor = new THREE.Color(theme.ivory).lerp(new THREE.Color(theme.batter), 0.38);
  const linenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: linenColor,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.caramel),
      roughness: 0.42,
      metalness: 0.14,
    }),
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.cocoa),
      roughness: 0.48,
      metalness: 0.16,
    }),
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.ivory),
      roughness: 0.55,
      metalness: 0.05,
    }),
  );

  const fabricMaterial = (item: BoardItem, roughness = 0.76) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(item.colorHex),
        roughness,
        metalness: 0.04,
        side: THREE.DoubleSide,
        transparent: Boolean(item.deleted),
        opacity: item.deleted ? 0.52 : 1,
      }),
    );

  const metalMaterial = (item: BoardItem) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(item.colorHex),
        roughness: 0.25,
        metalness: 0.78,
        transparent: Boolean(item.deleted),
        opacity: item.deleted ? 0.55 : 1,
      }),
    );

  // ---------- 1. Panggung & Tiang Penyangga Manekin ----------
  const baseDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.64, 0.7, 0.075, 48)),
    darkWoodMat,
  );
  baseDisc.position.y = -1.94;
  root.add(baseDisc);

  const baseTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.63, 0.014, 12, 48)),
    woodMat,
  );
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = -1.90;
  root.add(baseTrim);

  const pole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 1.82, 20)),
    woodMat,
  );
  pole.position.y = -1.0;
  root.add(pole);

  // ---------- 2. Torso (Maskulin V-Taper Lurus vs Feminin Dress Form) ----------
  const torsoCurve = isMale
    ? new THREE.SplineCurve([
        new THREE.Vector2(0.001, -0.20),
        new THREE.Vector2(0.28, -0.18),
        new THREE.Vector2(0.335, -0.02),
        new THREE.Vector2(0.335, 0.16),
        new THREE.Vector2(0.34, 0.34),
        new THREE.Vector2(0.365, 0.54),
        new THREE.Vector2(0.39, 0.74),
        new THREE.Vector2(0.425, 0.89),
        new THREE.Vector2(0.19, 0.99),
        new THREE.Vector2(0.125, 1.08),
        new THREE.Vector2(0.12, 1.18),
        new THREE.Vector2(0.001, 1.19),
      ])
    : new THREE.SplineCurve([
        new THREE.Vector2(0.001, -0.20),
        new THREE.Vector2(0.24, -0.18),
        new THREE.Vector2(0.34, -0.03),
        new THREE.Vector2(0.32, 0.12),
        new THREE.Vector2(0.255, 0.32),
        new THREE.Vector2(0.305, 0.52),
        new THREE.Vector2(0.355, 0.72),
        new THREE.Vector2(0.365, 0.87),
        new THREE.Vector2(0.165, 0.98),
        new THREE.Vector2(0.108, 1.07),
        new THREE.Vector2(0.102, 1.18),
        new THREE.Vector2(0.001, 1.19),
      ]);

  const torsoDepth = isMale ? 0.72 : 0.68;
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoCurve.getPoints(44), 48));
  const torso = new THREE.Mesh(torsoGeo, linenMat);
  torso.scale.set(1, 1, torsoDepth);
  root.add(torso);

  const neckRadius = isMale ? 0.124 : 0.108;
  const neckCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(neckRadius, neckRadius + 0.006, 0.046, 32)),
    woodMat,
  );
  neckCap.position.y = 1.19;
  neckCap.scale.set(1, 1, 0.8);
  root.add(neckCap);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 36, 32)), linenMat);
  head.position.y = 1.49;
  head.scale.set(isMale ? 0.86 : 0.82, 1.1, isMale ? 0.92 : 0.88);
  root.add(head);

  // ---------- 3. Ekstraksi Item Pakaian ----------
  const bawahan = items.find((i) => i.category === "bawahan");
  const atasan = items.find((i) => i.category === "atasan");
  const hijab = allowHijab ? items.find((i) => i.category === "hijab") : undefined;
  const sepatu = items.find((i) => i.category === "sepatu");
  const accessories = items.filter((i) => i.category === "aksesoris").slice(0, 3);

  const accessorySlots: { item: BoardItem; slot: AccessoryType }[] = [];
  const usedSlots = new Set<AccessoryType>();
  const slotOrder: AccessoryType[] = ["kalung", "jam", "cincin", "lainnya"];
  for (const acc of accessories) {
    const pref: AccessoryType = acc.accessoryType ?? "lainnya";
    const chosen = !usedSlots.has(pref)
      ? pref
      : (slotOrder.find((s) => !usedSlots.has(s)) ?? "lainnya");
    usedSlots.add(chosen);
    accessorySlots.push({ item: acc, slot: chosen });
  }

  const topMat = atasan ? fabricMaterial(atasan, 0.74) : null;

  // ---------- 4. Lengan Artikulasi Kiri (-1) & Kanan (+1) ----------
  const shoulderX = isMale ? 0.445 : 0.385;
  const armSplay = isMale ? 0.085 : 0.11;
  const upperArmR = isMale ? 0.066 : 0.058;
  const foreArmR = isMale ? 0.056 : 0.049;

  const buildArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * shoulderX, 0.86, 0);
    shoulderPivot.rotation.z = side * armSplay;
    root.add(shoulderPivot);

    const shoulderJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(isMale ? 0.074 : 0.068, 22, 18)),
      woodMat,
    );
    shoulderPivot.add(shoulderJoint);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(upperArmR, 0.34, 10, 22)),
      linenMat,
    );
    upperArm.position.y = -0.22;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.44;
    elbowPivot.rotation.x = isMale ? -0.09 : -0.15;
    shoulderPivot.add(elbowPivot);

    const elbowJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(isMale ? 0.058 : 0.052, 20, 16)),
      woodMat,
    );
    elbowPivot.add(elbowJoint);

    const foreArm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(foreArmR, 0.32, 10, 22)),
      linenMat,
    );
    foreArm.position.y = -0.20;
    elbowPivot.add(foreArm);

    const hand = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(isMale ? 0.054 : 0.048, 20, 16)),
      woodMat,
    );
    hand.position.y = -0.43;
    hand.scale.set(0.76, 1.35, 0.58);
    elbowPivot.add(hand);

    if (topMat) {
      const sleeveR = isMale ? 0.098 : 0.09;
      const sleeveCap = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(sleeveR, 24, 20)),
        topMat,
      );
      sleeveCap.scale.set(1.02, 1.08, 0.96);
      shoulderPivot.add(sleeveCap);

      const upperSleeveGeo = trackGeo(
        new THREE.CylinderGeometry(sleeveR, sleeveR - 0.005, 0.44, 28, 8),
      );
      applyFabricDrape(upperSleeveGeo, 5, isMale ? 0.015 : 0.04, -0.22, 0.22);
      const upperSleeve = new THREE.Mesh(upperSleeveGeo, topMat);
      upperSleeve.position.y = -0.22;
      shoulderPivot.add(upperSleeve);

      const lowerSleeveGeo = trackGeo(
        new THREE.CylinderGeometry(sleeveR - 0.008, sleeveR - 0.014, 0.29, 28, 8),
      );
      applyFabricDrape(lowerSleeveGeo, 5, isMale ? 0.015 : 0.04, -0.145, 0.145);
      const lowerSleeve = new THREE.Mesh(lowerSleeveGeo, topMat);
      lowerSleeve.position.y = -0.145;
      elbowPivot.add(lowerSleeve);
    }

    const watchEntry = accessorySlots.find((a) => a.slot === "jam");
    if (side === -1 && watchEntry) {
      const wMat = metalMaterial(watchEntry.item);
      const strap = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(foreArmR + 0.006, 0.013, 12, 28)),
        wMat,
      );
      strap.rotation.x = Math.PI / 2;
      strap.position.y = -0.34;
      elbowPivot.add(strap);

      const dial = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.016, 24)),
        soleMat,
      );
      dial.rotation.z = Math.PI / 2;
      dial.position.set(-(foreArmR + 0.008), -0.34, 0.01);
      elbowPivot.add(dial);
    }

    const ringEntry = accessorySlots.find((a) => a.slot === "cincin");
    if (side === 1 && ringEntry) {
      const rMat = metalMaterial(ringEntry.item);
      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.025, 0.007, 10, 22)),
        rMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0.016, -0.44, 0.02);
      elbowPivot.add(ring);
    }
  };

  buildArm(-1);
  buildArm(1);

  // ---------- 5. Tungkai Kaki Kiri (-1) & Kanan (+1) ----------
  const legX = isMale ? 0.175 : 0.165;
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(isMale ? 0.12 : 0.112, isMale ? 0.082 : 0.072, 1.54, 28),
      ),
      linenMat,
    );
    leg.position.set(side * legX, -0.89, 0);
    leg.scale.set(0.95, 1, 0.92);
    root.add(leg);

    if (!sepatu) {
      const foot = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(isMale ? 0.07 : 0.064, 0.14, 10, 20)),
        woodMat,
      );
      foot.rotation.x = Math.PI / 2;
      foot.position.set(side * legX, -1.73, 0.05);
      foot.scale.set(0.95, 1, 0.74);
      root.add(foot);
    }
  }

  // ---------- 6. Bawahan 3D (Straight/Tapered Pria vs Kulot/High-Waist Wanita) ----------
  if (bawahan) {
    const botMat = fabricMaterial(bawahan, 0.78);
    const hipCurve = isMale
      ? new THREE.SplineCurve([
          new THREE.Vector2(0.35, -0.12),
          new THREE.Vector2(0.355, 0.02),
          new THREE.Vector2(0.355, 0.18),
          new THREE.Vector2(0.355, 0.30),
        ])
      : new THREE.SplineCurve([
          new THREE.Vector2(0.34, -0.12),
          new THREE.Vector2(0.362, -0.02),
          new THREE.Vector2(0.345, 0.14),
          new THREE.Vector2(0.278, 0.34),
        ]);

    const hipGeo = trackGeo(new THREE.LatheGeometry(hipCurve.getPoints(24), 48));
    const hipMesh = new THREE.Mesh(hipGeo, botMat);
    hipMesh.scale.set(1.02, 1, isMale ? 0.74 : 0.71);
    root.add(hipMesh);

    const waistY = isMale ? 0.30 : 0.34;
    const waistR = isMale ? 0.358 : 0.282;
    const waistBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(waistR, 0.016, 12, 48)),
      botMat,
    );
    waistBand.rotation.x = Math.PI / 2;
    waistBand.position.y = waistY;
    waistBand.scale.set(1.02, isMale ? 0.74 : 0.71, 1);
    root.add(waistBand);

    for (const side of [-1, 1] as const) {
      // Pria: celana straight-tapered meruncing rapi ke sepatu; Wanita: jatuh lebar anggun.
      const topR = isMale ? 0.148 : 0.142;
      const botR = isMale ? 0.118 : 0.15;
      const legPantGeo = trackGeo(new THREE.CylinderGeometry(topR, botR, 1.54, 36, 16, false));
      applyFabricDrape(legPantGeo, 6, isMale ? 0.016 : 0.048, -0.77, 0.77);
      const legPant = new THREE.Mesh(legPantGeo, botMat);
      legPant.position.set(side * legX, -0.85, 0);
      legPant.scale.set(0.98, 1, 0.92);
      root.add(legPant);
    }
  }

  // ---------- 7. Atasan 3D (Regular/Boxy Pria vs Dress-Fit Wanita) ----------
  if (atasan && topMat) {
    const shirtCurve = isMale
      ? new THREE.SplineCurve([
          new THREE.Vector2(0.382, 0.04),
          new THREE.Vector2(0.378, 0.24),
          new THREE.Vector2(0.382, 0.44),
          new THREE.Vector2(0.405, 0.64),
          new THREE.Vector2(0.432, 0.80),
          new THREE.Vector2(0.455, 0.90),
          new THREE.Vector2(0.21, 1.00),
          new THREE.Vector2(0.148, 1.04),
        ])
      : new THREE.SplineCurve([
          new THREE.Vector2(0.388, 0.05),
          new THREE.Vector2(0.355, 0.22),
          new THREE.Vector2(0.312, 0.38),
          new THREE.Vector2(0.362, 0.58),
          new THREE.Vector2(0.392, 0.76),
          new THREE.Vector2(0.398, 0.89),
          new THREE.Vector2(0.185, 0.99),
          new THREE.Vector2(0.132, 1.03),
        ]);

    const shirtGeo = trackGeo(new THREE.LatheGeometry(shirtCurve.getPoints(36), 52));
    applyFabricDrape(shirtGeo, 7, isMale ? 0.012 : 0.036, 0.04, 1.04);
    const shirtMesh = new THREE.Mesh(shirtGeo, topMat);
    shirtMesh.scale.set(1.02, 1, isMale ? 0.76 : 0.73);
    root.add(shirtMesh);

    const collarR = isMale ? 0.152 : 0.136;
    const collar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(collarR, 0.022, 14, 40)),
      topMat,
    );
    collar.rotation.x = Math.PI / 2 + 0.08;
    collar.position.set(0, 1.04, 0.01);
    collar.scale.set(1.02, 0.82, 1);
    root.add(collar);
  }

  // ---------- 8. Hijab 3D (Khusus Segmen Wanita Berhijab) ----------
  if (hijab) {
    const hijabMat = fabricMaterial(hijab, 0.72);

    const capGeo = trackGeo(
      new THREE.SphereGeometry(0.258, 36, 32, 0, Math.PI * 2, 0, Math.PI * 0.68),
    );
    const capMesh = new THREE.Mesh(capGeo, hijabMat);
    capMesh.position.set(0, 1.49, -0.01);
    capMesh.rotation.x = -Math.PI / 2 + 0.14;
    capMesh.scale.set(0.87, 1.12, 0.94);
    root.add(capMesh);

    const faceTrim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.195, 0.02, 14, 40)),
      hijabMat,
    );
    faceTrim.position.set(0, 1.47, 0.135);
    faceTrim.scale.set(0.78, 1.06, 0.65);
    root.add(faceTrim);

    const drapeCurve = new THREE.SplineCurve([
      new THREE.Vector2(0.395, 0.74),
      new THREE.Vector2(0.34, 0.88),
      new THREE.Vector2(0.23, 1.03),
      new THREE.Vector2(0.175, 1.18),
      new THREE.Vector2(0.185, 1.30),
    ]);
    const drapeGeo = trackGeo(new THREE.LatheGeometry(drapeCurve.getPoints(28), 48));
    applyFabricDrape(drapeGeo, 6, 0.045, 0.74, 1.30);
    const drapeMesh = new THREE.Mesh(drapeGeo, hijabMat);
    drapeMesh.scale.set(1.04, 1, 0.8);
    root.add(drapeMesh);
  }

  // ---------- 9. Sepatu 3D Bersol Terang ----------
  if (sepatu) {
    const shoeMat = fabricMaterial(sepatu, 0.48);
    const shoeR = isMale ? 0.09 : 0.082;
    const shoeLen = isMale ? 0.185 : 0.16;

    for (const side of [-1, 1] as const) {
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(side * legX, -1.73, 0.058);
      root.add(shoeGroup);

      const upper = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(shoeR, shoeLen, 12, 24)),
        shoeMat,
      );
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(0.96, 1, 0.78);
      shoeGroup.add(upper);

      const ankle = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(shoeR, shoeR + 0.006, 0.11, 24)),
        shoeMat,
      );
      ankle.position.set(0, 0.065, -0.05);
      shoeGroup.add(ankle);

      const sole = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(shoeR + 0.005, shoeLen + 0.015, 10, 24)),
        soleMat,
      );
      sole.rotation.x = Math.PI / 2;
      sole.position.set(0, -0.048, 0.004);
      sole.scale.set(0.98, 1.02, 0.34);
      shoeGroup.add(sole);
    }
  }

  // ---------- 10. Kalung & Aksesoris Dada 3D ----------
  const necklaceEntry = accessorySlots.find((a) => a.slot === "kalung");
  if (necklaceEntry) {
    const nMat = metalMaterial(necklaceEntry.item);
    const chainR = isMale ? 0.205 : 0.185;
    const chain = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(chainR, 0.009, 12, 44)),
      nMat,
    );
    chain.rotation.x = Math.PI / 2 + 0.32;
    chain.position.set(0, 0.96, 0.04);
    chain.scale.set(1, 0.86, 1);
    root.add(chain);

    const pendant = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.034, 0)), nMat);
    pendant.position.set(0, 0.84, isMale ? 0.25 : 0.225);
    root.add(pendant);
  }

  const broochEntry = accessorySlots.find((a) => a.slot === "lainnya");
  if (broochEntry) {
    const bMat = metalMaterial(broochEntry.item);
    const brooch = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.035, 1)), bMat);
    brooch.position.set(-0.15, 0.74, isMale ? 0.295 : 0.275);
    root.add(brooch);
  }

  return {
    root,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

function setupStudioLights(scene: THREE.Scene, theme: ThemePalette) {
  const hemi = new THREE.HemisphereLight(
    new THREE.Color(theme.ivory),
    new THREE.Color(theme.cocoa),
    1.15,
  );
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(new THREE.Color(theme.ivory), 1.45);
  keyLight.position.set(2.6, 3.8, 4.2);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(new THREE.Color(theme.batter), 0.65);
  fillLight.position.set(-3.0, 1.5, 2.2);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(new THREE.Color(theme.ivory), 0.85);
  rimLight.position.set(0.5, 2.8, -3.8);
  scene.add(rimLight);
}

let sharedThumbRenderer: THREE.WebGLRenderer | null = null;

function renderCompactSnapshot(items: BoardItem[], segment: StyleSegment): string | null {
  try {
    if (!sharedThumbRenderer) {
      sharedThumbRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      sharedThumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
      sharedThumbRenderer.setSize(300, 600, false);
    }

    const theme = readThemePalette();
    const scene = new THREE.Scene();
    setupStudioLights(scene, theme);

    const { root, dispose } = buildMannequinScene(items, segment, theme);
    root.rotation.y = -0.34;
    scene.add(root);

    const camera = new THREE.PerspectiveCamera(34, 0.5, 0.1, 25);
    camera.position.set(0, 0.06, 6.8);
    camera.lookAt(0, -0.08, 0);

    sharedThumbRenderer.render(scene, camera);
    const dataUrl = sharedThumbRenderer.domElement.toDataURL("image/png");
    dispose();
    return dataUrl;
  } catch {
    return null;
  }
}

export default function OutfitBoard({
  items,
  segment = "wanita",
  loading = false,
  compact = false,
}: OutfitBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotStateRef = useRef({
    yaw: -0.26,
    pitch: 0.04,
    velYaw: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoSpin: true,
  });

  const [isTurned, setIsTurned] = useState(false);
  const [compactImg, setCompactImg] = useState<string | null>(null);

  const itemsKey = useMemo(
    () =>
      `${segment}|` +
      items
        .map(
          (i) =>
            `${i.id}:${i.category}:${i.accessoryType ?? ""}:${i.colorHex}:${i.deleted ? 1 : 0}`,
        )
        .join("|"),
    [items, segment],
  );

  useEffect(() => {
    if (!compact) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- merender snapshot kanvas WebGL hanya bisa dijalankan di browser
    setCompactImg(renderCompactSnapshot(items, segment));
  }, [compact, items, segment, itemsKey]);

  useEffect(() => {
    if (compact) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      rotStateRef.current.autoSpin = false;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const theme = readThemePalette();
    const scene = new THREE.Scene();
    setupStudioLights(scene, theme);

    const { root, dispose } = buildMannequinScene(items, segment, theme);
    scene.add(root);

    const camera = new THREE.PerspectiveCamera(34, 0.5, 0.1, 25);
    camera.position.set(0, 0.06, 6.8);
    camera.lookAt(0, -0.08, 0);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = Math.max(1, parent.clientWidth);
      const h = Math.max(1, parent.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let frameId = 0;
    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      const st = rotStateRef.current;

      if (!st.dragging) {
        if (Math.abs(st.velYaw) > 0.0002) {
          st.yaw += st.velYaw;
          st.velYaw *= 0.92;
        } else if (st.autoSpin && !reducedMotion && !loading) {
          st.yaw += 0.0045;
        }
      }

      root.rotation.y = st.yaw;
      root.rotation.x = st.pitch;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      ro.disconnect();
      dispose();
      renderer.dispose();
    };
  }, [compact, items, segment, itemsKey, loading]);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (compact || loading) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const st = rotStateRef.current;
    st.dragging = true;
    st.autoSpin = false;
    st.velYaw = 0;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    setIsTurned(true);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const st = rotStateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    const deltaYaw = dx * 0.014;
    st.yaw += deltaYaw;
    st.velYaw = deltaYaw * 0.65;
    st.pitch = Math.max(-0.28, Math.min(0.32, st.pitch + dy * 0.006));
  };

  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const st = rotStateRef.current;
    if (!st.dragging) return;
    st.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Aman diabaikan.
    }
  };

  const resetFront = () => {
    const st = rotStateRef.current;
    st.yaw = -0.26;
    st.pitch = 0.04;
    st.velYaw = 0;
    st.autoSpin = true;
    setIsTurned(false);
  };

  return (
    <div
      className={`relative mx-auto aspect-[1/2] w-full select-none overflow-hidden rounded-[24px] border border-ivory/35 bg-ivory/15 ${
        compact ? "max-w-[150px]" : "max-w-[280px]"
      } ${loading ? "shimmer" : ""}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[24%] h-[42%] w-[78%] -translate-x-1/2 rounded-full bg-olive/45 blur-2xl" />
        <div className="absolute left-1/2 top-[56%] h-[38%] w-[74%] -translate-x-1/2 rounded-full bg-batter/55 blur-2xl" />
      </div>

      {compact ? (
        compactImg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={compactImg}
            alt={copy.ideas.boardLabel}
            className="relative z-10 h-full w-full object-contain"
          />
        )
      ) : (
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={copy.ideas.boardLabel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`relative z-10 block h-full w-full ${
            loading ? "opacity-30" : "cursor-grab touch-none active:cursor-grabbing"
          }`}
        />
      )}

      {!compact && !loading && (
        <>
          {isTurned && (
            <button
              type="button"
              onClick={resetFront}
              aria-label={copy.ideas.boardResetAngle}
              title={copy.ideas.boardResetAngle}
              className="absolute right-2 top-2 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-ivory/40 bg-cocoa/70 text-ivory backdrop-blur-sm hover:bg-cocoa on-dark"
            >
              <Rotate3d size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 bottom-2 z-20 flex items-center justify-center gap-1.5 rounded-full bg-cocoa/55 px-2.5 py-1 text-[11px] font-medium text-ivory backdrop-blur-sm"
          >
            <Rotate3d size={13} strokeWidth={1.75} />
            <span>{copy.ideas.boardRotateHint}</span>
          </div>
        </>
      )}
    </div>
  );
}
