// 의견·건의 받기: 화면 오른쪽 아래 버튼에서 보낸 글을 운영자에게 전달한다.
// FEEDBACK_WEBHOOK_URL(디스코드 웹훅 주소)이 있으면 디스코드 채널로 보내고, 없으면 서버 로그에만 남긴다.
// 무료 서버는 다시 켜질 때 파일이 지워지므로 DB에 저장하지 않는다.
import express from 'express';
import { cleanText, rateLimiter } from './security';

const KINDS: Record<string, string> = { idea: '💡 개선 아이디어', bug: '🐞 오류 신고', other: '💬 기타 의견' };

export function feedbackRouter() {
  const r = express.Router();
  // 같은 사람(IP)이 10분에 3번까지
  r.post('/', rateLimiter({ windowMs: 10 * 60 * 1000, max: 3, message: '의견을 너무 자주 보내고 있어요. 잠시 후 다시 보내 주세요.' }), async (req, res) => {
    const kind = KINDS[req.body?.kind] ? req.body.kind : 'other';
    const message = cleanText(req.body?.message, 1000);
    const contact = cleanText(req.body?.contact, 100);
    const page = cleanText(req.body?.page, 120);
    if (message.length < 5) return res.status(400).json({ error: 'too_short', message: '내용을 5자 이상 적어 주세요.' });
    if (req.body?.website) return res.json({ ok: true }); // 사람 눈에 안 보이는 칸이 채워졌으면 자동 스팸으로 보고 조용히 버림

    const text = [`**${KINDS[kind]}** · 페이지 \`${page || '?'}\``, message, contact ? `연락처: ${contact}` : '(연락처 없음)'].join('\n');
    const url = process.env.FEEDBACK_WEBHOOK_URL;
    if (url && url.startsWith('https://')) {
      try {
        const r2 = await fetch(url, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          // allowed_mentions: 글 안에 @everyone 같은 게 있어도 알림이 울리지 않게
          body: JSON.stringify({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } }),
        });
        if (!r2.ok) throw new Error(`webhook ${r2.status}`);
      } catch (e) {
        console.error('[의견 전달 실패]', (e as Error).message, '\n', text);
        return res.status(502).json({ error: 'deliver_failed', message: '지금은 의견을 전달하지 못했어요. 잠시 후 다시 시도해 주세요.' });
      }
    } else {
      console.log('[의견 도착]\n' + text);
    }
    res.json({ ok: true });
  });
  return r;
}