//! Data skew: one hot key, one straggling task, and how salting fixes it.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct DataSkewMedia, "media");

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

const DURATION: f32 = 48.0;

pub struct DataSkewVideo<'a> {
    pub media: &'a DataSkewMedia,
    pub title: String,
}

impl<'a> DataSkewVideo<'a> {
    pub fn new(media: &'a DataSkewMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for DataSkewVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DataSkewVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A groupBy sends each key to one task."),
        (4.5, "One key holds most of the rows: that is skew."),
        (10.5, "Three tasks get small keys and finish fast."),
        (16.0, "The task with user_42 becomes the straggler."),
        (24.5, "Salting adds a random suffix to the hot key."),
        (30.5, "Now its rows are split across all four tasks."),
        (36.5, "Every task finishes at about the same time."),
        (42.0, "Skew: one partition does all the work. Salt it."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct KeySpec {
    name: &'static str,
    rows: usize,
}

const KEYS: [KeySpec; 5] = [
    KeySpec { name: "user_42", rows: 900 },
    KeySpec { name: "user_7", rows: 96 },
    KeySpec { name: "user_13", rows: 84 },
    KeySpec { name: "user_21", rows: 63 },
    KeySpec { name: "user_5", rows: 51 },
];

const KEY_PANEL: (f32, f32, f32, f32) = (150.0, 280.0, 700.0, 480.0);
const TASK_PANEL: (f32, f32, f32, f32) = (900.0, 280.0, 870.0, 480.0);

fn task_y(i: usize) -> f32 {
    400.0 + i as f32 * 90.0
}

impl Video for DataSkewVideo<'_> {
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
        let fade_out = frame.animate(&fframes::timeline!(at 47.0 => 47.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Phase A: the hot key and the straggler.
        let a_in = frame.animate(&fframes::timeline!(at 1.2 => 2.0, animate 0.0_f32 => 1.0, ease));
        let a_out = frame.animate(&fframes::timeline!(at 24.6 => 25.4, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let a_op = a_in * a_out;
        let bars = frame.animate(&fframes::timeline!(at 4.5 => 8.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let run_a = frame.animate(&fframes::timeline!(at 13.0 => 18.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let hot_a = frame.animate(&fframes::timeline!(at 13.0 => 26.0, animate 0.0_f32 => 0.34, Easing::EaseInOut));

        // Phase B: salting and the balanced re-run.
        let b_in = frame.animate(&fframes::timeline!(at 26.4 => 27.2, animate 0.0_f32 => 1.0, ease));
        let b_out = frame.animate(&fframes::timeline!(at 40.4 => 41.2, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let b_op = b_in * b_out;
        let split = frame.animate(&fframes::timeline!(at 27.6 => 30.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let run_b = frame.animate(&fframes::timeline!(at 30.5 => 38.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        let summary_in = frame.animate(&fframes::timeline!(at 41.6, animate 0.0_f32 => 1.0, spring));

        // Key distribution bars.
        let key_rows: Vec<_> = KEYS.iter().enumerate().map(|(i, key)| {
            let y = 400.0 + i as f32 * 72.0;
            let full = key.rows as f32 / 900.0 * 240.0;
            let fill = (full * bars).max(0.5);
            let hot = i == 0;
            let color = if hot { ACCENT } else { SUCCESS };
            fframes::svgr!(
                <g opacity={a_op}>
                    <text x={KEY_PANEL.0 + 40.0} y={y} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{key.name}</text>
                    <rect x={KEY_PANEL.0 + 230.0} y={y - 20.0} width={240.0} height={22.0} rx={11.0} fill={BORDER} opacity={0.45} />
                    <rect x={KEY_PANEL.0 + 230.0} y={y - 20.0} width={fill} height={22.0} rx={11.0} fill={color} />
                    <text x={KEY_PANEL.0 + 670.0} y={y} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={color} text-anchor="end">{format!("{} rows", key.rows)}</text>
                </g>
            )
        }).collect();

        // Task progress lanes, phase A.
        let tasks: Vec<usize> = (0..4).collect();
        let task_a: Vec<_> = tasks.iter().map(|i| {
            let i = *i;
            let y = task_y(i);
            let hot = i == 3;
            let fill = if hot { hot_a } else { ((run_a - i as f32 * 0.06) / 0.82).clamp(0.0, 1.0) };
            let color = if hot { ACCENT } else { SUCCESS };
            let pulse = (t * 4.0).sin() * 0.5 + 0.5;
            let still = if hot && run_a > 0.5 { pulse } else { 0.0 };
            fframes::svgr!(
                <g opacity={a_op}>
                    <text x={TASK_PANEL.0 + 40.0} y={y} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{format!("Task {}", i + 1)}</text>
                    <circle cx={TASK_PANEL.0 + 210.0} cy={y - 9.0} r={7.0} fill={ACCENT} opacity={still} />
                    <rect x={TASK_PANEL.0 + 240.0} y={y - 20.0} width={520.0} height={22.0} rx={11.0} fill={BORDER} opacity={0.45} />
                    <rect x={TASK_PANEL.0 + 240.0} y={y - 20.0} width={(520.0 * fill).max(0.5)} height={22.0} rx={11.0} fill={color} />
                    <text x={TASK_PANEL.0 + 830.0} y={y} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={color} text-anchor="end">{format!("{:.0}%", fill * 100.0)}</text>
                </g>
            )
        }).collect();

        let status_a = if t > 18.0 { "3 done · 1 straggler" } else { "running" };
        let status_b = if t > 38.0 { "4 done · balanced" } else { "running" };

        // Salted key chips, phase B.
        let salt_rows: Vec<_> = tasks.iter().map(|i| {
            let i = *i;
            let y = 400.0 + i as f32 * 72.0;
            let p = ((split - i as f32 * 0.12) / 0.64).clamp(0.0, 1.0);
            fframes::svgr!(
                <g opacity={p * b_op}>
                    <rect x={KEY_PANEL.0 + 40.0} y={y - 34.0} width={620.0} height={50.0} rx={10.0} fill={ACCENT_SOFT} />
                    <text x={KEY_PANEL.0 + 60.0} y={y} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT}>{format!("user_42_{}", i)}</text>
                    <text x={KEY_PANEL.0 + 630.0} y={y} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"225 rows"</text>
                </g>
            )
        }).collect();

        // Task progress lanes, phase B.
        let task_b: Vec<_> = tasks.iter().map(|i| {
            let i = *i;
            let y = task_y(i);
            fframes::svgr!(
                <g opacity={b_op}>
                    <text x={TASK_PANEL.0 + 40.0} y={y} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{format!("Task {}", i + 1)}</text>
                    <rect x={TASK_PANEL.0 + 240.0} y={y - 20.0} width={520.0} height={22.0} rx={11.0} fill={BORDER} opacity={0.45} />
                    <rect x={TASK_PANEL.0 + 240.0} y={y - 20.0} width={(520.0 * run_b).max(0.5)} height={22.0} rx={11.0} fill={SUCCESS} />
                    <text x={TASK_PANEL.0 + 830.0} y={y} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="end">{format!("{:.0}%", run_b * 100.0)}</text>
                </g>
            )
        }).collect();

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Data skew and salting"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    <g opacity={a_op}>
                        <rect x={KEY_PANEL.0} y={KEY_PANEL.1} width={KEY_PANEL.2} height={KEY_PANEL.3} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={KEY_PANEL.0 + 40.0} y={KEY_PANEL.1 + 56.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Rows per key"</text>
                        <rect x={TASK_PANEL.0} y={TASK_PANEL.1} width={TASK_PANEL.2} height={TASK_PANEL.3} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={TASK_PANEL.0 + 40.0} y={TASK_PANEL.1 + 56.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Progress per task"</text>
                        <text x={TASK_PANEL.0 + 40.0} y={TASK_PANEL.1 + 450.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>{status_a}</text>
                    </g>

                    {key_rows}
                    {task_a}

                    {salt_rows}
                    {task_b}
                    <g opacity={b_op}>
                        <text x={KEY_PANEL.0 + 40.0} y={KEY_PANEL.1 + 56.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Salted keys"</text>
                        <text x={KEY_PANEL.0 + 40.0} y={KEY_PANEL.1 + 450.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"salt = key + a random suffix"</text>
                        <rect x={TASK_PANEL.0} y={TASK_PANEL.1} width={TASK_PANEL.2} height={TASK_PANEL.3} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={TASK_PANEL.0 + 40.0} y={TASK_PANEL.1 + 56.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Progress per task"</text>
                        <text x={TASK_PANEL.0 + 40.0} y={TASK_PANEL.1 + 450.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={SUCCESS}>{status_b}</text>
                    </g>

                    <g opacity={summary_in}>
                        <text x={960.0} y={470.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Skew: one partition does all the work."</text>
                        <text x={960.0} y={540.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"Salt the hot key to spread its rows across tasks."</text>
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
