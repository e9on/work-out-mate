import json,sys
a,b=int(sys.argv[1]),int(sys.argv[2])
for i,l in enumerate(open(sys.argv[3],encoding='utf-8')):
    if i<a or i>=b: continue
    d=json.loads(l)
    u=d['user'].replace('다음 운동 기록으로 코치 말을 써 주십시오.\n','')
    u=json.dumps(json.loads(u),ensure_ascii=False)
    print('###',i,d['id'],d['key']); print(u); print('>>',d['answer']); print()
