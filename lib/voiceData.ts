import type { VoiceBuyer } from "@/lib/assistant";
import { getBuyers } from "@/lib/buyers";
import { int, kst, pct } from "@/lib/format";
import { topRisk } from "@/lib/metrics";
import { getLatestReviewPerBuyer } from "@/lib/reviews";

// 도우미(챗봇 팝업)가 읽어 줄 글 — 서버에서만 부른다(/api/assistant).
// 숫자는 DB 값을 lib/format.ts로 글자로 바꾼 것만 쓴다. 순서는 위험 높은 순(pd30d 큰 순, 같으면 id 순).
export async function buildVoiceBuyers(): Promise<VoiceBuyer[]> {
  const [buyers, latest] = await Promise.all([getBuyers(), getLatestReviewPerBuyer()]);
  const latestBy = new Map(latest.map((r) => [r.buyerId, r]));

  return topRisk(buyers, buyers.length).map((b) => {
    const r = latestBy.get(b.id);
    const signals = b.signals.length > 0 ? `위험 신호는 ${b.signals.join(", ")}입니다.` : "표시된 위험 신호가 없습니다.";
    const review = r
      ? `가장 최근 확인 기록은 ${kst(r.createdAt)}, ${r.reviewer}님이 남긴 ${r.status}, 메모는 ${r.memo}입니다.`
      : "아직 확인 기록이 없습니다.";
    return {
      id: b.id,
      name: b.name,
      countryKo: b.countryKo,
      grade: b.grade,
      listLine: `${b.name}, ${b.grade}등급, 채권 ${int(b.openArUsd)}달러`,
      detail: [
        `${b.id}, ${b.name}.`,
        `${b.countryKo}, ${b.region}, ${b.industry} 업종입니다.`,
        `${b.grade}등급, 위험 점수 ${pct(b.pd30d)}.`,
        `채권 ${int(b.openArUsd)}달러, 연체 ${int(b.overdueUsd)}달러, 가장 오래 밀린 인보이스 ${int(b.oldestOpenDays)}일.`,
        signals,
        review,
      ].join(" "),
      reviewLine: r ? `${r.status} · ${r.memo} · ${r.reviewer} · ${kst(r.createdAt)}` : "아직 확인 기록이 없습니다",
      signals: b.signals,
    };
  });
}
