#!/bin/bash
# Opens each address in Safari of a simulated iPhone and prints the picture as text, for reading in the log.
set -u
xcrun simctl list runtimes | grep iOS
id=$(xcrun simctl list devices available | grep -E '^ +iPhone' | tail -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl list devices | grep "$id"
xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b | tail -1
xcrun simctl ui "$id" appearance dark
n=0
for url in "$@"; do
  n=$((n + 1))
  xcrun simctl openurl "$id" "$url" || { sleep 20; xcrun simctl openurl "$id" "$url"; }
  for wait in 6 25; do
    sleep $wait
    xcrun simctl io "$id" screenshot --type=png shot.png >/dev/null 2>&1
    sips -s format jpeg -s formatOptions 45 -Z 900 shot.png --out shot.jpg >/dev/null
    echo "@@PICTURE $n-$wait"; base64 -i shot.jpg | fold -w 200; echo "@@END"
  done
done
xcrun simctl spawn "$id" log show --last 3m --style compact --predicate 'process CONTAINS "WebContent" AND (messageType == error OR eventMessage CONTAINS[c] "exception" OR eventMessage CONTAINS[c] "terminat")' 2>/dev/null | tail -25 | cut -c1-260
