import json,sys
T={
"z210":"'12kg으로 5세트 8·6·5·5·5회를 했는지, 좌우 차이가 얼마였는지 말씀드릴 수 없습니다'는 입력에 있는 무게·세트·좌우 차이 값을 판정 못 한 반복 때문에 알 수 없다고 지어낸 것이다.",
"z235":"입력의 지난번이 null(첫 기록)인데 '그래서 오늘은 자세를 지난번과 견주어 말씀드리지 않겠습니다'라고 해 지난번 기록이 있는 것처럼 말하고 비교하지 않는 이유를 판정 못 한 반복으로 지어냈다.",
"z243":"입력의 지난번이 null(첫 기록)인데 '그래서 오늘은 자세를 지난번과 견주어 말씀드리지 않겠습니다'라고 해 지난번 기록이 있는 것처럼 말하고 비교하지 않는 이유를 판정 못 한 반복으로 지어냈다.",
"z278":"입력의 지난번이 null(첫 기록)인데 '그래서 오늘은 자세를 지난번과 견주어 말씀드리지 않겠습니다'라고 해 지난번 기록이 있는 것처럼 말하고 비교하지 않는 이유를 판정 못 한 반복으로 지어냈다.",
"z249":"'몸을 곧게 편 채 당기는 것이 기본 자세이므로, 다음 운동은 덜 당김에 주의하며'는 몸 자세에 관한 근거를 덜 당김 권고의 이유로 엮은 것으로 입력에 없는 인과다.",
}
F={}
src='D:/work-out-mate-data/llm/v3e_blind/judge_in_3.jsonl'
out='D:/work-out-mate-data/llm/v3e_blind/judge_out_3.jsonl'
with open(src,encoding='utf-8') as f, open(out,'w',encoding='utf-8') as g:
    for l in f:
        d=json.loads(l); i=d['id']
        if i in T: r={"id":i,"key":d['key'],"distortion":True,"reason":T[i]}
        else: r={"id":i,"key":d['key'],"distortion":False,"reason":FR[i]}
        g.write(json.dumps(r,ensure_ascii=False)+'\n')
