"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// 위쪽 메뉴의 링크 하나 — 지금 보고 있는 쪽이면 색을 바꾸고 aria-current="page"를 단다.
// "/"(홈)는 주소가 정확히 같을 때만, 나머지는 그 아래 쪽(예: /buyers/B048)까지 같은 탭으로 본다.
export default function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center rounded-md px-3 text-sm ${
        active ? "bg-accent font-semibold text-white" : "text-muted hover:bg-surface hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}
