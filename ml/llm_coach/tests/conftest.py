"""ml/llm_coach 모듈(checks 등)을 바로 import할 수 있게 한다."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
