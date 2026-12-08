// 도우미 로봇 그림 — 손으로 쓴 SVG(그림 파일 · 외부 이미지 없음). 꾸밈이라 aria-hidden.
// mood: idle(웃음) · listening(귀 기울임 — 눈이 커지고 안테나가 켜짐) · talking(입을 벌림)
export default function RobotIcon({
  size = 40,
  mood = "idle",
  className = "",
}: {
  size?: number;
  mood?: "idle" | "listening" | "talking";
  className?: string;
}) {
  const eyeR = mood === "listening" ? 5.2 : 4.4;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* 안테나 */}
      <line x1="32" y1="6" x2="32" y2="14" stroke="#1f5fbf" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="6" r="4" fill={mood === "listening" ? "#f59e0b" : "#ff8fab"}>
        {mood === "listening" ? (
          <animate attributeName="opacity" values="1;0.35;1" dur="1s" repeatCount="indefinite" />
        ) : null}
      </circle>
      {/* 귀 */}
      <rect x="3" y="27" width="7" height="14" rx="3.5" fill="#1f5fbf" />
      <rect x="54" y="27" width="7" height="14" rx="3.5" fill="#1f5fbf" />
      {/* 머리 */}
      <rect x="8" y="13" width="48" height="42" rx="16" fill="#1f5fbf" />
      {/* 얼굴 화면 */}
      <rect x="14" y="20" width="36" height="28" rx="11" fill="#eef4ff" />
      {/* 눈 */}
      <circle cx="24.5" cy="32" r={eyeR} fill="#1b1f24" />
      <circle cx="39.5" cy="32" r={eyeR} fill="#1b1f24" />
      <circle cx="26" cy="30.3" r="1.5" fill="#ffffff" />
      <circle cx="41" cy="30.3" r="1.5" fill="#ffffff" />
      {/* 볼 */}
      <ellipse cx="19" cy="39" rx="3.2" ry="2" fill="#ff8fab" opacity="0.75" />
      <ellipse cx="45" cy="39" rx="3.2" ry="2" fill="#ff8fab" opacity="0.75" />
      {/* 입 */}
      {mood === "talking" ? (
        <ellipse cx="32" cy="41" rx="4" ry="3" fill="#1b1f24">
          <animate attributeName="ry" values="3;1.2;3" dur="0.5s" repeatCount="indefinite" />
        </ellipse>
      ) : (
        <path d="M27 39.5 Q32 44 37 39.5" fill="none" stroke="#1b1f24" strokeWidth="2.4" strokeLinecap="round" />
      )}
    </svg>
  );
}
