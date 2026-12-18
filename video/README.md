# Story film

The animated parts of the TRAZEAI video. The street, people, LED board and road signs come from the website's own 3D code in `web/src`.

```
npm install
npm run voice    # optional: needs kokoro-js, set KOKORO to a folder that has it
npm run sound    # optional: makes the music and effects
npm run render   # writes renders/full.mp4
```

- `src/junction.ts`: the four-road junction, the cameras and the parts
- `src/gpu.ts`: draws it
- `src/film.ts`: every scene and the sums shown on screen

0:00 to 1:09.3 is part one and the rest is part two. `timing.json` slows the scene changes. The screen recording goes between them.
`CH=<chrome> node shot.mjs out.jpg "8,20,34"` makes quick pictures of those seconds.
The voice is Kokoro (af_heart), an AI voice. The hardware scenes are an animation of the planned setup.
