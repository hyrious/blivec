# Changelog

## 0.4.14

- Show video danmaku in mpv by default. Use `--terminal` to show comments in the terminal or `--no-danmaku` to turn them off.
- Cache video comments and ASS subtitles for seven days.
- Prefer mpv for `bl play` and `bl d`, falling back to ffplay when mpv is unavailable. Use `--mpv` or `--ffplay` to require a specific player.
- Include TypeScript declarations in the npm package.

## 0.4.13

- Print helpful message when spawn player failed.

## 0.4.12

- Fix danmu info again.

## 0.4.11

- Fix danmu info.

## 0.4.10

- Fix room info again.

## 0.4.9

- Fix: danmu was missing again.
- Improve fast fail check.

## 0.4.8

- Fix: danmu was missing because one API adds UA check.

## 0.4.7

- Fix: `DANMU_MSG` being changed to `DANMU_MSG:*`.

## 0.4.6

- Feat: feed `-d` to DD mode.

## 0.4.5

- Fix: should work when no config file exists.

## 0.4.4

- Feat: play normal videos by searching keywords.

## 0.4.3

- Fix: missing `bubble=0` in sending message.

## 0.4.2

- Feat: play normal videos.

## 0.4.1

- Fix: use cookie to get token.

## 0.4.0

- Requires more cookie now.

## [Logs before 0.4.0](https://github.com/hyrious/blivec/blob/v0.3.21/CHANGELOG.md)
