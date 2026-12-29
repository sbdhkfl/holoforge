import sys, ast, json

files = json.loads(sys.stdin.read())
out = []
for i, f in enumerate(files):
    try:
        with open(f, 'rb') as fh:
            src = fh.read()
        if b'\x00' in src:
            out.append({'i': i, 'line': None, 'msg': 'source contains null bytes'})
            continue
        ast.parse(src, filename=f)
    except SyntaxError as e:
        out.append({'i': i, 'line': e.lineno, 'msg': (e.msg or '')[:160]})
    except Exception as e:
        out.append({'i': i, 'line': None, 'msg': (type(e).__name__ + ': ' + str(e))[:160]})
print(json.dumps(out))
