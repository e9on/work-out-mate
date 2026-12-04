"""코치 지시문과 입력 형식. 기본 모델 비교(1단계)와 나중 학습 데이터에서 같은 것을 쓴다."""
import json
from pathlib import Path

SYSTEM = (Path(__file__).parent / "system_prompt.txt").read_text(encoding="utf-8").rstrip()


def user_message(inp: dict) -> str:
    return "다음 운동 기록으로 코치 말을 써 주십시오.\n" + json.dumps(inp, ensure_ascii=False, indent=1)
