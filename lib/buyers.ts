import raw from "@/data/buyers.json";

// 바이어 데이터 읽기 — 지금은 data/buyers.json(가상 합성 데이터)을 돌려준다.
// 5일차에 DB로 바꿀 때 아래 두 함수의 속만 바뀐다(그래서 async로 둔다).

export type Grade = "S" | "A" | "B" | "C";

export type Buyer = {
  id: string;
  name: string;
  countryCode: string;
  countryKo: string;
  region: string;
  industry: string;
  paymentMethod: string;
  termsDays: number;
  openArUsd: number;
  overdueUsd: number;
  /** 31일 넘긴 채권 비중(0–1). 채권이 없으면 null */
  pctAr31p: number | null;
  oldestOpenDays: number;
  /** 최근 1년 평균 지연(일). 없으면 null */
  avgDaysLate12m: number | null;
  /** 위험 점수(0–1) */
  pd30d: number;
  /** 데이터의 grade 칸 그대로 — 다시 매기지 않는다 */
  grade: Grade;
  signals: string[];
};

const BUYERS = raw as Buyer[];

export async function getBuyers(): Promise<Buyer[]> {
  return BUYERS;
}

export async function getBuyer(id: string): Promise<Buyer | null> {
  const key = id.trim().toUpperCase();
  return BUYERS.find((b) => b.id === key) ?? null;
}
