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

{{chart:speed}}

<details><summary>The numbers</summary>

{{table:speed}}

</details>

Magpie makes speech about six times faster than real time. Dia makes it slower than real time: 10.2 seconds for 7.4 seconds of speech, a real-time factor of 1.38. Without a voice to clone, Dia was worse still (a median of 23 seconds) because it ran on: one of those takes was 27.6 seconds long for a six second sentence.

So the choice is not about quality alone. Magpie is the right voice for a radio station that says hundreds of lines a day. Dia is the right voice when it has to be you.

## Every take is a roll of the dice

The same line, the same voice and the same settings, voiced twelve times with twelve random seeds:

{{chart:seeds}}

Ten takes landed between 6.5 and 8.4 seconds. Two ran to 20.3 seconds: a few seconds of good speech, then long silences, breaths and a second or two of made-up syllables after the last word. The judge scored those two at 9.0 and 7.0 *after* the cuts below had removed the junk, which is the point: a take is not usable or unusable, it is usable once it has been cut.

<details><summary>Every take, cut by cut</summary>

{{table:seeds}}

</details>

## The loop

Every take goes through the same five steps, and the piece is voiced again (up to three takes) until one scores 8.5 or more:

{{chart:stages}}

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

{{table:pronounce}}

"Kubernetes" and "Nemotron" work as written. "kubectl" does not: the ear heard "Kubec Dul" and "cubectle". "cube control" worked on one seed of two. "Qwen" was heard as "Quinn" whatever the spelling, and the recogniser's `prompt` field (a hint with the names to expect) made no difference: the streaming model ignores it. For names like that, the ear is the weak link, not the voice.

{{numbers}}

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

{{article}}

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
