// 내 아바타가 지금 어느 실내 구역에 있는지(장면이 지붕·앞벽을 잘라 보여줄 때 사용). 프레임마다 Player가 갱신한다.
export const playerZone = { current: null as string | null };
/** 시점: 'third' = 멀리서 나를 보며 360° 둘러보기, 'first' = 내 눈높이(내 아바타는 숨김) */
export const camMode = { current: 'third' as 'third' | 'first' };
