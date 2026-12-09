//! Incremental processing: only rows past the watermark flow through.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct IncrementalProcessingMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;
const UNIT: f32 = HEIGHT as f32 / 1080.0;

const FONT: &str = "DM Sans";
const WEIGHT: u16 = 500;
const BG: &str = "#fbfaf7";
const INK: &str = "#17191b";
const MUTED: &str = "#757b84";
const ACCENT: &str = "#d94f0b";
const ACCENT_SOFT: &str = "#fdf0e7";
const PANEL: &str = "#ffffff";
const BORDER: &str = "#d2cdc1";
const SUCCESS: &str = "#0f766e";
const SUCCESS_SOFT: &str = "#e6f2f0";

const DURATION: f32 = 48.0;

pub struct IncrementalProcessingVideo<'a> {
    pub media: &'a IncrementalProcessingMedia,
    pub title: String,
}

impl<'a> IncrementalProcessingVideo<'a> {
    pub fn new(media: &'a IncrementalProcessingMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for IncrementalProcessingVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("IncrementalProcessingVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A source table keeps growing every minute."),
        (5.0, "The watermark remembers what was already processed."),
        (10.0, "Only rows newer than the watermark flow through."),
        (19.0, "New rows are appended to the existing output."),
        (25.0, "The watermark advances as the output is written."),
        (31.0, "Everything before it is skipped next time."),
        (38.5, "Incremental: process only what changed."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct EventRow {
    ts: &'static str,
    pass: bool,
    delay: f32,
    slot: usize,
}

const EVENTS: [EventRow; 8] = [
    EventRow { ts: "09:57", pass: false, delay: 0.00, slot: 0 },
    EventRow { ts: "09:58", pass: false, delay: 0.05, slot: 0 },
    EventRow { ts: "09:59", pass: false, delay: 0.10, slot: 0 },
    EventRow { ts: "10:01", pass: true, delay: 0.15, slot: 4 },
    EventRow { ts: "10:02", pass: true, delay: 0.20, slot: 5 },
    EventRow { ts: "10:03", pass: true, delay: 0.25, slot: 6 },
    EventRow { ts: "10:04", pass: true, delay: 0.00, slot: 7 },
    EventRow { ts: "10:05", pass: true, delay: 0.10, slot: 8 },
];

const SOURCE: (f32, f32, f32, f32) = (150.0, 280.0, 460.0, 520.0);
const OUTPUT: (f32, f32, f32, f32) = (1050.0, 280.0, 720.0, 520.0);
const GATE_X: f32 = 820.0;

fn src_row_y(i: usize) -> f32 {
    396.0 + i as f32 * 48.0
}

fn out_row_y(slot: usize) -> f32 {
    372.0 + slot as f32 * 44.0
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

impl Video for IncrementalProcessingVideo<'_> {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::WHITE;

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(DURATION)
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::none()
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let spring = Easing::Spring { mass: 1.0, stiffness: 160.0, damping: 22.0 };
        let ease = Easing::EaseOut;

        let title_in = frame.animate(&fframes::timeline!(at 0.1 => 0.9, animate 0.0_f32 => 1.0, ease));
        let content_out = frame.animate(&fframes::timeline!(at 37.5 => 38.3, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let fade_out = frame.animate(&fframes::timeline!(at 47.0 => 47.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let panels_in = frame.animate(&fframes::timeline!(at 1.0, animate 0.0_f32 => 1.0, spring));
        let gate_in = frame.animate(&fframes::timeline!(at 6.0 => 6.8, animate 0.0_f32 => 1.0, ease));
        let existing_in = frame.animate(&fframes::timeline!(at 5.0 => 6.0, animate 0.0_f32 => 1.0, ease));

        let travel1 = frame.animate(&fframes::timeline!(at 9.5 => 18.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let travel2 = frame.animate(&fframes::timeline!(at 23.0 => 30.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let watermark = frame.animate(&fframes::timeline!(at 18.5 => 21.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let summary_in = frame.animate(&fframes::timeline!(at 38.5, animate 0.0_f32 => 1.0, spring));

        let marker_y = 536.0 + (680.0 - 536.0) * watermark;
        let watermark_text = if t > 20.5 { "10:03" } else { "10:00" };

        // One traveling chip per event row.
        let chips: Vec<(usize, f32, f32, f32, f32, bool)> = EVENTS
            .iter()
            .enumerate()
            .map(|(i, row)| {
                let travel = if i < 6 { travel1 } else { travel2 };
                let p = ((travel - row.delay) / 0.7).clamp(0.0, 1.0);
                let src_y = src_row_y(i) + 20.0;
                let dst_y = out_row_y(row.slot) + 19.0;
                let (x, y) = if row.pass {
                    if p < 0.45 {
                        (lerp(590.0, GATE_X, p / 0.45), src_y)
                    } else {
                        let q = (p - 0.45) / 0.55;
                        (lerp(GATE_X, 1120.0, q), lerp(src_y, dst_y, q))
                    }
                } else {
                    (lerp(590.0, 770.0, p), src_y)
                };
                let opacity = if row.pass {
                    1.0 - ((p - 0.94) / 0.06).clamp(0.0, 1.0)
                } else {
                    1.0 - ((p - 0.55) / 0.45).clamp(0.0, 1.0)
                };
                (i, x, y, p, opacity, row.pass)
            })
            .collect();

        let source_rows: Vec<_> = EVENTS.iter().enumerate().map(|(i, row)| {
            let opacity = frame.animate(&fframes::timeline!(at 3.5 + i as f32 * 0.25, animate 0.0_f32 => 1.0, spring));
            let y = src_row_y(i);
            let done = if row.pass { chips[i].3 } else { 0.0 };
            fframes::svgr!(
                <g opacity={opacity * content_out}>
                    <rect x={180.0} y={y} width={400.0} height={40.0} rx={10.0} fill={PANEL} stroke={BORDER} stroke-width={1.5} />
                    <rect x={180.0} y={y} width={6.0} height={40.0} rx={3.0} fill={if row.pass { ACCENT } else { BORDER }} />
                    <text x={204.0} y={y + 27.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={INK}>{row.ts}</text>
                    <text x={310.0} y={y + 27.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"event"</text>
                    <circle cx={556.0} cy={y + 20.0} r={8.0} fill={SUCCESS} opacity={(done - 0.9).max(0.0) * 10.0} />
                </g>
            )
        }).collect();

        let existing_rows: Vec<_> = (0..4usize).map(|i| {
            let y = out_row_y(i);
            let ts = ["09:52", "09:53", "09:54", "09:55"][i];
            fframes::svgr!(
                <g opacity={existing_in * content_out}>
                    <rect x={1090.0} y={y} width={640.0} height={38.0} rx={9.0} fill={PANEL} stroke={BORDER} stroke-width={1.5} />
                    <text x={1114.0} y={y + 26.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>{ts}</text>
                    <text x={1706.0} y={y + 26.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"loaded"</text>
                </g>
            )
        }).collect();

        let new_rows: Vec<_> = chips.iter().map(|(i, _x, _y, p, _op, pass)| {
            let row = &EVENTS[*i];
            let y = out_row_y(row.slot);
            let opacity = if *pass { ((p - 0.9) / 0.1).clamp(0.0, 1.0) } else { 0.0 };
            fframes::svgr!(
                <g opacity={opacity * content_out}>
                    <rect x={1090.0} y={y} width={640.0} height={38.0} rx={9.0} fill={SUCCESS_SOFT} stroke={SUCCESS} stroke-width={1.5} />
                    <text x={1114.0} y={y + 26.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={SUCCESS}>{row.ts}</text>
                    <text x={1706.0} y={y + 26.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="end">"appended"</text>
                </g>
            )
        }).collect();

        let chip_svg: Vec<_> = chips.iter().map(|(_i, x, y, _p, opacity, pass)| {
            let color = if *pass { ACCENT } else { MUTED };
            fframes::svgr!(
                <g opacity={opacity * content_out}>
                    <rect x={*x - 38.0} y={*y - 14.0} width={76.0} height={28.0} rx={8.0} fill={color} />
                </g>
            )
        }).collect();

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Incremental processing"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    <g opacity={panels_in * content_out}>
                        <rect x={SOURCE.0} y={SOURCE.1} width={SOURCE.2} height={SOURCE.3} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={190.0} y={336.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Source events"</text>
                        <text x={190.0} y={370.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>"new rows keep arriving"</text>

                        <rect x={OUTPUT.0} y={OUTPUT.1} width={OUTPUT.2} height={OUTPUT.3} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={1090.0} y={336.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Output table"</text>
                        <text x={1090.0} y={370.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>"written as Parquet"</text>
                    </g>

                    {source_rows}

                    <g opacity={gate_in * content_out}>
                        <line x1={GATE_X} y1={396.0} x2={GATE_X} y2={812.0} stroke={ACCENT} stroke-width={2.5} stroke-dasharray="10 10" />
                        <text x={GATE_X} y={330.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"watermark"</text>
                        <text x={GATE_X} y={372.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">{watermark_text}</text>
                        <line x1={170.0} y1={marker_y} x2={610.0} y2={marker_y} stroke={ACCENT} stroke-width={3.0} />
                        <circle cx={610.0} cy={marker_y} r={7.0} fill={ACCENT} />
                    </g>

                    {existing_rows}
                    {new_rows}
                    {chip_svg}

                    <g opacity={summary_in}>
                        <text x={960.0} y={470.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Only new rows move forward."</text>
                        <text x={960.0} y={540.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"The watermark marks what is already loaded."</text>
                    </g>
                </g>

                <g>
                    <rect x={0.0} y={HEIGHT as f32 - 150.0} width={WIDTH} height={150.0} fill={BG} opacity={0.94} />
                    <text x={WIDTH as f32 / 2.0} y={HEIGHT as f32 - 62.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">
                        {caption}
                    </text>
                </g>
            </svg>
        )
    }
}
