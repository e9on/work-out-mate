/**
 * 아래 탭 "코치": 컨디션으로 루틴 받기·질문하기를 할 대화 화면.
 * 아직 LLM을 잇지 않아 첫 인사와 준비 중 안내만 보이고 입력칸은 꺼 둔다(설계: docs/superpowers/specs/2026-12-30-form-tab-coach-chat-design.md).
 */
export function Coach() {
  return (
    <main className="screen coach">
      <h1 className="coach-title">코치</h1>
      <ol className="coach-log" aria-label="코치 대화">
        <li className="coach-bubble">안녕하세요. 오늘 컨디션을 알려 주시면 몸에 맞는 루틴을 만들어 드립니다.</li>
        <li className="coach-bubble coach-bubble-note">컨디션으로 루틴 받기는 준비 중입니다.</li>
      </ol>
      <form className="coach-input" onSubmit={(e) => e.preventDefault()}>
        <input type="text" aria-label="코치에게 보낼 말" placeholder="준비 중입니다" disabled />
      </form>
    </main>
  );
}
