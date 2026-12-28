# Video production guide (fframes)

Read this before creating any video. Also load the `animate` skill, and follow the official
fframes skill rules (plan first, one concept per video, no slop, review frames before
claiming anything looks right).

## Build recipe (verified on this machine)

```bash
export PATH="$HOME/.cargo/bin:$PATH"
cd videos
cargo fframes new <slug> --backend cpu --format landscape --fps 30 --title "<Title>" --yes
cd <slug>
```

The prebuilt ffmpeg expects x264 build 163 but this system has 165, so EVERY cargo build
needs the shim (source at `videos/shim/x264_shim.c`, compiled to `videos/shim/libx264shim.so`):

```bash
RUSTFLAGS="-C link-arg=$(realpath ../shim/libx264shim.so) -C link-arg=-Wl,--allow-shlib-undefined" cargo build --release
```

Then review and render (no cargo needed, use the built binary):

```bash
./target/release/<slug> inspect                 # must report "no problems found"
./target/release/<slug> strip -n 8 --width 400  # contact sheet; LOOK at strip.png
./target/release/<slug> frame 20s               # full-size PNG for detail
./target/release/<slug> render -o <slug>.mp4
ffprobe -v error -show_entries stream=codec_type,width,height,nb_frames,duration <slug>.mp4
```

Copy the final MP4 to `../rendered/<slug>.mp4`.

After adding or editing a video, run `python3 scripts/sync_video_chapters.py`: it updates
the lesson's `video`, `videoCaption` and `chapters` frontmatter and writes the WebVTT
caption sidecar `videos/rendered/<slug>.vtt` from the same caption table (the player
embeds it as a `<track kind="captions">`).

## Hard-won API notes

- `frame.seconds()` returns **f32**, not f64. Use f32 for all time math.
- `Duration::Seconds(45.0)` takes f32.
- Inside `svgr!`, `{expr}` interpolates Rust values, but a plain Rust `String` containing SVG
  markup is inserted as **escaped text**, not elements. Never build SVG with `format!`.
  Build real nodes instead:
  ```rust
  let items: Vec<_> = specs.iter().map(|s| {
      fframes::svgr!(<g opacity={opacity}>
          <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={16.0} fill={PANEL} />
          <text x={s.x + 36.0} y={s.y + 60.0} font-family={FONT} font-size={44.0} fill={INK}>{s.title}</text>
      </g>)
  }).collect();
  ```
  then `{items}` inside the parent `svgr!`. The `Vec<_>` + `.collect()` is required;
  a bare iterator does not compile.
- Zero-width/zero-height rects are skipped and reported by `inspect`. Clamp animated widths:
  `width={(120.0 * progress).max(0.5)}`.
- Only `media/DMSans-Medium.ttf` exists: use `font-family="DM Sans"`, `font-weight=500`.
- `Transform::translate(x, y)` from `fframes::Transform` for group motion.
- Timelines: `frame.animate(&fframes::timeline!(at 0.2 => 0.9, animate 0.0_f32 => 1.0, Easing::EaseOut))`
  and springs `Easing::Spring { mass: 1.0, stiffness: 160.0, damping: 22.0 }`.

## Design language (match the site)

- Background `#fbfaf7`, ink `#17191b`, muted `#757b84`, accent `#d94f0b`,
  accent soft `#fdf0e7`, panel `#ffffff`, border `#d2cdc1`. Success `#0f766e`.
- 1920x1080, 30fps, 40–60 seconds, one concept, captions along the bottom (150px band).
- Title top-left at (150, 150), 64px, with a small accent underline.
- Generous margins (150px), big labels (44–52px), secondary text 26–30px.
- Animate data moving: dots travelling along edges, partitions filling, rows being grouped.
- No gradients, no decorative effects, no stock placeholders.

## Reference implementation

`videos/spark-architecture/src/lib.rs` is complete, reviewed and rendered. Copy its structure
(caption table, BoxSpec, timelines, svgr! composition) for new videos.
