//! Driver and Executors: your code lands on the driver, the driver plans the
//! job, sends tasks to executors, and results come back.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct DriverExecutorsMedia, "media");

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

const DURATION: f32 = 46.0;

pub struct DriverExecutorsVideo<'a> {
    pub media: &'a DriverExecutorsMedia,
    pub title: String,
}

impl<'a> DriverExecutorsVideo<'a> {
    pub fn new(media: &'a DriverExecutorsMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for DriverExecutorsVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DriverExecutorsVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Your code runs on the driver."),
        (5.5, "The driver plans and coordinates the whole job."),
        (12.0, "Executors are worker processes that run tasks."),
        (18.5, "The driver sends tasks out to each executor."),
        (26.0, "Executors process their partitions in parallel."),
        (34.0, "Finished tasks send results back to the driver."),
        (40.5, "One driver coordinates; many executors do the work."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct BoxSpec {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    title: &'static str,
    sub: &'static str,
}

impl Video for DriverExecutorsVideo<'_> {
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
        // The code card slides in from the left and is absorbed by the driver.
        let code_in = frame.animate(&fframes::timeline!(at 0.8 => 2.0, animate 0.0_f32 => 1.0, ease));
        let code_out = frame.animate(&fframes::timeline!(at 2.1 => 2.8, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let driver_in = frame.animate(&fframes::timeline!(at 2.3, animate 0.0_f32 => 1.0, spring));
        let plan_in = frame.animate(&fframes::timeline!(at 3.3 => 4.3, animate 0.0_f32 => 1.0, ease));
        let exec_in = frame.animate(&fframes::timeline!(at 7.8, animate 0.0_f32 => 1.0, spring));

        // Task packets travel from driver to executors, work fills the bars,
        // then result packets travel back.
        let task_progress = frame.animate(&fframes::timeline!(at 19.0 => 25.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let work_progress = frame.animate(&fframes::timeline!(at 26.0 => 33.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let result_progress = frame.animate(&fframes::timeline!(at 34.5 => 39.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let fade_out = frame.animate(&fframes::timeline!(at 44.8 => 45.7, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let driver = BoxSpec { x: 170.0, y: 400.0, w: 390.0, h: 230.0, title: "Driver", sub: "SparkSession · your code" };
        let executors = [
            BoxSpec { x: 1170.0, y: 220.0, w: 460.0, h: 180.0, title: "Executor 1", sub: "JVM · tasks · cache" },
            BoxSpec { x: 1170.0, y: 430.0, w: 460.0, h: 180.0, title: "Executor 2", sub: "JVM · tasks · cache" },
            BoxSpec { x: 1170.0, y: 640.0, w: 460.0, h: 180.0, title: "Executor 3", sub: "JVM · tasks · cache" },
        ];

        let driver_cx = driver.x + driver.w;
        let driver_cy = driver.y + driver.h / 2.0;

        // Code card slides from the left into the driver; it stays on screen so
        // no text is ever clipped by the canvas edge while it fades in.
        let card_x = 40.0 + (driver.x - 40.0) * code_in;
        let card_y = driver.y + (driver.h - 120.0) / 2.0;

        // One travelling dot per driver→executor edge, staggered per executor.
        let packets: Vec<(f32, f32, f32, f32, f32, f32)> = executors
            .iter()
            .enumerate()
            .map(|(index, exec)| {
                let exec_cy = exec.y + exec.h / 2.0;
                let stagger = index as f32 * 0.12;
                let p = ((task_progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                let rp = ((result_progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                let tx = driver_cx + (exec.x - driver_cx) * p;
                let ty = driver_cy + (exec_cy - driver_cy) * p;
                let rx = exec.x + (driver_cx - exec.x) * rp;
                let ry = exec_cy + (driver_cy - exec_cy) * rp;
                let task_opacity = if p > 0.02 && p < 0.98 { 1.0 } else { 0.0 };
                let result_opacity = if rp > 0.02 && rp < 0.98 { 1.0 } else { 0.0 };
                (tx, ty, task_opacity, rx, ry, result_opacity)
            })
            .collect();

        let executor_svg: Vec<_> = executors.iter().enumerate().map(|(index, exec)| {
            let stagger = index as f32 * 0.1;
            let op = ((exec_in - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
            let offset = (1.0 - op) * 80.0;
            let wp = ((work_progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
            let bar_w = ((exec.w - 68.0) * wp).max(0.5);
            fframes::svgr!(
                <g opacity={op} transform={Transform::translate(offset, 0.0)}>
                    <rect x={exec.x} y={exec.y} width={exec.w} height={exec.h} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <rect x={exec.x} y={exec.y} width={8.0} height={exec.h} rx={4.0} fill={ACCENT} />
                    <text x={exec.x + 36.0} y={exec.y + 62.0} font-family={FONT} font-size={42.0} font-weight={WEIGHT} fill={INK}>{exec.title}</text>
                    <text x={exec.x + 36.0} y={exec.y + 104.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>{exec.sub}</text>
                    <rect x={exec.x + 34.0} y={exec.y + 126.0} width={exec.w - 68.0} height={10.0} rx={5.0} fill={ACCENT_SOFT} />
                    <rect x={exec.x + 34.0} y={exec.y + 126.0} width={bar_w} height={10.0} rx={5.0} fill={SUCCESS} />
                </g>
            )
        }).collect();

        let edge_svg: Vec<_> = executors.iter().map(|exec| {
            let exec_cy = exec.y + exec.h / 2.0;
            fframes::svgr!(
                <line x1={driver_cx} y1={driver_cy} x2={exec.x} y2={exec_cy} stroke={BORDER} stroke-width={3.0} opacity={exec_in.min(1.0)} />
            )
        }).collect();

        let packet_svg: Vec<_> = packets.iter().map(|(tx, ty, task_opacity, rx, ry, result_opacity)| {
            fframes::svgr!(
                <g>
                    <circle cx={*tx} cy={*ty} r={15.0} fill={ACCENT} opacity={*task_opacity} />
                    <circle cx={*rx} cy={*ry} r={15.0} fill={SUCCESS} opacity={*result_opacity} />
                </g>
            )
        }).collect();

        let caption = caption_at(t);
        let global_opacity = fade_out;

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={global_opacity}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Driver and executors"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    {edge_svg}
                    {packet_svg}

                    <g opacity={driver_in} transform={Transform::translate(0, (1.0 - driver_in) * 40.0)}>
                        <rect x={driver.x} y={driver.y} width={driver.w} height={driver.h} rx={16.0} fill={PANEL} stroke={ACCENT} stroke-width={3.0} />
                        <text x={driver.x + 36.0} y={driver.y + 76.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={INK}>{driver.title}</text>
                        <text x={driver.x + 36.0} y={driver.y + 124.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED}>{driver.sub}</text>
                        <text x={driver.x + 36.0} y={driver.y + 176.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT} opacity={plan_in}>
                            "plan · stages · tasks"
                        </text>
                    </g>

                    <g opacity={code_in * code_out} transform={Transform::translate(card_x, 0)}>
                        <rect x={0.0} y={card_y} width={390.0} height={120.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={0.0} y={card_y} width={8.0} height={120.0} rx={4.0} fill={ACCENT} />
                        <text x={30.0} y={card_y + 52.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"your_app.py"</text>
                        <text x={30.0} y={card_y + 90.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"SparkSession · transformations"</text>
                    </g>

                    {executor_svg}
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
