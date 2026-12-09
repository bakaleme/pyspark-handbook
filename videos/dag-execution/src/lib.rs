//! DAG execution: transformations form a DAG, shuffles split it into stages,
//! and each stage runs as parallel tasks.
//! 50 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct DagExecutionMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;
const UNIT: f32 = HEIGHT as f32 / 1080.0;

const FONT: &str = "DM Sans";
const WEIGHT: u16 = 500;
const BG: &str = "#fbfaf7";
const INK: &str = "#17191b";
const ACCENT: &str = "#d94f0b";
const ACCENT_SOFT: &str = "#fdf0e7";
const PANEL: &str = "#ffffff";
const BORDER: &str = "#d2cdc1";
const SUCCESS: &str = "#0f766e";

const DURATION: f32 = 50.0;

pub struct DagExecutionVideo<'a> {
    pub media: &'a DagExecutionMedia,
    pub title: String,
}

impl<'a> DagExecutionVideo<'a> {
    pub fn new(media: &'a DagExecutionMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for DagExecutionVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DagExecutionVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Your transformations build a plan, node by node."),
        (5.0, "Each node depends on the ones before it: a DAG."),
        (10.0, "The DAG is the full recipe for the result."),
        (14.5, "A groupBy must shuffle rows across the network."),
        (20.0, "Shuffles cut the DAG into stages."),
        (26.0, "Inside a stage, work pipelines without a shuffle."),
        (32.5, "Each stage runs as tasks, one per partition."),
        (39.0, "Stage 2 waits for the shuffle output of stage 1."),
        (46.0, "DAG · stages at shuffles · parallel tasks."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct NodeSpec {
    x: f32,
    title: &'static str,
}

impl Video for DagExecutionVideo<'_> {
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
        // Nodes appear one after another; each edge follows its target node.
        let node_in = frame.animate(&fframes::timeline!(at 0.7 => 4.6, animate 0.0_f32 => 1.0, Easing::Linear));
        // A data token walks along the chain once it is complete.
        let token = frame.animate(&fframes::timeline!(at 9.8 => 13.8, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        // The shuffle edge is called out, then the two stages are boxed.
        let shuffle_in = frame.animate(&fframes::timeline!(at 14.6 => 15.6, animate 0.0_f32 => 1.0, ease));
        let stages_in = frame.animate(&fframes::timeline!(at 19.8 => 21.2, animate 0.0_f32 => 1.0, ease));
        let task_in = frame.animate(&fframes::timeline!(at 33.0 => 37.5, animate 0.0_f32 => 1.0, Easing::Linear));
        let stage1_work = frame.animate(&fframes::timeline!(at 38.5 => 43.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let stage2_work = frame.animate(&fframes::timeline!(at 43.5 => 47.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let fade_out = frame.animate(&fframes::timeline!(at 48.8 => 49.7, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let node_y = 300.0;
        let node_w = 210.0;
        let node_h = 110.0;
        let nodes = [
            NodeSpec { x: 150.0, title: "read CSV" },
            NodeSpec { x: 422.0, title: "filter" },
            NodeSpec { x: 694.0, title: "select" },
            NodeSpec { x: 966.0, title: "groupBy" },
            NodeSpec { x: 1238.0, title: "agg" },
            NodeSpec { x: 1510.0, title: "write" },
        ];
        let node_cy = node_y + node_h / 2.0;

        // Per-node progress: node i owns a slice of the node_in timeline.
        let node_progress: Vec<f32> = (0..nodes.len())
            .map(|index| {
                let start = index as f32 / nodes.len() as f32;
                ((node_in - start) * nodes.len() as f32).clamp(0.0, 1.0)
            })
            .collect();

        let node_svg: Vec<_> = nodes.iter().enumerate().map(|(index, node)| {
            let op = node_progress[index];
            let offset = (1.0 - op) * 40.0;
            let fill = if index == 3 { ACCENT_SOFT } else { PANEL };
            let stroke = if index == 3 { ACCENT } else { BORDER };
            fframes::svgr!(
                <g opacity={op} transform={Transform::translate(0.0, offset)}>
                    <rect x={node.x} y={node_y} width={node_w} height={node_h} rx={14.0} fill={fill} stroke={stroke} stroke-width={2.0} />
                    <text x={node.x + node_w / 2.0} y={node_y + 66.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">{node.title}</text>
                </g>
            )
        }).collect();

        let edge_svg: Vec<_> = nodes.iter().enumerate().skip(1).map(|(index, node)| {
            let prev = &nodes[index - 1];
            let x1 = prev.x + node_w;
            let x2 = node.x;
            let op = node_progress[index];
            let points = format!("{x2},{node_cy} {},{} {},{}", x2 - 14.0, node_cy - 8.0, x2 - 14.0, node_cy + 8.0);
            fframes::svgr!(
                <g opacity={op}>
                    <line x1={x1} y1={node_cy} x2={x2 - 4.0} y2={node_cy} stroke={BORDER} stroke-width={3.0} />
                    <polygon points={points} fill={BORDER} />
                </g>
            )
        }).collect();

        // Token walking from the first node to the last.
        let token_x = 360.0 + (1510.0 - 360.0) * token;
        let token_opacity = if token > 0.01 && token < 0.99 { 1.0 } else { 0.0 };

        let stage1 = (130.0, 270.0, 1080.0, 200.0);
        let stage2 = (1220.0, 270.0, 520.0, 200.0);

        let tasks1 = [150.0, 380.0, 610.0];
        let tasks2 = [1050.0, 1280.0, 1510.0];

        let task_chips: Vec<_> = tasks1.iter().enumerate().map(|(index, x)| {
            let start = (index as f32) * 0.12;
            let op = ((task_in - start) / (1.0 - start)).clamp(0.0, 1.0);
            let wp = ((stage1_work - start) / (1.0 - start)).clamp(0.0, 1.0);
            let bar = (170.0 * wp).max(0.5);
            fframes::svgr!(
                <g opacity={op}>
                    <rect x={*x} y={640.0} width={210.0} height={76.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={x + 24.0} y={672.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{format!("task 1.{index}")}</text>
                    <rect x={x + 20.0} y={692.0} width={170.0} height={8.0} rx={4.0} fill={ACCENT_SOFT} />
                    <rect x={x + 20.0} y={692.0} width={bar} height={8.0} rx={4.0} fill={SUCCESS} />
                </g>
            )
        }).collect();

        let task_chips2: Vec<_> = tasks2.iter().enumerate().map(|(index, x)| {
            let start = 0.35 + (index as f32) * 0.12;
            let op = ((task_in - start) / (1.0 - start)).clamp(0.0, 1.0);
            let wp = ((stage2_work - start) / (1.0 - start)).clamp(0.0, 1.0);
            let bar = (170.0 * wp).max(0.5);
            fframes::svgr!(
                <g opacity={op}>
                    <rect x={*x} y={640.0} width={210.0} height={76.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={x + 24.0} y={672.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{format!("task 2.{index}")}</text>
                    <rect x={x + 20.0} y={692.0} width={170.0} height={8.0} rx={4.0} fill={ACCENT_SOFT} />
                    <rect x={x + 20.0} y={692.0} width={bar} height={8.0} rx={4.0} fill={SUCCESS} />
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
                        "From DAG to tasks"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    <g opacity={stages_in}>
                        <rect x={stage1.0} y={stage1.1} width={stage1.2} height={stage1.3} rx={20.0} fill={ACCENT_SOFT} />
                        <rect x={stage2.0} y={stage2.1} width={stage2.2} height={stage2.3} rx={20.0} fill={ACCENT_SOFT} />
                        <text x={stage1.0 + 20.0} y={stage1.1 + 180.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>"Stage 1"</text>
                        <text x={stage2.0 + 20.0} y={stage2.1 + 180.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>"Stage 2"</text>
                    </g>

                    {edge_svg}

                    <line x1={1215.0} y1={270.0} x2={1215.0} y2={470.0} stroke={ACCENT} stroke-width={3.0} stroke-dasharray="10 8" opacity={shuffle_in} />
                    <text x={1215.0} y={252.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle" opacity={shuffle_in}>"shuffle"</text>

                    {node_svg}

                    <circle cx={token_x} cy={node_cy} r={12.0} fill={ACCENT} opacity={token_opacity} />

                    <g opacity={stages_in}>
                        <text x={150.0} y={608.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"Stage 1 · 3 tasks"</text>
                        <text x={1050.0} y={608.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"Stage 2 · 3 tasks"</text>
                    </g>

                    {task_chips}
                    {task_chips2}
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
