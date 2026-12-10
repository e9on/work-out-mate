import { createHash } from 'node:crypto';

/** 답 내용(text)의 sha1 앞 12자. 왜곡 판정을 답 내용에 묶는 열쇠다(ml/llm_coach/build_sft.py answer_key와 같다). */
export const answerKey = (text: string): string => createHash('sha1').update(text, 'utf8').digest('hex').slice(0, 12);
