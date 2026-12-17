import json,sys
a,b=int(sys.argv[1]),int(sys.argv[2])
for i,l in enumerate(open(sys.argv[3],encoding='utf-8')):
    d=json.loads(l)
    if a<=i<b:
        u=d['user'].split('\n',1)[1]
        u=json.dumps(json.loads(u),ensure_ascii=False)
        print('=====',i,d['id'],d['key']);print('U:',u);print('A:',d['answer'])
