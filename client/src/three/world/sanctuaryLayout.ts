// 신앙의 공간 3곳의 실제 크기(미터) — 장면(sanctuary.tsx)과 이동·충돌 정보(rooms.tsx)가 같은 값을 쓴다.
// 아바타 키는 약 1.65~1.72m. 실제 건물 비례를 참고해 사람이 작게 느껴질 만큼 크고 층고를 높게 잡았다.

/** 사찰: 마당 반지름 44m, 대웅전 30×22m·천장 11m(가운데 우물천장 13m) */
export const T = {
  yardR: 44, gateZ: 42,
  hall: { x0: -15, x1: 15, z0: -30, z1: -8, h: 11, coffer: 13 },
  bays: [-15, -9, -3, 3, 9, 15], // 정면 기둥 x (5칸, 칸마다 6m)
  doorH: 5.2,
  altar: { x0: -10.5, x1: 10.5, z0: -29.6, z1: -25, h: 1.5 },
  innerCols: [[-9, -13], [9, -13], [-9, -20], [9, -20]] as [number, number][],
  /** 마당 양쪽의 두 석탑(가운데 길을 비워 카메라가 가리지 않게) */
  pagodas: [[-10, 4], [10, 4]] as [number, number][],
  stoneLanterns: [[-4, -2.5], [4, -2.5]] as [number, number][],
  bell: [25, -6] as [number, number],
  pond: { x: -24, z: 14, r: 6 },
  lanternRows: [16, 22],
  /** 좌선 방석: 11개 × 6줄 */
  cushions: (() => { const out: [number, number][] = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 11; c++) out.push([-7 + c * 1.4, -12.2 - r * 1.75]); return out; })(),
};

/** 교회: 예배당 22×44m, 벽 10m·용마루 17m, 장의자 13줄 × 2 */
export const C = {
  in: { x0: -11, x1: 11, z0: -24, z1: 20, h: 10, ridge: 17 },
  door: 2.2,
  plazaZ: 44,
  pewRows: Array.from({ length: 13 }, (_, i) => -9 + i * 2.0),
  pewBanks: [[-9.6, -2], [2, 9.6]] as [number, number][],
  chancel: { z0: -24, z1: -15, h: 0.6 },
  windowsZ: [-17, -10, -3, 4, 11],
};

/** 성당: 내부 34×72m, 신랑 궁륭 24m·측랑 12m, 장의자 22줄 × 2 */
export const K = {
  in: { x0: -17, x1: 17, z0: -48, z1: 24, nave: 9, h: 24, aisleH: 12 },
  door: 3.2,
  colZ: Array.from({ length: 9 }, (_, i) => -38 + i * 7),
  pewRows: Array.from({ length: 22 }, (_, i) => -31 + i * 2.1),
  pewBanks: [[-7.6, -1.6], [1.6, 7.6]] as [number, number][],
  sanctuary: { z0: -48, z1: -36, x0: -8, x1: 8, h: 0.9 },
  plazaZ: 62,
  towersX: 13,
};

/** 장의자 좌석 위치(한 장의자에 앉을 자리 여러 개) — 앉기 동작이 가장 가까운 자리로 이동 */
export function pewSeats(rows: number[], banks: [number, number][], per: number, back = 0.12) {
  const out: { x: number; z: number; ry: number }[] = [];
  for (const z of rows) for (const [a, b] of banks) for (let i = 0; i < per; i++) out.push({ x: a + ((b - a) * (i + 0.5)) / per, z: z + back, ry: Math.PI });
  return out;
}
