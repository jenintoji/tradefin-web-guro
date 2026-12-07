import type { Buyer, Grade } from "@/lib/buyers";

// 화면 숫자 계산 — 순수 함수만. 화면 글자(형식)는 만들지 않는다(그것은 lib/format.ts).
// 등급은 데이터의 grade 칸 그대로 쓴다 — pd30d로 다시 매기지 않는다.

export const GRADES: Grade[] = ["S", "A", "B", "C"];

export function isGrade(v: unknown): v is Grade {
  return typeof v === "string" && (GRADES as string[]).includes(v);
}

function sum(buyers: Buyer[], pick: (b: Buyer) => number): number {
  return buyers.reduce((acc, b) => acc + pick(b), 0);
}

function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/** 위험 순서: pd30d 큰 순, 같으면 id 순 */
function byRisk(a: Buyer, b: Buyer): number {
  return b.pd30d - a.pd30d || a.id.localeCompare(b.id);
}

export type Kpis = {
  cCount: number;
  cArUsd: number;
  cShare: number | null;
  totalArUsd: number;
  totalCount: number;
  overdueUsd: number;
  overdueCount: number;
};

export function kpis(buyers: Buyer[]): Kpis {
  const c = buyers.filter((b) => b.grade === "C");
  const cArUsd = sum(c, (b) => b.openArUsd);
  const totalArUsd = sum(buyers, (b) => b.openArUsd);
  return {
    cCount: c.length,
    cArUsd,
    cShare: ratio(cArUsd, totalArUsd),
    totalArUsd,
    totalCount: buyers.length,
    overdueUsd: sum(buyers, (b) => b.overdueUsd),
    overdueCount: buyers.filter((b) => b.overdueUsd > 0).length,
  };
}

/** S · A · B · C 곳 수(이 순서) */
export function gradeCounts(buyers: Buyer[]): { grade: Grade; count: number }[] {
  return GRADES.map((grade) => ({ grade, count: buyers.filter((b) => b.grade === grade).length }));
}

export function topRisk(buyers: Buyer[], n = 10): Buyer[] {
  return [...buyers].sort(byRisk).slice(0, n);
}

export type RegionRow = {
  region: string;
  count: number;
  arUsd: number;
  cArUsd: number;
  /** 그 지역 C등급 채권 ÷ 그 지역 채권 */
  cShare: number | null;
};

/** 지역마다 곳 수 · 채권 합 · C등급 채권 합 · C 몫 — 채권 합이 큰 순 */
export function byRegion(buyers: Buyer[]): RegionRow[] {
  const map = new Map<string, { count: number; arUsd: number; cArUsd: number }>();
  for (const b of buyers) {
    const row = map.get(b.region) ?? { count: 0, arUsd: 0, cArUsd: 0 };
    row.count += 1;
    row.arUsd += b.openArUsd;
    if (b.grade === "C") row.cArUsd += b.openArUsd;
    map.set(b.region, row);
  }
  return [...map.entries()]
    .map(([region, r]) => ({ region, ...r, cShare: ratio(r.cArUsd, r.arUsd) }))
    .sort((a, b) => b.arUsd - a.arUsd || a.region.localeCompare(b.region));
}

/** grade가 S · A · B · C 중 하나면 그 등급만, 아니면 전부. 순서는 위험 순 */
export function filterByGrade(buyers: Buyer[], grade: string | null | undefined): Buyer[] {
  const picked = isGrade(grade) ? buyers.filter((b) => b.grade === grade) : buyers;
  return [...picked].sort(byRisk);
}
