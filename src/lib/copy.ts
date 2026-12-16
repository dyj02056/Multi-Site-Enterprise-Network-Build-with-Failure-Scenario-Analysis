export const CAVEAT = 'Linux 브리지/nftables는 실제 스위치·방화벽 ACL과 동작이 다릅니다';
export const staticLine = (expectCheck: string | null) => (expectCheck ? `정적 검증기가 잡는 검사: ${expectCheck}` : '런타임 전용 장애');
