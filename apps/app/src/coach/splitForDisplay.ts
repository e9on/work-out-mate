/**
 * 코치 말을 문장마다 나눈다(화면 표시용, 저장된 text는 바꾸지 않는다).
 * 문장 끝 "다." "오." 바로 뒤의 공백과 줄바꿈에서 나누고, 숫자 안의 점(0.9초)이나 "·"에서는 나누지 않는다.
 */
export function splitForDisplay(text: string): string[] {
  return text
    .split(/\r?\n+|(?<=[다오]\.)\s+/)
    .map((s) => s.trim())
    .filter((s) => s !== '');
}
