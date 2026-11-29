# How a cloned voice gets checked: spec

GOAL:    the viewer can say, in order, what happens to one line of cloned speech
         (voice, clean, cut, hear, judge, retake) and why each cut is made by the
         waveform and not by the transcript.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps, MP4.
TIME:    set by the narration (about 150 s); every scene starts on its line.
         Narration = the Studio loop's own chosen takes (Dia, Brian's sample),
         nothing edited by hand.

LOOK:    the medium is an analog tape-editing bench in daylight.
         - bench: matte warm grey #D8D4CC with 2% grain; panels slightly lighter #E6E2DA,
           1 px rules #B9B3A8. No gradients on the bench.
         - tape: the waveform is magnetic tape, a 3D ribbon of extruded bars, oxide brown
           #2B2420 with a satin finish (roughness 0.55); speech bars that survive are teal
           #0E8C7F (the app's waveform colour).
         - cut marks: grease-pencil orange #F2551D, ONLY on what is cut (silence, pauses,
           tail, stray sound) and on the one number that changes per shot.
         - ink: #17181A for everything read; secondary #5C5A55.
         - display: Archivo Black 96 px, tracking -1%; body Inter 700/400 at 34 px;
           numbers and timings JetBrains Mono 700 at 30-40 px.
         - light (3D): warm key upper left (2.2), cool rim behind (#BFD6FF, 1.2), soft
           ambient 0.35, contact shadow 0.35 under the tape. No bloom.
         - shadows (2D panels): 0 8px 24px rgba(30,25,20,0.14).
OBJECTS: tape ribbon (bars on a strip, splice marks, a razor blade that cuts), word
         stickers (paper labels with a pin line to their onset), a loop of five stations
         drawn as a bench rail, a board of index cards for the pronunciation lab, real
         app screenshots shown flat (never tilted).
MOTION:  enter: power3.out 18 frames; move: power2.inOut 24 frames; exit: power2.in
         12 frames; camera: sine.inOut 60-90 frames. Staggers 3-4 frames.
         One hero move per shot; text never moves while it is read.
SHOTS:   open (tape prints), speed (bars race), seeds (rack of 12 tapes),
         loop (rail grows station by station), splice (hero: blade cuts, tape closes),
         words (meant vs heard, aligned), lab (index-card board), notes (planner list,
         rejects struck), hnfm (two benches meet), app (screenshots), close (numbers).
CAPTIONS: one line at the bottom, words lit at their ASR start times (the same timings
         the pipeline keeps through its cuts), Inter 700 34 px, ink on a bench panel.
BANNED:  dark void ground, glow/bloom/neon, purple-blue gradients, glass cards, cream
         paper with serif, numbered 01/02 labels, everything centred, fade-up-everything,
         three cards in a row, KPI grids, logo in a corner, tilted UI screenshots.
QA:      a frame mid-splice shows the orange regions over the tape with seconds labelled;
         the seeds rack shows two long tapes; every number on screen matches lab/results.
