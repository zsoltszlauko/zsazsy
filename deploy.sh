#!/bin/bash
# Build the website and publish it to GitHub Pages (docs/).
set -e
cp -r src assets App.js package.json /tmp/zsx/
cd /tmp/zsx && rm -rf /tmp/zsx-web && npx expo export --platform web --output-dir /tmp/zsx-web > /tmp/exp.log 2>&1 || { tail -20 /tmp/exp.log; exit 1; }
cd /home/claude/zsazsy && rm -rf docs && mkdir docs && cp -r /tmp/zsx-web/. docs/ && cp web-static/* docs/
python3 -I - <<'PY'
p='docs/index.html'; s=open(p).read()
tags='<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Zsazsy"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'
if 'manifest.webmanifest' not in s: s=s.replace('</head>', tags+'</head>',1)
s=s.replace('<link rel="icon" href="/favicon.ico"/>','<link rel="icon" type="image/png" sizes="48x48" href="/zsazsy-icon-48.png?v=3"/><link rel="shortcut icon" href="/favicon.ico?v=3"/>')
open(p,'w').write(s)
PY
touch docs/.nojekyll && cp docs/index.html docs/404.html && echo zsazsy.com > docs/CNAME
git add -A && git commit -qm "${1:-Update}" && git push -q 2>&1 | grep -v agent-proxy | head -2 || true
git log --oneline -1
