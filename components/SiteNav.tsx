import Link from "next/link";
import NavLink from "@/components/NavLink";

// 위쪽 메뉴. 쪽을 더하면 여기에 한 줄을 더한다(예: { href: "/buyers", label: "바이어" }).
export const NAV_ITEMS: { href: string; label: string }[] = [
  { href: "/", label: "홈" },
  { href: "/buyers", label: "바이어" },
];

export default function SiteNav() {
  return (
    <header className="border-b border-line bg-bg">
      <nav
        aria-label="주 메뉴"
        className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:px-6"
      >
        <Link href="/" className="mr-2 flex min-h-11 items-center font-semibold text-ink">
          한빛정밀 웹 작업대
        </Link>
        <ul className="flex flex-wrap items-center gap-x-1">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <NavLink href={item.href} label={item.label} />
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
