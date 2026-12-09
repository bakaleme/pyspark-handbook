//! Partitions: one dataset splits into independent chunks, and each chunk is
//! processed by its own task in parallel.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct PartitionsMedia, "media");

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

pub struct PartitionsVideo<'a> {
    pub media: &'a PartitionsMedia,
    pub title: String,
}

impl<'a> PartitionsVideo<'a> {
    pub fn new(media: &'a PartitionsMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for PartitionsVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PartitionsVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "One dataset is too big for one machine."),
        (5.0, "Spark splits it into partitions."),
        (12.0, "Each partition is a small, independent chunk."),
        (18.5, "Each partition is processed by one task."),
        (26.0, "Tasks run in parallel across cores and executors."),
        (40.0, "More partitions mean more parallelism."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

impl Video for PartitionsVideo<'_> {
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
        let ease = Easing::EaseOut;

        let title_in = frame.animate(&fframes::timeline!(at 0.1 => 0.9, animate 0.0_f32 => 1.0, ease));
        let source_in = frame.animate(&fframes::timeline!(at 0.8 => 1.6, animate 0.0_f32 => 1.0, ease));
        let split = frame.animate(&fframes::timeline!(at 5.0 => 12.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let panels_in = frame.animate(&fframes::timeline!(at 7.0 => 9.0, animate 0.0_f32 => 1.0, ease));
        let tasks_in = frame.animate(&fframes::timeline!(at 14.0 => 17.0, animate 0.0_f32 => 1.0, Easing::Linear));
        let work = frame.animate(&fframes::timeline!(at 26.0 => 42.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let fade_out = frame.animate(&fframes::timeline!(at 46.8 => 47.7, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let panel_x = [190.0, 590.0, 990.0, 1390.0];
        let panel_y = 470.0;
        let panel_w = 340.0;
        let panel_h = 250.0;
        let row_labels = ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9", "r10", "r11", "r12"];
        let task_labels = ["task 0", "task 1", "task 2", "task 3"];

        // Row chips travel from the single dataset bar into their partition panel.
        let rows: Vec<(f32, f32, f32, f32, &'static str, f32)> = row_labels
            .iter()
            .enumerate()
            .map(|(index, label)| {
                let partition = index / 3;
                let slot = index % 3;
                let start = index as f32 * 0.02;
                let p = ((split - start) / (1.0 - start)).clamp(0.0, 1.0);
                let from_x = 180.0 + index as f32 * 128.0;
                let from_y = 323.0;
                let to_x = panel_x[partition] + 30.0;
                let to_y = 550.0 + slot as f32 * 58.0;
                let x = from_x + (to_x - from_x) * p;
                let y = from_y + (to_y - from_y) * p;
                let w = 110.0 + 170.0 * p;
                (x, y, w, partition as f32, *label, p)
            })
            .collect();

        let row_svg: Vec<_> = rows.iter().map(|(x, y, w, _partition, label, _p)| {
            fframes::svgr!(
                <g>
                    <rect x={*x} y={*y} width={*w} height={44.0} rx={8.0} fill={ACCENT_SOFT} stroke={BORDER} stroke-width={1.5} />
                    <text x={x + 16.0} y={y + 29.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={INK}>{*label}</text>
                </g>
            )
        }).collect();

        let panel_svg: Vec<_> = panel_x.iter().enumerate().map(|(index, x)| {
            let stagger = index as f32 * 0.08;
            let op = ((panels_in - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
            let offset = (1.0 - op) * 30.0;
            fframes::svgr!(
                <g opacity={op} transform={Transform::translate(0.0, offset)}>
                    <rect x={*x} y={panel_y} width={panel_w} height={panel_h} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={x + 24.0} y={panel_y + 44.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{format!("partition {index}")}</text>
                    <text x={x + panel_w - 24.0} y={panel_y + 44.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"3 rows"</text>
                </g>
            )
        }).collect();

        let task_svg: Vec<_> = panel_x.iter().enumerate().map(|(index, x)| {
            let start = index as f32 * 0.1;
            let op = ((tasks_in - start) / (1.0 - start)).clamp(0.0, 1.0);
            let offset = (1.0 - op) * 40.0;
            let wp = ((work - index as f32 * 0.03) / (1.0 - index as f32 * 0.03)).clamp(0.0, 1.0);
            let bar_w = (300.0 * wp).max(0.5);
            fframes::svgr!(
                <g opacity={op} transform={Transform::translate(0.0, offset)}>
                    <line x1={x + panel_w / 2.0} y1={panel_y + panel_h} x2={x + panel_w / 2.0} y2={760.0} stroke={BORDER} stroke-width={3.0} />
                    <rect x={*x} y={760.0} width={panel_w} height={100.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <rect x={*x} y={760.0} width={6.0} height={100.0} rx={3.0} fill={ACCENT} />
                    <text x={x + 26.0} y={798.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{task_labels[index]}</text>
                    <rect x={x + 20.0} y={824.0} width={300.0} height={10.0} rx={5.0} fill={ACCENT_SOFT} />
                    <rect x={x + 20.0} y={824.0} width={bar_w} height={10.0} rx={5.0} fill={SUCCESS} />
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
                        "Partitions and parallelism"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    <g opacity={source_in * (1.0 - panels_in)}>
                        <text x={150.0} y={262.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"one dataset · 12 rows"</text>
                        <rect x={150.0} y={290.0} width={1620.0} height={110.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    </g>

                    {panel_svg}
                    {row_svg}
                    {task_svg}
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
