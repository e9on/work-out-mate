"""학습에 쓴 Kanana 공식 Jinja 틀로 대화 문자열 픽스처를 만든다(앱 coachPrompt 비교용)."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kanana_compat import allow_explicit_head_dim  # noqa: E402
from transformers import AutoTokenizer  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="C:/llmtrain/base")
    ap.add_argument("--user", default=str(ROOT / "packages/core/test/fixtures/coach_user_msg_0.txt"))
    ap.add_argument("--out", default=str(ROOT / "packages/core/test/fixtures/coach_prompt_0.txt"))
    a = ap.parse_args()
    with open(HERE / "system_prompt.txt", encoding="utf-8", newline="") as f:
        system = f.read().replace("\r\n", "\n").rstrip()
    with open(a.user, encoding="utf-8", newline="") as f:
        user = f.read()
    allow_explicit_head_dim(a.base)
    tok = AutoTokenizer.from_pretrained(a.base)
    text = tok.apply_chat_template(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        tokenize=False,
        add_generation_prompt=True,
    )
    with open(a.out, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    print(repr(text[:120]))


if __name__ == "__main__":
    main()
