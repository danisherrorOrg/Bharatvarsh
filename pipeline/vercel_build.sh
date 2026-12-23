#!/bin/sh
# What Vercel runs on a push (vercel.json): the data check, then the package. GitHub runs the tests on the same push.
set -eu
for v in python3.14 python3.13 python3.12 python3.11 python3; do
  if command -v "$v" >/dev/null 2>&1; then py=$v; break; fi
done
"$py" --version
"$py" -m pipeline check
"$py" -c "from pipeline.package import cmd_package; cmd_package()"
# Settings of the deploy by hand; they are no part of the site.
rm -f dist/bharatvarsh/vercel.json dist/bharatvarsh/.vercelignore
