"""transformers 5.24로 Kanana 1.5 2.1B를 불러오기 위한 호환 처리(학습·병합·변환 스크립트가 같이 쓴다).

transformers 5.24의 LlamaConfig 검사(validate_architecture)는 hidden_size가 머리 수로
나누어떨어져야 한다고 본다. Kanana는 hidden 1792, 머리 24개이고 config.json에 head_dim 128을
따로 적었다. Llama 모델 코드는 config.head_dim을 그대로 쓰므로 이 모델은 정상이다.

완화 범위
- config.json 원본 dict에 head_dim 키가 있고 head_dim × 머리 수 ≠ hidden_size인 모델만 허용 목록에
  (hidden_size, 머리 수, head_dim) 모양으로 올린다.
- 검사는 허용 목록에 있는 모양만 건너뛴다. 다른 모양과 다른 검사는 원래대로 막는다.
- 바꾸는 것은 이 프로세스의 LlamaConfig 클래스 검사 목록뿐이다. restore()로 되돌린다.

사용: 토크나이저·config·모델을 불러오기 전에 allow_explicit_head_dim(모델 폴더)를 부른다.
"""
import json
from pathlib import Path

_ALLOWED = set()


def _validators():
    from transformers import LlamaConfig
    return getattr(LlamaConfig, "__class_validators__", None)


def _install():
    """LlamaConfig의 validate_architecture를 허용 목록을 보는 것으로 바꾼다(여러 번 불러도 한 번만)."""
    validators = _validators()
    if not validators:
        return
    for i, v in enumerate(validators):
        if v.__name__ != "validate_architecture" or getattr(v, "_kanana_orig", None):
            continue

        def relaxed(self, _orig=v):
            shape = (self.hidden_size, self.num_attention_heads, getattr(self, "head_dim", None))
            if shape in _ALLOWED:
                return  # config.json에 head_dim이 따로 적힌 모델(Kanana)
            _orig(self)

        relaxed.__name__ = "validate_architecture"
        relaxed._kanana_orig = v
        validators[i] = relaxed


def allow_shape(hidden_size, num_heads, head_dim):
    """이 모양(hidden_size, 머리 수, head_dim)만 검사를 건너뛰게 한다."""
    _ALLOWED.add((hidden_size, num_heads, head_dim))
    _install()


def allow_explicit_head_dim(model_dir):
    """model_dir/config.json에 head_dim이 따로 적혀 있고 나누어떨어지지 않으면 그 모양을 허용한다.

    허용했으면 True를 돌려준다. config.json이 없거나 해당하지 않으면 아무것도 바꾸지 않는다.
    """
    p = Path(model_dir) / "config.json"
    if not p.exists():
        return False
    d = json.loads(p.read_text(encoding="utf-8-sig"))
    head_dim = d.get("head_dim")
    hidden, heads = d.get("hidden_size"), d.get("num_attention_heads")
    if not head_dim or not hidden or not heads or head_dim * heads == hidden:
        return False
    allow_shape(hidden, heads, head_dim)
    return True


def restore():
    """검사를 원래대로 되돌리고 허용 목록을 비운다(테스트용)."""
    _ALLOWED.clear()
    validators = _validators()
    if validators:
        validators[:] = [getattr(v, "_kanana_orig", None) or v for v in validators]
