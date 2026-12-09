//! Watermarks & late data: a 10-minute watermark gates which late events still update state.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct WatermarksLateDataMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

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

const DURATION: f32 = 48.0;

pub struct WatermarksLateDataVideo<'a> {
    pub media: &'a WatermarksLateDataMedia,
    pub title: String,
}

impl<'a> WatermarksLateDataVideo<'a> {
    pub fn new(media: &'a WatermarksLateDataMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for WatermarksLateDataVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("WatermarksLateDataVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Structured Streaming groups events into time windows."),
        (5.0, "Each event lands in the window for its event time."),
        (10.5, "max_event_time advances as newer events arrive."),
        (16.5, "watermark = max event time minus 10 minutes: 10:02 to 10:08."),
        (21.5, "A late event at 10:09 is still at or after the watermark."),
        (25.0, "It crosses the gate and updates the 10:05-10:10 window."),
        (28.5, "An event at 10:01 is behind the watermark."),
        (32.0, "It is dropped, and the old window's state is evicted."),
        (37.5, "Only windows the watermark has not passed keep state."),
        (42.5, "Late, but not too late: that is the watermark's promise."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

fn phase(t: f32, start: f32, end: f32) -> f32 {
    ((t - start) / (end - start)).clamp(0.0, 1.0)
}

fn smooth(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// Event-time axis: 10:00 at x=180, 78px per minute, 10:20 at x=1740.
fn mx(minutes: f32) -> f32 {
    180.0 + minutes * 78.0
}

struct Ev {
    label: &'static str,
    minutes: f32,
    window: usize,
    arrive: f32,
    too_late: bool,
}

/// arrive = when the dot starts travelling along the stream track.
const EVENTS: [Ev; 7] = [
    Ev { label: "10:02", minutes: 2.0, window: 0, arrive: 5.0, too_late: false },
    Ev { label: "10:07", minutes: 7.0, window: 1, arrive: 7.4, too_late: false },
    Ev { label: "10:12", minutes: 12.0, window: 2, arrive: 9.4, too_late: false },
    Ev { label: "10:16", minutes: 16.0, window: 2, arrive: 12.5, too_late: false },
    Ev { label: "10:18", minutes: 18.0, window: 2, arrive: 14.6, too_late: false },
    Ev { label: "10:09", minutes: 9.0, window: 1, arrive: 22.0, too_late: false },
    Ev { label: "10:01", minutes: 1.0, window: 0, arrive: 28.0, too_late: true },
];

const TRACK_Y: f32 = 400.0;
const BUCKET_Y: f32 = 540.0;
const BUCKET_H: f32 = 190.0;

impl Video for WatermarksLateDataVideo<'_> {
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
        let scene_in = frame.animate(&fframes::timeline!(at 0.4 => 1.6, animate 0.0_f32 => 1.0, spring));
        let fade_out = 1.0_f32;

        // max_event_time: 10:12 once the 10:12 event lands, then 10:16, then 10:18.
        let max_min = 10.0
            + 2.0 * smooth(phase(t, 9.4, 11.0))
            + 4.0 * smooth(phase(t, 12.5, 14.1))
            + 2.0 * smooth(phase(t, 14.6, 16.2));
        // watermark = max_event_time - 10 minutes.
        let wm_min = max_min - 10.0;
        let wm_x = mx(wm_min);
        let max_x = mx(max_min);
        let wm_label = format!("10:{:02}", wm_min.round() as i32);
        let max_label = format!("10:{:02}", max_min.round() as i32);

        let late_drop = smooth(phase(t, 23.6, 24.4));
        let late_flash = late_drop * (1.0 - smooth(phase(t, 25.0, 27.0)));
        let evict = smooth(phase(t, 33.0, 36.0));
        let dropped_in = smooth(phase(t, 30.5, 31.5));
        let summary_in = frame.animate(&fframes::timeline!(at 41.0 => 42.0, animate 0.0_f32 => 1.0, ease));

        // Bucket windows aligned to the event-time axis.
        let buckets: [(f32, f32, &str); 3] = [
            (180.0, 390.0, "10:00-10:05"),
            (570.0, 390.0, "10:05-10:10"),
            (960.0, 390.0, "10:10-10:15"),
        ];

        let bucket_svg: Vec<_> = buckets
            .iter()
            .enumerate()
            .map(|(i, (bx, bw, blabel))| {
                let drop_end = |e: &Ev| e.arrive + 2.2;
                let count = EVENTS
                    .iter()
                    .filter(|e| !e.too_late && e.window == i && t >= drop_end(e))
                    .count() as f32;
                let fill_w = (count * 95.0).min(bw - 48.0);
                let op = if i == 0 { 1.0 - evict } else { 1.0 };
                let dy = if i == 0 { evict * 36.0 } else { 0.0 };
                let late_extra = if i == 1 {
                    95.0 * late_drop
                } else {
                    0.0
                };
                fframes::svgr!(
                    <g opacity={op} transform={Transform::translate(0.0, dy)}>
                        <rect x={*bx} y={BUCKET_Y} width={*bw} height={BUCKET_H} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={bx + 28.0} y={BUCKET_Y + 46.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>{*blabel}</text>
                        <text x={bx + 28.0} y={BUCKET_Y + 86.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>{format!("{} event{} in state", count as i32, if count as i32 == 1 { "" } else { "s" })}</text>
                        <rect x={bx + 24.0} y={BUCKET_Y + 112.0} width={(fill_w - late_extra).max(0.5)} height={26.0} rx={13.0} fill={ACCENT} />
                        <rect x={bx + 24.0 + (fill_w - late_extra).max(0.5)} y={BUCKET_Y + 112.0} width={late_extra.max(0.5)} height={26.0} rx={13.0} fill={SUCCESS} opacity={late_drop} />
                        <text x={bx + 28.0} y={BUCKET_Y + 172.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"state bucket"</text>
                    </g>
                )
            })
            .collect();

        // Flash ring on the 10:05-10:10 bucket when the allowed late event lands.
        let flash_svg = fframes::svgr!(
            <g opacity={late_flash}>
                <rect x={570.0} y={BUCKET_Y} width={390.0} height={BUCKET_H} rx={16.0} fill="none" stroke={SUCCESS} stroke-width={5.0} />
            </g>
        );

        let evicted_svg = fframes::svgr!(
            <g opacity={evict}>
                <rect x={180.0} y={BUCKET_Y} width={390.0} height={BUCKET_H} rx={16.0} fill="none" stroke={MUTED} stroke-width={2.0} stroke-dasharray="10 8" />
                <text x={375.0} y={BUCKET_Y + 88.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"state evicted"</text>
                <text x={375.0} y={BUCKET_Y + 126.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"memory freed"</text>
            </g>
        );

        // Event dots: travel along the stream track, then drop into their window bucket.
        // The too-late event stops at the watermark gate, bounces back and dims.
        let event_svg: Vec<_> = EVENTS
            .iter()
            .map(|e| {
                let travel_end = e.arrive + 1.6;
                let p_travel = smooth(phase(t, e.arrive, travel_end));
                let p_drop = smooth(phase(t, travel_end, travel_end + 0.6));
                let target_x = if e.too_late { wm_x } else { mx(e.minutes) };
                let mut cx = lerp(210.0, target_x, p_travel);
                let mut cy = TRACK_Y;
                let mut op = smooth(phase(t, e.arrive, e.arrive + 0.5));
                if e.too_late {
                    let bounce = smooth(phase(t, travel_end, travel_end + 1.4));
                    cx = target_x - 110.0 * bounce;
                    cy = TRACK_Y + 46.0 * bounce;
                    op = op * lerp(1.0, 0.3, bounce);
                } else {
                    cy = lerp(TRACK_Y, BUCKET_Y + 70.0, p_drop);
                    op = op * lerp(1.0, 0.0, smooth(phase(t, travel_end + 0.4, travel_end + 0.8)));
                }
                let color = if e.too_late { MUTED } else if e.arrive >= 22.0 { SUCCESS } else { ACCENT };
                let label_op = if e.too_late { op } else { smooth(phase(t, e.arrive, e.arrive + 0.5)) * (1.0 - smooth(phase(t, travel_end + 0.2, travel_end + 0.6))) };
                fframes::svgr!(
                    <g>
                        <circle cx={cx} cy={cy} r={18.0} fill={color} opacity={op} />
                        <text x={cx} y={cy - 30.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK} text-anchor="middle" opacity={label_op}>{e.label}</text>
                    </g>
                )
            })
            .collect();

        let tick_svg: Vec<_> = [(0.0, "10:00"), (5.0, "10:05"), (10.0, "10:10"), (15.0, "10:15"), (20.0, "10:20")]
            .iter()
            .map(|(m, lab)| {
                let x = mx(*m);
                fframes::svgr!(
                    <g>
                        <text x={x} y={352.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">{*lab}</text>
                        <line x1={x} y1={362.0} x2={x} y2={378.0} stroke={BORDER} stroke-width={2.0} />
                    </g>
                )
            })
            .collect();

        let gate_label_x = wm_x.clamp(300.0, 1620.0);
        let expired_w = (wm_x - 180.0).max(0.5);

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        {self.title.as_str()}
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />
                    <text x={150.0} y={230.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED} opacity={title_in}>
                        "5-minute windows · watermark = max_event_time - 10 min"
                    </text>

                    <g opacity={scene_in}>
                        <rect x={180.0} y={330.0} width={expired_w} height={416.0} fill={ACCENT_SOFT} opacity={0.55} />
                        {tick_svg}
                        <line x1={180.0} y1={TRACK_Y} x2={1740.0} y2={TRACK_Y} stroke={BORDER} stroke-width={4.0} />
                        <circle cx={180.0} cy={TRACK_Y} r={7.0} fill={MUTED} />

                        {bucket_svg}
                        {flash_svg}
                        <g>
                            <polygon points={format!("{},{} {},{} {},{}", max_x, TRACK_Y + 14.0, max_x - 13.0, TRACK_Y + 38.0, max_x + 13.0, TRACK_Y + 38.0)} fill={SUCCESS} />
                            <text x={max_x} y={TRACK_Y + 76.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">{format!("max {max_label}")}</text>
                        </g>

                        <line x1={wm_x} y1={316.0} x2={wm_x} y2={756.0} stroke={ACCENT} stroke-width={5.0} />
                        <g>
                            <rect x={gate_label_x - 150.0} y={262.0} width={300.0} height={46.0} rx={23.0} fill={ACCENT} />
                            <text x={gate_label_x} y={294.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill="#ffffff" text-anchor="middle">{format!("watermark {wm_label}")}</text>
                        </g>

                        {event_svg}
                        {evicted_svg}

                        <g opacity={dropped_in}>
                            <text x={wm_x - 170.0} y={TRACK_Y + 120.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"10:01 dropped"</text>
                        </g>
                        <g opacity={late_drop * (1.0 - smooth(phase(t, 26.5, 28.0)))}>
                            <text x={mx(9.0)} y={TRACK_Y + 120.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"10:09 kept"</text>
                        </g>

                        <g opacity={summary_in}>
                            <rect x={360.0} y={800.0} width={1200.0} height={74.0} rx={37.0} fill={INK} />
                            <text x={960.0} y={848.0} font-family={FONT} font-size={33.0} font-weight={WEIGHT} fill="#ffffff" text-anchor="middle">"10:09 at or after watermark: kept · 10:01 behind it: dropped"</text>
                        </g>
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
