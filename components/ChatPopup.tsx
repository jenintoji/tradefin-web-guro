"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { VoiceBuyer } from "@/lib/assistant";
import { targetLabel } from "@/lib/assistant";
import GradeBadge from "@/components/GradeBadge";
import Notice from "@/components/Notice";
import RobotIcon from "@/components/RobotIcon";
import { useAssistant, type Msg } from "@/components/useAssistant";

// 챗봇 팝업(모든 쪽 오른쪽 아래) — 글자 · 음성으로 나라 · 바이어를 묻는다. 키 없는 규칙형 도우미.
// 자료는 열 때 /api/assistant(서버)에서 받는다. 대화는 저장하지 않는다(닫거나 새로 고치면 사라진다).

const RATES = [
  { label: "느리게", value: 0.85 },
  { label: "보통", value: 1 },
  { label: "빠르게", value: 1.2 },
];

/** "Microsoft SunHi Online (Natural) - Korean (Korea)" → "SunHi (자연스러운 목소리)" */
function voiceLabel(v: { name: string }): string {
  const natural = /Natural|Online/i.test(v.name);
  const short = v.name.replace(/^Microsoft\s+/i, "").replace(/\s*Online.*$/i, "").replace(/\s*-\s*Korean.*$/i, "").trim();
  return natural ? `${short} (자연스러운 목소리)` : short;
}

const GREETING ="안녕하세요, 도우미 로봇이에요. 나라 이름(예: 미국)이나 바이어 번호(예: B048)를 말하거나 적어 주세요.";

export default function ChatPopup() {
  const [open, setOpen] = useState(false);
  const [buyers, setBuyers] = useState<VoiceBuyer[]>([]);
  const [load, setLoad] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [speakOn, setSpeakOn] = useState(true);
  const [text, setText] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const a = useAssistant(buyers, { speakOn });

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const greetedRef = useRef(false);

  // 처음 열 때 한 번 자료를 받는다
  useEffect(() => {
    if (!open || load !== "idle") return;
    setLoad("loading");
    fetch("/api/assistant", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { ok: boolean; buyers: VoiceBuyer[] }) => {
        if (!d.ok) throw new Error();
        setBuyers(d.buyers);
        setLoad("ready");
      })
      .catch(() => setLoad("error"));
  }, [open, load]);

  useEffect(() => {
    if (load === "ready" && !greetedRef.current) {
      greetedRef.current = true;
      a.note(GREETING);
    }
  }, [load, a]);

  // 새 말풍선이 오면 아래로 내린다
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [a.messages.length, a.confirm]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function close() {
    a.stopAll();
    setOpen(false);
  }

  function onSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (load !== "ready") return;
    a.send(text);
    setText("");
  }

  const mood = a.listening ? "listening" : a.speaking ? "talking" : a.barging ? "listening" : "idle";

  return (
    <>
      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="chat-title"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          className="fixed inset-x-2 bottom-2 z-50 flex h-[80dvh] flex-col overflow-hidden rounded-2xl border border-line bg-bg shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-24 sm:h-[560px] sm:w-[380px]"
        >
          {/* 머리 */}
          <div className="flex items-center gap-2 bg-accent px-3 py-2 text-white">
            <span className="rounded-full bg-white p-0.5">
              <RobotIcon size={36} mood={mood} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="chat-title" className="font-semibold">
                도우미 로봇
              </h2>
              <p className="text-xs opacity-90" role="status">
                {a.listening ? a.micStep || "듣고 있어요…" : a.barging ? "읽는 중 — 업체 이름을 말하면 바로 찾아요" : "나라 · 바이어를 물어보세요"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSpeakOn((v) => !v)}
              aria-pressed={speakOn}
              className="flex min-h-11 items-center rounded-md px-2 text-sm hover:bg-white/15"
            >
              {speakOn ? "읽어 주기 켬" : "읽어 주기 끔"}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              aria-expanded={showSettings}
              aria-controls="chat-settings"
              aria-label="목소리 설정"
              className={`flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-white/15 ${showSettings ? "bg-white/20" : ""}`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </svg>
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="도우미 닫기"
              className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-white/15"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* 목소리 설정 */}
          {showSettings ? (
            <div id="chat-settings" className="space-y-3 border-b border-line bg-bg px-3 py-3 text-sm">
              <div className="space-y-1">
                <label htmlFor="chat-voice" className="font-semibold text-ink">
                  목소리
                </label>
                {a.voices.length > 0 ? (
                  <select
                    id="chat-voice"
                    value={a.voiceName}
                    onChange={(e) => a.setVoiceName(e.target.value)}
                    className="block min-h-11 w-full rounded-md border border-line bg-bg px-2 text-ink"
                  >
                    {a.voices.map((v) => (
                      <option key={v.name} value={v.name}>
                        {voiceLabel(v)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-muted">이 기기에 한국어 목소리가 없어 기본 목소리로 읽습니다.</p>
                )}
                <p className="text-xs text-muted">Edge의 &lsquo;자연스러운 목소리&rsquo;(SunHi · InJoon)가 가장 사람에 가깝습니다.</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-ink" id="chat-rate">
                  빠르기
                </p>
                <div className="flex gap-2" role="group" aria-labelledby="chat-rate">
                  {RATES.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => a.setRate(r.value)}
                      aria-pressed={a.rate === r.value}
                      className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-md border px-2 ${
                        a.rate === r.value ? "border-accent bg-accent font-semibold text-white" : "border-line text-ink hover:bg-surface"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {/* 말풍선 */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-surface px-3 py-3" aria-live="polite">
            {load === "loading" ? <p className="text-sm text-muted">자료를 불러오는 중…</p> : null}
            {load === "error" ? (
              <Notice tone="warn" title="자료를 불러오지 못했습니다 — 잠시 뒤 다시 열어 주세요" />
            ) : null}
            {a.messages.map((m) => (
              <Bubble key={m.id} m={m} />
            ))}
            {a.confirm ? (
              <div className="flex flex-wrap gap-2 pl-11" aria-label="맞는지 고르기">
                <button
                  type="button"
                  onClick={() => a.answer(true)}
                  className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-white"
                >
                  네, {targetLabel(a.confirm)}
                </button>
                <button
                  type="button"
                  onClick={() => a.answer(false)}
                  className="inline-flex min-h-11 items-center rounded-full border border-line bg-bg px-4 text-sm text-ink"
                >
                  아니요
                </button>
              </div>
            ) : null}
            {a.listening ? (
              <div className="flex justify-end" aria-live="polite">
                <p className="max-w-[80%] rounded-2xl rounded-br-sm border border-dashed border-accent bg-bg px-3 py-2 text-sm text-muted">
                  {a.interim || a.micStep || "듣고 있어요…"}
                </p>
              </div>
            ) : null}
            {a.problem ? <Notice tone="warn" title={a.problem} /> : null}
          </div>

          {/* 읽는 중일 때만: 읽기 멈추기 */}
          {a.speaking ? (
            <div className="border-t border-line bg-bg px-2 pt-2">
              <button
                type="button"
                onClick={a.stopSpeaking}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-warn bg-bg font-semibold text-warn hover:bg-surface"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" />
                </svg>
                읽기 멈추기
              </button>
            </div>
          ) : null}

          {/* 입력 */}
          {a.canListen === false ? (
            <p className="border-t border-line px-3 py-1 text-xs text-muted">
              이 브라우저는 음성 인식을 지원하지 않습니다 — Chrome · Edge에서 열어 주세요. 글자로는 물을 수 있습니다.
            </p>
          ) : null}
          <form onSubmit={onSend} className="flex items-center gap-2 border-t border-line bg-bg p-2">
            <button
              type="button"
              onClick={a.listening || a.barging ? a.stopAll : a.listen}
              disabled={!a.canListen || load !== "ready"}
              aria-label={a.listening || a.barging ? "듣기 멈추기" : "말하기"}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40 ${
                a.listening || a.barging ? "bg-warn text-white" : "bg-surface text-accent"
              }`}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>
            <label htmlFor="chat-input" className="sr-only">
              도우미에게 묻기
            </label>
            <input
              id="chat-input"
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={a.confirm ? "네 또는 아니요" : "예: 독일, B048"}
              className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-ink"
            />
            <button
              type="submit"
              disabled={load !== "ready"}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-accent px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              보내기
            </button>
          </form>
        </div>
      ) : null}

      {/* 여는 단추 — 귀여운 로봇 */}
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-label={open ? "도우미 닫기" : "도우미 로봇 열기"}
        className={`fixed right-4 bottom-4 z-50 flex size-16 items-center justify-center rounded-full border-4 border-white bg-[#eef4ff] shadow-xl transition-transform hover:scale-105 ${
          open ? "max-sm:hidden" : ""
        }`}
      >
        <RobotIcon size={48} mood={mood} />
        {!open ? (
          <span className="absolute -top-2 -left-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-white shadow">
            도우미
          </span>
        ) : null}
      </button>
    </>
  );
}

function Bubble({ m }: { m: Msg }) {
  if (m.from === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-accent px-3 py-2 text-sm text-white">{m.text}</p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <span className="shrink-0 rounded-full bg-bg p-0.5 shadow-sm">
        <RobotIcon size={32} />
      </span>
      <div className="min-w-0 max-w-[85%] space-y-2 rounded-2xl rounded-tl-sm bg-bg px-3 py-2 text-sm text-ink shadow-sm">
        <p>{m.text}</p>
        {m.result?.kind === "country" ? (
          <ol className="space-y-1">
            {m.result.list.map((b, i) => (
              <li key={b.id} className="flex items-center gap-2">
                <span className="num w-5 shrink-0 text-right text-muted">{i + 1}.</span>
                <GradeBadge grade={b.grade} />
                <Link href={`/buyers/${b.id}`} className="flex min-h-11 min-w-0 items-center text-accent underline-offset-2 hover:underline">
                  <span className="num shrink-0">{b.id}</span>&nbsp;·&nbsp;<span className="truncate">{b.name}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : null}
        {m.result?.kind === "buyer" ? (
          <div className="space-y-1">
            <p className="text-muted">
              최근 확인 기록: <span className="whitespace-pre-line text-ink">{m.result.buyer.reviewLine}</span>
            </p>
            <Link
              href={`/buyers/${m.result.buyer.id}`}
              className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-accent hover:bg-surface"
            >
              상세 쪽으로
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
