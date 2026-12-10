# LoRA 학습용 가상환경을 만들고 학습 패키지를 설치한다.
#
# 사용법(PowerShell):
#   powershell -ExecutionPolicy Bypass -File ml/llm_coach/setup_venv.ps1
#   그 뒤 학습:  C:/llmtrain/venv/Scripts/python.exe ml/llm_coach/train_lora.py --base ... --train ... --val ... --out ...
#   테스트:      C:/llmtrain/venv/Scripts/python.exe -m pytest ml/llm_coach/tests/test_train_lora.py -q
#
# 원칙
# - 기존 파이썬(Python311)과 conda는 건드리지 않는다. 설치는 C:/llmtrain/venv 안에만 한다.
# - --system-site-packages로 기존 torch·transformers를 함께 쓴다(다시 설치하지 않는다).
# - 설치 패키지: peft, accelerate, bitsandbytes(--qlora용). datasets·trl은 설치하지 않는다.
# - 모든 설치는 --no-deps로 한다. 먼저 --dry-run으로 pip가 torch·transformers를 바꾸려 하는지 보고,
#   바꾸려 하면 설치하지 않고 멈춘다.

$ErrorActionPreference = "Stop"

$BasePython = "C:\Users\e9on9\AppData\Local\Programs\Python\Python311\python.exe"
$Venv = "C:\llmtrain\venv"
$VenvPython = Join-Path $Venv "Scripts\python.exe"
$Packages = @("peft", "accelerate", "bitsandbytes")
# 이 이름이 설치 목록에 나오면 멈춘다(기존 것을 바꾸면 안 된다).
$Protected = @("torch", "transformers", "tokenizers", "numpy", "safetensors", "huggingface-hub", "huggingface_hub")

if (-not (Test-Path $VenvPython)) {
    Write-Host "가상환경을 만듭니다: $Venv"
    & $BasePython -m venv --system-site-packages $Venv
    if ($LASTEXITCODE -ne 0) { throw "가상환경 만들기에 실패했습니다." }
} else {
    Write-Host "가상환경이 이미 있습니다: $Venv"
}

# 1) 의존성 포함으로 무엇을 설치하려는지 미리 본다(실제 설치는 하지 않는다).
$Report = Join-Path $Venv "pip-dry-run.json"
& $VenvPython -m pip install --dry-run --quiet --report $Report @Packages
if ($LASTEXITCODE -ne 0) { throw "pip --dry-run에 실패했습니다." }
$Planned = (Get-Content $Report -Raw -Encoding utf8 | ConvertFrom-Json).install |
    ForEach-Object { "$($_.metadata.name)==$($_.metadata.version)" }
Write-Host "pip가 설치하려는 것: $($Planned -join ', ')"
foreach ($p in $Planned) {
    $name = ($p -split "==")[0].ToLower()
    if ($Protected -contains $name) {
        throw "BLOCKED: pip가 보호 패키지 $p 를 바꾸려 합니다. 설치하지 않고 멈춥니다."
    }
}

# 2) 정한 패키지만 --no-deps로 설치한다.
$Pinned = $Planned | Where-Object { $Packages -contains (($_ -split "==")[0].ToLower()) }
& $VenvPython -m pip install --no-deps @Pinned
if ($LASTEXITCODE -ne 0) { throw "패키지 설치에 실패했습니다." }

# 3) 빠진 의존성이 없는지와 torch가 그대로인지 확인한다.
& $VenvPython -m pip check
& $VenvPython -c "import torch, transformers, peft, accelerate; print('torch', torch.__version__, 'cuda', torch.cuda.is_available()); print('transformers', transformers.__version__); print('peft', peft.__version__); print('accelerate', accelerate.__version__)"
if ($LASTEXITCODE -ne 0) { throw "import 확인에 실패했습니다." }

# 4) bitsandbytes 4비트가 이 컴퓨터(Windows, CUDA)에서 도는지 확인한다. 실패해도 LoRA(bf16) 학습은 쓸 수 있다.
& $VenvPython -c "import torch, bitsandbytes as bnb; from bitsandbytes.functional import quantize_4bit, dequantize_4bit; x = torch.randn(64, 64, device='cuda', dtype=torch.bfloat16); q, s = quantize_4bit(x, quant_type='nf4'); y = dequantize_4bit(q, s); print('bitsandbytes', bnb.__version__, 'nf4 ok, err', float((x - y).abs().mean()))"
if ($LASTEXITCODE -ne 0) {
    Write-Warning "bitsandbytes 4비트 확인에 실패했습니다. --qlora는 쓸 수 없습니다."
}

Write-Host "완료: $VenvPython"
