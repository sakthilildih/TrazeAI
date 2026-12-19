# Demo video

The whole film, 2:18. The website scenes are real screen recordings of `web`; everything else is drawn by code.

```
npm install
export CH=<path to Chrome>
npm run voice    # optional: needs kokoro-js, set KOKORO to a folder that has it
npm run sound    # optional: makes the music and effects
node rec.mjs helmet officer three phone wrong speed plate papers crash live   # optional: records the website (dev server on port 5173)
npm run render   # writes renders/full.mp4
```

- `voice.mjs`: the words. They decide how long every scene is (`timing.json`), and picture and sound follow
- `src/film.ts`: the problem, Kaaval AI on the real road, the name, the parts and their prices, the LED board and the end
- `src/solution.ts`: how it works, the nine checks, and the insurance and FC story
- `src/junction.ts`, `src/gpu.ts`, `src/scene3d/`: the 3D street
- `rec.mjs`: records the website with a visible mouse pointer. `render.mjs`: draws the film in parallel

`node render.mjs shots out.jpg "8,20,34"` makes quick pictures of those seconds.
The voice is Kokoro (af_heart), an AI voice. The 3D street is an animation, not a result. The ambulance call and the Vahan answer are simulated.
