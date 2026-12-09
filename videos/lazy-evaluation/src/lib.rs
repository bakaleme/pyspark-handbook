//! Lazy evaluation: transformations only build a plan; nothing runs until an
//! action asks for a result, then the whole chain executes at once.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct LazyEvaluationMedia, "media");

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

pub struct LazyEvaluationVideo<'a> {
    pub media: &'a LazyEvaluationMedia,
    pub title: String,
}

impl<'a> LazyEvaluationVideo<'a> {
    pub fn new(media: &'a LazyEvaluationMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for LazyEvaluationVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("LazyEvaluationVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Transformations only build a plan."),
        (6.0, "Nothing is read, nothing is computed yet."),
        (12.0, "Each step is added to the plan, waiting."),
        (18.0, "An action like show() asks for a result."),
        (24.0, "Now Spark runs the whole plan at once."),
        (32.0, "The result comes back after the job finishes."),
        (40.0, "No action, no work: that is lazy evaluation."),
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
    action: bool,
}

impl Video for LazyEvaluationVideo<'_> {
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
        let node_in = frame.animate(&fframes::timeline!(at 0.8 => 5.6, animate 0.0_f32 => 1.0, Easing::Linear));
        let action_hit = frame.animate(&fframes::timeline!(at 18.4 => 19.4, animate 0.0_f32 => 1.0, spring));
        let token = frame.animate(&fframes::timeline!(at 20.0 => 32.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let done_hit = frame.animate(&fframes::timeline!(at 32.2 => 33.2, animate 0.0_f32 => 1.0, ease));
        let rows_in = frame.animate(&fframes::timeline!(at 33.4 => 38.4, animate 0.0_f32 => 1.0, Easing::Linear));
        let fade_out = frame.animate(&fframes::timeline!(at 44.8 => 45.7, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let node_y = 320.0;
        let node_w = 250.0;
        let node_h = 110.0;
        let node_cy = node_y + node_h / 2.0;
        let nodes = [
            NodeSpec { x: 195.0, title: "read CSV", action: false },
            NodeSpec { x: 515.0, title: "filter", action: false },
            NodeSpec { x: 835.0, title: "withColumn", action: false },
            NodeSpec { x: 1155.0, title: "select", action: false },
            NodeSpec { x: 1475.0, title: "show()", action: true },
        ];

        // Node i owns a slice of the node_in timeline.
        let node_progress: Vec<f32> = (0..nodes.len())
            .map(|index| {
                let start = index as f32 / nodes.len() as f32;
                ((node_in - start) * nodes.len() as f32).clamp(0.0, 1.0)
            })
            .collect();

        // Token walks from the first node center to the last.
        let first_cx = nodes[0].x + node_w / 2.0;
        let last_cx = nodes[4].x + node_w / 2.0;
        let token_x = first_cx + (last_cx - first_cx) * token;
        let token_opacity = if token > 0.01 && token < 0.99 { 1.0 } else { 0.0 };

        let node_svg: Vec<_> = nodes.iter().enumerate().map(|(index, node)| {
            let op = node_progress[index];
            let offset = (1.0 - op) * 40.0;
            let executed = ((token_x - (node.x + node_w / 2.0) + 70.0) / 140.0).clamp(0.0, 1.0);
            let stroke = if node.action { ACCENT } else { BORDER };
            let fill = if node.action { ACCENT_SOFT } else { PANEL };
            let bar_w = ((node_w - 48.0) * executed).max(0.5);
            fframes::svgr!(
                <g opacity={op} transform={Transform::translate(0.0, offset)}>
                    <rect x={node.x} y={node_y} width={node_w} height={node_h} rx={14.0} fill={fill} stroke={stroke} stroke-width={2.0} />
                    <text x={node.x + node_w / 2.0} y={node_y + 64.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle" opacity={1.0 - executed}>{node.title}</text>
                    <text x={node.x + node_w / 2.0} y={node_y + 64.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK} text-anchor="middle" opacity={executed}>{node.title}</text>
                    <rect x={node.x + 24.0} y={node_y + 86.0} width={bar_w} height={8.0} rx={4.0} fill={SUCCESS} opacity={executed} />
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

        let bar_x = 150.0;
        let bar_y = 560.0;
        let bar_w = 1620.0;
        let fill_w = (bar_w * token).max(0.5);
        let percent = format!("{}%", (token * 100.0).round() as i32);

        let rows = [
            ("1", "Berlin", "120"),
            ("2", "Paris", "95"),
            ("3", "Lima", "210"),
        ];
        let row_svg: Vec<_> = rows.iter().enumerate().map(|(index, (id, city, sales))| {
            let start = index as f32 * 0.2;
            let op = ((rows_in - start) / (1.0 - start)).clamp(0.0, 1.0);
            let y = 754.0 + index as f32 * 52.0;
            fframes::svgr!(
                <g opacity={op}>
                    <text x={190.0} y={y} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>{*id}</text>
                    <text x={420.0} y={y} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>{*city}</text>
                    <text x={860.0} y={y} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>{*sales}</text>
                    <text x={1220.0} y={y} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={SUCCESS}>"ok"</text>
                    <line x1={170.0} y1={y + 20.0} x2={1750.0} y2={y + 20.0} stroke={BORDER} stroke-width={1.5} opacity={0.7} />
                </g>
            )
        }).collect();

        let waiting_op = 1.0 - action_hit;
        let running_op = action_hit * (1.0 - done_hit);
        let finished_op = done_hit;

        let caption = caption_at(t);
        let global_opacity = fade_out;

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={global_opacity}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Lazy evaluation"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    {edge_svg}
                    {node_svg}

                    <circle cx={token_x} cy={node_cy} r={13.0} fill={ACCENT} opacity={token_opacity} />

                    <text x={150.0} y={500.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED} opacity={waiting_op}>"waiting for an action"</text>
                    <text x={150.0} y={500.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={ACCENT} opacity={running_op}>"job running"</text>
                    <text x={150.0} y={500.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={SUCCESS} opacity={finished_op}>"job finished"</text>

                    <text x={150.0} y={540.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED}>"work done"</text>
                    <text x={1770.0} y={540.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK} text-anchor="end">{percent}</text>
                    <rect x={bar_x} y={bar_y} width={bar_w} height={22.0} rx={11.0} fill={ACCENT_SOFT} />
                    <rect x={bar_x} y={bar_y} width={fill_w} height={22.0} rx={11.0} fill={ACCENT} />

                    <rect x={150.0} y={640.0} width={1620.0} height={256.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={190.0} y={690.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"id"</text>
                    <text x={420.0} y={690.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"city"</text>
                    <text x={860.0} y={690.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"sales"</text>
                    <text x={1220.0} y={690.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"status"</text>
                    <line x1={170.0} y1={708.0} x2={1750.0} y2={708.0} stroke={BORDER} stroke-width={1.5} />

                    <g opacity={1.0 - rows_in}>
                        <text x={960.0} y={800.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"no result yet"</text>
                    </g>
                    {row_svg}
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
