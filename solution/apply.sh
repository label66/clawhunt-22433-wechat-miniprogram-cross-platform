#!/bin/bash
set -e
cd "$(dirname "$0")/.."
cp -r solution/packages/* workspace/packages/
echo "reference solution applied"
