"""onnxruntime CPU 처리 시간 측정(독립 스크립트: numpy와 onnxruntime만 쓴다).

사용: python -I ort_bench.py <model.onnx> <inputs.npz> <threads> <n>  -> 표준 출력에 밀리초 목록(JSON).
robustness.onnx_latency가 현재 파이썬에 onnxruntime이 없을 때 WOM_ORT_PYTHON 파이썬으로 이 파일을 부른다.
"""
import json
import sys
import time

import numpy as np


def bench(path, inputs: dict, threads: int = 1, n: int = 50, warmup: int = 3) -> list[float]:
    import onnxruntime as ort
    so = ort.SessionOptions()
    so.intra_op_num_threads = int(threads)
    so.inter_op_num_threads = 1
    so.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    sess = ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])
    for _ in range(warmup):
        sess.run(None, inputs)
    out = []
    for _ in range(int(n)):
        t = time.perf_counter()
        sess.run(None, inputs)
        out.append((time.perf_counter() - t) * 1000.0)
    return out


if __name__ == "__main__":
    z = np.load(sys.argv[2])
    print(json.dumps(bench(sys.argv[1], {k: z[k] for k in z.files}, int(sys.argv[3]), int(sys.argv[4]))))
