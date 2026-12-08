import { buildVoiceBuyers } from "@/lib/voiceData";

// 챗봇 팝업이 열릴 때 부르는 route handler — 부를 때마다 DB에서 새로 읽는다(캐시 없음).
// 바이어(가상 합성 데이터)와 바이어별 최신 확인 기록을 읽어 줄 글로 만들어 돌려준다. 비밀값은 내보내지 않는다.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ ok: true, buyers: await buildVoiceBuyers() });
  } catch {
    return Response.json({ ok: false, buyers: [] }, { status: 500 });
  }
}
