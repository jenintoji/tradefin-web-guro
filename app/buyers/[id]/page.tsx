import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import GradeBadge from "@/components/GradeBadge";
import PageHeader from "@/components/PageHeader";
import ReviewForm from "@/components/ReviewForm";
import { getBuyer } from "@/lib/buyers";
import { int, kst, pct, usd } from "@/lib/format";
import { getReviews } from "@/lib/reviews";

export const dynamic = "force-dynamic";

// 확인 기록 상태 배지: 색 + 글자
const STATUS_STYLE: Record<string, string> = {
  "확인 필요": "border-warn text-warn",
  "확인 완료": "border-accent text-accent",
  보류: "border-muted text-muted",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 text-sm font-semibold ${STATUS_STYLE[status] ?? "border-line text-muted"}`}
    >
      {status}
    </span>
  );
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const buyer = await getBuyer(id);
  return { title: buyer ? `${buyer.id} · ${buyer.name}` : "바이어를 찾을 수 없습니다" };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const buyer = await getBuyer(id);
  if (!buyer) notFound();

  // 시각 글자는 서버에서 kst()로 만든다
  const reviews = (await getReviews(buyer.id)).map((r) => ({ ...r, when: kst(r.createdAt) }));

  const cells: { label: string; value: ReactNode; num?: boolean }[] = [
    { label: "나라", value: buyer.countryKo },
    { label: "지역", value: buyer.region },
    { label: "업종", value: buyer.industry },
    { label: "결제방식", value: buyer.paymentMethod },
    { label: "결제기간", value: `${int(buyer.termsDays)}일`, num: true },
    { label: "채권", value: usd(buyer.openArUsd), num: true },
    { label: "연체", value: usd(buyer.overdueUsd), num: true },
    { label: "31일 넘긴 채권 비중", value: pct(buyer.pctAr31p), num: true },
    { label: "가장 오래 밀린 인보이스", value: `${int(buyer.oldestOpenDays)}일`, num: true },
    {
      label: "최근 1년 평균 지연",
      value: buyer.avgDaysLate12m === null ? "—" : `${buyer.avgDaysLate12m.toFixed(1)}일`,
      num: true,
    },
    { label: "위험 점수", value: pct(buyer.pd30d), num: true },
    { label: "등급", value: <GradeBadge grade={buyer.grade} /> },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={buyer.name}
        asof="2026-09-30 · (가상) 합성 데이터"
        line={`${buyer.id} · ${buyer.countryKo} · ${buyer.region}`}
      />

      <section aria-label="바이어 정보">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {cells.map((c) => (
            <div key={c.label} className="rounded-lg border border-line bg-surface p-3">
              <dt className="text-sm text-muted">{c.label}</dt>
              <dd className={`mt-1 font-semibold text-ink ${c.num ? "num" : ""}`}>{c.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="signals" className="space-y-3">
        <h2 id="signals" className="text-lg font-semibold text-ink">
          위험 신호
        </h2>
        {buyer.signals.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-ink">
            {buyer.signals.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">표시된 신호가 없습니다.</p>
        )}
        <p className="text-sm text-muted">이 신호들은 확인해 볼 이유이지, 연체의 원인이라는 뜻은 아닙니다.</p>
      </section>

      <section aria-labelledby="reviews" className="space-y-3">
        <h2 id="reviews" className="text-lg font-semibold text-ink">
          확인 기록
        </h2>
        <ReviewForm buyerId={buyer.id} />
        {reviews.length > 0 ? (
          <ul className="space-y-2">
            {reviews.map((r) => (
              <li key={r.id} className="space-y-1 rounded-lg border border-line p-3">
                <StatusBadge status={r.status} />
                <p className="whitespace-pre-line text-ink">{r.memo}</p>
                <p className="num text-sm text-muted">
                  {r.reviewer} · {r.when}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">아직 확인 기록이 없습니다</p>
        )}
      </section>

      <Link
        href="/buyers"
        className="inline-flex min-h-11 items-center rounded-md border border-line px-4 text-accent hover:bg-surface"
      >
        바이어 목록으로
      </Link>
    </div>
  );
}
