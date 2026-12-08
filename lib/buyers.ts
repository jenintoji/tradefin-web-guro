import { db } from "@/lib/db";

// 바이어 데이터 읽기 — Supabase DB의 Buyer 표(가상 합성 데이터)를 돌려준다.
// 서버 코드(서버 컴포넌트 · 서버 액션)에서만 부른다.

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

// DB의 grade 칸은 글자(String)라서 Grade 형으로 맞춰 돌려준다(값은 그대로).
export async function getBuyers(): Promise<Buyer[]> {
  const rows = await db().buyer.findMany({ orderBy: { id: "asc" } });
  return rows as Buyer[];
}

export async function getBuyer(id: string): Promise<Buyer | null> {
  const row = await db().buyer.findUnique({ where: { id: id.trim().toUpperCase() } });
  return row as Buyer | null;
}
