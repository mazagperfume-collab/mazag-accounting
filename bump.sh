#!/bin/sh
# استخدمه مع كل نشر: ./bump.sh 1.9.4
set -e
V="$1"
[ -n "$V" ] || { echo "usage: ./bump.sh 1.2.3"; exit 1; }
sed -i "s/var APP_VERSION = '[0-9.]*'/var APP_VERSION = '$V'/" js/core.js
sed -i "s/var CACHE = 'mazag-acc-[0-9.]*'/var CACHE = 'mazag-acc-$V'/" sw.js
sed -i "s/?v=[0-9.]*/?v=$V/g" sw.js index.html
grep -n "APP_VERSION = " js/core.js
grep -n "CACHE = " sw.js
grep -c "?v=$V" index.html
