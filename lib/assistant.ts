// 도우미(챗봇 팝업) — 이름 맞추기 · 네/아니요 판단. 순수 함수만(DB · process.env 없음).
// 브라우저 부품에서도 불러 쓴다. 읽어 줄 글(숫자 포함)은 서버(lib/voiceData.ts)가 만든다.

export type VoiceBuyer = {
  id: string;
  name: string;
  countryKo: string;
  grade: string;
  listLine: string;
  detail: string;
  reviewLine: string;
  signals: string[];
};

export type Target = { kind: "country"; country: string } | { kind: "buyer"; buyer: VoiceBuyer };
export type Result = { kind: "country"; country: string; list: VoiceBuyer[] } | { kind: "buyer"; buyer: VoiceBuyer };

export const norm = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");

const KO_DIGIT: Record<string, string> = {
  공: "0", 영: "0", 일: "1", 이: "2", 삼: "3", 사: "4", 오: "5", 육: "6", 륙: "6", 칠: "7", 팔: "8", 구: "9",
};

/** "B048" · "비 048" · "비공사팔" → "B048" */
export function parseId(text: string): string | null {
  const m = norm(text).match(/(?:b|비)([0-9공영일이삼사오육륙칠팔구]{1,3})/);
  if (!m) return null;
  const digits = [...m[1]].map((c) => KO_DIGIT[c] ?? c).join("");
  return `B${digits.padStart(3, "0")}`;
}

// 회사 꼴 단어는 이름 맞추기에서 뺀다(여러 회사에 다 들어 있어서)
const COMMON = new Set([
  "co", "ltd", "inc", "llc", "corp", "gmbh", "bv", "pt", "sa", "de", "cv", "sdn", "bhd", "plc", "ag", "the", "and",
  "limited", "company", "group", "industries", "industrial", "trading", "machinery", "precision", "instruments",
  "technology", "technologies", "engineering", "manufacturing", "international", "global", "solutions", "systems",
]);

export function keyWords(name: string): string[] {
  return name
    .split(/[\s,.()&/-]+/)
    .map(norm)
    .filter((w) => w.length >= 4 && !COMMON.has(w));
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** 들은 말 안에서 target과 가장 닮은 조각의 닮음(0–1) */
export function bestSim(heard: string, target: string): number {
  if (!heard || !target) return 0;
  const sim = (x: string) => 1 - lev(x, target) / Math.max(x.length, target.length);
  if (heard.length <= target.length) return sim(heard);
  let best = 0;
  for (const len of [target.length, target.length + 1]) {
    for (let i = 0; i + len <= heard.length; i++) best = Math.max(best, sim(heard.slice(i, i + len)));
  }
  return best;
}

export const isYes = (s: string) => /(네|예|응|맞아|맞습니다|맞아요|맞음|그래|좋아|yes)/i.test(s);
export const isNo = (s: string) => /(아니|아뇨|틀려|틀렸|no\b)/i.test(s);

export function targetLabel(t: Target): string {
  return t.kind === "country" ? t.country : `${t.buyer.id} ${t.buyer.name}`;
}

function nameHit(n: string, b: VoiceBuyer): boolean {
  return n.length >= 4 && (norm(b.name).includes(n) || keyWords(b.name).some((w) => n.includes(w)));
}

/** 정확히 맞는 나라 · 업체(번호 → 나라 → 이름이 한 곳만 걸릴 때) */
export function findExact(alts: string[], buyers: VoiceBuyer[], countries: string[]): Target | null {
  for (const a of alts) {
    const id = parseId(a);
    const hit = id ? buyers.find((b) => b.id === id) : undefined;
    if (hit) return { kind: "buyer", buyer: hit };
  }
  for (const a of alts) {
    const n = norm(a);
    const country = countries.find((c) => n.includes(norm(c)));
    if (country) return { kind: "country", country };
    const hits = buyers.filter((b) => nameHit(n, b));
    if (hits.length === 1) return { kind: "buyer", buyer: hits[0] };
  }
  return null;
}

/** 비슷한 나라 · 업체 후보(닮은 순, 최대 3) */
export function findSimilar(alts: string[], buyers: VoiceBuyer[], countries: string[]): Target[] {
  const scored = new Map<string, { t: Target; s: number }>();
  const add = (key: string, t: Target, s: number) => {
    const old = scored.get(key);
    if (!old || old.s < s) scored.set(key, { t, s });
  };
  for (const a of alts) {
    const n = norm(a);
    if (!n) continue;
    for (const c of countries) {
      const s = bestSim(n, norm(c));
      const need = norm(c).length <= 2 ? (n.length <= 4 ? 0.5 : 1) : 0.6;
      if (s >= need) add(`c:${c}`, { kind: "country", country: c }, s);
    }
    for (const b of buyers) {
      const s = Math.max(0, ...keyWords(b.name).map((w) => bestSim(n, w)));
      if (s >= 0.6) add(`b:${b.id}`, { kind: "buyer", buyer: b }, s);
      if (nameHit(n, b)) add(`b:${b.id}`, { kind: "buyer", buyer: b }, 0.9);
    }
  }
  return [...scored.values()]
    .sort((x, y) => y.s - x.s)
    .slice(0, 3)
    .map((x) => x.t);
}

// ---- 읽는 말투: 글자는 그대로 두고 '읽는 모양'만 바꾼다(값은 바꾸지 않는다) ----
const DIGIT_WORD = ["공", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const GRADE_WORD: Record<string, string> = { S: "에스", A: "에이", B: "비", C: "씨" };

/** 1234567 → "123만 4,567" · 123456789 → "1억 2,345만 6,789" (정수 · 한국식 단위) */
function koUnits(n: number): string {
  const comma = (v: number) => v.toLocaleString("en-US");
  const eok = Math.floor(n / 1e8);
  const man = Math.floor((n % 1e8) / 1e4);
  const rest = n % 1e4;
  const out = [eok ? `${comma(eok)}억` : "", man ? `${comma(man)}만` : "", rest ? comma(rest) : ""].filter(Boolean);
  return out.length > 0 ? out.join(" ") : "0";
}

/** 화면 글 → 귀로 듣기 좋은 글(B048 → 비 공사팔 · C등급 → 씨 등급 · 1,234,567달러 → 123만 4,567 달러 · 날짜 · 시각) */
export function toSpoken(text: string): string {
  return text
    .replace(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/g, (_, y, m, d, h, mi) => `${y}년 ${+m}월 ${+d}일 ${+h}시 ${+mi}분`)
    .replace(/\bB(\d{3})\b/g, (_, d: string) => `비 ${[...d].map((c) => DIGIT_WORD[+c]).join("")}`)
    .replace(/\b([SABC])등급/g, (_, g: string) => `${GRADE_WORD[g]} 등급`)
    .replace(/([\d,]+)달러/g, (_, v: string) => `${koUnits(Number(v.replace(/,/g, "")))} 달러`)
    .replace(/(\d+(?:\.\d+)?)%/g, "$1 퍼센트")
    .replace(/\s*·\s*/g, ", ");
}

/** 한국어 목소리 중 가장 자연스러운 것(Edge Natural → Google → 기기 기본 순). 없으면 null */
export function pickBestVoice<V extends { name: string; lang: string }>(voices: V[]): V | null {
  const ko = voices.filter((v) => v.lang.toLowerCase().startsWith("ko"));
  const order = [/SunHi.*Natural/i, /InJoon.*Natural/i, /Natural/i, /Online/i, /Google/i, /Yuna/i, /Heami/i];
  for (const re of order) {
    const v = ko.find((x) => re.test(x.name));
    if (v) return v;
  }
  return ko[0] ?? null;
}

/** 스피커에서 나온 내 목소리를 마이크가 다시 들은 것인지 — 지금 읽는 문장과 앞뒤 문장에 들어 있으면 되울림 */
export function isEcho(text: string, parts: string[], idx: number): boolean {
  const n = norm(text);
  if (n.length < 2 || /^[0-9]+$/.test(n)) return true;
  const near = norm([parts[idx - 1], parts[idx], parts[idx + 1]].filter(Boolean).join(" "));
  if (near.includes(n)) return true;
  return bestSim(near, n) >= 0.7;
}
