# FL Studio desktop technical and screenshot evidence

Official Image-Line manual and screenshots retrieved December 9, 2026. The manual is live and screenshot build numbers are not pinned. Link to official originals in public. Teach the operation in original prose, include the learner prompt beside the link, and provide an accessible textual alternative.

| Surface | Official manual | Authentic screenshot | Learner prompt |
|---|---|---|---|
| Channel Rack | [Channel Rack and Step Sequencer](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/channelrack.htm) | [Rack with labelled controls](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/channelrack_main.png) | Compare channel rows with the selected pattern. Find the channel’s Mixer destination, then identify the pattern selector. |
| Piano roll | [Piano roll](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/pianoroll.htm) | [Piano roll overview](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/pianoroll_general.png) | Trace pitch vertically and onset/duration horizontally. Compare an upper note’s velocity with its duration. |
| Playlist | [Playlist documentation](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist.htm) | [Playlist overview](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/playlist_main.png) | Locate the bar ruler, clip lanes and mute tool. Determine which edit changes a clip occurrence and which edits its shared source. |
| Mixer | [Mixer functions](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/mixer.htm) | [Mixer overview](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/mixer_main.png) | Find a channel’s destination insert and trace its output toward the Master. Compare fader, effect slots and meter roles. |
| 3x Osc | [3x Osc](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/3x%20Osc.htm) | [3x Osc plugin](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_plug/3xOsc.png) | Find Oscillator 1’s shape and how the other two oscillators feed the mix. Match octave tuning before comparing waveforms. |
| Parametric EQ 2 | [Parametric EQ 2](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Parametric%20EQ%202.htm) | [Parametric EQ 2 plugin](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_plug/plugin_fx_FruityParametricEQ2.png) | Identify the frequency-profile display, band tokens and output gain. Describe which action changes frequency balance and which changes overall level. |

## Teach these distinctions

- **Channel, pattern, clip, insert.** A channel can generate audio, the selected pattern holds note/event instructions across channels, a Playlist clip positions material in time, and a Mixer insert processes the resulting audio. Moving a clip to a different ordinary Playlist row leaves routing intact. Instrument or Audio Track linking is an explicit exception.
- **Pitch, onset, duration, velocity.** Four independent edits. Ask learners to change only one and predict what stays constant. In FL’s usual labeling, MIDI 60 is C5. Use MIDI numbers alongside octave labels in exports or material intended to transfer across DAWs.
- **Timing vs. tone.** Shortening a note event may change where release starts, but an envelope or effect can keep sounding after note-off. In the [Image-Line channel envelope manual](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/chansettings_ins.htm), Sustain is a level and Release controls the tail. Sampler-style envelope availability varies by instrument.
- **Sine sub diagnostic.** In 3x Osc, choose sine on oscillator 1 and set the other two Mix Levels to zero. Check coarse tuning and test a held low note. Compare note length, envelope sustain, release and the mixer signal with changes one at a time. Playback equipment may render the fundamental weakly even when the insert carries signal.
- **EQ diagnosis.** Start with an identified problem and test one band. A bell attenuates a shaped region; a low-pass also removes upper material and is a poor substitute for targeting isolated midrange buildup. Adjust output gain to compare fairly and verify context with the original groove and vocal.
- **Arrangement versions.** Clone a Playlist arrangement for clip edits. Versions inside one FL project share the Channel Rack and Mixer. Save a separate project before altering shared routing, effects or instrument state. Clip mute can isolate one occurrence while leaving other clips that reference the same pattern intact.

## Suggested integrated exercises

1. Route a note pattern to Insert 4, place its clip in two Playlist positions, and then move one clip to a different ordinary track. Predict destination, verify the meter, and explain why the destination is unchanged.
2. Compare two versions of the same three-note motif. For the second version, move the last onset one beat later without changing pitch, duration, velocity or sound source. Use the timeline cursor to verify the edit before comparing by ear.
3. Preserve a dry lead note and change a delay return so a vocal enters cleanly. Compare equal-level renders with the rest of the mix unchanged.
4. Route a bright synth and bass to independent inserts. Compare a modest local bell cut and a low-pass at similar overall loudness. Explain which keeps upper character while reducing the target buildup, then check both in context.

Screenshot links were verified through the corresponding official manual figures. Private PNGs are identified in the inventory below. Video playback and timestamps were outside this evidence pass.

## Browser, Sampler and Automation

| Surface | Official manual and screenshot | Do this |
|---|---|---|
| Browser | [Manual](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/browser.htm) · [Official screenshot](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/browser.png) | Press Alt/Option+F8 if hidden. Drag an approved sample folder from your operating system to the Browser or add it under File Settings. Browse and preview a sample, then compare drag destinations. Preview defaults to five seconds in the documented version, with full playback available through Browser options or the Preview Player. |
| Sampler | [Sampler manual](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/chansettings_sampler.htm) · [Official screenshot](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/chansettings_sampler.png) · [Root key settings](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/chansettings_misc.htm) | Drop a sample on the Channel Rack for note-triggered playback or the Playlist for an Audio Clip. Set the Sample Channel root by right-clicking the correct note on the preview keyboard. Root is the key that plays original pitch at default tuning; raising it means a fixed played note sounds lower. Enable the Volume envelope for release behavior and define loop points if the material must continue during a sustained note. |
| Automation | [Manual](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist_automationclip.htm) · [Official screenshot](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/img_shot/playlist_automation.png) | Select a Playlist time range, then right-click an automatable native control and choose Create automation clip. Right-click the curve to add a point. Move a point by dragging, use the segment’s tension handle to change shape, or right-click the point to type a normalized value from 0 to 1. For compatible VST/AU controls try Tools → Last tweaked → Create automation clip, with Browser → Current project → Generator/Effects parameters as an alternative. |

Browser exercise: place the same approved one-shot from the Browser in the Channel Rack and Playlist. Compare playing it one semitone higher as a Sampler note with moving the Audio Clip later in the Playlist. Observe which operation changes pitch and which changes onset. For reproducibility, verify that collaborators have all external samples/plugins. Image-Line’s zipped projects include samples used by FL Audio Clips and Channel Samplers but do not package VST/AU plug-ins or their dependent sample libraries.

Sampler exercise: use an original or approved pitched sample. Verify pitch first, configure the root, then compare one short and one long MIDI note with the Volume envelope enabled. If the long note ends early, check the finite source and loop region before blaming the MIDI note’s duration. Longer release lets the tail extend after note-off; it cannot restore an exhausted sample.

Automation exercise: preselect bars 5–9. Make a rise in a filter cutoff during bars 5–8 plus a deliberate reset at bar 9. Watch the target from before bar 5 through bar 10 and verify it again from song start. Removing only the Playlist instance can leave the automation channel in the project. If a knob resets unexpectedly, check initialized controls in the Browser before editing unrelated automation.

## Parametric EQ 2 control and order map

[Official Parametric EQ 2 manual](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Parametric%20EQ%202.htm) documents seven independently configurable bands. A band number identifies a control, not a fixed frequency region or immutable role. Right-click its numbered token to inspect **Type**, **Order** and **Key**. Key moves that band’s frequency to the chosen note’s fundamental. The upper shape selector changes filter type and the dots beneath select slope. FREQ sets the band’s center or cutoff and BW sets bandwidth. For gain-enabled filters, move the relevant level fader or drag the token vertically. Horizontal movement changes frequency. Use the mouse wheel over the token to alter bandwidth, Ctrl+click for fine adjustment and Alt+click to reset the band. Filter gain controls are unavailable for low-pass, high-pass, band-pass and notch.

| Manufacturer Order label | Documented slope magnitude |
|---|---|
| 2 | 12 dB/octave |
| Gentle 4 or Steep 4 | 24 dB/octave |
| Gentle 6 or Steep 6 | 36 dB/octave |
| Gentle 8 or Steep 8 | 48 dB/octave |

The Gentle and Steep settings of the same order differ around cutoff despite their matching long-run slope. The manual reports about −3 dB at the cutoff for Steep, with Gentle progressing from −6 dB at order 4 to −12 dB at order 8. Treat the displayed curve and audible result near cutoff as part of the decision. A slope number does not say the cutoff attenuation is the same in all modes.

Exercise: set a high-pass band at a chosen cutoff and alternate Gentle 4 with Steep 4. Predict why curves can differ close to cutoff while both are nominally 24 dB/octave. Then switch the band to peaking and use width and gain for a localized reduction. Match perceived level as closely as practical and compare bass retention with the full mix playing at a fixed monitoring level.

## Private evidence inventory

The adjacent `fl-studio-screenshots/` directory contains nine byte-for-byte PNG downloads from the direct official screenshot links above, identified by topic. The PNGs are for private research review. Credit Image-Line and use official links for the public academy. No redistribution grant or installed-release match was verified. SHA-256 records are in that directory.
