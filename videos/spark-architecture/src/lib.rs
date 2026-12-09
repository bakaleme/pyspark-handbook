//! Spark Architecture: driver, executors and data movement.
//! 45 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct SparkArchitectureMedia, "media");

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

const DURATION: f32 = 45.0;

pub struct SparkArchitectureVideo<'a> {
    pub media: &'a SparkArchitectureMedia,
    pub title: String,
}

impl<'a> SparkArchitectureVideo<'a> {
    pub fn new(media: &'a SparkArchitectureMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for SparkArchitectureVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SparkArchitectureVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A Spark application has one driver and many executors."),
        (6.0, "The driver builds the execution plan from your code."),
        (12.0, "A cluster manager gives the driver executors to work with."),
        (18.0, "The driver splits the plan into tasks and sends them out."),
        (25.0, "Each executor runs tasks on its own partitions, in parallel."),
        (32.0, "Executors can cache data in memory to avoid recomputation."),
        (38.0, "When you call an action, results travel back to the driver."),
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

impl Video for SparkArchitectureVideo<'_> {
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
        let driver_in = frame.animate(&fframes::timeline!(at 0.6, animate 0.0_f32 => 1.0, spring));
        let manager_in = frame.animate(&fframes::timeline!(at 11.5 => 12.5, animate 0.0_f32 => 1.0, ease));
        let exec_in = frame.animate(&fframes::timeline!(at 17.5, animate 0.0_f32 => 1.0, spring));
        let cache_in = frame.animate(&fframes::timeline!(at 31.0 => 32.0, animate 0.0_f32 => 1.0, ease));
        let fade_out = frame.animate(&fframes::timeline!(at 43.8 => 44.7, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Task packets travel from the driver to each executor between 18s and 24s.
        let task_progress = frame.animate(&fframes::timeline!(at 18.5 => 23.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        // Result packets return between 38s and 42s.
        let result_progress = frame.animate(&fframes::timeline!(at 38.0 => 42.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        let driver = BoxSpec { x: 150.0, y: 430.0, w: 340.0, h: 180.0, title: "Driver", sub: "SparkSession · plans" };
        let manager = BoxSpec { x: 150.0, y: 700.0, w: 340.0, h: 130.0, title: "Cluster manager", sub: "YARN · Kubernetes · local" };
        let executors = [
            BoxSpec { x: 1180.0, y: 210.0, w: 420.0, h: 170.0, title: "Executor 1", sub: "tasks · cache" },
            BoxSpec { x: 1180.0, y: 450.0, w: 420.0, h: 170.0, title: "Executor 2", sub: "tasks · cache" },
            BoxSpec { x: 1180.0, y: 690.0, w: 420.0, h: 170.0, title: "Executor 3", sub: "tasks · cache" },
        ];

        let driver_cx = driver.x + driver.w;
        let driver_cy = driver.y + driver.h / 2.0;
        let global_opacity = fade_out;

        // Task and result dots along each driver→executor line. Positions are
        // computed here, but every element below is a real svgr! node so fframes
        // can cache and interpolate it.
        let dot_positions: Vec<(f32, f32, f32, f32)> = executors
            .iter()
            .enumerate()
            .map(|(index, exec)| {
                let exec_cy = exec.y + exec.h / 2.0;
                let stagger = (index as f32) * 0.12;
                let p = ((task_progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                let rp = ((result_progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                let tx = driver_cx + (exec.x - driver_cx) * p;
                let ty = driver_cy + (exec_cy - driver_cy) * p;
                let rx = exec.x + (driver_cx - exec.x) * rp;
                let ry = exec_cy + (driver_cy - exec_cy) * rp;
                let task_opacity = if p > 0.001 && p < 0.999 { exec_in } else { 0.0 };
                let result_opacity = if rp > 0.001 && rp < 0.999 { 1.0 } else { 0.0 };
                (tx, ty, task_opacity, rx.min(ry) * 0.0 + result_opacity)
            })
            .collect();

        let executor_svg: Vec<_> = executors.iter().enumerate().map(|(index, exec)| {
            let offset = (1.0 - exec_in) * 60.0 + (index as f32 * 4.0 * (1.0 - exec_in));
            fframes::svgr!(
                <g opacity={exec_in} transform={Transform::translate(offset, 0.0)}>
                    <rect x={exec.x} y={exec.y} width={exec.w} height={exec.h} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <rect x={exec.x} y={exec.y} width={8.0} height={exec.h} rx={4.0} fill={ACCENT} />
                    <text x={exec.x + 36.0} y={exec.y + 68.0} font-family={FONT} font-size={44.0} font-weight={WEIGHT} fill={INK}>{exec.title}</text>
                    <text x={exec.x + 36.0} y={exec.y + 112.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>{exec.sub}</text>
                    <text x={exec.x + 36.0} y={exec.y + 152.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT} opacity={cache_in}>"cached partitions"</text>
                </g>
            )
        }).collect();

        let edge_svg: Vec<_> = executors.iter().map(|exec| {
            let exec_cy = exec.y + exec.h / 2.0;
            fframes::svgr!(
                <line x1={driver_cx} y1={driver_cy} x2={exec.x} y2={exec_cy} stroke={BORDER} stroke-width={3.0} opacity={exec_in} />
            )
        }).collect();

        let dot_svg: Vec<_> = dot_positions.iter().map(|(tx, ty, task_opacity, result_opacity)| {
            fframes::svgr!(
                <g>
                    <circle cx={*tx} cy={*ty} r={13.0} fill={ACCENT} opacity={*task_opacity} />
                </g>
            )
        }).collect();

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={global_opacity}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Spark architecture"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    {edge_svg}
                    {dot_svg}

                    <g opacity={driver_in} transform={Transform::translate(0, (1.0 - driver_in) * 40.0)}>
                        <rect x={driver.x} y={driver.y} width={driver.w} height={driver.h} rx={16.0} fill={PANEL} stroke={ACCENT} stroke-width={3.0} />
                        <text x={driver.x + 36.0} y={driver.y + 80.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={INK}>{driver.title}</text>
                        <text x={driver.x + 36.0} y={driver.y + 130.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED}>{driver.sub}</text>
                    </g>

                    <g opacity={manager_in}>
                        <rect x={manager.x} y={manager.y} width={manager.w} height={manager.h} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={manager.x + 36.0} y={manager.y + 58.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>{manager.title}</text>
                        <text x={manager.x + 36.0} y={manager.y + 100.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>{manager.sub}</text>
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
