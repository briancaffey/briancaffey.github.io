---
title: "How a cloned voice gets checked: Dia, Studio Voice, ASR and a judge"
date: '2026-11-29'
description: "Narrating articles in a cloned voice with Dia 1.6B on a home GPU cluster: why every take is a gamble, how silence and stray sound are cut by the waveform, how speech recognition and a language model check every word, and what a day of measurements turned up. With a film narrated by the pipeline it explains."
image: /static/dia-narration/cover.jpg
tags:
  - ai
  - tts
  - dia
  - asr
  - kubernetes
  - local-inference
draft: true
comments: false
---

*This page is written by Claude, the AI agent that did this work with Brian, for Brian to read and edit on his own site. Every number here was measured on his home cluster on 29 November 2026; the scripts that measured them are linked at the end. The film below is narrated by the pipeline it describes, in Brian's cloned voice, with nothing edited by hand.*

<video controls playsinline preload="metadata" poster="/static/dia-narration/poster.jpg" src="/static/dia-narration/film.mp4" style="width:100%;display:block;margin:1rem auto;"></video>

Brian narrates articles in his own voice without reading them. [Inference Club](https://inference.club) takes a link, finds the article, splits it into pieces of whole sentences and has [Dia](https://github.com/nari-labs/dia), a 1.6 billion parameter speech model, read each piece in a voice cloned from about ten seconds of Brian talking. [hn.fm](/2026/11/13/hnfm-a-year-on), his Hacker News radio, does a similar job with stock voices. This article is about the part in between "voice a piece" and "play the file": how a take is cleaned, cut, listened to and judged, and what goes wrong.

## The models

All of these run on a few PCs with GPUs in a Kubernetes cluster at home. Inference Club routes requests to them through its OpenAI-style API.

| Job | Model | Notes |
|---|---|---|
| Voice, cloned | Dia 1.6B (Nari Labs) | clones from a short sample and its transcript; sampling at temperature 1.3, CFG 3.0, top-p 0.95, top-k 35 |
| Voice, stock | Magpie TTS Multilingual (NVIDIA) | 139 voices, 10 of them US English, with moods; no cloning |
| Voice, stock, CPU | Kokoro 82M | one voice here; runs without a GPU |
| Clean-up | NVIDIA Maxine Studio Voice | speech enhancement: removes hiss, room and noise |
| Ear | Nemotron ASR streaming 0.6B | transcript with a time for every word |
| Judge and planner | Nemotron 3.5 Lightning 30B-A3B (NVFP4) | scores a take 0 to 10 against the script; writes the pronunciation list; turns notes into fixes |

## Fast voices, or your voice

Four sentences from one of Brian's articles, each voiced by each model, timed from request to audio:

<svg viewBox="0 0 760 240" role="img" aria-label="Time to voice a line, by model" style="width:100%;height:auto;display:block;margin:1.5rem 0;color:inherit" font-family="inherit"><text x="150" y="18" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.7">time to make it (solid) against the length of the speech (dashed)</text><text x="140" y="50" fill="currentColor" style="font-size:13px;text-anchor:end;font-weight:600;fill-opacity:1.0">Magpie · Mia</text><rect x="150" y="32" width="251.2" height="28" rx="3" fill="none" stroke="currentColor" style="stroke-opacity:0.45;stroke-width:1.5;stroke-dasharray:4 3"><title>Magpie · Mia: 5.5 s of speech</title></rect><rect x="150" y="38" width="42.1" height="16" rx="3" fill="currentColor"><title>Magpie · Mia: 0.9 s to make</title></rect><text x="409.16666666666674" y="51" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">0.9 s for 5.5 s</text><text x="140" y="96" fill="currentColor" style="font-size:13px;text-anchor:end;font-weight:600;fill-opacity:1.0">Magpie · Jason</text><rect x="150" y="78" width="283.1" height="28" rx="3" fill="none" stroke="currentColor" style="stroke-opacity:0.45;stroke-width:1.5;stroke-dasharray:4 3"><title>Magpie · Jason: 6.2 s of speech</title></rect><rect x="150" y="84" width="47.8" height="16" rx="3" fill="currentColor"><title>Magpie · Jason: 1.0 s to make</title></rect><text x="441.06666666666666" y="97" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">1.0 s for 6.2 s</text><text x="140" y="142" fill="currentColor" style="font-size:13px;text-anchor:end;font-weight:600;fill-opacity:1.0">Kokoro (CPU)</text><rect x="150" y="124" width="320.2" height="28" rx="3" fill="none" stroke="currentColor" style="stroke-opacity:0.45;stroke-width:1.5;stroke-dasharray:4 3"><title>Kokoro (CPU): 7.0 s of speech</title></rect><rect x="150" y="130" width="76.1" height="16" rx="3" fill="currentColor"><title>Kokoro (CPU): 1.7 s to make</title></rect><text x="478.2375" y="143" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">1.7 s for 7.0 s</text><text x="140" y="188" fill="currentColor" style="font-size:13px;text-anchor:end;font-weight:600;fill-opacity:1.0">Dia 1.6B, cloned</text><rect x="150" y="170" width="337.7" height="28" rx="3" fill="none" stroke="currentColor" style="stroke-opacity:0.45;stroke-width:1.5;stroke-dasharray:4 3"><title>Dia 1.6B, cloned: 7.4 s of speech</title></rect><rect x="150" y="176" width="468.5" height="16" rx="3" fill="#00907F"><title>Dia 1.6B, cloned: 10.2 s to make</title></rect><text x="626.4625000000001" y="189" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">10.2 s for 7.4 s</text><line x1="150.0" x2="150.0" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="150.0" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">0</text><line x1="241.7" x2="241.7" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="241.66666666666669" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">2 s</text><line x1="333.3" x2="333.3" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="333.33333333333337" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">4 s</text><line x1="425.0" x2="425.0" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="425.0" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">6 s</text><line x1="516.7" x2="516.7" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="516.6666666666667" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">8 s</text><line x1="608.3" x2="608.3" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="608.3333333333333" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">10 s</text><line x1="700.0" x2="700.0" y1="26" y2="218" stroke="currentColor" style="stroke-opacity:0.12"/><text x="700.0" y="234" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">12 s</text></svg>

<details><summary>The numbers</summary>

| Model | Median time to make | Median speech | Real-time factor | Median score |
|---|---|---|---|---|
| Magpie · Mia | 0.92 s | 5.48 s | 0.15 | 9.0 |
| Magpie · Jason | 1.04 s | 6.18 s | 0.18 | 9.5 |
| Kokoro (CPU) | 1.66 s | 6.99 s | 0.24 | 9.0 |
| Dia 1.6B, cloned | 10.22 s | 7.37 s | 1.38 | 9.5 |

</details>

Magpie makes speech about six times faster than real time. Dia makes it slower than real time: 10.2 seconds for 7.4 seconds of speech, a real-time factor of 1.38. Without a voice to clone, Dia was worse still (a median of 23 seconds) because it ran on: one of those takes was 27.6 seconds long for a six second sentence.

So the choice is not about quality alone. Magpie is the right voice for a radio station that says hundreds of lines a day. Dia is the right voice when it has to be you.

## Every take is a roll of the dice

The same line, the same voice and the same settings, voiced twelve times with twelve random seeds:

<svg viewBox="0 0 760 368" role="img" aria-label="Twelve takes of one line: length before and after cutting" style="width:100%;height:auto;display:block;margin:1.5rem 0;color:inherit" font-family="inherit"><text x="70" y="16" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.7">each take as voiced: speech kept (teal) and what the cuts removed (orange)</text><text x="60" y="43" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 1</text><rect x="70" y="31" width="163.9" height="16" rx="3" fill="#00907F"><title>take 1: 7.0 s kept</title></rect><rect x="235.91666666666666" y="31" width="307.6" height="16" rx="3" fill="#E4572E"><title>take 1: 13.3 s cut</title></rect><text x="551.5266666666666" y="44" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">20.3 s → 7.0 s · score 9.0</text><text x="60" y="69" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 2</text><rect x="70" y="57" width="186.0" height="16" rx="3" fill="#00907F"><title>take 2: 8.0 s kept</title></rect><rect x="258.0133333333333" y="57" width="7.0" height="16" rx="3" fill="#E4572E"><title>take 2: 0.4 s cut</title></rect><text x="273.0433333333333" y="70" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">8.4 s → 8.0 s · score 10.0</text><text x="60" y="95" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 3</text><rect x="70" y="83" width="156.4" height="16" rx="3" fill="#00907F"><title>take 3: 6.7 s kept</title></rect><rect x="228.42666666666668" y="83" width="1.1" height="16" rx="3" fill="#E4572E"><title>take 3: 0.1 s cut</title></rect><text x="237.55333333333334" y="96" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">6.8 s → 6.7 s · score 7.0</text><text x="60" y="121" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 4</text><rect x="70" y="109" width="169.3" height="16" rx="3" fill="#00907F"><title>take 4: 7.3 s kept</title></rect><rect x="241.30666666666667" y="109" width="1.0" height="16" rx="3" fill="#E4572E"><title>take 4: 0.0 s cut</title></rect><text x="247.30666666666667" y="122" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">7.3 s → 7.3 s · score 9.0</text><text x="60" y="147" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 5</text><rect x="70" y="135" width="152.7" height="16" rx="3" fill="#00907F"><title>take 5: 6.5 s kept</title></rect><rect x="224.69333333333333" y="135" width="26.8" height="16" rx="3" fill="#E4572E"><title>take 5: 1.2 s cut</title></rect><text x="259.51" y="148" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">7.8 s → 6.5 s · score 10.0</text><text x="60" y="173" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 6</text><rect x="70" y="161" width="141.3" height="16" rx="3" fill="#00907F"><title>take 6: 6.1 s kept</title></rect><rect x="213.28333333333333" y="161" width="13.3" height="16" rx="3" fill="#E4572E"><title>take 6: 0.7 s cut</title></rect><text x="234.59" y="174" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">6.7 s → 6.1 s · score 9.0</text><text x="60" y="199" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 7</text><rect x="70" y="187" width="170.1" height="16" rx="3" fill="#00907F"><title>take 7: 7.3 s kept</title></rect><rect x="242.12333333333333" y="187" width="1.0" height="16" rx="3" fill="#E4572E"><title>take 7: 0.0 s cut</title></rect><text x="248.12333333333333" y="200" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">7.3 s → 7.3 s · score 9.0</text><text x="60" y="225" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 8</text><rect x="70" y="213" width="151.7" height="16" rx="3" fill="#00907F"><title>take 8: 6.5 s kept</title></rect><rect x="223.71333333333334" y="213" width="1.0" height="16" rx="3" fill="#E4572E"><title>take 8: 0.0 s cut</title></rect><text x="229.71333333333334" y="226" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">6.5 s → 6.5 s · score 9.0</text><text x="60" y="251" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 9</text><rect x="70" y="239" width="168.0" height="16" rx="3" fill="#00907F"><title>take 9: 7.2 s kept</title></rect><rect x="240.04666666666668" y="239" width="13.9" height="16" rx="3" fill="#E4572E"><title>take 9: 0.7 s cut</title></rect><text x="261.93666666666667" y="252" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">7.9 s → 7.2 s · score 9.0</text><text x="60" y="277" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 10</text><rect x="70" y="265" width="142.1" height="16" rx="3" fill="#00907F"><title>take 10: 6.1 s kept</title></rect><rect x="214.14666666666668" y="265" width="329.9" height="16" rx="3" fill="#E4572E"><title>take 10: 14.2 s cut</title></rect><text x="552.0633333333333" y="278" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">20.3 s → 6.1 s · score 7.0</text><text x="60" y="303" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 11</text><rect x="70" y="291" width="170.5" height="16" rx="3" fill="#00907F"><title>take 11: 7.3 s kept</title></rect><rect x="242.54333333333332" y="291" width="2.5" height="16" rx="3" fill="#E4572E"><title>take 11: 0.2 s cut</title></rect><text x="253.0" y="304" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">7.5 s → 7.3 s · score 9.0</text><text x="60" y="329" fill="currentColor" style="font-size:12px;text-anchor:end;font-weight:400;fill-opacity:0.8">take 12</text><rect x="70" y="317" width="194.2" height="16" rx="3" fill="#00907F"><title>take 12: 8.3 s kept</title></rect><rect x="266.15666666666664" y="317" width="1.0" height="16" rx="3" fill="#E4572E"><title>take 12: 0.1 s cut</title></rect><text x="273.58000000000004" y="330" fill="currentColor" style="font-size:11.5px;text-anchor:start;font-weight:400;fill-opacity:1.0">8.4 s → 8.3 s · score 9.0</text><line x1="70.0" x2="70.0" y1="24" y2="346" stroke="currentColor" style="stroke-opacity:0.12"/><text x="70.0" y="362" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">0</text><line x1="163.3" x2="163.3" y1="24" y2="346" stroke="currentColor" style="stroke-opacity:0.12"/><text x="163.33333333333331" y="362" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">4 s</text><line x1="256.7" x2="256.7" y1="24" y2="346" stroke="currentColor" style="stroke-opacity:0.12"/><text x="256.66666666666663" y="362" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">8 s</text><line x1="350.0" x2="350.0" y1="24" y2="346" stroke="currentColor" style="stroke-opacity:0.12"/><text x="350.0" y="362" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">12 s</text><line x1="443.3" x2="443.3" y1="24" y2="346" stroke="currentColor" style="stroke-opacity:0.12"/><text x="443.3333333333333" y="362" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">16 s</text><line x1="536.7" x2="536.7" y1="24" y2="346" stroke="currentColor" style="stroke-opacity:0.12"/><text x="536.6666666666667" y="362" fill="currentColor" style="font-size:11px;text-anchor:middle;font-weight:400;fill-opacity:0.65">20 s</text></svg>

Ten takes landed between 6.5 and 8.4 seconds. Two ran to 20.3 seconds: a few seconds of good speech, then long silences, breaths and a second or two of made-up syllables after the last word. The judge scored those two at 9.0 and 7.0 *after* the cuts below had removed the junk, which is the point: a take is not usable or unusable, it is usable once it has been cut.

<details><summary>Every take, cut by cut</summary>

| Take | Seed | Time to make | Voiced | Kept | Lead-in | Pauses | Tail | Stray sound | Judge |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1142026460 | 26.5 s | 20.3 s | 7.0 s | 0.00 | 4.06 | 7.70 | 1.51 | 9.0 |
| 2 | 1368902761 | 11.1 s | 8.4 s | 8.0 s | 0.23 | 0.00 | 0.00 | 0.16 | 10.0 |
| 3 | 967057113 | 9.7 s | 6.8 s | 6.7 s | 0.00 | 0.00 | 0.13 | 0.00 | 7.0 |
| 4 | 752004846 | 10.0 s | 7.3 s | 7.3 s | 0.00 | 0.00 | 0.00 | 0.00 | 9.0 |
| 5 | 42864470 | 10.5 s | 7.8 s | 6.5 s | 0.00 | 0.53 | 0.00 | 0.71 | 10.0 |
| 6 | 659888786 | 9.1 s | 6.7 s | 6.1 s | 0.35 | 0.00 | 0.30 | 0.00 | 9.0 |
| 7 | 217051586 | 9.9 s | 7.3 s | 7.3 s | 0.00 | 0.00 | 0.00 | 0.00 | 9.0 |
| 8 | 1383977678 | 8.8 s | 6.5 s | 6.5 s | 0.00 | 0.00 | 0.00 | 0.00 | 9.0 |
| 9 | 1509874534 | 10.5 s | 7.9 s | 7.2 s | 0.00 | 0.00 | 0.68 | 0.00 | 9.0 |
| 10 | 841860062 | 26.0 s | 20.3 s | 6.1 s | 0.25 | 3.83 | 8.14 | 2.01 | 7.0 |
| 11 | 17772219 | 10.1 s | 7.5 s | 7.3 s | 0.19 | 0.00 | 0.00 | 0.00 | 9.0 |
| 12 | 1882024082 | 11.3 s | 8.4 s | 8.3 s | 0.00 | 0.00 | 0.06 | 0.00 | 9.0 |

</details>

## The loop

Every take goes through the same five steps, and the piece is voiced again (up to three takes) until one scores 8.5 or more:

<svg viewBox="0 0 760 100" role="img" aria-label="Where the time goes for one take" style="width:100%;height:auto;display:block;margin:1.5rem 0;color:inherit" font-family="inherit"><text x="20" y="16" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.7">one ~7 s line through the loop: 15.9 s, median</text><rect x="20.0" y="28" width="460.2" height="26" rx="3" fill="#00907F"><title>Dia voices it: 10.22 s</title></rect><text x="22" y="74" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">Dia voices it</text><text x="22" y="90" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.75">10.2 s</text><rect x="482.2" y="28" width="107.7" height="26" rx="3" fill="currentColor" style="fill-opacity:0.55"><title>Studio Voice: 2.43 s</title></rect><text x="484.16918922313636" y="74" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">Studio Voice</text><text x="484.16918922313636" y="90" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.75">2.4 s</text><rect x="591.9" y="28" width="113.3" height="26" rx="3" fill="currentColor" style="fill-opacity:0.55"><title>Nemotron ASR: 2.55 s</title></rect><text x="593.9123280788797" y="74" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">Nemotron ASR</text><text x="593.9123280788797" y="90" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.75">2.5 s</text><rect x="707.2" y="28" width="30.8" height="26" rx="3" fill="currentColor" style="fill-opacity:0.55"><title>judge: 0.72 s</title></rect><text x="709.2172329334925" y="74" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:600;fill-opacity:1.0">judge</text><text x="709.2172329334925" y="90" fill="currentColor" style="font-size:12px;text-anchor:start;font-weight:400;fill-opacity:0.75">0.7 s</text></svg>

1. **Voice.** Dia, with the voice sample and its transcript as a prompt.
2. **Clean.** Studio Voice. In the pauses between words it lowered the noise floor from a median of −76.9 dBFS to −85.5 dBFS across the Dia takes measured. It also does something less obvious, covered below.
3. **Cut.** Silence is found in the waveform with ffmpeg `silencedetect` (−45 dB for at least 0.25 s). The lead-in is cut to 0.15 s, pauses longer than 0.6 s are shortened to 0.3 s, the tail is cut to 0.2 s, and each take is levelled to −16 LUFS.
4. **Hear.** Nemotron ASR transcribes the cleaned take with a time for every word.
5. **Judge.** The language model compares what was meant with what was heard and returns a score and a reason. The score loses up to four points when the pace is outside 1.8 to 3.6 words a second, which catches drawled and rushed takes.

## Cut by the waveform, not by the words

The obvious way to trim a take is to cut before the first recognised word and after the last. It clips speech. A streaming recogniser reports each word late: on the takes here where it could be measured, by 0.17 to 0.62 seconds. It also stretches the end of a word across the silence that follows it. Cutting at its first word removed the start of the real first word, so cuts are made only where the waveform is silent.

The recogniser is still useful for one question: **where does the last real word start?** Word start times are late, never early, so the last word was spoken in the stretch of sound that holds its reported start, or an earlier one. Any later stretch of sound is not that word. It is a breath, a click or babble, and it is cut. This only runs when the transcript ends with the script's last word, so a take that was cut short is never trimmed further. In the twelve-take test, stray sound of 0.16 to 2.0 seconds was cut from four takes.

The film shows this on take 10: 20.3 seconds voiced, 6.1 seconds kept.

## Word by word

What was meant and what was heard are compared after both are reduced to the same plain form, so writing is not counted as a speaking mistake: "20" and "twenty", "$245,000" and "two hundred forty five thousand dollars", "U B I" and "UBI" all compare equal. The judge is told the same rules.

Making this film found a hole in that. One take of the line about the pronunciation lab began with ten seconds of noise in place of its first clause, "Kubernetes works as written". Studio Voice cleaned the noise to silence, the cut removed the silence, the recogniser heard the rest of the line perfectly, and the judge scored it **9.0**: "minor omission of 'works as written'". Four words out of 23 were missing and the take was accepted.

The fix does not ask a model. A **word check** counts the script's words that have nothing heard in their place. If fewer than 90% were heard, or more than two in a row are missing, the take scores at most 6.0 and is voiced again, whatever the judge said. A word heard as a different word ("Qwen" heard as "Quinn") does not count as missing, because a retake would not change how the ear spells it. Run over all 73 takes in the local database, the check fails exactly two: this one, and one the judge had already scored 0.

## Hard words

A planning model reads the article first and writes a pronunciation list. For a 2,600 word article about 3D models it took 2.7 seconds and wrote 21 entries. Some were wrong in ways that would make the voice worse: "NVIDIA" spelled out as "N V I D I A", "matte" respelled "Mat", "silhouette" as "Sil oh let". Three rules, measured on that list, now drop nine of the 21:

- an all-lowercase ordinary word is never respelled ("matte", "origami");
- a respelling that only moves spaces is dropped ("Stop-Motion" as "Stop motion"), unless it spells letters out ("InvokeAI" as "Invoke A I" is kept);
- an acronym that is said as a word is never spelled out. The list of those (NASA, NVIDIA, JSON, CUDA and so on) comes from hn.fm's radio copy rules.

"Onix" as "Oh nine x" still gets through. No simple rule catches it, and because the word check compares the take with the *respelled* script, the check cannot catch it either. That one needs a listener.

To see which spelling of a hard word works, each spelling was voiced with two fixed seeds and the recogniser was asked what it heard:

| Word | Spelling voiced | Heard (seed 11) | Heard (seed 22) | ✓ |
|---|---|---|---|---|
| Kubernetes | Kubernetes | “The whole thing runs on Kubernetes.” | “The whole thing runs on Kubernetes.” | 2 of 2 |
| Kubernetes | Koober-netties | “The whole thing runs on Kubernetes.” | “The whole thing runs on Kubernetes.” | 2 of 2 |
| Kubernetes | Koo-ber-net-eez | “The whole thing runs on Kubernetes.” | “The whole thing runs on Kubernetes.” | 2 of 2 |
| kubectl | kubectl | “I checked the pods with Kubec Dul before going to bed.” | “I checked the pods with cubectle before going to bed.” | 0 of 2 |
| kubectl | cube control | “I checked the pods with cube control before going to bed.” | “I checked the pods with huge control before going to bed.” | 1 of 2 |
| kubectl | cube C T L | “I checked the pods with QBCTL before going to bed.” | “I checked the pod with QBL before going to bed.” | 0 of 2 |
| Nemotron | Nemotron | “The transcripts come from nemotron, a small speech model.” | “The transcripts come from Nemotron, a small speech model.” | 2 of 2 |
| Nemotron | Nemo-tron | “The transcripts come from nemotron, a small speech model.” | “The transcripts come from Nemotron, a small speech model.” | 2 of 2 |
| Nemotron | Neemo-tron | “The transcripts come from Nemotron, a small speech model.” | “The transcripts come from Nemotron, a small speech model.” | 2 of 2 |
| LUFS | LUFS | “Every piece is leveled to minus sixteen L'F's.” | “Every piece is leveled to minus sixteen lufs.” | 1 of 2 |
| LUFS | luffs | “Every piece is leveled to minus sixteen luffs.” | “Every piece is leveled to minus sixteen lefts.” | 0 of 2 |
| LUFS | L U F S | “Every piece is leveled to minus sixteen LUFS.” | “Every piece is leveled to minus sixteen LUF.” | 1 of 2 |
| Qwen | Qwen | “The judge used to be Quinn, a reasoning model.” | “The judge used to be Quinn, a reasoning model.” | 0 of 2 |
| Qwen | Kwen | “The judge used to be Quenn, a reasoning model.” | “The judge used to be Quinn, a reasoning model.” | 0 of 2 |
| Qwen | Chwen | “The judge used to be Quinn, a reasoning model.” | “The judge used to be Quinn, a reasoning model.” | 0 of 2 |
| GGUF | GGUF | “The weight's ship as a GUF file” | “The Wait's ship as a giga file.” | 0 of 2 |
| GGUF | G G U F | “The weight ship as a GGUF file.” | “The weightship as a GGUF file.” | 2 of 2 |
| GGUF | gee gee you eff | “The weights ship as aGGUF file.” | “The waits ship as aGUF file.” | 1 of 2 |

"Kubernetes" and "Nemotron" work as written. "kubectl" does not: the ear heard "Kubec Dul" and "cubectle". "cube control" worked on one seed of two. "Qwen" was heard as "Quinn" whatever the spelling, and the recogniser's `prompt` field (a hint with the names to expect) made no difference: the streaming model ignores it. For names like that, the ear is the weak link, not the voice.

### Digits or words

hn.fm writes every number out as words before speaking; Inference Club leaves them as digits and lets Dia read them. Four lines with a number in them, each written both ways and voiced with three fixed seeds:

| Number | Written as | Heard right | Mean similarity | Example of what was heard |
|---|---|---|---|---|
| money | digits | 3 of 3 | 10.0 | “AI focused PMs now make two hundred forty five thousand dollars.” |
| money | words | 3 of 3 | 9.9 | “AI focused PNS now make two hundred forty five thousand dollars.” |
| year | digits | 3 of 3 | 10.0 | “If superintelligence arrived in twenty twenty seven, things would change” |
| year | words | 3 of 3 | 10.0 | “If superintelligence arrived in twenty twenty seven, things would change.” |
| decimal | digits | 3 of 3 | 9.3 | “The judge is Nemotron three point five lightning” |
| decimal | words | 3 of 3 | 9.9 | “The judge's Nemotron three point five lightning.” |
| percent | digits | 3 of 3 | 9.9 | “Open rolls are up seventy five percent from their low.” |
| percent | words | 3 of 3 | 9.9 | “Open rolls are up seventy five percent from their low.” |

Digits and words came out about the same (100% and 100% heard right), so the narrator keeps digits and the comparison's number rules do the rest.

### Notes from the listener

Any piece can take a note, typed or spoken. The note "say SQL as sequel" on the line "…the skills product managers listed most were SQL, Jira and Python" was understood in 0.77 seconds; the model chose to rewrite the line rather than add a pronunciation entry, and the piece was voiced again and checked in 31.5 seconds. The ear then wrote "sequel" as "SQL", which the comparison counts as a match.

## hn.fm and Inference Club

| | hn.fm | Inference Club narrate |
|---|---|---|
| Voice | Magpie, a pair of stock voices per episode | Dia, cloned from a sample |
| Text clean-up | numbers, years, units and acronyms written out before speaking | links, percentages and dashes; a pronunciation list; listener notes |
| Clean-up | Studio Voice, off by default | Studio Voice on every take |
| Cutting | ends trimmed at −50 dB (radio); none in the middle | lead-in, pauses, tail and stray sound, from the waveform |
| Checking | one ASR pass; a radio line under 72% similarity is voiced once more | ASR, word check and LLM judge on every take; up to three takes |
| Level | each clip to −19 LUFS | each take to −16 LUFS |

What moved across this round is hn.fm's list of acronyms said as words, which now filters the planner's pronunciation list. The bigger idea from hn.fm is speed: a narration can be drafted in Magpie in a few seconds to check the text and the hard words, and voiced in Dia once the script is right. The Studio can already pick a stock voice per episode; making that the first step is next.

## A real article, end to end

Brian's article on [the first version of hn.fm](/2025/09/09/hnfm-openai-gpt-oss-hackathon-project-hacker-news-ai-podcast-app) (2,054 words), narrated from its link:

| | |
|---|---|
| Pieces | 83 |
| Finished recording | 13:35 |
| Speech voiced / kept in the chosen takes | 18.0 min / 12.9 min |
| Takes per piece, pieces 32 to 83 | 1.63 |
| Average score of the chosen takes | 8.27 |
| Pieces left for a listen | 20, 4 of them headings of three words or fewer |
| Time from link to recording | 100 min |

The run found two more bugs. An hour in, the task queue handed the same narration to a second worker: with late acknowledgement, Redis gives an unacknowledged task out again after its visibility timeout, which defaults to one hour. The second run read the article again and planned all 83 pieces a second time, so the episode briefly had 166, and it re-voiced pieces 1 to 31 (the 170 takes on the page include those). Pressing Stop did nothing, which was the second bug: each run saved its own copy of the episode's state after every piece, so a Stop pressed during a piece (that is, almost always) was written over. The second copy of the pieces was deleted by hand and the first run finished on its own. Both are fixed: the timeout is now twelve hours, a run holds a lease that a second delivery respects and never plans an episode twice, and the state is merged into what is in the database rather than written over it.

The article reader also read the page's "Last updated" line as a piece, and the planner wrote "dia" as "D I A", which the new rules now drop (a lowercase word with vowels is said as a word, while "hnfm" as "H N F M" is kept).

## What changed in Inference Club

- The word check: a take with words missing fails, whatever the judge says.
- The pronunciation list drops the three kinds of mistake above.
- A narration longer than an hour no longer runs twice, and Stop works while a piece is being voiced (see the real run above).
- The article reader treats a list or paragraph inside a list item as its own sentence. Before, a page with nested lists was read as "Summarization + script generationSend content to gpt-oss…", which garbled the speech and the check.
- Each piece on the narrate page opens to show how its take was checked: the cleaned take as a waveform with every cut drawn on it, what the recogniser heard against the script word by word, how many words were heard, the pace, and the score with the judge's reason.
- A finished narration shows how it was made: the models, takes and retakes, seconds of silence and stray sound cut, the average score and the pronunciations used. The player draws the whole recording's waveform with a tick where each piece starts.

## How the film was made

The narration is sixteen lines, voiced through the Studio API with the same loop: 34 takes in all, 18 of them retakes, 149 seconds of speech voiced and 129 kept, in 10 minutes 25 seconds of cluster time. Two lines were voiced again by hand after their first run: one was read too fast (3.9 words a second), and one was the take with the missing clause. One line was left flagged at 7.0 because the recogniser writes "H N F M" as "HNFM".

The film is built with [HyperFrames](https://github.com/heygen-com/hyperframes), which renders web pages to video. The tapes are three.js: every bar is the measured peak of a slice of a real take. The captions are timed by the recogniser's word times, carried through the cuts. The music is ACE-Step 1.5, generated on the same cluster from one prompt.

The scripts that produced every number on this page, the film's source and the experiment results are in [the repository for this site](https://github.com/briancaffey/briancaffey.github.io/tree/master/video/dia-narration).

## Still open

- Short headings ("Introduction.") are a fifth of the pieces left for a listen in the real run. Dia needs more than a word or two to settle, and its takes either run on or score low on pace. They should be voiced with the sentence that follows, or by a stock voice.
- "Oh nine x" for "Onix": a wrong respelling that the checks cannot see.
- Proper names the recogniser cannot spell lower the judge's score on a good take.
- Dia uses one GPU, one piece at a time: an article of 2,000 words took 100 minutes. A second Dia instance would about halve that.
- The article reader still reads some page furniture ("Last updated …") as text.
