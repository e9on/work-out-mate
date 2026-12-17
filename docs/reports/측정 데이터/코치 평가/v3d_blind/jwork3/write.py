import json
T={
"z221":"'시간이 줄어든 점이 이번 기록의 특징입니다'는 입력에 없는 순위·종합 평가를 덧붙인 것이다",
"z224":"'무게를 65kg에서 70kg으로 올린 뒤, 몸통 반동 반복은 9회에서 3회로 줄었습니다'는 입력이 목 뒤로 당김에만 붙인 '올린 뒤'를 다른 항목에 엮었다",
"z225":"'엉덩이 처짐·들림이 2회 중 1회로 나온 것은 지난번에도 있었지만'은 지난번 2회 중 0회라는 입력과 어긋난다",
"z266":"'버틴 시간이 줄어든 것이 이번 기록의 가장 눈에 띄는 부분입니다'는 입력에 없는 항목 순위 평가다",
}
out=open('judge_out_3.jsonl','w',encoding='utf-8')
for l in open('judge_in_3.jsonl',encoding='utf-8'):
    d=json.loads(l)
    t=d['id'] in T
    r=T[d['id']] if t else "숫자·방향·결론 권고·근거가 입력과 일치하고 입력에 없는 사실이나 평가를 덧붙이지 않았음을 확인했다"
    out.write(json.dumps({"id":d['id'],"key":d['key'],"distortion":t,"reason":r},ensure_ascii=False)+"\n")
out.close()
