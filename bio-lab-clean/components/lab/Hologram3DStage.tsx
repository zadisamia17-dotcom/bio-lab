// Bio-Lab 2AS | Stage 2 mesh refinement: neuronal microstructure, endocrine islet, organelles, DNA and plate boundaries.
"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { CurriculumModule, ModuleId } from "@/data/curriculumData";

/* ============================================================
 * أنواع وأدوات عامة
 * ============================================================ */
type V3 = [number, number, number];
type Theme = CurriculumModule["theme"];
type SP = { t: Theme };
type Region = (r: () => number) => THREE.Vector3;

const PI = Math.PI;
const clamp = THREE.MathUtils.clamp;
const ZERO = new THREE.Vector3();

const K = {
  gold: "#fde047", amber: "#f59e0b", orange: "#fb923c", rose: "#fb7185", pink: "#f9a8d4", red: "#ef4444",
  blue: "#60a5fa", sky: "#38bdf8", cyan: "#22d3ee", teal: "#2dd4bf", green: "#4ade80", lime: "#a3e635",
  violet: "#a78bfa", purple: "#c084fc", gray: "#94a3b8", white: "#e2e8f0", brown: "#92400e",
};

function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const a3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
const mkCurve = (pts: V3[], closed = false) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, "catmullrom", 0.5);

const dirOf = (r: () => number) => {
  const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5);
  if (v.lengthSq() < 1e-6) v.set(1, 0, 0);
  return v.normalize();
};
const inEllipsoid = (rx: number, ry: number, rz: number, minK = 0): Region => (r) => {
  const d = dirOf(r);
  const k = minK + (1 - minK) * Math.cbrt(r());
  return new THREE.Vector3(d.x * rx * k, d.y * ry * k, d.z * rz * k);
};
const inBox = (w: number, h: number, d: number): Region => (r) => new THREE.Vector3((r() - 0.5) * w, (r() - 0.5) * h, (r() - 0.5) * d);
const at = (f: Region, p: V3): Region => (r) => f(r).add(new THREE.Vector3(...p));
const onSphere = (R: number): Region => (r) => dirOf(r).multiplyScalar(R);
const fib = (n: number, i: number, R: number): V3 => {
  const y = 1 - (i / Math.max(1, n - 1)) * 2;
  const rad = Math.sqrt(Math.max(0, 1 - y * y));
  const th = i * 2.399963;
  return [Math.cos(th) * rad * R, y * R, Math.sin(th) * rad * R];
};
function ringPts(R: number, n: number, tx = 0, tz = 0, wob = 0): V3[] {
  const e = new THREE.Euler(tx, 0, tz);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * PI * 2;
    const v = new THREE.Vector3(Math.cos(a) * R, Math.sin(a * 3) * wob, Math.sin(a) * R).applyEuler(e);
    return a3(v);
  });
}

/** يحرر موارد GPU (geometries) عند إزالة المكوّن أو تغيّر الهندسة */
function useDispose(...resources: ({ dispose: () => void } | null | undefined)[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => { resources.forEach((r) => r?.dispose()); }, resources);
}

/* ============================================================
 * العناصر الأساسية (Primitives)
 * ============================================================ */
function Mat({ color, opacity = 1, emissive = 0.7, wire = false, double = false }: { color: string; opacity?: number; emissive?: number; wire?: boolean; double?: boolean }) {
  return (
    <meshPhysicalMaterial
      color={color}
      emissive={color}
      emissiveIntensity={emissive}
      transparent
      opacity={opacity}
      roughness={0.34}
      metalness={0.06}
      clearcoat={0.68}
      clearcoatRoughness={0.22}
      wireframe={wire}
      side={double ? THREE.DoubleSide : THREE.FrontSide}
      depthWrite={opacity > 0.9}
    />
  );
}

function Orb({ p = [0, 0, 0], r = 0.3, color, opacity = 1, emissive = 0.8, seg = 20, scale = [1, 1, 1] }: { p?: V3; r?: number; color: string; opacity?: number; emissive?: number; seg?: number; scale?: V3 }) {
  return (
    <mesh position={p} scale={scale}>
      <sphereGeometry args={[r, seg, seg]} />
      <Mat color={color} opacity={opacity} emissive={emissive} />
    </mesh>
  );
}

function Shell({ p = [0, 0, 0], r = 1, color, opacity = 0.2, scale = [1, 1, 1], wire = 0.22 }: { p?: V3; r?: number; color: string; opacity?: number; scale?: V3; wire?: number }) {
  return (
    <group position={p} scale={scale}>
      <mesh>
        <sphereGeometry args={[r, 32, 24]} />
        <Mat color={color} opacity={opacity} emissive={0.35} double />
      </mesh>
      <mesh>
        <sphereGeometry args={[r * 1.004, 20, 14]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={wire} />
      </mesh>
    </group>
  );
}

function Blob({ p = [0, 0, 0], r = 1, color, opacity = 0.9, amp = 0.12, freq = 2.2, seed = 1, scale = [1, 1, 1], detail = 3, emissive = 0.5, rot = [0, 0, 0] }: { p?: V3; r?: number; color: string; opacity?: number; amp?: number; freq?: number; seed?: number; scale?: V3; detail?: number; emissive?: number; rot?: V3 }) {
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const pos = g.attributes.position;
    const rand = rng(seed);
    const ph = [rand() * 6, rand() * 6, rand() * 6];
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = Math.sin(v.x * freq + ph[0]) * Math.sin(v.y * freq + ph[1]) * Math.sin(v.z * freq + ph[2]);
      v.multiplyScalar(1 + amp * n);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, [r, seed, amp, freq, detail]);
  useDispose(geo);
  return (
    <mesh geometry={geo} position={p} scale={scale} rotation={rot}>
      <Mat color={color} opacity={opacity} emissive={emissive} />
    </mesh>
  );
}

function Tube({ pts, r = 0.05, color, opacity = 1, closed = false, seg = 48, emissive = 0.8 }: { pts: V3[]; r?: number; color: string; opacity?: number; closed?: boolean; seg?: number; emissive?: number }) {
  const pathKey = pts.map((point) => point.join(",")).join(";");
  const geo = useMemo(() => new THREE.TubeGeometry(mkCurve(pts, closed), seg, r, 8, closed), [pathKey, r, closed, seg]);
  useDispose(geo);
  return (
    <mesh geometry={geo}>
      <Mat color={color} opacity={opacity} emissive={emissive} />
    </mesh>
  );
}

function Cyl({ p = [0, 0, 0], rot = [0, 0, 0], r = 0.1, r2, h = 1, color, opacity = 1, emissive = 0.8, seg = 14 }: { p?: V3; rot?: V3; r?: number; r2?: number; h?: number; color: string; opacity?: number; emissive?: number; seg?: number }) {
  return (
    <mesh position={p} rotation={rot}>
      <cylinderGeometry args={[r, r2 ?? r, h, seg]} />
      <Mat color={color} opacity={opacity} emissive={emissive} />
    </mesh>
  );
}

function Bond({ a, b, r = 0.04, color = "#e2e8f0", opacity = 0.9 }: { a: V3; b: V3; r?: number; color?: string; opacity?: number }) {
  const [ax, ay, az] = a;
  const [bx, by, bz] = b;
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(ax, ay, az);
    const vb = new THREE.Vector3(bx, by, bz);
    const d = vb.clone().sub(va);
    const len = Math.max(d.length(), 1e-4);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return { pos: va.add(vb).multiplyScalar(0.5), quat, len };
  }, [ax, ay, az, bx, by, bz]);
  return (
    <mesh position={pos} quaternion={quat}>
      <cylinderGeometry args={[r, r, len, 8]} />
      <Mat color={color} opacity={opacity} emissive={0.7} />
    </mesh>
  );
}

function Swarm({ count, seed = 1, size, colors, region, shape = "ico", stretch = [1, 1, 1], opacity = 1, emissive = 0.8 }: { count: number; seed?: number; size: number; colors: string[]; region: Region; shape?: "ico" | "box" | "sphere"; stretch?: V3; opacity?: number; emissive?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const stretchKey = stretch.join(",");
  const colorsKey = colors.join(",");
  const regionRef = useRef(region);
  useLayoutEffect(() => {
    regionRef.current = region;
  });
  useLayoutEffect(() => {
    const r = rng(seed);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const p = regionRef.current(r);
      const k = size * (0.65 + r() * 0.7);
      e.set(r() * 6.28, r() * 6.28, r() * 6.28);
      q.setFromEuler(e);
      s.set(k * stretch[0], k * stretch[1], k * stretch[2]);
      m.compose(p, q, s);
      ref.current.setMatrixAt(i, m);
      if (colors.length > 1) {
        c.set(colors[Math.floor(r() * colors.length)]);
        ref.current.setColorAt(i, c);
      }
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed, size, stretchKey, colorsKey, shape]);
  const multi = colors.length > 1;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      {shape === "box" ? <boxGeometry args={[1, 1, 1]} /> : shape === "sphere" ? <sphereGeometry args={[1, 10, 10]} /> : <icosahedronGeometry args={[1, 0]} />}
      <meshStandardMaterial color={multi ? "#ffffff" : colors[0]} emissive={multi ? "#334155" : colors[0]} emissiveIntensity={multi ? 0.5 : emissive} transparent opacity={opacity} roughness={0.5} depthWrite={opacity > 0.9} />
    </instancedMesh>
  );
}

function Traveler({ curve, speed = 0.25, offset = 0, size = 0.08, color = K.gold, rev = false }: { curve: THREE.Curve<THREE.Vector3>; speed?: number; offset?: number; size?: number; color?: string; rev?: boolean }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => {
    let u = (clock.elapsedTime * speed + offset) % 1;
    if (u < 0) u += 1;
    if (rev) u = 1 - u;
    ref.current.position.copy(curve.getPointAt(u));
  });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[size, 12, 12]} />
      <meshBasicMaterial color={color} transparent opacity={1} />
    </mesh>
  );
}

function Spin({ speed = 0.5, axis = "y", p = [0, 0, 0], children }: { speed?: number; axis?: "x" | "y" | "z"; p?: V3; children?: ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    ref.current.rotation[axis] += dt * speed;
  });
  return (
    <group ref={ref} position={p}>
      {children}
    </group>
  );
}

function Bob({ amp = 0.08, speed = 1, phase = 0, p = [0, 0, 0], children }: { amp?: number; speed?: number; phase?: number; p?: V3; children?: ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    ref.current.position.y = p[1] + Math.sin(clock.elapsedTime * speed + phase) * amp;
  });
  return (
    <group ref={ref} position={p}>
      {children}
    </group>
  );
}

/** شريط مقطعي: خط علوي + سماكة نحو الأسفل، يُسحب على طول z */
function Ribbon({ top, th, depth = 2, color, opacity = 0.85, emissive = 0.4 }: { top: [number, number][]; th: number; depth?: number; color: string; opacity?: number; emissive?: number }) {
  const topKey = JSON.stringify(top);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(top[0][0], top[0][1]);
    top.slice(1).forEach((q) => s.lineTo(q[0], q[1]));
    [...top].reverse().forEach((q) => s.lineTo(q[0], q[1] - th));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return g;
  }, [topKey, th, depth]);
  useDispose(geo);
  return (
    <mesh geometry={geo}>
      <Mat color={color} opacity={opacity} emissive={emissive} />
    </mesh>
  );
}

function Poly({ pts, depth = 2, color, opacity = 0.7, emissive = 0.4 }: { pts: [number, number][]; depth?: number; color: string; opacity?: number; emissive?: number }) {
  const ptsKey = JSON.stringify(pts);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    pts.slice(1).forEach((q) => s.lineTo(q[0], q[1]));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return g;
  }, [ptsKey, depth]);
  useDispose(geo);
  return (
    <mesh geometry={geo}>
      <Mat color={color} opacity={opacity} emissive={emissive} />
    </mesh>
  );
}

function makeOrganicTubeGeometry(points: V3[], radii: number[], radialSegments = 24, tubularSegments = 84) {
  const curve = mkCurve(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const radiusAt = (u: number) => {
    const scaled = u * (radii.length - 1);
    const index = Math.min(radii.length - 2, Math.floor(scaled));
    const local = scaled - index;
    const smooth = local * local * (3 - 2 * local);
    return THREE.MathUtils.lerp(radii[index], radii[index + 1], smooth);
  };

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    const center = curve.getPointAt(u);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];
    const baseRadius = radiusAt(u);
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * PI * 2;
      const ripple = 1 + 0.035 * Math.sin(v * 5 + u * 17) + 0.018 * Math.sin(v * 9 - u * 23);
      const radius = baseRadius * ripple;
      const point = center.clone()
        .addScaledVector(normal, Math.cos(v) * radius)
        .addScaledVector(binormal, Math.sin(v) * radius);
      vertices.push(point.x, point.y, point.z);
      uvs.push(u, j / radialSegments);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function OrganicTube({ points, radii, color, opacity = 1 }: { points: V3[]; radii: number[]; color: string; opacity?: number }) {
  const geometryKey = `${points.map((point) => point.join(",")).join(";")}|${radii.join(",")}`;
  const geometry = useMemo(() => makeOrganicTubeGeometry(points, radii), [geometryKey]);
  useDispose(geometry);
  return (
    <mesh geometry={geometry}>
      <meshPhysicalMaterial
        color={color}
        roughness={0.46}
        metalness={0.025}
        clearcoat={0.34}
        clearcoatRoughness={0.3}
        transparent={opacity < 1}
        opacity={opacity}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function RoundedPrism({ p = [0, 0, 0], size, radius = 0.22, color, opacity = 0.18 }: { p?: V3; size: V3; radius?: number; color: string; opacity?: number }) {
  const [width, height, depth] = size;
  const geometry = useMemo(() => {
    const r = Math.min(radius, width * 0.22, height * 0.22);
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2 + r, -height / 2);
    shape.lineTo(width / 2 - r, -height / 2);
    shape.quadraticCurveTo(width / 2, -height / 2, width / 2, -height / 2 + r);
    shape.lineTo(width / 2, height / 2 - r);
    shape.quadraticCurveTo(width / 2, height / 2, width / 2 - r, height / 2);
    shape.lineTo(-width / 2 + r, height / 2);
    shape.quadraticCurveTo(-width / 2, height / 2, -width / 2, height / 2 - r);
    shape.lineTo(-width / 2, -height / 2 + r);
    shape.quadraticCurveTo(-width / 2, -height / 2, -width / 2 + r, -height / 2);
    shape.closePath();
    const result = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: r * 0.12,
      bevelThickness: r * 0.12,
      curveSegments: 12,
    });
    result.translate(0, 0, -depth / 2);
    result.computeVertexNormals();
    return result;
  }, [width, height, depth, radius]);
  useDispose(geometry);
  return (
    <mesh position={p} geometry={geometry}>
      <meshPhysicalMaterial color={color} roughness={0.38} metalness={0.04} clearcoat={0.6} transparent opacity={opacity} side={THREE.DoubleSide} />
    </mesh>
  );
}

function SpinalGrayMatter({ color, depth }: { color: string; depth: number }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.28);
    shape.bezierCurveTo(0.28, 0.15, 0.48, 0.95, 0.79, 0.86);
    shape.bezierCurveTo(0.95, 0.95, 0.98, 0.69, 0.78, 0.46);
    shape.bezierCurveTo(0.64, 0.26, 0.45, 0.22, 0.38, 0.02);
    shape.bezierCurveTo(0.45, -0.18, 0.69, -0.26, 0.83, -0.47);
    shape.bezierCurveTo(0.98, -0.7, 0.78, -1, 0.56, -0.88);
    shape.bezierCurveTo(0.3, -0.72, 0.2, -0.35, 0, -0.24);
    shape.bezierCurveTo(-0.2, -0.35, -0.3, -0.72, -0.56, -0.88);
    shape.bezierCurveTo(-0.78, -1, -0.98, -0.7, -0.83, -0.47);
    shape.bezierCurveTo(-0.69, -0.26, -0.45, -0.18, -0.38, 0.02);
    shape.bezierCurveTo(-0.45, 0.22, -0.64, 0.26, -0.78, 0.46);
    shape.bezierCurveTo(-0.98, 0.69, -0.95, 0.95, -0.79, 0.86);
    shape.bezierCurveTo(-0.48, 0.95, -0.28, 0.15, 0, 0.28);
    const result = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.035,
    });
    result.translate(0, 0, -depth / 2);
    return result;
  }, [depth]);
  useDispose(geometry);

  return (
    <mesh geometry={geometry}>
      <Mat color={color} opacity={0.96} emissive={0.06} />
    </mesh>
  );
}

function OnSphere({ n, R, children }: { n: V3; R: number; children?: ReactNode }) {
  const [nx, ny, nz] = n;
  const { pos, quat } = useMemo(() => {
    const v = new THREE.Vector3(nx, ny, nz).normalize();
    return { pos: v.clone().multiplyScalar(R), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v) };
  }, [nx, ny, nz, R]);
  return (
    <group position={pos} quaternion={quat}>
      {children}
    </group>
  );
}

function Arrow({ p, dir, color, size = 0.2 }: { p: V3; dir: V3; color: string; size?: number }) {
  const [dx, dy, dz] = dir;
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()), [dx, dy, dz]);
  return (
    <mesh position={p} quaternion={q}>
      <coneGeometry args={[size * 0.5, size * 1.6, 12]} />
      <Mat color={color} emissive={1.2} />
    </mesh>
  );
}

/** غشاء خلوي ثنائي الطبقة الدهنية */
function Membrane({ p = [0, 0, 0], w = 4, d = 3, color = K.sky, opacity = 0.55 }: { p?: V3; w?: number; d?: number; color?: string; opacity?: number }) {
  const heads: Region = (r) => new THREE.Vector3((r() - 0.5) * w, 0.17 * (r() < 0.5 ? 1 : -1), (r() - 0.5) * d);
  return (
    <group position={p}>
      <mesh>
        <boxGeometry args={[w, 0.26, d]} />
        <Mat color={color} opacity={opacity * 0.5} emissive={0.3} />
      </mesh>
      <Swarm count={Math.round(w * d * 14)} seed={Math.round(w * 7 + d)} size={0.055} colors={[color]} region={heads} shape="sphere" opacity={opacity + 0.3} />
    </group>
  );
}

function growTree(rand: () => number, origin: THREE.Vector3, dir: THREE.Vector3, len: number, depth: number, r: number, out: { pts: V3[]; r: number }[]) {
  const end = origin.clone().addScaledVector(dir, len);
  const mid = origin.clone().lerp(end, 0.5).add(new THREE.Vector3((rand() - 0.5) * 0.25, (rand() - 0.5) * 0.25, (rand() - 0.5) * 0.25));
  out.push({ pts: [a3(origin), a3(mid), a3(end)], r });
  if (depth <= 0) return;
  for (let k = 0; k < 2; k++) {
    const d = dir.clone().add(new THREE.Vector3((rand() - 0.5) * 1.4, (rand() - 0.5) * 1.4, (rand() - 0.5) * 1.4)).normalize();
    growTree(rand, end, d, len * 0.72, depth - 1, r * 0.72, out);
  }
}

/* ============================================================
 * مكوّنات مركبة قابلة لإعادة الاستعمال
 * ============================================================ */
/* ============================================================
 * جسم بشري تشريحي: جلد شفاف مصبوب بنسب حقيقية + هيكل عظمي
 * ============================================================ */
const SKIN = "#e8b9a0";

/** استيفاء Catmull-Rom لقيم موزعة بانتظام على [0..1] */
function smooth1D(vals: number[], u: number) {
  const n = vals.length - 1;
  const x = clamp(u, 0, 1) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const p0 = vals[Math.max(0, i - 1)];
  const p1 = vals[i];
  const p2 = vals[i + 1];
  const p3 = vals[Math.min(n, i + 2)];
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
}

/** جذع بمقاطع إهليلجية متدرجة: رقبة، كتفان، صدر، خصر، حوض */
function makeTorsoGeometry() {
  const ys = [1.58, 1.42, 1.26, 1.06, 0.8, 0.5, 0.2, -0.1, -0.45, -0.8, -1.02];
  const rx = [0.2, 0.44, 0.7, 0.62, 0.56, 0.5, 0.43, 0.45, 0.53, 0.56, 0.5];
  const rz = [0.17, 0.2, 0.23, 0.27, 0.27, 0.24, 0.21, 0.22, 0.25, 0.27, 0.25];
  const rings = 72;
  const radial = 48;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const u = r / rings;
    const y = smooth1D(ys, u);
    const rxv = smooth1D(rx, u);
    const rzv = smooth1D(rz, u);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const pec = Math.exp(-Math.pow((y - 0.92) / 0.16, 2)) * Math.max(0, s) * Math.exp(-Math.pow((Math.abs(c) - 0.5) / 0.3, 2)) * 0.05;
      const glute = Math.exp(-Math.pow((y + 0.75) / 0.18, 2)) * Math.max(0, -s) * 0.05;
      positions.push(c * rxv, y, s * rzv + pec - glute);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let j = 0; j < radial; j++) {
      const a = r * (radial + 1) + j;
      const b = a + radial + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** رأس: كرة مشكّلة بذقن وأنف وجبهة بدل إهليلج أملس */
function makeHeadGeometry() {
  const geometry = new THREE.SphereGeometry(1, 64, 48);
  const pos = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let { x, y, z } = v;
    if (y < 0) {
      const k = -y;
      x *= 1 - 0.34 * Math.pow(k, 1.3);
      z *= 1 - 0.16 * k;
    }
    if (z > 0 && y < 0.1) z *= 0.95;
    const nose = Math.exp(-(x * x) / 0.012 - Math.pow(y + 0.02, 2) / 0.02) * (z > 0 ? 1 : 0) * 0.22;
    const brow = Math.exp(-Math.pow((y - 0.3) / 0.09, 2)) * (z > 0 ? z : 0) * 0.05;
    pos.setXYZ(i, x, y, z + nose + brow);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function SkinMat({ opacity = 0.3 }: { opacity?: number }) {
  return <meshPhysicalMaterial color={SKIN} emissive="#7a4a3a" emissiveIntensity={0.16} roughness={0.5} metalness={0.02} clearcoat={0.35} clearcoatRoughness={0.35} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />;
}

function Hand({ p }: { p: V3 }) {
  const fingers = [-0.052, -0.017, 0.018, 0.052];
  return (
    <group position={p}>
      <mesh scale={[0.095, 0.115, 0.04]}>
        <sphereGeometry args={[1, 20, 16]} />
        <SkinMat opacity={0.36} />
      </mesh>
      {fingers.map((x, i) => (
        <mesh key={i} position={[x, -0.2 - (i === 1 || i === 2 ? 0.02 : 0), 0]} rotation={[0, 0, x * 0.5]}>
          <capsuleGeometry args={[0.016, i === 1 || i === 2 ? 0.14 : 0.115, 4, 8]} />
          <SkinMat opacity={0.36} />
        </mesh>
      ))}
      <mesh position={[p[0] > 0 ? -0.095 : 0.095, -0.07, 0.01]} rotation={[0, 0, p[0] > 0 ? 0.6 : -0.6]}>
        <capsuleGeometry args={[0.019, 0.1, 4, 8]} />
        <SkinMat opacity={0.36} />
      </mesh>
    </group>
  );
}

function bone(a: V3, b: V3, r: number, key: string, opacity: number) {
  return <Tube key={key} pts={[a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b]} r={r} color="#ece3cf" opacity={opacity} emissive={0.04} seg={16} />;
}

function Skeleton({ opacity = 0.5 }: { opacity?: number }) {
  const spine = useMemo(() => mkCurve([[0, 1.65, -0.06], [0, 1.2, -0.16], [0, 0.6, -0.22], [0, 0, -0.14], [0, -0.5, -0.2], [0, -0.78, -0.28]]), []);
  const vertebrae = useMemo(() => Array.from({ length: 24 }, (_, i) => {
    const u = i / 23;
    const point = spine.getPointAt(u);
    return { p: a3(point), s: 0.055 + (u > 0.25 ? 0.03 * Math.min(1, (u - 0.25) * 2) : 0) };
  }), [spine]);
  const ribs = useMemo(() => [1, -1].flatMap((side) => Array.from({ length: 10 }, (_, i) => {
    const y = 1.12 - i * 0.075;
    const k = 0.62 + i * 0.04;
    return [[side * 0.04, y, -0.2], [side * 0.3 * k, y - 0.01, -0.18], [side * 0.52 * k, y - 0.05, 0], [side * 0.42 * k, y - 0.13, 0.16], [side * 0.08, y - 0.22, 0.25]] as V3[];
  })), []);
  const boneProps = { color: "#ece3cf", roughness: 0.55, metalness: 0.02, clearcoat: 0.25, transparent: true, opacity };
  return (
    <group>
      {/* الجمجمة والفك */}
      <mesh position={[0, 2.16, -0.01]} scale={[0.3, 0.37, 0.29]}>
        <sphereGeometry args={[1, 32, 24]} />
        <meshPhysicalMaterial {...boneProps} opacity={opacity * 0.55} />
      </mesh>
      <mesh position={[0, 1.9, 0.1]} scale={[0.2, 0.08, 0.15]}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshPhysicalMaterial {...boneProps} />
      </mesh>
      {/* العمود الفقري */}
      {vertebrae.map((v, i) => (
        <mesh key={`vertebra-${i}`} position={v.p}>
          <boxGeometry args={[v.s * 1.5, 0.05, v.s]} />
          <meshPhysicalMaterial {...boneProps} />
        </mesh>
      ))}
      {/* القفص الصدري */}
      {ribs.map((pts, i) => <Tube key={`rib-${i}`} pts={pts} r={0.014} color="#ece3cf" opacity={opacity} emissive={0.04} seg={28} />)}
      <mesh position={[0, 0.8, 0.27]} scale={[0.05, 0.3, 0.02]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial {...boneProps} />
      </mesh>
      {[1, -1].map((s) => (
        <group key={`limbs-${s}`}>
          {bone([0, 1.3, 0.14], [s * 0.68, 1.25, 0.02], 0.02, `clav-${s}`, opacity)}
          {bone([s * 0.68, 1.18, 0], [s * 1.02, 0.4, 0], 0.028, `humerus-${s}`, opacity)}
          {bone([s * 1.02, 0.4, 0], [s * 1.1, -0.38, 0], 0.02, `radius-${s}`, opacity)}
          {bone([s * 0.29, -0.95, 0], [s * 0.31, -1.98, 0.01], 0.04, `femur-${s}`, opacity)}
          {bone([s * 0.31, -1.98, 0.01], [s * 0.32, -2.7, 0], 0.03, `tibia-${s}`, opacity)}
          <mesh position={[s * 0.3, -0.56, -0.02]} scale={[0.27, 0.3, 0.12]}>
            <sphereGeometry args={[1, 20, 14]} />
            <meshPhysicalMaterial {...boneProps} opacity={opacity * 0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.74, -0.24]} scale={[0.14, 0.16, 0.06]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshPhysicalMaterial {...boneProps} />
      </mesh>
    </group>
  );
}

function Body({ organs, bones = 0.5 }: { organs?: ReactNode; bones?: number }) {
  const torso = useMemo(() => makeTorsoGeometry(), []);
  const head = useMemo(() => makeHeadGeometry(), []);
  useDispose(torso, head);
  return (
    <group>
      {/* الرأس والوجه */}
      <mesh position={[0, 2.12, 0]} scale={[0.34, 0.43, 0.31]} geometry={head}>
        <SkinMat opacity={0.34} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={`face-${s}`}>
          <Orb p={[s * 0.115, 2.2, 0.27]} r={0.05} color="#f8fafc" emissive={0.05} seg={14} />
          <Orb p={[s * 0.115, 2.2, 0.312]} r={0.024} color="#1e293b" emissive={0.02} seg={10} />
          <Orb p={[s * 0.345, 2.1, -0.01]} r={0.07} scale={[0.4, 1, 0.55]} color={SKIN} opacity={0.4} emissive={0.05} seg={12} />
        </group>
      ))}
      <Tube pts={[[-0.07, 1.93, 0.255], [0, 1.915, 0.265], [0.07, 1.93, 0.255]]} r={0.008} color="#b45a5a" opacity={0.7} emissive={0.02} seg={12} />
      {/* الرقبة والجذع */}
      <mesh position={[0, 1.67, 0]}>
        <cylinderGeometry args={[0.15, 0.18, 0.36, 28]} />
        <SkinMat opacity={0.32} />
      </mesh>
      <mesh geometry={torso}>
        <SkinMat opacity={0.28} />
      </mesh>
      {/* الأطراف العلوية والسفلية */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Orb p={[s * 0.7, 1.18, 0]} r={0.19} scale={[1, 1.1, 1]} color={SKIN} opacity={0.3} emissive={0.06} seg={24} />
          <OrganicTube points={[[s * 0.68, 1.2, 0], [s * 0.84, 0.82, 0], [s * 1.02, 0.4, 0], [s * 1.06, 0, 0], [s * 1.1, -0.38, 0]]} radii={[0.17, 0.155, 0.125, 0.105, 0.08]} color={SKIN} opacity={0.3} />
          <Hand p={[s * 1.1, -0.5, 0.01]} />
          <OrganicTube points={[[s * 0.29, -0.95, 0], [s * 0.3, -1.45, 0], [s * 0.31, -1.98, 0.02], [s * 0.32, -2.4, 0], [s * 0.32, -2.7, 0]]} radii={[0.24, 0.205, 0.15, 0.12, 0.085]} color={SKIN} opacity={0.3} />
          <mesh position={[s * 0.32, -2.79, 0.12]} scale={[0.1, 0.075, 0.24]}>
            <sphereGeometry args={[1, 20, 14]} />
            <SkinMat opacity={0.34} />
          </mesh>
        </group>
      ))}
      <Skeleton opacity={bones} />
      {organs}
    </group>
  );
}

/** أعضاء الجذع الباطنية بمواضعها التشريحية، تُستعمل في مشهد التنظيم الهرموني */
function TorsoOrgans() {
  const smallIntestine = useMemo(() => Array.from({ length: 44 }, (_, k) => [0.32 * Math.sin(k * 0.92), 0.16 - k * 0.0135 + 0.035 * Math.sin(k * 1.7), 0.1 + 0.04 * Math.cos(k * 0.7)] as V3), []);
  return (
    <group>
      {/* الرئتان والقلب والغدة الدرقية */}
      {[-1, 1].map((s) => <Blob key={`lung-${s}`} p={[s * 0.3, 0.98, -0.02]} r={0.42} scale={[0.7, 1.12, 0.58]} color="#e8a0a8" opacity={0.38} amp={0.04} seed={31 + s} detail={3} emissive={0.05} />)}
      <Blob p={[0.1, 0.9, 0.1]} r={0.2} scale={[0.9, 1.1, 0.8]} color="#c0392b" opacity={0.92} amp={0.05} seed={7} detail={3} emissive={0.08} rot={[0, 0, -0.4]} />
      {[-1, 1].map((s) => <Blob key={`thyroid-${s}`} p={[s * 0.065, 1.5, 0.12]} r={0.06} scale={[0.8, 1.3, 0.7]} color="#d28b5e" amp={0.04} detail={2} emissive={0.08} />)}
      {/* المريء والمعدة */}
      <Tube pts={[[0, 1.5, 0], [0, 1.1, -0.02], [0.04, 0.75, 0.02], [0.14, 0.62, 0.1]]} r={0.035} color="#d99b8c" opacity={0.95} emissive={0.05} seg={32} />
      <Blob p={[0.26, 0.52, 0.12]} r={0.24} scale={[1.05, 1.3, 0.8]} color="#e08f87" opacity={0.95} amp={0.05} seed={12} detail={3} emissive={0.06} rot={[0, 0, -0.5]} />
      {/* الكبد والمرارة والطحال */}
      <Blob p={[-0.28, 0.55, 0.1]} r={0.4} scale={[1.25, 0.7, 0.75]} color="#8b3a2f" opacity={0.96} amp={0.05} seed={3} detail={4} emissive={0.06} />
      <Orb p={[-0.14, 0.36, 0.26]} r={0.055} scale={[0.8, 1.3, 0.8]} color="#5a9a4a" emissive={0.1} seg={14} />
      <Blob p={[0.52, 0.55, -0.1]} r={0.13} scale={[0.7, 1.1, 0.6]} color="#7a3a5a" amp={0.04} detail={3} emissive={0.06} />
      {/* البنكرياس والعفج */}
      <OrganicTube points={[[-0.12, 0.4, 0], [0.05, 0.4, 0.02], [0.25, 0.44, 0], [0.42, 0.5, -0.02]]} radii={[0.07, 0.07, 0.06, 0.05]} color="#e9b872" />
      <Tube pts={[[-0.14, 0.4, 0.05], [-0.2, 0.3, 0.08], [-0.16, 0.2, 0.08], [-0.05, 0.18, 0.06]]} r={0.03} color="#e8a7a0" opacity={0.95} emissive={0.05} seg={24} />
      {/* الكليتان والغدتان الكظريتان */}
      {[-1, 1].map((s) => (
        <group key={`kidney-${s}`}>
          <Blob p={[s * 0.3, 0.33, -0.16]} r={0.12} scale={[0.8, 1.2, 0.7]} color="#8c3b3b" amp={0.03} detail={3} emissive={0.05} />
          <Orb p={[s * 0.28, 0.5, -0.16]} r={0.045} scale={[1.2, 0.8, 0.8]} color="#f2c14e" emissive={0.1} seg={12} />
        </group>
      ))}
      {/* الأمعاء الدقيقة والغليظة والمثانة */}
      <Tube pts={smallIntestine} r={0.034} color="#e8a09a" opacity={0.96} emissive={0.04} seg={200} />
      <Tube pts={[[-0.38, -0.5, 0.08], [-0.4, -0.15, 0.1], [-0.38, 0.2, 0.1], [-0.2, 0.25, 0.14], [0.2, 0.25, 0.14], [0.38, 0.2, 0.1], [0.4, -0.15, 0.1], [0.36, -0.45, 0.08], [0.15, -0.62, 0.06]]} r={0.05} color="#c9856f" opacity={0.95} emissive={0.04} seg={120} />
      <Orb p={[0, -0.78, 0.1]} r={0.09} color="#f4c995" emissive={0.06} seg={16} />
    </group>
  );
}

/** نهاية حسية في الجلد: جسيم لمسي يتصل بليف حسي */
function SkinReceptor() {
  return (
    <group position={[1.17, -0.22, 0.12]}>
      <Orb r={0.05} scale={[1, 1.4, 1]} color="#f9a8d4" emissive={0.12} seg={16} />
      {[-0.03, 0, 0.03].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[PI / 2, 0, 0]}>
          <torusGeometry args={[0.052, 0.006, 6, 20]} />
          <meshBasicMaterial color="#fbcfe8" transparent opacity={0.8} />
        </mesh>
      ))}
      <Tube pts={[[0, -0.06, 0], [0.03, -0.04, -0.05], [0.08, -0.02, -0.12]]} r={0.012} color={K.sky} opacity={0.95} emissive={0.1} seg={14} />
    </group>
  );
}

/** عضو منفذ: عضلة بألياف ونهاية حركية */
function EffectorMuscle() {
  return (
    <group position={[-0.88, 0.8, 0.1]} rotation={[0, 0, 0.39]}>
      <Blob r={0.2} scale={[0.55, 1.9, 0.5]} color="#b5403d" amp={0.04} detail={3} emissive={0.08} />
      {[-0.06, -0.02, 0.02, 0.06].map((x) => (
        <Tube key={x} pts={[[x, -0.34, 0.09], [x * 1.2, 0, 0.11], [x, 0.34, 0.09]]} r={0.008} color="#e8847f" opacity={0.9} emissive={0.04} seg={14} />
      ))}
      <Cyl p={[0, 0.45, 0]} r={0.025} h={0.14} color="#e5e7eb" emissive={0.04} seg={10} />
      <Cyl p={[0, -0.45, 0]} r={0.025} h={0.14} color="#e5e7eb" emissive={0.04} seg={10} />
      <Orb p={[-0.05, 0.1, 0.12]} r={0.03} color="#fde047" emissive={0.2} seg={10} />
    </group>
  );
}

function Nerve({ pts, color = K.cyan, speed = 0.3, offset = 0, r = 0.035, rev = false }: { pts: V3[]; color?: string; speed?: number; offset?: number; r?: number; rev?: boolean }) {
  const curve = useMemo(() => mkCurve(pts), [pts]);
  return (
    <group>
      <Tube pts={pts} r={r} color={color} opacity={0.9} />
      <Traveler curve={curve} speed={speed} offset={offset} color={K.gold} size={0.075} rev={rev} />
    </group>
  );
}

function Mito({ p = [0, 0, 0], rot = [0, 0, 0], s = 1 }: { p?: V3; rot?: V3; s?: number }) {
  const cristae = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const x = -0.72 + i * 0.24;
    const z = 0.18 + 0.025 * Math.sin(i * 1.4);
    return [
      [x - 0.16, -0.12, z - 0.03],
      [x - 0.10, 0.05, z + 0.015],
      [x, 0.16 + 0.025 * Math.sin(i), z + 0.035],
      [x + 0.10, 0.045, z + 0.015],
      [x + 0.16, -0.13, z - 0.03],
    ] as V3[];
  }), []);
  return (
    <group position={p} rotation={rot} scale={s}>
      {/* Outer mitochondrial membrane: elongated, gently lobed profile. */}
      <mesh scale={[1.46, 0.76, 0.72]}>
        <sphereGeometry args={[0.62, 48, 32]} />
        <meshPhysicalMaterial color="#b94d68" roughness={0.36} metalness={0.025} clearcoat={0.72} clearcoatRoughness={0.2} />
      </mesh>
      {/* Inner membrane / intermembrane-space boundary. */}
      <mesh scale={[1.34, 0.64, 0.60]}>
        <sphereGeometry args={[0.62, 44, 28]} />
        <meshPhysicalMaterial color="#f5a0ad" roughness={0.44} transparent opacity={0.52} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {/* Matrix volume. */}
      <mesh scale={[1.22, 0.54, 0.51]}>
        <sphereGeometry args={[0.62, 40, 26]} />
        <meshPhysicalMaterial color="#7f294b" roughness={0.54} transparent opacity={0.52} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* Cristae are folds of the inner membrane, not separate rods. */}
      {cristae.map((pts, i) => (
        <group key={`crista-${i}`}>
          <OrganicTube points={pts} radii={[0.026, 0.032, 0.037, 0.032, 0.024]} color={i % 2 ? "#ffd0d7" : "#f9a8b8"} opacity={0.96} />
          <Tube pts={[pts[1], pts[2], pts[3]]} r={0.009} color="#fff1f2" opacity={0.72} emissive={0.08} seg={18} />
        </group>
      ))}
      <Swarm count={24} seed={83} size={0.025} colors={["#fde68a", "#fbbf24"]} region={inEllipsoid(0.72, 0.31, 0.28, 0.15)} shape="sphere" opacity={0.75} emissive={0.06} />
    </group>
  );
}

function Chloro({ p = [0, 0, 0], rot = [0, 0, 0], s = 1 }: { p?: V3; rot?: V3; s?: number }) {
  const stacks = useMemo(() => [-0.66, -0.22, 0.22, 0.66].map((x, i) => ({ x, phase: i * 0.55 })), []);
  const lamellae = useMemo(() => [
    [[-0.72, 0.18, 0.04], [-0.35, 0.20, 0.06], [0.02, 0.16, 0.05], [0.38, 0.20, 0.05], [0.72, 0.17, 0.02]],
    [[-0.72, -0.18, -0.05], [-0.35, -0.16, -0.06], [0.02, -0.20, -0.05], [0.38, -0.16, -0.05], [0.72, -0.19, -0.02]],
  ] as V3[][], []);
  return (
    <group position={p} rotation={rot} scale={s}>
      {/* Chloroplast envelope: two distinct membranes around the stroma. */}
      <mesh scale={[1.56, 0.82, 0.82]}>
        <sphereGeometry args={[0.62, 48, 32]} />
        <meshPhysicalMaterial color="#2f8f58" roughness={0.34} metalness={0.02} clearcoat={0.75} clearcoatRoughness={0.18} />
      </mesh>
      <mesh scale={[1.44, 0.70, 0.70]}>
        <sphereGeometry args={[0.62, 44, 28]} />
        <meshPhysicalMaterial color="#bbf7a3" roughness={0.42} transparent opacity={0.28} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <mesh scale={[1.36, 0.62, 0.62]}>
        <sphereGeometry args={[0.62, 40, 26]} />
        <meshPhysicalMaterial color="#166534" roughness={0.58} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* Grana: stacked thylakoid discs. */}
      {stacks.map((stack, i) => (
        <group key={`grana-${i}`} position={[stack.x, 0.0, Math.sin(stack.phase) * 0.08]}>
          {Array.from({ length: 6 }, (_, k) => (
            <mesh key={`disc-${k}`} position={[0, (k - 2.5) * 0.075, 0]} scale={[1, 1, 0.78]}>
              <cylinderGeometry args={[0.235 - Math.abs(k - 2.5) * 0.008, 0.235 - Math.abs(k - 2.5) * 0.008, 0.045, 28]} />
              <meshPhysicalMaterial color={k % 2 ? "#a3e635" : "#65a30d"} roughness={0.38} metalness={0.04} clearcoat={0.38} />
            </mesh>
          ))}
          <mesh position={[0, 0, 0]}>
            <torusGeometry args={[0.21, 0.012, 8, 28]} />
            <meshBasicMaterial color="#d9f99d" transparent opacity={0.58} />
          </mesh>
        </group>
      ))}
      {/* Stroma lamellae connect neighboring grana stacks. */}
      {lamellae.map((pts, i) => <OrganicTube key={`lamella-${i}`} points={pts} radii={[0.018, 0.022, 0.024, 0.022, 0.018]} color="#bef264" opacity={0.86} />)}
      <Swarm count={34} seed={67} size={0.028} colors={["#d9f99d", "#fef9c3", "#a3e635"]} region={inEllipsoid(1.05, 0.46, 0.46, 0.16)} shape="sphere" opacity={0.72} emissive={0.035} />
    </group>
  );
}

function Golgi({ p = [0, 0, 0], s = 1 }: { p?: V3; s?: number }) {
  return (
    <group position={p} scale={s}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0, i * 0.13 - 0.26, 0]} scale={[1 - i * 0.08, 1, 1 - i * 0.08]}>
          <sphereGeometry args={[0.55, 24, 8, 0, PI * 2, 0, 0.6]} />
          <Mat color={K.amber} opacity={0.85} emissive={0.8} double />
        </mesh>
      ))}
    </group>
  );
}

function ERough({ p = [0, 0, 0], s = 1 }: { p?: V3; s?: number }) {
  return (
    <group position={p} scale={s}>
      {[0, 1, 2, 3].map((i) => (
        <Orb key={i} p={[0, i * 0.17 - 0.25, 0]} r={0.6} scale={[1.2, 0.1, 0.8]} color={K.violet} opacity={0.6} emissive={0.7} />
      ))}
      <Swarm count={40} seed={4} size={0.04} colors={[K.white]} region={at(inBox(1.3, 0.7, 0.9), [0, 0, 0])} shape="sphere" />
    </group>
  );
}

function Nucleus3D({ p = [0, 0, 0], r = 0.6 }: { p?: V3; r?: number }) {
  return (
    <group position={p}>
      <Shell r={r} color={K.violet} opacity={0.3} wire={0.3} />
      <Orb p={[r * 0.2, 0.05, 0]} r={r * 0.28} color={K.pink} emissive={1} />
      <Swarm count={26} seed={9} size={r * 0.07} colors={[K.white]} region={onSphere(r * 1.02)} shape="sphere" />
    </group>
  );
}

function ATPSynthase({ p = [0, 0, 0], flip = false }: { p?: V3; flip?: boolean }) {
  const sgn = flip ? -1 : 1;
  return (
    <group position={p}>
      <Cyl r={0.2} h={0.5} color={K.sky} emissive={0.8} />
      <Cyl p={[0, -0.5 * sgn, 0]} r={0.05} h={0.55} color={K.white} />
      <Spin speed={1.6} p={[0, -0.95 * sgn, 0]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Orb key={i} p={[Math.cos((i * PI) / 3) * 0.2, 0, Math.sin((i * PI) / 3) * 0.2]} r={0.14} color={i % 2 ? K.gold : K.orange} seg={12} />
        ))}
      </Spin>
    </group>
  );
}

function Complex({ p, color, h = 0.5 }: { p: V3; color: string; h?: number }) {
  return <Blob p={p} r={0.24} scale={[1, h / 0.24, 1]} color={color} amp={0.1} detail={2} seed={Math.round(p[0] * 10)} />;
}

function Steroid({ p = [0, 0, 0], s = 1 }: { p?: V3; s?: number }) {
  const { atoms, bonds } = useMemo(() => {
    const R = 0.5;
    const pts: [number, number][] = [];
    const idx = new Map<string, number>();
    const add = (x: number, y: number) => {
      const k = `${x.toFixed(3)},${y.toFixed(3)}`;
      if (!idx.has(k)) {
        idx.set(k, pts.length);
        pts.push([x, y]);
      }
      return idx.get(k)!;
    };
    const edges = new Set<string>();
    const bonds: [number, number][] = [];
    const ring = (cx: number, cy: number, n: number, rad: number, startDeg: number) => {
      const ids: number[] = [];
      for (let k = 0; k < n; k++) {
        const a = ((startDeg + (360 / n) * k) * PI) / 180;
        ids.push(add(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad));
      }
      for (let k = 0; k < n; k++) {
        const i = ids[k];
        const j = ids[(k + 1) % n];
        const e = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!edges.has(e)) {
          edges.add(e);
          bonds.push([i, j]);
        }
      }
    };
    const w = Math.sqrt(3) * R;
    const cB: [number, number] = [w, 0];
    const cC: [number, number] = [cB[0] + w * Math.cos(PI / 3), cB[1] + w * Math.sin(PI / 3)];
    const rp = R / (2 * Math.sin(PI / 5));
    const apH = (Math.sqrt(3) / 2) * R;
    const apP = rp * Math.cos(PI / 5);
    const cD: [number, number] = [cC[0] + apH + apP, cC[1]];
    ring(0, 0, 6, R, 90);
    ring(cB[0], cB[1], 6, R, 90);
    ring(cC[0], cC[1], 6, R, 90);
    ring(cD[0], cD[1], 5, rp, 180 - 36);
    const cx = (0 + cD[0]) / 2;
    const cy = cC[1] / 2;
    const atoms: { p: V3; c: string }[] = pts.map(([x, y]) => ({ p: [x - cx, y - cy, 0], c: K.white }));
    // مجموعتا OH
    const lA = atoms[0 + 3]?.p ?? [0, 0, 0];
    const extraA: V3 = [lA[0] - 0.45, lA[1] - 0.2, 0];
    const topD = atoms.reduce((m, a) => (a.p[0] > m.p[0] ? a : m), atoms[0]);
    const extraD: V3 = [topD.p[0] + 0.4, topD.p[1] + 0.3, 0];
    const ai = atoms.length;
    atoms.push({ p: extraA, c: K.red }, { p: extraD, c: K.red });
    bonds.push([3, ai], [atoms.indexOf(topD), ai + 1]);
    return { atoms, bonds };
  }, []);
  return (
    <group position={p} scale={s}>
      {bonds.map(([i, j], k) => (
        <Bond key={k} a={atoms[i].p} b={atoms[j].p} r={0.035} />
      ))}
      {atoms.map((a, i) => (
        <Orb key={i} p={a.p} r={a.c === K.red ? 0.12 : 0.1} color={a.c} seg={12} />
      ))}
    </group>
  );
}

function makeCerebralSurface(phase: number) {
  // Dense geometry lets cortical gyri and sulci alter the actual mesh silhouette.
  const geometry = new THREE.SphereGeometry(1, 144, 112);
  const positions = geometry.attributes.position;
  const point = new THREE.Vector3();
  const foldCount = 11;

  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).normalize();
    const latitude = Math.asin(THREE.MathUtils.clamp(point.y, -1, 1));
    const longitude = Math.atan2(point.z, point.x);
    const cosLat = Math.max(0.22, Math.cos(latitude));

    // Broad anatomical volume: fuller frontal/temporal regions and a tapered occipital pole.
    const frontal = Math.exp(-Math.pow((point.x - 0.42) * 2.15, 2)) * 0.035;
    const temporal = Math.exp(-Math.pow((latitude + 0.28) * 2.8, 2)) * 0.025;
    const occipital = Math.exp(-Math.pow((point.x + 0.72) * 2.0, 2)) * 0.018;

    let gyri = 0;
    let sulci = 0;
    for (let fold = 0; fold < foldCount; fold++) {
      const band = (fold - (foldCount - 1) / 2) * 0.205;
      const center =
        band +
        0.34 * Math.sin(latitude * 3.7 + phase + fold * 0.77) +
        0.105 * Math.sin(latitude * 8.6 - phase * 0.6 + fold * 1.31);
      const delta = Math.atan2(Math.sin(longitude - center), Math.cos(longitude - center)) * cosLat;
      const ridgeWidth = 0.058 + 0.012 * Math.sin(fold * 1.7 + latitude * 4);
      const ridge = Math.exp(-Math.pow(delta / ridgeWidth, 2));
      const leftGroove = Math.exp(-Math.pow((delta - 0.078) / 0.031, 2));
      const rightGroove = Math.exp(-Math.pow((delta + 0.078) / 0.031, 2));
      const regional = 0.62 + 0.38 * Math.cos(latitude * 1.4 + fold * 0.43);
      gyri += ridge * 0.064 * regional;
      sulci += (leftGroove + rightGroove) * 0.019 * regional;
    }

    // Fine, low-amplitude folds break up the large ridges without a repeated stripe pattern.
    const microFolds =
      Math.sin(longitude * 23 + Math.sin(latitude * 9 + phase) * 2.1) *
      Math.sin(latitude * 17 - longitude * 4.3 + phase) * 0.009;
    const radius = 1 + frontal + temporal + occipital + gyri - sulci + microFolds;

    point.multiplyScalar(radius);
    point.x *= 1.08;
    point.y *= 0.91;
    point.z *= 0.92;
    positions.setXYZ(i, point.x, point.y, point.z);
  }

  geometry.computeVertexNormals();
  return geometry;
}

function makeCerebellarSurface() {
  // Cerebellar folia are modeled as dense alternating raised folds and narrow fissures.
  const geometry = new THREE.SphereGeometry(0.72, 112, 80);
  const positions = geometry.attributes.position;
  const point = new THREE.Vector3();

  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).normalize();
    const latitude = Math.asin(THREE.MathUtils.clamp(point.y, -1, 1));
    const longitude = Math.atan2(point.z, point.x);
    const foliaPhase =
      latitude * 52 +
      2.0 * Math.sin(longitude * 4.2) +
      0.65 * Math.sin(longitude * 9.1 - latitude * 6.5);
    const folia = Math.sin(foliaPhase);
    const fissure = Math.pow(Math.max(0, Math.cos(foliaPhase * 0.5)), 12);
    const subtleAsymmetry = 0.012 * Math.sin(longitude * 3 + latitude * 5);
    const radius = 1 + folia * 0.032 - fissure * 0.016 + subtleAsymmetry;
    point.multiplyScalar(radius);
    positions.setXYZ(i, point.x, point.y, point.z);
  }

  geometry.computeVertexNormals();
  return geometry;
}

let brainGeometryCache: { hemispheres: THREE.BufferGeometry[]; cerebellum: THREE.BufferGeometry } | null = null;
/** سطح الدماغ مكلف الحساب ويُستعمل في مشهدين، فيُبنى مرة واحدة ويُشارك بينهما */
function getBrainGeometries() {
  if (!brainGeometryCache) {
    brainGeometryCache = { hemispheres: [makeCerebralSurface(0.35), makeCerebralSurface(1.7)], cerebellum: makeCerebellarSurface() };
  }
  return brainGeometryCache;
}

/* ============================================================
 * الوحدة 1: التنظيم العصبي
 * ============================================================ */
function BrainAnatomy({ p = [0, 0, 0], scale = 1 }: { p?: V3; scale?: number }) {
  const { hemispheres, cerebellum } = getBrainGeometries();
  const sulci = useMemo(() => [-1, 1].flatMap((side) =>
    Array.from({ length: 15 }, (_, index) => {
      const points: V3[] = [];
      const offset = (index - 7) * 0.125;
      for (let step = 0; step <= 22; step++) {
        const u = step / 22;
        const y = 1.08 - u * 1.86;
        const x = side * (0.62 + offset + 0.075 * Math.sin(u * PI * 2.7 + index * 0.72) + 0.028 * Math.sin(u * PI * 7.2 + index));
        const nx = (x - side * 0.62) / 0.98;
        const ny = (y - 0.35) / 0.91;
        const surface = 1 - nx * nx - ny * ny;
        if (surface > 0.08) {
          const z = 0.84 * Math.sqrt(surface) + 0.035;
          points.push([x, y, z]);
        }
      }
      return points.length > 4 ? points : null;
    }),
  ).filter((path): path is V3[] => Boolean(path)), []);
  return (
    <group position={p} scale={scale}>
      {/* Cerebral hemispheres with shallow anatomical lobes and visible sulci */}
      {[-1, 1].map((side, index) => (
        <group key={side}>
          <mesh position={[side * 0.62, 0.35, 0]} scale={[0.98, 0.94, 0.88]} geometry={hemispheres[index]}>
            <meshPhysicalMaterial color={side < 0 ? "#b58ad8" : "#d2a0d9"} roughness={0.52} metalness={0.015} clearcoat={0.3} clearcoatRoughness={0.32} />
          </mesh>
          {sulci.filter((_, i) => Math.floor(i / 15) === (side < 0 ? 0 : 1)).map((pts, i) => (
            <Tube key={`${side}-${i}`} pts={pts} r={0.018 + (i % 3) * 0.002} color={i % 2 ? "#8659a9" : "#f1d3ed"} opacity={0.82} emissive={0.08} seg={42} />
          ))}
        </group>
      ))}
      {/* Cerebellum: folia and fissures are sculpted into the surface geometry itself. */}
      <mesh position={[0, -0.78, 0.12]} scale={[1.0, 0.48, 0.72]} geometry={cerebellum}>
        <meshPhysicalMaterial color="#9272bd" roughness={0.64} metalness={0.005} clearcoat={0.16} clearcoatRoughness={0.52} />
      </mesh>
      {/* Pons, medulla oblongata and upper spinal cord */}
      <Blob p={[0, -1.08, 0.22]} r={0.34} scale={[0.78, 0.58, 0.68]} color="#d29bba" opacity={0.96} amp={0.035} detail={3} emissive={0.06} />
      <mesh position={[0, -1.46, 0.18]} rotation={[0.18, 0, 0]} scale={[0.26, 0.55, 0.24]}>
        <capsuleGeometry args={[0.32, 0.75, 8, 24]} />
        <meshPhysicalMaterial color="#bd8aa8" roughness={0.55} clearcoat={0.2} />
      </mesh>
      <Tube pts={[[0, -1.82, 0.18], [0, -2.0, 0.18], [0, -2.18, 0.18]]} r={0.11} color="#e5b4ce" opacity={0.9} emissive={0.05} />
      {/* Midline fissure indicator */}
      <Tube pts={[[0, 1.05, 0.34], [0, 0.55, 0.57], [0, 0.0, 0.66], [0, -0.42, 0.55]]} r={0.012} color="#704a91" opacity={0.7} emissive={0.02} seg={32} />
    </group>
  );
}

function NervousSystemScene({ t }: SP) {
  const nerves = useMemo<V3[][]>(() => {
    const arm = (s: number): V3[] => [[0, 1.3, -0.2], [s * 0.5, 1.3, -0.1], [s * 1.0, 0.9, 0], [s * 1.2, 0.2, 0], [s * 1.25, -0.2, 0]];
    const leg = (s: number): V3[] => [[0, -0.35, -0.12], [s * 0.25, -1.0, 0], [s * 0.32, -1.8, 0], [s * 0.32, -2.5, 0]];
    const rib = (s: number): V3[] => [[0, 0.6, -0.2], [s * 0.6, 0.5, 0.1], [s * 0.95, 0.1, 0.2]];
    return [arm(1), arm(-1), leg(1), leg(-1), rib(1), rib(-1)];
  }, []);
  return (
    <group position={[0, -0.1, 0]}>
      <Body
        organs={
          <group>
            <BrainAnatomy p={[0, 2.15, 0.22]} scale={0.28} />
            <Tube pts={[[0, 1.8, -0.12], [0, 1.0, -0.2], [0, 0.2, -0.2], [0, -0.45, -0.12]]} r={0.07} color={K.white} emissive={1} />
            {nerves.map((n, i) => (
              <Nerve key={i} pts={n} color={t.secondary} speed={0.28 + (i % 3) * 0.05} offset={i * 0.17} rev={i % 2 === 1} />
            ))}
            <SkinReceptor />
            <EffectorMuscle />
          </group>
        }
      />
    </group>
  );
}

function SpinalCordScene({ t }: SP) {
  const sens = useMemo(() => mkCurve([[0.62, 0.98, 0], [0.95, 1.18, 0], [1.45, 1.1, 0], [1.9, 0.55, 0]]), []);
  const motor = useMemo(() => mkCurve([[0.9, -0.55, 0], [1.25, -0.7, 0], [1.65, -0.3, 0], [1.9, 0.45, 0]]), []);
  return (
    <group scale={0.95} position={[-0.9, 0, 0]} rotation={[0.5, -0.55, 0]}>
      <mesh rotation={[PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.15, 1.15, 2.2, 48]} />
        <Mat color="#efe3cf" opacity={0.5} emissive={0.06} double />
      </mesh>
      <SpinalGrayMatter color="#a98fae" depth={2.25} />
      <Cyl p={[0, 0, 0]} rot={[PI / 2, 0, 0]} r={0.05} h={2.3} color={K.cyan} emissive={0.5} seg={10} />
      {/* الجذر الخلفي (حسي) والعقدة الشوكية */}
      <Tube pts={[[0.62, 0.98, 0], [0.95, 1.18, 0], [1.45, 1.1, 0], [1.9, 0.55, 0]]} r={0.05} color={K.sky} />
      <Orb p={[1.15, 1.22, 0]} r={0.13} scale={[1.5, 1, 1]} color={K.sky} emissive={1} />
      {/* الجذر الأمامي (حركي) */}
      <Tube pts={[[0.9, -0.55, 0], [1.25, -0.7, 0], [1.65, -0.3, 0], [1.9, 0.45, 0]]} r={0.05} color={K.orange} />
      {/* العصب الشوكي المختلط */}
      <Tube pts={[[1.9, 0.5, 0], [2.5, 0.48, 0], [3.1, 0.42, 0]]} r={0.1} color={K.white} emissive={0.9} />
      <Traveler curve={sens} speed={0.3} color={K.sky} size={0.06} rev />
      <Traveler curve={sens} speed={0.3} offset={0.5} color={K.sky} size={0.06} rev />
      <Traveler curve={motor} speed={0.3} color={K.orange} size={0.06} />
      <Traveler curve={motor} speed={0.3} offset={0.5} color={K.orange} size={0.06} />
    </group>
  );
}

function NeuronScene({ t }: SP) {
  const dendrites = useMemo(() => {
    const rand = rng(20261214);
    const out: { pts: V3[]; r: number }[] = [];
    const dirs: V3[] = [
      [-1, 0.95, 0.12], [-0.98, -0.82, 0.28], [-0.78, 0.28, -0.8],
      [-0.55, -0.42, 1], [-0.24, 1, -0.55], [-0.36, -1, -0.42],
      [-0.9, 0.02, 0.75], [-0.68, 0.72, -0.36],
    ];
    dirs.forEach((direction, i) => growTree(rand, new THREE.Vector3(-2.02, 0.02, 0), new THREE.Vector3(...direction).normalize(), 0.62 + (i % 3) * 0.06, 2, 0.034, out));
    return out;
  }, []);
  const axonPoints = useMemo(() => [
    [-1.52, -0.08, 0.05], [-1.22, -0.16, 0.06], [-0.72, -0.21, 0.045],
    [0.05, -0.12, 0.02], [0.82, 0.02, 0], [1.65, 0.07, -0.02], [2.52, 0.0, 0.02],
  ] as V3[], []);
  const axon = useMemo(() => mkCurve(axonPoints), [axonPoints]);
  const myelin = useMemo(() => {
    const len = axon.getLength();
    return Array.from({ length: 7 }, (_, i) => {
      const u = 0.105 + i * 0.125;
      const point = axon.getPointAt(u);
      const tangent = axon.getTangentAt(u).normalize();
      const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      return { p: a3(point), q: quaternion, h: len * 0.102 };
    });
  }, [axon]);
  const terminalBranches = useMemo(() => [
    [[2.5, 0.0, 0.02], [2.82, 0.42, 0.12], [3.26, 0.68, 0.1]],
    [[2.5, 0.0, 0.02], [2.98, -0.12, 0.1], [3.42, -0.2, 0.12]],
    [[2.5, 0.0, 0.02], [2.82, -0.52, -0.08], [3.22, -0.8, -0.1]],
    [[3.0, 0.42, 0.1], [3.3, 0.34, 0.15], [3.55, 0.42, 0.15]],
    [[2.98, -0.52, -0.08], [3.26, -0.46, -0.12], [3.53, -0.56, -0.1]],
  ] as V3[][], []);
  return (
    <group position={[-0.42, 0.05, 0]}>
      {/* Dendrites taper toward distal branches rather than appearing as equal-thickness wires. */}
      {dendrites.map((branch, i) => (
        <OrganicTube key={`dendrite-${i}`} points={branch.pts} radii={[branch.r, branch.r * 0.68, branch.r * 0.28]} color={i % 3 === 0 ? t.glow : t.secondary} opacity={0.94} />
      ))}
      {/* Dendritic spines / receiving sites around the arbor. */}
      {dendrites.filter((_, i) => i % 3 === 0).map((branch, i) => (
        <Orb key={`spine-${i}`} p={branch.pts[2]} r={0.045} color="#f0abfc" emissive={0.18} seg={10} />
      ))}
      {/* Soma, membrane and cytoplasm. */}
      <Blob p={[-2.02, 0, 0]} r={0.6} scale={[1.12, 0.96, 0.9]} color={t.primary} amp={0.055} freq={4.4} seed={44} detail={5} emissive={0.22} />
      <Shell p={[-2.02, 0, 0]} r={0.59} scale={[1.12, 0.96, 0.9]} color={t.glow} opacity={0.075} wire={0.11} />
      <Blob p={[-1.99, 0.02, 0.38]} r={0.245} scale={[1.0, 0.92, 0.7]} color="#6d45a5" amp={0.035} freq={5} seed={9} detail={4} emissive={0.3} />
      <Orb p={[-1.98, 0.02, 0.56]} r={0.078} color="#f5d0fe" emissive={0.3} seg={20} />
      {/* Nissl substance as small rough granules in the soma. */}
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * PI * 2;
        const radius = 0.29 + (i % 3) * 0.035;
        return <Blob key={`nissl-${i}`} p={[-2.02 + Math.cos(a) * radius, Math.sin(a) * radius * 0.72, 0.3]} r={0.045} scale={[1.4, 0.72, 0.65]} color={i % 2 ? "#b9a0df" : "#d8c4ef"} amp={0.08} detail={1} emissive={0.08} />;
      })}
      {/* Axon hillock and initial segment. */}
      <OrganicTube points={[[-1.58, -0.08, 0.06], [-1.42, -0.13, 0.05], [-1.25, -0.17, 0.05]]} radii={[0.14, 0.105, 0.075]} color="#f0abfc" opacity={0.95} />
      <OrganicTube points={axonPoints} radii={[0.075, 0.07, 0.067, 0.064, 0.06, 0.055, 0.05]} color={t.glow} opacity={0.98} />
      {/* Myelin internodes separated by visible nodes of Ranvier. */}
      {myelin.map((segment, i) => (
        <group key={`myelin-${i}`} position={segment.p} quaternion={segment.q}>
          <mesh>
            <capsuleGeometry args={[0.145, segment.h, 10, 28]} />
            <meshPhysicalMaterial color={i % 2 ? "#dbeafe" : "#bfdbfe"} roughness={0.25} metalness={0.035} clearcoat={0.82} clearcoatRoughness={0.14} transparent opacity={0.86} />
          </mesh>
          <mesh position={[0, segment.h * 0.5 + 0.13, 0]}>
            <torusGeometry args={[0.145, 0.012, 8, 28]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.75} />
          </mesh>
          <mesh position={[0, -segment.h * 0.5 - 0.13, 0]}>
            <torusGeometry args={[0.145, 0.012, 8, 28]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.75} />
          </mesh>
        </group>
      ))}
      {/* Terminal arbor with synaptic boutons. */}
      {terminalBranches.map((points, i) => (
        <group key={`terminal-${i}`}>
          <OrganicTube points={points} radii={[0.042, 0.032, 0.024]} color={t.secondary} opacity={0.96} />
          <mesh position={points[points.length - 1]} scale={[1.0, 0.78, 0.82]}>
            <sphereGeometry args={[0.12, 18, 14]} />
            <meshPhysicalMaterial color="#fb923c" roughness={0.32} clearcoat={0.55} emissive="#7c2d12" emissiveIntensity={0.08} />
          </mesh>
        </group>
      ))}
      {/* Traveling action-potential pulses. */}
      <Traveler curve={axon} speed={0.24} size={0.1} color="#fde047" />
      <Traveler curve={axon} speed={0.24} offset={0.42} size={0.08} color="#fef08a" />
      <Traveler curve={axon} speed={0.24} offset={0.78} size={0.065} color="#fff7ae" />
    </group>
  );
}

function SynapseScene({ t }: SP) {
  const paths = useMemo(() => [
    mkCurve([[-1.25, 0.48, 0.22], [-0.98, 0.05, 0.38], [-0.72, -0.48, 0.25]]),
    mkCurve([[-0.35, 0.45, 0.2], [-0.18, 0.02, 0.36], [-0.06, -0.48, 0.24]]),
    mkCurve([[0.52, 0.42, 0.2], [0.62, 0.0, 0.38], [0.82, -0.48, 0.25]]),
    mkCurve([[1.15, 0.36, 0.18], [1.22, -0.02, 0.34], [1.35, -0.48, 0.22]]),
  ], []);
  const receptors: V3[] = [[-1.45, -0.72, 0.42], [-0.95, -0.72, 0.44], [-0.45, -0.72, 0.43], [0.05, -0.72, 0.44], [0.55, -0.72, 0.43], [1.05, -0.72, 0.44], [1.52, -0.72, 0.4]];
  const vesicles: V3[] = useMemo(() => Array.from({ length: 22 }, (_, i) => {
    const p = fib(22, i, 1);
    return [p[0] * 1.22, 1.28 + p[1] * 0.34, p[2] * 0.62] as V3;
  }), []);
  return (
    <group position={[0, -0.52, 0]}>
      {/* Presynaptic axon terminal: expanded bouton with a clearly bounded membrane */}
      <Blob p={[0, 1.18, 0]} r={1.0} scale={[1.72, 0.82, 0.94]} color="#c87955" opacity={0.9} amp={0.045} freq={4.2} seed={3} detail={5} emissive={0.07} />
      <Shell p={[0, 1.18, 0]} r={1.0} scale={[1.72, 0.82, 0.94]} color="#fb9b74" opacity={0.1} wire={0.03} />
      {/* Synaptic vesicles with membranes and neurotransmitter cargo */}
      {vesicles.map((p, i) => (
        <group key={`vesicle-${i}`} position={p}>
          <mesh>
            <sphereGeometry args={[0.13, 18, 14]} />
            <meshPhysicalMaterial color="#fbbf82" roughness={0.35} transparent opacity={0.65} clearcoat={0.45} />
          </mesh>
          <Orb p={[0, 0, 0.055]} r={0.055} color={i % 3 ? K.gold : K.orange} emissive={0.35} seg={10} />
          <Orb p={[0.045, 0.025, -0.035]} r={0.028} color="#fff1c2" emissive={0.25} seg={8} />
        </group>
      ))}
      {/* Active-zone calcium channels and docking complexes */}
      {[-1.1, -0.55, 0, 0.55, 1.1].map((x, i) => (
        <group key={`ca-channel-${i}`} position={[x, 0.48, 0.54]}>
          <Cyl r={0.07} h={0.28} color={K.cyan} emissive={0.35} seg={12} />
          <mesh rotation={[PI / 2, 0, 0]}><torusGeometry args={[0.105, 0.018, 7, 18]} /><meshBasicMaterial color="#a5f3fc" transparent opacity={0.65} /></mesh>
        </group>
      ))}
      <Tube pts={[[-1.55, 0.44, 0.48], [-0.8, 0.4, 0.56], [0, 0.4, 0.58], [0.8, 0.4, 0.56], [1.55, 0.44, 0.48]]} r={0.035} color="#f9c08d" opacity={0.85} emissive={0.08} seg={54} />
      {/* Synaptic cleft and postsynaptic membrane */}
      <RoundedPrism p={[0, -0.93, 0]} size={[4.45, 0.26, 2.45]} radius={0.16} color="#73c1d3" opacity={0.34} />
      <Tube pts={[[-2.2, -0.77, 0.05], [-1.0, -0.8, 0.12], [0, -0.78, 0.1], [1.1, -0.8, 0.12], [2.2, -0.77, 0.05]]} r={0.035} color="#bae6fd" opacity={0.85} emissive={0.08} seg={72} />
      {receptors.map((p, i) => (
        <group key={`receptor-${i}`} position={p}>
          <Cyl p={[0, 0.12, 0]} r={0.075} h={0.3} color={i % 2 ? K.green : K.lime} emissive={0.26} seg={12} />
          <Orb p={[0, 0.29, 0]} r={0.11} scale={[1.1, 0.5, 0.9]} color="#bef264" emissive={0.16} />
          <Tube pts={[[-0.08, -0.04, 0], [0, -0.15, 0], [0.08, -0.04, 0]]} r={0.014} color="#d9f99d" opacity={0.8} emissive={0.04} />
        </group>
      ))}
      {/* Neurotransmitter molecules cross the cleft towards receptors */}
      {paths.map((curve, i) => (
        <group key={`release-${i}`}>
          <Tube pts={[[-1.25 + i * 0.82, 0.44, 0.42], [-1.12 + i * 0.78, 0.05, 0.45], [-0.95 + i * 0.75, -0.5, 0.43]]} r={0.012} color={K.gold} opacity={0.22} emissive={0.02} seg={28} />
          <Traveler curve={curve} speed={0.25} offset={i * 0.19} color={t.glow} size={0.065} />
        </group>
      ))}
      <Swarm count={28} seed={81} size={0.045} colors={[K.gold, K.orange, "#fde68a"]} region={at(inEllipsoid(1.85, 0.24, 0.78), [0, -0.14, 0.18])} shape="sphere" opacity={0.94} emissive={0.14} />
    </group>
  );
}

function MolecularSynapseScene() {
  const vesicles = useMemo(() => Array.from({ length: 18 }, (_, i) => {
    const a = i * 2.399963;
    const radius = 0.18 + (i % 4) * 0.075;
    return [Math.cos(a) * radius * 1.9, 1.2 + Math.sin(a) * radius * 0.78, Math.sin(a * 1.4) * 0.48] as V3;
  }), []);
  const calciumPath = useMemo(() => mkCurve([[1.05, 2.35, 0.42], [1.05, 1.65, 0.42], [1.0, 0.92, 0.42], [0.95, 0.45, 0.42]]), []);
  const transmitterPaths = useMemo(() => [-1.1, -0.35, 0.4, 1.1].map((x) => mkCurve([
    [x, 0.38, 0.32], [x + 0.08, -0.02, 0.38], [x + 0.16, -0.48, 0.36], [x + 0.2, -0.92, 0.32],
  ])), []);
  const receptorXs = [-1.55, -0.92, -0.28, 0.38, 1.02, 1.58];
  return (
    <group position={[0, 0.02, 0]}>
      {/* Presynaptic bouton with a distinct membrane and vesicle pool. */}
      <Blob p={[-0.05, 1.35, 0]} r={1.0} scale={[1.82, 0.78, 0.88]} color="#bf765c" opacity={0.88} amp={0.045} freq={4.2} seed={141} detail={5} emissive={0.06} />
      <Shell p={[-0.05, 1.35, 0]} r={1.0} scale={[1.82, 0.78, 0.88]} color="#f5b08b" opacity={0.08} wire={0.02} />
      {vesicles.map((point, i) => (
        <group key={`synaptic-vesicle-${i}`} position={point}>
          <mesh>
            <sphereGeometry args={[0.135, 18, 14]} />
            <meshPhysicalMaterial color="#fed7aa" roughness={0.28} metalness={0.02} transparent opacity={0.54} clearcoat={0.8} clearcoatRoughness={0.16} side={THREE.DoubleSide} />
          </mesh>
          <mesh scale={[0.68, 0.68, 0.68]}>
            <sphereGeometry args={[0.135, 14, 10]} />
            <meshPhysicalMaterial color="#f59e0b" roughness={0.42} transparent opacity={0.4} />
          </mesh>
          <Swarm count={4} seed={i + 150} size={0.022} colors={["#fde68a", "#fb923c"]} region={inEllipsoid(0.07, 0.07, 0.07)} shape="sphere" opacity={0.95} emissive={0.08} />
        </group>
      ))}
      {/* Active-zone membrane and voltage-gated calcium channels. */}
      <RoundedPrism p={[0, 0.38, 0]} size={[4.25, 0.18, 2.35]} radius={0.1} color="#e7a17d" opacity={0.22} />
      {[-1.25, -0.62, 0.02, 0.66, 1.3].map((x, i) => (
        <group key={`calcium-channel-${i}`} position={[x, 0.35, 0.48]}>
          <Cyl r={0.095} h={0.34} color="#22d3ee" emissive={0.28} seg={16} />
          <Cyl p={[0, 0.18, 0]} r={0.135} h={0.055} color="#a5f3fc" emissive={0.18} seg={18} />
          <Orb p={[0, 0.22, 0]} r={0.05} color="#ecfeff" emissive={0.22} seg={10} />
        </group>
      ))}
      <Traveler curve={calciumPath} speed={0.22} color="#67e8f9" size={0.075} />
      <Traveler curve={calciumPath} speed={0.22} offset={0.48} color="#a5f3fc" size={0.06} />
      {/* One vesicle is shown docking and fusing with the presynaptic membrane. */}
      <Shell p={[-1.35, 0.54, 0.2]} r={0.23} color="#fbbf24" opacity={0.18} wire={0.04} />
      <Tube pts={[[-1.56, 0.43, 0.25], [-1.48, 0.26, 0.29], [-1.34, 0.2, 0.29], [-1.2, 0.34, 0.26]]} r={0.022} color="#fde68a" opacity={0.9} emissive={0.12} seg={28} />
      {/* Synaptic cleft between presynaptic and postsynaptic membranes. */}
      <RoundedPrism p={[0, -0.82, 0]} size={[4.45, 0.25, 2.45]} radius={0.12} color="#38bdf8" opacity={0.14} />
      <RoundedPrism p={[0, -1.47, 0]} size={[4.25, 0.2, 2.35]} radius={0.1} color="#4ea7bd" opacity={0.24} />
      {/* Ligand-gated receptors in the postsynaptic membrane. */}
      {receptorXs.map((x, i) => (
        <group key={`post-receptor-${i}`} position={[x, -1.12, 0.46]}>
          <Blob r={0.15} scale={[0.82, 1.7, 0.78]} color={i % 2 ? "#86efac" : "#a3e635"} amp={0.04} detail={2} emissive={0.08} />
          <Cyl p={[0, -0.12, 0]} r={0.042} h={0.35} color="#ecfccb" emissive={0.12} seg={10} />
          <Orb p={[0, 0.16, 0]} r={0.095} scale={[1.15, 0.7, 0.88]} color="#bef264" emissive={0.12} />
        </group>
      ))}
      {/* Acetylcholine molecules cross the cleft towards receptors. */}
      {transmitterPaths.map((curve, i) => (
        <group key={`acetylcholine-${i}`}>
          <Traveler curve={curve} speed={0.2} offset={i * 0.19} color="#fde047" size={0.06} />
          <Traveler curve={curve} speed={0.2} offset={i * 0.19 + 0.46} color="#fef3c7" size={0.045} />
        </group>
      ))}
      {Array.from({ length: 9 }, (_, i) => {
        const x = -1.55 + i * 0.38;
        return (
          <Bob key={`ach-${i}`} p={[x, -0.48 + Math.sin(i * 1.3) * 0.08, 0.3]} amp={0.045} speed={1.1} phase={i * 0.4}>
            <Orb r={0.065} color="#facc15" emissive={0.1} seg={10} />
            <Orb p={[0.09, 0.04, 0]} r={0.048} color="#60a5fa" emissive={0.08} seg={10} />
            <Bond a={[0, 0, 0]} b={[0.09, 0.04, 0]} r={0.018} color="#e2e8f0" opacity={0.8} />
          </Bob>
        );
      })}
    </group>
  );
}

/* ============================================================
 * الوحدة 2: التنظيم الهرموني
 * ============================================================ */
function OrganismHormoneScene({ t }: SP) {
  const vessel: V3[] = [[0, 1.4, 0.14], [0.6, 1.0, 0.16], [0.62, 0.2, 0.16], [0.22, -0.3, 0.16], [-0.3, 0.2, 0.16], [-0.62, 0.9, 0.16]];
  const c = useMemo(() => mkCurve([...vessel, vessel[0]], true), []);  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group position={[0, -0.1, 0]}>
      <Body
        organs={
          <group>
            <TorsoOrgans />
            <Tube pts={[...vessel, vessel[0]]} closed r={0.025} color={K.red} opacity={0.85} />
            {[0, 0.2, 0.4, 0.6, 0.8].map((o, i) => (
              <Traveler key={o} curve={c} speed={0.12} offset={o} color={i % 2 ? t.glow : K.cyan} size={0.07} />
            ))}
          </group>
        }
      />
    </group>
  );
}

function PancreasScene() {
  const duct: V3[] = [[-2.35, 0.1, 0], [-1.65, 0.0, 0.04], [-0.8, -0.04, 0.05], [0.05, 0.0, 0.04], [0.92, 0.23, 0.03], [1.72, 0.52, 0.02]];
  const gland: V3[] = [[-2.5, 0.1, 0], [-1.8, 0.0, 0], [-1.0, -0.03, 0], [-0.2, 0.02, 0], [0.7, 0.2, 0], [1.55, 0.46, 0], [2.0, 0.52, 0]];
  const curve = useMemo(() => mkCurve(duct), []);
  const tissueRegion: Region = useMemo(() => (r) => {
    const u = 0.025 + r() * 0.95;
    const center = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const offset = dirOf(r);
    offset.addScaledVector(tangent, -offset.dot(tangent)).normalize();
    const radius = 0.18 + 0.17 * Math.sin(u * PI) + r() * 0.07;
    return center.addScaledVector(offset, radius).add(new THREE.Vector3(0, 0, (r() - 0.5) * 0.12));
  }, [curve]);
  const branches = useMemo(() => [
    [[-1.7, 0.0, 0.08], [-1.25, 0.35, 0.12], [-0.72, 0.42, 0.12]],
    [[-0.85, -0.02, 0.08], [-0.35, -0.38, 0.12], [0.25, -0.44, 0.12]],
    [[0.08, 0.08, 0.08], [0.45, 0.48, 0.12], [1.0, 0.68, 0.1]],
    [[0.8, 0.26, 0.08], [1.22, -0.06, 0.1], [1.7, -0.02, 0.1]],
  ] as V3[][], []);
  const islets = [
    { p: [-1.25, 0.22, 0.42] as V3, c: "#60a5fa" },
    { p: [-0.12, -0.26, 0.46] as V3, c: "#a78bfa" },
    { p: [1.08, 0.42, 0.37] as V3, c: "#38bdf8" },
  ];
  return (
    <group position={[0, -0.08, 0]}>
      {/* Exocrine gland: continuous tapered lobulated body, not a stack of spheres */}
      <OrganicTube points={gland} radii={[0.18, 0.26, 0.31, 0.34, 0.39, 0.48, 0.56]} color="#c96f83" />
      <OrganicTube points={gland.map(([x, y, z]) => [x, y + 0.012, z + 0.025] as V3)} radii={[0.17, 0.25, 0.30, 0.33, 0.38, 0.47, 0.55]} color="#e39aa6" opacity={0.26} />
      {/* Acinar lobules and fine connective-tissue texture */}
      <Swarm count={185} seed={34} size={0.055} colors={["#f2b7bd", "#d98798", "#e9a6ad", "#bb667d"]} region={tissueRegion} shape="sphere" opacity={0.94} emissive={0.06} />
      {/* Main pancreatic duct and branching ducts */}
      <Tube pts={duct} r={0.065} color="#f8d9a0" opacity={0.96} emissive={0.22} seg={90} />
      {branches.map((path, i) => <Tube key={`duct-${i}`} pts={path} r={0.026} color="#ffe4b5" opacity={0.88} emissive={0.12} seg={34} />)}
      <Traveler curve={curve} speed={0.12} color="#fff0c2" size={0.075} />
      <Traveler curve={curve} speed={0.12} offset={0.48} color="#fff0c2" size={0.06} />
      {/* Islets of Langerhans embedded within the exocrine tissue */}
      {islets.map((islet, index) => (
        <group key={`islet-${index}`} position={islet.p}>
          <Shell r={0.31} color={islet.c} opacity={0.13} wire={0.08} />
          <Orb r={0.21} color={islet.c} opacity={0.2} emissive={0.15} />
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * PI * 2;
            return <Orb key={i} p={[Math.cos(a) * 0.18, Math.sin(a) * 0.16, 0.13]} r={0.065} color={i % 3 === 0 ? "#fb7185" : "#60a5fa"} emissive={0.16} seg={12} />;
          })}
        </group>
      ))}
      {/* Peripancreatic vessels */}
      <Tube pts={[[-2.0, -0.46, 0.24], [-0.8, -0.58, 0.28], [0.25, -0.4, 0.3], [1.5, -0.06, 0.28]]} r={0.035} color="#b91c1c" opacity={0.72} emissive={0.12} />
    </group>
  );
}

function IsletCellPopulation({ cells, membraneColor, nucleusColor, granuleColor, seed }: {
  cells: { p: V3; r: number }[];
  membraneColor: string;
  nucleusColor: string;
  granuleColor: string;
  seed: number;
}) {
  const bodyRef = useRef<THREE.InstancedMesh>(null!);
  const nucleusRef = useRef<THREE.InstancedMesh>(null!);
  const granuleRef = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const rand = rng(seed);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const rotation = new THREE.Euler();
    const bodyScale = new THREE.Vector3();
    const nucleusScale = new THREE.Vector3();
    const granuleScale = new THREE.Vector3();
    const position = new THREE.Vector3();
    const count = cells.length;
    for (let i = 0; i < count; i++) {
      const cell = cells[i];
      position.set(...cell.p);
      rotation.set(rand() * 0.35, rand() * Math.PI * 2, rand() * 0.25);
      quaternion.setFromEuler(rotation);
      bodyScale.set(cell.r * 1.22, cell.r * 0.94, cell.r * 0.82);
      matrix.compose(position, quaternion, bodyScale);
      bodyRef.current.setMatrixAt(i, matrix);

      const nucleusPosition = position.clone().add(new THREE.Vector3((rand() - 0.5) * cell.r * 0.3, (rand() - 0.5) * cell.r * 0.2, cell.r * 0.24));
      nucleusScale.set(cell.r * 0.28, cell.r * 0.24, cell.r * 0.22);
      matrix.compose(nucleusPosition, quaternion, nucleusScale);
      nucleusRef.current.setMatrixAt(i, matrix);

      for (let g = 0; g < 3; g++) {
        const a = rand() * Math.PI * 2;
        const rr = cell.r * (0.28 + rand() * 0.34);
        const granulePosition = position.clone().add(new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr, (rand() - 0.5) * cell.r * 0.6));
        granuleScale.setScalar(cell.r * (0.075 + rand() * 0.035));
        matrix.compose(granulePosition, quaternion, granuleScale);
        granuleRef.current.setMatrixAt(i * 3 + g, matrix);
      }
    }
    bodyRef.current.instanceMatrix.needsUpdate = true;
    nucleusRef.current.instanceMatrix.needsUpdate = true;
    granuleRef.current.instanceMatrix.needsUpdate = true;
  }, [cells, seed]);
  return (
    <>
      <instancedMesh ref={bodyRef} args={[undefined, undefined, cells.length]}>
        <sphereGeometry args={[1, 18, 14]} />
        <meshPhysicalMaterial color={membraneColor} roughness={0.42} metalness={0.015} clearcoat={0.38} />
      </instancedMesh>
      <instancedMesh ref={nucleusRef} args={[undefined, undefined, cells.length]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshPhysicalMaterial color={nucleusColor} roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={granuleRef} args={[undefined, undefined, cells.length * 3]}>
        <sphereGeometry args={[1, 8, 7]} />
        <meshStandardMaterial color={granuleColor} roughness={0.38} emissive={granuleColor} emissiveIntensity={0.07} />
      </instancedMesh>
    </>
  );
}

function IsletScene() {
  const alphaCells = useMemo(() => {
    const rand = rng(1701);
    return Array.from({ length: 28 }, () => {
      const direction = dirOf(rand);
      const radius = 0.82 + rand() * 0.25;
      return { p: a3(direction.multiplyScalar(radius)), r: 0.105 + rand() * 0.02 };
    });
  }, []);
  const betaCells = useMemo(() => {
    const rand = rng(1702);
    return Array.from({ length: 48 }, () => {
      const direction = dirOf(rand);
      const radius = 0.12 + Math.cbrt(rand()) * 0.72;
      return { p: a3(direction.multiplyScalar(radius)), r: 0.105 + rand() * 0.022 };
    });
  }, []);
  const capillaries = useMemo(() => [
    [[-1.08, 0.62, 0.12], [-0.78, 0.25, 0.45], [-0.2, 0.35, 0.58], [0.42, 0.12, 0.48], [1.05, -0.22, 0.1]],
    [[-0.96, -0.52, 0.05], [-0.58, -0.82, 0.35], [0.0, -0.58, 0.58], [0.62, -0.66, 0.32], [1.08, -0.28, 0.05]],
    [[-0.3, 1.1, 0.08], [-0.14, 0.65, 0.46], [0.1, 0.12, 0.62], [0.26, -0.42, 0.48], [0.1, -1.05, 0.06]],
    [[-1.06, 0.05, -0.2], [-0.48, 0.4, -0.48], [0.2, 0.44, -0.55], [0.84, 0.12, -0.35]],
    [[-0.85, -0.08, 0.52], [-0.28, 0.12, 0.68], [0.32, -0.12, 0.66], [0.9, 0.0, 0.42]],
  ] as V3[][], []);
  const capillaryCurves = useMemo(() => capillaries.map((path) => mkCurve(path)), [capillaries]);
  return (
    <group>
      {/* Islet capsule / delicate connective-tissue boundary. */}
      <mesh scale={[1.3, 1.12, 0.94]}>
        <sphereGeometry args={[1, 56, 44]} />
        <meshPhysicalMaterial color="#f8d8b8" roughness={0.48} transparent opacity={0.055} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Shell r={1.3} scale={[1.0, 0.88, 0.74]} color="#fbbf86" opacity={0.07} wire={0.055} />
      {/* Beta cells dominate the central region; alpha cells are represented around the periphery. */}
      <IsletCellPopulation cells={betaCells} membraneColor="#75b9e8" nucleusColor="#1e3a8a" granuleColor="#bfdbfe" seed={1702} />
      <IsletCellPopulation cells={alphaCells} membraneColor="#f59b8d" nucleusColor="#7f1d1d" granuleColor="#fecaca" seed={1701} />
      {/* Dense capillary network passes between endocrine cells. */}
      {capillaries.map((path, i) => (
        <group key={`capillary-${i}`}>
          <OrganicTube points={path} radii={[0.022, 0.027, 0.031, 0.026, 0.02]} color={i % 2 ? "#3b82f6" : "#dc5555"} opacity={0.92} />
          <Traveler curve={capillaryCurves[i]} speed={0.07} offset={i * 0.17} color={i % 2 ? "#bfdbfe" : "#fecaca"} size={0.052} />
          <Traveler curve={capillaryCurves[i]} speed={0.07} offset={i * 0.17 + 0.5} color={i % 2 ? "#bfdbfe" : "#fecaca"} size={0.045} />
        </group>
      ))}
      {/* Hormonal secretion into the capillary bed. */}
      <OrganicTube points={[[0.82, 0.78, 0.15], [1.35, 0.98, 0.15], [1.85, 1.13, 0.15]]} radii={[0.04, 0.045, 0.03]} color="#dc5555" opacity={0.9} />
      <OrganicTube points={[[-0.84, -0.88, 0.12], [-1.28, -1.12, 0.12], [-1.85, -1.2, 0.12]]} radii={[0.04, 0.045, 0.03]} color="#3b82f6" opacity={0.9} />
    </group>
  );
}

function EndocrineCell({ p, membrane, granule, seed, count = 48 }: { p: V3; membrane: string; granule: string; seed: number; count?: number }) {
  const receptors = useMemo(() => Array.from({ length: 18 }, (_, i) => fib(18, i, 1.02)), []);
  return (
    <group position={p}>
      <mesh scale={[1.0, 0.9, 0.82]}>
        <sphereGeometry args={[1, 48, 36]} />
        <meshPhysicalMaterial color={membrane} roughness={0.42} metalness={0.02} transparent opacity={0.2} clearcoat={0.5} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Shell r={0.98} scale={[1.0, 0.9, 0.82]} color={membrane} opacity={0.1} wire={0.075} />
      <Blob p={[0.02, 0.0, -0.02]} r={0.76} scale={[0.9, 0.78, 0.68]} color={membrane} opacity={0.18} amp={0.035} detail={3} seed={seed} emissive={0.04} />
      <Nucleus3D p={[-0.27, 0.26, 0.25]} r={0.31} />
      <ERough p={[0.38, 0.22, 0.04]} s={0.46} />
      <Golgi p={[0.42, -0.34, 0.25]} s={0.38} />
      <Mito p={[-0.47, -0.43, 0.2]} s={0.48} rot={[0, 0, 0.45]} />
      <Mito p={[0.35, 0.55, -0.15]} s={0.34} rot={[0, 0, -0.4]} />
      <Swarm count={count} seed={seed + 40} size={0.052} colors={[granule]} region={at(inEllipsoid(0.68, 0.58, 0.52, 0.28), [0.0, -0.02, 0.04])} shape="sphere" opacity={0.95} emissive={0.16} />
      {receptors.map((normal, i) => (
        <OnSphere key={`receptor-${i}`} n={normal} R={0.94}>
          <Cyl p={[0, 0.055, 0]} r={0.028} h={0.14} color={i % 2 ? "#dbeafe" : "#f8fafc"} emissive={0.16} seg={8} />
        </OnSphere>
      ))}
    </group>
  );
}

function AlphaBetaScene({ t }: SP) {
  const cap = useMemo(() => mkCurve([[-3.45, -2.18, 0.15], [-1.5, -2.34, 0.18], [0.65, -2.2, 0.18], [3.45, -2.0, 0.15]]), []);
  const insulin = useMemo(() => mkCurve([[-1.7, -0.65, 0.25], [-1.65, -1.35, 0.3], [-1.45, -1.95, 0.22]]), []);
  const glucagon = useMemo(() => mkCurve([[1.7, -0.6, 0.25], [1.75, -1.3, 0.3], [2.2, -1.9, 0.22]]), []);
  return (
    <group>
      <EndocrineCell p={[-1.7, 0.35, 0]} membrane="#60a5fa" granule="#93c5fd" seed={111} count={64} />
      <EndocrineCell p={[1.7, 0.35, 0]} membrane="#fb7185" granule="#fda4af" seed={222} count={42} />
      {/* Shared blood capillary and hormone release paths */}
      <Tube pts={[[-3.45, -2.18, 0.15], [-1.5, -2.34, 0.18], [0.65, -2.2, 0.18], [3.45, -2.0, 0.15]]} r={0.14} color="#b94c59" opacity={0.58} emissive={0.14} seg={76} />
      <Tube pts={[[-3.35, -2.18, 0.15], [-1.5, -2.34, 0.18], [0.65, -2.2, 0.18], [3.35, -2.0, 0.15]]} r={0.055} color="#fca5a5" opacity={0.5} emissive={0.08} seg={76} />
      <Traveler curve={cap} speed={0.12} color="#fecaca" size={0.085} />
      <Traveler curve={cap} speed={0.12} offset={0.5} color="#fee2e2" size={0.07} />
      {[0, 0.33, 0.66].map((offset) => (
        <Traveler key={`insulin-${offset}`} curve={insulin} speed={0.22} offset={offset} color={t.glow} size={0.075} />
      ))}
      {[0, 0.5].map((offset) => (
        <Traveler key={`glucagon-${offset}`} curve={glucagon} speed={0.2} offset={offset} color="#fb7185" size={0.075} />
      ))}
      <Orb p={[-1.65, -1.92, 0.2]} r={0.09} color={t.glow} emissive={0.9} />
      <Orb p={[2.2, -1.86, 0.2]} r={0.09} color="#fb7185" emissive={0.9} />
    </group>
  );
}

function HormoneMoleculesScene() {
  const helixPts = (n: number, rad: number, step: number): V3[] => Array.from({ length: n }, (_, i) => [Math.cos(i * 0.95) * rad, i * step - (n * step) / 2, Math.sin(i * 0.95) * rad]);
  const A = helixPts(21, 0.34, 0.095);
  const B = helixPts(30, 0.34, 0.095);
  const G = helixPts(29, 0.36, 0.1);
  const chain = (pts: V3[], color: string, off: V3) => (
    <group position={off}>
      <Tube pts={pts} r={0.04} color={color} opacity={0.7} seg={pts.length * 3} />
      {pts.map((p, i) => (
        <Orb key={i} p={p} r={0.078} color={color} seg={8} />
      ))}
    </group>
  );
  return (
    <group position={[0, 0.2, 0]}>
      <group position={[-1.7, 0.6, 0]}>
        {chain(A, K.pink, [0.4, 0.3, 0])}
        {chain(B, K.blue, [-0.4, 0, 0])}
        <Bond a={[A[6][0] + 0.4, A[6][1] + 0.3, A[6][2]]} b={[B[9][0] - 0.4, B[9][1], B[9][2]]} color={K.gold} r={0.035} />
        <Bond a={[A[19][0] + 0.4, A[19][1] + 0.3, A[19][2]]} b={[B[24][0] - 0.4, B[24][1], B[24][2]]} color={K.gold} r={0.035} />
      </group>
      <group position={[1.9, 1.0, 0]}>{chain(G, K.rose, [0, 0, 0])}</group>
      <Membrane p={[0, -2.0, 0]} w={7.2} d={2.4} color={K.sky} />
      {/* مستقبل الأنسولين */}
      {[-2.25, -1.3].map((x) => (
        <group key={x}>
          <Blob p={[x, -1.35, 0]} r={0.34} scale={[0.85, 1.5, 0.85]} color={K.blue} amp={0.1} emissive={0.9} seed={Math.round(x * 10)} />
          <Cyl p={[x, -2.55, 0]} r={0.1} h={0.9} color={K.blue} />
        </group>
      ))}
      {/* مستقبل الغلوكاغون (7 عبور غشائية) */}
      {Array.from({ length: 7 }, (_, i) => (
        <Cyl key={i} p={[2.2 + Math.cos((i / 7) * PI * 2) * 0.34, -1.9, Math.sin((i / 7) * PI * 2) * 0.34]} r={0.08} h={0.9} color={K.rose} />
      ))}
    </group>
  );
}

/* ============================================================
 * الوحدة 3: التنسيق العصبي الهرموني
 * ============================================================ */
function BrainScene({ t }: SP) {
  const stalk = useMemo(() => mkCurve([[0, -0.5, 0.1], [0, -0.95, 0.3]]), []);
  return (
    <group position={[0, 0.25, 0]}>
      <BrainAnatomy p={[0, 0.1, 0]} />
      <Orb p={[0, -0.25, 0.73]} r={0.16} color={K.gold} emissive={1.1} />
      <Tube pts={[[0, -0.5, 0.1], [0, -0.95, 0.3]]} r={0.05} color={K.gold} />
      <Orb p={[0, -0.94, 0.45]} r={0.2} scale={[1.2, 0.72, 0.85]} color={K.orange} emissive={0.55} />
      <Tube pts={[[0, -0.86, 0.38], [0.02, -1.0, 0.52], [0.04, -1.18, 0.58]]} r={0.045} color={K.pink} emissive={0.35} />
      <Traveler curve={stalk} speed={0.5} color={t.glow} size={0.05} />
      <Traveler curve={stalk} speed={0.5} offset={0.5} color={t.glow} size={0.05} />
      <Shell p={[0, -0.25, 0.73]} r={0.3} color={K.gold} opacity={0.08} wire={0.25} />
    </group>
  );
}

function HypoPituitaryScene() {
  const portal = useMemo(() => mkCurve([[0, 0.5, 0], [-0.1, -0.1, 0.1], [-0.3, -0.75, 0.1]]), []);
  const out = useMemo(() => mkCurve([[-0.7, -1.7, 0], [-1.6, -2.3, 0.1], [-2.8, -2.4, 0]]), []);
  const fb = useMemo(() => mkCurve([[2.8, -2.4, 0], [3.0, -0.8, 0], [2.4, 1.0, 0], [1.2, 1.7, 0]]), []);
  return (
    <group position={[0, 0.2, 0]}>
      <Blob p={[0, 1.6, 0]} r={1.0} scale={[1.7, 0.7, 1]} color={K.gold} opacity={0.5} amp={0.1} seed={2} emissive={0.9} />
      {[-0.9, -0.45, 0, 0.45, 0.9].map((x, i) => (
        <Tube key={i} pts={[[x, 1.4, 0], [x * 0.6, 0.9, 0.05], [x * 0.2, 0.5, 0]]} r={0.025} color={K.white} />
      ))}
      <Orb p={[0, 0.45, 0]} r={0.14} color={K.rose} emissive={1.5} />
      <Tube pts={[[0, 0.5, 0], [-0.1, -0.1, 0.1], [-0.3, -0.75, 0.1]]} r={0.045} color={K.red} />
      <Tube pts={[[0.12, 0.5, 0], [0.1, -0.1, 0.1], [0.4, -0.7, 0.1]]} r={0.035} color={K.violet} />
      <Blob p={[-0.5, -1.4, 0]} r={0.75} color={K.orange} amp={0.08} seed={5} emissive={1} />
      <Blob p={[0.6, -1.4, 0]} r={0.5} color={K.teal} amp={0.1} seed={6} emissive={1} />
      <Tube pts={[[-0.7, -1.7, 0], [-1.6, -2.3, 0.1], [-2.8, -2.4, 0]]} r={0.05} color={K.pink} />
      <Tube pts={[[2.8, -2.4, 0], [3.0, -0.8, 0], [2.4, 1.0, 0], [1.2, 1.7, 0]]} r={0.03} color={K.red} opacity={0.6} />
      <Orb p={[-2.8, -2.4, 0]} r={0.28} color={K.pink} emissive={1.2} />
      <Orb p={[2.8, -2.4, 0]} r={0.28} color={K.blue} emissive={1.2} />
      {[0, 0.3, 0.6].map((o) => (
        <Traveler key={o} curve={portal} speed={0.3} offset={o} color={K.rose} size={0.07} />
      ))}
      {[0, 0.3, 0.6].map((o) => (
        <Traveler key={`o${o}`} curve={out} speed={0.2} offset={o} color={K.orange} size={0.08} />
      ))}
      {[0, 0.4].map((o) => (
        <Traveler key={`f${o}`} curve={fb} speed={0.12} offset={o} color={K.pink} size={0.06} />
      ))}
    </group>
  );
}

function OvaryFollicle({ p = [0, 0, 0], radius = 0.4, mature = false }: { p?: V3; radius?: number; mature?: boolean }) {
  const oocyte = mature ? [radius * 0.55, -radius * 0.08, radius * 0.28] as V3 : [radius * 0.18, 0, radius * 0.25] as V3;
  return (
    <group position={p}>
      <mesh>
        <sphereGeometry args={[radius, 28, 20]} />
        <meshPhysicalMaterial color="#f9a8d4" roughness={0.35} transparent opacity={0.24} side={THREE.DoubleSide} />
      </mesh>
      <Shell r={radius * 0.94} color="#f472b6" opacity={0.14} wire={0.08} />
      <Orb r={radius * (mature ? 0.62 : 0.5)} color="#7dd3fc" opacity={mature ? 0.23 : 0.14} emissive={0.08} seg={24} />
      <mesh rotation={[PI / 2.4, 0, 0]}>
        <torusGeometry args={[radius * (mature ? 0.72 : 0.58), radius * 0.035, 8, 36]} />
        <meshBasicMaterial color="#fbcfe8" transparent opacity={0.82} />
      </mesh>
      <Orb p={oocyte} r={radius * (mature ? 0.22 : 0.16)} color={K.gold} emissive={0.28} seg={20} />
      <Orb p={[oocyte[0], oocyte[1], oocyte[2] + radius * 0.13]} r={radius * 0.055} color="#fff7ed" emissive={0.3} seg={12} />
    </group>
  );
}

function GonadsScene() {
  const tubules = useMemo(() => {
    const rand = rng(21);
    return Array.from({ length: 6 }, (_, k) => {
      const base = new THREE.Vector3((rand() - 0.5) * 0.9, (rand() - 0.5) * 1.3, (rand() - 0.5) * 0.7);
      return Array.from({ length: 12 }, (_, i) => a3(new THREE.Vector3(base.x + Math.sin(i * 1.3 + k) * 0.25, base.y + (i - 6) * 0.1, base.z + Math.cos(i * 1.1 + k) * 0.22))) as V3[];
    });
  }, []);
  return (
    <group>
      {/* المبيض */}
      <group position={[-1.9, 0, 0]}>
        <Blob r={1.0} scale={[1.2, 0.9, 0.8]} color={K.pink} opacity={0.3} amp={0.05} seed={4} />
        {([
          { p: [0.35, 0.45, 0.3] as V3, r: 0.22 },
          { p: [-0.5, 0.3, 0.4] as V3, r: 0.27 },
          { p: [-0.1, -0.5, 0.4] as V3, r: 0.19 },
          { p: [0.6, -0.2, 0.3] as V3, r: 0.24 },
          { p: [-0.6, -0.35, 0.2] as V3, r: 0.17 },
        ]).map((follicle, i) => (
          <OvaryFollicle key={i} p={follicle.p} radius={follicle.r} />
        ))}
        <OvaryFollicle p={[0.45, 0.02, 0.52]} radius={0.43} mature />
        <Blob p={[0.15, -0.55, 0.1]} r={0.28} color={K.amber} amp={0.2} seed={9} emissive={1} />
      </group>
      {/* الخصية */}
      <group position={[1.9, 0, 0]}>
        <Blob r={1.0} scale={[0.85, 1.25, 0.85]} color={K.blue} opacity={0.25} amp={0.04} seed={7} />
        {tubules.map((pts, i) => (
          <Tube key={i} pts={pts} r={0.035} color={i % 2 ? K.sky : K.cyan} seg={60} />
        ))}
        <Swarm count={14} seed={5} size={0.05} colors={[K.orange]} region={inEllipsoid(0.7, 1.0, 0.65)} shape="sphere" />
        <Tube pts={[[0.85, 0.7, -0.3], [1.05, 0.1, -0.35], [0.9, -0.8, -0.3]]} r={0.1} color={K.violet} opacity={0.8} />
      </group>
    </group>
  );
}

function FollicleTubuleScene() {
  const sperm = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ a: (i / 12) * PI * 2 + 0.2 })), []);
  return (
    <group>
      {/* الجريب الناضج */}
      <group position={[-1.8, 0, 0]}>
        <OvaryFollicle radius={1.2} mature />
        <Orb p={[0, 0, 0.55]} r={0.12} color={K.blue} emissive={0.3} />
      </group>
      {/* مقطع عرضي في أنبوب منوي */}
      <group position={[1.9, 0, 0]} rotation={[-0.45, 0.25, 0]}>
        <mesh>
          <torusGeometry args={[1.2, 0.2, 16, 64]} />
          <Mat color={K.blue} opacity={0.3} emissive={0.4} />
        </mesh>
        <Swarm count={26} seed={1} size={0.09} colors={[K.sky]} region={(r) => { const a = r() * PI * 2; return new THREE.Vector3(Math.cos(a) * 1.14, Math.sin(a) * 1.14, (r() - 0.5) * 0.15); }} shape="sphere" />
        <Swarm count={22} seed={2} size={0.075} colors={[K.cyan]} region={(r) => { const a = r() * PI * 2; return new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.9, (r() - 0.5) * 0.15); }} shape="sphere" />
        {sperm.map((s, i) => (
          <group key={i}>
            <Orb p={[Math.cos(s.a) * 0.55, Math.sin(s.a) * 0.55, 0]} r={0.05} scale={[1.4, 1, 1]} color={K.white} emissive={1.4} seg={10} />
            <Tube pts={[[Math.cos(s.a) * 0.5, Math.sin(s.a) * 0.5, 0], [Math.cos(s.a + 0.2) * 0.3, Math.sin(s.a + 0.2) * 0.3, 0.05], [Math.cos(s.a) * 0.08, Math.sin(s.a) * 0.08, 0]]} r={0.012} color={K.white} seg={14} />
          </group>
        ))}
        {sperm.filter((_, i) => i % 2 === 0).map((s, i) => (
          <mesh key={i} position={[Math.cos(s.a + 0.4) * 1.0, Math.sin(s.a + 0.4) * 1.0, 0]} rotation={[0, 0, s.a + 0.4 - PI / 2]}>
            <capsuleGeometry args={[0.045, 0.35, 4, 8]} />
            <Mat color={K.violet} opacity={0.8} />
          </mesh>
        ))}
        <Swarm count={10} seed={9} size={0.1} colors={[K.orange]} region={(r) => { const a = r() * PI * 2; return new THREE.Vector3(Math.cos(a) * 1.65, Math.sin(a) * 1.65, (r() - 0.5) * 0.2); }} shape="sphere" />
      </group>
    </group>
  );
}

function HormonesScene() {
  const to = useMemo(() => mkCurve([[2.0, 0.9, 0], [2.0, 0.2, 0], [2.0, -0.4, 0]]), []);
  const gp = (x: number, color: string, big: number) => (
    <group position={[x, 0.55, 0]}>
      <Blob p={[-0.2, 0, 0]} r={0.42} color={K.teal} amp={0.2} seed={3} />
      <Blob p={[0.25, 0.05, 0.05]} r={0.4 * big} color={color} amp={0.2} seed={5} />
      {([[-0.5, 0.4, 0.2], [0.6, -0.3, 0.2], [0.3, 0.5, -0.2]] as V3[]).map((p, i) => (
        <group key={i}>
          <Bond a={[0, 0, 0]} b={p} r={0.02} color={K.white} />
          <Orb p={p} r={0.07} color={K.gold} seg={8} />
        </group>
      ))}
    </group>
  );
  const recep = (x: number) => (
    <group position={[x, -1.55, 0]}>
      {Array.from({ length: 7 }, (_, i) => (
        <Cyl key={i} p={[Math.cos((i / 7) * PI * 2) * 0.32, 0, Math.sin((i / 7) * PI * 2) * 0.32]} r={0.075} h={0.9} color={K.violet} />
      ))}
    </group>
  );
  return (
    <group position={[0, 0.3, 0]}>
      <Membrane p={[-1.5, -1.55, 0]} w={3.8} d={2.2} color={K.sky} />
      {recep(-2.4)}
      {recep(-0.7)}
      {gp(-2.4, K.orange, 1)}
      {gp(-0.7, K.sky, 1.2)}
      <Steroid p={[2.0, 1.1, 0]} s={0.8} />
      <Blob p={[2.0, -0.9, 0]} r={0.5} color={K.purple} amp={0.2} seed={8} />
      <Orb p={[2.0, -0.4, 0.4]} r={0.1} color={K.pink} emissive={1.5} />
      <Traveler curve={to} speed={0.3} color={K.pink} size={0.08} />
      <mesh position={[2.0, -0.9, 0]} rotation={[PI / 2.6, 0.3, 0]}>
        <torusGeometry args={[1.0, 0.012, 8, 80]} />
        <meshBasicMaterial color={K.gold} transparent opacity={0.6} />
      </mesh>
    </group>
  );
}

/* ============================================================
 * الوحدة 4: وحدة الكائنات الحية
 * ============================================================ */
function LivingBeingsScene({ t }: SP) {
  const o2 = useMemo(() => mkCurve([[-1.2, 0.3, 0.3], [-0.2, 1.4, 0.4], [1.0, 0.3, 0.3]]), []);
  const co2 = useMemo(() => mkCurve([[1.1, 0.2, -0.3], [0.0, -0.8, -0.4], [-1.2, 0.1, -0.3]]), []);
  const leafSets = useMemo(() => [
    { p: [0.48, -0.92, 0.18] as V3, rot: -0.58, size: 0.86 },
    { p: [-0.5, -0.52, -0.12] as V3, rot: 0.52, size: 0.78 },
    { p: [0.52, -0.1, 0.1] as V3, rot: -0.52, size: 0.72 },
    { p: [-0.42, 0.3, -0.12] as V3, rot: 0.5, size: 0.68 },
  ], []);
  const roots = useMemo(() => {
    const rand = rng(88);
    return Array.from({ length: 9 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return [[0, -2.1, 0], [side * (0.18 + rand() * 0.35), -2.55, (rand() - 0.5) * 0.16], [side * (0.45 + rand() * 0.75), -2.95, (rand() - 0.5) * 0.18]] as V3[];
    });
  }, []);
  return (
    <group position={[0, 0.1, 0]}>
      <Cyl p={[0, -2.3, 0]} r={3.4} h={0.1} color={K.green} opacity={0.14} emissive={0.12} seg={48} />
      {/* Plant: branching stem, leaf blades with midribs and a root system */}
      <group position={[-1.9, 0, 0]}>
        <OrganicTube points={[[0, -2.15, 0], [0.02, -1.15, 0], [0, -0.18, 0], [0.04, 0.55, 0]]} radii={[0.075, 0.065, 0.052, 0.035]} color="#3f9b63" />
        {leafSets.map((leaf, i) => (
          <group key={i} position={leaf.p} rotation={[0, 0, leaf.rot]} scale={leaf.size}>
            <Blob r={0.42} scale={[1.55, 0.44, 0.18]} color={i % 2 ? "#65a30d" : "#4ade80"} opacity={0.94} amp={0.07} freq={4.4} seed={i + 9} detail={3} emissive={0.06} />
            <Tube pts={[[-0.58, 0, 0.045], [-0.2, 0.02, 0.09], [0.2, 0.0, 0.09], [0.58, 0, 0.045]]} r={0.012} color="#d9f99d" opacity={0.8} emissive={0.02} seg={28} />
            {[-0.3, 0.0, 0.3].map((v) => <Tube key={v} pts={[[v, 0.01, 0.07], [v + 0.12, 0.12, 0.08], [v + 0.2, 0.19, 0.055]]} r={0.006} color="#bef264" opacity={0.7} emissive={0.01} seg={12} />)}
          </group>
        ))}
        {leafSets.map((leaf, i) => (
          <Tube key={`petiole-${i}`} pts={[[0, -0.2 + i * 0.32, 0], [leaf.p[0] * 0.45, leaf.p[1] + 0.16, 0.02], leaf.p]} r={0.032} color="#65a30d" opacity={0.92} emissive={0.05} seg={22} />
        ))}
        {roots.map((path, i) => <Tube key={`root-${i}`} pts={path} r={0.017 - (i % 3) * 0.002} color="#c4a484" opacity={0.84} emissive={0.01} seg={20} />)}
        <Orb p={[0.04, 0.6, 0]} r={0.23} color={K.gold} emissive={0.22} />
      </group>
      {/* Animal: articulated quadruped silhouette with neck, head, limbs and tail */}
      <group position={[1.9, -0.52, 0]}>
        <Blob p={[-0.05, -0.28, 0]} r={0.74} scale={[1.55, 0.78, 0.72]} color="#b9784e" opacity={0.9} amp={0.045} freq={3.5} seed={22} detail={4} emissive={0.04} />
        <Blob p={[0.94, 0.15, 0.03]} r={0.42} scale={[0.9, 0.92, 0.76]} color="#c98a5b" opacity={0.92} amp={0.035} seed={23} detail={3} emissive={0.04} />
        <Orb p={[1.22, 0.2, 0.38]} r={0.045} color="#111827" emissive={0.05} />
        <Orb p={[1.42, -0.02, 0.26]} r={0.075} color="#7f1d1d" emissive={0.04} />
        <Blob p={[0.88, 0.62, -0.02]} r={0.18} scale={[0.48, 1.2, 0.42]} color="#a16207" opacity={0.92} amp={0.025} detail={2} />
        <Tube pts={[[-1.1, -0.12, 0], [-1.52, 0.06, 0.02], [-1.78, 0.48, 0.03]]} r={0.055} color="#a16207" opacity={0.86} emissive={0.03} seg={26} />
        {[-0.88, -0.3, 0.55, 0.92].map((x, i) => (
          <group key={`leg-${i}`}>
            <mesh position={[x, -1.02, (i % 2) * 0.22 - 0.1]} rotation={[0, 0, i < 2 ? 0.06 : -0.04]}>
              <capsuleGeometry args={[0.095, 0.7, 7, 14]} />
              <meshPhysicalMaterial color="#a16207" roughness={0.58} />
            </mesh>
            <Orb p={[x + (i < 2 ? -0.03 : 0.03), -1.42, (i % 2) * 0.22 - 0.1]} r={0.12} scale={[1.2, 0.55, 1.0]} color="#78350f" emissive={0.01} />
          </group>
        ))}
      </group>
      {[0, 0.5].map((offset) => (
        <group key={offset}>
          <Traveler curve={o2} speed={0.22} offset={offset} color={K.cyan} size={0.1} />
          <Traveler curve={co2} speed={0.22} offset={offset} color={K.gray} size={0.1} />
        </group>
      ))}
      <Tube pts={[[-0.1, -2.2, 0.12], [0.25, -1.5, 0.12], [0.55, -0.8, 0.12]]} r={0.014} color={t.glow} opacity={0.34} emissive={0.08} />
    </group>
  );
}

function CellsCompareScene() {
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(2.9, 2.5, 2.3)), []);
  useDispose(edges);
  const animalMembrane = useMemo(() => Array.from({ length: 28 }, (_, i) => fib(28, i, 1.36)), []);
  return (
    <group>
      {/* Animal cell: flexible membrane, visible cytoplasm and organelles */}
      <group position={[-1.9, 0, 0]}>
        <Blob r={1.38} scale={[1.0, 0.9, 0.82]} color="#f9a8d4" opacity={0.12} amp={0.055} freq={4.6} seed={91} detail={5} emissive={0.04} />
        <Shell r={1.32} scale={[1.0, 0.9, 0.82]} color="#f472b6" opacity={0.16} wire={0.11} />
        {animalMembrane.map((normal, i) => (
          <OnSphere key={`mem-${i}`} n={normal} R={1.31}>
            <Orb p={[0, 0.025, 0]} r={0.035} scale={[0.75, 1.8, 0.75]} color={i % 3 ? "#fbcfe8" : "#f9a8d4"} opacity={0.9} emissive={0.08} seg={8} />
          </OnSphere>
        ))}
        <Blob p={[0.05, -0.02, 0.0]} r={0.92} scale={[0.92, 0.82, 0.7]} color="#f5c2d8" opacity={0.12} amp={0.03} detail={4} seed={13} emissive={0.03} />
        <Nucleus3D p={[0.0, 0.15, 0.25]} r={0.48} />
        <Mito p={[-0.72, -0.55, 0.35]} s={0.66} rot={[0, 0, 0.5]} />
        <Mito p={[0.68, -0.58, -0.22]} s={0.68} />
        <Mito p={[-0.62, 0.72, -0.3]} s={0.6} rot={[0, 0, -0.5]} />
        <Golgi p={[0.72, 0.55, 0.3]} s={0.48} />
        <ERough p={[-0.48, 0.65, -0.28]} s={0.47} />
        <Swarm count={34} seed={25} size={0.035} colors={["#fef3c7", "#fbcfe8"]} region={inEllipsoid(1.05, 0.82, 0.72, 0.25)} shape="sphere" opacity={0.82} emissive={0.05} />
      </group>
      {/* Plant cell: rounded rigid wall, membrane, vacuole and chloroplasts */}
      <group position={[1.9, 0, 0]}>
        <RoundedPrism size={[2.9, 2.5, 2.3]} radius={0.28} color="#86b77a" opacity={0.2} />
        <RoundedPrism p={[0, 0, 0.025]} size={[2.73, 2.34, 2.15]} radius={0.24} color="#4ade80" opacity={0.075} />
        <lineSegments geometry={edges}>
          <lineBasicMaterial color="#a3e635" transparent opacity={0.74} />
        </lineSegments>
        <Blob p={[0.1, -0.08, 0]} r={0.86} scale={[1.14, 0.87, 0.82]} color="#7dd3fc" opacity={0.2} amp={0.025} seed={3} detail={4} emissive={0.04} />
        <Nucleus3D p={[-0.92, 0.72, 0.5]} r={0.38} />
        {([[-1.0, -0.6, 0.6, 0], [1.0, 0.7, 0.4, 0.5], [0.9, -0.8, -0.5, 0.2], [-0.7, 0.2, -0.8, 1.1], [0.0, 0.95, -0.7, 0.3]] as [number, number, number, number][]).map(([x, y, z, rotation], i) => (
          <Chloro key={i} p={[x, y, z]} rot={[0, 0, rotation]} s={0.78} />
        ))}
        <Mito p={[0.34, -0.97, 0.58]} s={0.58} />
        <Golgi p={[0.9, 0.08, -0.45]} s={0.4} />
      </group>
    </group>
  );
}

function OrganellesScene() {
  const items: ReactNode[] = [
    <Nucleus3D key="n" r={0.85} />,
    <ERough key="e" s={1.2} />,
    <Golgi key="g" s={1.4} />,
    <Mito key="m" s={2.2} />,
    <Chloro key="c" s={2.0} />,
  ];
  return (
    <group>
      {items.map((it, i) => {
        const a = (i / items.length) * PI * 2 + PI / 2;
        return (
          <Spin key={i} p={[Math.cos(a) * 2.2, Math.sin(a) * 1.5, 0]} speed={0.5}>
            {it}
          </Spin>
        );
      })}
      <Orb r={0.14} color={K.white} emissive={2} />
    </group>
  );
}

function MitoChloroScene() {
  const matrixParticles: Region = (r) => new THREE.Vector3((r() - 0.5) * 1.7, (r() - 0.5) * 0.55, (r() - 0.5) * 0.42);
  return (
    <group position={[0, 0.05, 0]}>
      {/* Mitochondrion: double membrane and folded cristae */}
      <group position={[-1.9, 0, 0]} rotation={[0.28, 0.05, 0.18]}>
        <Mito s={1.38} />
        <Swarm count={46} seed={44} size={0.035} colors={["#fde68a", "#fbbf24"]} region={matrixParticles} shape="sphere" opacity={0.72} emissive={0.08} />
        <Tube pts={[[-1.3, 0.12, 0.22], [-0.7, 0.2, 0.3], [0, 0.06, 0.34], [0.7, 0.16, 0.28], [1.25, 0.05, 0.18]]} r={0.026} color="#fda4af" opacity={0.72} emissive={0.12} seg={56} />
      </group>
      {/* Chloroplast: double envelope, grana stacks and stroma lamellae */}
      <group position={[1.9, 0, 0]} rotation={[0.28, -0.08, -0.12]}>
        <Chloro s={1.32} />
        <Swarm count={42} seed={54} size={0.032} colors={["#bef264", "#d9f99d"]} region={inEllipsoid(1.0, 0.48, 0.48, 0.12)} shape="sphere" opacity={0.7} emissive={0.05} />
      </group>
      {/* Scale comparison and microstructure particles */}
      <Tube pts={[[-0.1, -1.7, 0], [0, -1.95, 0], [0.1, -1.7, 0]]} r={0.012} color="#94a3b8" opacity={0.45} emissive={0.02} />
    </group>
  );
}

function MetabolismScene() {
  const e = useMemo(() => mkCurve([[-3.0, -0.55, 0], [-2.6, -0.4, 0], [-2.2, -0.55, 0], [-1.8, -0.4, 0]]), []);
  const ph = useMemo(() => [mkCurve([[0.7, 1.8, 0], [0.9, 0.5, 0], [1.0, -0.4, 0]]), mkCurve([[2.4, 1.8, 0], [2.3, 0.5, 0], [2.2, -0.4, 0]])], []);
  const hLeft = useMemo(() => mkCurve([[-1.0, 1.5, 0], [-1.0, 0.4, 0], [-1.0, -0.4, 0]]), []);
  const hRight = useMemo(() => mkCurve([[3.1, 1.5, 0], [3.1, 0.4, 0], [3.1, -0.4, 0]]), []);
  return (
    <group position={[0, 0.2, 0]}>
      {/* السلسلة التنفسية */}
      <Membrane p={[-2.0, -0.8, 0]} w={3.6} d={2.0} color={K.rose} />
      <Complex p={[-3.0, -0.8, 0]} color={K.orange} h={0.9} />
      <Complex p={[-2.4, -0.8, 0]} color={K.amber} h={0.9} />
      <Complex p={[-1.8, -0.8, 0]} color={K.gold} h={0.9} />
      <ATPSynthase p={[-1.0, -0.8, 0]} />
      <Traveler curve={e} speed={0.3} color={K.cyan} size={0.07} />
      <Traveler curve={hLeft} speed={0.35} color={K.red} size={0.08} />
      <Traveler curve={hLeft} speed={0.35} offset={0.5} color={K.red} size={0.08} />
      {/* غشاء التيلاكويد */}
      <Membrane p={[2.1, -0.8, 0]} w={3.6} d={2.0} color={K.green} />
      <Complex p={[0.7, -0.8, 0]} color={K.lime} h={0.9} />
      <Complex p={[1.4, -0.8, 0]} color={K.teal} h={0.9} />
      <Complex p={[2.1, -0.8, 0]} color={K.green} h={0.9} />
      <ATPSynthase p={[3.1, -0.8, 0]} />
      {ph.map((c, i) => (
        <Traveler key={i} curve={c} speed={0.3} offset={i * 0.4} color={K.gold} size={0.1} />
      ))}
      <Traveler curve={hRight} speed={0.35} color={K.red} size={0.08} />
      <Traveler curve={hRight} speed={0.35} offset={0.5} color={K.red} size={0.08} />
    </group>
  );
}

/* ============================================================
 * الوحدة 5: أسس التنوع البيولوجي
 * ============================================================ */
function CellScene({ t }: SP) {
  const loops = useMemo(() => [ringPts(0.45, 14, 0.4, 0.2, 0.2), ringPts(0.5, 14, 1.2, 0.8, 0.2), ringPts(0.4, 14, 2.0, 0.1, 0.25)], []);
  return (
    <group>
      <Shell r={2.1} color={t.secondary} opacity={0.1} />
      <Shell p={[0, 0.1, 0]} r={0.95} color={K.violet} opacity={0.22} wire={0.3} />
      {loops.map((p, i) => (
        <Tube key={i} pts={p} closed r={0.035} color={i % 2 ? K.pink : K.white} emissive={1.3} seg={50} />
      ))}
      <Orb p={[0.3, 0.2, 0.2]} r={0.18} color={K.pink} emissive={1.2} />
      <Mito p={[-1.3, -1.0, 0.4]} s={1.1} rot={[0, 0, 0.5]} />
      <Mito p={[1.2, -1.1, -0.2]} s={1.0} />
      <Mito p={[1.1, 1.0, 0.5]} s={0.9} rot={[0, 0, -0.4]} />
      <Golgi p={[-1.2, 1.0, 0.3]} s={0.7} />
      <ERough p={[0.3, -1.45, 0.4]} s={0.7} />
    </group>
  );
}

function NucleusScene() {
  const euchro = useMemo(() => {
    const rand = rng(5);
    return Array.from({ length: 10 }, (_, strand) => Array.from({ length: 14 }, () => {
      const direction = dirOf(rand);
      return a3(direction.multiplyScalar(0.3 + rand() * 1.28));
    }) as V3[]);
  }, []);
  const pores = useMemo(() => Array.from({ length: 22 }, (_, i) => fib(22, i, 1)), []);
  return (
    <group>
      {/* Double nuclear envelope with a narrow perinuclear gap */}
      <Shell r={2.0} color="#8b5cf6" opacity={0.13} wire={0.18} />
      <Shell r={1.91} color="#38bdf8" opacity={0.07} wire={0.08} />
      {pores.map((normal, i) => (
        <OnSphere key={`pore-${i}`} n={normal} R={1.96}>
          <mesh rotation={[PI / 2, 0, 0]}>
            <torusGeometry args={[0.075, 0.025, 8, 16]} />
            <meshPhysicalMaterial color="#67e8f9" roughness={0.32} metalness={0.08} emissive="#0e7490" emissiveIntensity={0.15} />
          </mesh>
        </OnSphere>
      ))}
      {/* Chromatin strands and nucleolus */}
      {euchro.map((pts, i) => <Tube key={`chromatin-${i}`} pts={pts} r={i % 3 === 0 ? 0.026 : 0.018} color={i % 2 ? "#60a5fa" : "#c4b5fd"} opacity={0.88} emissive={0.12} seg={72} />)}
      <Blob p={[0.38, 0.2, 0.15]} r={0.58} scale={[1.0, 0.95, 0.82]} color="#d98acb" amp={0.045} freq={4.5} seed={2} detail={5} emissive={0.12} />
      <Orb p={[0.42, 0.2, 0.67]} r={0.22} color="#f0abfc" opacity={0.78} emissive={0.16} />
      {/* Ribosomal subunits near the nucleolar region */}
      <Swarm count={90} seed={9} size={0.055} colors={["#6d28d9", "#4c1d95", "#7c3aed"]} region={inEllipsoid(1.7, 1.55, 1.5, 0.72)} shape="sphere" opacity={0.82} emissive={0.1} />
    </group>
  );
}

function chromosomeArm(s: number): V3[] {
  return [[s * 0.7, 2.25, 0], [s * 0.28, 1.2, 0], [s * 0.14, 0.45, 0], [s * 0.12, 0, 0], [s * 0.14, -0.45, 0], [s * 0.28, -1.2, 0], [s * 0.7, -2.25, 0]];
}

function ChromosomeScene() {
  const armL = useMemo(() => chromosomeArm(-1), []);
  const armR = useMemo(() => chromosomeArm(1), []);
  const curveL = useMemo(() => mkCurve(armL), [armL]);
  const curveR = useMemo(() => mkCurve(armR), [armR]);
  const bands = (curve: THREE.CatmullRomCurve3, color: string, offset: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const u = 0.045 + i * 0.082;
      if (Math.abs(u - 0.5) < 0.06) return null;
      const point = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u).normalize();
      const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      return (
        <mesh key={`${offset}-${i}`} position={point} quaternion={quaternion}>
          <torusGeometry args={[0.265 - 0.04 * Math.abs(u - 0.5), 0.045, 8, 22]} />
          <meshPhysicalMaterial color={i % 2 ? "#e2e8f0" : color} roughness={0.38} metalness={0.04} clearcoat={0.46} />
        </mesh>
      );
    });
  return (
    <group>
      {/* Two sister chromatids, tapered from telomeres to the centromere */}
      <OrganicTube points={armL} radii={[0.17, 0.2, 0.22, 0.25, 0.22, 0.2, 0.17]} color="#9575cd" />
      <OrganicTube points={armR} radii={[0.17, 0.2, 0.22, 0.25, 0.22, 0.2, 0.17]} color="#b28be8" />
      {bands(curveL, K.violet, 0)}
      {bands(curveR, K.purple, 1)}
      {/* Primary constriction / centromere and kinetochore plates */}
      <mesh position={[0, 0, 0.05]} rotation={[PI / 2, 0, 0]}>
        <torusGeometry args={[0.32, 0.095, 14, 36]} />
        <meshPhysicalMaterial color="#fbbf24" roughness={0.3} metalness={0.08} clearcoat={0.6} emissive="#92400e" emissiveIntensity={0.12} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.29, 0, 0.08]}>
          <Blob r={0.18} scale={[1.25, 0.7, 0.85]} color="#fb7185" amp={0.025} detail={3} emissive={0.18} />
          <Orb p={[0, 0, 0.12]} r={0.075} color="#fecdd3" emissive={0.2} />
        </group>
      ))}
      {/* Telomere caps */}
      {[armL[0], armL[6], armR[0], armR[6]].map((p, i) => <Orb key={`telomere-${i}`} p={p} r={0.12} color="#f9a8d4" emissive={0.24} seg={14} />)}
      <Swarm count={46} seed={26} size={0.025} colors={["#ddd6fe", "#c4b5fd"]} region={inEllipsoid(0.38, 2.1, 0.2, 0.15)} shape="sphere" opacity={0.72} emissive={0.03} />
    </group>
  );
}

function Nucleosome({ p = [0, 0, 0], rot = [0, 0, 0] }: { p?: V3; rot?: V3 }) {
  const dna = useMemo<V3[]>(() => Array.from({ length: 36 }, (_, i) => {
    const u = i / 35;
    const a = u * PI * 2 * 1.65;
    return [Math.cos(a) * 0.5, Math.sin(a) * 0.5, (u - 0.5) * 0.3] as V3;
  }), []);
  const cols = [K.pink, K.orange, K.blue, K.green];
  return (
    <group position={p} rotation={rot}>
      <Tube pts={dna} r={0.055} color={K.cyan} emissive={1.1} seg={60} />
      {Array.from({ length: 8 }, (_, i) => (
        <Orb key={i} p={[Math.cos((i % 4) * (PI / 2) + 0.4) * 0.2, Math.sin((i % 4) * (PI / 2) + 0.4) * 0.2, i < 4 ? 0.1 : -0.1]} r={0.15} color={cols[i % 4]} seg={12} emissive={1} />
      ))}
      <Orb p={[0, 0.0, 0.27]} r={0.1} color={K.gold} emissive={1.6} seg={10} />
    </group>
  );
}

function ChromatinScene() {
  const xs = [-2.6, -1.3, 0, 1.3, 2.6];
  const centers = xs.map((x, i) => [x, Math.sin(i * 1.3) * 0.5, 0] as V3);
  const link: V3[] = [[-3.4, -0.3, 0], ...centers, [3.4, 0.1, 0]];
  return (
    <group position={[0, -0.1, 0]}>
      <Tube pts={link} r={0.05} color={K.cyan} emissive={1.1} seg={120} />
      {centers.map((c, i) => (
        <Nucleosome key={i} p={c} rot={[0, 0.2 * (i % 2 ? 1 : -1), 0]} />
      ))}
      <Swarm count={26} seed={4} size={0.04} colors={[K.white]} region={inBox(7, 2.4, 1.6)} shape="sphere" opacity={0.5} />
    </group>
  );
}

const SEQ = "ATGCCGTAATGCGCTAGGCATTACGGATCC";
const PAIR: Record<string, string> = { A: "T", T: "A", C: "G", G: "C" };
const BASE_COL: Record<string, string> = { A: "#f59e0b", T: "#38bdf8", C: "#4ade80", G: "#f43f5e" };

function DnaScene() {
  const rows = useMemo(() => SEQ.split("").map((base, i) => {
    const y = (i - (SEQ.length - 1) / 2) * 0.16;
    const angle = (i / 10.5) * PI * 2;
    const left: V3 = [Math.cos(angle) * 0.92, y, Math.sin(angle) * 0.92];
    const right: V3 = [Math.cos(angle + PI) * 0.92, y, Math.sin(angle + PI) * 0.92];
    const leftBase: V3 = [left[0] * 0.48, y, left[2] * 0.48];
    const rightBase: V3 = [right[0] * 0.48, y, right[2] * 0.48];
    const pair = PAIR[base];
    return { base, pair, left, right, leftBase, rightBase, bonds: base === "A" || base === "T" ? 2 : 3 };
  }), []);
  const backboneA = useMemo(() => rows.map((row) => row.left), [rows]);
  const backboneB = useMemo(() => rows.map((row) => row.right), [rows]);
  return (
    <group>
      {/* Two continuous antiparallel sugar-phosphate backbones. */}
      <Tube pts={backboneA} r={0.075} color="#60a5fa" seg={220} emissive={0.18} />
      <Tube pts={backboneB} r={0.075} color="#a78bfa" seg={220} emissive={0.18} />
      {rows.map((row, i) => (
        <group key={`base-pair-${i}`}>
          {/* Alternating phosphate and deoxyribose units along each backbone. */}
          <Orb p={row.left} r={0.082} color="#38bdf8" emissive={0.12} seg={12} />
          <Orb p={row.right} r={0.082} color="#c4b5fd" emissive={0.12} seg={12} />
          <Orb p={[row.left[0] * 0.79, row.left[1], row.left[2] * 0.79]} r={0.052} color="#f8fafc" emissive={0.04} seg={10} />
          <Orb p={[row.right[0] * 0.79, row.right[1], row.right[2] * 0.79]} r={0.052} color="#f8fafc" emissive={0.04} seg={10} />
          {/* Nitrogenous bases extend inward from each strand. */}
          <Bond a={row.left} b={row.leftBase} r={0.048} color={BASE_COL[row.base]} opacity={0.96} />
          <Bond a={row.right} b={row.rightBase} r={0.048} color={BASE_COL[row.pair]} opacity={0.96} />
          <mesh position={row.leftBase} scale={[0.16, 0.105, 0.075]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshPhysicalMaterial color={BASE_COL[row.base]} roughness={0.34} metalness={0.04} clearcoat={0.42} />
          </mesh>
          <mesh position={row.rightBase} scale={[0.16, 0.105, 0.075]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshPhysicalMaterial color={BASE_COL[row.pair]} roughness={0.34} metalness={0.04} clearcoat={0.42} />
          </mesh>
          {/* Hydrogen bonds: two between A-T, three between C-G. */}
          {Array.from({ length: row.bonds }, (_, j) => {
            const left = new THREE.Vector3(...row.leftBase);
            const right = new THREE.Vector3(...row.rightBase);
            const axis = right.clone().sub(left).normalize();
            const midpoint = left.clone().lerp(right, 0.5);
            const offset = (j - (row.bonds - 1) / 2) * 0.055;
            const start = midpoint.clone().addScaledVector(axis, -0.085).add(new THREE.Vector3(0, offset, 0));
            const end = midpoint.clone().addScaledVector(axis, 0.085).add(new THREE.Vector3(0, offset, 0));
            return <Bond key={`h-${j}`} a={a3(start)} b={a3(end)} r={0.013} color="#fef3c7" opacity={0.96} />;
          })}
          {/* Fine sugar-to-base links. */}
          <Bond a={[row.left[0] * 0.79, row.left[1], row.left[2] * 0.79]} b={row.leftBase} r={0.026} color="#f8fafc" opacity={0.65} />
          <Bond a={[row.right[0] * 0.79, row.right[1], row.right[2] * 0.79]} b={row.rightBase} r={0.026} color="#f8fafc" opacity={0.65} />
        </group>
      ))}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.05, 12, 10]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ============================================================
 * الوحدة 6: التكتونية العامة
 * ============================================================ */
function CutFace({ inner, outer, color, opacity = 0.9 }: { inner: number; outer: number; color: string; opacity?: number }) {
  return (
    <group>
      <mesh>
        <ringGeometry args={[inner, outer, 56, 1, PI / 2, PI]} />
        <Mat color={color} opacity={opacity} emissive={0.7} double />
      </mesh>
      <mesh rotation={[0, PI / 2, 0]}>
        <ringGeometry args={[inner, outer, 56, 1, -PI / 2, PI]} />
        <Mat color={color} opacity={opacity} emissive={0.7} double />
      </mesh>
    </group>
  );
}

function makeEarthShellGeometry(radius: number, relief: number, phase: number) {
  const geometry = new THREE.SphereGeometry(radius, 88, 64, 0, PI * 1.5, 0, PI);
  const position = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const direction = v.clone().normalize();
    const longitude = Math.atan2(direction.z, direction.x);
    const latitude = Math.asin(direction.y);
    const continental = Math.sin(longitude * 3.2 + phase) * Math.cos(latitude * 4.4 - phase * 0.6);
    const ridges = Math.sin(longitude * 11 + latitude * 7 + phase) * Math.cos(latitude * 13 - phase);
    const displacement = 1 + relief * (continental * 0.72 + ridges * 0.28);
    v.multiplyScalar(displacement);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function EarthScene() {
  const layers = useMemo(() => [
    { geometry: makeEarthShellGeometry(2.0, 0.014, 0.4), color: "#3b82a6", roughness: 0.68, metalness: 0.02, opacity: 0.98 },
    { geometry: makeEarthShellGeometry(1.91, 0.004, 1.2), color: "#b45335", roughness: 0.78, metalness: 0.015, opacity: 0.98 },
    { geometry: makeEarthShellGeometry(1.02, 0.002, 2.1), color: "#ea8a32", roughness: 0.42, metalness: 0.04, opacity: 0.98 },
    { geometry: makeEarthShellGeometry(0.52, 0.001, 2.8), color: "#f6c66a", roughness: 0.32, metalness: 0.05, opacity: 1 },
  ], []);
  useDispose(...layers.map((layer) => layer.geometry));
  const lands = useMemo(() => {
    const rand = rng(301);
    return Array.from({ length: 18 }, (_, i) => {
      const direction = dirOf(rand);
      direction.y *= 0.72;
      direction.normalize();
      return { n: a3(direction), scale: [0.72 + rand() * 0.8, 0.12 + rand() * 0.07, 0.35 + rand() * 0.5] as V3, seed: i + 2 };
    });
  }, []);
  const convection = useMemo(() => [
    mkCurve([[-1.35, -1.25, 0.2], [-1.62, -0.3, 0.22], [-1.1, 0.35, 0.24], [-0.35, 0.35, 0.22]]),
    mkCurve([[1.25, -1.2, 0.2], [1.58, -0.28, 0.22], [1.0, 0.38, 0.24], [0.25, 0.35, 0.22]]),
  ], []);
  return (
    <group>
      {/* Cutaway geosphere: crust, mantle, liquid outer core and solid inner core */}
      {layers.map((layer, i) => (
        <mesh key={`earth-layer-${i}`} geometry={layer.geometry}>
          <meshPhysicalMaterial color={layer.color} roughness={layer.roughness} metalness={layer.metalness} transparent={layer.opacity < 1} opacity={layer.opacity} side={THREE.DoubleSide} clearcoat={i === 0 ? 0.3 : 0.08} />
        </mesh>
      ))}
      <CutFace inner={1.91} outer={2.0} color="#60a5fa" opacity={0.92} />
      <CutFace inner={1.02} outer={1.91} color="#c56a3a" opacity={0.82} />
      <CutFace inner={0.52} outer={1.02} color="#f59e0b" opacity={0.94} />
      <CutFace inner={0} outer={0.52} color="#fde68a" opacity={0.98} />
      {/* Topographic crustal patches */}
      {lands.map(({ n, scale, seed }, i) => (
        <OnSphere key={`land-${i}`} n={n} R={2.0}>
          <Blob r={0.34} scale={scale} color={i % 4 === 0 ? "#4d9b68" : "#6eae73"} amp={0.2} freq={4.4} seed={seed} detail={3} emissive={0.025} />
        </OnSphere>
      ))}
      {/* Inner-core texture and mantle convection paths */}
      <Swarm count={72} seed={72} size={0.035} colors={["#fff1c2", "#fbbf24"]} region={inEllipsoid(0.43, 0.43, 0.43)} shape="sphere" opacity={0.65} emissive={0.1} />
      {convection.map((curve, i) => (
        <group key={`convection-${i}`}>
          <Tube pts={curve.getPoints(24).map(a3)} r={0.025} color={i ? "#fca5a5" : "#fde68a"} opacity={0.58} emissive={0.06} seg={48} />
          <Traveler curve={curve} speed={0.045} offset={i * 0.5} color="#fde68a" size={0.075} />
        </group>
      ))}
      <mesh>
        <sphereGeometry args={[2.04, 44, 32, 0, PI * 1.5]} />
        <meshBasicMaterial color={K.cyan} wireframe transparent opacity={0.075} />
      </mesh>
    </group>
  );
}

function TectonicPlate({ position, size, color, rotation = [0, 0, 0] }: { position: V3; size: V3; color: string; rotation?: V3 }) {
  const edgeGeometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(size[0], size[1], size[2])), [size.join(",")]);
  useDispose(edgeGeometry);
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <boxGeometry args={size} />
        <meshPhysicalMaterial color={color} roughness={0.72} metalness={0.025} clearcoat={0.22} />
      </mesh>
      <lineSegments geometry={edgeGeometry}>
        <lineBasicMaterial color="#dbeafe" transparent opacity={0.62} />
      </lineSegments>
      <mesh position={[0, size[1] * 0.51, 0]} rotation={[-PI / 2, 0, 0]}>
        <planeGeometry args={[size[0] * 0.92, size[2] * 0.92, 18, 12]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.045} side={THREE.DoubleSide} wireframe />
      </mesh>
    </group>
  );
}

function PlatesScene() {
  return (
    <group scale={0.78} position={[0, -0.05, 0]}>
      {/* Shared asthenosphere beneath the three boundary examples. */}
      <RoundedPrism p={[0, -1.12, 0]} size={[8.2, 0.42, 1.85]} radius={0.18} color="#9a4f2d" opacity={0.58} />
      <RoundedPrism p={[0, -0.88, 0]} size={[8.2, 0.12, 1.85]} radius={0.06} color="#f97316" opacity={0.2} />

      {/* 1) Divergent boundary: plates move apart as magma rises to form new crust. */}
      <group position={[-2.65, 0, 0]}>
        <TectonicPlate position={[-0.57, -0.02, 0]} size={[1.18, 0.34, 1.65]} color="#64748b" />
        <TectonicPlate position={[0.57, -0.02, 0]} size={[1.18, 0.34, 1.65]} color="#7892a8" />
        <OrganicTube points={[[0, -0.92, 0], [0, -0.46, 0], [0, -0.1, 0], [0, 0.18, 0]]} radii={[0.06, 0.095, 0.13, 0.08]} color="#f97316" opacity={0.96} />
        <mesh position={[0, 0.19, 0]}>
          <coneGeometry args={[0.2, 0.32, 20]} />
          <meshPhysicalMaterial color="#fb923c" roughness={0.42} emissive="#7c2d12" emissiveIntensity={0.12} />
        </mesh>
        <Arrow p={[-0.5, 0.52, 0]} dir={[-1, 0, 0]} color="#fde68a" size={0.25} />
        <Arrow p={[0.5, 0.52, 0]} dir={[1, 0, 0]} color="#fde68a" size={0.25} />
        <Label3D p={[0, 1.05, 0]} text="حدود تباعدية — ظهرة محيطية" border="#67e8f9" height={0.36} />
      </group>

      {/* 2) Convergent boundary: dense oceanic lithosphere bends and subducts beneath a continent. */}
      <group position={[0, 0, 0]}>
        <TectonicPlate position={[-0.62, 0.0, 0]} size={[1.65, 0.28, 1.62]} color="#64748b" rotation={[0, 0, -0.03]} />
        <TectonicPlate position={[0.62, 0.22, 0]} size={[1.55, 0.42, 1.62]} color="#a58a6a" />
        <TectonicPlate position={[-0.02, -0.43, 0]} size={[1.62, 0.18, 1.48]} color="#475569" rotation={[0, 0, -0.48]} />
        <OrganicTube points={[[0.18, -0.28, 0.05], [0.42, -0.52, 0.05], [0.72, -0.66, 0.05], [1.0, -0.72, 0.05]]} radii={[0.07, 0.09, 0.08, 0.045]} color="#f97316" opacity={0.78} />
        <mesh position={[0.84, 0.68, 0.12]} rotation={[0, 0, -0.12]}>
          <coneGeometry args={[0.28, 0.82, 18]} />
          <meshPhysicalMaterial color="#a16207" roughness={0.76} />
        </mesh>
        <mesh position={[0.84, 1.08, 0.12]}>
          <coneGeometry args={[0.12, 0.25, 16]} />
          <meshBasicMaterial color="#fb923c" />
        </mesh>
        <Arrow p={[-0.42, 0.55, 0]} dir={[1, 0, 0]} color="#fecaca" size={0.24} />
        <Arrow p={[0.42, 0.72, 0]} dir={[-1, 0, 0]} color="#fecaca" size={0.24} />
        <Label3D p={[0, 1.55, 0]} text="حدود تقاربية — منطقة غوص" border="#fdba74" height={0.36} />
      </group>

      {/* 3) Transform boundary: adjacent plates slide laterally past one another. */}
      <group position={[2.65, 0, 0]}>
        <TectonicPlate position={[-0.48, 0.08, -0.43]} size={[1.05, 0.32, 1.52]} color="#64748b" />
        <TectonicPlate position={[0.48, 0.08, 0.43]} size={[1.05, 0.32, 1.52]} color="#7c8fa3" />
        <Tube pts={[[0, 0.35, -0.98], [0, 0.35, -0.48], [0, 0.35, 0.05], [0, 0.35, 0.55], [0, 0.35, 0.98]]} r={0.028} color="#f8fafc" opacity={0.82} emissive={0.08} seg={48} />
        <Arrow p={[-0.74, 0.62, -0.34]} dir={[1, 0, 0]} color="#a7f3d0" size={0.23} />
        <Arrow p={[0.74, 0.62, 0.34]} dir={[-1, 0, 0]} color="#a7f3d0" size={0.23} />
        <Label3D p={[0, 1.05, 0]} text="حدود تحويلية — انزلاق جانبي" border="#6ee7b7" height={0.36} />
      </group>
    </group>
  );
}

function RidgeTrenchScene() {
  const conv1 = useMemo(() => mkCurve(Array.from({ length: 8 }, (_, i) => [-2.0 + Math.cos((i / 8) * PI * 2) * 1.5, -2.3 + Math.sin((i / 8) * PI * 2) * 0.6, 0] as V3), true), []);
  const conv2 = useMemo(() => mkCurve(Array.from({ length: 8 }, (_, i) => [1.6 + Math.cos(-(i / 8) * PI * 2) * 1.5, -2.3 + Math.sin(-(i / 8) * PI * 2) * 0.6, 0] as V3), true), []);
  const lava = useMemo(() => mkCurve([[3.3, 1.2, 0], [3.35, 1.7, 0], [3.5, 2.1, 0]]), []);
  const left: [number, number][] = [[-5, 0], [-3.4, 0.02], [-2.7, 0.38], [-2.4, 0.16]];
  const right: [number, number][] = [[-2.2, 0.16], [-1.9, 0.4], [-1.1, 0.06], [0.4, 0], [1.5, -0.1], [2.3, -0.75]];
  const shift = (a: [number, number][], dy: number) => a.map(([x, y]) => [x, y + dy] as [number, number]);
  return (
    <group scale={0.6} position={[0, 0.7, 0]}>
      <Poly pts={[[-5, 0.0], [2.4, 0.0], [2.4, 0.8], [-5, 0.8]]} color={K.sky} opacity={0.18} emissive={0.3} />
      <Ribbon top={left} th={0.3} color="#475569" />
      <Ribbon top={right} th={0.3} color="#475569" />
      <Ribbon top={shift(left, -0.3)} th={0.7} color={K.brown} opacity={0.75} />
      <Ribbon top={shift(right, -0.3)} th={0.7} color={K.brown} opacity={0.75} />
      <Ribbon top={[[2.3, -0.75], [3.2, -1.5], [4.2, -2.5], [4.9, -3.2]]} th={0.55} color="#a16207" opacity={0.9} />
      <Poly pts={[[2.4, -0.35], [2.8, 0.7], [3.8, 1.05], [5.0, 0.75], [5.0, -1.5], [3.2, -1.3], [2.4, -0.8]]} color="#a8a29e" opacity={0.85} />
      <Poly pts={[[-5, -1.0], [5, -1.0], [5, -3.4], [-5, -3.4]]} color="#ea580c" opacity={0.4} emissive={0.6} />
      <mesh position={[3.3, 1.35, 0]}>
        <coneGeometry args={[0.4, 0.6, 16]} />
        <Mat color={K.red} emissive={1.2} />
      </mesh>
      <Traveler curve={lava} speed={0.5} color={K.orange} size={0.09} />
      <Orb p={[-2.55, -0.6, 0]} r={0.35} color={K.orange} emissive={2} />
      <Tube pts={[[-2.55, -0.6, 0], [-2.55, -0.2, 0], [-2.5, 0.35, 0]]} r={0.07} color={K.orange} emissive={1.8} />
      {([[2.9, -1.25], [3.4, -1.75], [3.9, -2.2], [4.4, -2.65]] as [number, number][]).map(([x, y], i) => (
        <Orb key={i} p={[x, y, 0.2]} r={0.1} color={K.red} emissive={2} seg={10} />
      ))}
      <Traveler curve={conv1} speed={0.07} color={K.gold} size={0.11} />
      <Traveler curve={conv2} speed={0.07} color={K.gold} size={0.11} />
    </group>
  );
}

function LithosphereScene() {
  const faults = useMemo(() => [
    [[-2.75, 0.75, 0.42], [-2.2, 0.25, 0.42], [-1.55, -0.05, 0.42], [-0.85, -0.42, 0.42]],
    [[1.15, 0.82, 0.42], [1.55, 0.12, 0.42], [2.05, -0.52, 0.42], [2.45, -1.12, 0.42]],
  ] as V3[][], []);
  const convection = useMemo(() => [
    mkCurve([[-1.6, -1.6, 0.2], [-2.0, -0.75, 0.2], [-1.6, -0.15, 0.2], [-0.9, -0.22, 0.2]]),
    mkCurve([[1.4, -1.6, 0.2], [1.9, -0.75, 0.2], [1.5, -0.15, 0.2], [0.8, -0.22, 0.2]]),
  ], []);
  return (
    <group position={[0, 0.35, 0]}>
      {/* Sedimentary cover and continental/oceanic crust follow a gently uneven profile */}
      <Ribbon top={[[-3.2, 1.25], [-2.4, 1.34], [-1.6, 1.22], [-0.8, 1.28], [0.0, 1.3], [0.85, 1.08], [1.65, 0.92], [2.5, 0.8], [3.2, 0.82]]} th={0.36} depth={2.5} color="#b7a18b" opacity={0.93} emissive={0.015} />
      <Ribbon top={[[-3.2, 0.89], [-2.4, 0.98], [-1.6, 0.86], [-0.8, 0.92], [0.0, 0.94], [0.85, 0.72], [1.65, 0.56], [2.5, 0.44], [3.2, 0.46]]} th={0.58} depth={2.5} color="#64748b" opacity={0.96} emissive={0.015} />
      <Ribbon top={[[-3.2, 0.31], [-2.4, 0.4], [-1.6, 0.28], [-0.8, 0.34], [0.0, 0.36], [0.85, 0.14], [1.65, -0.02], [2.5, -0.14], [3.2, -0.12]]} th={0.8} depth={2.5} color="#9a6b46" opacity={0.86} emissive={0.04} />
      <Ribbon top={[[-3.2, -0.49], [-2.4, -0.42], [-1.6, -0.55], [-0.8, -0.48], [0.0, -0.46], [0.85, -0.68], [1.65, -0.82], [2.5, -0.94], [3.2, -0.92]]} th={1.35} depth={2.5} color="#b94c2d" opacity={0.64} emissive={0.08} />
      {/* Lithosphere base and asthenosphere transition */}
      <OrganicTube points={[[-3.2, -0.5, -0.1], [-2.2, -0.58, -0.1], [-1.2, -0.54, -0.1], [0, -0.48, -0.1], [1.2, -0.78, -0.1], [2.3, -0.96, -0.1], [3.2, -0.94, -0.1]]} radii={[0.055, 0.055, 0.06, 0.06, 0.06, 0.055, 0.05]} color="#38bdf8" />
      <Ribbon top={[[-3.2, -1.85], [-2.2, -1.75], [-1.2, -1.88], [0, -1.8], [1.2, -2.02], [2.3, -2.18], [3.2, -2.12]]} th={1.0} depth={2.4} color="#ea580c" opacity={0.44} emissive={0.12} />
      {faults.map((path, i) => <Tube key={`fault-${i}`} pts={path} r={0.025} color={i ? "#fca5a5" : "#fde68a"} opacity={0.86} emissive={0.1} seg={36} />)}
      {convection.map((curve, i) => (
        <group key={`mantle-flow-${i}`}>
          <Tube pts={curve.getPoints(28).map(a3)} r={0.035} color={i ? "#fb923c" : "#fbbf24"} opacity={0.65} emissive={0.1} seg={48} />
          <Traveler curve={curve} speed={0.07} offset={i * 0.5} color="#fde68a" size={0.08} />
        </group>
      ))}
    </group>
  );
}

function RocksScene() {
  const crystals = (seed: number, count: number, color: string) => (
    <Swarm count={count} seed={seed} size={0.07} colors={[color, "#9ca3af", "#d1d5db"]} region={inEllipsoid(0.8, 0.72, 0.72, 0.12)} shape="ico" stretch={[1.1, 0.8, 0.9]} opacity={0.94} emissive={0.025} />
  );
  return (
    <group>
      {/* Igneous specimen: interlocking mineral crystals in a compact matrix */}
      <group position={[-2.35, 0, 0]}>
        <Blob r={0.92} scale={[0.95, 0.83, 0.88]} color="#374151" opacity={0.98} amp={0.12} freq={5.2} seed={41} detail={5} emissive={0.015} />
        {crystals(1, 180, "#9ca3af")}
        <Swarm count={28} seed={2} size={0.052} colors={["#f8fafc", "#d1d5db"]} region={inEllipsoid(0.76, 0.64, 0.66, 0.18)} shape="ico" stretch={[1.3, 0.75, 0.8]} opacity={0.9} emissive={0.03} />
        <Tube pts={[[-0.75, 0.28, 0.42], [-0.2, 0.45, 0.51], [0.35, 0.24, 0.54], [0.72, -0.08, 0.4]]} r={0.018} color="#d1d5db" opacity={0.72} emissive={0.02} />
      </group>
      {/* Sedimentary specimen: visible bedding planes and rounded clastic grains */}
      <group position={[0, 0, 0]}>
        <Blob r={0.92} scale={[0.95, 0.86, 0.82]} color="#9a7653" opacity={0.96} amp={0.065} freq={4.4} seed={52} detail={5} emissive={0.015} />
        {[-0.42, -0.18, 0.08, 0.34].map((y, i) => (
          <Tube key={`bed-${i}`} pts={[[-0.8, y, 0.34], [-0.42, y + 0.07 * (i % 2 ? 1 : -1), 0.56], [0.12, y + 0.03, 0.58], [0.74, y - 0.04, 0.34]]} r={0.028} color={i % 2 ? "#d6b48b" : "#6b4f37"} opacity={0.9} emissive={0.015} seg={32} />
        ))}
        <Swarm count={110} seed={3} size={0.035} colors={["#e7cba7", "#78583e", "#c6a17c"]} region={inEllipsoid(0.82, 0.74, 0.7, 0.08)} shape="sphere" opacity={0.78} emissive={0.01} />
      </group>
      {/* Metamorphic specimen: folded mineral banding and aligned mica flakes */}
      <group position={[2.35, 0, 0]}>
        <Blob r={0.92} scale={[1.0, 0.82, 0.82]} color="#365b4a" opacity={0.96} amp={0.09} freq={5.8} seed={63} detail={5} emissive={0.02} />
        {Array.from({ length: 8 }, (_, i) => {
          const y = (i - 3.5) * 0.18;
          return <Tube key={`foliation-${i}`} pts={[[-0.82, y + 0.12 * Math.sin(i), 0.28], [-0.42, y + 0.18 * Math.sin(i + 1), 0.52], [0.12, y + 0.13 * Math.sin(i + 2), 0.57], [0.78, y + 0.08 * Math.sin(i + 3), 0.31]]} r={0.025 + (i % 3) * 0.004} color={i % 2 ? "#a7c7b1" : "#64748b"} opacity={0.9} emissive={0.03} seg={34} />;
        })}
        <Swarm count={86} seed={4} size={0.045} colors={["#cbd5e1", "#94a3b8", "#86a995"]} region={inEllipsoid(0.8, 0.7, 0.7, 0.1)} shape="box" stretch={[1.8, 0.35, 0.6]} opacity={0.85} emissive={0.02} />
      </group>
    </group>
  );
}

/* ============================================================
 * سجل المشاهد (30 مجسماً)
 * ============================================================ */
type SceneC = ComponentType<SP>;

const SCENES: Record<ModuleId, SceneC[]> = {
  "nervous-regulation": [NervousSystemScene, SpinalCordScene, NeuronScene, SynapseScene, MolecularSynapseScene],
  "hormonal-regulation": [OrganismHormoneScene, PancreasScene, IsletScene, AlphaBetaScene, HormoneMoleculesScene],
  "neuro-hormonal-coordination": [BrainScene, HypoPituitaryScene, GonadsScene, FollicleTubuleScene, HormonesScene],
  "living-organism": [LivingBeingsScene, CellsCompareScene, OrganellesScene, MitoChloroScene, MetabolismScene],
  "biodiversity-foundations": [CellScene, NucleusScene, ChromosomeScene, ChromatinScene, DnaScene],
  "global-tectonics": [EarthScene, PlatesScene, RidgeTrenchScene, LithosphereScene, RocksScene],
};

interface PartTarget {
  element: number;
  position: V3;
  /** موضع التسمية نسبةً للعلامة (يُستعمل مع الخط الواصل خارج الجسم) */
  labelOffset?: V3;
}

/** مشاهد يُعرض فيها اسم كل عضو دائماً */
const ALWAYS_LABEL = new Set(['nervous-regulation:0', 'hormonal-regulation:0']);

const PART_TARGETS: Record<ModuleId, Record<number, PartTarget[]>> = {
  "nervous-regulation": {
    0: [{ element: 0, position: [0, 2.18, 0.5], labelOffset: [2.9, 0.42, 0] }, { element: 1, position: [0, 1.8, 0.45], labelOffset: [-2.9, 0.4, 0] }, { element: 2, position: [0, 1.56, 0.4], labelOffset: [2.9, 0.24, 0] }, { element: 3, position: [0, 0.3, 0.35], labelOffset: [-2.9, 0.8, 0] }, { element: 4, position: [1.1, 0.45, 0.2], labelOffset: [1.8, 0.25, 0] }, { element: 5, position: [1.17, -0.32, 0.25], labelOffset: [1.73, 0.02, 0] }, { element: 6, position: [-0.88, 0.7, 0.3], labelOffset: [-2.02, -0.6, 0] }],
    1: [{ element: 0, position: [-1.55, -0.25, 1.06] }, { element: 1, position: [-2.36, -0.31, 0.47] }, { element: 2, position: [-0.94, -0.02, 1.62] }, { element: 3, position: [-1.04, -1.25, 0.87] }, { element: 4, position: [-0.09, 0.71, 1.27] }, { element: 5, position: [0.03, -1.03, 0.4] }, { element: 6, position: [1.24, -0.39, 1.6] }, { element: 7, position: [-1.55, -0.5, 0.92] }],
    2: [{ element: 0, position: [-2.4, 0.1, 0.1] }, { element: 1, position: [-3, 0.7, 0.1] }, { element: 2, position: [-1.9, -0.05, 0.3] }, { element: 3, position: [0.4, 0.05, 0] }, { element: 4, position: [0.8, 0.1, 0] }, { element: 5, position: [-0.25, -0.06, 0.3] }, { element: 6, position: [2.7, 0.15, 0.1] }, { element: 7, position: [0.25, -2, 0.55] }],
    3: [{ element: 0, position: [0, 0.4, 0.4] }, { element: 1, position: [0, 1.1, 0] }, { element: 3, position: [1.5, -0.08, 0.5] }, { element: 4, position: [0, -0.7, 0] }, { element: 5, position: [-1.8, -1.42, 0.8] }, { element: 6, position: [0.8, -1.28, 0.3] }],
    4: [{ element: 0, position: [1.3, 0.4, 0.5] }, { element: 1, position: [-1.35, 0.62, 0.4] }, { element: 2, position: [0, -0.46, 0.35] }, { element: 3, position: [0.9, -1.5, 0] }, { element: 4, position: [0, -0.2, 0] }],
  },
  "hormonal-regulation": {
    0: [{ element: 0, position: [0, -0.2, 0.4], labelOffset: [-2.9, -0.3, 0] }, { element: 1, position: [-0.28, 0.45, 0.4], labelOffset: [-2.62, 0.35, 0] }, { element: 2, position: [0.25, 0.34, 0.3], labelOffset: [2.65, 0.56, 0] }, { element: 3, position: [0.62, 0.1, 0.3], labelOffset: [2.28, 0, 0] }],
    1: [{ element: 0, position: [-0.3, 0.1, 0.2] }, { element: 1, position: [-0.6, 0.25, 0] }, { element: 3, position: [-1.6, 0.35, 0.35] }, { element: 4, position: [0.7, 0.1, 0.2] }, { element: 5, position: [-0.8, -0.66, 0.35] }],
    2: [{ element: 0, position: [0, 0, 0.4] }, { element: 2, position: [0.1, 0.65, 0.3] }, { element: 3, position: [-1.05, 0.75, 0.55] }, { element: 4, position: [0.8, 0.8, 0.2] }, { element: 5, position: [-0.5, 0, 0.3] }],
    3: [{ element: 0, position: [-1.7, 0.2, 0.3] }, { element: 1, position: [1.7, 0.2, 0.3] }, { element: 2, position: [-1.6, 0.55, 0.3] }, { element: 3, position: [-1.32, 0.57, 0.4] }, { element: 4, position: [-1.28, 0.01, 0.55] }, { element: 5, position: [-2.17, -0.08, 0.5] }, { element: 6, position: [0, -2.2, 0.35] }],
    4: [{ element: 0, position: [-1.7, 1.8, 0] }, { element: 1, position: [-2.1, 1, 0.4] }, { element: 2, position: [-1.5, 0.45, 0.35] }, { element: 3, position: [-2.1, -1.4, 0] }, { element: 4, position: [2, 1.1, 0] }, { element: 5, position: [2, -0.9, 0] }],
  },
  "neuro-hormonal-coordination": {
    0: [{ element: 0, position: [0, 0.3, 0.4] }, { element: 1, position: [0, -0.2, 0.7] }, { element: 3, position: [0, -0.68, 0.65] }, { element: 4, position: [0, -0.45, 0.45] }, { element: 5, position: [-0.6, -0.5, 0.7] }],
    1: [{ element: 0, position: [0, 1.55, 0.5] }, { element: 1, position: [0.3, 1.44, 0.45] }, { element: 2, position: [-0.4, 0.6, 0.5] }, { element: 3, position: [-0.5, -1.2, 0.8] }, { element: 4, position: [0.6, -1.2, 0.6] }, { element: 5, position: [0, 0.65, 0.35] }, { element: 6, position: [-2.8, -2.2, 0.3] }],
    2: [{ element: 0, position: [-1.9, 0, 0.5] }, { element: 1, position: [-1.75, -0.6, 0.5] }, { element: 2, position: [1.9, 0, 0.6] }, { element: 3, position: [2.2, 0.3, 0.55] }, { element: 4, position: [1.6, -0.3, 0.6] }, { element: 5, position: [2.8, 0.2, 0] }],
    3: [{ element: 1, position: [-1.8, 0.5, 0.9] }, { element: 2, position: [-1.14, -0.1, 0.55] }, { element: 3, position: [-2.45, 0.3, 0.6] }, { element: 4, position: [0.78, 0, 0.4] }, { element: 5, position: [1.9, 0.5, 0.3] }, { element: 6, position: [1.9, -0.9, 0.3] }, { element: 7, position: [3.4, 0.7, 0.2] }],
    4: [{ element: 0, position: [-2.4, 0.9, 0.45] }, { element: 1, position: [-0.7, 0.9, 0.45] }, { element: 2, position: [-2.4, -1.25, 0.5] }, { element: 3, position: [2, 1.4, 0.5] }, { element: 4, position: [2, -0.6, 0.6] }, { element: 7, position: [0, -2.35, 0.55] }],
  },
  "living-organism": {
    0: [{ element: 0, position: [-1.9, 0.1, 0.3] }, { element: 1, position: [1.9, -0.8, 0.3] }, { element: 2, position: [0, 1, 0.4] }, { element: 3, position: [-1.9, -2.35, 0.2] }, { element: 4, position: [3.2, -0.4, 0.4] }, { element: 5, position: [-1.4, 0.05, 0.4] }],
    1: [{ element: 0, position: [-1.9, 0.1, 0.4] }, { element: 1, position: [1.9, 0.1, 0.4] }, { element: 2, position: [0.9, -0.6, 0.8] }, { element: 3, position: [2, -0.1, 0.5] }, { element: 4, position: [-3, 0.6, 0.5] }, { element: 5, position: [-1.5, -0.2, 0.6] }],
    2: [{ element: 0, position: [0, 1.5, 0.6] }, { element: 1, position: [-2.09, 0.46, 0.7] }, { element: 2, position: [-1.34, -1.2, 0.6] }, { element: 3, position: [-0.62, -0.15, 0.55] }, { element: 4, position: [1.29, -1.19, 0.7] }, { element: 5, position: [0.9, 0.3, 0.7] }, { element: 6, position: [2.09, 0.46, 0.7] }],
    3: [{ element: 0, position: [-3.1, 0.45, 0.6] }, { element: 1, position: [-1.9, 0.25, 0.65] }, { element: 2, position: [-1.4, -0.25, 0.5] }, { element: 4, position: [3.1, 0.4, 0.6] }, { element: 5, position: [1.02, 0.35, 0.55] }, { element: 6, position: [2.78, 0.35, 0.55] }, { element: 7, position: [1.9, -0.45, 0.55] }],
    4: [{ element: 0, position: [-2.1, -0.8, 0.3] }, { element: 2, position: [-2.4, -0.55, 0.55] }, { element: 3, position: [-1, -0.8, 0.4] }, { element: 4, position: [1.7, -0.8, 0.4] }, { element: 6, position: [-1.9, -0.2, 0.45] }, { element: 7, position: [-1, 0.8, 0.45] }],
  },
  "biodiversity-foundations": {
    0: [{ element: 0, position: [0, 0, 0.4] }, { element: 1, position: [0, 0.1, 0.5] }, { element: 2, position: [-1.3, -1, 0.4] }, { element: 3, position: [1.5, 1.4, 0.6] }, { element: 4, position: [0.35, -0.4, 0.5] }],
    1: [{ element: 0, position: [1.4, 1.2, 1] }, { element: 1, position: [0.83, 1.4, 1.24] }, { element: 2, position: [0.4, 0.2, 0.75] }, { element: 3, position: [-0.8, 0.9, 0.6] }, { element: 5, position: [-0.9, -0.8, 0.7] }],
    2: [{ element: 0, position: [-0.2, 1.4, 0.3] }, { element: 1, position: [0.3, 0.9, 0.4] }, { element: 2, position: [0, 0, 0.55] }, { element: 3, position: [0.2, -1.4, 0.3] }],
    3: [{ element: 0, position: [-3.2, -0.35, 0.4] }, { element: 1, position: [0, 0.2, 0.7] }, { element: 2, position: [-1.3, 0.4, 0.5] }, { element: 3, position: [1.8, -0.45, 0.3] }, { element: 5, position: [-1.95, 0.1, 0.25] }],
    4: [{ element: 0, position: [0, 1.5, 1.1] }, { element: 1, position: [0.55, -0.4, 0.85] }, { element: 2, position: [0.45, -2.16, 0.5] }, { element: 3, position: [-0.1, -1.84, 0.7] }, { element: 4, position: [0.4, -2, 1.05] }],
  },
  "global-tectonics": {
    0: [{ element: 0, position: [0, 1.95, 0.2] }, { element: 1, position: [0, 1.45, 0.2] }, { element: 2, position: [0, 0.8, 0.2] }, { element: 4, position: [0.8, -0.25, 0.62] }],
    1: [{ element: 0, position: [0, 1.7, 0.2] }, { element: 1, position: [-1.2, 1.2, 0.3] }, { element: 2, position: [-2.07, 0.35, 0.35] }, { element: 3, position: [0, 0.55, 0.35] }, { element: 4, position: [2.07, 0.35, 0.3] }],
    2: [{ element: 0, position: [-1.38, 0.88, 0.12] }, { element: 1, position: [-1.53, 0.34, 0.12] }, { element: 2, position: [-2.1, 0.7, 0.3] }, { element: 4, position: [1.5, 0.2, 0.12] }, { element: 5, position: [2.2, -0.5, 0.12] }, { element: 6, position: [2.04, -0.35, 0.25] }, { element: 7, position: [1.98, 1.5, 0] }],
    3: [{ element: 0, position: [-1.6, 0.9, 0.5] }, { element: 1, position: [2, 0.95, 0.7] }, { element: 2, position: [-1, -0.2, 0.75] }, { element: 3, position: [0, -0.7, 0.5] }, { element: 4, position: [0, -1.8, 0.5] }, { element: 5, position: [-2, -0.4, 0.35] }],
    4: [{ element: 0, position: [-2.3, 0, 0.9] }, { element: 1, position: [0, 0, 0.9] }, { element: 2, position: [2.3, 0, 0.9] }],
  },
};

/** تسمية ثلاثية الأبعاد (Sprite) بدل drei/Html، لأن Html ينشئ جذر React مستقلاً ويُفكَّك أثناء التصيير فيسبب removeChild */
function Label3D({ text, p = [0, 0, 0], border = "#38bdf8", textColor = "#f8fafc", fill = "rgba(4, 12, 24, 0.92)", height = 0.3, onClick, onHover }: { text: string; p?: V3; border?: string; textColor?: string; fill?: string; height?: number; onClick?: () => void; onHover?: (over: boolean) => void }) {
  const { texture, w, h } = useMemo(() => {
    const px = 30;
    const font = `700 ${px}px "Segoe UI", Tahoma, Arial, sans-serif`;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.font = font;
    // التفاف السطور عند حدود الكلمات (نحو 18 حرفاً للسطر)
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > 18 && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    const lineH = px + 8;
    const cw = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + 40;
    const ch = lines.length * lineH + 22;
    const dpr = 2;
    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    ctx.scale(dpr, dpr);
    const r = 14;
    ctx.beginPath();
    ctx.moveTo(r, 1);
    ctx.arcTo(cw - 1, 1, cw - 1, ch - 1, r);
    ctx.arcTo(cw - 1, ch - 1, 1, ch - 1, r);
    ctx.arcTo(1, ch - 1, 1, 1, r);
    ctx.arcTo(1, 1, cw - 1, 1, r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.font = font;
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = textColor;
    lines.forEach((l, i) => ctx.fillText(l, cw / 2, 11 + lineH * i + lineH / 2));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return { texture: map, w: cw, h: ch };
  }, [text, border, textColor, fill]);
  useEffect(() => () => texture.dispose(), [texture]);
  const unit = height / 60;
  return (
    <sprite
      position={p}
      scale={[w * unit, h * unit, 1]}
      renderOrder={999}
      onClick={onClick ? (event) => { event.stopPropagation(); onClick(); } : undefined}
      onPointerOver={onHover ? (event) => { event.stopPropagation(); onHover(true); } : undefined}
      onPointerOut={onHover ? () => onHover(false) : undefined}
    >
      <spriteMaterial map={texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

function PartMarker({ label, position, selected, color, onSelect, labelOffset, always = false }: { label: string; position: V3; selected: boolean; color: string; onSelect: (label: string) => void; labelOffset?: V3; always?: boolean }) {
  const [hovered, setHovered] = useState(false);
  const active = selected || hovered || always;
  const offset: V3 = labelOffset ?? [0, 0.34, 0];
  return (
    <group position={position}>
      <mesh
        onClick={(event) => {
          event.stopPropagation();
          onSelect(label);
        }}
        onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = ""; }}
      >
        <sphereGeometry args={[selected ? 0.16 : 0.1, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={selected ? 0.95 : 0.85} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, -0.012]}>
        <ringGeometry args={[selected ? 0.2 : 0.15, selected ? 0.24 : 0.18, 40]} />
        <meshBasicMaterial color={color} transparent opacity={selected ? 1 : 0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* خط توصيل بين العلامة وتسميتها خارج الجسم */}
      {labelOffset && active && <Bond a={[0, 0, 0]} b={labelOffset} r={0.008} color={color} opacity={0.65} />}
      {/* التسمية تظهر عند التحديد أو المرور، أو دائماً في مشاهد الأعضاء الكاملة */}
      {active && <Label3D text={label} p={offset} border={color} height={0.34} fill={selected ? "rgba(20, 30, 52, 0.96)" : "rgba(4, 12, 24, 0.92)"} onClick={() => onSelect(label)} onHover={setHovered} />}
    </group>
  );
}

const LEVEL_DISTANCE = [8.2, 7.6, 7.4, 7.0, 6.6];
/** مسافات خاصة بالوحدة: مشاهد التنظيم العصبي كانت تُقص بالواجهة العلوية */
const LEVEL_DISTANCE_BY_MODULE: Partial<Record<ModuleId, number[]>> = { "nervous-regulation": [10.6, 8.4, 8.2, 9.0, 8.6], "hormonal-regulation": [10.6, 7.6, 7.4, 7.0, 6.6] };
const layerOpacityCache = new WeakMap<THREE.Object3D, { material: THREE.Material; opacity: number }[]>();

function setOpacity(root: THREE.Object3D, factor: number) {
  const cached = layerOpacityCache.get(root);
  if (cached) {
    for (const entry of cached) entry.material.opacity = entry.opacity * factor;
    return;
  }

  const entries: { material: THREE.Material; opacity: number }[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.material) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      material.transparent = true;
      entries.push({ material, opacity: material.opacity });
    }
  });
  layerOpacityCache.set(root, entries);
  for (const entry of entries) entry.material.opacity = entry.opacity * factor;
}

/* ============================================================
 * البنية التحتية للمسرح
 * ============================================================ */
interface LayerInfo {
  id: number;
  key: string;
  moduleId: ModuleId;
  level: number;
  phase: "in" | "out";
  t0: number;
  dir: 1 | -1;
}

const DUR = 1100;
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

function Layer({ info, theme, parts, selectedPart, onSelectPart, onDone }: { info: LayerInfo; theme: Theme; parts: string[]; selectedPart: string | null; onSelectPart: (part: string) => void; onDone: (id: number) => void }) {
  const ref = useRef<THREE.Group>(null!);
  const settled = useRef(false);
  const done = useRef(false);
  const Scene = SCENES[info.moduleId][info.level];
  useFrame(() => {
    if (settled.current && info.phase === "in") return;
    const p = clamp((performance.now() - info.t0) / DUR, 0, 1);
    const e = easeOut(p);
    let s = 1;
    let o = 1;
    if (info.phase === "in") {
      s = THREE.MathUtils.lerp(info.dir === 1 ? 0.3 : 2.4, 1, e);
      o = e;
    } else {
      s = THREE.MathUtils.lerp(1, info.dir === 1 ? 3.0 : 0.3, e);
      o = 1 - e;
    }
    ref.current.scale.setScalar(Math.max(s, 0.0001));
    setOpacity(ref.current, o);
    if (p >= 1) {
      if (info.phase === "in") settled.current = true;
      else if (!done.current) {
        done.current = true;
        queueMicrotask(() => onDone(info.id));
      }
    }
  });
  return (
    <group ref={ref} scale={info.phase === "in" ? 0.0001 : 1}>
      <Scene t={theme} />
      {info.phase === "in" && (PART_TARGETS[info.moduleId][info.level] ?? []).map((target) => {
        const label = parts[target.element];
        if (!label) return null;
        return <PartMarker key={`${target.element}-${label}`} label={label} position={target.position} labelOffset={target.labelOffset} always={ALWAYS_LABEL.has(`${info.moduleId}:${info.level}`)} selected={selectedPart === label} color={theme.glow} onSelect={onSelectPart} />;
      })}
    </group>
  );
}

function Transitioner({ moduleId, level, dir, theme, parts, selectedPart, onSelectPart }: { moduleId: ModuleId; level: number; dir: 1 | -1; theme: Theme; parts: string[]; selectedPart: string | null; onSelectPart: (part: string) => void }) {
  const idRef = useRef(1);
  const punch = useRef<THREE.Group>(null!);
  const key = `${moduleId}:${level}`;
  const [layers, setLayers] = useState<LayerInfo[]>(() => [{ id: 0, key, moduleId, level, phase: "in", t0: performance.now(), dir }]);

  useEffect(() => {
    setLayers((prev) => {
      if (prev.some((l) => l.key === key && l.phase === "in")) return prev;
      const now = performance.now();
      const out = prev.map((l) => (l.phase === "in" ? { ...l, phase: "out" as const, t0: now, dir } : l));
      return [...out, { id: idRef.current++, key, moduleId, level, phase: "in" as const, t0: now, dir }];
    });
    if (punch.current) punch.current.position.z = dir === 1 ? 2.4 : -2.4;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useFrame((_, dt) => {
    punch.current.position.z = THREE.MathUtils.damp(punch.current.position.z, 0, 2.6, dt);
  });

  return (
    <group ref={punch}>
      {layers.map((l) => (
        <Layer key={l.id} info={l} theme={theme} parts={parts} selectedPart={selectedPart} onSelectPart={onSelectPart} onDone={(id) => setLayers((p) => p.filter((x) => x.id !== id))} />
      ))}
    </group>
  );
}

function StageOffset({ shift, children }: { shift: number; children?: ReactNode }) {
  const outer = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    outer.current.position.y = THREE.MathUtils.damp(outer.current.position.y, shift, 4, dt);
  });
  return <group ref={outer}>{children}</group>;
}

function CameraRig({ level, moduleId, parts, selectedPart, controlsRef }: { level: number; moduleId: ModuleId; parts: string[]; selectedPart: string | null; controlsRef: RefObject<OrbitControlsImpl | null> }) {
  const { camera, size } = useThree();
  const until = useRef(0);
  const focus = useMemo(() => {
    const target = (PART_TARGETS[moduleId][level] ?? []).find((part) => parts[part.element] === selectedPart);
    return target ? new THREE.Vector3(...target.position) : ZERO;
  }, [level, moduleId, parts, selectedPart]);
  useEffect(() => {
    until.current = performance.now() + 1800;
  }, [level, moduleId, size.width, size.height]);
  useFrame((_, dt) => {
    const controls = controlsRef.current;
    if (controls) {
      controls.target.lerp(focus, 1 - Math.exp(-dt * 4));
      controls.update();
    }
    if (performance.now() <= until.current) {
      const aspect = size.width / size.height;
      const k = aspect < 1 ? Math.min(1.9, 0.95 / aspect) : 1;
      const goal = (LEVEL_DISTANCE_BY_MODULE[moduleId] ?? LEVEL_DISTANCE)[level] * k;
      const target = controls?.target ?? ZERO;
      const off = camera.position.clone().sub(target);
      const next = THREE.MathUtils.damp(off.length(), goal, 3.2, dt);
      camera.position.copy(target).addScaledVector(off.normalize(), next);
    }
  });
  return null;
}

function StageCameraControls({ controlsRef }: { controlsRef: RefObject<OrbitControlsImpl | null> }) {
  const act = (action: "zoom-in" | "zoom-out" | "reset") => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (action === "zoom-in") controls.dollyIn(1.2);
    else if (action === "zoom-out") controls.dollyOut(1.2);
    else controls.reset();
    controls.update();
  };
  const btn = "pointer-events-auto grid h-9 w-9 place-items-center rounded-xl border border-cyan-300/25 bg-slate-950/80 text-lg font-bold text-cyan-100 shadow-lg backdrop-blur transition hover:border-cyan-200/60 hover:bg-slate-900";
  return (
    <div dir="rtl" className="pointer-events-none absolute left-4 top-[42%] z-20 flex flex-col gap-1.5 lg:bottom-5 lg:left-5 lg:top-auto">
      <button type="button" aria-label="تكبير المجسم" title="تكبير" onClick={() => act("zoom-in")} className={btn}>+</button>
      <button type="button" aria-label="تصغير المجسم" title="تصغير" onClick={() => act("zoom-out")} className={btn}>−</button>
      <button type="button" aria-label="إعادة ضبط زاوية المجسم" title="إعادة ضبط زاوية المجسم" onClick={() => act("reset")} className={btn}>↺</button>
    </div>
  );
}

function HologramBase({ t }: SP) {
  const scan = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => {
    const k = (clock.elapsedTime * 0.35) % 1;
    scan.current.position.y = k * 5.6;
    (scan.current.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.sin(k * PI);
  });
  return (
    <group position={[0, -3.1, 0]}>
      {[1.2, 2.2, 3.2, 4.2].map((r) => (
        <mesh key={r} rotation={[-PI / 2, 0, 0]}>
          <ringGeometry args={[r - 0.015, r, 96]} />
          <meshBasicMaterial color={t.glow} transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh rotation={[-PI / 2, 0, 0]}>
        <circleGeometry args={[4.2, 64]} />
        <meshBasicMaterial color={t.primary} transparent opacity={0.07} />
      </mesh>
      <mesh position={[0, 2.8, 0]}>
        <cylinderGeometry args={[4.0, 1.0, 5.6, 48, 1, true]} />
        <meshBasicMaterial color={t.glow} transparent opacity={0.035} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={scan} rotation={[-PI / 2, 0, 0]}>
        <ringGeometry args={[3.85, 4.0, 96]} />
        <meshBasicMaterial color={t.secondary} transparent opacity={0.3} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Particles({ t }: SP) {
  const ref = useRef<THREE.Points>(null!);
  const pos = useMemo(() => {
    const r = rng(99);
    const a = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const v = dirOf(r).multiplyScalar(4 + r() * 6);
      a[i * 3] = v.x;
      a[i * 3 + 1] = v.y;
      a[i * 3 + 2] = v.z;
    }
    return a;
  }, []);
  useFrame((_, dt) => {
    ref.current.rotation.y += dt * 0.02;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial color={t.secondary} size={0.035} transparent opacity={0.6} sizeAttenuation depthWrite={false} />
    </points>
  );
}

/* ============================================================
 * المكوّن الرئيسي
 * ============================================================ */
interface StageProps {
  moduleId: ModuleId;
  /** 0..4 */
  level: number;
  /** 1 = غوص أعمق، -1 = رجوع */
  dir: 1 | -1;
  theme: Theme;
  /** إزاحة المجسم للأعلى (عند تغطية الدرج السفلي لجزء من الشاشة) */
  shift?: number;
  parts: string[];
  selectedPart: string | null;
  onSelectPart: (part: string) => void;
}

export default function Hologram3DStage({ moduleId, level, dir, theme, shift = 0, parts, selectedPart, onSelectPart }: StageProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const handleCanvasKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      controls.setAzimuthalAngle(controls.getAzimuthalAngle() + (event.key === "ArrowLeft" ? 0.18 : -0.18));
      controls.update();
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      controls.dollyIn(1.15);
      controls.update();
    } else if (event.key === "-") {
      event.preventDefault();
      controls.dollyOut(1.15);
      controls.update();
    } else if (event.key === "0") {
      event.preventDefault();
      controls.reset();
    }
  };
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
    <Canvas
      tabIndex={0}
      aria-label="المجسم ثلاثي الأبعاد. استخدم الأسهم الأفقية للدوران ومفتاحي زائد وناقص للتقريب."
      onKeyDown={handleCanvasKeyDown}
      dpr={[1, 1.35]}
      camera={{ position: [0, 0.8, 8.2], fov: 45, near: 0.1, far: 100 }}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false, toneMapping: THREE.ACESFilmicToneMapping }}
      style={{ touchAction: "none", background: "#050811" }}
    >
      <color attach="background" args={["#050811"]} />
      <fog attach="fog" args={["#050811", 14, 30]} />
      <ambientLight intensity={0.38} />
      <hemisphereLight args={["#dbeafe", "#07111f", 0.9]} />
      <pointLight position={[4, 4, 5]} intensity={28} color={theme.glow} distance={18} decay={2} />
      <pointLight position={[-5, -2, 3]} intensity={18} color={theme.secondary} distance={16} decay={2} />
      <directionalLight position={[0, 6, 4]} intensity={1.15} />
      <directionalLight position={[-4, 1, -5]} intensity={0.55} color="#93c5fd" />

      <HologramBase t={theme} />
      <Particles t={theme} />

      <StageOffset shift={shift}>
        <Transitioner moduleId={moduleId} level={level} dir={dir} theme={theme} parts={parts} selectedPart={selectedPart} onSelectPart={onSelectPart} />
      </StageOffset>

      <CameraRig level={level} moduleId={moduleId} parts={parts} selectedPart={selectedPart} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.7}
        zoomSpeed={0.8}
        minDistance={3}
        maxDistance={20}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
    </Canvas>
    <StageCameraControls controlsRef={controlsRef} />
    </div>
  );
}
