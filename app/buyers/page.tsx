import Link from "next/link";
import BarRow from "@/components/BarRow";
import DataTable, { type Column } from "@/components/DataTable";
import GradeBadge from "@/components/GradeBadge";
import KpiCard from "@/components/KpiCard";
import PageHeader from "@/components/PageHeader";
import { getBuyers, type Buyer } from "@/lib/buyers";
import { int, pct, usd } from "@/lib/format";
import { byRegion, filterByGrade, gradeCounts, isGrade, kpis, topRisk } from "@/lib/metrics";

export const dynamic = "force-dynamic";

export const metadata = { title: "바이어" };

const ASOF = "2026-09-30 · (가상) 합성 데이터";

function BuyerLink({ buyer, rank }: { buyer: Buyer; rank?: number }) {
  return (
    <div>
      <Link href={`/buyers/${buyer.id}`} className="text-accent underline-offset-2 hover:underline">
        {rank ? `${rank}. ` : ""}
        {buyer.name}
      </Link>
      <div className="num text-xs font-normal text-muted">{buyer.id}</div>
    </div>
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string | string[] }>;
}) {
  const sp = await searchParams;
  const rawGrade = Array.isArray(sp.grade) ? sp.grade[0] : sp.grade;
  const upper = rawGrade?.trim().toUpperCase();
  const selected = isGrade(upper) ? upper : null;

  // KPI · 위험 상위 10 · 지역별은 언제나 150곳 전체 기준. 등급 칩은 전체 목록만 거른다.
  const buyers = await getBuyers();
  const k = kpis(buyers);
  const counts = gradeCounts(buyers);
  const top = topRisk(buyers, 10);
  const regions = byRegion(buyers);
  const list = filterByGrade(buyers, selected);

  const maxAr = Math.max(0, ...regions.map((r) => r.arUsd));
  const strongRegion = regions.reduce<(typeof regions)[number] | null>(
    (best, r) => (r.cShare !== null && (best === null || (best.cShare ?? -1) < r.cShare) ? r : best),
    null,
  )?.region;

  const topColumns: Column[] = [
    { key: "buyer", label: "바이어" },
    { key: "country", label: "나라" },
    { key: "grade", label: "등급" },
    { key: "pd", label: "위험 점수", align: "right" },
    { key: "ar", label: "채권", align: "right" },
    { key: "overdue", label: "연체", align: "right" },
    { key: "signal", label: "첫 신호" },
  ];
  const topRows = top.map((b, i) => ({
    buyer: <BuyerLink buyer={b} rank={i + 1} />,
    country: b.countryKo,
    grade: <GradeBadge grade={b.grade} />,
    pd: pct(b.pd30d),
    ar: usd(b.openArUsd),
    overdue: usd(b.overdueUsd),
    signal: b.signals[0] ?? "—",
  }));

  const listColumns: Column[] = topColumns.filter((c) => c.key !== "signal");
  const listRows = list.map((b) => ({
    buyer: <BuyerLink buyer={b} />,
    country: b.countryKo,
    grade: <GradeBadge grade={b.grade} />,
    pd: pct(b.pd30d),
    ar: usd(b.openArUsd),
    overdue: usd(b.overdueUsd),
  }));

  const chips = [
    { label: "전체", count: k.totalCount, href: "/buyers", active: selected === null },
    ...counts.map((c) => ({
      label: c.grade,
      count: c.count,
      href: `/buyers?grade=${c.grade}`,
      active: selected === c.grade,
    })),
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={`바이어 ${int(k.totalCount)}곳`}
        asof={ASOF}
        line="위험 점수는 판단을 돕는 값이고, 결정은 사람이 합니다."
      />

      <section aria-label="요약 숫자" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="위험 바이어(C등급)" value={`${int(k.cCount)}곳`} />
        <KpiCard label="C등급 채권" value={usd(k.cArUsd)} sub={`전체의 ${pct(k.cShare)}`} />
        <KpiCard label="전체 채권" value={usd(k.totalArUsd)} sub={`${int(k.totalCount)}곳`} />
        <KpiCard label="연체 금액" value={usd(k.overdueUsd)} sub={`${int(k.overdueCount)}곳`} />
      </section>

      <section aria-labelledby="top-risk" className="space-y-3">
        <h2 id="top-risk" className="text-lg font-semibold text-ink">
          위험 상위 10
        </h2>
        <DataTable columns={topColumns} rows={topRows} caption="위험 점수가 높은 순 10곳" />
      </section>

      <section aria-labelledby="by-region" className="space-y-3">
        <h2 id="by-region" className="text-lg font-semibold text-ink">
          지역별 채권
        </h2>
        <div className="rounded-lg border border-line p-4">
          {regions.map((r) => (
            <div key={r.region} className="py-1">
              <BarRow
                label={r.region}
                value={r.arUsd}
                max={maxAr}
                display={usd(r.arUsd)}
                strong={r.region === strongRegion}
              />
              <p className="num text-right text-xs text-muted">
                C등급 {usd(r.cArUsd)} · {pct(r.cShare)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="all-list" className="space-y-3">
        <h2 id="all-list" className="text-lg font-semibold text-ink">
          전체 목록
        </h2>
        <nav aria-label="등급으로 거르기">
          <ul className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <li key={c.href}>
                <Link
                  href={c.href}
                  aria-current={c.active ? "page" : undefined}
                  className={`num flex min-h-11 items-center rounded-md border px-4 text-sm ${
                    c.active ? "border-accent bg-accent text-white" : "border-line bg-bg text-ink hover:bg-surface"
                  }`}
                >
                  {c.label} {int(c.count)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-sm text-muted">
          {selected ? `${selected}등급` : "전체"} {int(list.length)}곳
        </p>
        <DataTable columns={listColumns} rows={listRows} caption="바이어 목록(위험 점수가 높은 순)" />
      </section>
    </div>
  );
}
