// 네 가지 3D 공간 — 소원의 정원 / 사찰 / 교회 / 성당. 모든 형태는 기본 도형으로 직접 구성(외부 에셋 없음).
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { Lantern, Candle, WishTags, Ground } from './props';
import { SkyDome, TwinkleStars, BlossomTree, GlowOrb, CrescentMoon, PALETTE, pearlMaterial } from '../common';
import type { PublicWish } from './useWorldSocket';
import { T, C, K, pewSeats } from './sanctuaryLayout';

export type RoomId = 'garden' | 'temple' | 'church' | 'cathedral';
export type Action = 'wish' | 'lantern' | 'prayer' | 'breath' | 'beads' | 'candle' | 'sit' | 'meditate' | 'gassho' | 'pray' | 'kneel' | 'petal' | 'info';
/** short = 멀리서도 보이는 표지 이름, desc = '할 수 있는 일' 목록의 설명 */
export interface Interactable { id: string; label: string; pos: [number, number]; radius: number; action: Action; info?: string; short?: string; desc?: string }

export interface RoomDef {
  id: RoomId; name: string; en: string; sound: 'garden' | 'temple' | 'church' | 'cathedral';
  spawn: [number, number];
  bounds: { kind: 'circle'; r: number } | { kind: 'rect'; minX: number; maxX: number; minZ: number; maxZ: number };
  obstacles: { x: number; z: number; r: number }[];
  rects?: { minX: number; maxX: number; minZ: number; maxZ: number }[];
  /** 실내 구역 — 들어가면 카메라가 가까워지고 지붕·앞벽이 숨는다. cam = [높이, 뒤 거리] */
  /** 앉을 자리(방석·장의자) — 앉기·좌선은 가장 가까운 자리로 옮겨 앉는다 */
  seats?: { x: number; z: number; ry: number }[];
  interiors?: { id: string; minX: number; maxX: number; minZ: number; maxZ: number; cam: [number, number] | [number, number, number] }[];
  interactables: Interactable[];
  lightables: string[];
  intro: string;
  cultural: string;
}

export const ROOMS: Record<RoomId, RoomDef> = {
  garden: {
    id: 'garden', name: '소원의 정원', en: 'Wish Garden', sound: 'garden', spawn: [0, 14],
    bounds: { kind: 'circle', r: 25 },
    obstacles: [{ x: 0, z: 0, r: 2.4 }, { x: -11, z: 5, r: 4.2 }, { x: 13, z: -6, r: 1.2 }, { x: -13, z: -9, r: 1.2 }],
    interactables: [
      { id: 'wish-tree', label: '소원 나무에 소원 걸기', short: '소원 나무', pos: [0, 3.6], radius: 3.2, action: 'wish', desc: '소원을 적으면 나무에 빛 꼬리표로 걸려요. 공개/비공개를 고를 수 있어요.' },
      { id: 'pond', label: '연못에 꽃잎 띄우기', short: '꽃잎 연못', pos: [-6.4, 5.5], radius: 2.6, action: 'petal', desc: '연못에 꽃잎을 띄우고 잔잔한 종소리를 들어요.' },
      { id: 'bench', label: '벤치에 고요히 앉기', short: '벤치', pos: [9, 7], radius: 2.2, action: 'sit', desc: '벤치에 앉아 정원을 바라봐요.' },
      { id: 'circle', label: '별빛 원에서 호흡 가다듬기', short: '호흡의 원', pos: [8, -9], radius: 2.6, action: 'breath', desc: '안내에 맞춰 천천히 숨을 들이쉬고 내쉬어요.' },
    ],
    lightables: ['tree-1', 'tree-2', 'tree-3', 'tree-4', 'tree-5', 'tree-6'],
    intro: '거대한 소원 나무와 꽃잎이 흩날리는 연못이 있는 정원이에요. 소원을 적어 나무에 빛으로 걸어 보세요.',
    cultural: '소원의 정원은 특정 종교와 무관한 페이텔리아의 창작 공간입니다.',
  },
  temple: {
    id: 'temple', name: '고요한 산사', en: 'Temple of Stillness', sound: 'temple', spawn: [0, 33],
    bounds: { kind: 'circle', r: 43 },
    obstacles: [
      ...T.pagodas.map(([x, z]) => ({ x, z, r: 3.6 })), ...T.stoneLanterns.map(([x, z]) => ({ x, z, r: 1.0 })), { x: T.pond.x, z: T.pond.z, r: T.pond.r + 0.8 }, { x: T.bell[0], z: T.bell[1], r: 5 },
      ...[[-32, -8], [-33, 22], [31, 14], [28, 31], [-15, 35], [16, 37]].map(([x, z]) => ({ x, z, r: 0.9 })),
      ...T.innerCols.map(([x, z]) => ({ x, z, r: 0.75 })),
      ...[-9, -3, 3, 9].map((x) => ({ x, z: T.hall.z1 + 0.6, r: 0.5 })),
    ],
    rects: [
      { minX: T.hall.x0 - 0.6, maxX: T.hall.x1 + 0.6, minZ: T.hall.z0 - 0.6, maxZ: T.hall.z0 },
      { minX: T.hall.x0 - 0.6, maxX: T.hall.x0, minZ: T.hall.z0 - 0.6, maxZ: T.hall.z1 + 0.3 }, { minX: T.hall.x1, maxX: T.hall.x1 + 0.6, minZ: T.hall.z0 - 0.6, maxZ: T.hall.z1 + 0.3 },
      ...[[-15.6, -9], [-3, 3], [9, 15.6]].map(([a, b]) => ({ minX: a, maxX: b, minZ: T.hall.z1 - 0.3, maxZ: T.hall.z1 + 0.3 })),
      { minX: T.altar.x0 - 0.2, maxX: T.altar.x1 + 0.2, minZ: T.altar.z0 - 0.4, maxZ: T.altar.z1 },
      { minX: -2.6, maxX: 2.6, minZ: -24.3, maxZ: -22.9 },
    ],
    interiors: [{ id: 'hall', minX: T.hall.x0, maxX: T.hall.x1, minZ: T.hall.z0, maxZ: T.hall.z1, cam: [5.5, 8.5, 2.2] }, { id: 'gate', minX: -50, maxX: 50, minZ: 31, maxZ: 50, cam: [6.2, 11] }],
    seats: T.cushions.map(([x, z]) => ({ x, z, ry: Math.PI })),
    interactables: [
      { id: 'door', label: '법당 출입 예절 알아보기', short: '법당 옆문', pos: [6, -5.6], radius: 2.4, action: 'info', info: 'templehall', desc: '대웅전에 들어가는 문이에요. 가운데 문 대신 옆문을 쓰는 이유를 알려 드려요.' },
      { id: 'hall', label: '불상 앞에서 합장 반배하기', short: '불단 · 합장 반배', pos: [0, -21], radius: 2.6, action: 'gassho', desc: '불상 앞에서 두 손을 모으고(합장) 허리를 숙여(반배) 인사해요. 스님들이 계시면 함께 절해요.' },
      { id: 'mat', label: '방석에 앉아 좌선하기', short: '방석 · 좌선', pos: [-3, -15], radius: 2.6, action: 'meditate', desc: '법당의 방석을 직접 눌러도 앉을 수 있어요. 앉으면 호흡 안내가 열려요.' },
      { id: 'beads', label: '108 염주 굴리기', short: '염주', pos: [5, -14], radius: 2.4, action: 'beads', desc: '나무 염주를 손에 쥐고, 옆 화면에서 염주를 끌어 한 알씩 굴려요.' },
      { id: 'lantern', label: '연등 달고 소원 적기', short: '연등 다는 곳', pos: [12, 19], radius: 3, action: 'lantern', desc: '마당 오른쪽 연등 줄 아래예요. 소원을 적으면 줄에 연등이 하나 켜져요.' },
      { id: 'pagoda', label: '탑과 사찰 예절 알아보기', short: '석탑', pos: [-10, 9.5], radius: 2.8, action: 'info', info: 'temple', desc: '탑·연등·염주가 무엇을 뜻하는지 알아봐요.' },
    ],
    lightables: Array.from({ length: 12 }, (_, i) => `lotus-${i + 1}`),
    intro: '석탑과 연등 줄이 있는 마당을 지나 대웅전 옆문으로 들어가면 불상 앞에서 스님들이 염불하고 절하며 법문을 전해요. 방석을 눌러 앉고, 염주를 손에 쥐고 굴려 보세요.',
    cultural: '이 공간은 불교문화를 존중하며 체험하는 가상 공간이며, 특정 사찰·종단의 공식 온라인 의례가 아닙니다. 법당의 불상은 특정 사찰의 불상을 본뜨지 않고 단순한 형태로 만든 좌상이며, 스님들의 염불·법문 장면도 가상 연출입니다.',
  },
  church: {
    id: 'church', name: '빛의 예배당', en: 'Chapel of Light', sound: 'church', spawn: [0, 38],
    bounds: { kind: 'rect', minX: -22, maxX: 22, minZ: C.in.z0, maxZ: C.plazaZ },
    obstacles: [
      ...[[-6, 26], [6, 26], [-6, 36], [6, 36], [-14, 31], [14, 31]].map(([x, z]) => ({ x, z, r: 0.35 })),
      ...[[-17, 28], [17, 33], [-19, 40], [20, 24]].map(([x, z]) => ({ x, z, r: 0.9 })),
    ],
    rects: [
      { minX: -22.5, maxX: C.in.x0, minZ: C.in.z0 - 1, maxZ: C.in.z1 + 0.6 }, { minX: C.in.x1, maxX: 22.5, minZ: C.in.z0 - 1, maxZ: C.in.z1 + 0.6 },
      { minX: C.in.x0 - 0.6, maxX: -C.door, minZ: C.in.z1, maxZ: C.in.z1 + 0.6 }, { minX: C.door, maxX: C.in.x1 + 0.6, minZ: C.in.z1, maxZ: C.in.z1 + 0.6 },
      { minX: C.in.x1 + 0.7, maxX: C.in.x1 + 5.7, minZ: C.in.z1 - 5.5, maxZ: C.in.z1 - 0.5 },
      { minX: C.in.x0, maxX: C.in.x1, minZ: C.chancel.z0, maxZ: C.chancel.z1 - 0.2 },
      { minX: -10, maxX: -7.3, minZ: -13.5, maxZ: -12.5 },
      ...C.pewRows.flatMap((z) => C.pewBanks.map(([a, b]) => ({ minX: a, maxX: b, minZ: z - 0.65, maxZ: z + 0.4 }))),
    ],
    interiors: [{ id: 'nave', minX: C.in.x0, maxX: C.in.x1, minZ: C.in.z0, maxZ: C.in.z1, cam: [5, 8.5, 2] }, { id: 'plaza', minX: -22, maxX: 22, minZ: C.in.z1 + 1, maxZ: C.plazaZ, cam: [5, 14, 6] }],
    seats: pewSeats(C.pewRows, C.pewBanks, 3),
    interactables: [
      { id: 'info', label: '교회의 상징과 예절 알아보기', short: '안내판', pos: [4, 30], radius: 2.4, action: 'info', info: 'church', desc: '십자가·찬양·기도 방식 등 교회 문화를 알아봐요.' },
      { id: 'front', label: '앞자리에서 조용히 기도하기', short: '강단 앞 기도', pos: [0, -12.6], radius: 2.4, action: 'pray', desc: '강단 앞에서 손을 모으고 조용히 기도해요.' },
      { id: 'board', label: '감사·소망 카드 적기', short: '카드 게시판', pos: [9.4, -13], radius: 2.2, action: 'prayer', desc: '앞쪽 오른편 게시판이에요. 감사한 일이나 바라는 일을 카드에 적어 붙여요.' },
      { id: 'candles', label: '촛불 들고 밝히기', short: '촛불대', pos: [-7.6, -11.4], radius: 2.2, action: 'candle', desc: '앞쪽 왼편 촛불대예요. 초를 손에 들고 촛불대에 불을 하나 켜요.' },
      { id: 'pew', label: '장의자에 앉기', short: '장의자', pos: [0, 2], radius: 3, action: 'sit', desc: '장의자를 직접 눌러도 그 자리에 앉아요. 움직이면 일어나요.' },
    ],
    lightables: ['candle-1', 'candle-2', 'candle-3', 'candle-4', 'candle-5'],
    intro: '종탑이 높이 솟은 예배당이에요. 앞 무대에서 찬양팀이 연주하고, 찬양이 끝나면 목사님이 짧게 말씀을 전해요. 장의자를 눌러 앉고, 촛불대와 카드 게시판도 찾아보세요.',
    cultural: '이 공간은 개신교 예배 문화를 존중하며 체험하는 가상 공간이며, 교회의 공식 예배를 대신하지 않습니다.',
  },
  cathedral: {
    id: 'cathedral', name: '별빛 성당', en: 'Cathedral of Stars', sound: 'cathedral', spawn: [0, 54],
    bounds: { kind: 'rect', minX: -30, maxX: 30, minZ: K.in.z0, maxZ: K.plazaZ },
    obstacles: [
      ...[-K.in.nave, K.in.nave].flatMap((x) => K.colZ.map((z) => ({ x, z, r: 1.25 }))),
      ...[[-9, 32], [9, 32], [-9, 44], [9, 44], [-20, 38], [20, 38]].map(([x, z]) => ({ x, z, r: 0.35 })),
      ...[[-26, 46], [26, 50], [-28, 30], [28, 30]].map(([x, z]) => ({ x, z, r: 1 })),
    ],
    rects: [
      { minX: -30.5, maxX: K.in.x0, minZ: K.in.z0 - 1, maxZ: K.in.z1 + 0.8 }, { minX: K.in.x1, maxX: 30.5, minZ: K.in.z0 - 1, maxZ: K.in.z1 + 0.8 },
      { minX: K.in.x0 - 0.8, maxX: -K.door, minZ: K.in.z1, maxZ: K.in.z1 + 0.8 }, { minX: K.door, maxX: K.in.x1 + 0.8, minZ: K.in.z1, maxZ: K.in.z1 + 0.8 },
      { minX: -K.towersX - 4.2, maxX: -K.towersX + 4.2, minZ: K.in.z1, maxZ: K.in.z1 + 8.6 }, { minX: K.towersX - 4.2, maxX: K.towersX + 4.2, minZ: K.in.z1, maxZ: K.in.z1 + 8.6 },
      { minX: K.sanctuary.x0 - 0.5, maxX: K.sanctuary.x1 + 0.5, minZ: K.sanctuary.z0, maxZ: K.sanctuary.z1 + 0.3 },
      { minX: K.in.x0, maxX: K.in.x0 + 2.2, minZ: -32.2, maxZ: -27.8 }, { minX: K.in.x1 - 1.6, maxX: K.in.x1, minZ: -38.6, maxZ: -33.4 }, { minX: K.in.x1 - 2.1, maxX: K.in.x1, minZ: -24.9, maxZ: -23.1 },
      ...K.pewRows.flatMap((z) => K.pewBanks.map(([a, b]) => ({ minX: a, maxX: b, minZ: z - 0.65, maxZ: z + 0.4 }))),
    ],
    interiors: [{ id: 'nave', minX: K.in.x0, maxX: K.in.x1, minZ: K.in.z0, maxZ: K.in.z1, cam: [6, 10, 3] }, { id: 'plaza', minX: -30, maxX: 30, minZ: K.in.z1 + 1, maxZ: K.plazaZ, cam: [5, 18, 10] }],
    seats: pewSeats(K.pewRows, K.pewBanks, 3),
    interactables: [
      { id: 'info', label: '성당의 상징과 예절 알아보기', short: '안내판', pos: [5, 32], radius: 2.6, action: 'info', info: 'cathedral', desc: '성수·감실·묵주기도 등 성당 문화를 알아봐요.' },
      { id: 'altar', label: '제대 앞에서 무릎 꿇고 기도하기', short: '제대 앞 기도', pos: [0, -34.4], radius: 2.8, action: 'kneel', desc: '제대(미사를 드리는 큰 탁자) 앞에서 무릎을 꿇고 기도해요.' },
      { id: 'votive', label: '봉헌초 밝히기', short: '봉헌초(기도 초)', pos: [-13.6, -30], radius: 2.4, action: 'candle', desc: '봉헌초는 기도하는 마음을 담아 켜 두는 작은 초예요. 앞쪽 왼편 초 받침대에서 하나 밝혀요.' },
      { id: 'intentions', label: '기도 지향 적기', short: '기도 지향함', pos: [13.8, -24], radius: 2.2, action: 'prayer', desc: '“누구를 위해, 무엇을 위해” 기도하는지(지향)를 적어 상자에 넣어요.' },
      { id: 'marian', label: '성모 공경 전통 알아보기', short: '성모 경당', pos: [13.6, -36], radius: 2.2, action: 'info', info: 'marian', desc: '성모 마리아를 공경하는 가톨릭 전통을 알아봐요.' },
      { id: 'pew', label: '장의자에 앉기', short: '장의자', pos: [0, -6], radius: 3, action: 'sit', desc: '장의자를 직접 눌러도 그 자리에 앉아요. 움직이면 일어나요.' },
    ],
    lightables: Array.from({ length: 14 }, (_, i) => `candle-${i + 1}`),
    intro: '두 개의 탑과 장미창이 빛나는 대성당이에요. 정문을 지나면 높이 30m가 넘는 별빛 궁륭과 기둥 숲, 길게 늘어선 장의자, 제대가 펼쳐져요. 초를 손에 들어 봉헌하고 조용히 기도 지향을 적어 보세요.',
    cultural: '이 공간은 가톨릭 문화를 존중하며 체험하는 가상 공간이며, 미사 등 공식 전례를 대신하지 않습니다.',
  },
};

export const CULTURE_INFO: Record<string, { title: string; items: string[] }> = {
  temple: {
    title: '사찰의 상징과 예절',
    items: [
      '한국의 사찰은 보통 일주문·천왕문 등을 지나 탑과 법당(대웅전 등)으로 이어지는 구조를 가집니다.',
      '법당 정면 가운데 문은 주로 스님이 드나드는 문으로 여겨져, 방문객은 옆문을 이용하는 것이 일반적인 예절입니다.',
      '두 손을 모으는 합장, 합장한 채 허리를 숙이는 반배는 불자가 아니어도 할 수 있는 존중의 인사입니다.',
      '탑은 부처님의 사리를 모시는 상징적 건축물로, 탑 주위를 돌며 기도하는 “탑돌이” 전통이 있습니다.',
      '연등은 지혜의 빛으로 어둠을 밝힌다는 의미를 담아, 특히 부처님오신날에 많이 밝힙니다.',
      '108 염주는 흔히 “백팔번뇌”를 상징한다고 설명되며, 한 알씩 넘기며 마음을 모읍니다.',
      '불교에는 여러 종단과 수행 전통이 있으며, 사찰마다 예절과 의례가 다를 수 있습니다.',
    ],
  },
  templehall: {
    title: '법당에 들어갈 때',
    items: [
      '법당 정면 가운데 문(어간문)은 주로 스님이 드나드는 문으로 여겨져, 방문객은 양옆 문으로 드나드는 것이 일반적인 예절입니다. 이 공간도 가운데 문은 닫아 두었어요.',
      '법당 안에서는 큰 소리를 내지 않고, 불단 정면 한가운데는 비워 두는 것이 예의로 여겨집니다.',
      '법당에는 연꽃 받침(연화대) 위에 앉은 불상과 뒤의 광배가 모셔져 있어요. 이 공간의 불상은 특정 사찰의 불상을 본뜨지 않고 단순하게 만든 좌상입니다.',
      '천장과 기둥의 알록달록한 무늬는 “단청”으로, 목조 건물을 보호하고 공간을 장엄하게 꾸미는 한국 전통 채색입니다.',
      '예절은 사찰·종단마다 다를 수 있으니, 실제 사찰을 방문할 때는 그곳의 안내를 따라 주세요.',
    ],
  },
  church: {
    title: '교회의 상징과 예절',
    items: [
      '십자가는 예수 그리스도의 십자가 죽음과 부활을 기억하는 기독교의 대표적 상징입니다.',
      '개신교 예배당은 대체로 성상(조각상)을 두지 않고 단순한 십자가와 강단을 중심으로 꾸미는 경우가 많습니다(교단·교회마다 다름).',
      '개신교에서는 정해진 기도문보다 자신의 말로 자유롭게 기도하는 경우가 많습니다.',
      '찬송가와 CCM(현대 기독교 음악)은 예배와 묵상에 쓰이는 음악입니다. 이 공간의 찬양팀 연주는 저작권 문제를 피하기 위해 페이텔리아가 직접 합성한 오리지널 반주이며, 실제 곡이나 가사를 쓰지 않았습니다.',
      '장로교·감리교·침례교·성결교 등 교단마다 예배 형식과 전통이 다릅니다.',
      '실제 교회를 방문할 때는 예배 중 조용히 하고 사진 촬영 가능 여부를 확인하는 것이 좋습니다.',
    ],
  },
  cathedral: {
    title: '성당의 상징과 예절',
    items: [
      '가톨릭 신자는 성당 입구의 성수로 성호를 그으며 들어가는 전통이 있습니다.',
      '감실(성체를 모신 곳) 앞에서는 무릎을 굽히거나 고개를 숙여 경의를 표합니다.',
      '봉헌초를 밝히는 것은 기도와 지향을 빛에 담아 봉헌하는 전통입니다.',
      '묵주기도는 묵주 알을 따라 기도문을 바치며 그리스도의 생애를 묵상하는 가톨릭 기도입니다.',
      '미사는 사제가 집전하는 가톨릭의 고유한 전례로, 이 가상 공간은 미사나 성사를 대신하지 않습니다.',
      '성당(가톨릭)과 교회(개신교)는 같은 그리스도교 전통 안에 있지만 교리와 전례가 서로 다릅니다.',
    ],
  },
  marian: {
    title: '성모 공경의 전통',
    items: [
      '가톨릭은 예수의 어머니 마리아를 “공경”합니다. 이는 하느님께만 드리는 “흠숭(예배)”과 구분되는 개념입니다.',
      '많은 성당에는 성모상이 있는 작은 공간이 있어 꽃을 바치거나 초를 켜고 기도하기도 합니다.',
      '5월과 10월은 가톨릭에서 전통적으로 성모 성월, 묵주기도 성월로 지냅니다.',
      '이 공간은 성모상을 직접 재현하지 않고, 꽃과 푸른빛으로 그 전통을 상징적으로 표현했습니다.',
    ],
  },
};

// ── 소원의 정원 ─────────────────────────────────────────
export function GardenScene({ lights, wishes, high }: { lights: Set<string>; wishes: PublicWish[]; high: boolean }) {
  const groundTex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(256, 256, 10, 256, 256, 256);
    grad.addColorStop(0, '#8fd0c4'); grad.addColorStop(0.45, '#7cbdb8'); grad.addColorStop(0.8, '#8a7cc9'); grad.addColorStop(1, '#6a5ab5');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  // 꽃밭: 나무 둘레와 길 양옆에 군락으로 배치
  const flowers = useMemo(() => {
    const out: { p: [number, number, number]; c: string; s: number }[] = [];
    const cols = ['#ff8fc4', '#ffb3dc', '#7f9cf5', '#6fd6c4', '#ffe08a', '#a78bf0'];
    const bed = (cx: number, cz: number, r: number, n: number, palette = cols) => {
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; out.push({ p: [cx + Math.cos(a) * d, 0.22 + Math.random() * 0.12, cz + Math.sin(a) * d], c: palette[Math.floor(Math.random() * palette.length)], s: 0.11 + Math.random() * 0.09 }); }
    };
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3; if (Math.abs(Math.sin(a) - 1) < 0.25) continue; bed(Math.cos(a) * 5.4, Math.sin(a) * 5.4, 1.3, 26); }
    for (let z = 6; z < 22; z += 2.6) { bed(-2.6, z, 0.9, 12, ['#ff8fc4', '#ffb3dc', '#ffe08a']); bed(2.6, z, 0.9, 12, ['#7f9cf5', '#6fd6c4', '#a78bf0']); }
    bed(-15, -3, 2.5, 40); bed(15, -1, 2.2, 36); bed(-4, -16, 2.6, 40); bed(9, 16, 2, 30); bed(-12, 15, 2, 28);
    return out;
  }, []);
  const flowerMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.35 }), flowers.length);
    const mat = new THREE.Matrix4(), col = new THREE.Color();
    flowers.forEach((f, i) => { mat.makeScale(f.s, f.s * 0.8, f.s).setPosition(...f.p); m.setMatrixAt(i, mat); m.setColorAt(i, col.set(f.c)); });
    return m;
  }, [flowers]);
  const canopy = useMemo(() => Array.from({ length: 30 }, (_, i) => {
    const a = i * 2.39996, ring = 1 + (i % 5) * 0.9;
    return { p: [Math.cos(a) * ring, 7.4 + (i % 6) * 0.55 - ring * 0.25, Math.sin(a) * ring] as [number, number, number], r: 1.3 + ((i * 7) % 5) * 0.22, c: ['#F7C6E2', '#EEB7DA', '#FBDDEE', '#E9A9D2'][i % 4] };
  }), []);
  const treeLanterns: [number, number, number][] = [[3.4, 6.4, 1.4], [-3.2, 6.8, 1.8], [1.6, 7.2, -3], [-2.2, 6.2, -2.6], [3.8, 7.6, -1], [-3.9, 7.4, 0.2]];
  return (
    <>
      <SkyDome top="#1a1440" mid="#6a55b5" bottom="#f2c2de" />
      <TwinkleStars count={high ? 1600 : 700} />
      <CrescentMoon position={[30, 40, -90]} size={18} />
      <ambientLight intensity={0.5} color="#c9b8ff" />
      <hemisphereLight args={['#f7d3ea', '#5b8fa8', 0.6]} />
      <directionalLight position={[10, 20, 10]} intensity={1.1} color="#fff0fa" />
      <pointLight position={[0, 6, 2]} intensity={30} distance={16} color="#ffb8e0" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} name="ground"><circleGeometry args={[30, 72]} /><meshStandardMaterial map={groundTex} roughness={0.9} emissive="#3c3a6a" emissiveIntensity={0.12} /></mesh>
      {/* 별빛 길 */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i % 2) * 0.3]} position={[(i % 2 ? 0.25 : -0.25), 0.02, 4.4 + i * 2]}><circleGeometry args={[0.85, 6]} /><meshStandardMaterial color="#f4ecff" emissive="#d9c9ff" emissiveIntensity={0.25} roughness={0.5} /></mesh>
      ))}
      <primitive object={flowerMesh} />
      {/* 소원 나무 */}
      <group>
        <mesh position={[0, 3, 0]}><cylinderGeometry args={[0.6, 1.3, 6, 14]} /><meshStandardMaterial color="#7a5f86" roughness={0.85} /></mesh>
        {[0, 1, 2, 3].map((i) => <mesh key={i} position={[Math.cos(i * 1.57) * 1.2, 0.3, Math.sin(i * 1.57) * 1.2]} rotation={[Math.sin(i * 1.57) * 0.5, 0, -Math.cos(i * 1.57) * 0.5]}><cylinderGeometry args={[0.2, 0.45, 1.6, 8]} /><meshStandardMaterial color="#7a5f86" /></mesh>)}
        {[[-1.6, 6, 0.4, 0.7], [1.5, 5.8, -0.3, -0.7], [0.2, 6.4, 1.4, 0.35], [-0.3, 6.2, -1.4, -0.3]].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} rotation={[z * 0.3, 0, r]}><cylinderGeometry args={[0.18, 0.34, 3.2, 8]} /><meshStandardMaterial color="#7a5f86" /></mesh>
        ))}
        {canopy.map((b, i) => <mesh key={i} position={b.p}><icosahedronGeometry args={[b.r, 2]} /><meshStandardMaterial color={b.c} emissive="#EEB7DA" emissiveIntensity={0.38} roughness={0.5} /></mesh>)}
        {treeLanterns.map((p, i) => <Lantern key={i} position={p} lit={lights.has(`tree-${i + 1}`)} color={i % 2 ? '#FFE3B8' : '#C9F3EA'} />)}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}><ringGeometry args={[2.6, 2.75, 64]} /><meshBasicMaterial color="#FFF1C9" toneMapped={false} transparent opacity={0.8} /></mesh>
        <WishTags wishes={wishes} anchor={[0, 0]} radius={5.6} height={4.2} />
      </group>
      {/* 연못 */}
      <group position={[-11, 0, 5]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}><circleGeometry args={[4, 48]} /><meshPhysicalMaterial color="#8CA8EE" roughness={0.08} metalness={0.2} clearcoat={1} transparent opacity={0.88} emissive="#4b5fa8" emissiveIntensity={0.3} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}><ringGeometry args={[3.95, 4.45, 48]} /><meshStandardMaterial color="#efe8ff" /></mesh>
        {[[1, 1], [-1.5, 0.5], [0.2, -1.8], [2, -1], [-0.6, 2]].map(([x, z], i) => (
          <group key={i} position={[x, 0.08, z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.5, 16]} /><meshStandardMaterial color="#7cc7b9" side={THREE.DoubleSide} /></mesh>
            <mesh position={[0, 0.15, 0]}><coneGeometry args={[0.22, 0.3, 6, 1, true]} /><meshStandardMaterial color="#F7D3EA" emissive="#EEB7DA" emissiveIntensity={0.6} side={THREE.DoubleSide} /></mesh>
          </group>
        ))}
        <GlowOrb position={[0, 0.6, 0]} size={7} color={PALETTE.blue} opacity={0.35} />
      </group>
      {/* 벤치 */}
      <group position={[9.6, 0, 8]} rotation={[0, -0.6, 0]}>
        <mesh position={[0, 0.5, 0]} material={pearlMaterial('#F4ECFF')}><boxGeometry args={[2.6, 0.15, 0.7]} /></mesh>
        <mesh position={[0, 0.95, -0.32]} material={pearlMaterial('#F4ECFF')}><boxGeometry args={[2.6, 0.7, 0.1]} /></mesh>
        {[-1.1, 1.1].map((x) => <mesh key={x} position={[x, 0.25, 0]}><boxGeometry args={[0.12, 0.5, 0.6]} /><meshStandardMaterial color="#F3DCA2" metalness={0.6} roughness={0.3} /></mesh>)}
        <GlowOrb position={[1.6, 1.8, 0]} size={1.2} color="#FFE3B8" opacity={0.5} />
      </group>
      {/* 별빛 원 */}
      <group position={[8, 0.03, -9]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[2, 2.2, 64]} /><meshBasicMaterial color={PALETTE.mint} toneMapped={false} /></mesh>
        {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[Math.cos(i * 0.785) * 2.1, 0.5, Math.sin(i * 0.785) * 2.1]}><octahedronGeometry args={[0.16]} /><meshBasicMaterial color="#fff" toneMapped={false} /></mesh>)}
        <GlowOrb position={[0, 0.4, 0]} size={4} color={PALETTE.mint} opacity={0.4} />
      </group>
      {/* 아치 */}
      {[[13, -6], [-13, -9]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, Math.atan2(x, z), 0]}>
          <mesh position={[0, 2.6, 0]}><torusGeometry args={[1.8, 0.14, 8, 32, Math.PI]} /><meshStandardMaterial color="#F4ECFF" emissive="#EEB7DA" emissiveIntensity={0.3} /></mesh>
          {[-1.8, 1.8].map((dx) => <mesh key={dx} position={[dx, 1.3, 0]}><cylinderGeometry args={[0.14, 0.14, 2.6, 8]} /><meshStandardMaterial color="#F4ECFF" /></mesh>)}
          {[0.4, 1.2, 2, 2.8].map((a, k) => <mesh key={k} position={[Math.cos(a) * 1.8, 2.6 + Math.sin(a) * 1.8, 0.12]}><sphereGeometry args={[0.16, 8, 8]} /><meshStandardMaterial color={k % 2 ? PALETTE.pink : '#FFF1C9'} emissive={k % 2 ? PALETTE.pink : '#FFF1C9'} emissiveIntensity={0.6} /></mesh>)}
        </group>
      ))}
      <BlossomTree position={[-16, 0, -14]} scale={1.1} color={PALETTE.lilac} glow={0.4} />
      <BlossomTree position={[17, 0, 4]} scale={1.1} color="#F7D3EA" glow={0.4} />
      <BlossomTree position={[15, 0, -15]} scale={1} color={PALETTE.mint} glow={0.4} />
      <BlossomTree position={[-18, 0, 12]} scale={1} color={PALETTE.pink} glow={0.4} />
      <BlossomTree position={[-20, 0, -2]} scale={0.9} color={PALETTE.blue} glow={0.4} />
      <Sparkles count={high ? 160 : 60} scale={[40, 10, 40]} position={[0, 4, 0]} size={4} speed={0.4} color="#F7D3EA" />
      <Sparkles count={high ? 80 : 30} scale={[30, 8, 30]} position={[0, 3, 0]} size={3} speed={0.3} color={PALETTE.mint} />
      <fog attach="fog" args={['#3d2f74', 38, 110]} />
    </>
  );
}

// 사찰·교회·성당 장면은 sanctuary.tsx
export { GrandTempleScene as TempleScene, GrandChurchScene as ChurchScene, GrandCathedralScene as CathedralScene } from './grand';
