"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  findExact,
  findSimilar,
  isEcho,
  isNo,
  isYes,
  pickBestVoice,
  targetLabel,
  toSpoken,
  type Result,
  type Target,
  type VoiceBuyer,
} from "@/lib/assistant";

// 도우미(챗봇 팝업) 대화 흐름 —브라우저 내장 음성 인식 · 읽어 주기만 쓴다(키 없음).
// 마이크는 사람이 단추를 눌렀을 때만 켠다. 들은 말 · 읽은 글은 어디에도 저장하거나 보내지 않는다.

export type Msg = { id: number; from: "user" | "bot"; text: string; result?: Result };

// ---- 브라우저 음성 인식 형(표준 lib에 없어서 필요한 만큼만 적는다) ----
type RecAlt = { transcript: string };
type RecEvent = { resultIndex: number; results: ArrayLike<ArrayLike<RecAlt> & { isFinal?: boolean }> };
type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type RecCtor = new () => Rec;

/** 브라우저 음성 인식 오류 → 무엇을 확인할지 한국어로 */
function micErrorText(code: string): string {
  switch (code) {
    case "aborted":
      return "";
    case "not-allowed":
    case "service-not-allowed":
      return "마이크 권한이 꺼져 있습니다 — 주소창 왼쪽 자물쇠 → 사이트 설정에서 마이크를 '허용'으로 바꾸고 새로 고쳐 주세요.";
    case "no-speech":
      return "말소리를 듣지 못했습니다 — 마이크가 켜진 뒤(‘말씀해 주세요’가 보일 때) 다시 말씀해 주세요. 계속 그러면 입력 장치를 확인해 주세요.";
    case "audio-capture":
      return "마이크 장치를 찾지 못했습니다 — 마이크가 꽂혀 있는지, 다른 앱(회의 앱 등)이 마이크를 쓰고 있지 않은지 확인해 주세요.";
    case "network":
      return "음성 인식 서버에 연결하지 못했습니다(network) — Chrome은 말소리를 구글 서버에서 글로 바꿉니다. 회사 · 학교 망이 막았을 수 있으니 휴대폰 핫스팟으로 다시 해 주세요.";
    case "language-not-supported":
      return "이 브라우저는 한국어 음성 인식을 지원하지 않습니다 — Chrome · Edge 최신판으로 열어 주세요.";
    default:
      return `음성 인식이 멈췄습니다(${code}) — 다시 눌러 주세요. 글자로도 물을 수 있습니다.`;
  }
}

function getRecCtor(): RecCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useAssistant(buyers: VoiceBuyer[], opts: { speakOn?: boolean } = {}) {
  const speakOn = opts.speakOn ?? true;
  const [canListen, setCanListen] = useState<boolean | null>(null);
  const [canSpeak, setCanSpeak] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [barging, setBarging] = useState(false);
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  // 듣는 동안의 단계(마이크 켜는 중 → 마이크 켜짐 → 소리 들림 → 말소리 들림)와 알아듣는 중인 말 — 어디서 막히는지 보이게
  const [micStep, setMicStep] = useState("");
  const [interim, setInterim] = useState("");
  const [speaking, setSpeaking] = useState(false); // 도우미가 지금 소리 내어 읽는 중
  const [confirm, setConfirm] = useState<Target | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);

  const recRef = useRef<Rec | null>(null);
  const queueRef = useRef<Target[]>([]); // 비슷한 후보 중 아직 묻지 않은 것
  const confirmRef = useRef<Target | null>(null);
  const voiceModeRef = useRef(false); // 음성으로 물었으면 대답도 음성으로 듣는다
  const bargeRef = useRef(false);
  const partsRef = useRef<string[]>([]);
  const partIdxRef = useRef(0);
  const speakIdRef = useRef(0);
  const msgIdRef = useRef(0);
  const speakOnRef = useRef(speakOn);
  speakOnRef.current = speakOn;

  const countries = useMemo(() => [...new Set(buyers.map((b) => b.countryKo))], [buyers]);

  useEffect(() => {
    setCanListen(getRecCtor() !== null);
    setCanSpeak("speechSynthesis" in window);
    return () => {
      bargeRef.current = false;
      recRef.current?.abort();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  // 읽어 주기를 끄면 읽던 것도 멈춘다
  useEffect(() => {
    if (!speakOn && typeof window !== "undefined" && "speechSynthesis" in window) {
      speakIdRef.current++;
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  }, [speakOn]);

  function push(from: Msg["from"], text: string, result?: Result) {
    const m: Msg = { id: ++msgIdRef.current, from, text, result };
    setMessages((ms) => [...ms, m]);
  }

  function setConfirmBoth(t: Target | null) {
    confirmRef.current = t;
    setConfirm(t);
  }

  // ---- 목소리 · 빠르기: 이 기기의 한국어 목소리 중 가장 자연스러운 것을 고르고, 고른 값은 이 브라우저에만 기억한다 ----
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceNameState] = useState("");
  const [rate, setRateState] = useState(1);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const rateRef = useRef(1);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const saved = localStorage.getItem("assistant.voice") ?? "";
    const savedRate = Number(localStorage.getItem("assistant.rate"));
    if (savedRate > 0) {
      rateRef.current = savedRate;
      setRateState(savedRate);
    }
    // 목소리 목록은 늦게 도착하기도 한다(Chrome) → 도착할 때마다 다시 고른다
    const load = () => {
      const ko = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("ko"));
      setVoices(ko);
      const chosen = ko.find((v) => v.name === (voiceRef.current?.name ?? saved)) ?? pickBestVoice(ko);
      voiceRef.current = chosen;
      setVoiceNameState(chosen?.name ?? "");
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  function setVoiceName(name: string) {
    const v = voices.find((x) => x.name === name) ?? null;
    voiceRef.current = v;
    setVoiceNameState(v?.name ?? "");
    localStorage.setItem("assistant.voice", v?.name ?? "");
    speak("안녕하세요, 이 목소리로 읽어 드릴게요.");
  }

  function setRate(r: number) {
    rateRef.current = r;
    setRateState(r);
    localStorage.setItem("assistant.rate", String(r));
    speak(r < 1 ? "천천히 읽어 드릴게요." : r > 1 ? "조금 빠르게 읽어 드릴게요." : "보통 빠르기로 읽어 드릴게요.");
  }

  // ---- 읽어 주기: 문장마다 나눠 읽는다(긴 글이 중간에 끊기지 않게). 다 읽으면 then() ----
  function speak(text: string, then?: () => void) {
    const myId = ++speakIdRef.current;
    const parts = text.split(/(?<=[.?!])\s+/).filter(Boolean);
    const spoken = parts.map(toSpoken); // 읽는 모양만 바꾼다(B048 → 비 공사팔 등)
    // 되울림 거르기는 화면 글과 읽은 글 둘 다로 견준다(인식이 어느 쪽으로 들을지 몰라서)
    partsRef.current = parts.map((p, i) => `${p} ${spoken[i]}`);
    partIdxRef.current = 0;
    if (!speakOnRef.current || !("speechSynthesis" in window)) {
      setSpeaking(false);
      then?.();
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    setSpeaking(true);
    spoken.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = voiceRef.current?.lang ?? "ko-KR";
      if (voiceRef.current) u.voice = voiceRef.current;
      u.rate = rateRef.current;
      u.onstart = () => {
        partIdxRef.current = i;
      };
      if (i === spoken.length - 1) {
        u.onend = () => {
          if (speakIdRef.current !== myId) return; // 그사이 멈췄거나 새로 읽기 시작했다
          setSpeaking(false);
          then?.();
        };
      }
      synth.speak(u);
    });
  }

  /** 도우미가 말한다: 말풍선(display)과 읽어 줄 글(spoken)이 다를 수 있다 */
  function reply(spoken: string, then?: () => void, display = spoken, result?: Result) {
    push("bot", display, result);
    speak(spoken, then);
  }

  // ---- 끼어들기: 목록을 읽는 동안에도 듣다가, 내 목소리(되울림)가 아니고 나라 · 업체로 맞는 말이면 끊고 다시 찾는다 ----
  function stopBarge() {
    bargeRef.current = false;
    setBarging(false);
    recRef.current?.abort();
  }

  function startBarge() {
    const Ctor = getRecCtor();
    if (!Ctor) return;
    recRef.current?.abort();
    const rec = new Ctor();
    rec.lang = "ko-KR";
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const alts = Array.from(last ?? []).map((a) => a.transcript.trim()).filter(Boolean);
      const mine = alts.filter((a) => !isEcho(a, partsRef.current, partIdxRef.current));
      if (mine.length === 0) return;
      if (!findExact(mine, buyers, countries) && findSimilar(mine, buyers, countries).length === 0) {
        setHeard(`${mine[0]} (찾을 이름이 아니어서 계속 읽습니다)`);
        return;
      }
      stopBarge();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setSpeaking(false);
      speakIdRef.current++;
      handle(mine, true);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") stopBarge();
    };
    // 조용하면 브라우저가 듣기를 끝낸다 → 아직 읽는 중이면 다시 켠다
    rec.onend = () => {
      if (bargeRef.current && recRef.current === rec) {
        try {
          rec.start();
        } catch {
          stopBarge();
        }
      }
    };
    recRef.current = rec;
    bargeRef.current = true;
    setBarging(true);
    try {
      rec.start();
    } catch {
      stopBarge();
    }
  }

  // ---- 듣기(한 마디) ----
  function listen() {
    const Ctor = getRecCtor();
    if (!Ctor) return;
    bargeRef.current = false;
    setBarging(false);
    recRef.current?.abort();
    const rec = new Ctor();
    rec.lang = "ko-KR";
    rec.continuous = false;
    rec.interimResults = true; // 알아듣는 중인 말을 바로 보여 준다(끝난 말만 처리한다)
    rec.maxAlternatives = 3;
    let gotFinal = false;
    let gotError = false;
    let heardSound = false;
    rec.onaudiostart = () => setMicStep("마이크 켜짐 — 말씀해 주세요");
    rec.onsoundstart = () => {
      heardSound = true;
      setMicStep("소리가 들려요");
    };
    rec.onspeechstart = () => setMicStep("말소리를 알아듣는 중…");
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const alts = Array.from(r).map((a) => a.transcript.trim()).filter(Boolean);
        if (r.isFinal) {
          gotFinal = true;
          setInterim("");
          if (alts.length > 0) handle(alts, true);
        } else if (alts[0]) {
          setInterim(alts[0]);
        }
      }
    };
    rec.onerror = (e) => {
      gotError = true; // 멈추기(aborted)도 여기로 온다 → 끝날 때 '소리 없음' 안내를 띄우지 않는다
      if (recRef.current === rec) setProblem(micErrorText(e.error));
    };
    rec.onend = () => {
      if (recRef.current !== rec) return; // 새로 켠 듣기가 있으면 옛 듣기의 끝은 무시한다
      setListening(false);
      setMicStep("");
      setInterim("");
      // 오류도 결과도 없이 끝났으면 — 소리는 들어왔는데 말로 못 바꾼 것인지, 소리 자체가 안 들어온 것인지 알려 준다
      if (!gotFinal && !gotError) {
        setProblem(
          heardSound
            ? "소리는 들렸는데 말로 알아듣지 못했습니다 — 마이크에 조금 더 가까이, 또렷하게 다시 말씀해 주세요."
            : "마이크로 소리가 들어오지 않았습니다 — Windows 소리 설정의 입력 장치와 Chrome 사이트 설정의 마이크 장치를 확인해 주세요.",
        );
      }
    };
    recRef.current = rec;
    setProblem("");
    setInterim("");
    setMicStep("마이크를 켜는 중…");
    setListening(true);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
    speakIdRef.current++;
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }

  function stopAll() {
    stopBarge();
    setListening(false);
    stopSpeaking();
  }

  /** 읽기만 멈춘다(확인 질문은 남겨 두어 네 · 아니요 단추로 이어 갈 수 있다). 읽은 뒤 마이크를 다시 켜는 일도 하지 않는다 */
  function stopSpeaking() {
    speakIdRef.current++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
    if (bargeRef.current) stopBarge(); // 목록 읽는 중 끼어들기 듣기도 함께 끈다
  }

  // 확인 질문을 읽은 뒤에는 대답(네 · 아니요)을 듣기 위해 마이크를 다시 켠다(음성으로 물었을 때만)
  function ask(text: string) {
    reply(text, () => {
      if (voiceModeRef.current && confirmRef.current) listen();
    });
  }

  // ---- 들은 말 · 적은 글 처리 ----
  function handle(alts: string[], fromVoice: boolean) {
    voiceModeRef.current = fromVoice;
    const text = alts[0];
    setHeard(text);
    push("user", text);

    const pending = confirmRef.current;
    if (pending) {
      const all = alts.join(" ");
      if (isNo(all)) return rejectPending();
      if (isYes(all)) return accept(pending);
      // 대답이 아니라 새 이름을 말했을 수도 있다 → 새로 찾는다
      setConfirmBoth(null);
      queueRef.current = [];
      if (!findExact(alts, buyers, countries) && findSimilar(alts, buyers, countries).length === 0) {
        setConfirmBoth(pending);
        return ask(`${targetLabel(pending)}이 맞으면 네, 아니면 아니요라고 말씀해 주세요.`);
      }
    }

    const exact = findExact(alts, buyers, countries);
    if (exact) {
      queueRef.current = [];
      setConfirmBoth(exact);
      return ask(`${targetLabel(exact)}, 맞나요? 맞으면 네, 아니면 아니요라고 말씀해 주세요.`);
    }

    const similar = findSimilar(alts, buyers, countries);
    if (similar.length > 0) {
      const [first, ...rest] = similar;
      queueRef.current = rest;
      setConfirmBoth(first);
      return ask(`정확히 찾지 못했습니다. 혹시 ${targetLabel(first)}을 말씀하셨나요? 맞으면 네, 아니면 아니요라고 말씀해 주세요.`);
    }

    setConfirmBoth(null);
    reply(`${text}, 이라는 나라나 업체는 바이어 목록에 없습니다. 나라 이름이나 바이어 번호로 다시 말씀해 주세요.`);
  }

  function rejectPending() {
    const next = queueRef.current.shift();
    if (next) {
      setConfirmBoth(next);
      return ask(`그럼 ${targetLabel(next)}을 말씀하셨나요?`);
    }
    setConfirmBoth(null);
    reply("말씀하신 나라나 업체를 찾지 못했습니다. 나라 이름이나 바이어 번호, 예를 들어 비 공사팔처럼 다시 말씀해 주세요.");
  }

  function accept(t: Target) {
    setConfirmBoth(null);
    queueRef.current = [];
    if (t.kind === "country") {
      const list = buyers.filter((b) => b.countryKo === t.country); // 서버가 위험 높은 순으로 넘겼다
      const head = `${t.country} 바이어는 ${list.length}곳입니다. 위험 점수가 높은 순입니다.`;
      const barge = voiceModeRef.current && canListen && speakOnRef.current;
      reply(
        head +
          " " +
          (barge ? "듣고 싶은 업체가 나오면 그 이름이나 번호를 말씀해 주세요. " : "") +
          list.map((b, i) => `${i + 1}번, ${b.listLine}.`).join(" "),
        () => stopBarge(),
        head,
        { kind: "country", country: t.country, list },
      );
      if (barge) startBarge();
    } else {
      reply(t.buyer.detail, undefined, t.buyer.detail, { kind: "buyer", buyer: t.buyer });
    }
  }

  /** 글자로 묻기 */
  function send(text: string) {
    const t = text.trim();
    if (t) handle([t], false);
  }

  /** 네 · 아니요 단추 */
  function answer(yes: boolean) {
    const pending = confirmRef.current;
    if (!pending) return;
    voiceModeRef.current = false;
    push("user", yes ? "네" : "아니요");
    if (yes) accept(pending);
    else rejectPending();
  }

  /** 첫 인사 등 도우미가 먼저 말할 때(읽어 주지 않는다) */
  function note(text: string) {
    push("bot", text);
  }

  return {
    canListen, canSpeak, listening, barging, heard, problem, confirm, messages, micStep, interim, speaking,
    listen, stopAll, stopSpeaking, send, answer, note,
    voices, voiceName, setVoiceName, rate, setRate,
  };
}
